import { SCORING, WAVE, type EnemyKind } from '@/config/balance';
import type { Sim } from './sim';

export interface SpawnEvent {
  at: number;
  kind: EnemyKind;
  x: number;
  /** Boss tier when kind === 'warden'. */
  tier?: number;
}

export const isBossWave = (wave: number): boolean => wave > 0 && wave % WAVE.bossEvery === 0;
export const bossTier = (wave: number): number => Math.floor(wave / WAVE.bossEvery);

const COST: Record<Exclude<EnemyKind, 'warden'>, number> = { hollow: 1, ravager: 2, channeler: 3, bulwark: 4 };

export function unlockedKinds(wave: number): Array<Exclude<EnemyKind, 'warden'>> {
  const kinds: Array<Exclude<EnemyKind, 'warden'>> = ['hollow'];
  if (wave >= WAVE.unlock.ravager) kinds.push('ravager');
  if (wave >= WAVE.unlock.channeler) kinds.push('channeler');
  if (wave >= WAVE.unlock.bulwark) kinds.push('bulwark');
  return kinds;
}

const WEIGHT: Record<Exclude<EnemyKind, 'warden'>, number> = { hollow: 5, ravager: 3, channeler: 2, bulwark: 1.6 };

/**
 * Wave composition. Difficulty rises through WHAT arrives and WHEN, not just bigger numbers:
 *   waves 1–1: Hollows only        wave 2+: Ravagers   wave 4+: Channelers
 *   wave 7+: Bulwarks              wave 9+: coordinated multi-threat groups
 *   every 5th wave: a Warden (with periodic adds handled by the boss itself)
 */
export function composeWave(wave: number, rng: () => number, tutorial = false): { spawns: SpawnEvent[]; boss: boolean } {
  if (tutorial && wave === 1) return { spawns: [{ at: 0.8, kind: 'hollow', x: 0.5 }], boss: false };
  if (isBossWave(wave)) return { spawns: [{ at: 0.5, kind: 'warden', x: 0.5, tier: bossTier(wave) }], boss: true };

  const kinds = unlockedKinds(wave);
  const budget = Math.round(4 + 2.2 * wave);
  const gap = Math.max(1.1, 3.4 - 0.14 * wave);
  const spawns: SpawnEvent[] = [];
  let t = 1;
  let spent = 0;
  let lastX = 0.5;
  const placeX = (): number => {
    let x = 0.12 + rng() * 0.76;
    for (let tries = 0; tries < 4 && Math.abs(x - lastX) < 0.18; tries++) x = 0.12 + rng() * 0.76;
    lastX = x;
    return x;
  };

  // Introduce a newly unlocked kind early and clearly, once.
  const fresh = kinds.filter((k) => (k === 'ravager' && wave === WAVE.unlock.ravager) || (k === 'channeler' && wave === WAVE.unlock.channeler) || (k === 'bulwark' && wave === WAVE.unlock.bulwark));
  for (const k of fresh) { spawns.push({ at: t + gap, kind: k, x: placeX() }); spent += COST[k]; t += gap * 1.6; }

  // Coordinated threats from wave 9.
  if (wave >= 9 && rng() < 0.6) {
    const gx = placeX();
    if (rng() < 0.5) {
      spawns.push({ at: t, kind: 'bulwark', x: gx }, { at: t + 0.4, kind: 'hollow', x: Math.max(0.1, gx - 0.2) }, { at: t + 0.7, kind: 'hollow', x: Math.min(0.9, gx + 0.2) });
      spent += COST.bulwark + 2 * COST.hollow;
    } else {
      spawns.push({ at: t, kind: 'channeler', x: gx }, { at: t + 1.2, kind: 'ravager', x: placeX() }, { at: t + 1.6, kind: 'ravager', x: placeX() });
      spent += COST.channeler + 2 * COST.ravager;
    }
    t += gap * 2;
  }

  while (spent < budget) {
    const pool = kinds.filter((k) => COST[k] <= budget - spent + 1);
    const total = pool.reduce((a, k) => a + WEIGHT[k], 0);
    let r = rng() * total;
    let pick = pool[0]!;
    for (const k of pool) { r -= WEIGHT[k]; if (r <= 0) { pick = k; break; } }
    spawns.push({ at: t, kind: pick, x: placeX() });
    spent += COST[pick];
    t += gap * (0.75 + rng() * 0.5);
  }
  spawns.sort((a, b) => a.at - b.at);
  return { spawns, boss: false };
}

export type WavePhase = 'intermission' | 'active';

export class WaveManager {
  wave = 0;
  phase: WavePhase = 'intermission';
  /** Intermission countdown, or elapsed time within an active wave. */
  timer = 1.5;
  boss = false;
  private schedule: SpawnEvent[] = [];
  private next = 0;
  private tutorial: boolean;

  constructor(tutorial = false) { this.tutorial = tutorial; }

  get intermissionRemaining(): number { return this.phase === 'intermission' ? Math.max(0, this.timer) : 0; }
  get pendingSpawns(): number { return this.schedule.length - this.next; }

  update(sim: Sim, dt: number): void {
    if (this.phase === 'intermission') {
      this.timer -= dt;
      if (this.timer <= 0) this.startWave(sim);
      return;
    }
    this.timer += dt;
    while (this.next < this.schedule.length && this.schedule[this.next]!.at <= this.timer) {
      const s = this.schedule[this.next++]!;
      sim.spawn(s.kind, s.x, s.tier ? { tier: s.tier } : undefined);
    }
    const remaining = sim.enemies.filter((e) => !e.dead).length;
    const allSpawned = this.next >= this.schedule.length;
    const cleared = allSpawned && (this.boss ? remaining === 0 : remaining <= WAVE.startNextWhenRemainingAtMost);
    const timedOut = !this.boss && allSpawned && this.timer > WAVE.maxDuration;
    if (cleared || timedOut) {
      const bonus = remaining === 0 ? SCORING.waveClearBonus * this.wave : 0;
      if (bonus) sim.scoring.add(bonus * sim.combo.multiplier);
      sim.emit({ type: 'wave-clear', wave: this.wave, bonus });
      this.phase = 'intermission';
      this.timer = WAVE.intermission;
    }
  }

  private startWave(sim: Sim): void {
    this.wave += 1;
    sim.wave = this.wave;
    const c = composeWave(this.wave, sim.rng, this.tutorial);
    this.schedule = c.spawns;
    this.boss = c.boss;
    this.next = 0;
    this.phase = 'active';
    this.timer = 0;
    sim.emit({ type: 'wave-start', wave: this.wave, boss: c.boss });
  }
}
