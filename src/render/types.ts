import type { Pt } from '@/utils/geometry';

export type RenderQuality = 'high' | 'medium' | 'low';

export interface RenderSettings {
  quality: RenderQuality;
  /** True when the player (or their OS) asks for reduced motion: no shake, no flashes, calmer particles, shorter circles. */
  reducedMotion: boolean;
}

export interface QualityProfile {
  particleCap: number;
  /** Additive blending for light effects (cheap). */
  glow: boolean;
  /** Canvas shadowBlur halos (expensive: the dominant rasterisation cost in software/low-end canvas). */
  blur: boolean;
  dpr: number;
  stars: number;
  runeCount: number;
  trailSegments: number;
}

export const QUALITY: Record<RenderQuality, QualityProfile> = {
  high: { particleCap: 700, glow: true, blur: true, dpr: 2, stars: 140, runeCount: 18, trailSegments: 160 },
  medium: { particleCap: 320, glow: true, blur: false, dpr: 1.5, stars: 80, runeCount: 12, trailSegments: 110 },
  low: { particleCap: 110, glow: false, blur: false, dpr: 1, stars: 36, runeCount: 8, trailSegments: 70 },
};

export interface TrailStyle { rgb: [number, number, number] }

export interface DrawContext {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** Seconds, monotonically increasing render clock. */
  now: number;
  settings: RenderSettings;
  profile: QualityProfile;
}

export const rgba = (c: readonly [number, number, number], a: number): string => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
export const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
export const ease = { outCubic: (t: number) => 1 - Math.pow(1 - t, 3), inOut: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), outBack: (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2) };
export type Path = Pt[];
