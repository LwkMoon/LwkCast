import type { DifficultyProfile, EnemyKind } from '@/config/balance';
import type { DamageElement } from '@/config/spells';
import type { ComboSystem } from './ComboSystem';
import type { ManaSystem } from './ManaSystem';
import type { ScoringSystem } from './ScoringSystem';
import type { Bolt, Enemy, GameEvent, HostileProjectile } from './types';

export interface SessionStats {
  kills: number;
  bosses: number;
  interrupts: number;
  perfectCasts: number;
  casts: number;
  accuracySum: number;
}

/** What the subsystems may touch. GameEngine implements it; tests can supply their own. */
export interface Sim {
  time: number;
  aspect: number;
  rng: () => number;
  wave: number;
  ward: number;
  enemies: Enemy[];
  hostiles: HostileProjectile[];
  bolts: Bolt[];
  mana: ManaSystem;
  combo: ComboSystem;
  scoring: ScoringSystem;
  stats: SessionStats;
  /** Difficulty multipliers for this session (all 1 on medium). */
  mods: DifficultyProfile;
  emit(e: GameEvent): void;
  nextId(): number;
  /** Strike the ward. Ends the session at zero. */
  hitWard(source: EnemyKind | 'projectile'): void;
  spawn(kind: EnemyKind, x: number, opts?: { weakness?: DamageElement; tier?: number }): Enemy;
  nextWeakness(): DamageElement;
}

/** Isotropic distance between two arena points (x is a fraction of width, y a fraction of height). */
export const arenaDist = (aspect: number, ax: number, ay: number, bx: number, by: number): number => Math.hypot((ax - bx) * aspect, ay - by);
