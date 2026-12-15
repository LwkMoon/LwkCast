import type { SpellId } from './spells';

/** All tunable numbers in one place. Distances are in arena units (arena height = 1), times in seconds. */
export const MANA = { max: 100, regenPerSecond: 8 } as const;
export const CAST_RECOVERY = 0.45; // shared recovery after any accepted cast
/** Charge time between an accepted cast and the bolt leaving: the magic circle forms during it. Uniform for every spell. */
export const CAST_WINDUP = 0.3;
export const WARD_MAX = 3;
export const WARD_Y = 0.82; // enemies reaching this y strike the ward (kept above the bottom HUD on every screen shape)
export const SPAWN_Y = 0.1;

export const COMBO = { windowSeconds: 4, maxMultiplier: 5 } as const;

/** Drawing quality (0–100) → spell power. 55 ≈ 0.91×, 70 = 1.0×, 100 = 1.2×. */
export const powerFromQuality = (q: number): number => 0.55 + 0.65 * (Math.max(0, Math.min(100, q)) / 100);
/** Score bonus on a defeat, by quality. */
export const qualityScoreBonus = (q: number): number => (q >= 95 ? 0.25 : q >= 85 ? 0.15 : q >= 70 ? 0.05 : 0);

export interface SpellBalance {
  cost: number;
  damage: number;
  /** Seconds from release to impact. */
  travel: number;
  splashRadius?: number;
  splashFactor?: number;
  slow?: { factor: number; seconds: number; radius: number };
  knockback?: number;
  chain?: { factor: number; radius: number };
  /** Multiplier applied to damage dealt to a Bulwark ward / boss seal. */
  shieldMultiplier: number;
  /** Brief stun on the target. */
  stagger?: number;
}

export const SPELL_BALANCE: Record<Exclude<SpellId, 'null'>, SpellBalance> = {
  cinder: { cost: 18, damage: 34, travel: 0.32, splashRadius: 0.13, splashFactor: 0.55, shieldMultiplier: 0.35 },
  undertow: { cost: 22, damage: 20, travel: 0.4, slow: { factor: 0.5, seconds: 3.5, radius: 0.12 }, shieldMultiplier: 0.35 },
  gale: { cost: 16, damage: 15, travel: 0.14, knockback: 0.1, shieldMultiplier: 0.35 },
  stoneward: { cost: 24, damage: 56, travel: 0.55, shieldMultiplier: 2.5, stagger: 0.7 },
  arcflash: { cost: 26, damage: 46, travel: 0.06, chain: { factor: 0.4, radius: 0.3 }, shieldMultiplier: 1.0 },
};
export const NULL_COST = 32;
export const spellCost = (id: SpellId): number => (id === 'null' ? NULL_COST : SPELL_BALANCE[id].cost);

export type EnemyKind = 'hollow' | 'ravager' | 'channeler' | 'bulwark' | 'warden';

export interface EnemyBalance {
  hp: number;
  speed: number; // arena units / s
  points: number;
  /** Does reaching the ward cost integrity? (the Warden attacks instead) */
  strikesWard: boolean;
  radius: number;
}

export const ENEMY_BALANCE: Record<EnemyKind, EnemyBalance> = {
  hollow: { hp: 40, speed: 0.045, points: 100, strikesWard: true, radius: 0.035 },
  ravager: { hp: 26, speed: 0.13, points: 160, strikesWard: true, radius: 0.03 },
  channeler: { hp: 52, speed: 0.04, points: 220, strikesWard: true, radius: 0.036 },
  bulwark: { hp: 70, speed: 0.032, points: 300, strikesWard: true, radius: 0.045 },
  warden: { hp: 700, speed: 0.008, points: 3000, strikesWard: false, radius: 0.07 },
};

/** Health grows gently with wave; difficulty mostly comes from composition and timing. */
export const hpScale = (wave: number): number => 1 + 0.06 * Math.max(0, wave - 1);

export const CHANNELER = { stopY: 0.3, channelSeconds: 3.2, cooldownSeconds: 2.2, projectileSpeed: 0.3, silencedSeconds: 2.2 } as const;
export const BULWARK = { shield: 60, auraRadius: 0.16, auraReduction: 0.3, staggerSeconds: 2.5, exposedMultiplier: 1.5, shieldDamageResist: 1 } as const;
export const SILENCED_MULTIPLIER = 1.5;

export const WARDEN = {
  stopY: 0.4,
  telegraph: { barrage: 2.0, slam: 1.6 },
  barrageProjectiles: 3,
  barrageStagger: 0.25,
  projectileSpeed: 0.28,
  idleBetweenPatterns: 2.6,
  sealHp: 90,
  sealOtherMultiplier: 0.2,
  sealWeaknessMultiplier: 2,
  sealRaisedSeconds: 12,
  openingSeconds: 4,
  openingMultiplier: 2,
  knockbackResist: 0.25,
  undertowIdleStretch: 1.5,
  nullSealFraction: 0.5,
  addInterval: 14,
  hpPerTier: 0.6,
} as const;

export const SCORING = {
  effectiveHitBonus: 40,
  interruptReward: 150,
  projectileCancelReward: 25,
  sealBreakReward: 400,
  shieldBreakReward: 120,
  waveClearBonus: 50,
} as const;

export const WAVE = {
  intermission: 3,
  bossEvery: 5,
  unlock: { ravager: 2, channeler: 4, bulwark: 7 },
  /** After this long, the next wave starts even if enemies linger (no stalling). */
  maxDuration: 45,
  startNextWhenRemainingAtMost: 1,
} as const;

/* ---------------- difficulty ---------------- */
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export interface DifficultyProfile {
  label: string;
  blurb: string;
  /** Multipliers on the medium baseline. */
  enemyHp: number;
  enemySpeed: number;
  /** Speed of enemy shots (Channeler bolts, Warden barrage). */
  hostileSpeed: number;
  spellDamage: number;
  manaRegen: number;
  score: number;
  /**
   * How close a drawing must be to a glyph before it casts. `qualityFloor` is the accuracy % shown to the player;
   * `maxScore` is the loosest template distance accepted; `minMargin` is how clearly it must beat the runner-up.
   */
  recognizer: { qualityFloor: number; maxScore: number; minMargin: number };
}

export const DIFFICULTY: Record<Difficulty, DifficultyProfile> = {
  easy: {
    label: 'Easy', blurb: 'Weaker, slower enemies. Stronger spells. Rough drawings still cast.',
    enemyHp: 0.7, enemySpeed: 0.75, hostileSpeed: 0.75, spellDamage: 1.3, manaRegen: 1.25, score: 0.75,
    recognizer: { qualityFloor: 38, maxScore: 0.19, minMargin: 0.04 },
  },
  medium: {
    label: 'Medium', blurb: 'The intended balance. Reasonably clean drawings cast.',
    enemyHp: 1, enemySpeed: 1, hostileSpeed: 1, spellDamage: 1, manaRegen: 1, score: 1,
    recognizer: { qualityFloor: 55, maxScore: 0.14, minMargin: 0.05 },
  },
  hard: {
    label: 'Hard', blurb: 'Tougher, faster enemies. Weaker spells. Only precise drawings cast.',
    enemyHp: 1.35, enemySpeed: 1.3, hostileSpeed: 1.25, spellDamage: 0.8, manaRegen: 0.85, score: 1.5,
    recognizer: { qualityFloor: 72, maxScore: 0.1, minMargin: 0.06 },
  },
};
