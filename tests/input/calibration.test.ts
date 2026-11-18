import { describe, expect, it } from 'vitest';
import { CalibrationAnalyzer, analyzeLuma } from '@/input/calibration';
import { hand } from './helpers';

const feed = (c: CalibrationAnalyzer, n: number, t0: number, mk: (i: number) => ReturnType<typeof hand> | null, ratio: (i: number) => number | null = () => 0.9) => {
  let t = t0; for (let i = 0; i < n; i++) { t += 33; c.addFrame({ t, landmarks: mk(i), pinchRatio: ratio(i), videoWidth: 640, videoHeight: 480 }); } return t;
};
const state = (c: CalibrationAnalyzer, id: string) => c.checks().find((x) => x.id === id)!.state;

describe('calibration uses real tracking data', () => {
  it('reports pending everywhere before any data, and is not ready', () => {
    const c = new CalibrationAnalyzer(); expect(c.checks().every((x) => x.state === 'pending')).toBe(true); expect(c.ready).toBe(false); expect(c.result(0)).toBeNull();
  });
  it('lighting: dark and washed-out frames fail, dim warns, good passes (from actual pixel data)', () => {
    const c = new CalibrationAnalyzer(); c.addLuma(0.05, 0.1); expect(state(c, 'lighting')).toBe('fail');
    c.reset(); c.addLuma(0.97, 0.05); expect(state(c, 'lighting')).toBe('fail'); c.reset(); c.addLuma(0.24, 0.12); expect(state(c, 'lighting')).toBe('warn'); c.reset(); c.addLuma(0.5, 0.2); expect(state(c, 'lighting')).toBe('ok');
    expect(c.checks().find((x) => x.id === 'lighting')!.message.length).toBeGreaterThan(5);
    const px = new Uint8ClampedArray(4 * 100).fill(0); for (let i = 0; i < px.length; i += 4) px[i + 3] = 255; expect(analyzeLuma(px).mean).toBe(0);
    const white = new Uint8ClampedArray(4 * 100).fill(255); expect(analyzeLuma(white).mean).toBeCloseTo(1, 5);
  });
  it('hand visibility: absent → fail, flickering → warn, steady → ok', () => {
    let c = new CalibrationAnalyzer(); feed(c, 30, 0, () => null); expect(state(c, 'hand')).toBe('fail');
    c = new CalibrationAnalyzer(); feed(c, 30, 0, (i) => (i % 2 ? hand(0.5, 0.4, false) : null)); expect(state(c, 'hand')).toBe('warn');
    c = new CalibrationAnalyzer(); feed(c, 30, 0, () => hand(0.5, 0.4, false)); expect(state(c, 'hand')).toBe('ok');
  });
  it('distance: too far, too close and good are told apart with actionable messages', () => {
    const run = (scale: number) => { const c = new CalibrationAnalyzer(); feed(c, 20, 0, () => hand(0.5, 0.4, false, scale, 640 / 480)); return c.checks().find((x) => x.id === 'distance')!; };
    expect(run(0.3).state).toBe('fail'); expect(run(0.3).message).toContain('closer'); expect(run(3.4).state).toBe('fail'); expect(run(3.4).message).toContain('back'); expect(run(1.3).state).toBe('ok');
  });
  it('pinch is only confirmed after BOTH an open hand and a pinch have actually been observed', () => {
    const c = new CalibrationAnalyzer(); feed(c, 10, 0, () => hand(0.5, 0.4, false), () => 0.95); expect(state(c, 'pinch')).toBe('pending'); expect(c.checks().find((x) => x.id === 'pinch')!.message).toContain('pinch');
    feed(c, 10, 400, () => hand(0.5, 0.4, true), () => 0.12); expect(state(c, 'pinch')).toBe('ok'); expect(c.result(1)!.pinchOpen).toBeGreaterThan(c.result(1)!.pinchClosed * 3);
  });
  it('a hand that never changes shape cannot pass the pinch check', () => {
    const c = new CalibrationAnalyzer(); feed(c, 40, 0, () => hand(0.5, 0.4, false), () => 0.62); expect(state(c, 'pinch')).not.toBe('ok'); expect(c.result(0)).toBeNull();
  });
  it('stability: frequent tracking loss fails; a shaking hand warns; a steady hand passes', () => {
    let c = new CalibrationAnalyzer(); feed(c, 80, 0, (i) => (i % 3 === 0 ? null : hand(0.5, 0.4, false))); expect(state(c, 'stability')).toBe('fail');
    c = new CalibrationAnalyzer(); feed(c, 30, 0, (i) => hand(0.3 + (i % 2) * 0.4, 0.4, false)); expect(state(c, 'stability')).toBe('warn');
    c = new CalibrationAnalyzer(); feed(c, 30, 0, () => hand(0.5, 0.4, false)); expect(state(c, 'stability')).toBe('ok');
  });
  it('is ready only when everything passes, and then produces a persisted recommendation derived from measured pinch range', () => {
    const c = new CalibrationAnalyzer(); c.setCameraActive(true); c.addLuma(0.5, 0.2);
    let t = feed(c, 20, 0, () => hand(0.5, 0.4, false, 1.3, 640 / 480), () => 0.95); expect(c.ready).toBe(false);
    t = feed(c, 20, t, () => hand(0.5, 0.4, true, 1.3, 640 / 480), () => 0.12); feed(c, 20, t, () => hand(0.5, 0.4, false, 1.3, 640 / 480), () => 0.95);
    expect(c.ready).toBe(true); const r = c.result(123)!;
    expect(r.completedAt).toBe(123); expect(r.recommendedPinch).toBeGreaterThanOrEqual(0); expect(r.recommendedPinch).toBeLessThanOrEqual(1); expect(r.lighting).toBeCloseTo(0.5, 5); expect(r.pinchClosed).toBeCloseTo(0.12, 5); expect(r.pinchOpen).toBeCloseTo(0.95, 5);
  });
  it('a failed check blocks readiness and is listed as a blocker with guidance', () => {
    const c = new CalibrationAnalyzer(); c.setCameraActive(true); c.addLuma(0.03, 0.01); feed(c, 20, 0, () => hand(0.5, 0.4, false, 1.3, 640 / 480)); expect(c.ready).toBe(false); expect(c.blockers.some((b) => b.id === 'lighting')).toBe(true);
  });
});
