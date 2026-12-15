import type { CalibrationResult } from '@/storage/schemas';
import { CLOSE_RATIO_MAX, CLOSE_RATIO_MIN, settingFromCloseRatio } from './GestureDetector';
import { LM, type Landmark } from './GestureDetector';

export type CheckState = 'pending' | 'ok' | 'warn' | 'fail';
export interface Check { id: 'camera' | 'lighting' | 'hand' | 'distance' | 'pinch' | 'stability'; label: string; state: CheckState; message: string }

export interface CalibrationFrame {
  t: number;
  landmarks: readonly Landmark[] | null;
  pinchRatio: number | null;
  videoWidth: number;
  videoHeight: number;
}

const WINDOW_MS = 2000;
const MIN_SAMPLES = 8;

/**
 * Judges whether the player's environment is ready for hand drawing, from REAL tracking data:
 * frame brightness, hand visibility, hand size in frame, the observed open/closed pinch range, and landmark steadiness.
 * Pure: feed it frames and luminance samples; read `checks()` and `result()`.
 */
export class CalibrationAnalyzer {
  private frames: Array<{ t: number; seen: boolean; palm: number; wx: number; wy: number }> = [];
  private lumas: Array<{ mean: number; contrast: number }> = [];
  private cameraOn = false;
  private minRatio = Infinity;
  private maxRatio = 0;
  private closedFrames = 0;
  private openFrames = 0;
  private losses = 0;
  private wasSeen = false;

  setCameraActive(on: boolean): void { this.cameraOn = on; }

  addLuma(mean: number, contrast: number): void { this.lumas.push({ mean, contrast }); if (this.lumas.length > 8) this.lumas.shift(); }

  addFrame(f: CalibrationFrame): void {
    const lm = f.landmarks;
    const seen = !!lm && !!lm[LM.wrist] && !!lm[LM.middleMcp];
    let palm = 0, wx = 0, wy = 0;
    if (seen && lm) {
      const w = lm[LM.wrist]!, m = lm[LM.middleMcp]!;
      const aspect = f.videoWidth / f.videoHeight;
      palm = Math.hypot((w.x - m.x) * aspect, w.y - m.y); // as a fraction of frame height
      wx = w.x * aspect; wy = w.y;
    }
    if (this.wasSeen && !seen) this.losses++;
    this.wasSeen = seen;
    this.frames.push({ t: f.t, seen, palm, wx, wy });
    while (this.frames.length && f.t - this.frames[0]!.t > WINDOW_MS) this.frames.shift();
    if (seen && f.pinchRatio !== null) {
      this.minRatio = Math.min(this.minRatio, f.pinchRatio);
      this.maxRatio = Math.max(this.maxRatio, f.pinchRatio);
      if (f.pinchRatio < 0.3) this.closedFrames++;
      else if (f.pinchRatio > 0.7) this.openFrames++;
    }
  }

  reset(): void { this.frames = []; this.lumas = []; this.minRatio = Infinity; this.maxRatio = 0; this.closedFrames = 0; this.openFrames = 0; this.losses = 0; this.wasSeen = false; }

  private seenFrames() { return this.frames.filter((f) => f.seen); }

  checks(): Check[] {
    const out: Check[] = [];
    out.push(this.cameraOn
      ? { id: 'camera', label: 'Camera', state: 'ok', message: 'Camera is on' }
      : { id: 'camera', label: 'Camera', state: 'pending', message: 'Turn the camera on to begin' });

    // Lighting from the actual video frame
    if (!this.lumas.length) out.push({ id: 'lighting', label: 'Lighting', state: 'pending', message: 'Measuring light…' });
    else {
      const mean = this.lumas.reduce((a, b) => a + b.mean, 0) / this.lumas.length;
      const contrast = this.lumas.reduce((a, b) => a + b.contrast, 0) / this.lumas.length;
      if (mean < 0.16) out.push({ id: 'lighting', label: 'Lighting', state: 'fail', message: 'Too dark: face a light or open a curtain' });
      else if (mean > 0.9) out.push({ id: 'lighting', label: 'Lighting', state: 'fail', message: 'Too bright or backlit: move away from the window' });
      else if (mean < 0.28 || contrast < 0.05) out.push({ id: 'lighting', label: 'Lighting', state: 'warn', message: 'A little dim: tracking may be shaky' });
      else out.push({ id: 'lighting', label: 'Lighting', state: 'ok', message: 'Good light' });
    }

    // Hand visibility
    const recent = this.frames;
    const seenFrac = recent.length >= MIN_SAMPLES ? recent.filter((f) => f.seen).length / recent.length : null;
    if (seenFrac === null) out.push({ id: 'hand', label: 'Hand detected', state: 'pending', message: 'Hold your hand up to the camera' });
    else if (seenFrac >= 0.85) out.push({ id: 'hand', label: 'Hand detected', state: 'ok', message: 'Hand found' });
    else if (seenFrac > 0.3) out.push({ id: 'hand', label: 'Hand detected', state: 'warn', message: 'Hand keeps dropping out: keep it inside the frame' });
    else out.push({ id: 'hand', label: 'Hand detected', state: 'fail', message: 'No hand found: raise your hand into view' });

    // Distance (palm size relative to frame height)
    const seen = this.seenFrames();
    if (seen.length < MIN_SAMPLES) out.push({ id: 'distance', label: 'Hand distance', state: 'pending', message: 'Waiting for your hand' });
    else {
      const palm = seen.reduce((a, b) => a + b.palm, 0) / seen.length;
      if (palm < 0.09) out.push({ id: 'distance', label: 'Hand distance', state: 'fail', message: 'Too far: move your hand closer' });
      else if (palm < 0.12) out.push({ id: 'distance', label: 'Hand distance', state: 'warn', message: 'A bit far: slightly closer is better' });
      else if (palm > 0.5) out.push({ id: 'distance', label: 'Hand distance', state: 'fail', message: 'Too close: move your hand back' });
      else if (palm > 0.4) out.push({ id: 'distance', label: 'Hand distance', state: 'warn', message: 'A bit close: ease back a little' });
      else out.push({ id: 'distance', label: 'Hand distance', state: 'ok', message: 'Good distance' });
    }

    // Pinch: we must have SEEN both a clearly open and a clearly closed hand
    const range = this.maxRatio - this.minRatio;
    if (this.openFrames < 3 || this.closedFrames < 3) {
      out.push({ id: 'pinch', label: 'Pinch', state: 'pending', message: this.closedFrames < 3 && this.openFrames >= 3 ? 'Now pinch thumb and index finger together' : 'Open your hand, then pinch thumb and index together' });
    } else if (this.maxRatio / Math.max(this.minRatio, 0.01) >= 2.2 && range > 0.35) out.push({ id: 'pinch', label: 'Pinch', state: 'ok', message: 'Pinch detected' });
    else out.push({ id: 'pinch', label: 'Pinch', state: 'warn', message: 'Pinch is hard to tell from an open hand: turn your palm toward the camera' });

    // Stability: steadiness of the wrist over the window, and not too many dropouts
    if (seen.length < MIN_SAMPLES) out.push({ id: 'stability', label: 'Tracking stability', state: 'pending', message: 'Hold still for a moment' });
    else {
      const mx = seen.reduce((a, b) => a + b.wx, 0) / seen.length, my = seen.reduce((a, b) => a + b.wy, 0) / seen.length;
      const jitter = Math.sqrt(seen.reduce((a, b) => a + (b.wx - mx) ** 2 + (b.wy - my) ** 2, 0) / seen.length);
      if (this.losses > 6) out.push({ id: 'stability', label: 'Tracking stability', state: 'fail', message: 'Tracking is dropping often: improve light or background' });
      else if (this.losses > 2) out.push({ id: 'stability', label: 'Tracking stability', state: 'warn', message: 'Some dropouts: try a plainer background' });
      else if (jitter > 0.08) out.push({ id: 'stability', label: 'Tracking stability', state: 'warn', message: 'Hold your hand steadier for a moment' });
      else out.push({ id: 'stability', label: 'Tracking stability', state: 'ok', message: 'Steady' });
    }
    return out;
  }

  /** Ready = nothing failed and every check is ok or merely a warning. */
  get ready(): boolean {
    const c = this.checks();
    return c.every((x) => x.state === 'ok' || (x.state === 'warn' && x.id !== 'hand' && x.id !== 'pinch'));
  }

  get blockers(): Check[] { return this.checks().filter((c) => c.state === 'fail' || c.state === 'pending'); }

  /** Calibration output, only meaningful once both pinch states were genuinely observed. */
  result(now: number): CalibrationResult | null {
    if (this.openFrames < 3 || this.closedFrames < 3 || !Number.isFinite(this.minRatio)) return null;
    const lighting = this.lumas.length ? Math.min(1, this.lumas.reduce((a, b) => a + b.mean, 0) / this.lumas.length) : 0;
    const seen = this.seenFrames();
    const palm = seen.length ? seen.reduce((a, b) => a + b.palm, 0) / seen.length : 0;
    // Close to the observed closed pinch, not halfway: a half-open hand must not read as a pinch.
    const closeRatio = Math.min(CLOSE_RATIO_MAX, Math.max(CLOSE_RATIO_MIN, this.minRatio + 0.12 * (this.maxRatio - this.minRatio)));
    const mx = seen.reduce((a, b) => a + b.wx, 0) / (seen.length || 1), my = seen.reduce((a, b) => a + b.wy, 0) / (seen.length || 1);
    const jitter = seen.length ? Math.sqrt(seen.reduce((a, b) => a + (b.wx - mx) ** 2 + (b.wy - my) ** 2, 0) / seen.length) : 1;
    return { completedAt: now, lighting, handDistance: Math.min(1, palm * 2), pinchOpen: this.maxRatio, pinchClosed: this.minRatio, stability: Math.max(0, 1 - jitter * 8), recommendedPinch: settingFromCloseRatio(closeRatio) };
  }
}

/** Mean luminance (0..1) and contrast (std-dev) of an RGBA pixel buffer. Computed locally; pixels are never stored or sent. */
export function analyzeLuma(rgba: Uint8ClampedArray): { mean: number; contrast: number } {
  const n = rgba.length / 4;
  if (!n) return { mean: 0, contrast: 0 };
  let sum = 0, sum2 = 0;
  for (let i = 0; i < rgba.length; i += 4) { const y = (0.2126 * rgba[i]! + 0.7152 * rgba[i + 1]! + 0.0722 * rgba[i + 2]!) / 255; sum += y; sum2 += y * y; }
  const mean = sum / n;
  return { mean, contrast: Math.sqrt(Math.max(0, sum2 / n - mean * mean)) };
}
