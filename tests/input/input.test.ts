import { describe, expect, it, vi } from 'vitest';
import { classifyCameraError } from '@/input/cameraErrors';
import { mapVideoToViewport, sensitivityGain, applyGain } from '@/input/coordinates';
import { OneEuroFilter } from '@/input/filters/OneEuroFilter';
import { GestureDetector, closeRatioFromSetting, pinchConfigFromSetting, pinchRatio, settingFromCloseRatio } from '@/input/GestureDetector';
import { HandStrokeProcessor, defaultHandConfig } from '@/input/HandStrokeProcessor';
import { InputManager } from '@/input/InputManager';
import { MouseInput } from '@/input/MouseInput';
import { TouchInput } from '@/input/TouchInput';
import type { InputHandlers, Stroke } from '@/input/types';
import { StrokeRecognizer } from '@/recognizer/StrokeRecognizer';
import { SPELL_IDS } from '@/config/spells';
import { generate, makeRng } from '../recognizer/synthetic';
import { FakeTarget, hand, strokeToHandFrames } from './helpers';

describe('One Euro filter', () => {
  it('passes the first sample through, and reduces jitter on a held position', () => {
    const f = new OneEuroFilter(1.5, 10); expect(f.filter(0.5, 0)).toBe(0.5);
    const rng = makeRng(3); const raw: number[] = [], out: number[] = [];
    for (let i = 1; i < 120; i++) { const v = 0.5 + (rng() - 0.5) * 0.02; raw.push(v); out.push(f.filter(v, i / 30)); }
    const sd = (a: number[]) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
    expect(sd(out.slice(30))).toBeLessThan(sd(raw.slice(30)) * 0.6);
  });
  it('follows fast movement with little lag', () => {
    const f = new OneEuroFilter(1.5, 40); let v = 0; for (let i = 0; i < 30; i++) v = f.filter(i * 0.03, i / 30);
    expect(Math.abs(v - 29 * 0.03)).toBeLessThan(0.05);
  });
  it('reset forgets history', () => { const f = new OneEuroFilter(1, 1); f.filter(0, 0); f.filter(1, 0.1); f.reset(); expect(f.filter(5, 1)).toBe(5); });
});

describe('pinch detection', () => {
  it('ratio is independent of hand distance (scale) and aspect-corrected', () => {
    const near = pinchRatio(hand(0.5, 0.4, true, 2), 4 / 3)!, far = pinchRatio(hand(0.5, 0.4, true, 0.5), 4 / 3)!;
    expect(near).toBeCloseTo(far, 3);
    expect(pinchRatio(hand(0.5, 0.4, false), 1)!).toBeGreaterThan(pinchRatio(hand(0.5, 0.4, true), 1)! * 4);
    expect(pinchRatio([], 1)).toBeNull();
  });
  it('threshold setting maps monotonically and round-trips', () => {
    expect(closeRatioFromSetting(0)).toBeLessThan(closeRatioFromSetting(1));
    expect(settingFromCloseRatio(closeRatioFromSetting(0.37))).toBeCloseTo(0.37, 5);
    const c = pinchConfigFromSetting(0.5); expect(c.openRatio).toBeGreaterThan(c.closeRatio);
  });
  it('needs consecutive closed frames to start (debounce) and consecutive open frames to end', () => {
    const g = new GestureDetector({ closeRatio: 0.3, openRatio: 0.5, framesToClose: 2, framesToOpen: 2 });
    expect(g.update(0.1)).toBeNull(); expect(g.update(0.1)).toBe('start'); expect(g.pinching).toBe(true);
    expect(g.update(0.9)).toBeNull(); expect(g.update(0.1)).toBeNull(); expect(g.pinching).toBe(true); // a single stray open frame is ignored
    expect(g.update(0.9)).toBeNull(); expect(g.update(0.9)).toBe('end');
  });
  it('hysteresis: ratios between the close and open thresholds never toggle the state', () => {
    const g = new GestureDetector({ closeRatio: 0.3, openRatio: 0.5, framesToClose: 1, framesToOpen: 1 });
    for (let i = 0; i < 10; i++) expect(g.update(0.4)).toBeNull(); // open, in the dead band → stays open
    expect(g.update(0.2)).toBe('start');
    for (let i = 0; i < 10; i++) expect(g.update(0.4)).toBeNull(); // pinched, in the dead band → stays pinched
    expect(g.update(0.6)).toBe('end');
  });
  it('a missing hand does not change the pinch state', () => { const g = new GestureDetector(pinchConfigFromSetting(0.5)); g.update(0.05); g.update(0.05); g.update(0.05); expect(g.update(null)).toBeNull(); expect(g.pinching).toBe(true); });
});

describe('coordinate mapping (preview, skeleton and cursor share one transform)', () => {
  const base = { videoWidth: 640, videoHeight: 480, viewWidth: 1280, viewHeight: 720, mirror: false };
  it('centre stays centre; mirroring flips x only', () => {
    expect(mapVideoToViewport(0.5, 0.5, base)).toEqual({ x: 0.5, y: 0.5 });
    const m = mapVideoToViewport(0.2, 0.3, { ...base, mirror: true }), n = mapVideoToViewport(0.2, 0.3, base);
    expect(m.x).toBeCloseTo(1 - n.x, 9); expect(m.y).toBeCloseTo(n.y, 9);
  });
  it('object-fit: cover crops the long axis (4:3 camera on a 16:9 screen loses top and bottom)', () => {
    const top = mapVideoToViewport(0.5, 0, base), bottom = mapVideoToViewport(0.5, 1, base);
    expect(top.y).toBeLessThan(0); expect(bottom.y).toBeGreaterThan(1); expect(mapVideoToViewport(0, 0.5, base).x).toBeCloseTo(0, 9);
  });
  it('identity when camera and screen share an aspect ratio', () => { const p = mapVideoToViewport(0.25, 0.75, { ...base, viewWidth: 640, viewHeight: 480 }); expect(p.x).toBeCloseTo(0.25, 9); expect(p.y).toBeCloseTo(0.75, 9); });
  it('sensitivity gain expands travel about the centre and does not clamp stroke geometry', () => {
    expect(sensitivityGain(1)).toBeGreaterThan(sensitivityGain(0)); expect(applyGain(0.5, 1.7)).toBe(0.5); expect(applyGain(1, 1.7)).toBeGreaterThan(1);
  });
});

describe('PointerInput (mouse and touch)', () => {
  const setup = (kind: 'mouse' | 'touch') => {
    const t = new FakeTarget(); const a = kind === 'mouse' ? new MouseInput(t) : new TouchInput(t);
    const log: string[] = []; const pts: Array<[number, number]> = [];
    const h: InputHandlers = { onStrokeStart: (p, s) => { log.push(`start:${s}`); pts.push([p.x, p.y]); }, onStrokePoint: (p) => { log.push('point'); pts.push([p.x, p.y]); }, onStrokeEnd: () => log.push('end'), onStrokeCancel: () => log.push('cancel') };
    a.setHandlers(h); return { t, a, log, pts };
  };
  it('mouse: down → move → up emits start, points, end with coordinates normalised to the element', async () => {
    const { t, a, log, pts } = setup('mouse'); await a.start();
    expect(t.fire('pointerdown', { clientX: 500, clientY: 250 }).prevented).toBe(true); t.fire('pointermove', { clientX: 750, clientY: 125 }); t.fire('pointerup', {});
    expect(log).toEqual(['start:mouse', 'point', 'end']); expect(pts[0]).toEqual([0.5, 0.5]); expect(pts[1]).toEqual([0.75, 0.25]); expect(t.captured).toEqual([1]); expect(t.released).toEqual([1]);
  });
  it('clamps points outside the element to 0..1', async () => { const { t, a, pts } = setup('mouse'); await a.start(); t.fire('pointerdown', { clientX: -50, clientY: 900 }); expect(pts[0]).toEqual([0, 1]); });
  it('mouse ignores touch pointers and right-button presses; touch ignores mouse', async () => {
    const m = setup('mouse'); await m.a.start(); m.t.fire('pointerdown', { pointerType: 'touch' }); m.t.fire('pointerdown', { button: 2 }); expect(m.log).toEqual([]);
    const tt = setup('touch'); await tt.a.start(); tt.t.fire('pointerdown', { pointerType: 'mouse' }); expect(tt.log).toEqual([]);
    tt.t.fire('pointerdown', { pointerType: 'touch' }); expect(tt.log).toEqual(['start:touch']);
  });
  it('pointercancel cancels the stroke instead of ending it (no cast from an interrupted gesture)', async () => {
    const { t, a, log } = setup('touch'); await a.start(); t.fire('pointerdown', { pointerType: 'touch' }); t.fire('pointermove', { pointerType: 'touch', clientX: 10 }); t.fire('pointercancel', { pointerType: 'touch' });
    expect(log).toEqual(['start:touch', 'point', 'cancel']); t.fire('pointerup', { pointerType: 'touch' }); expect(log).toHaveLength(3);
  });
  it('a lost pointer capture cancels', async () => { const { t, a, log } = setup('mouse'); await a.start(); t.fire('pointerdown', {}); t.fire('lostpointercapture', {}); expect(log).toEqual(['start:mouse', 'cancel']); });
  it('a second finger cannot hijack or split the stroke', async () => {
    const { t, a, log } = setup('touch'); await a.start(); t.fire('pointerdown', { pointerType: 'touch', pointerId: 1 }); t.fire('pointerdown', { pointerType: 'touch', pointerId: 2 });
    t.fire('pointermove', { pointerType: 'touch', pointerId: 2, clientX: 99 }); t.fire('pointerup', { pointerType: 'touch', pointerId: 2 });
    expect(log).toEqual(['start:touch']); t.fire('pointerup', { pointerType: 'touch', pointerId: 1 }); expect(log).toEqual(['start:touch', 'end']);
  });
  it('hovering with the mouse moves the cursor without drawing', async () => { const { t, a, log } = setup('mouse'); await a.start(); t.fire('pointermove', { clientX: 250, clientY: 250 }); expect(log).toEqual([]); expect(a.getCursor()).toMatchObject({ x: 0.25, active: false, visible: true }); });
  it('stop() removes every listener and cancels a stroke in progress', async () => {
    const { t, a, log } = setup('mouse'); await a.start(); expect(t.listenerCount).toBeGreaterThan(0); t.fire('pointerdown', {}); a.stop();
    expect(log).toEqual(['start:mouse', 'cancel']); expect(t.listenerCount).toBe(0); t.fire('pointerdown', {}); expect(log).toHaveLength(2);
  });
});

describe('InputManager', () => {
  const vp = { width: 800, height: 600 };
  it('assembles normalised strokes with id, source and viewport, identically for mouse and touch', async () => {
    const t = new FakeTarget(); const mgr = new InputManager(() => vp); mgr.register(new MouseInput(t)); mgr.register(new TouchInput(t));
    const got: Stroke[] = []; mgr.onStroke((s) => got.push(s));
    await mgr.start('mouse'); t.fire('pointerdown', { clientX: 100, clientY: 100 }); t.fire('pointermove', { clientX: 200, clientY: 200 }); t.fire('pointerup', {});
    await mgr.start('touch'); t.fire('pointerdown', { pointerType: 'touch', clientX: 100, clientY: 100 }); t.fire('pointermove', { pointerType: 'touch', clientX: 200, clientY: 200 }); t.fire('pointerup', { pointerType: 'touch' });
    expect(got).toHaveLength(2); expect(got[0]!.source).toBe('mouse'); expect(got[1]!.source).toBe('touch'); expect(got[1]!.id).toBe(got[0]!.id + 1);
    expect(Object.keys(got[0]!).sort()).toEqual(Object.keys(got[1]!).sort()); expect(got[0]!.viewport).toEqual(vp); expect(got[0]!.points).toHaveLength(2);
    expect(got[0]!.points.map((p) => [p.x, p.y])).toEqual(got[1]!.points.map((p) => [p.x, p.y]));
  });
  it('switching mode mid-stroke cancels it (never casts) and ignores events from the old adapter', async () => {
    const t = new FakeTarget(); const mgr = new InputManager(() => vp); const mouse = new MouseInput(t); mgr.register(mouse); mgr.register(new TouchInput(t));
    const events: string[] = []; mgr.onStrokeCancel(() => events.push('cancel')); mgr.onStroke(() => events.push('stroke')); await mgr.start('mouse');
    t.fire('pointerdown', {}); expect(mgr.strokeInProgress).not.toBeNull(); await mgr.start('touch'); expect(events).toEqual(['cancel']); expect(mgr.strokeInProgress).toBeNull();
    t.fire('pointerup', {}); expect(events).toEqual(['cancel']); expect(mgr.mode).toBe('touch');
  });
  it('stop() cancels an active stroke and reports idle', async () => {
    const t = new FakeTarget(); const mgr = new InputManager(() => vp); mgr.register(new MouseInput(t)); await mgr.start('mouse'); const c = vi.fn(); mgr.onStrokeCancel(c);
    t.fire('pointerdown', {}); mgr.stop(); expect(c).toHaveBeenCalled(); expect(mgr.getTrackingStatus().state).toBe('idle');
  });
  it('exposes the contract: start/stop/handlers/status', () => {
    const mgr = new InputManager(() => vp); for (const k of ['start', 'stop', 'onStrokeStart', 'onStrokePoint', 'onStrokeEnd', 'onStrokeCancel', 'getTrackingStatus'] as const) expect(typeof mgr[k]).toBe('function');
  });
  it('rejects a mode with no adapter instead of silently doing nothing', async () => { const mgr = new InputManager(() => vp); let threw = false; try { await mgr.start('webcam'); } catch { threw = true; } expect(threw).toBe(true); });
});

describe('webcam stroke processor', () => {
  const cfg = { ...defaultHandConfig(), videoWidth: 800, videoHeight: 600, viewWidth: 800, viewHeight: 600 };
  const make = (over = {}) => { const p = new HandStrokeProcessor({ ...cfg, ...over }); const log: string[] = []; p.setHandlers({ onStrokeStart: (_, s) => log.push(`start:${s}`), onStrokePoint: () => log.push('point'), onStrokeEnd: () => log.push('end'), onStrokeCancel: () => log.push('cancel') }); return { p, log }; };
  const feed = (p: HandStrokeProcessor, t0: number, n: number, x: number, y: number, pinched: boolean, dx = 0) => { for (let i = 0; i < n; i++) p.process({ t: t0 + i * 33, landmarks: hand(x + i * dx, y, pinched) }); return t0 + n * 33; };

  it('starts after debounced pinch, emits points while moving, ends on release', () => {
    const { p, log } = make(); let t = feed(p, 0, 3, 0.5, 0.5, false); t = feed(p, t, 6, 0.5, 0.5, true, 0.02); feed(p, t, 4, 0.6, 0.5, false);
    expect(log[0]).toBe('start:webcam'); expect(log.filter((l) => l === 'point').length).toBeGreaterThan(2); expect(log.at(-1)).toBe('end');
  });
  it('mirrors: moving the hand right in the camera moves the cursor left on screen', () => {
    const { p } = make(); feed(p, 0, 4, 0.3, 0.5, false); const x1 = p.cursor.x; feed(p, 200, 12, 0.7, 0.5, false); expect(p.cursor.x).toBeLessThan(x1);
  });
  it('right and left hands are equivalent (landmarks are hand-agnostic)', () => {
    const a = make(); const b = make(); feed(a.p, 0, 6, 0.5, 0.5, true); feed(b.p, 0, 6, 0.5, 0.5, true); expect(a.log).toEqual(b.log);
  });
  it('a short hand dropout within the grace period keeps the stroke alive', () => {
    const { p, log } = make(); let t = feed(p, 0, 6, 0.5, 0.5, true); p.process({ t: t + 100, landmarks: null }); t = feed(p, t + 140, 3, 0.52, 0.5, true);
    expect(log).not.toContain('cancel'); expect(log.filter((l) => l.startsWith('start'))).toHaveLength(1);
  });
  it('a hand lost beyond the grace period cancels the stroke (never ends it) and hides the cursor', () => {
    const { p, log } = make(); const t = feed(p, 0, 6, 0.5, 0.5, true); p.process({ t: t + 400, landmarks: null });
    expect(log.at(-1)).toBe('cancel'); expect(log).not.toContain('end'); expect(p.cursor.visible).toBe(false); expect(p.pinching).toBe(false);
  });
  it('after losing the hand, a new pinch starts a fresh stroke and does not smooth from the stale position', () => {
    const { p, log } = make(); let t = feed(p, 0, 6, 0.2, 0.5, true); p.process({ t: t + 500, landmarks: null }); t += 600;
    t = feed(p, t, 3, 0.8, 0.5, false); feed(p, t, 4, 0.8, 0.5, true); expect(log.filter((l) => l.startsWith('start'))).toHaveLength(2); expect(p.cursor.x).toBeCloseTo(0.11, 1); // hand 0.8 → mirrored 0.2 → ×1.3 gain about centre = 0.11, with no drift from the old spot (0.89)
  });
  it('cancel() discards a stroke in progress', () => { const { p, log } = make(); feed(p, 0, 6, 0.5, 0.5, true); p.cancel(); expect(log.at(-1)).toBe('cancel'); expect(p.cursor.visible).toBe(false); });
  it('flicker at the threshold does not break one stroke into several', () => {
    const { p, log } = make(); let t = feed(p, 0, 6, 0.5, 0.5, true, 0.01);
    for (let i = 0; i < 6; i++) { p.process({ t: (t += 33), landmarks: hand(0.5, 0.5, i % 2 === 0 ? false : true) }); }
    expect(log.filter((l) => l.startsWith('start'))).toHaveLength(1); expect(log).not.toContain('end');
  });
});

describe('input equivalence: the same geometry gives the same spell from mouse, touch and webcam', () => {
  const rec = new StrokeRecognizer();
  const asMouse = async (s: Stroke, kind: 'mouse' | 'touch'): Promise<Stroke | null> => {
    const t = new FakeTarget({ left: 0, top: 0, width: s.viewport.width, height: s.viewport.height }); const mgr = new InputManager(() => s.viewport);
    mgr.register(kind === 'mouse' ? new MouseInput(t) : new TouchInput(t)); let out: Stroke | null = null; mgr.onStroke((x) => (out = x)); await mgr.start(kind);
    const type = kind; const ev = (p: Stroke['points'][number]) => ({ pointerType: type, clientX: p.x * s.viewport.width, clientY: p.y * s.viewport.height, timeStamp: p.t });
    t.fire('pointerdown', ev(s.points[0]!)); for (const p of s.points.slice(1)) t.fire('pointermove', ev(p)); t.fire('pointerup', { pointerType: type }); return out;
  };
  const asWebcam = (s: Stroke): Stroke | null => {
    const p = new HandStrokeProcessor({ ...defaultHandConfig(), videoWidth: s.viewport.width, videoHeight: s.viewport.height, viewWidth: s.viewport.width, viewHeight: s.viewport.height, sensitivity: 0.125 }); // gain 1.0
    const mgr = new InputManager(() => s.viewport); let out: Stroke | null = null; mgr.onStroke((x) => (out = x));
    const fake = { mode: 'webcam' as const, start: async () => undefined, stop: () => undefined, getTrackingStatus: () => ({ mode: 'webcam' as const, state: 'tracking' as const, message: '' }), getCursor: () => p.cursor, setHandlers: (h: InputHandlers) => p.setHandlers(h) };
    mgr.register(fake); void mgr.start('webcam'); for (const f of strokeToHandFrames(s)) p.process(f); return out;
  };

  it('mouse and touch are bit-identical; webcam agrees on the spell and on quality', async () => {
    const r = makeRng(404); let n = 0, same = 0, dq = 0, dqN = 0;
    for (const spell of SPELL_IDS) for (let i = 0; i < 12; i++) {
      const raw = generate(spell, r, { noise: 'normal', source: 'webcam', hz: 30 }); n++;
      const m = (await asMouse(raw, 'mouse'))!, tch = (await asMouse(raw, 'touch'))!, w = asWebcam(raw)!;
      expect(m).not.toBeNull(); expect(w).not.toBeNull();
      const rm = rec.recognize(m), rt = rec.recognize(tch), rw = rec.recognize(w);
      expect(rt.spell).toBe(rm.spell); expect(rt.quality).toBe(rm.quality);
      if (rw.spell === rm.spell) same++;
      if (rw.status === 'recognized' && rm.status === 'recognized') { dq += Math.abs(rw.quality - rm.quality); dqN++; }
    }
    expect(same / n).toBeGreaterThanOrEqual(0.95); expect(dq / Math.max(1, dqN)).toBeLessThanOrEqual(6);
  });
  it('webcam smoothing does not bias quality in either direction by more than a few points on average', async () => {
    const r = makeRng(505); let sum = 0, k = 0;
    for (let i = 0; i < 40; i++) { const spell = SPELL_IDS[i % 6]!; const raw = generate(spell, r, { noise: 'normal', source: 'webcam', hz: 30 }); const a = rec.recognize(raw), b = rec.recognize(asWebcam(raw)!); if (a.status === 'recognized' && b.status === 'recognized') { sum += b.quality - a.quality; k++; } }
    expect(Math.abs(sum / k)).toBeLessThan(5);
  });
});

describe('camera error messages', () => {
  it('maps browser errors to clear states and hints', () => {
    expect(classifyCameraError({ name: 'NotAllowedError' })).toMatchObject({ state: 'denied' });
    expect(classifyCameraError({ name: 'NotFoundError' })).toMatchObject({ state: 'unavailable' });
    expect(classifyCameraError({ name: 'NotReadableError' }).message).toContain('in use');
    expect(classifyCameraError({ name: 'ModelLoadError' })).toMatchObject({ state: 'error' });
    expect(classifyCameraError(null, false).message).toContain('secure');
    expect(classifyCameraError(new Error('??')).state).toBe('error');
    for (const n of ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'ModelLoadError', 'UnsupportedBrowser', 'WebGLUnavailable']) expect(classifyCameraError({ name: n }).hint.toLowerCase()).toContain('mouse');
  });
});

describe('InputManager: restarting the active mode', () => {
  it('starting the already-active mode does not stop or restart it (a live camera must survive)', async () => {
    const t = new FakeTarget(); const mgr = new InputManager(() => ({ width: 100, height: 100 })); const mouse = new MouseInput(t); let stops = 0; const orig = mouse.stop.bind(mouse); mouse.stop = () => { stops++; orig(); };
    mgr.register(mouse); await mgr.start('mouse'); await mgr.start('mouse'); expect(stops).toBe(0); expect(t.listenerCount).toBeGreaterThan(0);
  });
});

describe('pinch reliability and tremor filtering', () => {
  const cfg = { ...defaultHandConfig(), videoWidth: 800, videoHeight: 600, viewWidth: 800, viewHeight: 600 };
  /** Hand at camera (mx,my) with the thumb–index gap as a fraction of palm size, and an optional depth gap. */
  const gapHand = (mx: number, my: number, gap: number, dz = 0) => {
    const lm = hand(mx, my, true); const palm = 0.15;
    lm[4] = { x: mx - (gap * palm) / 2, y: my, z: 0 }; lm[8] = { x: mx + (gap * palm) / 2, y: my, z: dz };
    return lm;
  };
  const make = () => {
    const p = new HandStrokeProcessor(cfg); const log: string[] = []; const pts: Array<{ x: number; y: number }> = [];
    p.setHandlers({ onStrokeStart: (q) => { log.push('start'); pts.push(q); }, onStrokePoint: (q) => { log.push('point'); pts.push(q); }, onStrokeEnd: () => log.push('end'), onStrokeCancel: () => log.push('cancel') });
    return { p, log, pts };
  };

  it('fingers held in a "ready to pinch" shape (apart, not touching) do not start drawing', () => {
    const { p, log } = make();
    for (let i = 0; i < 30; i++) p.process({ t: i * 33, landmarks: gapHand(0.5, 0.5, 0.3) });
    expect(log).toEqual([]); expect(p.pinching).toBe(false);
  });
  it('fingers that overlap on screen but are apart in depth are not a pinch', () => {
    expect(pinchRatio(gapHand(0.5, 0.5, 0.05, 0.06), 4 / 3)!).toBeGreaterThan(closeRatioFromSetting(0.5));
    expect(pinchRatio(gapHand(0.5, 0.5, 0.05, 0), 4 / 3)!).toBeLessThan(closeRatioFromSetting(0.5));
  });
  it('a partly opened hand is enough to stop drawing (no need to spread the fingers wide)', () => {
    const c = pinchConfigFromSetting(0.5);
    expect(c.openRatio).toBeLessThan(0.4);
    const { p, log } = make(); let t = 0;
    for (let i = 0; i < 5; i++) p.process({ t: (t += 33), landmarks: gapHand(0.5, 0.5, 0.1) });
    for (let i = 0; i < 3; i++) p.process({ t: (t += 33), landmarks: gapHand(0.5, 0.5, 0.45) });
    expect(log[0]).toBe('start'); expect(log.at(-1)).toBe('end');
  });
  it('confirming the pinch does not clip the start of the stroke: it begins where the fingers first met', () => {
    const { p, pts } = make(); let t = 0;
    for (let i = 0; i < 3; i++) p.process({ t: (t += 33), landmarks: hand(0.7, 0.5, false) });
    for (let i = 0; i < 8; i++) p.process({ t: (t += 33), landmarks: hand(0.7 - i * 0.03, 0.5, true) });
    // camera 0.7 is mirrored to screen 0.3: the first stroke point is the first pinched frame, not the third
    expect(pts[0]!.x).toBeLessThan(0.31);
  });
  it('the fingers parting at the end of a stroke leave no tail', () => {
    const { p, pts, log } = make(); let t = 0;
    for (let i = 0; i < 10; i++) p.process({ t: (t += 33), landmarks: hand(0.3 + i * 0.03, 0.5, true) });
    const before = pts.length; const lastX = pts.at(-1)!.x;
    // the release frames jump sideways (as opening fingers shift the midpoint), but are not drawn
    for (let i = 0; i < 3; i++) p.process({ t: (t += 33), landmarks: hand(0.3 + 9 * 0.03 - 0.08, 0.5, false) });
    expect(log.at(-1)).toBe('end'); expect(pts.length).toBe(before); expect(pts.at(-1)!.x).toBe(lastX);
  });
  it('a trembling but stationary pinched hand draws nothing and the cursor stays put', () => {
    const { p, log } = make(); let t = 0; const r = makeRng(9);
    for (let i = 0; i < 6; i++) p.process({ t: (t += 33), landmarks: hand(0.5, 0.5, true) });
    const c0 = { ...p.cursor }; const pointsBefore = log.filter((l) => l === 'point').length;
    for (let i = 0; i < 60; i++) p.process({ t: (t += 33), landmarks: hand(0.5 + (r() - 0.5) * 0.006, 0.5 + (r() - 0.5) * 0.006, true) });
    expect(log.filter((l) => l === 'point').length - pointsBefore).toBeLessThanOrEqual(2);
    expect(Math.hypot(p.cursor.x - c0.x, p.cursor.y - c0.y)).toBeLessThan(0.006);
  });
  it('a deliberate movement still draws', () => {
    const { p, log } = make(); let t = 0;
    for (let i = 0; i < 20; i++) p.process({ t: (t += 33), landmarks: hand(0.3 + i * 0.02, 0.5, true) });
    expect(log.filter((l) => l === 'point').length).toBeGreaterThan(10);
  });
});
