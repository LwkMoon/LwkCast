import { BULWARK, CHANNELER, ENEMY_BALANCE, SCORING, WARD_Y, powerFromQuality } from '@/config/balance';
import { computeDamage, type ElementalSpell } from './combat';
import { breakSeal, interruptBossPattern, updateWarden } from './entities/warden';
import { arenaDist, type Sim } from './sim';
import { ScoringSystem } from './ScoringSystem';
import type { Enemy } from './types';

/* ---------- queries ---------- */
export const aliveEnemies = (sim: Sim): Enemy[] => sim.enemies.filter((e) => !e.dead);

/** An intact Bulwark ward projects an aura that dulls hits on nearby allies. */
export function auraActive(sim: Sim, e: Enemy): boolean {
  if (e.kind === 'bulwark') return false;
  for (const o of sim.enemies) {
    if (o.dead || o.kind !== 'bulwark' || o.shield <= 0) continue;
    if (arenaDist(sim.aspect, e.x, e.y, o.x, o.y) <= BULWARK.auraRadius) return true;
  }
  return false;
}

const mult = (sim: Sim): number => sim.combo.multiplier;

/* ---------- applying effects ---------- */
export function defeat(sim: Sim, e: Enemy): void {
  if (e.dead) return;
  e.dead = true;
  e.hp = 0;
  const base = ENEMY_BALANCE[e.kind].points;
  const last = e.lastHit;
  const pts = sim.scoring.add(ScoringSystem.defeatPoints(base, mult(sim), last?.quality ?? 0, !!last?.effective));
  sim.stats.kills += 1;
  sim.emit({ type: 'enemy-defeated', enemyId: e.id, kind: e.kind, points: pts, x: e.x, y: e.y });
  if (e.boss) {
    sim.stats.bosses += 1;
    sim.emit({ type: 'boss-defeated', enemyId: e.id, tier: e.boss.tier, points: pts });
    // Clear the field of the Warden's remaining shots.
    sim.hostiles.length = 0;
  }
}

export function damageEnemy(sim: Sim, e: Enemy, spell: ElementalSpell, quality: number, factor = 1): void {
  if (e.dead) return;
  const power = powerFromQuality(quality) * sim.mods.spellDamage;
  const res = computeDamage({ spell, power, enemy: e, auraActive: auraActive(sim, e), factor });
  const m = mult(sim);
  let kill = false;
  e.lastHit = { spell, effective: res.effectiveness === 'effective', quality };

  if (res.onSeal && e.boss) {
    e.boss.sealHp -= res.shield;
    if (e.boss.sealHp <= 0) {
      breakSeal(sim, e);
      sim.scoring.add(SCORING.sealBreakReward * m);
    }
  } else if (res.shielded) {
    e.shield -= res.shield;
    if (e.shield <= 0) {
      e.shield = 0;
      e.mode = 'staggered';
      e.modeTimer = BULWARK.staggerSeconds;
      sim.emit({ type: 'shield-break', enemyId: e.id });
      sim.scoring.add(SCORING.shieldBreakReward * m);
    }
  } else {
    e.hp -= res.hp;
    if (e.hp <= 0) kill = true;
  }
  sim.emit({ type: 'hit', enemyId: e.id, spell, damage: res.hp, shieldDamage: res.shield, effectiveness: res.effectiveness, shielded: res.shielded, x: e.x, y: e.y, kill });
  if (kill) defeat(sim, e);
}

export function slowEnemy(sim: Sim, e: Enemy, factor: number, seconds: number): void {
  if (e.dead) return;
  e.slowFactor = Math.min(e.slowFactor && sim.time < e.slowUntil ? e.slowFactor : 1, factor);
  e.slowUntil = Math.max(e.slowUntil, sim.time + seconds);
}

export function knockbackEnemy(sim: Sim, e: Enemy, amount: number, resist: number): void {
  if (e.dead) return;
  e.y = Math.max(0.04, e.y - amount * (e.boss ? resist : 1));
  // Wind breaks a Warden slam wind-up (but not its barrage).
  if (e.boss) interruptBossPattern(sim, e, 'slam');
}

export function staggerEnemy(sim: Sim, e: Enemy, seconds: number): void {
  if (e.dead) return;
  if (e.boss) { interruptBossPattern(sim, e, 'slam'); return; }
  // A charging Channeler is only ever stopped by Null: the counter must be unambiguous.
  if (e.kind === 'channeler' && (e.mode === 'channel' || e.mode === 'cooldown' || e.mode === 'silenced')) return;
  if (e.mode === 'staggered' || e.shield > 0) return;
  e.mode = 'staggered';
  e.modeTimer = seconds;
}

export function interruptChanneler(sim: Sim, e: Enemy): boolean {
  if (e.dead || e.kind !== 'channeler' || e.mode !== 'channel') return false;
  e.mode = 'silenced';
  e.modeTimer = CHANNELER.silencedSeconds;
  sim.stats.interrupts += 1;
  sim.emit({ type: 'interrupt', enemyId: e.id, what: 'channel' });
  sim.scoring.add(SCORING.interruptReward * mult(sim));
  return true;
}

export function cancelHostiles(sim: Sim): number {
  const n = sim.hostiles.length;
  if (n) {
    sim.hostiles.length = 0;
    sim.scoring.add(SCORING.projectileCancelReward * n * mult(sim));
    sim.emit({ type: 'projectiles-cancelled', count: n });
  }
  return n;
}

export function stripShield(sim: Sim, e: Enemy): boolean {
  if (e.dead || e.kind !== 'bulwark' || e.shield <= 0) return false;
  e.shield = 0;
  e.mode = 'staggered';
  e.modeTimer = BULWARK.staggerSeconds;
  sim.emit({ type: 'shield-break', enemyId: e.id });
  sim.scoring.add(SCORING.shieldBreakReward * mult(sim));
  return true;
}

/* ---------- per-step behaviour ---------- */
export function updateEnemies(sim: Sim, dt: number): void {
  for (const e of sim.enemies) {
    if (e.dead) continue;
    const slowed = sim.time < e.slowUntil;
    const adt = dt * (slowed ? e.slowFactor : 1);

    if (e.kind === 'warden') { updateWarden(sim, e, dt); continue; }

    if (e.mode === 'staggered') {
      e.modeTimer -= dt;
      if (e.modeTimer <= 0) e.mode = 'advance';
      continue;
    }

    if (e.kind === 'channeler') { updateChanneler(sim, e, dt, adt); continue; }

    e.y += ENEMY_BALANCE[e.kind].speed * sim.mods.enemySpeed * adt;
    if (e.y >= WARD_Y) {
      e.dead = true;
      sim.hitWard(e.kind);
    }
  }
}

function updateChanneler(sim: Sim, e: Enemy, dt: number, adt: number): void {
  switch (e.mode) {
    case 'advance':
      e.y += ENEMY_BALANCE.channeler.speed * sim.mods.enemySpeed * adt;
      if (e.y >= CHANNELER.stopY) {
        e.y = CHANNELER.stopY;
        e.mode = 'channel';
        e.modeTimer = CHANNELER.channelSeconds;
        sim.emit({ type: 'telegraph', enemyId: e.id, pattern: 'channel', duration: CHANNELER.channelSeconds });
      }
      break;
    case 'channel':
      e.modeTimer -= adt;
      if (e.modeTimer <= 0) {
        sim.hostiles.push({ id: sim.nextId(), x: e.x, y: e.y + 0.03, vx: (0.5 - e.x) * 0.12, vy: CHANNELER.projectileSpeed, sourceId: e.id, delay: 0 });
        sim.emit({ type: 'hostile-launch', sourceId: e.id });
        e.mode = 'cooldown';
        e.modeTimer = CHANNELER.cooldownSeconds;
      }
      break;
    case 'cooldown':
    case 'silenced':
      e.modeTimer -= e.mode === 'silenced' ? dt : adt;
      if (e.modeTimer <= 0) {
        e.mode = 'channel';
        e.modeTimer = CHANNELER.channelSeconds;
        sim.emit({ type: 'telegraph', enemyId: e.id, pattern: 'channel', duration: CHANNELER.channelSeconds });
      }
      break;
    default:
      break;
  }
}

export function updateHostiles(sim: Sim, dt: number): void {
  for (let i = sim.hostiles.length - 1; i >= 0; i--) {
    const h = sim.hostiles[i]!;
    if (h.delay > 0) { h.delay -= dt; continue; }
    const k = sim.mods.hostileSpeed;
    h.x = Math.min(1, Math.max(0, h.x + (h.vx * k * dt) / sim.aspect));
    h.y += h.vy * k * dt;
    if (h.y >= WARD_Y) {
      sim.hostiles.splice(i, 1);
      sim.hitWard('projectile');
    }
  }
}

