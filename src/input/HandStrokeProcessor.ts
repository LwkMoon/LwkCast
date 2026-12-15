import { OneEuroFilter } from './filters/OneEuroFilter';
import { applyGain, mapVideoToViewport, sensitivityGain } from './coordinates';
import { GestureDetector, LM, pinchConfigFromSetting, pinchRatio, type Landmark } from './GestureDetector';
import type { CursorSample, InputHandlers, StrokePoint } from './types';
import { lerp } from '@/utils/geometry';

export interface HandProcessorConfig {
  mirror: boolean;
  videoWidth: number;
  videoHeight: number;
  viewWidth: number;
  viewHeight: number;
  /** 0..1 UI settings. */
  sensitivity: number;
  smoothing: number;
  pinchThreshold: number;
  /** A hand lost for longer than this mid-stroke cancels the stroke. */
  lossGraceMs: number;
}

export const defaultHandConfig = (): HandProcessorConfig => ({
  mirror: true, videoWidth: 640, videoHeight: 480, viewWidth: 1280, viewHeight: 720,
  sensitivity: 0.5, smoothing: 0.5, pinchThreshold: 0.5, lossGraceMs: 250,
});

export interface HandFrame {
  /** ms, monotonic clock. */
  t: number;
  /** 21 landmarks in camera-frame coordinates, or null when no hand is visible. */
  landmarks: readonly Landmark[] | null;
}

/**
 * Turns per-frame hand landmarks into the shared stroke events. Pure and clock-driven by frame timestamps,
 * so it is fully testable without a camera. Knows nothing about spells.
 */
export class HandStrokeProcessor {
  cursor: CursorSample = { x: 0.5, y: 0.5, active: false, visible: false };
  pinching = false;
  handVisible = false;
  private gesture: GestureDetector;
  private fx: OneEuroFilter;
  private fy: OneEuroFilter;
  private drawing = false;
  private lastSeen = -Infinity;
  private lastEmit: { x: number; y: number } | null = null;
  /** Tremor stabiliser anchor, in viewport pixels. */
  private anchor: { x: number; y: number } | null = null;
  /** Points held back while a release is being confirmed; dropped if it is, so the opening fingers leave no tail. */
  private held: StrokePoint[] = [];
  /** Points from the frames where a pinch was being confirmed; the stroke starts from the first of them. */
  private pre: StrokePoint[] = [];
  private handlers: InputHandlers | null = null;

  constructor(private cfg: HandProcessorConfig) {
    this.gesture = new GestureDetector(pinchConfigFromSetting(cfg.pinchThreshold));
    const { minCutoff, beta } = HandStrokeProcessor.filterParams(cfg.smoothing);
    this.fx = new OneEuroFilter(minCutoff, beta);
    this.fy = new OneEuroFilter(minCutoff, beta);
  }

  /**
   * More smoothing → lower base cutoff. The base cutoff is low (heavy smoothing when the hand is slow or still, where
   * tremor shows) and the speed coefficient high (little lag in a deliberate stroke, so corners stay sharp enough to
   * read). Coordinates are viewport-normalised.
   */
  static filterParams(smoothing: number): { minCutoff: number; beta: number } {
    return { minCutoff: lerp(2.2, 0.6, smoothing), beta: lerp(40, 28, smoothing) };
  }

  /**
   * Radius (fraction of the shorter viewport side) of the tremor dead zone. Movement inside it is treated as hand
   * shake and ignored; beyond it the drawing point is pulled along behind the hand like a bead on a string, so
   * deliberate movement draws a smooth line while a trembling hand draws nothing.
   */
  static stabilizerRadius(smoothing: number): number { return lerp(0.002, 0.01, smoothing); }

  /** One Euro output (px) → stabilised point (px). */
  private stabilize(px: number, py: number): { x: number; y: number } {
    const a = this.anchor;
    if (!a) { this.anchor = { x: px, y: py }; return this.anchor; }
    const r = HandStrokeProcessor.stabilizerRadius(this.cfg.smoothing) * Math.min(this.cfg.viewWidth, this.cfg.viewHeight);
    const d = Math.hypot(px - a.x, py - a.y);
    if (d > r) { const k = (d - r) / d; a.x += (px - a.x) * k; a.y += (py - a.y) * k; }
    return a;
  }

  setHandlers(h: InputHandlers): void { this.handlers = h; }

  configure(patch: Partial<HandProcessorConfig>): void {
    this.cfg = { ...this.cfg, ...patch };
    this.gesture.config = pinchConfigFromSetting(this.cfg.pinchThreshold);
    const { minCutoff, beta } = HandStrokeProcessor.filterParams(this.cfg.smoothing);
    for (const f of [this.fx, this.fy]) { f.minCutoff = minCutoff; f.beta = beta; }
  }

  process(frame: HandFrame): void {
    const lm = frame.landmarks;
    if (!lm) { this.onLost(frame.t); return; }

    const aspect = this.cfg.videoWidth / this.cfg.videoHeight;
    const ratio = pinchRatio(lm, aspect);
    const thumb = lm[LM.thumbTip], index = lm[LM.indexTip];
    if (ratio === null || !thumb || !index) { this.onLost(frame.t); return; }

    if (!this.handVisible) { this.fx.reset(); this.fy.reset(); this.anchor = null; } // hand re-acquired: do not smooth from a stale position
    this.handVisible = true;
    this.lastSeen = frame.t;

    // Drawing point = midpoint of the pinching fingertips: stable while the fingers close.
    const mid = mapVideoToViewport((thumb.x + index.x) / 2, (thumb.y + index.y) / 2, {
      videoWidth: this.cfg.videoWidth, videoHeight: this.cfg.videoHeight, viewWidth: this.cfg.viewWidth, viewHeight: this.cfg.viewHeight, mirror: this.cfg.mirror,
    });
    const gain = sensitivityGain(this.cfg.sensitivity);
    const fxv = this.fx.filter(applyGain(mid.x, gain), frame.t / 1000);
    const fyv = this.fy.filter(applyGain(mid.y, gain), frame.t / 1000);
    const vw = this.cfg.viewWidth, vh = this.cfg.viewHeight;
    const st = this.stabilize(fxv * vw, fyv * vh);
    const x = st.x / vw, y = st.y / vh;

    const change = this.gesture.update(ratio);
    this.pinching = this.gesture.pinching;
    const point: StrokePoint = { x, y, t: frame.t, meta: { pinch: ratio } };

    if (change === 'start' && !this.drawing) {
      // Back-fill from the frame the fingers first met, so confirming the pinch never clips the start of the glyph.
      const [first, ...rest] = [...this.pre, point];
      this.pre = [];
      this.drawing = true;
      this.lastEmit = { x: first!.x, y: first!.y };
      this.held = [];
      this.handlers?.onStrokeStart(first!, 'webcam');
      for (const p of rest) this.emitPoint(p);
    } else if (change === 'end' && this.drawing) {
      this.drawing = false;
      this.lastEmit = null;
      this.held = []; // the fingers were already parting during these frames: not part of the glyph
      this.handlers?.onStrokeEnd();
    } else if (this.drawing) {
      if (this.gesture.pending) {
        this.held.push(point); // a release may be starting: wait for it to be confirmed or retracted
      } else {
        for (const p of this.held.splice(0)) this.emitPoint(p);
        this.emitPoint(point);
      }
    } else {
      if (this.gesture.pending) this.pre.push(point); else this.pre = [];
    }
    this.cursor = { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)), active: this.drawing, visible: true };
  }

  private emitPoint(p: StrokePoint): void {
    const last = this.lastEmit;
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.0015) {
      this.lastEmit = { x: p.x, y: p.y };
      this.handlers?.onStrokePoint(p);
    }
  }

  private onLost(t: number): void {
    if (this.drawing && t - this.lastSeen <= this.cfg.lossGraceMs) return; // brief dropout: keep the stroke alive
    if (this.drawing) { this.drawing = false; this.lastEmit = null; this.held = []; this.handlers?.onStrokeCancel(); }
    if (t - this.lastSeen > this.cfg.lossGraceMs) {
      this.pre = [];
      this.handVisible = false;
      this.pinching = false;
      this.gesture.reset();
      this.cursor = { ...this.cursor, active: false, visible: false };
    }
  }

  /** Stop and discard any stroke in progress (mode switch, camera stop, pause). */
  cancel(): void {
    if (this.drawing) { this.drawing = false; this.lastEmit = null; this.held = []; this.handlers?.onStrokeCancel(); }
    this.anchor = null;
    this.pre = [];
    this.gesture.reset();
    this.pinching = false;
    this.handVisible = false;
    this.cursor = { ...this.cursor, active: false, visible: false };
  }
}
