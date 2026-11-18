import { describe, expect, it } from 'vitest';
import { EFFECTIVE_MULTIPLIER, RESISTED_MULTIPLIER, effectiveness, multiplierFor, profileFor, RESISTANCE_FOR_WEAKNESS } from '@/config/elements';
import { DAMAGE_ELEMENTS, SPELLS, SPELL_FOR_ELEMENT, SPELL_IDS } from '@/config/spells';
import { SPELL_BALANCE, powerFromQuality, qualityScoreBonus, spellCost } from '@/config/balance';
import { computeDamage } from '@/game/combat';
import { createEnemy } from '@/game/entities/enemies';
import { ManaSystem } from '@/game/ManaSystem';
import { ComboSystem } from '@/game/ComboSystem';
import { ScoringSystem } from '@/game/ScoringSystem';
import type { DamageElement } from '@/config/spells';
import type { EnemyKind } from '@/config/balance';

const mk = (kind: EnemyKind, weakness: DamageElement, wave = 1) => createEnemy({ id: 1, kind, x: 0.5, weakness, wave, time: 0 });

describe('spell costs and config', () => {
  it('matches the specified initial costs', () => {
    expect(SPELL_IDS.map(spellCost)).toEqual([18, 22, 16, 24, 26, 32]);
    for (const id of SPELL_IDS) expect(SPELLS[id].cost).toBe(spellCost(id));
  });
  it('every damage element has exactly one spell, and Null is anti-magic', () => {
    for (const el of DAMAGE_ELEMENTS) expect(SPELLS[SPELL_FOR_ELEMENT[el]].element).toBe(el);
    expect(SPELLS.null.element).toBe('antimagic');
  });
});

describe('elemental effectiveness table', () => {
  it('weakness is effective, its resistance is resisted, everything else is normal', () => {
    for (const w of DAMAGE_ELEMENTS) {
      const p = profileFor(w);
      expect(effectiveness(w, p)).toBe('effective');
      expect(effectiveness(RESISTANCE_FOR_WEAKNESS[w], p)).toBe('resisted');
      const others = DAMAGE_ELEMENTS.filter((e) => e !== w && e !== RESISTANCE_FOR_WEAKNESS[w]);
      for (const o of others) expect(effectiveness(o, p)).toBe('normal');
    }
  });
  it('a weakness is never also its own resistance, and the wheel is a permutation', () => {
    expect(new Set(DAMAGE_ELEMENTS.map((w) => RESISTANCE_FOR_WEAKNESS[w])).size).toBe(5);
    for (const w of DAMAGE_ELEMENTS) expect(RESISTANCE_FOR_WEAKNESS[w]).not.toBe(w);
  });
  it('anti-magic never participates in the table', () => { expect(effectiveness('antimagic', profileFor('fire'))).toBe('normal'); });
  it('uses the documented multipliers', () => { expect(multiplierFor('effective')).toBe(EFFECTIVE_MULTIPLIER); expect(multiplierFor('resisted')).toBe(RESISTED_MULTIPLIER); expect(multiplierFor('normal')).toBe(1); });
});

describe('damage calculation', () => {
  const dmg = (spell: Parameters<typeof computeDamage>[0]['spell'], e = mk('hollow', 'fire'), q = 70, extra = {}) =>
    computeDamage({ spell, power: powerFromQuality(q), enemy: e, auraActive: false, ...extra });

  it('weakness hits do double damage; resisted hits do about half', () => {
    // wheel: weak-to-fire resists water; weak-to-wind resists fire; weak-to-water resists lightning
    const effective = dmg('cinder', mk('hollow', 'fire'));
    const normal = dmg('cinder', mk('hollow', 'water')); // fire is neither the weakness nor the resistance (lightning)
    const resisted = dmg('cinder', mk('hollow', 'wind'));
    expect(effective.effectiveness).toBe('effective'); expect(normal.effectiveness).toBe('normal'); expect(resisted.effectiveness).toBe('resisted');
    expect(effective.hp / normal.hp).toBeCloseTo(EFFECTIVE_MULTIPLIER, 5);
    expect(resisted.hp / normal.hp).toBeCloseTo(RESISTED_MULTIPLIER, 5);
  });
  it('drawing quality scales power: unstable casts do less, perfect casts more', () => {
    expect(powerFromQuality(100)).toBeGreaterThan(powerFromQuality(70)); expect(powerFromQuality(70)).toBeGreaterThan(powerFromQuality(55));
    expect(powerFromQuality(70)).toBeCloseTo(1.005, 2);
    expect(dmg('stoneward', mk('hollow', 'wind'), 100).hp).toBeGreaterThan(dmg('stoneward', mk('hollow', 'wind'), 55).hp);
  });
  it('quality bonus tiers', () => { expect(qualityScoreBonus(96)).toBe(0.25); expect(qualityScoreBonus(86)).toBe(0.15); expect(qualityScoreBonus(72)).toBe(0.05); expect(qualityScoreBonus(60)).toBe(0); });
  it('a Bulwark ward soaks all damage: none reaches health while it stands', () => {
    const b = mk('bulwark', 'fire'); const r = dmg('cinder', b);
    expect(r.shielded).toBe(true); expect(r.hp).toBe(0); expect(r.shield).toBeGreaterThan(0);
  });
  it('Stoneward is the ward-breaker: far more ward damage than any other spell of similar power', () => {
    const b = mk('bulwark', 'lightning');
    const stone = dmg('stoneward', b).shield;
    for (const s of ['cinder', 'undertow', 'gale'] as const) expect(stone).toBeGreaterThan(dmg(s, b).shield * 2);
  });
  it('a stunned Bulwark (ward broken) takes extra damage', () => {
    const b = mk('bulwark', 'wind'); b.shield = 0;
    const normal = dmg('cinder', b).hp; b.mode = 'staggered';
    expect(dmg('cinder', b).hp).toBeCloseTo(normal * 1.5, 5);
  });
  it('silenced Channelers are vulnerable', () => {
    const c = mk('channeler', 'wind'); const n = dmg('cinder', c).hp; c.mode = 'silenced'; expect(dmg('cinder', c).hp).toBeCloseTo(n * 1.5, 5);
  });
  it('the Bulwark aura dulls hits on nearby allies but not on the Bulwark itself', () => {
    const h = mk('hollow', 'wind'); const a = computeDamage({ spell: 'cinder', power: 1, enemy: h, auraActive: true }).hp; const n = computeDamage({ spell: 'cinder', power: 1, enemy: h, auraActive: false }).hp;
    expect(a / n).toBeCloseTo(0.7, 5);
    const b = mk('bulwark', 'wind'); b.shield = 0;
    expect(computeDamage({ spell: 'cinder', power: 1, enemy: b, auraActive: true }).hp).toBe(computeDamage({ spell: 'cinder', power: 1, enemy: b, auraActive: false }).hp);
  });
  it('splash/chain falloff factor applies', () => {
    const h = mk('hollow', 'wind'); expect(dmg('arcflash', h, 70, { factor: 0.4 }).hp / dmg('arcflash', h).hp).toBeCloseTo(0.4, 5);
  });
  it('Warden seal: only the sealed element hurts; stoneward bonus; others barely scratch', () => {
    const w = mk('warden', 'fire'); w.boss!.sealElement = 'water'; w.boss!.sealHp = 90;
    const right = dmg('undertow', w); const wrong = dmg('cinder', w);
    expect(right.onSeal && wrong.onSeal).toBe(true); expect(right.hp).toBe(0);
    expect(right.shield / wrong.shield).toBeCloseTo((SPELL_BALANCE.undertow.damage * 2) / (SPELL_BALANCE.cinder.damage * 0.2), 5);
    expect(right.effectiveness).toBe('effective'); expect(wrong.effectiveness).toBe('resisted');
  });
  it('an opened Warden takes double damage', () => {
    const w = mk('warden', 'wind'); const closed = dmg('cinder', w).hp; w.boss!.openingTimer = 3; expect(dmg('cinder', w).hp).toBeCloseTo(closed * 2, 5);
  });
  it('spell balance sanity: Gale is fastest, Stoneward slowest and heaviest, Arcflash near-instant', () => {
    expect(SPELL_BALANCE.gale.travel).toBeLessThan(SPELL_BALANCE.cinder.travel); expect(SPELL_BALANCE.stoneward.travel).toBeGreaterThan(SPELL_BALANCE.undertow.travel);
    expect(SPELL_BALANCE.stoneward.damage).toBeGreaterThan(SPELL_BALANCE.arcflash.damage); expect(SPELL_BALANCE.arcflash.travel).toBeLessThan(0.1);
  });
});

describe('mana', () => {
  it('starts full, regenerates ~8/s, never exceeds max', () => {
    const m = new ManaSystem(); expect(m.value).toBe(100); m.spend(50); m.update(1); expect(m.value).toBeCloseTo(58, 5); m.update(100); expect(m.value).toBe(100);
  });
  it('refuses unaffordable spends without changing mana', () => { const m = new ManaSystem(); m.spend(90); expect(m.spend(32)).toBe(false); expect(m.value).toBeCloseTo(10, 5); });
  it('reports time until affordable', () => { const m = new ManaSystem(); m.spend(100); expect(m.secondsUntil(32)).toBeCloseTo(4, 5); });
});

describe('combo', () => {
  it('different spells extend the chain up to ×5; repeating does not', () => {
    const c = new ComboSystem();
    expect(c.register('cinder', 0).multiplier).toBe(1);
    expect(c.register('cinder', 1).multiplier).toBe(1);
    expect(c.register('gale', 2).multiplier).toBe(2);
    expect(c.register('gale', 3).multiplier).toBe(2);
    expect(c.register('stoneward', 4).multiplier).toBe(3);
    expect(c.register('arcflash', 5).multiplier).toBe(4);
    expect(c.register('undertow', 6).multiplier).toBe(5);
    expect(c.register('null', 7).multiplier).toBe(5);
    expect(c.register('cinder', 8).multiplier).toBe(5);
    expect(c.best).toBe(5);
  });
  it('lapses after the 4 second window', () => {
    const c = new ComboSystem(); c.register('cinder', 0); c.register('gale', 1);
    expect(c.update(4.9)).toBe(false); expect(c.multiplier).toBe(2);
    expect(c.update(5.1)).toBe(true); expect(c.multiplier).toBe(1); expect(c.chain).toBe(0);
  });
  it('a cast after the window starts a fresh chain even without an update tick', () => {
    const c = new ComboSystem(); c.register('cinder', 0); c.register('gale', 1); expect(c.register('stoneward', 10).chain).toBe(1);
  });
  it('same-spell repeat refreshes the window', () => {
    const c = new ComboSystem(); c.register('cinder', 0); c.register('gale', 1); c.register('gale', 4.5); expect(c.update(8)).toBe(false); expect(c.multiplier).toBe(2);
  });
});

describe('scoring', () => {
  it('multiplies by combo, adds accuracy bonus and a weakness-finisher bonus', () => {
    expect(ScoringSystem.defeatPoints(100, 1, 50, false)).toBe(100);
    expect(ScoringSystem.defeatPoints(100, 3, 50, false)).toBe(300);
    expect(ScoringSystem.defeatPoints(100, 1, 96, false)).toBe(125);
    expect(ScoringSystem.defeatPoints(100, 2, 50, true)).toBe(200 + 80);
  });
  it('never goes negative or fractional', () => { const s = new ScoringSystem(); s.add(-5); s.add(10.6); expect(s.score).toBe(11); });
});

describe('Grimoire element wheel copy is derived from the real table', () => {
  it('every weakness maps to exactly one resisted element, matching what combat actually does', () => {
    for (const w of DAMAGE_ELEMENTS) {
      const enemy = createEnemy({ id: 1, kind: 'hollow', x: 0.5, weakness: w, wave: 1, time: 0 });
      const resisted = DAMAGE_ELEMENTS.filter((el) => computeDamage({ spell: SPELL_FOR_ELEMENT[el], power: 1, enemy, auraActive: false }).effectiveness === 'resisted');
      expect(resisted).toEqual([RESISTANCE_FOR_WEAKNESS[w]]);
    }
  });
});
