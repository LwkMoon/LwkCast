import { clamp01, lerp } from '@/utils/geometry';

export interface MapParams {
  videoWidth: number;
  videoHeight: number;
  viewWidth: number;
  viewHeight: number;
  mirror: boolean;
}

/**
 * Map a point normalised to the camera frame onto the viewport, exactly as a `<video>` with
 * `object-fit: cover` (and optionally `transform: scaleX(-1)`) is displayed. Using the same transform for the
 * preview, the skeleton overlay and the drawing cursor is what keeps all three aligned.
 * The result is normalised to the viewport and may fall outside 0..1 where cover cropping hides part of the frame.
 */
export function mapVideoToViewport(nx: number, ny: number, p: MapParams): { x: number; y: number } {
  const x0 = p.mirror ? 1 - nx : nx;
  const scale = Math.max(p.viewWidth / p.videoWidth, p.viewHeight / p.videoHeight);
  const dw = p.videoWidth * scale;
  const dh = p.videoHeight * scale;
  const ox = (p.viewWidth - dw) / 2;
  const oy = (p.viewHeight - dh) / 2;
  return { x: (x0 * dw + ox) / p.viewWidth, y: (ny * dh + oy) / p.viewHeight };
}

/** Tracking-sensitivity gain: expands hand travel about the centre so small movements can reach the edges. */
export const sensitivityGain = (sensitivity: number): number => lerp(0.9, 1.7, clamp01(sensitivity));
/** Unclamped on purpose: clamping would flatten strokes drawn near the screen edge and bias webcam recognition. */
export function applyGain(v: number, gain: number): number { return 0.5 + (v - 0.5) * gain; }
