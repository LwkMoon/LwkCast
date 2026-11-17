import { SPELLS, type SpellId } from '@/config/spells';
import { WARD_MAX, WARD_Y } from '@/config/balance';
import { mapVideoToViewport } from '@/input/coordinates';
import type { Landmark } from '@/input/GestureDetector';
import type { CursorSample, StrokePoint } from '@/input/types';
import type { GameEngine } from '@/game/GameEngine';
import type { GameEvent } from '@/game/types';
import { CircleRenderer, type CircleVariant, type RuneStyle } from './CircleRenderer';
import { drawSpellGlyph, EnemyRenderer } from './EnemyRenderer';
import { FloatingText } from './effects/FloatingText';
import { ParticleSystem } from './ParticleSystem';
import { TrailRenderer } from './TrailRenderer';
import { QUALITY, hexToRgb, rgba, type DrawContext, type RenderQuality, type RenderSettings } from './types';

export interface HandOverlay { landmarks: readonly Landmark[]; videoWidth: number; videoHeight: number; mirror: boolean }

/** Everything the renderer reads each frame. Implemented by the session layer; never copied into React state. */
export interface SceneSource {
  getEngine(): GameEngine | null;
  getLiveStroke(): readonly StrokePoint[] | null;
  getCursor(): CursorSample;
  getHand(): HandOverlay | null;
  /** Practice Chamber: show the ghost outline of this spell. */
  getGhost(): SpellId | null;
}

export interface Cosmetics { trailRgb: [number, number, number]; variant: CircleVariant; runeStyle: RuneStyle }

const HAND_BONES: Array<[number, number]> = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const TAU = Math.PI * 2;

/**
 * Draws game state onto ONE transparent canvas (so the camera preview beneath it stays visible). It visualises the
 * simulation; it never decides gameplay outcomes.
 */
export class CanvasRenderer {
  readonly particles: ParticleSystem;
  readonly circles = new CircleRenderer();
  readonly trail = new TrailRenderer();
  readonly texts = new FloatingText();
  private enemies = new EnemyRenderer();
  private ctx: CanvasRenderingContext2D;
  w = 1; h = 1; dpr = 1;
  now = 0;
  settings: RenderSettings;
  cosmetics: Cosmetics = { trailRgb: [215, 200, 255], variant: 'circle-astrolabe', runeStyle: 'sigil' };
  private shake = 0;
  private flash = 0;
  private wardFlash = 0;
  private lastWard = WARD_MAX;
  private frameTimes: number[] = [];

  constructor(private canvas: HTMLCanvasElement, private source: SceneSource, settings: RenderSettings) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    this.settings = settings;
    this.particles = new ParticleSystem(QUALITY[settings.quality].particleCap);
    this.particles.setReduced(settings.reducedMotion);
    this.circles.onRelease = (c) => {
      const rgb = hexToRgb(SPELLS[c.spell].color);
      this.particles.burst(c.cx, c.cy, c.spell === 'arcflash' ? 26 : 18, rgb, c.R * 1.6, 0.6, 2.4, { kind: c.spell === 'gale' || c.spell === 'arcflash' ? 'streak' : 'dot' });
      if (!this.settings.reducedMotion) this.flash = Math.max(this.flash, 0.1);
    };
  }

  setSettings(s: RenderSettings): void {
    this.settings = s;
    this.particles.setCapacity(QUALITY[s.quality].particleCap);
    this.particles.setReduced(s.reducedMotion);
    this.resize(this.w, this.h);
  }

  resize(cssW: number, cssH: number): void {
    this.w = Math.max(1, cssW); this.h = Math.max(1, cssH);
    this.dpr = Math.min(window.devicePixelRatio || 1, QUALITY[this.settings.quality].dpr);
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.source.getEngine()?.setAspect(this.w / this.h);
  }

  get averageFrameMs(): number { return this.frameTimes.length ? this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length : 0; }
  get p95FrameMs(): number { if (!this.frameTimes.length) return 0; const s = [...this.frameTimes].sort((a, b) => a - b); return s[Math.floor(s.length * 0.95)] ?? 0; }

  /** A completed, accepted cast: turn the player's stroke into a magic circle. */
  castCircle(spell: SpellId, stroke: readonly StrokePoint[], quality: number): void {
    const px = stroke.map((p) => ({ x: p.x * this.w, y: p.y * this.h }));
    this.circles.cast(spell, px, quality, this.now, Math.min(this.w, this.h), { variant: this.cosmetics.variant, runeStyle: this.cosmetics.runeStyle, reduced: this.settings.reducedMotion });
    this.trail.endStroke(stroke, this.w, this.h, this.now);
  }

  /** The stroke was completed but did not cast (unrecognised/rejected): fade it quietly. */
  fizzle(stroke: readonly StrokePoint[]): void { this.trail.endStroke(stroke, this.w, this.h, this.now); }

  reset(): void { this.particles.clear(); this.circles.clear(); this.texts.clear(); this.trail.clear(); this.shake = 0; this.flash = 0; this.wardFlash = 0; this.lastWard = WARD_MAX; }

  /** Turn simulation events into visual effects. */
  handleEvent(e: GameEvent): void {
    const { w, h } = this;
    const red: [number, number, number] = [255, 110, 130];
    const gold: [number, number, number] = [255, 214, 130];
    const reduced = this.settings.reducedMotion;
    const find = (id: number) => this.source.getEngine()?.enemies.find((x) => x.id === id);
    switch (e.type) {
      case 'hit': {
        const rgb = hexToRgb(SPELLS[e.spell].color);
        this.particles.burst(e.x * w, e.y * h, e.kill ? 26 : 12, rgb, 150, 0.55);
        const label = e.shielded ? 'WARDED' : e.effectiveness === 'effective' ? 'WEAKNESS' : e.effectiveness === 'resisted' ? 'RESISTED' : '';
        const amount = Math.round(e.shielded ? e.shieldDamage : e.damage);
        this.texts.add({ text: label ? `${amount} ${label}` : `${amount}`, x: e.x * w, y: e.y * h - 38, rgb: e.effectiveness === 'effective' ? gold : e.effectiveness === 'resisted' || e.shielded ? [170, 180, 210] : [255, 255, 255], size: e.effectiveness === 'effective' ? 19 : 15 });
        break;
      }
      case 'enemy-defeated': this.particles.burst(e.x * w, e.y * h, 30, [255, 255, 255], 190, 0.7, 2.6); this.texts.add({ text: `+${e.points}`, x: e.x * w, y: e.y * h - 6, rgb: gold, size: 14 }); break;
      case 'ward-hit': this.wardFlash = 1; if (!reduced) this.shake = 14; this.texts.add({ text: `WARD ${e.remaining}/${WARD_MAX}`, x: w / 2, y: WARD_Y * h - 24, rgb: red, size: 22 }); break;
      case 'interrupt': { const en = find(e.enemyId); const x = en ? en.x * w : w / 2, y = en ? en.y * h : h * 0.3; this.particles.burst(x, y, 20, [205, 184, 255], 150, 0.6, 2.4, { kind: 'ring' }); this.texts.add({ text: 'SILENCED', x, y: y - 50, rgb: [205, 184, 255], size: 20 }); break; }
      case 'shield-break': { const en = find(e.enemyId); if (en) { this.particles.burst(en.x * w, en.y * h, 24, [190, 210, 255], 200, 0.6, 2.6); this.texts.add({ text: 'WARD BROKEN', x: en.x * w, y: en.y * h - 54, rgb: [200, 220, 255], size: 18 }); } break; }
      case 'projectiles-cancelled': this.texts.add({ text: 'ERASED', x: w / 2, y: h * 0.45, rgb: [205, 184, 255], size: 20 }); break;
      case 'seal-up': { const en = find(e.enemyId); if (en) this.texts.add({ text: 'SEALED', x: en.x * w, y: en.y * h + 90, rgb: [190, 190, 255], size: 18 }); break; }
      case 'seal-break': { const en = find(e.enemyId); if (en) { this.particles.burst(en.x * w, en.y * h, 50, gold, 260, 0.9, 3); this.texts.add({ text: 'SEAL BROKEN', x: en.x * w, y: en.y * h + 90, rgb: gold, size: 22 }); } if (!reduced) this.shake = 8; break; }
      case 'boss-defeated': if (!reduced) { this.shake = 18; this.flash = 0.35; } break;
      case 'combo': if (e.multiplier >= 2) this.texts.add({ text: `×${e.multiplier}`, x: w / 2, y: h * 0.62, rgb: gold, size: 26 }); break;
      default: break;
    }
  }

  /** Advance effects and draw one frame. `dt` in seconds. */
  frame(dt: number): void {
    const t0 = performance.now();
    this.now += dt;
    const { ctx, w, h } = this;
    const profile = QUALITY[this.settings.quality];
    const dc: DrawContext = { ctx, w, h, now: this.now, settings: this.settings, profile };
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h); // transparent: the camera preview and backdrop live in layers beneath this canvas

    this.particles.update(dt); this.texts.update(dt); this.circles.update(this.now);
    this.flash = Math.max(0, this.flash - dt * 1.6); this.wardFlash = Math.max(0, this.wardFlash - dt * 1.8);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 40);

    ctx.save();
    if (this.shake > 0.1) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);

    const engine = this.source.getEngine();
    this.drawHand(dc);
    this.drawWard(dc, engine);
    if (engine) this.drawWorld(dc, engine);
    this.drawGhost(dc);
    this.circles.draw(dc, this.particles);
    this.particles.draw(ctx, profile.glow);
    this.trail.draw(dc, this.source.getLiveStroke(), this.cosmetics.trailRgb);
    this.drawCursor(dc);
    this.texts.draw(ctx);
    ctx.restore();

    if (this.flash > 0.01) { ctx.fillStyle = `rgba(255,255,255,${this.flash})`; ctx.fillRect(0, 0, w, h); }
    if (this.wardFlash > 0.01 && !this.settings.reducedMotion) { const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.9); g.addColorStop(0, 'rgba(255,60,80,0)'); g.addColorStop(1, `rgba(255,60,80,${0.35 * this.wardFlash})`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }

    this.frameTimes.push(performance.now() - t0 + dt * 0); if (this.frameTimes.length > 120) this.frameTimes.shift();
  }

  private drawWorld(dc: DrawContext, engine: GameEngine): void {
    const { ctx, w, h } = dc;
    const sorted = [...engine.enemies].sort((a, b) => a.y - b.y);
    for (const e of sorted) this.enemies.draw(dc, e);
    // hostile projectiles: a warning orb you can erase with Null
    for (const p of engine.hostiles) {
      const x = p.x * w, y = p.y * h;
      ctx.save(); ctx.globalCompositeOperation = dc.profile.glow ? 'lighter' : 'source-over';
      ctx.fillStyle = 'rgba(255,90,130,0.95)'; ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,160,180,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 14 + Math.sin(dc.now * 12) * 2, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,90,130,0.35)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx * h * 0.002 * 60, y - p.vy * h * 0.35); ctx.stroke();
      ctx.restore();
      if (Math.random() < 0.5) this.particles.emit({ x, y, vx: (Math.random() - 0.5) * 20, vy: -20, life: 0.4, size: 2, rgb: [255, 100, 140] });
    }
    // bolts
    for (const b of engine.bolts) {
      if (b.t < 0) continue;
      const k = Math.min(1, b.t / b.duration);
      const x = (b.fromX + (b.toX - b.fromX) * k) * w, y = (b.fromY + (b.toY - b.fromY) * k) * h;
      const rgb = hexToRgb(SPELLS[b.spell].color);
      ctx.save(); ctx.globalCompositeOperation = dc.profile.glow ? 'lighter' : 'source-over';
      if (b.spell === 'arcflash') {
        ctx.strokeStyle = rgba(rgb, 0.95); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(b.fromX * w, b.fromY * h);
        for (let s = 1; s <= 8; s++) { const f = s / 8; ctx.lineTo((b.fromX + (b.toX - b.fromX) * f) * w + (Math.random() - 0.5) * 26 * (1 - Math.abs(f - 0.5)), (b.fromY + (b.toY - b.fromY) * f) * h + (Math.random() - 0.5) * 26); }
        ctx.stroke();
      } else if (b.spell === 'stoneward') {
        ctx.translate(x, y); ctx.rotate(b.t * 5); ctx.fillStyle = rgba(rgb, 0.95); ctx.fillRect(-12, -12, 24, 24); ctx.strokeStyle = 'rgba(255,230,190,0.9)'; ctx.lineWidth = 2; ctx.strokeRect(-12, -12, 24, 24);
      } else if (b.spell === 'gale') {
        ctx.strokeStyle = rgba(rgb, 0.95); ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(x, y, 14, -1, 1.2); ctx.stroke();
      } else {
        ctx.fillStyle = rgba(rgb, 0.95); ctx.beginPath(); ctx.arc(x, y, b.spell === 'cinder' ? 12 : 10, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
      }
      ctx.restore();
      if (b.spell !== 'arcflash') this.particles.emit({ x, y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 0.35, size: 2.4, rgb });
    }
  }

  /** The ward: a curved barrier in three segments. Lost segments go dark and cracked. */
  private drawWard(dc: DrawContext, engine: GameEngine | null): void {
    if (!engine) return;
    const { ctx, w, h, now } = dc;
    if (engine.ward < this.lastWard) this.lastWard = engine.ward; else this.lastWard = engine.ward;
    const y = WARD_Y * h;
    const segW = (w * 0.9) / WARD_MAX;
    const x0 = w * 0.05;
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < WARD_MAX; i++) {
      const alive = i < engine.ward;
      const a = x0 + i * segW + 8, b = x0 + (i + 1) * segW - 8;
      ctx.strokeStyle = alive ? `rgba(160,190,255,${0.8 + 0.1 * Math.sin(now * 2 + i)})` : 'rgba(90,70,110,0.45)';
      ctx.lineWidth = alive ? 5 : 2;
      if (alive && dc.profile.glow) { ctx.shadowColor = 'rgba(140,170,255,0.9)'; ctx.shadowBlur = 16; }
      ctx.beginPath(); ctx.moveTo(a, y); ctx.quadraticCurveTo((a + b) / 2, y - 14, b, y); ctx.stroke(); ctx.shadowBlur = 0;
      if (!alive) { ctx.strokeStyle = 'rgba(255,100,120,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo((a + b) / 2 - 12, y - 8); ctx.lineTo((a + b) / 2, y + 4); ctx.lineTo((a + b) / 2 + 14, y - 6); ctx.stroke(); }
    }
    ctx.restore();
  }

  private drawGhost(dc: DrawContext): void {
    const spell = this.source.getGhost();
    if (!spell) return;
    const { ctx, w, h } = dc;
    const rgb = hexToRgb(SPELLS[spell].color);
    ctx.save(); ctx.strokeStyle = rgba(rgb, 0.35); ctx.lineWidth = 6; ctx.setLineDash([10, 12]); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    drawSpellGlyph(ctx, spell, w / 2, h / 2, Math.min(w, h) * 0.5);
    ctx.restore();
  }

  private drawCursor(dc: DrawContext): void {
    const c = this.source.getCursor();
    if (!c.visible) return;
    const { ctx, w, h, now } = dc;
    const x = c.x * w, y = c.y * h;
    ctx.save();
    ctx.strokeStyle = c.active ? 'rgba(255,255,255,0.95)' : 'rgba(215,200,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, c.active ? 8 : 12 + Math.sin(now * 4) * 1.5, 0, TAU); ctx.stroke();
    if (!c.active) { ctx.beginPath(); ctx.arc(x, y, 2, 0, TAU); ctx.fillStyle = 'rgba(215,200,255,0.9)'; ctx.fill(); }
    ctx.restore();
  }

  /** Hand skeleton: mapped with the SAME transform as the video preview, so it stays aligned on any screen shape. */
  private drawHand(dc: DrawContext): void {
    const hand = this.source.getHand();
    if (!hand) return;
    const { ctx, w, h } = dc;
    const map = (l: Landmark) => mapVideoToViewport(l.x, l.y, { videoWidth: hand.videoWidth, videoHeight: hand.videoHeight, viewWidth: w, viewHeight: h, mirror: hand.mirror });
    const pts = hand.landmarks.map(map);
    ctx.save(); ctx.strokeStyle = 'rgba(160,230,255,0.75)'; ctx.fillStyle = 'rgba(160,230,255,0.9)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (const [a, b] of HAND_BONES) { const p = pts[a], q = pts[b]; if (!p || !q) continue; ctx.beginPath(); ctx.moveTo(p.x * w, p.y * h); ctx.lineTo(q.x * w, q.y * h); ctx.stroke(); }
    for (const p of pts) { ctx.beginPath(); ctx.arc(p.x * w, p.y * h, 3, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  adaptQuality(): RenderQuality | null {
    // Called periodically by the loop. Steps quality down when the renderer itself is slow.
    const avg = this.averageFrameMs;
    if (this.frameTimes.length < 90) return null;
    if (avg > 9 && this.settings.quality !== 'low') return this.settings.quality === 'high' ? 'medium' : 'low';
    return null;
  }

  dispose(): void { this.reset(); }
}

