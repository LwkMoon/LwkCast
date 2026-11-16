import { lerp, clamp01 } from '@/utils/geometry';

export interface Landmark { x: number; y: number; z?: number }

export const LM = { wrist: 0, thumbTip: 4, indexTip: 8, middleMcp: 9 } as const;

/**
 * Pinch ratio = thumb–index tip distance ÷ palm size (wrist → middle-finger knuckle).
 * Dividing by palm size makes the measure independent of how far the hand is from the camera.
 * `aspect` (video width ÷ height) corrects the normalised x axis so distances are isotropic.
 */
export function pinchRatio(lm: readonly Landmark[], aspect: number): number | null {
  const w = lm[LM.wrist], t = lm[LM.thumbTip], i = lm[LM.indexTip], m = lm[LM.middleMcp];
  if (!w || !t || !i || !m) return null;
  const d = (a: Landmark, b: Landmark) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
  const palm = d(w, m);
  if (!(palm > 1e-4)) return null;
  const r = d(t, i) / palm;
  return Number.isFinite(r) ? r : null;
}

/** Setting (0..1) → closing ratio. Higher = pinch registers from further apart. */
export const closeRatioFromSetting = (setting: number): number => lerp(0.2, 0.5, clamp01(setting));
export const settingFromCloseRatio = (ratio: number): number => clamp01((ratio - 0.2) / 0.3);

export interface PinchConfig {
  closeRatio: number;
  /** Must exceed closeRatio: the gap is the hysteresis that stops flicker at the threshold. */
  openRatio: number;
  framesToClose: number;
  framesToOpen: number;
}

export const pinchConfigFromSetting = (setting: number): PinchConfig => {
  const closeRatio = closeRatioFromSetting(setting);
  return { closeRatio, openRatio: closeRatio * 1.6, framesToClose: 2, framesToOpen: 2 };
};

export type PinchChange = 'start' | 'end' | null;

/** Pinch state machine with hysteresis and frame debouncing. */
export class GestureDetector {
  pinching = false;
  private streak = 0;

  constructor(public config: PinchConfig) {}

  update(ratio: number | null): PinchChange {
    if (ratio === null) { this.streak = 0; return null; }
    const wantClosed = this.pinching ? ratio < this.config.openRatio : ratio < this.config.closeRatio;
    if (wantClosed === this.pinching) { this.streak = 0; return null; }
    this.streak += 1;
    const need = this.pinching ? this.config.framesToOpen : this.config.framesToClose;
    if (this.streak < need) return null;
    this.pinching = !this.pinching;
    this.streak = 0;
    return this.pinching ? 'start' : 'end';
  }

  reset(): void { this.pinching = false; this.streak = 0; }
}
