import { SPELLS, type SpellId } from '@/config/spells';
import { clamp01, resampleByArcLength, type Pt } from '@/utils/geometry';
import type { ParticleSystem } from './ParticleSystem';
import { drawRuneRing } from './runes';
import { ease, hexToRgb, rgba, type DrawContext } from './types';

export type CircleVariant = 'circle-astrolabe' | 'circle-orrery' | 'circle-mandala' | 'circle-eclipse';
export type RuneStyle = 'sigil' | 'celestial' | 'glyphic';

export interface CircleInstance {
  spell: SpellId;
  cx: number; cy: number; R: number;
  born: number; duration: number;
  quality: number;
  ring: Pt[];
  variant: CircleVariant;
  runeStyle: RuneStyle;
  seed: number;
  released: boolean;
}

const N = 96;
const TAU = Math.PI * 2;
/** Seconds. `release` equals the simulation's CAST_WINDUP so the bolt leaves as the circle flares. */
const TIMELINE = { morph: 0.2, geoIn: 0.06, release: 0.3, fadeStart: 0.85, end: 1.3 };

/**
 * The signature moment: the player's own stroke is resampled and eased into the ring of a magic circle,
 * which then grows spell-specific geometry. Every spell has its own structure, motion and particles.
 */
export class CircleRenderer {
  instances: CircleInstance[] = [];
  onRelease: ((c: CircleInstance) => void) | null = null;

  cast(spell: SpellId, strokePx: Pt[], quality: number, now: number, minDim: number, opts: { variant: CircleVariant; runeStyle: RuneStyle; reduced: boolean }): CircleInstance {
    const src = strokePx.length >= 2 ? strokePx : [{ x: 0, y: 0 }, { x: 1, y: 1 }];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, sx = 0, sy = 0;
    for (const p of src) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); sx += p.x; sy += p.y; }
    const cx = (minX + maxX) / 2 || sx / src.length, cy = (minY + maxY) / 2 || sy / src.length;
    const R = Math.min(minDim * 0.24, Math.max(minDim * 0.1, Math.max(maxX - minX, maxY - minY) * 0.6));
    const c: CircleInstance = {
      spell, cx, cy, R, born: now, duration: TIMELINE.end, quality, ring: resampleByArcLength(src, N),
      variant: opts.variant, runeStyle: opts.runeStyle, seed: Math.floor(Math.random() * 1e6), released: false,
    };
    this.instances.push(c);
    if (this.instances.length > 6) this.instances.shift();
    return c;
  }

  update(now: number): void { this.instances = this.instances.filter((c) => now - c.born < c.duration); }
  clear(): void { this.instances = []; }

  draw(dc: DrawContext, ps: ParticleSystem): void {
    for (const c of this.instances) this.drawOne(dc, ps, c);
  }

  private drawOne(dc: DrawContext, ps: ParticleSystem, c: CircleInstance): void {
    const { ctx, now, settings, profile } = dc;
    const t = now - c.born;
    const rgb = hexToRgb(SPELLS[c.spell].color);
    const morph = ease.outCubic(clamp01(t / TIMELINE.morph));
    const geo = clamp01((t - TIMELINE.geoIn) / 0.3);
    const fade = 1 - clamp01((t - TIMELINE.fadeStart) / (TIMELINE.end - TIMELINE.fadeStart));
    const q = c.quality / 100;
    const wobble = (1 - q) * 0.05;

    if (!c.released && t >= TIMELINE.release) { c.released = true; this.onRelease?.(c); }

    ctx.save();
    ctx.globalCompositeOperation = profile.glow ? 'lighter' : 'source-over';
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (profile.glow) { ctx.shadowColor = rgba(rgb, 0.9); ctx.shadowBlur = 14 + 10 * q; }

    // 1. The player's stroke becomes the ring.
    ctx.strokeStyle = rgba(rgb, 0.95 * fade); ctx.lineWidth = 3.2 - morph * 1.2;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU - Math.PI / 2;
      const w = 1 + wobble * Math.sin(a * 5 + c.seed + t * 2);
      const tx = c.cx + Math.cos(a) * c.R * w, ty = c.cy + Math.sin(a) * c.R * w;
      const p = c.ring[i]!;
      const x = p.x + (tx - p.x) * morph, y = p.y + (ty - p.y) * morph;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    if (morph > 0.98) ctx.closePath();
    ctx.stroke();

    // 2. Rune ring: more runes light up the cleaner the drawing was.
    if (geo > 0) {
      const lit = Math.round(profile.runeCount * (0.45 + 0.55 * q) * geo);
      const dir = c.spell === 'null' || c.spell === 'cinder' ? -1 : 1;
      drawRuneRing(ctx, c.cx, c.cy, c.R * 1.16, profile.runeCount, lit, dir * t * 0.5 + c.seed, c.R * 0.1, c.seed, c.runeStyle, rgba(rgb, 0.9 * fade * geo), rgba(rgb, 0.18 * fade * geo));
    }

    // 3. Spell-specific structure.
    if (geo > 0) {
      ctx.globalAlpha = geo * fade;
      this.geometry(ctx, ps, c, t, rgb, dc);
      ctx.globalAlpha = 1;
      this.variant(ctx, c, t, rgb, geo * fade);
    }

    // 4. Release: the ring flares and the spell leaves.
    const rel = clamp01((t - TIMELINE.release) / 0.25);
    if (rel > 0 && rel < 1 && !settings.reducedMotion) {
      ctx.strokeStyle = rgba(rgb, (1 - rel) * 0.9); ctx.lineWidth = 4 * (1 - rel) + 1;
      ctx.beginPath(); ctx.arc(c.cx, c.cy, c.R * (1 + rel * 0.7), 0, TAU); ctx.stroke();
      ctx.fillStyle = rgba([255, 255, 255], (1 - rel) * 0.28 * q); ctx.beginPath(); ctx.arc(c.cx, c.cy, c.R * (0.3 + rel * 0.5), 0, TAU); ctx.fill();
    } else if (rel > 0 && rel < 1) {
      ctx.strokeStyle = rgba(rgb, (1 - rel) * 0.6); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.cx, c.cy, c.R * (1 + rel * 0.2), 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  /* ------------ the six structures ------------ */
  private geometry(ctx: CanvasRenderingContext2D, ps: ParticleSystem, c: CircleInstance, t: number, rgb: [number, number, number], dc: DrawContext): void {
    const { cx, cy, R } = c;
    const col = (a: number) => rgba(rgb, a);
    const poly = (n: number, r: number, rot: number, step = 1) => {
      ctx.beginPath();
      for (let i = 0; i <= n; i++) { const a = rot + ((i * step) / n) * TAU; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
    };
    const emit = dc.settings.reducedMotion ? 0.35 : 1;
    switch (c.spell) {
      case 'cinder': {
        ctx.lineWidth = 2; ctx.strokeStyle = col(0.9); poly(3, R * 0.92, -Math.PI / 2 + t * 0.55); poly(3, R * 0.92, Math.PI / 2 - t * 0.55);
        ctx.strokeStyle = col(0.45); ctx.beginPath(); ctx.arc(cx, cy, R * 0.52, 0, TAU); ctx.stroke();
        for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + t * 0.55 + (i / 3) * TAU; ctx.fillStyle = col(0.7); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92, R * 0.05, 0, TAU); ctx.fill(); }
        if (Math.random() < 0.5 * emit) ps.emit({ x: cx + (Math.random() - 0.5) * R, y: cy + R * 0.3, vx: (Math.random() - 0.5) * 20, vy: -50 - Math.random() * 60, life: 0.9, size: 2.4, rgb: [255, 150, 70], gravity: -30 });
        break;
      }
      case 'undertow': {
        ctx.lineWidth = 2;
        for (let arm = 0; arm < 3; arm++) {
          ctx.strokeStyle = col(0.85 - arm * 0.1); ctx.beginPath();
          for (let i = 0; i <= 60; i++) { const f = i / 60; const a = f * TAU * 1.35 + arm * (TAU / 3) - t * 1.1; const r = R * (0.08 + 0.88 * f); const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
          ctx.stroke();
        }
        for (let k = 0; k < 3; k++) { const f = ((t * 0.8 + k / 3) % 1); ctx.strokeStyle = col(0.5 * (1 - f)); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R * f, 0, TAU); ctx.stroke(); }
        if (Math.random() < 0.6 * emit) { const a = Math.random() * TAU; ps.emit({ x: cx + Math.cos(a) * R * 0.9, y: cy + Math.sin(a) * R * 0.9, vx: -Math.sin(a) * 60, vy: Math.cos(a) * 60, life: 0.8, size: 2, rgb: [120, 235, 255], drag: 0.6 }); }
        break;
      }
      case 'gale': {
        ctx.lineWidth = 2.4;
        for (let i = 0; i < 4; i++) {
          const a0 = t * 2.2 + (i / 4) * TAU;
          ctx.strokeStyle = col(0.9); ctx.beginPath(); ctx.arc(cx, cy, R * 0.8, a0, a0 + 1.0); ctx.stroke();
          ctx.strokeStyle = col(0.45); ctx.beginPath(); ctx.arc(cx, cy, R * 0.6, a0 + 0.25, a0 + 1.05); ctx.stroke();
        }
        ctx.strokeStyle = col(0.3); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R * 0.35, 0, TAU); ctx.stroke();
        if (Math.random() < 0.7 * emit) { const a = t * 2.2 + Math.random() * TAU; ps.emit({ x: cx + Math.cos(a) * R * 0.8, y: cy + Math.sin(a) * R * 0.8, vx: -Math.sin(a) * 160, vy: Math.cos(a) * 160, life: 0.35, size: 2.2, rgb: [168, 255, 217], kind: 'streak' }); }
        break;
      }
      case 'stoneward': {
        ctx.lineWidth = 3; ctx.strokeStyle = col(0.9);
        const sq = (r: number, rot: number) => poly(4, r, rot);
        sq(R * 0.86, Math.PI / 4 + t * 0.25); sq(R * 0.86, t * 0.25);
        ctx.lineWidth = 5; ctx.strokeStyle = col(0.35); ctx.beginPath(); ctx.arc(cx, cy, R * 0.45, 0, TAU); ctx.stroke();
        ctx.lineWidth = 2; ctx.strokeStyle = col(0.7);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + t * 0.25; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.52, cy + Math.sin(a) * R * 0.52); ctx.lineTo(cx + Math.cos(a) * R * 0.66, cy + Math.sin(a) * R * 0.66); ctx.stroke(); }
        if (Math.random() < 0.4 * emit) ps.emit({ x: cx + (Math.random() - 0.5) * R * 1.6, y: cy - R * 0.2, vx: (Math.random() - 0.5) * 12, vy: 30, life: 0.9, size: 2.6, rgb: [200, 146, 79], gravity: 160 });
        break;
      }
      case 'arcflash': {
        const flick = Math.floor(t * 20);
        const jit = (i: number) => 0.85 + 0.3 * (((Math.sin((i + 1) * 12.9898 + flick * 78.233) * 43758.5453) % 1 + 1) % 1);
        ctx.lineWidth = 2.2; ctx.strokeStyle = col(0.95); ctx.beginPath();
        const pts = 14;
        for (let i = 0; i <= pts; i++) { const a = (i / pts) * TAU + t * 0.3; const r = R * (i % 2 ? 0.46 : 0.9) * jit(i); const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.stroke();
        ctx.lineWidth = 1.5; ctx.strokeStyle = col(0.7);
        for (let k = 0; k < 3; k++) { const a = flick * 1.7 + k * 2.1; ctx.beginPath(); let x = cx, y = cy; ctx.moveTo(x, y); for (let s = 1; s <= 5; s++) { const r = (s / 5) * R * 0.95; x = cx + Math.cos(a) * r + Math.sin(flick * s + k) * R * 0.07; y = cy + Math.sin(a) * r + Math.cos(flick * s + k) * R * 0.07; ctx.lineTo(x, y); } ctx.stroke(); }
        if (Math.random() < 0.8 * emit) { const a = Math.random() * TAU; ps.emit({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, life: 0.25, size: 2, rgb: [255, 235, 140], kind: 'streak' }); }
        break;
      }
      case 'null': {
        // A void: the centre is darkened, not lit. Two counter-rotating dashed rings and a crossing glyph.
        ctx.globalCompositeOperation = 'source-over';
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.8);
        g.addColorStop(0, 'rgba(10,6,24,0.75)'); g.addColorStop(1, 'rgba(10,6,24,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 0.8, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = dc.profile.glow ? 'lighter' : 'source-over';
        ctx.lineWidth = 2; ctx.strokeStyle = col(0.9);
        ctx.setLineDash([R * 0.12, R * 0.08]); ctx.lineDashOffset = -t * 40;
        ctx.beginPath(); ctx.arc(cx, cy, R * 0.82, 0, TAU); ctx.stroke();
        ctx.lineDashOffset = t * 40; ctx.beginPath(); ctx.arc(cx, cy, R * 0.6, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        const rot = -t * 0.4; ctx.lineWidth = 2.6;
        for (const s of [1, -1]) { const a = rot + (s * Math.PI) / 4; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.88, cy + Math.sin(a) * R * 0.88); ctx.lineTo(cx - Math.cos(a) * R * 0.88, cy - Math.sin(a) * R * 0.88); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R * 0.12, 0, TAU); ctx.stroke();
        if (Math.random() < 0.6 * emit) { const a = Math.random() * TAU; ps.emit({ x: cx + Math.cos(a) * R * 1.1, y: cy + Math.sin(a) * R * 1.1, vx: -Math.cos(a) * 70, vy: -Math.sin(a) * 70, life: 0.7, size: 2, rgb: [205, 184, 255], drag: 0.3 }); }
        break;
      }
    }
  }

  /** Cosmetic overlay chosen in the Grimoire. */
  private variant(ctx: CanvasRenderingContext2D, c: CircleInstance, t: number, rgb: [number, number, number], a: number): void {
    const { cx, cy, R } = c;
    ctx.lineWidth = 1.5;
    switch (c.variant) {
      case 'circle-orrery':
        for (let i = 0; i < 3; i++) { const an = t * (0.7 + i * 0.25) + i * 2.1; ctx.fillStyle = rgba(rgb, 0.9 * a); ctx.beginPath(); ctx.arc(cx + Math.cos(an) * R * (1.32 + i * 0.1), cy + Math.sin(an) * R * (1.32 + i * 0.1), R * 0.04, 0, TAU); ctx.fill(); }
        break;
      case 'circle-mandala':
        ctx.strokeStyle = rgba(rgb, 0.55 * a);
        for (let i = 0; i < 8; i++) { const an = (i / 8) * TAU + t * 0.2; ctx.beginPath(); ctx.arc(cx + Math.cos(an) * R * 1.45, cy + Math.sin(an) * R * 1.45, R * 0.3, an + Math.PI - 0.9, an + Math.PI + 0.9); ctx.stroke(); }
        break;
      case 'circle-eclipse':
        ctx.fillStyle = `rgba(6,4,16,${0.55 * a})`; ctx.beginPath(); ctx.arc(cx, cy, R * 0.2, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(255,214,130,${0.8 * a})`; ctx.beginPath(); ctx.arc(cx, cy, R * 0.24, 0, TAU); ctx.stroke();
        break;
      default: break;
    }
  }
}
