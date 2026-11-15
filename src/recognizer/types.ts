import type { SpellId } from '@/config/spells';

export type RecognitionStatus =
  | 'recognized'
  | 'ambiguous'
  | 'unrecognized'
  | 'too-short'
  | 'invalid';

export type QualityGrade = 'Perfect' | 'Excellent' | 'Stable' | 'Unstable' | 'Unrecognized';

export interface Candidate {
  spell: SpellId;
  /** Mean point distance to the closest template in normalised space (lower is better). */
  distance: number;
  /** Distance plus structural-rule penalties; this is what candidates are ranked by. */
  score: number;
  penalty: number;
}

export interface StrokeFeatures {
  pathLength: number;
  diagonal: number;
  /** Gap between first and last point relative to the bounding diagonal. */
  closure: number;
  closed: boolean;
  /** Signed total turning of the tangent, in full turns. */
  signedTurns: number;
  absTurns: number;
  corners: number;
  /** Fraction of consecutive corner pairs that turn in opposite directions. */
  cornerAlternation: number;
  /** Number of same-sign curvature lobes (alternating-sign runs) above the lobe threshold. */
  lobes: number;
  /** Number of proper self-crossings that qualify as a deliberate crossing (not an overshoot at the ends). */
  crossings: number;
  /** Total winding around the centroid, in turns. */
  windingTurns: number;
  /** |correlation| between radius from centroid and path index (1 = perfectly monotone spiral). */
  radialMonotonicity: number;
  /**
   * log2(width / height) of the stroke's bounding box: 0 = square, > 0 wider than tall, < 0 taller than wide.
   * Separates an upright S from a sideways wave, and a zigzag from a stack of teeth.
   */
  bboxAspect: number;
}

export interface RecognitionResult {
  status: RecognitionStatus;
  /** Present when status === 'recognized'. */
  spell?: SpellId;
  /** Best candidate even when rejected (diagnostics / practice chamber). */
  bestGuess?: SpellId;
  /** 0..1, how decisively the best spell beats the alternatives. Independent of drawing quality. */
  confidence: number;
  /** 0..100, geometric fidelity of the drawing to the ideal glyph. Independent of confidence. */
  quality: number;
  grade: QualityGrade;
  candidates: Candidate[];
  features?: StrokeFeatures;
  reason?: string;
}

export interface RecognizerConfig {
  /** Quality below this is reported Unrecognized (design grading: 55). */
  qualityFloor: number;
  /** Best candidate score must be under this. */
  maxScore: number;
  /** Required gap between best and second-best score. */
  minMargin: number;
  /** Minimum path length as a fraction of the shorter viewport side. */
  minLengthFraction: number;
  /** Minimum count of distinct points after de-duplication. */
  minPoints: number;
  resampleCount: number;
}
