import { LM, type Landmark } from '@/input/GestureDetector';

export interface HandPanelData {
  /** Latest landmarks in camera-frame coordinates, or null when no hand is visible. */
  landmarks: readonly Landmark[] | null;
  videoWidth: number;
  videoHeight: number;
  pinching: boolean;
}

const BONES: Array<[number, number]> = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const TAU = Math.PI * 2;

/**
 * The hand skeleton in a small fixed panel (bottom-right corner). The skeleton is centred on the palm and scaled by
 * palm size, so moving the hand around never moves it across the screen: the panel only shows the hand's pose and
 * whether it is pinching. Anchor and scale are eased so tracking noise does not make the panel twitch.
 */
export class HandPanel {
  private ctx: CanvasRenderingContext2D | null;
  private w = 0;
  private h = 0;
  private anchor: { x: number; y: number } | null = null;
  private scale = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d');
  }

  /** `data` null hides the panel (skeleton off, or not in webcam mode). */
  draw(data: HandPanelData | null): void {
    const c = this.canvas, ctx = this.ctx;
    if (!data || !ctx) { if (!c.hidden) c.hidden = true; this.anchor = null; return; }
    if (c.hidden) c.hidden = false;

    const cw = c.clientWidth, ch = c.clientHeight;
    if (!cw || !ch) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cw !== this.w || ch !== this.h) { this.w = cw; this.h = ch; c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    const lm = data.landmarks;
    const wrist = lm?.[LM.wrist], knuckle = lm?.[LM.middleMcp];
    if (!lm || !wrist || !knuckle) {
      this.anchor = null;
      ctx.fillStyle = 'rgba(215,200,255,0.55)';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Show your hand', cw / 2, ch / 2);
      return;
    }

    const aspect = data.videoWidth / Math.max(1, data.videoHeight);
    // Palm-centred, aspect-corrected, mirrored (so it matches the player's own view of their hand).
    const ax = (wrist.x + knuckle.x) / 2, ay = (wrist.y + knuckle.y) / 2;
    const palm = Math.hypot((wrist.x - knuckle.x) * aspect, wrist.y - knuckle.y, ((wrist.z ?? 0) - (knuckle.z ?? 0)) * aspect);
    if (!(palm > 1e-4)) return;
    const target = (Math.min(cw, ch) * 0.5 * 0.9) / (1.45 * palm);
    const k = this.anchor ? 0.25 : 1;
    this.anchor = this.anchor ? { x: this.anchor.x + (ax - this.anchor.x) * k, y: this.anchor.y + (ay - this.anchor.y) * k } : { x: ax, y: ay };
    this.scale = this.scale && k < 1 ? this.scale + (target - this.scale) * 0.15 : target;

    const cx = cw / 2, cy = ch * 0.58;
    const a = this.anchor, s = this.scale;
    const pts = lm.map((p) => ({ x: cx - (p.x - a.x) * aspect * s, y: cy + (p.y - a.y) * s }));

    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(160,230,255,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const [i, j] of BONES) { const p = pts[i], q = pts[j]; if (!p || !q) continue; ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(160,230,255,0.95)';
    for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, TAU); ctx.fill(); }

    // Thumb and index tips: gold and joined while pinching, so the player can see exactly when a pinch registers.
    const t = pts[LM.thumbTip], i = pts[LM.indexTip];
    if (t && i) {
      const on = data.pinching;
      ctx.fillStyle = on ? 'rgba(255,214,120,1)' : 'rgba(255,255,255,0.9)';
      for (const p of [t, i]) { ctx.beginPath(); ctx.arc(p.x, p.y, on ? 3.6 : 2.8, 0, TAU); ctx.fill(); }
      if (on) { ctx.strokeStyle = 'rgba(255,214,120,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(i.x, i.y); ctx.stroke(); }
    }
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = data.pinching ? 'rgba(255,214,120,1)' : 'rgba(215,200,255,0.6)';
    ctx.fillText(data.pinching ? 'DRAWING' : 'OPEN', 8, 7);
  }

  reset(): void { this.anchor = null; this.scale = 0; }
}
