import { CAST_RECOVERY, CAST_WINDUP, SCORING, SPELL_BALANCE, WARDEN, powerFromQuality, spellCost } from '@/config/balance';
import { SPELLS } from '@/config/spells';
import { isElementalSpell } from './combat';
import { aliveEnemies, cancelHostiles, damageEnemy, interruptChanneler, knockbackEnemy, slowEnemy, staggerEnemy, stripShield } from './EnemyManager';
import { interruptBossPattern } from './entities/warden';
import { arenaDist, type Sim } from './sim';
import type { CastOutcome, CastRequest, Enemy } from './types';

/** Radius around where the glyph was drawn within which an enemy counts as aimed at. */
export const AIM_RADIUS = 0.2;

/**
 * Target choice. Draw the glyph over an enemy to aim at it; otherwise the spell goes to the most
 * advanced (most threatening) enemy. Aiming is a skill, never a requirement.
 */
export function pickTarget(sim: Sim, aim?: { x: number; y: number }): Enemy | null {
  const alive = aliveEnemies(sim);
  if (alive.length === 0) return null;
  if (aim) {
    let best: Enemy | null = null;
    let bestD = AIM_RADIUS;
    for (const e of alive) {
      const d = arenaDist(sim.aspect, aim.x, aim.y, e.x, e.y);
      if (d < bestD) { best = e; bestD = d; }
    }
    if (best) return best;
  }
  return alive.reduce((a, b) => (b.y > a.y ? b : a));
}

/** Is there anything Null can actually undo right now? */
export function nullHasEffect(sim: Sim): boolean {
  if (sim.hostiles.length > 0) return true;
  return aliveEnemies(sim).some((e) =>
    (e.kind === 'channeler' && e.mode === 'channel') ||
    (e.kind === 'bulwark' && e.shield > 0) ||
    (e.boss && (e.boss.sealHp > 0 || (e.boss.telegraphTotal > 0 && e.boss.timer > 0))));
}

export interface SpellState { recoveryUntil: number }

/**
 * Validates and performs a cast. Statistics (mana, casts, combo, accuracy) change ONLY after every
 * check has passed, so a rejected cast can never be counted.
 */
export function castSpell(sim: Sim, state: SpellState, req: CastRequest, active: boolean): CastOutcome {
  const reject = (reason: Extract<CastOutcome, { accepted: false }>['reason']): CastOutcome => {
    sim.emit({ type: 'cast-rejected', reason, spell: req.spell });
    return { accepted: false, reason };
  };
  if (!active) return reject('inactive');
  if (!(req.spell in SPELLS)) return reject('invalid-spell');
  if (sim.time < state.recoveryUntil) return reject('recovering');
  const cost = spellCost(req.spell);
  if (!sim.mana.canAfford(cost)) return reject('no-mana');

  const quality = Math.max(0, Math.min(100, Number.isFinite(req.quality) ? req.quality : 0));
  const aim = req.aim ?? { x: 0.5, y: 0.5 };

  let target: Enemy | null = null;
  if (isElementalSpell(req.spell)) {
    target = pickTarget(sim, req.aim);
    if (!target) return reject('no-target');
  } else if (!nullHasEffect(sim)) {
    return reject('no-target');
  }

  // ---- accepted: from here on everything counts ----
  sim.mana.spend(cost);
  state.recoveryUntil = sim.time + CAST_RECOVERY;
  const power = powerFromQuality(quality);
  sim.stats.casts += 1;
  sim.stats.accuracySum += quality;
  if (quality >= 95) sim.stats.perfectCasts += 1;
  sim.emit({ type: 'cast', spell: req.spell, quality, power, targetId: target?.id ?? null, aimX: aim.x, aimY: aim.y });

  const reg = sim.combo.register(req.spell, sim.time);
  sim.emit({ type: 'combo', chain: reg.chain, multiplier: reg.multiplier });

  if (isElementalSpell(req.spell) && target) {
    const b = SPELL_BALANCE[req.spell];
    sim.bolts.push({
      id: sim.nextId(), spell: req.spell, quality, power, targetId: target.id,
      fromX: req.aim?.x ?? 0.5, fromY: req.aim?.y ?? 0.9, toX: target.x, toY: target.y, t: -CAST_WINDUP, duration: b.travel,
    });
  } else {
    resolveNull(sim, aim);
  }
  return { accepted: true, targetId: target?.id ?? null, power, cost };
}

/** Null: silence every charging Channeler and Warden wind-up, erase hostile shots, strip one ward, weaken a seal. */
function resolveNull(sim: Sim, aim: { x: number; y: number }): void {
  for (const e of aliveEnemies(sim)) {
    if (e.kind === 'channeler') interruptChanneler(sim, e);
    if (e.boss) {
      if (interruptBossPattern(sim, e)) {
        sim.stats.interrupts += 1;
        sim.scoring.add(SCORING.interruptReward * sim.combo.multiplier);
      }
      if (e.boss.sealHp > 0) {
        e.boss.sealHp -= WARDEN.sealHp * WARDEN.nullSealFraction;
        if (e.boss.sealHp <= 0) e.boss.sealHp = 1; // Null weakens the seal but cannot finish it on its own
      }
    }
  }
  cancelHostiles(sim);
  // One Bulwark ward per cast: the one nearest where the glyph was drawn.
  const wards = aliveEnemies(sim).filter((e) => e.kind === 'bulwark' && e.shield > 0);
  if (wards.length) {
    const t = wards.reduce((a, b) => (arenaDist(sim.aspect, aim.x, aim.y, b.x, b.y) < arenaDist(sim.aspect, aim.x, aim.y, a.x, a.y) ? b : a));
    stripShield(sim, t);
  }
}

export function updateBolts(sim: Sim, dt: number): void {
  for (let i = sim.bolts.length - 1; i >= 0; i--) {
    const bolt = sim.bolts[i]!;
    const target = sim.enemies.find((e) => e.id === bolt.targetId);
    if (target && !target.dead) { bolt.toX = target.x; bolt.toY = target.y; }
    bolt.t += dt;
    if (bolt.t < bolt.duration) continue; // negative t = still charging inside the magic circle
    sim.bolts.splice(i, 1);
    resolveBolt(sim, bolt, target && !target.dead ? target : null);
  }
}

function resolveBolt(sim: Sim, bolt: import('./types').Bolt, target: Enemy | null): void {
  const b = SPELL_BALANCE[bolt.spell];
  const q = bolt.quality;
  const scale = bolt.power; // intensity of secondary effects follows quality too
  const near = (cx: number, cy: number, r: number, skip?: Enemy): Enemy[] =>
    aliveEnemies(sim).filter((e) => e !== skip && arenaDist(sim.aspect, e.x, e.y, cx, cy) <= r);

  if (target) damageEnemy(sim, target, bolt.spell, q);

  if (b.splashRadius) {
    for (const e of near(bolt.toX, bolt.toY, b.splashRadius, target ?? undefined)) damageEnemy(sim, e, bolt.spell, q, b.splashFactor ?? 0.5);
  }
  if (b.slow) {
    const strength = Math.max(0.25, 1 - (1 - b.slow.factor) * Math.min(1.2, scale));
    const group = target ? [target, ...near(target.x, target.y, b.slow.radius, target)] : near(bolt.toX, bolt.toY, b.slow.radius);
    for (const e of group) slowEnemy(sim, e, strength, b.slow.seconds);
  }
  if (b.knockback && target) knockbackEnemy(sim, target, b.knockback * Math.min(1.2, scale), WARDEN.knockbackResist);
  if (b.stagger && target) staggerEnemy(sim, target, b.stagger);
  if (b.chain && target) {
    const others = near(target.x, target.y, b.chain.radius, target).sort((a, c) =>
      arenaDist(sim.aspect, a.x, a.y, target.x, target.y) - arenaDist(sim.aspect, c.x, c.y, target.x, target.y));
    if (others[0]) damageEnemy(sim, others[0], bolt.spell, q, b.chain.factor);
  }
}

