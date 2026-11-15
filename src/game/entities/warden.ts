import { WARDEN, type EnemyKind } from '@/config/balance';
import { DAMAGE_ELEMENTS, type DamageElement } from '@/config/spells';
import type { Sim } from '../sim';
import type { BossPattern, Enemy } from '../types';

/** Pattern rotation. `seal-up` is skipped while a seal is up or the Warden is open. */
const ROTATION: BossPattern[] = ['seal-up', 'barrage', 'slam', 'barrage', 'slam'];

const telegraphDuration = (p: BossPattern): number => (p === 'barrage' ? WARDEN.telegraph.barrage : p === 'slam' ? WARDEN.telegraph.slam : 0);

function pickSealElement(sim: Sim, current: DamageElement | null): DamageElement {
  const options = DAMAGE_ELEMENTS.filter((e) => e !== current);
  return options[Math.floor(sim.rng() * options.length)]!;
}

export function bossIsTelegraphing(e: Enemy, pattern?: BossPattern): boolean {
  const b = e.boss;
  if (!b || b.telegraphTotal <= 0 || b.timer <= 0) return false;
  return pattern ? b.pattern === pattern : b.pattern === 'barrage' || b.pattern === 'slam';
}

/** Cancel the current telegraph and go back to idle. Returns which pattern was cancelled, if any. */
export function interruptBossPattern(sim: Sim, e: Enemy, only?: BossPattern): 'barrage' | 'slam' | null {
  const b = e.boss;
  if (!b || !bossIsTelegraphing(e, only)) return null;
  const was = b.pattern as 'barrage' | 'slam';
  b.pattern = 'idle';
  b.telegraphTotal = 0;
  b.timer = WARDEN.idleBetweenPatterns;
  sim.emit({ type: 'interrupt', enemyId: e.id, what: was });
  return was;
}

export function updateWarden(sim: Sim, e: Enemy, dt: number): void {
  const b = e.boss!;
  const slowed = sim.time < e.slowUntil;
  // Undertow stretches the Warden's timers: it buys the player time.
  const tdt = dt * (slowed ? 1 / WARDEN.undertowIdleStretch : 1);

  // Descend into position, then hold.
  if (e.y < WARDEN.stopY) e.y = Math.min(WARDEN.stopY, e.y + 0.07 * dt);
  if (b.introTimer > 0) { b.introTimer -= dt; return; }

  if (b.sealHp > 0) {
    b.sealTimer -= dt;
    if (b.sealTimer <= 0) { b.sealHp = 0; b.sealElement = null; }
  }
  if (b.openingTimer > 0) {
    b.openingTimer -= dt;
    return; // wide open: no attacks, no adds
  }

  // Hostile adds arrive periodically.
  b.addTimer -= dt;
  if (b.addTimer <= 0) {
    b.addTimer = WARDEN.addInterval;
    const kind: EnemyKind = b.tier >= 2 && sim.rng() < 0.5 ? 'ravager' : 'hollow';
    sim.spawn(kind, 0.18 + sim.rng() * 0.64);
    if (b.tier >= 2) sim.spawn('hollow', 0.18 + sim.rng() * 0.64);
  }

  // Pending barrage shots.
  if (b.barrageLeft > 0) {
    b.barrageGap -= tdt;
    if (b.barrageGap <= 0) {
      const index = WARDEN.barrageProjectiles - b.barrageLeft;
      const fan = (index - (WARDEN.barrageProjectiles - 1) / 2) * 0.12;
      sim.hostiles.push({ id: sim.nextId(), x: e.x, y: e.y + 0.04, vx: fan, vy: WARDEN.projectileSpeed, sourceId: e.id, delay: 0 });
      sim.emit({ type: 'hostile-launch', sourceId: e.id });
      b.barrageLeft -= 1;
      b.barrageGap = WARDEN.barrageStagger;
    }
  }

  if (b.pattern === 'barrage' || b.pattern === 'slam') {
    b.timer -= tdt;
    if (b.timer > 0) return;
    if (b.pattern === 'barrage') { b.barrageLeft = WARDEN.barrageProjectiles; b.barrageGap = 0; }
    else { sim.hitWard('warden'); }
    b.pattern = 'idle';
    b.telegraphTotal = 0;
    b.timer = WARDEN.idleBetweenPatterns;
    return;
  }

  // idle → choose the next pattern
  b.timer -= tdt;
  if (b.timer > 0) return;
  let next = ROTATION[b.cycle % ROTATION.length]!;
  b.cycle += 1;
  if (next === 'seal-up' && b.sealHp > 0) {
    next = ROTATION[b.cycle % ROTATION.length]!;
    b.cycle += 1;
  }
  if (next === 'seal-up') {
    const el = pickSealElement(sim, b.sealElement);
    b.sealElement = el;
    b.sealHp = WARDEN.sealHp * (1 + 0.3 * (b.tier - 1));
    b.sealTimer = WARDEN.sealRaisedSeconds;
    b.pattern = 'idle';
    b.timer = 1.2;
    sim.emit({ type: 'seal-up', enemyId: e.id, element: el });
    return;
  }
  b.pattern = next;
  b.telegraphTotal = telegraphDuration(next);
  b.timer = b.telegraphTotal;
  sim.emit({ type: 'telegraph', enemyId: e.id, pattern: next, duration: b.telegraphTotal });
}

/** Called by combat when a seal's health reaches zero. */
export function breakSeal(sim: Sim, e: Enemy): void {
  const b = e.boss!;
  b.sealHp = 0;
  b.sealElement = null;
  b.sealTimer = 0;
  b.openingTimer = WARDEN.openingSeconds;
  // The Warden is stunned mid-pattern.
  b.pattern = 'idle';
  b.telegraphTotal = 0;
  b.timer = WARDEN.idleBetweenPatterns;
  sim.emit({ type: 'seal-break', enemyId: e.id });
}

