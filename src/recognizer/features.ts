import { boundingBox, centroid, dist, resampleByArcLength, segmentsCross, wrapAngle, type Pt } from '@/utils/geometry';
import type { StrokeFeatures } from './types';

/**
 * Turning-based features are measured on a coarse arc-length path. Per-joint turning on a dense path is
 * dominated by hand jitter (angle noise ~ jitter / spacing), so averaging over longer baselines is what
 * makes corner/lobe counts stable regardless of how densely the stroke was sampled.
 */
const COARSE_POINTS = 32;
const RUN_JOINT_MIN = (5 * Math.PI) / 180; // joints turning less than this are "quiet"
const CORNER_MIN = (60 * Math.PI) / 180; // total turning a run needs to be a corner
const CORNER_MAX_EXTENT = 7; // ...within at most this many joints (~20% of the coarse path)
const LOBE_MIN = (40 * Math.PI) / 180;

function headings(p: readonly Pt[]): number[] {
  const h: number[] = [];
  for (let i = 0; i < p.length - 1; i++) h.push(Math.atan2(p[i + 1]!.y - p[i]!.y, p[i + 1]!.x - p[i]!.x));
  return h;
}

/** Signed exterior angle at each interior joint of a heading list. */
function turns(h: readonly number[], cyclic: boolean): number[] {
  const n = h.length;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const j = i + 1;
    if (j >= n && !cyclic) break;
    out.push(wrapAngle(h[j % n]! - h[i]!));
  }
  return out;
}

/**
 * A corner is a SHORT same-sign run of turning that adds up to a sharp change of direction.
 * Smooth curves (S-lobes, spirals, circles) spread their turning over long runs and are rejected by
 * extent rather than by an arbitrary angle threshold.
 */
function findCornerRuns(t: readonly number[], cyclic: boolean): Array<{ sign: number }> {
  const n = t.length;
  if (n === 0) return [];
  // For closed shapes start scanning at a quiet joint so no run straddles the array seam.
  let start = 0;
  if (cyclic) {
    const q = t.findIndex((v) => Math.abs(v) < RUN_JOINT_MIN);
    if (q < 0) return []; // turning everywhere: a circle, not a polygon
    start = q;
  }
  const corners: Array<{ sign: number }> = [];
  let sign = 0, total = 0, extent = 0, gap = 0;
  const flush = () => {
    if (sign !== 0 && Math.abs(total) >= CORNER_MIN && extent <= CORNER_MAX_EXTENT) corners.push({ sign });
    sign = 0; total = 0; extent = 0; gap = 0;
  };
  for (let k = 0; k < n; k++) {
    const v = t[(start + k) % n]!;
    const sg = Math.sign(v);
    if (Math.abs(v) >= RUN_JOINT_MIN) {
      if (sign !== 0 && sg !== sign) flush();
      sign = sg; total += v; extent += 1 + gap; gap = 0;
    } else if (sign !== 0) {
      gap++;
      if (gap > 1) flush(); // two quiet joints end a run
    }
  }
  flush();
  return corners;
}

/** Count same-sign curvature lobes using run accumulation. */
function countLobes(t: readonly number[]): number {
  let lobes = 0;
  let run = 0;
  let lastSign = 0;
  const flush = () => {
    if (Math.abs(run) >= LOBE_MIN) lobes++;
  };
  // Smooth the turning signal lightly so jitter does not flip signs.
  const s = t.map((_, i) => ((t[i - 1] ?? t[i]!) + 2 * t[i]! + (t[i + 1] ?? t[i]!)) / 4);
  for (const v of s) {
    const sg = Math.sign(v);
    if (sg !== 0 && lastSign !== 0 && sg !== lastSign) {
      flush();
      run = 0;
    }
    run += v;
    if (sg !== 0) lastSign = sg;
  }
  flush();
  return lobes;
}

function qualifyingCrossings(p: readonly Pt[]): number {
  const n = p.length;
  let count = 0;
  for (let i = 0; i < n - 1; i++) {
    for (let j = i + 3; j < n - 1; j++) {
      if (!segmentsCross(p[i]!, p[i + 1]!, p[j]!, p[j + 1]!)) continue;
      const a = i / (n - 1), b = j / (n - 1);
      // Overshoot crossings sit at the very start/end of the stroke; deliberate crossings are interior.
      if (a >= 0.08 && b <= 0.92 && b - a >= 0.25) count++;
    }
  }
  return count;
}

export function extractFeatures(p: readonly Pt[], pathLen: number): StrokeFeatures {
  const bb = boundingBox(p);
  const diagonal = Math.hypot(bb.w, bb.h) || 1;
  const first = p[0]!, last = p[p.length - 1]!;
  const gap = dist(first, last);
  const closure = gap / diagonal;
  const closed = closure < 0.3;

  // Headings on the coarse path; for closed strokes also treat the junction as a joint.
  const coarse = resampleByArcLength(p, COARSE_POINTS);
  let h = headings(coarse);
  let cyclic = false;
  if (closed) {
    if (gap > 0.12 * diagonal) h = h.concat([Math.atan2(first.y - last.y, first.x - last.x)]);
    cyclic = true;
  }
  const t = turns(h, cyclic);
  const corners = findCornerRuns(t, cyclic);

  let alt = 0;
  for (let i = 1; i < corners.length; i++) if (corners[i]!.sign !== corners[i - 1]!.sign) alt++;
  const cornerAlternation = corners.length > 1 ? alt / (corners.length - 1) : 0;

  const signed = t.reduce((a, b) => a + b, 0);
  const abs = t.reduce((a, b) => a + Math.abs(b), 0);

  // Spiral features around the centroid.
  const c = centroid(p);
  let wind = 0;
  let prevA = Math.atan2(p[0]!.y - c.y, p[0]!.x - c.x);
  const radii: number[] = [Math.hypot(p[0]!.x - c.x, p[0]!.y - c.y)];
  for (let i = 1; i < p.length; i++) {
    const a = Math.atan2(p[i]!.y - c.y, p[i]!.x - c.x);
    wind += wrapAngle(a - prevA);
    prevA = a;
    radii.push(Math.hypot(p[i]!.x - c.x, p[i]!.y - c.y));
  }
  const n = radii.length;
  const mi = (n - 1) / 2;
  const mr = radii.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (i - mi) * (radii[i]! - mr);
    sxx += (i - mi) ** 2;
    syy += (radii[i]! - mr) ** 2;
  }
  const radialMonotonicity = sxx > 0 && syy > 0 ? Math.abs(sxy / Math.sqrt(sxx * syy)) : 0;

  return {
    bboxAspect: Math.log2(Math.max(bb.w, 1e-6) / Math.max(bb.h, 1e-6)),
    pathLength: pathLen,
    diagonal,
    closure,
    closed,
    signedTurns: signed / (2 * Math.PI),
    absTurns: abs / (2 * Math.PI),
    corners: corners.length,
    cornerAlternation,
    lobes: countLobes(t),
    crossings: qualifyingCrossings(p),
    windingTurns: Math.abs(wind) / (2 * Math.PI),
    radialMonotonicity,
  };
}
