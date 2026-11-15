import type { QualityGrade } from './types';
import { clamp, clamp01 } from '@/utils/geometry';

export interface GradeBand {
  min: number;
  grade: QualityGrade;
}

/** Configurable quality scale (design spec). */
export const GRADE_BANDS: GradeBand[] = [
  { min: 95, grade: 'Perfect' },
  { min: 85, grade: 'Excellent' },
  { min: 70, grade: 'Stable' },
  { min: 55, grade: 'Unstable' },
];

export function gradeFor(quality: number, bands: GradeBand[] = GRADE_BANDS): QualityGrade {
  for (const b of bands) if (quality >= b.min) return b.grade;
  return 'Unrecognized';
}

/**
 * Drawing quality: geometric fidelity (mean point distance to the ideal glyph) mapped through
 * anchor points. Anchors are calibrated against measured distance distributions of the synthetic
 * "clean / normal / sloppy" drawing classes, and are the same for every input mode.
 */
export const QUALITY_ANCHORS: ReadonlyArray<readonly [distance: number, quality: number]> = [
  [0.0, 100],
  [0.015, 100],
  [0.022, 95],
  [0.037, 85],
  [0.06, 70],
  [0.08, 58],
  [0.1, 48],
  [0.14, 25],
  [0.2, 0],
];

export function qualityFromDistance(d: number): number {
  const a = QUALITY_ANCHORS;
  if (d <= a[0]![0]) return a[0]![1];
  for (let i = 1; i < a.length; i++) {
    const [d1, q1] = a[i]!;
    const [d0, q0] = a[i - 1]!;
    if (d <= d1) return Math.round(clamp(q0 + ((d - d0) / (d1 - d0)) * (q1 - q0), 0, 100));
  }
  return 0;
}

/**
 * Recognition confidence: how decisively the winner beats the runner-up (relative margin).
 * Deliberately does NOT look at how neat the drawing is, so a wobbly-but-obvious triangle is
 * "confident, low quality" and a neat-but-ambiguous glyph is the reverse.
 */
export function confidenceFromScores(best: number, second: number): number {
  if (!Number.isFinite(second)) return 1;
  if (second <= 0) return 0;
  return clamp01(((second - best) / second) / 0.6);
}
