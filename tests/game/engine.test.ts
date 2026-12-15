import { describe, expect, it } from 'vitest';
import { CAST_RECOVERY, CAST_WINDUP, CHANNELER, ENEMY_BALANCE, SPELL_BALANCE, WARD_Y, spellCost } from '@/config/balance';
import { DAMAGE_ELEMENTS, SPELL_FOR_ELEMENT } from '@/config/spells';
import { GameEngine, STEP, mulberry32 } from '@/game/GameEngine';
import { composeWave, isBossWave, bossTier } from '@/game/WaveManager';
import { makeEngine, of, put, quiet, ready, run, runUntil } from './helpers';

describe('casting: a rejected cast never counts', () => {
  it('rejects when the game is not active (paused) and changes nothing', () => {
    const { g, events } = makeEngine(); quiet(g); put(g, 'hollow', 'fire'); g.pause();
    const r = g.cast({ spell: 'cinder', quality: 90 });
    expect(r).toEqual({ accepted: false, reason: 'inactive' });
    expect(g.stats.casts).toBe(0); expect(g.mana.value).toBe(100); expect(of(events, 'cast')).toHaveLength(0); expect(g.combo.chain).toBe(0);
  });
  it('rejects when mana is insufficient', () => {
    const { g } = makeEngine(); quiet(g); put(g, 'hollow', 'fire'); g.mana.value = spellCost('cinder') - 1;
    expect(g.cast({ spell: 'cinder', quality: 90 })).toEqual({ accepted: false, reason: 'no-mana' });
    expect(g.stats.casts).toBe(0); expect(g.stats.accuracySum).toBe(0); expect(g.combo.chain).toBe(0); expect(g.mana.value).toBe(spellCost('cinder') - 1);
  });
  it('rejects during shared casting recovery, and accepts again after it', () => {
    const { g } = makeEngine(); quiet(g); put(g, 'warden', 'fire'); // survives both casts, so a target always exists
    expect(g.cast({ spell: 'cinder', quality: 90 }).accepted).toBe(true);
    const manaAfter = g.mana.value;
    expect(g.cast({ spell: 'gale', quality: 90 })).toEqual({ accepted: false, reason: 'recovering' });
    expect(g.stats.casts).toBe(1); expect(g.mana.value).toBe(manaAfter);
    run(g, CAST_RECOVERY + 0.02);
    expect(g.cast({ spell: 'gale', quality: 90 }).accepted).toBe(true); expect(g.stats.casts).toBe(2);
  });
  it('rejects with no target and spends nothing (elemental and Null)', () => {
    const { g } = makeEngine(); quiet(g);
    expect(g.cast({ spell: 'cinder', quality: 90 })).toEqual({ accepted: false, reason: 'no-target' });
    expect(g.cast({ spell: 'null', quality: 90 })).toEqual({ accepted: false, reason: 'no-target' });
    expect(g.mana.value).toBe(100); expect(g.stats.casts).toBe(0);
  });
  it('Null is rejected while nothing hostile is charging (not wasted on a plain Hollow)', () => {
    const { g } = makeEngine(); quiet(g); put(g, 'hollow', 'fire');
    expect(g.cast({ spell: 'null', quality: 90 })).toEqual({ accepted: false, reason: 'no-target' });
  });
  it('rejects unknown spells', () => {
    const { g } = makeEngine(); quiet(g); put(g, 'hollow', 'fire');
    expect(g.cast({ spell: 'bogus' as never, quality: 90 })).toEqual({ accepted: false, reason: 'invalid-spell' });
  });
  it('an accepted cast spends exactly its cost, counts once, and emits one cast event', () => {
    const { g, events } = makeEngine(); quiet(g); put(g, 'hollow', 'wind');
    const r = g.cast({ spell: 'stoneward', quality: 88 });
    expect(r).toMatchObject({ accepted: true, cost: 24 });
    expect(g.mana.value).toBeCloseTo(100 - 24, 6); expect(g.stats.casts).toBe(1); expect(g.stats.accuracySum).toBe(88);
    run(g, 3); // impact and everything after must not re-count the cast
    expect(g.stats.casts).toBe(1); expect(of(events, 'cast')).toHaveLength(1);
  });
  it('sanitises a non-finite quality instead of poisoning statistics', () => {
    const { g } = makeEngine(); quiet(g); put(g, 'hollow', 'fire');
    expect(g.cast({ spell: 'cinder', quality: NaN }).accepted).toBe(true);
    expect(Number.isFinite(g.stats.accuracySum)).toBe(true);
  });
  it('a failed cast does not extend or reset the combo', () => {
    const { g } = makeEngine(); quiet(g); put(g, 'hollow', 'fire', 0.5, 0.2); g.cast({ spell: 'cinder', quality: 90 });
    run(g, 0.6 + CAST_WINDUP); g.mana.value = 5; const chain = g.combo.chain; g.cast({ spell: 'gale', quality: 90 });
    expect(g.combo.chain).toBe(chain);
  });
});

describe('mana regeneration', () => {
  it('regenerates about 8 per second and caps at 100', () => {
    const { g } = makeEngine(); quiet(g); g.mana.value = 20; run(g, 2); expect(g.mana.value).toBeCloseTo(36, 1); run(g, 30); expect(g.mana.value).toBe(100);
  });
});

describe('combat resolution', () => {
  it('a weakness hit from a good cast defeats a Hollow and scores weakness + accuracy bonuses', () => {
    const { g, events } = makeEngine(); quiet(g); const e = put(g, 'hollow', 'fire');
    g.cast({ spell: 'cinder', quality: 100 }); run(g, SPELL_BALANCE.cinder.travel + CAST_WINDUP + 0.1);
    const hit = of(events, 'hit')[0]!;
    expect(hit.effectiveness).toBe('effective'); expect(hit.kill).toBe(true); expect(e.dead || !g.enemies.includes(e)).toBe(true);
    // 100 base × ×1 combo × 1.25 (quality ≥95) + 40 finisher bonus
    expect(g.scoring.score).toBe(165); expect(g.stats.kills).toBe(1);
  });
  it('does not double-count a defeat or a hit across later frames', () => {
    const { g, events } = makeEngine(); quiet(g); put(g, 'hollow', 'fire'); g.cast({ spell: 'cinder', quality: 100 });
    run(g, 5); expect(of(events, 'enemy-defeated')).toHaveLength(1); expect(of(events, 'hit')).toHaveLength(1); expect(g.stats.kills).toBe(1);
  });
  it('quality changes damage: a rough cast leaves more health than a clean one', () => {
    const dmgFor = (q: number) => { const { g } = makeEngine(); quiet(g); const e = put(g, 'warden', 'water'); g.cast({ spell: 'stoneward', quality: q }); run(g, 1); return e.maxHp - e.hp; };
    expect(dmgFor(100)).toBeGreaterThan(dmgFor(56));
  });
  it('Gale knocks the target back up the field', () => {
    const { g } = makeEngine(); quiet(g); const e = put(g, 'hollow', 'fire', 0.5, 0.5); g.cast({ spell: 'gale', quality: 80 }); run(g, 0.3 + CAST_WINDUP);
    expect(e.y).toBeLessThan(0.45);
  });
  it('Undertow slows the target and enemies near it, not distant ones', () => {
    const { g } = makeEngine(); quiet(g); const a = put(g, 'hollow', 'fire', 0.5, 0.3); const near = put(g, 'hollow', 'fire', 0.55, 0.3); const far = put(g, 'hollow', 'fire', 0.95, 0.12);
    g.cast({ spell: 'undertow', quality: 90, aim: { x: 0.5, y: 0.3 } }); run(g, 0.6 + CAST_WINDUP);
    expect(a.slowFactor).toBeLessThan(1); expect(near.slowFactor).toBeLessThan(1); expect(far.slowFactor).toBe(1);
    const y0 = a.y; const y1 = far.y; run(g, 1); expect(a.y - y0).toBeLessThan((far.y - y1) * 0.8);
  });
  it('Cinder splashes onto neighbours', () => {
    const { g } = makeEngine(); quiet(g); const a = put(g, 'hollow', 'fire', 0.5, 0.4); const n = put(g, 'hollow', 'water', 0.55, 0.4); const far = put(g, 'hollow', 'water', 0.95, 0.1);
    g.cast({ spell: 'cinder', quality: 90, aim: { x: 0.5, y: 0.4 } }); run(g, 0.6 + CAST_WINDUP);
    expect(n.hp).toBeLessThan(n.maxHp); expect(far.hp).toBe(far.maxHp); expect(a.dead || a.hp < a.maxHp).toBe(true);
  });
  it('Arcflash arcs to a second enemy', () => {
    const { g } = makeEngine(); quiet(g); put(g, 'hollow', 'fire', 0.4, 0.4); const b = put(g, 'hollow', 'fire', 0.55, 0.4);
    g.cast({ spell: 'arcflash', quality: 90, aim: { x: 0.4, y: 0.4 } }); run(g, 0.3 + CAST_WINDUP);
    expect(b.hp).toBeLessThan(b.maxHp);
  });
  it('aim picks the enemy you drew over; with no aim it takes the most advanced one', () => {
    const { g } = makeEngine(); quiet(g); const hi = put(g, 'hollow', 'water', 0.2, 0.2); const low = put(g, 'hollow', 'water', 0.8, 0.6);
    expect(g.cast({ spell: 'gale', quality: 80, aim: { x: 0.2, y: 0.2 } })).toMatchObject({ targetId: hi.id });
    ready(g);
    expect(g.cast({ spell: 'gale', quality: 80 })).toMatchObject({ targetId: low.id });
    ready(g);
    expect(g.cast({ spell: 'gale', quality: 80, aim: { x: 0.95, y: 0.05 } })).toMatchObject({ targetId: low.id }); // nothing near the aim → fallback
  });
});

describe('enemy archetypes', () => {
  it('Hollow marches to the ward and strikes it once, then is gone', () => {
    const { g, events } = makeEngine(); quiet(g); put(g, 'hollow', 'fire', 0.5, WARD_Y - 0.02);
    runUntil(g, () => g.ward < 3, 5);
    expect(g.ward).toBe(2); expect(of(events, 'ward-hit')[0]).toMatchObject({ remaining: 2, source: 'hollow' }); expect(g.enemies).toHaveLength(0);
    run(g, 2); expect(g.ward).toBe(2);
  });
  it('Ravager is much faster than Hollow, with lower health', () => {
    expect(ENEMY_BALANCE.ravager.speed).toBeGreaterThan(ENEMY_BALANCE.hollow.speed * 2); expect(ENEMY_BALANCE.ravager.hp).toBeLessThan(ENEMY_BALANCE.channeler.hp);
    const { g } = makeEngine(); quiet(g); const h = put(g, 'hollow', 'fire', 0.3, 0.2); const r = put(g, 'ravager', 'fire', 0.7, 0.2); run(g, 2);
    expect(r.y - 0.2).toBeGreaterThan((h.y - 0.2) * 2.5);
  });
  it('a ward hit resets the combo', () => {
    const { g } = makeEngine(); quiet(g); g.combo.register('cinder', g.time); g.combo.register('gale', g.time); put(g, 'hollow', 'fire', 0.5, WARD_Y - 0.01);
    runUntil(g, () => g.ward < 3, 5); expect(g.combo.chain).toBe(0);
  });
  it('three ward hits end the session exactly once, and a finished session accepts no casts', () => {
    const { g, events } = makeEngine(); quiet(g);
    for (let i = 0; i < 4; i++) put(g, 'hollow', 'fire', 0.2 + i * 0.2, WARD_Y - 0.01);
    runUntil(g, () => g.status === 'over', 5);
    expect(g.ward).toBe(0); expect(of(events, 'game-over')).toHaveLength(1);
    expect(g.cast({ spell: 'cinder', quality: 90 })).toEqual({ accepted: false, reason: 'inactive' });
    const t = g.time; g.update(1); expect(g.time).toBe(t); expect(of(events, 'game-over')).toHaveLength(1);
  });
});

describe('Channeler and Null', () => {
  const channeling = () => { const { g, events } = makeEngine(); quiet(g); const c = put(g, 'channeler', 'earth', 0.5, CHANNELER.stopY - 0.01); runUntil(g, () => c.mode === 'channel', 3); return { g, events, c }; };

  it('stops at range, begins charging and announces it with a telegraph', () => {
    const { events, c } = channeling();
    expect(c.y).toBeCloseTo(CHANNELER.stopY, 3); expect(of(events, 'telegraph')[0]).toMatchObject({ pattern: 'channel', duration: CHANNELER.channelSeconds });
  });
  it('fires a hostile projectile if not interrupted, and it hits the ward', () => {
    const { g, events } = channeling(); run(g, CHANNELER.channelSeconds + 0.1);
    expect(of(events, 'hostile-launch')).toHaveLength(1); expect(g.hostiles).toHaveLength(1);
    runUntil(g, () => g.ward < 3, 4); expect(of(events, 'ward-hit').at(-1)).toMatchObject({ source: 'projectile' });
  });
  it('Null interrupts the charge: no projectile, Channeler silenced and vulnerable, interrupt rewarded', () => {
    const { g, events, c } = channeling(); run(g, 1);
    const before = g.scoring.score;
    expect(g.cast({ spell: 'null', quality: 90 }).accepted).toBe(true);
    expect(c.mode).toBe('silenced'); expect(g.stats.interrupts).toBe(1); expect(of(events, 'interrupt')[0]).toMatchObject({ what: 'channel', enemyId: c.id });
    expect(g.scoring.score).toBeGreaterThan(before);
    run(g, 5); expect(of(events, 'hostile-launch')).toHaveLength(0); expect(g.ward).toBe(3);
  });
  it('Null erases hostile projectiles already in flight', () => {
    const { g, events } = channeling(); run(g, CHANNELER.channelSeconds + 0.2); expect(g.hostiles.length).toBe(1);
    g.cast({ spell: 'null', quality: 90 });
    expect(g.hostiles).toHaveLength(0); expect(of(events, 'projectiles-cancelled')[0]).toMatchObject({ count: 1 }); run(g, 2); expect(g.ward).toBe(3);
  });
  it('only Null stops a charge: Stoneward stagger and Gale knockback do not', () => {
    const { g, events, c } = channeling(); run(g, 0.5);
    g.cast({ spell: 'stoneward', quality: 90, aim: { x: 0.5, y: 0.3 } }); run(g, 1);
    expect(c.mode).toBe('channel'); ready(g);
    g.cast({ spell: 'gale', quality: 90, aim: { x: 0.5, y: 0.3 } }); run(g, 0.4 + CAST_WINDUP);
    expect(c.mode).toBe('channel'); expect(of(events, 'interrupt')).toHaveLength(0);
  });
  it('Null costs 32 and a successful Null extends the combo', () => {
    const { g } = channeling(); g.cast({ spell: 'cinder', quality: 90 }); run(g, 0.6 + CAST_WINDUP); g.mana.value = 100;
    g.cast({ spell: 'null', quality: 90 }); expect(g.mana.value).toBeCloseTo(68, 5); expect(g.combo.multiplier).toBe(2);
  });
});

describe('Bulwark', () => {
  it('soaks ordinary spells: health untouched while the ward stands', () => {
    const { g, events } = makeEngine(); quiet(g); const b = put(g, 'bulwark', 'lightning');
    g.cast({ spell: 'cinder', quality: 80 }); run(g, 0.6 + CAST_WINDUP);
    const hit = of(events, 'hit')[0]!; expect(hit.shielded).toBe(true); expect(b.hp).toBe(b.maxHp); expect(b.shield).toBeLessThan(b.maxShield);
  });
  it('Stoneward shatters the ward in one cast, leaving it stunned and exposed', () => {
    const { g, events } = makeEngine(); quiet(g); const b = put(g, 'bulwark', 'lightning');
    g.cast({ spell: 'stoneward', quality: 80 }); run(g, SPELL_BALANCE.stoneward.travel + CAST_WINDUP + 0.1);
    expect(of(events, 'shield-break')).toHaveLength(1); expect(b.shield).toBe(0); expect(b.mode).toBe('staggered');
    const y = b.y; run(g, 0.5); expect(b.y).toBe(y); // stunned: does not advance
    ready(g); g.cast({ spell: 'cinder', quality: 80 }); run(g, 0.6 + CAST_WINDUP);
    const hp = of(events, 'hit').at(-1)!; expect(hp.shielded).toBe(false); expect(hp.damage).toBeGreaterThan(0);
  });
  it('Null strips the ward outright (and costs more than Stoneward)', () => {
    const { g, events } = makeEngine(); quiet(g); const b = put(g, 'bulwark', 'fire');
    expect(g.cast({ spell: 'null', quality: 80 }).accepted).toBe(true);
    expect(b.shield).toBe(0); expect(of(events, 'shield-break')).toHaveLength(1); expect(spellCost('null')).toBeGreaterThan(spellCost('stoneward'));
  });
  it('the ward recovers nothing: it stays broken after the stun, and the Bulwark resumes marching', () => {
    const { g } = makeEngine(); quiet(g); const b = put(g, 'bulwark', 'fire'); g.cast({ spell: 'null', quality: 80 }); run(g, 3); expect(b.mode).toBe('advance'); expect(b.shield).toBe(0);
  });
  it('its aura makes nearby allies tougher until the ward breaks', () => {
    const hitOn = (nearBulwark: boolean, breakWard = false) => {
      const { g, events } = makeEngine(); quiet(g);
      const bulwark = put(g, 'bulwark', 'fire', 0.5, 0.4); const ally = put(g, 'hollow', 'water', nearBulwark ? 0.55 : 0.95, nearBulwark ? 0.4 : 0.15);
      if (breakWard) bulwark.shield = 0;
      g.cast({ spell: 'gale', quality: 80, aim: { x: ally.x, y: ally.y } }); run(g, 0.3 + CAST_WINDUP);
      return of(events, 'hit').find((h) => h.enemyId === ally.id)!.damage;
    };
    expect(hitOn(true) / hitOn(false)).toBeCloseTo(0.7, 3);
    expect(hitOn(true, true)).toBeCloseTo(hitOn(false), 5);
  });
});

describe('Warden boss', () => {
  const boss = () => {
    const { g, events } = makeEngine(); quiet(g);
    g.ward = 99; // these tests are about the Warden's mechanics, not about surviving them
    const w = g.spawn('warden', 0.5, { tier: 1, weakness: 'fire' });
    runUntil(g, () => w.boss!.introTimer <= 0, 6);
    return { g, events, w };
  };
  const fire = (g: GameEngine, spell: Parameters<GameEngine['cast']>[0]['spell'], q = 90) => { ready(g); return g.cast({ spell, quality: q }); };

  it('appears on every fifth wave with a tier that grows', () => {
    expect([1, 4, 5, 9, 10, 15].map(isBossWave)).toEqual([false, false, true, false, true, true]); expect(bossTier(5)).toBe(1); expect(bossTier(10)).toBe(2);
    const w5 = composeWave(5, () => 0.5); expect(w5.boss).toBe(true); expect(w5.spawns).toEqual([{ at: 0.5, kind: 'warden', x: 0.5, tier: 1 }]);
  });
  it('is introduced with an event and has a much larger health pool than ordinary enemies', () => {
    const { events, w } = boss(); expect(of(events, 'boss-intro')[0]).toMatchObject({ tier: 1 }); expect(w.maxHp).toBeGreaterThan(ENEMY_BALANCE.bulwark.hp * 8);
    const t2 = makeEngine().g.spawn('warden', 0.5, { tier: 2 }); expect(t2.maxHp).toBeGreaterThan(w.maxHp);
  });
  it('raises a seal showing an element; wrong elements barely scratch it, the right one breaks it', () => {
    const { g, events, w } = boss();
    runUntil(g, () => w.boss!.sealHp > 0, 10); const el = of(events, 'seal-up')[0]!.element; const b = w.boss!;
    const full = b.sealHp; fire(g, SPELL_FOR_ELEMENT[DAMAGE_ELEMENTS.find((x) => x !== el)!], 80); run(g, 0.7 + CAST_WINDUP);
    expect(b.sealHp).toBeLessThan(full); expect(b.sealHp).toBeGreaterThan(full * 0.6); expect(w.hp).toBe(w.maxHp);
    let guard = 0; while (b.sealHp > 0 && guard++ < 6) { fire(g, SPELL_FOR_ELEMENT[el], 90); run(g, 0.8); }
    expect(of(events, 'seal-break')).toHaveLength(1); expect(b.openingTimer).toBeGreaterThan(0); expect(w.hp).toBe(w.maxHp); // seal absorbed everything
  });
  it('after the seal breaks the Warden is open: it stops attacking and takes double damage', () => {
    const { g, events, w } = boss(); runUntil(g, () => w.boss!.sealHp > 0, 10); const el = of(events, 'seal-up')[0]!.element; const b = w.boss!;
    let guard = 0; while (b.sealHp > 0 && guard++ < 8) { fire(g, SPELL_FOR_ELEMENT[el], 90); run(g, 0.8); }
    expect(b.openingTimer).toBeGreaterThan(0); const launches = of(events, 'hostile-launch').length;
    fire(g, 'stoneward', 90); run(g, SPELL_BALANCE.stoneward.travel + CAST_WINDUP + 0.1);
    expect(w.maxHp - w.hp).toBeGreaterThan(80); run(g, 1); expect(of(events, 'hostile-launch').length).toBe(launches);
  });
  it('telegraphs a barrage; unchecked, three shots fly; Null erases them', () => {
    const { g, events, w } = boss(); runUntil(g, () => of(events, 'telegraph').some((t) => t.pattern === 'barrage'), 20);
    expect(of(events, 'telegraph').find((t) => t.pattern === 'barrage')!.duration).toBeGreaterThan(1);
    runUntil(g, () => g.hostiles.length >= 3, 4); expect(of(events, 'hostile-launch').length).toBeGreaterThanOrEqual(3);
    const wardBefore = g.ward; expect(fire(g, 'null').accepted).toBe(true); expect(g.hostiles).toHaveLength(0); run(g, 2); expect(g.ward).toBe(wardBefore); expect(w.dead).toBe(false);
  });
  it('Null during the wind-up cancels the barrage entirely', () => {
    const { g, events } = boss(); runUntil(g, () => of(events, 'telegraph').some((t) => t.pattern === 'barrage'), 20);
    run(g, 0.5); expect(fire(g, 'null').accepted).toBe(true); expect(of(events, 'interrupt').some((i) => i.what === 'barrage')).toBe(true);
    run(g, 3); expect(g.hostiles).toHaveLength(0); expect(of(events, 'hostile-launch')).toHaveLength(0);
  });
  it('an unanswered slam strikes the ward; a Gale during its wind-up breaks it', () => {
    const a = boss(); runUntil(a.g, () => of(a.events, 'telegraph').some((t) => t.pattern === 'slam'), 30);
    runUntil(a.g, () => of(a.events, 'ward-hit').some((h) => h.source === 'warden'), 4); expect(of(a.events, 'ward-hit').some((h) => h.source === 'warden')).toBe(true);
    const b = boss(); runUntil(b.g, () => of(b.events, 'telegraph').some((t) => t.pattern === 'slam'), 30);
    run(b.g, 0.3); b.g.mana.value = 100; b.g.spellState.recoveryUntil = 0; b.g.cast({ spell: 'gale', quality: 90 }); run(b.g, 0.4 + CAST_WINDUP);
    expect(of(b.events, 'interrupt').some((i) => i.what === 'slam')).toBe(true); run(b.g, 2.0); expect(of(b.events, 'ward-hit').filter((h) => h.source === 'warden')).toHaveLength(0);
  });
  it('resists knockback: Gale barely moves it', () => {
    const { g, w } = boss(); const y = w.y; fire(g, 'gale'); run(g, 0.4 + CAST_WINDUP); expect(y - w.y).toBeLessThan(0.05);
  });
  it('summons adds on a timer, defeat pays out and clears its projectiles', () => {
    const { g, events, w } = boss(); runUntil(g, () => g.enemies.length > 1, 20); expect(g.enemies.some((e) => e.kind === 'hollow')).toBe(true);
    w.boss!.sealHp = 0; w.hp = 5; const before = g.scoring.score; fire(g, 'cinder', 100); run(g, 0.5 + CAST_WINDUP);
    expect(of(events, 'boss-defeated')).toHaveLength(1); expect(g.stats.bosses).toBe(1); expect(g.scoring.score - before).toBeGreaterThan(2500); expect(g.hostiles).toHaveLength(0);
  });
});

describe('waves and progression', () => {
  it('introduces enemy kinds gradually', () => {
    const kinds = (n: number) => new Set(composeWave(n, mulberry32(100 + n)).spawns.map((s) => s.kind));
    expect([...kinds(1)]).toEqual(['hollow']); expect(kinds(2).has('ravager')).toBe(true); expect(kinds(3).has('channeler')).toBe(false);
    expect(kinds(4).has('channeler')).toBe(true); expect(kinds(6).has('bulwark')).toBe(false); expect(kinds(7).has('bulwark')).toBe(true);
  });
  it('later waves ask more of the player: bigger budgets, tighter spacing, coordinated groups', () => {
    const mk = (n: number) => composeWave(n, mulberry32(100 + n)).spawns;
    expect(mk(12).length).toBeGreaterThan(mk(3).length); const gap = (s: ReturnType<typeof mk>) => (s.at(-1)!.at - s[0]!.at) / (s.length - 1);
    expect(gap(mk(12))).toBeLessThan(gap(mk(3)));
    // A coordinated group = ≥3 spawns inside 1.7s that include a Bulwark or Channeler (ordinary spacing at wave 11 is ≥1.4s per spawn).
    let grouped = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const sp = composeWave(11, mulberry32(seed)).spawns;
      if (sp.some((a, i) => (a.kind === 'bulwark' || a.kind === 'channeler') && sp.filter((b, j) => j >= i && b.at - a.at < 1.7).length >= 3)) grouped++;
    }
    expect(grouped).toBeGreaterThanOrEqual(8);
  });
  it('spawn schedules are ordered and stay inside the arena', () => {
    for (let n = 1; n <= 14; n++) { const s = composeWave(n, mulberry32(n * 31)).spawns; for (let i = 1; i < s.length; i++) expect(s[i]!.at).toBeGreaterThanOrEqual(s[i - 1]!.at); for (const e of s) { expect(e.x).toBeGreaterThanOrEqual(0.09); expect(e.x).toBeLessThanOrEqual(0.91); } }
  });
  it('the guided first wave is a single Hollow', () => { expect(composeWave(1, Math.random, true).spawns).toHaveLength(1); });
  it('waves start, clear and advance with an intermission between them', () => {
    const { g, events } = makeEngine({ seed: 3 });
    for (let i = 0; i < 60 * 200 && of(events, 'wave-start').length < 4; i++) { g.step(STEP); if (g.waves.phase === 'active') g.enemies.length = 0; }
    const starts = of(events, 'wave-start'); expect(starts.map((s) => s.wave)).toEqual([1, 2, 3, 4]);
    expect(of(events, 'wave-clear').length).toBeGreaterThanOrEqual(3); expect(g.wave).toBe(4);
  });
  it('the next wave starts once only one enemy is left, so stalling cannot freeze difficulty', () => {
    const { g, events } = makeEngine({ seed: 4 }); runUntil(g, () => g.waves.phase === 'active' && g.waves.pendingSpawns === 0, 80);
    const stay = g.enemies.slice(0, 1); g.enemies = stay; stay[0]!.y = 0.1;
    runUntil(g, () => of(events, 'wave-start').length >= 2, 12);
    expect(g.wave).toBe(2);
  });
  it('a wave also times out if two enemies linger', () => {
    const { g, events } = makeEngine({ seed: 4 }); runUntil(g, () => g.waves.phase === 'active' && g.waves.pendingSpawns === 0, 80);
    const pin = () => { for (const e of g.enemies) e.y = 0.1; };
    for (let i = 0; i < 60 * 60 && of(events, 'wave-start').length < 2; i++) { while (g.enemies.length < 2) g.spawn('hollow', 0.5); pin(); g.step(STEP); }
    expect(of(events, 'wave-start').length).toBeGreaterThanOrEqual(2);
  });
});

describe('weakness assignment', () => {
  it('draws from a shuffled bag: all five elements every five spawns, never the same twice in a row', () => {
    const g = new GameEngine({ seed: 9 }); const seq = Array.from({ length: 25 }, () => g.nextWeakness());
    for (let i = 0; i < 25; i += 5) expect(new Set(seq.slice(i, i + 5)).size).toBe(5);
    for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1]);
  });
});

describe('pause, timing and determinism', () => {
  it('pausing genuinely freezes enemies, projectiles, bolts, mana and timers', () => {
    const { g } = makeEngine(); quiet(g); const e = put(g, 'hollow', 'fire', 0.5, 0.3); g.mana.value = 40; g.cast({ spell: 'cinder', quality: 90 }); g.step(STEP);
    g.pause(); const snap = { t: g.time, y: e.y, m: g.mana.value, b: g.bolts[0]!.t, rec: g.recoveryRemaining };
    g.update(5); g.update(5);
    expect(g.time).toBe(snap.t); expect(e.y).toBe(snap.y); expect(g.mana.value).toBe(snap.m); expect(g.bolts[0]!.t).toBe(snap.b); expect(g.recoveryRemaining).toBe(snap.rec);
    g.resume(); g.update(0.5); expect(g.time).toBeGreaterThan(snap.t); expect(e.y).toBeGreaterThan(snap.y);
  });
  it('resuming does not replay the paused time (no catch-up burst)', () => {
    const { g } = makeEngine(); quiet(g); g.update(0.05); g.pause(); g.update(30); g.resume(); const t = g.time; g.update(1 / 60); expect(g.time - t).toBeLessThanOrEqual(2 * STEP);
  });
  it('clamps very long frames (background tabs) so they cannot create unfair gameplay', () => {
    const { g } = makeEngine(); quiet(g); const t = g.time; g.update(10); expect(g.time - t).toBeLessThanOrEqual(0.1 + STEP);
  });
  it('simulation is frame-rate independent: 30 fps and 144 fps updates reach the same state', () => {
    const run2 = (fps: number) => { const { g } = makeEngine({ seed: 5 }); const e = put(g, 'hollow', 'fire', 0.5, 0.2); quiet(g); for (let i = 0; i < fps * 2; i++) g.update(1 / fps); return { t: g.time, y: e.y }; };
    const a = run2(30), b = run2(144); expect(Math.abs(a.t - b.t)).toBeLessThan(0.05); expect(Math.abs(a.y - b.y)).toBeLessThan(0.005);
  });
  it('is deterministic for a given seed and script', () => {
    const play = () => { const { g, events } = makeEngine({ seed: 42 }); for (let i = 0; i < 60 * 30; i++) { g.step(STEP); if (i % 100 === 50) g.cast({ spell: 'cinder', quality: 80 }); } return JSON.stringify(events); };
    expect(play()).toBe(play());
  });
  it('keeps unrelated sessions independent (no shared global state)', () => {
    const a = makeEngine({ seed: 1 }); const b = makeEngine({ seed: 1 }); quiet(a.g); put(a.g, 'hollow', 'fire'); a.g.cast({ spell: 'cinder', quality: 90 });
    expect(b.g.stats.casts).toBe(0); expect(b.g.mana.value).toBe(100);
  });
  it('summary reports score, waves, accuracy and combo', () => {
    const { g } = makeEngine(); quiet(g); put(g, 'hollow', 'fire'); g.cast({ spell: 'cinder', quality: 90 }); run(g, 1);
    const s = g.getSummary(); expect(s).toMatchObject({ casts: 1, kills: 1, accuracyAverage: 90, bestCombo: 1 }); expect(s.score).toBeGreaterThan(0);
  });
});

describe('cast wind-up', () => {
  it('the bolt charges for the wind-up before it travels: no damage lands before wind-up + travel', () => {
    const { g, events } = makeEngine(); quiet(g); put(g, 'warden', 'fire');
    g.cast({ spell: 'arcflash', quality: 90 }); // near-instant travel, so any early hit would be the wind-up leaking
    run(g, CAST_WINDUP - 0.05); expect(of(events, 'hit')).toHaveLength(0);
    run(g, 0.2); expect(of(events, 'hit')).toHaveLength(1);
  });
  it('the bolt launches from where the glyph was drawn', () => {
    const { g } = makeEngine(); quiet(g); put(g, 'warden', 'fire'); g.cast({ spell: 'gale', quality: 90, aim: { x: 0.3, y: 0.7 } });
    expect(g.bolts[0]).toMatchObject({ fromX: 0.3, fromY: 0.7 }); expect(g.bolts[0]!.t).toBeCloseTo(-CAST_WINDUP, 6);
  });
});

describe('difficulty', () => {
  const at = (difficulty: 'easy' | 'medium' | 'hard') => { const g = new GameEngine({ seed: 1, aspect: 1, difficulty }); g.start(); quiet(g); return g; };
  it('defaults to medium, which is the unmodified baseline', () => {
    const g = new GameEngine({ seed: 1 }); expect(g.difficulty).toBe('medium');
    quiet(g); g.start(); const e = put(g, 'hollow', 'fire'); expect(e.maxHp).toBe(ENEMY_BALANCE.hollow.hp);
  });
  it('easy enemies have less health and walk slower; hard ones more and faster', () => {
    const hp = (d: 'easy' | 'medium' | 'hard') => put(at(d), 'hollow', 'fire').maxHp;
    expect(hp('easy')).toBeLessThan(hp('medium')); expect(hp('hard')).toBeGreaterThan(hp('medium'));
    const travel = (d: 'easy' | 'medium' | 'hard') => { const g = at(d); const e = put(g, 'hollow', 'fire', 0.5, 0.3); run(g, 2); return e.y - 0.3; };
    expect(travel('easy')).toBeLessThan(travel('medium')); expect(travel('hard')).toBeGreaterThan(travel('medium'));
  });
  it('the same spell hits harder on easy and softer on hard', () => {
    const dmg = (d: 'easy' | 'medium' | 'hard') => { const g = at(d); const e = put(g, 'hollow', 'water'); e.hp = e.maxHp = 1000; g.cast({ spell: 'cinder', quality: 80 }); run(g, 1.5); return 1000 - e.hp; };
    expect(dmg('easy')).toBeGreaterThan(dmg('medium')); expect(dmg('hard')).toBeLessThan(dmg('medium'));
  });
  it('mana regenerates faster on easy and slower on hard', () => {
    expect(at('easy').mana.regen).toBeGreaterThan(at('medium').mana.regen); expect(at('hard').mana.regen).toBeLessThan(at('medium').mana.regen);
  });
});
