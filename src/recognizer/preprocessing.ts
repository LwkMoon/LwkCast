import type { Stroke } from '@/input/types';
import { boundingBox, dist, pathLength, resampleByArcLength, type Pt } from '@/utils/geometry';
import type { RecognizerConfig } from './types';

export const DEFAULT_CONFIG: RecognizerConfig = {
  qualityFloor: 55,
  maxScore: 0.14,
  minMargin: 0.05,
  minLengthFraction: 0.06,
  minPoints: 6,
  resampleCount: 64,
};

export type PreprocessFailure = 'invalid' | 'too-short';

export interface Preprocessed {
  ok: true;
  /** Resampled + smoothed points in isotropic pixel-equivalent space (aspect preserved). */
  points: Pt[];
  /** Same points, translated/scaled into the unit box for template comparison. */
  normalized: Pt[];
  pathLength: number;
  diagonal: number;
}
export interface PreprocessError {
  ok: false;
  reason: PreprocessFailure;
  detail: string;
}

/** Step 1–3: validate, drop invalid values, convert to isotropic space. */
export function validateAndConvert(stroke: Stroke): Pt[] | PreprocessError {
  const { width, height } = stroke.viewport;
  if (!(width > 0) || !(height > 0)) return { ok: false, reason: 'invalid', detail: 'bad viewport' };
  const pts: Pt[] = [];
  for (const p of stroke.points) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue; // remove invalid values
    pts.push({ x: p.x * width, y: p.y * height });
  }
  if (pts.length === 0) return { ok: false, reason: 'invalid', detail: 'no valid points' };
  return pts;
}

/** Step 2: remove duplicate / nearly identical consecutive points. */
export function dedupe(points: readonly Pt[], epsilon: number): Pt[] {
  const out: Pt[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || dist(last, p) >= epsilon) out.push(p);
  }
  // Always keep the true final point so the stroke end is not truncated by dedupe.
  const lastIn = points[points.length - 1];
  if (lastIn && out.length > 0 && out[out.length - 1] !== lastIn && dist(out[out.length - 1]!, lastIn) > 0) {
    if (out.length > 1 && dist(out[out.length - 1]!, lastIn) < epsilon) out[out.length - 1] = lastIn;
    else out.push(lastIn);
  }
  return out;
}

/** Step 6: [1,2,1] smoothing applied AFTER arc-length resampling, so strength is independent of input density. */
export function smoothResampled(p: readonly Pt[], passes: number): Pt[] {
  let cur = p.map((q) => ({ ...q }));
  for (let k = 0; k < passes; k++) {
    const next = cur.map((q) => ({ ...q }));
    for (let i = 1; i < cur.length - 1; i++) {
      next[i] = {
        x: (cur[i - 1]!.x + 2 * cur[i]!.x + cur[i + 1]!.x) / 4,
        y: (cur[i - 1]!.y + 2 * cur[i]!.y + cur[i + 1]!.y) / 4,
      };
    }
    cur = next;
  }
  return cur;
}

/**
 * Step 4: normalise into the unit box. Scale is per-axis but never expands an axis whose extent is
 * under 15% of the other (so a nearly straight line is not blown up into a zigzag).
 */
export function normalizeToUnitBox(p: readonly Pt[]): Pt[] {
  const b = boundingBox(p);
  const M = Math.max(b.w, b.h) || 1;
  const w = Math.max(b.w, 0.15 * M);
  const h = Math.max(b.h, 0.15 * M);
  // Centre the thin axis instead of pinning it to 0.
  const ox = b.minX - (w - b.w) / 2;
  const oy = b.minY - (h - b.h) / 2;
  return p.map((q) => ({ x: (q.x - ox) / w, y: (q.y - oy) / h }));
}

export function preprocess(stroke: Stroke, cfg: RecognizerConfig = DEFAULT_CONFIG): Preprocessed | PreprocessError {
  const converted = validateAndConvert(stroke);
  if (!Array.isArray(converted)) return converted;
  const minSide = Math.min(stroke.viewport.width, stroke.viewport.height);
  const deduped = dedupe(converted, Math.max(0.5, minSide * 0.002));
  if (deduped.length < cfg.minPoints) return { ok: false, reason: 'too-short', detail: `only ${deduped.length} distinct points` };
  const L = pathLength(deduped);
  if (L < minSide * cfg.minLengthFraction) return { ok: false, reason: 'too-short', detail: 'stroke too short' };
  const resampled = resampleByArcLength(deduped, cfg.resampleCount);
  const points = smoothResampled(resampled, 2);
  const b = boundingBox(points);
  const diagonal = Math.hypot(b.w, b.h);
  if (diagonal < minSide * 0.03) return { ok: false, reason: 'too-short', detail: 'stroke too small' };
  return { ok: true, points, normalized: normalizeToUnitBox(points), pathLength: L, diagonal };
}
