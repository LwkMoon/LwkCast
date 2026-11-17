import type { DamageElement, SpellId } from '@/config/spells';
import type { EnemyKind } from '@/config/balance';

export type EnemyMode = 'advance' | 'channel' | 'cooldown' | 'silenced' | 'staggered';
export type BossPattern = 'barrage' | 'slam' | 'seal-up' | 'idle';

export interface BossState {
  tier: number;
  pattern: BossPattern;
  /** Remaining time on the current telegraph or idle. */
  timer: number;
  telegraphTotal: number;
  /** Index into the pattern rotation. */
  cycle: number;
  sealElement: DamageElement | null;
  sealHp: number;
  sealTimer: number;
  openingTimer: number;
  addTimer: number;
  barrageLeft: number;
  barrageGap: number;
  introTimer: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  weakness: DamageElement;
  resistance: DamageElement | null;
  mode: EnemyMode;
  modeTimer: number;
  slowUntil: number;
  slowFactor: number;
  shield: number;
  maxShield: number;
  /** Time (sim clock) the enemy appeared, for entrance animation. */
  born: number;
  /** Set on defeat so the renderer can play a death effect; removed next step. */
  dead: boolean;
  boss?: BossState;
  /** Last hit info, for kill attribution. */
  lastHit?: { spell: SpellId; effective: boolean; quality: number };
}

export interface HostileProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  sourceId: number;
  /** Seconds left before the shot begins moving (barrage stagger). */
  delay: number;
}

export interface Bolt {
  id: number;
  spell: Exclude<SpellId, 'null'>;
  quality: number;
  power: number;
  targetId: number;
  /** Where the bolt launched and lands (target position tracked until impact). */
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** Seconds since launch; starts negative during the cast wind-up. */
  t: number;
  duration: number;
}

export type RejectReason = 'inactive' | 'no-mana' | 'recovering' | 'no-target' | 'invalid-spell';

export type GameEvent =
  | { type: 'wave-start'; wave: number; boss: boolean }
  | { type: 'wave-clear'; wave: number; bonus: number }
  | { type: 'enemy-spawn'; enemyId: number; kind: EnemyKind }
  | { type: 'cast'; spell: SpellId; quality: number; power: number; targetId: number | null; aimX: number; aimY: number }
  | { type: 'cast-rejected'; reason: RejectReason; spell?: SpellId }
  | { type: 'hit'; enemyId: number; spell: SpellId; damage: number; shieldDamage: number; effectiveness: 'effective' | 'normal' | 'resisted'; shielded: boolean; x: number; y: number; kill: boolean }
  | { type: 'shield-break'; enemyId: number }
  | { type: 'interrupt'; enemyId: number; what: 'channel' | 'slam' | 'barrage' }
  | { type: 'projectiles-cancelled'; count: number }
  | { type: 'telegraph'; enemyId: number; pattern: BossPattern | 'channel'; duration: number }
  | { type: 'hostile-launch'; sourceId: number }
  | { type: 'ward-hit'; remaining: number; source: EnemyKind | 'projectile' }
  | { type: 'enemy-defeated'; enemyId: number; kind: EnemyKind; points: number; x: number; y: number }
  | { type: 'combo'; chain: number; multiplier: number }
  | { type: 'combo-reset' }
  | { type: 'boss-intro'; enemyId: number; tier: number }
  | { type: 'seal-up'; enemyId: number; element: DamageElement }
  | { type: 'seal-break'; enemyId: number }
  | { type: 'boss-defeated'; enemyId: number; tier: number; points: number }
  | { type: 'game-over'; summary: SessionSummary };

export interface SessionSummary {
  score: number;
  wave: number;
  kills: number;
  bosses: number;
  interrupts: number;
  perfectCasts: number;
  casts: number;
  bestCombo: number;
  duration: number;
  accuracyAverage: number;
}

export interface CastRequest {
  spell: SpellId;
  /** 0–100 drawing quality from the recognizer. */
  quality: number;
  /** Aim in arena coordinates (x fraction 0–1, y fraction 0–1): where the glyph was drawn. */
  aim?: { x: number; y: number };
}

export type CastOutcome =
  | { accepted: true; targetId: number | null; power: number; cost: number }
  | { accepted: false; reason: RejectReason };

export type GameStatus = 'idle' | 'running' | 'paused' | 'over';
