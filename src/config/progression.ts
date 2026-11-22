import { SPELL_IDS, type SpellId } from './spells';

/* ---------------- Mastery ---------------- */
export const MASTERY_RANKS = ['Novice', 'Adept', 'Master', 'Archmage'] as const;
export type MasteryRank = (typeof MASTERY_RANKS)[number];

export interface MasteryReq {
  rank: MasteryRank;
  casts: number;
  /** Best drawing accuracy (0–100) that must have been achieved at least once. */
  accuracy: number;
}
export const MASTERY_REQS: MasteryReq[] = [
  { rank: 'Novice', casts: 0, accuracy: 0 },
  { rank: 'Adept', casts: 25, accuracy: 0 },
  { rank: 'Master', casts: 100, accuracy: 85 },
  { rank: 'Archmage', casts: 300, accuracy: 95 },
];

export interface SpellRecord {
  casts: number;
  bestAccuracy: number;
  bestPower: number;
  effectiveHits: number;
}

export function masteryRank(r: SpellRecord): MasteryRank {
  let rank: MasteryRank = 'Novice';
  for (const req of MASTERY_REQS) if (r.casts >= req.casts && r.bestAccuracy >= req.accuracy) rank = req.rank;
  return rank;
}

export function nextMastery(r: SpellRecord): { rank: MasteryRank; need: string } | null {
  const cur = MASTERY_RANKS.indexOf(masteryRank(r));
  const next = MASTERY_REQS[cur + 1];
  if (!next) return null;
  const parts: string[] = [];
  if (r.casts < next.casts) parts.push(`${next.casts - r.casts} more casts`);
  if (r.bestAccuracy < next.accuracy) parts.push(`a cast of ${next.accuracy}%+ accuracy`);
  return { rank: next.rank, need: parts.join(' and ') };
}

/* ---------------- Cumulative statistics ---------------- */
export interface Stats {
  bestScore: number;
  bestWave: number;
  sessions: number;
  kills: number;
  bosses: number;
  interrupts: number;
  perfectCasts: number;
  bestCombo: number;
}

export interface ProgressSnapshot {
  stats: Stats;
  spells: Record<SpellId, SpellRecord>;
}

export const totalCasts = (p: ProgressSnapshot): number => SPELL_IDS.reduce((a, id) => a + p.spells[id].casts, 0);

/* ---------------- Unlock conditions (data, not code) ---------------- */
export type Condition =
  | { kind: 'always' }
  | { kind: 'casts'; n: number }
  | { kind: 'wave'; n: number }
  | { kind: 'score'; n: number }
  | { kind: 'bosses'; n: number }
  | { kind: 'interrupts'; n: number }
  | { kind: 'perfect'; n: number }
  | { kind: 'combo'; n: number }
  | { kind: 'mastery'; rank: MasteryRank; spells: number };

export function conditionMet(c: Condition, p: ProgressSnapshot): boolean {
  switch (c.kind) {
    case 'always': return true;
    case 'casts': return totalCasts(p) >= c.n;
    case 'wave': return p.stats.bestWave >= c.n;
    case 'score': return p.stats.bestScore >= c.n;
    case 'bosses': return p.stats.bosses >= c.n;
    case 'interrupts': return p.stats.interrupts >= c.n;
    case 'perfect': return p.stats.perfectCasts >= c.n;
    case 'combo': return p.stats.bestCombo >= c.n;
    case 'mastery': {
      const need = MASTERY_RANKS.indexOf(c.rank);
      return SPELL_IDS.filter((id) => MASTERY_RANKS.indexOf(masteryRank(p.spells[id])) >= need).length >= c.spells;
    }
  }
}

export function describeCondition(c: Condition): string {
  switch (c.kind) {
    case 'always': return 'Available from the start';
    case 'casts': return `Cast ${c.n} spells`;
    case 'wave': return `Reach wave ${c.n}`;
    case 'score': return `Score ${c.n.toLocaleString()}`;
    case 'bosses': return c.n === 1 ? 'Defeat a Warden' : `Defeat ${c.n} Wardens`;
    case 'interrupts': return `Interrupt ${c.n} hostile spells`;
    case 'perfect': return `Land ${c.n} Perfect casts`;
    case 'combo': return `Reach a ×${c.n} combo`;
    case 'mastery': return c.spells === 1 ? `Reach ${c.rank} with any spell` : `Reach ${c.rank} with ${c.spells} spells`;
  }
}

export type CosmeticKind = 'trail' | 'circle' | 'rune' | 'theme' | 'title' | 'achievement';

export interface Cosmetic {
  id: string;
  kind: CosmeticKind;
  name: string;
  description: string;
  condition: Condition;
  /** Trail colour / theme accent as an RGB triple where relevant. */
  rgb?: [number, number, number];
}

const C = (id: string, kind: CosmeticKind, name: string, description: string, condition: Condition, rgb?: [number, number, number]): Cosmetic =>
  ({ id, kind, name, description, condition, ...(rgb ? { rgb } : {}) });

export const COSMETICS: Cosmetic[] = [
  // Trails (the first five mirror the v0.2 prototype's unlock ladder so migrated saves keep their rewards)
  C('trail-astral', 'trail', 'Astral', 'Pale violet starlight.', { kind: 'always' }, [215, 200, 255]),
  C('trail-gilded', 'trail', 'Gilded', 'Liquid gold.', { kind: 'casts', n: 30 }, [255, 214, 130]),
  C('trail-tidal', 'trail', 'Tidal', 'Cold cyan current.', { kind: 'casts', n: 100 }, [120, 235, 255]),
  C('trail-ember', 'trail', 'Ember', 'Drifting cinders.', { kind: 'casts', n: 250 }, [255, 150, 90]),
  C('trail-rift', 'trail', 'Rift', 'Mint light bled through the Rift.', { kind: 'casts', n: 600 }, [170, 255, 210]),
  C('trail-voidglass', 'trail', 'Voidglass', 'A trail that swallows the light around it.', { kind: 'bosses', n: 1 }, [190, 170, 255]),
  // Magic-circle variants
  C('circle-astrolabe', 'circle', 'Astrolabe', 'The classic ringed circle.', { kind: 'always' }),
  C('circle-orrery', 'circle', 'Orrery', 'Orbiting satellites around the glyph.', { kind: 'wave', n: 5 }),
  C('circle-mandala', 'circle', 'Mandala', 'Eight-fold petal geometry.', { kind: 'score', n: 5000 }),
  C('circle-eclipse', 'circle', 'Eclipse', 'A black sun ringed in gold.', { kind: 'bosses', n: 1 }),
  // Rune styles
  C('rune-sigil', 'rune', 'Angular', 'Clean angular runes.', { kind: 'always' }),
  C('rune-celestial', 'rune', 'Celestial', 'Constellation-line runes.', { kind: 'casts', n: 60 }),
  C('rune-glyphic', 'rune', 'Glyphic', 'Old-script runes.', { kind: 'mastery', rank: 'Master', spells: 1 }),
  // Colour themes
  C('theme-midnight', 'theme', 'Midnight', 'Deep blue-black.', { kind: 'always' }, [124, 140, 255]),
  C('theme-dusk', 'theme', 'Dusk', 'Violet horizon.', { kind: 'score', n: 2000 }, [196, 140, 255]),
  C('theme-verdant', 'theme', 'Verdant', 'Cold forest green.', { kind: 'wave', n: 8 }, [120, 220, 170]),
  // Titles
  C('title-apprentice', 'title', 'Apprentice', 'Everyone starts somewhere.', { kind: 'always' }),
  C('title-wardkeeper', 'title', 'Wardkeeper', 'Reached wave 5.', { kind: 'wave', n: 5 }),
  C('title-riftwalker', 'title', 'Rift Walker', 'Reached wave 10.', { kind: 'wave', n: 10 }),
  C('title-silencer', 'title', 'Silencer', 'Interrupted 25 hostile spells.', { kind: 'interrupts', n: 25 }),
  C('title-wardenbane', 'title', 'Wardenbane', 'Defeated a Warden.', { kind: 'bosses', n: 1 }),
  C('title-archmage', 'title', 'Archmage', 'Mastered a spell completely.', { kind: 'mastery', rank: 'Archmage', spells: 1 }),
  // Achievements
  C('ach-first-cast', 'achievement', 'First Light', 'Cast your first spell.', { kind: 'casts', n: 1 }),
  C('ach-perfect', 'achievement', 'Flawless Line', 'Land a Perfect cast.', { kind: 'perfect', n: 1 }),
  C('ach-combo3', 'achievement', 'Chain Caster', 'Reach a ×3 combo.', { kind: 'combo', n: 3 }),
  C('ach-combo5', 'achievement', 'Unbroken', 'Reach the ×5 combo cap.', { kind: 'combo', n: 5 }),
  C('ach-wave5', 'achievement', 'Holding the Line', 'Survive to wave 5.', { kind: 'wave', n: 5 }),
  C('ach-warden', 'achievement', 'Warden Down', 'Defeat a Warden.', { kind: 'bosses', n: 1 }),
  C('ach-interrupt', 'achievement', 'Hush', 'Interrupt a Channeler.', { kind: 'interrupts', n: 1 }),
  C('ach-master', 'achievement', 'Adept of the Craft', 'Reach Master with any spell.', { kind: 'mastery', rank: 'Master', spells: 1 }),
  C('ach-all-adept', 'achievement', 'Well Read', 'Reach Adept with all six spells.', { kind: 'mastery', rank: 'Adept', spells: 6 }),
];

export const COSMETIC_BY_ID: Record<string, Cosmetic> = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));
export const cosmeticsOf = (kind: CosmeticKind): Cosmetic[] => COSMETICS.filter((c) => c.kind === kind);

/**
 * Everything whose condition is met but that is not yet recorded as unlocked.
 * Set-based on purpose: a cast count that jumps from 29 to 101 still yields BOTH the 30 and the 100 reward.
 */
export function newlyUnlocked(p: ProgressSnapshot, already: ReadonlySet<string>): Cosmetic[] {
  return COSMETICS.filter((c) => !already.has(c.id) && conditionMet(c.condition, p));
}

export const DEFAULT_SELECTION = {
  trail: 'trail-astral', circle: 'circle-astrolabe', rune: 'rune-sigil', theme: 'theme-midnight', title: 'title-apprentice',
} as const;
export type SelectionKind = keyof typeof DEFAULT_SELECTION;
