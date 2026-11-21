import type { StrokePoint } from '@/input/types';
import { rgba, type DrawContext } from './types';

/** Glowing hand trail. Reads normalised points straight from the input layer each frame (no React state involved). */
export class TrailRenderer {
  private fading: { pts: Array<[number, number]>; born: number } | null = null;

  /** Keep a finished stroke visible briefly while it transforms into a circle. */
  endStroke(points: readonly StrokePoint[], w: number, h: number, now: number): void {
    this.fading = { pts: points.map((p) => [p.x * w, p.y * h]), born: now };
  }
  clear(): void { this.fading = null; }

  draw(dc: DrawContext, live: readonly StrokePoint[] | null, rgb: readonly [number, number, number]): void {
    const { ctx, w, h, now, profile } = dc;
    if (live && live.length > 1) this.line(ctx, decimate(live.map((p) => [p.x * w, p.y * h] as [number, number]), profile.trailSegments), 1, rgb, profile, true);
    else if (this.fading) {
      const k = (now - this.fading.born) / 0.4;
      if (k >= 1) this.fading = null; else this.line(ctx, decimate(this.fading.pts, profile.trailSegments), 1 - k, rgb, profile, false);
    }
  }

  private line(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>, alpha: number, rgb: readonly [number, number, number], profile: { glow: boolean; blur: boolean }, head: boolean): void {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const pass = (width: number, a: number, blur: number) => {
      ctx.lineWidth = width; ctx.strokeStyle = rgba(rgb, a * alpha); ctx.shadowColor = rgba(rgb, 0.9); ctx.shadowBlur = profile.blur ? blur : 0;
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    };
    ctx.globalCompositeOperation = profile.glow ? 'lighter' : 'source-over';
    pass(11, 0.16, 22); pass(5, 0.5, 12); ctx.strokeStyle = 'white'; pass(2, 0.95, 4);
    if (head) { const [x, y] = pts[pts.length - 1]!; ctx.fillStyle = rgba([255, 255, 255], 0.95 * alpha); ctx.shadowBlur = profile.blur ? 18 : 0; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
}

function decimate(pts: Array<[number, number]>, max: number): Array<[number, number]> {
  if (pts.length <= max) return pts;
  const out: Array<[number, number]> = [];
  const step = (pts.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(pts[Math.round(i * step)]!);
  return out;
}
