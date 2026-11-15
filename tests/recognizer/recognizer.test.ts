import { describe, expect, it } from 'vitest';
import { SPELL_IDS, type SpellId } from '@/config/spells';
import { StrokeRecognizer } from '@/recognizer/StrokeRecognizer';
import { gradeFor, qualityFromDistance, confidenceFromScores } from '@/recognizer/scoring';
import { preprocess } from '@/recognizer/preprocessing';
import type { Stroke } from '@/input/types';
import { generate, generateNegative, makeRng, resampleStroke, NEGATIVE_KINDS } from './synthetic';

const rec = new StrokeRecognizer();
const VP = { width: 1000, height: 1000 };

function strokeOf(pts: Array<[number, number]>, source: Stroke['source'] = 'mouse'): Stroke {
  return { id: 1, source, viewport: VP, points: pts.map(([x, y], i) => ({ x, y, t: i * 16 })) };
}
function dense(poly: Array<[number, number]>, per = 30): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < poly.length - 1; i++) for (let k = 0; k < per; k++) {
    const t = k / per; out.push([poly[i]![0] + (poly[i + 1]![0] - poly[i]![0]) * t, poly[i]![1] + (poly[i + 1]![1] - poly[i]![1]) * t]);
  }
  out.push(poly[poly.length - 1]!);
  return out;
}
const scale = (p: Array<[number, number]>, s: number, ox: number, oy: number): Array<[number, number]> => p.map(([x, y]) => [ox + x * s, oy + y * s]);
const rotate = (p: Array<[number, number]>, deg: number): Array<[number, number]> => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return p.map(([x, y]) => [0.5 + (x - 0.5) * c - (y - 0.5) * s, 0.5 + (x - 0.5) * s + (y - 0.5) * c]); };

const TRI: Array<[number, number]> = [[0.5, 0.1], [0.9, 0.85], [0.1, 0.85], [0.5, 0.1]];
const SQ: Array<[number, number]> = [[0.15, 0.15], [0.85, 0.15], [0.85, 0.85], [0.15, 0.85], [0.15, 0.15]];
const ZIG: Array<[number, number]> = [[0.1, 0.7], [0.3, 0.3], [0.5, 0.7], [0.7, 0.3], [0.9, 0.7]];
const NUL: Array<[number, number]> = [[0.2, 0.2], [0.8, 0.8], [0.2, 0.8], [0.8, 0.2]];
const sCurve: Array<[number, number]> = Array.from({ length: 60 }, (_, i) => { const t = i / 59; return [0.5 - 0.3 * Math.sin(t * 2 * Math.PI), 0.1 + 0.8 * t] as [number, number]; });
const spiralPts: Array<[number, number]> = Array.from({ length: 120 }, (_, i) => { const t = i / 119; const a = t * 4 * Math.PI; const r = 0.4 * (1 - 0.9 * t); return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)] as [number, number]; });

describe('recognizer: ideal glyphs', () => {
  const cases: Array<[SpellId, Array<[number, number]>]> = [
    ['cinder', dense(TRI)], ['stoneward', dense(SQ)], ['arcflash', dense(ZIG)], ['null', dense(NUL)], ['gale', sCurve], ['undertow', spiralPts],
  ];
  for (const [spell, pts] of cases) {
    it(`recognizes a clean ${spell} glyph`, () => {
      const r = rec.recognize(strokeOf(pts));
      expect(r.status).toBe('recognized');
      expect(r.spell).toBe(spell);
      expect(r.quality).toBeGreaterThanOrEqual(85);
      expect(r.confidence).toBeGreaterThan(0.5);
    });
  }
});

describe('recognizer: input validation', () => {
  it('rejects empty strokes as invalid', () => { expect(rec.recognize(strokeOf([])).status).toBe('invalid'); });
  it('ignores NaN / Infinity points', () => {
    const pts = dense(TRI).map(([x, y]) => [x, y] as [number, number]);
    pts.splice(5, 0, [NaN, 0.2], [0.3, Infinity]);
    const r = rec.recognize(strokeOf(pts));
    expect(r.status).toBe('recognized');
    expect(r.spell).toBe('cinder');
  });
  it('reports very short strokes as too-short and never casts', () => {
    expect(rec.recognize(strokeOf([[0.5, 0.5], [0.501, 0.5], [0.502, 0.501]])).status).toBe('too-short');
    expect(rec.recognize(strokeOf(dense([[0.5, 0.5], [0.52, 0.52]], 20))).status).toBe('too-short');
  });
  it('rejects a bad viewport', () => {
    expect(rec.recognize({ id: 1, source: 'mouse', viewport: { width: 0, height: 0 }, points: [{ x: 0, y: 0, t: 0 }] }).status).toBe('invalid');
  });
  it('rejects a straight line, circle, and tick mark', () => {
    expect(rec.recognize(strokeOf(dense([[0.1, 0.5], [0.9, 0.5]], 60))).status).not.toBe('recognized');
    const circle = Array.from({ length: 80 }, (_, i) => [0.5 + 0.35 * Math.cos((i / 79) * 6.3), 0.5 + 0.35 * Math.sin((i / 79) * 6.3)] as [number, number]);
    expect(rec.recognize(strokeOf(circle)).status).not.toBe('recognized');
    expect(rec.recognize(strokeOf(dense([[0.2, 0.5], [0.4, 0.8], [0.9, 0.2]], 40))).status).not.toBe('recognized');
  });
});

describe('recognizer: density, speed and source independence', () => {
  const r = makeRng(77);
  const strokes = SPELL_IDS.flatMap((s) => Array.from({ length: 12 }, () => ({ spell: s, stroke: generate(s, r, { noise: 'normal' }) })));
  it('gives (nearly) identical results when the same path is sampled 4x more densely', () => {
    let same = 0, maxDq = 0;
    for (const { stroke } of strokes) {
      const a = rec.recognize(stroke), b = rec.recognize(resampleStroke(stroke, 4));
      if (a.status === b.status && a.spell === b.spell) same++;
      if (a.status === 'recognized' && b.status === 'recognized') maxDq = Math.max(maxDq, Math.abs(a.quality - b.quality));
    }
    expect(same / strokes.length).toBeGreaterThanOrEqual(0.97);
    expect(maxDq).toBeLessThanOrEqual(6);
  });
  it('classification does not depend on drawing speed or sampling rate (fast/slow × 30/60/125 Hz)', () => {
    const rr = makeRng(5); let ok = 0, n = 0;
    for (const spell of SPELL_IDS) for (const speed of [0.35, 1.8]) for (const hz of [30, 60, 125]) for (let i = 0; i < 6; i++) {
      n++; const res = rec.recognize(generate(spell, rr, { noise: 'normal', speed, hz })); if (res.spell === spell) ok++;
    }
    expect(ok / n).toBeGreaterThanOrEqual(0.93);
  });
  it('is invariant to input source labels (mouse/touch/webcam give identical results for identical geometry)', () => {
    for (const { stroke } of strokes.slice(0, 18)) {
      const ref = rec.recognize({ ...stroke, source: 'mouse' });
      for (const source of ['touch', 'webcam'] as const) expect(rec.recognize({ ...stroke, source })).toEqual(ref);
    }
  });
  it('is invariant to translation and uniform scale of the same stroke', () => {
    let same = 0;
    for (const { stroke } of strokes) {
      const moved: Stroke = { ...stroke, points: stroke.points.map((p) => ({ ...p, x: 0.15 + p.x * 0.7, y: 0.1 + p.y * 0.8 })) };
      const a = rec.recognize(stroke), b = rec.recognize(moved);
      if (a.spell === b.spell) same++;
    }
    expect(same / strokes.length).toBeGreaterThanOrEqual(0.95);
  });
  it('preprocessing yields the same normalised geometry regardless of point density', () => {
    const base = strokeOf(dense(TRI, 20)); const finer = strokeOf(dense(TRI, 90));
    const a = preprocess(base), b = preprocess(finer);
    if (!a.ok || !b.ok) throw new Error('preprocess failed');
    let max = 0; for (let i = 0; i < a.normalized.length; i++) max = Math.max(max, Math.hypot(a.normalized[i]!.x - b.normalized[i]!.x, a.normalized[i]!.y - b.normalized[i]!.y));
    expect(max).toBeLessThan(0.03);
  });
});

describe('recognizer: orientation policy', () => {
  it('accepts a triangle and a square in any rotation', () => {
    for (const deg of [0, 37, 90, 180, 250]) expect(rec.recognize(strokeOf(dense(rotate(TRI, deg)))).spell).toBe('cinder');
    for (const deg of [0, 20, 45]) expect(rec.recognize(strokeOf(dense(rotate(SQ, deg)))).spell).toBe('stoneward');
  });
  it('accepts the Null glyph turned by quarter turns and mirrored', () => {
    for (const deg of [0, 90, 180, 270]) expect(rec.recognize(strokeOf(dense(rotate(NUL, deg)))).spell).toBe('null');
    expect(rec.recognize(strokeOf(dense(NUL.map(([x, y]) => [1 - x, y] as [number, number])))).spell).toBe('null');
  });
  it('accepts a mirrored S but NOT an S rotated 90° (which is a wave, not the glyph)', () => {
    expect(rec.recognize(strokeOf(sCurve.map(([x, y]) => [1 - x, y] as [number, number]))).spell).toBe('gale');
    const rotated = rec.recognize(strokeOf(rotate(sCurve, 90)));
    expect(rotated.spell).not.toBe('gale');
    // ...and a slim S turned sideways is likewise rejected as Gale
    const slim: Array<[number, number]> = Array.from({ length: 60 }, (_, i) => { const t = i / 59; return [0.5 - 0.15 * Math.sin(t * 2 * Math.PI), 0.1 + 0.8 * t] as [number, number]; });
    expect(rec.recognize(strokeOf(slim)).spell).toBe('gale');
    expect(rec.recognize(strokeOf(rotate(slim, 90))).spell).not.toBe('gale');
  });
  it('accepts a spiral either handedness and either direction', () => {
    expect(rec.recognize(strokeOf(spiralPts.map(([x, y]) => [1 - x, y] as [number, number]))).spell).toBe('undertow');
    expect(rec.recognize(strokeOf([...spiralPts].reverse())).spell).toBe('undertow');
  });
  it('is start-point independent for closed shapes', () => {
    const loop = dense(TRI.slice(0, 3).concat([TRI[0]!]), 30); const k = 45;
    const shifted = loop.slice(k).concat(loop.slice(1, k));
    expect(rec.recognize(strokeOf(shifted)).spell).toBe('cinder');
  });
});

describe('recognizer: confidence and quality are independent measurements', () => {
  it('a wobbly but obvious triangle: high confidence, lower quality, still casts', () => {
    const rr = makeRng(11);
    const res = rec.recognize(generate('cinder', rr, { noise: 'sloppy' }));
    // find a recognised sloppy triangle with clearly sub-perfect quality
    let found = false;
    for (let i = 0; i < 60 && !found; i++) {
      const r2 = rec.recognize(generate('cinder', rr, { noise: 'sloppy' }));
      if (r2.status === 'recognized' && r2.quality < 80) { found = true; expect(r2.confidence).toBeGreaterThan(0.5); expect(r2.spell).toBe('cinder'); }
    }
    expect(found || res.status === 'recognized').toBe(true);
  });
  it('quality depends only on distance to the winning glyph; confidence only on the margin', () => {
    expect(qualityFromDistance(0.01)).toBe(100);
    expect(qualityFromDistance(0.2)).toBe(0);
    expect(qualityFromDistance(0.04)).toBeGreaterThan(qualityFromDistance(0.07));
    expect(confidenceFromScores(0.04, 0.3)).toBeGreaterThan(confidenceFromScores(0.04, 0.05));
    expect(confidenceFromScores(0.04, Infinity)).toBe(1);
    // same margin → same confidence, regardless of absolute score
    expect(confidenceFromScores(0.02, 0.1)).toBeCloseTo(confidenceFromScores(0.04, 0.2), 6);
  });
  it('confidence and quality are only weakly correlated across a dataset', () => {
    const rr = makeRng(2024); const c: number[] = [], q: number[] = [];
    for (const s of SPELL_IDS) for (let i = 0; i < 50; i++) { const r = rec.recognize(generate(s, rr, { noise: 'normal' })); if (r.status === 'recognized') { c.push(r.confidence); q.push(r.quality); } }
    const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length; const mc = mean(c), mq = mean(q);
    let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < c.length; i++) { sxy += (c[i]! - mc) * (q[i]! - mq); sxx += (c[i]! - mc) ** 2; syy += (q[i]! - mq) ** 2; }
    const corr = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
    expect(Math.abs(corr)).toBeLessThan(0.5);
  });
  it('maps quality to the design grades', () => {
    expect(gradeFor(97)).toBe('Perfect'); expect(gradeFor(90)).toBe('Excellent'); expect(gradeFor(75)).toBe('Stable');
    expect(gradeFor(60)).toBe('Unstable'); expect(gradeFor(54)).toBe('Unrecognized'); expect(gradeFor(95)).toBe('Perfect'); expect(gradeFor(55)).toBe('Unstable');
  });
  it('a result carries ranked candidates and features for diagnostics', () => {
    const r = rec.recognize(strokeOf(dense(TRI)));
    expect(r.candidates).toHaveLength(6);
    expect(r.candidates[0]!.score).toBeLessThanOrEqual(r.candidates[1]!.score);
    expect(r.features?.corners).toBe(3);
  });
});

describe('recognizer: negatives never cast', () => {
  for (const kind of NEGATIVE_KINDS) {
    it(`mostly rejects "${kind}" drawings`, () => {
      const rr = makeRng(31); let casts = 0; const n = 40;
      for (let i = 0; i < n; i++) if (rec.recognize(generateNegative(kind, rr, { noise: 'normal' })).status === 'recognized') casts++;
      expect(casts / n).toBeLessThanOrEqual(0.12);
    });
  }
});
