/**
 * Synthetic labelled stroke generator for the recognition benchmark.
 *
 * Shapes are parameterised INDEPENDENTLY of the recognizer's templates (random vertex placement, aspect,
 * rotation, corner rounding, wobble, jitter, closure gaps / overshoot, random start points) and sampled
 * through a speed profile so point density varies from ~12 to several hundred points per stroke.
 */
import type { SpellId } from '@/config/spells';
import type { InputMode, Stroke } from '@/input/types';

export type Rng = () => number;
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const U = (r: Rng, a: number, b: number) => a + (b - a) * r();
const N = (r: Rng) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const pick = <T,>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;

export type Noise = 'clean' | 'normal' | 'sloppy';
interface NoiseParams { vertex: number; round: number; wobble: number; jitter: number; rotSigma: number; closeGap: number }
const NOISE: Record<Noise, NoiseParams> = {
  clean: { vertex: 0.03, round: 0.02, wobble: 0.005, jitter: 0.003, rotSigma: 5, closeGap: 0.03 },
  normal: { vertex: 0.07, round: 0.05, wobble: 0.015, jitter: 0.007, rotSigma: 12, closeGap: 0.08 },
  sloppy: { vertex: 0.12, round: 0.09, wobble: 0.03, jitter: 0.014, rotSigma: 20, closeGap: 0.14 },
};

type P = { x: number; y: number };
const VIEWPORTS = [
  { width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 800, height: 600 },
  { width: 390, height: 844 }, { width: 1024, height: 768 },
];

function pathLen(p: P[]): number {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.y - p[i - 1]!.y);
  return L;
}

function densify(p: P[], n = 480): P[] {
  const L = pathLen(p);
  if (L === 0) return p;
  const out: P[] = [];
  let seg = 0;
  let acc = 0;
  const step = L / (n - 1);
  for (let k = 0; k < n; k++) {
    const target = k * step;
    while (seg < p.length - 2) {
      const d = Math.hypot(p[seg + 1]!.x - p[seg]!.x, p[seg + 1]!.y - p[seg]!.y);
      if (acc + d >= target) break;
      acc += d;
      seg++;
    }
    const a = p[seg]!, b = p[seg + 1]!;
    const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const t = Math.min(1, Math.max(0, (target - acc) / d));
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return out;
}

function roundCorners(p: P[], radiusFrac: number): P[] {
  const L = pathLen(p);
  const per = L / (p.length - 1);
  const w = Math.max(1, Math.round((radiusFrac * L) / per));
  return p.map((_, i) => {
    let x = 0, y = 0, c = 0;
    for (let k = -w; k <= w; k++) {
      const j = Math.min(p.length - 1, Math.max(0, i + k));
      x += p[j]!.x; y += p[j]!.y; c++;
    }
    return { x: x / c, y: y / c };
  });
}

function wobble(p: P[], amp: number, r: Rng): P[] {
  const f1 = U(r, 0.7, 2), f2 = U(r, 2, 4.5), p1 = U(r, 0, 6.28), p2 = U(r, 0, 6.28);
  return p.map((q, i) => {
    const prev = p[Math.max(0, i - 1)]!, next = p[Math.min(p.length - 1, i + 1)]!;
    const tx = next.x - prev.x, ty = next.y - prev.y, tl = Math.hypot(tx, ty) || 1;
    const t = i / (p.length - 1);
    const off = amp * (Math.sin(f1 * 6.28 * t + p1) + 0.5 * Math.sin(f2 * 6.28 * t + p2));
    return { x: q.x - (ty / tl) * off, y: q.y + (tx / tl) * off };
  });
}

function xform(p: P[], rotDeg: number, sx: number, sy: number, mirror: boolean): P[] {
  const a = (rotDeg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return p.map((q) => {
    const x = (mirror ? -q.x : q.x) * sx, y = q.y * sy;
    return { x: x * c - y * s, y: x * s + y * c };
  });
}

const polygon = (verts: P[], closed: boolean): P[] => (closed ? [...verts, verts[0]!] : verts);

function skeleton(spell: SpellId, r: Rng, nz: NoiseParams): { pts: P[]; closed: boolean; allowedRot: number } {
  const vj = (v: P): P => ({ x: v.x + N(r) * nz.vertex, y: v.y + N(r) * nz.vertex });
  switch (spell) {
    case 'cinder': {
      const base = U(r, 0, 360);
      const radii = [0, 1, 2].map(() => U(r, 0.8, 1.15));
      const v = [0, 1, 2].map((k) => {
        const a = ((base + k * 120 + U(r, -18, 18)) * Math.PI) / 180;
        return vj({ x: Math.cos(a) * radii[k]! * 0.5, y: Math.sin(a) * radii[k]! * 0.5 });
      });
      return { pts: polygon(v, true), closed: true, allowedRot: 0 };
    }
    case 'stoneward': {
      const a = U(r, 0.7, 1.4);
      const v = [{ x: -0.5 * a, y: -0.5 }, { x: 0.5 * a, y: -0.5 }, { x: 0.5 * a, y: 0.5 }, { x: -0.5 * a, y: 0.5 }].map(vj);
      return { pts: polygon(v, true), closed: true, allowedRot: 0 };
    }
    case 'undertow': {
      const turns = U(r, 1.6, 3.0), inward = r() < 0.5, cw = r() < 0.5, start = U(r, 0, 6.28);
      const squash = U(r, 0.8, 1.2), expo = U(r, 0.85, 1.2);
      const pts: P[] = [];
      const n = 160;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const rr = inward ? 1 - 0.9 * Math.pow(t, expo) : 0.1 + 0.9 * Math.pow(t, expo);
        const a = start + (cw ? 1 : -1) * t * turns * 6.283;
        pts.push({ x: Math.cos(a) * rr * 0.5 * squash, y: Math.sin(a) * rr * 0.5 });
      }
      return { pts, closed: false, allowedRot: 0 };
    }
    case 'gale': {
      const amp = U(r, 0.18, 0.5), n = 80;
      const roundS = r() < 0.4;
      const pts: P[] = [];
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        if (roundS) {
          const top = t < 0.5;
          const u = top ? t * 2 : (t - 0.5) * 2;
          const rad = ((top ? -30 - u * 240 : -90 + u * 240) * Math.PI) / 180;
          pts.push({ x: amp * Math.cos(rad), y: (top ? -0.25 : 0.25) + 0.25 * Math.sin(rad) });
        } else {
          pts.push({ x: -amp * Math.sin(t * 6.283), y: t - 0.5 });
        }
      }
      return { pts: pts.map((q) => ({ x: q.x + N(r) * nz.vertex * 0.2, y: q.y })), closed: false, allowedRot: 0 };
    }
    case 'arcflash': {
      const segs = pick(r, [4, 4, 5, 5, 6]);
      const amp = U(r, 0.25, 0.5);
      const v: P[] = [];
      for (let i = 0; i <= segs; i++) v.push(vj({ x: i / segs - 0.5, y: (i % 2 ? -amp : amp) * U(r, 0.8, 1.1) }));
      return { pts: polygon(v, false), closed: false, allowedRot: 0 };
    }
    case 'null': {
      const v = [{ x: -0.5, y: -0.5 }, { x: 0.5, y: 0.5 }, { x: -0.5, y: 0.5 }, { x: 0.5, y: -0.5 }].map(vj);
      return { pts: polygon(v, false), closed: false, allowedRot: r() < 0.25 ? pick(r, [90, 180, 270]) : 0 };
    }
  }
}

export interface GenOptions {
  noise?: Noise;
  source?: InputMode;
  /** Drawing speed in shorter-viewport-sides per second. */
  speed?: number;
  /** Sampling rate in Hz. */
  hz?: number;
  /** Glyph size as a fraction of the shorter viewport side. */
  size?: number;
  viewport?: { width: number; height: number };
}

/** Simulates a hand moving along `dense` (units = shorter-viewport sides) and sampling at `hz`. */
function timeline(dense: P[], r: Rng, source: InputMode, opts: GenOptions): P[] {
  const hz = opts.hz ?? (source === 'webcam' ? 30 : source === 'touch' ? 60 : pick(r, [60, 125]));
  const base = opts.speed ?? U(r, 0.35, 1.8);
  const L = pathLen(dense);
  const dt = 1 / hz;
  const f = U(r, 0.3, 1.2), ph = U(r, 0, 6.28);
  const cum: number[] = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1]! + Math.hypot(dense[i]!.x - dense[i - 1]!.x, dense[i]!.y - dense[i - 1]!.y));
  const at = (s: number): P => {
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m]! <= s) lo = m; else hi = m; }
    const seg = cum[hi]! - cum[lo]! || 1;
    const t = Math.min(1, Math.max(0, (s - cum[lo]!) / seg));
    return { x: dense[lo]!.x + (dense[hi]!.x - dense[lo]!.x) * t, y: dense[lo]!.y + (dense[hi]!.y - dense[lo]!.y) * t };
  };
  const out: P[] = [];
  let s = 0, t = 0, guard = 0;
  while (s < L && guard++ < 6000) {
    out.push(at(s));
    const v = Math.max(0.1 * base, base * (0.75 + 0.45 * Math.sin(f * 6.28 * t + ph)));
    s += v * dt;
    t += dt;
  }
  out.push(dense[dense.length - 1]!);
  return out;
}

function finish(dense: P[], r: Rng, size: number, centre: [number, number], vp: { width: number; height: number }, nz: NoiseParams, source: InputMode, opts: GenOptions): Stroke {
  const minSide = Math.min(vp.width, vp.height);
  const k = size; // glyph extent as fraction of minSide
  const timed = timeline(dense.map((q) => ({ x: q.x * k, y: q.y * k })), r, source, opts);
  const jit = nz.jitter * k * minSide;
  const points = timed.map((q, i) => ({
    x: Math.min(1, Math.max(0, (centre[0] * vp.width + q.x * minSide + N(r) * jit) / vp.width)),
    y: Math.min(1, Math.max(0, (centre[1] * vp.height + q.y * minSide + N(r) * jit) / vp.height)),
    t: i * 16,
  }));
  return { id: ++strokeId, source, viewport: vp, points };
}

let strokeId = 0;

export function generate(spell: SpellId, r: Rng, opts: GenOptions = {}): Stroke {
  const noise = opts.noise ?? 'normal';
  const nz = NOISE[noise];
  const source = opts.source ?? pick(r, ['mouse', 'touch', 'webcam'] as InputMode[]);
  const { pts, closed, allowedRot } = skeleton(spell, r, nz);
  let path = pts;
  if (closed) {
    // random start position on the loop; closure gap (<0) or overshoot (>0 beyond one lap)
    const loop = densify(pts, 481).slice(0, 480);
    const s = Math.floor(r() * 480);
    const rolled = loop.slice(s).concat(loop.slice(0, s));
    const gap = U(r, -0.6, 1) * nz.closeGap;
    const take = Math.round(480 * (1 - gap));
    path = take <= 480 ? rolled.slice(0, take) : rolled.concat(rolled.slice(0, take - 480));
  }
  let dense = densify(path);
  dense = roundCorners(dense, nz.round * (closed ? 0.4 : 0.5));
  dense = wobble(dense, nz.wobble, r);
  const mirror = spell === 'gale' || spell === 'arcflash' ? r() < 0.4 : false;
  dense = xform(dense, allowedRot + N(r) * nz.rotSigma, U(r, 0.92, 1.08), U(r, 0.92, 1.08), mirror);
  const vp = opts.viewport ?? pick(r, VIEWPORTS);
  return finish(dense, r, opts.size ?? U(r, 0.18, 0.5), [U(r, 0.3, 0.7), U(r, 0.3, 0.7)], vp, nz, source, opts);
}

// ---- negatives: drawings that must NOT cast ----
export type NegativeKind = 'line' | 'arc' | 'circle' | 'L' | 'V' | 'check' | 'scribble' | 'short-spiral' | 'figure8' | 'blob';
export const NEGATIVE_KINDS: NegativeKind[] = ['line', 'arc', 'circle', 'L', 'V', 'check', 'scribble', 'short-spiral', 'figure8', 'blob'];

export function generateNegative(kind: NegativeKind, r: Rng, opts: GenOptions = {}): Stroke {
  const noise = opts.noise ?? 'normal';
  const nz = NOISE[noise];
  const source = opts.source ?? pick(r, ['mouse', 'touch', 'webcam'] as InputMode[]);
  let pts: P[] = [];
  const n = 120;
  const sweepPts = (sweep: number, shrink = 0): P[] => Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const a = t * sweep;
    const rr = 1 - shrink * t;
    return { x: Math.cos(a) * 0.5 * rr, y: Math.sin(a) * 0.5 * rr };
  });
  switch (kind) {
    case 'line': pts = [{ x: -0.5, y: 0 }, { x: 0.5, y: 0 }]; break;
    case 'arc': pts = sweepPts(U(r, 1.0, 2.8)); break;
    case 'circle': pts = sweepPts(U(r, 6.0, 6.6)); break;
    case 'L': pts = [{ x: -0.3, y: -0.5 }, { x: -0.3, y: 0.5 }, { x: 0.4, y: 0.5 }]; break;
    case 'V': pts = [{ x: -0.5, y: -0.5 }, { x: 0, y: 0.5 }, { x: 0.5, y: -0.5 }]; break;
    case 'check': pts = [{ x: -0.5, y: 0 }, { x: -0.2, y: 0.35 }, { x: 0.5, y: -0.5 }]; break;
    case 'scribble': {
      let x = 0, y = 0, a = U(r, 0, 6.28);
      pts = Array.from({ length: 160 }, () => { a += N(r) * 0.9; x += Math.cos(a) * 0.02; y += Math.sin(a) * 0.02; return { x, y }; });
      break;
    }
    case 'short-spiral': pts = sweepPts(U(r, 0.5, 0.95) * 6.283, 0.5); break;
    case 'figure8': pts = Array.from({ length: n }, (_, i) => { const a = (i / (n - 1)) * 6.283; return { x: Math.sin(a) * 0.5, y: Math.sin(2 * a) * 0.25 }; }); break;
    case 'blob': pts = Array.from({ length: 90 }, (_, i) => { const a = (i / 89) * 6.283 * 1.1; return { x: Math.cos(a) * (0.1 + N(r) * 0.02), y: Math.sin(a) * (0.1 + N(r) * 0.02) }; }); break;
  }
  let dense = densify(pts);
  if (kind !== 'scribble' && kind !== 'blob') dense = roundCorners(dense, nz.round * 0.5);
  dense = wobble(dense, nz.wobble, r);
  dense = xform(dense, U(r, -180, 180), U(r, 0.9, 1.1), U(r, 0.9, 1.1), false);
  const vp = opts.viewport ?? pick(r, VIEWPORTS);
  const size = kind === 'blob' ? U(r, 0.12, 0.22) : kind === 'scribble' ? 1 : U(r, 0.2, 0.5);
  return finish(dense, r, size, [U(r, 0.35, 0.65), U(r, 0.35, 0.65)], vp, nz, source, opts);
}

/** Re-describe the same geometric path with `factor` times as many samples (linear interpolation). */
export function resampleStroke(s: Stroke, factor: number): Stroke {
  const pts = s.points;
  const out: Stroke['points'] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    for (let k = 0; k < factor; k++) {
      const t = k / factor;
      const a = pts[i]!, b = pts[i + 1]!;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, t: a.t + (b.t - a.t) * t });
    }
  }
  out.push(pts[pts.length - 1]!);
  return { ...s, points: out };
}
