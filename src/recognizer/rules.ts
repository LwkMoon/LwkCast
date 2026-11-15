import type { SpellId } from '@/config/spells';
import type { StrokeFeatures } from './types';

/**
 * Structural tolerance bands. A rule adds `weight * (distance outside [min, max])` to a spell's score.
 * Weights are in template-distance units, so every rule is a predictable, inspectable nudge rather
 * than a hidden magic number. Values are tuned against the synthetic benchmark (see docs/RECOGNITION.md).
 */
export interface Rule {
  feature: keyof StrokeFeatures;
  min?: number;
  max?: number;
  weight: number;
}

export const RULES: Record<SpellId, Rule[]> = {
  cinder: [
    { feature: 'closure', max: 0.3, weight: 1.0 },
    { feature: 'corners', min: 3, max: 3, weight: 0.07 },
    { feature: 'absTurns', min: 0.75, max: 1.4, weight: 0.25 },
    { feature: 'crossings', max: 0, weight: 0.08 },
  ],
  stoneward: [
    { feature: 'closure', max: 0.3, weight: 1.0 },
    { feature: 'corners', min: 4, max: 4, weight: 0.07 },
    { feature: 'absTurns', min: 0.75, max: 1.4, weight: 0.25 },
    { feature: 'crossings', max: 0, weight: 0.08 },
  ],
  undertow: [
    { feature: 'windingTurns', min: 1.3, weight: 0.25 },
    { feature: 'radialMonotonicity', min: 0.7, weight: 0.6 },
  ],
  gale: [
    { feature: 'closure', min: 0.35, weight: 0.8 },
    { feature: 'signedTurns', min: -0.35, max: 0.35, weight: 0.5 },
    { feature: 'lobes', min: 2, weight: 0.12 },
    { feature: 'corners', max: 2, weight: 0.1 },
    { feature: 'absTurns', max: 1.3, weight: 0.2 },
    // An S is at least as tall as it is wide; a wide wave is not the glyph.
    { feature: 'bboxAspect', max: 0.25, weight: 0.8 },
  ],
  arcflash: [
    { feature: 'corners', min: 3, max: 7, weight: 0.1 },
    // A 6-tooth zigzag turns ~2 times in total; anything far beyond that is a scribble.
    { feature: 'absTurns', max: 2.6, weight: 0.25 },
    { feature: 'cornerAlternation', min: 0.75, weight: 0.35 },
    { feature: 'signedTurns', min: -0.8, max: 0.8, weight: 0.3 },
    { feature: 'closure', min: 0.3, weight: 0.5 },
    { feature: 'crossings', max: 0, weight: 0.15 },
    // Teeth run sideways: a zigzag is not a tall stack.
    { feature: 'bboxAspect', min: -0.8, weight: 0.6 },
  ],
  null: [
    { feature: 'crossings', min: 1, max: 2, weight: 0.3 },
    { feature: 'corners', min: 2, max: 3, weight: 0.08 },
    { feature: 'closure', min: 0.35, weight: 0.6 },
  ],
};

export function rulePenalty(spell: SpellId, f: StrokeFeatures): number {
  let p = 0;
  for (const r of RULES[spell]) {
    const v = f[r.feature] as number;
    if (r.min !== undefined && v < r.min) p += r.weight * (r.min - v);
    if (r.max !== undefined && v > r.max) p += r.weight * (v - r.max);
  }
  return p;
}
