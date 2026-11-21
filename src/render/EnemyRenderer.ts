import { BULWARK, CHANNELER, ENEMY_BALANCE, WARD_Y, WARDEN } from '@/config/balance';
import { SPELLS, SPELL_FOR_ELEMENT, type SpellId } from '@/config/spells';
import type { Enemy } from '@/game/types';
import { idealOutline } from '@/recognizer/templates';
import { hexToRgb, rgba, type DrawContext } from './types';

const TAU = Math.PI * 2;
const SPIRAL: Array<{ x: number; y: number }> = Array.from({ length: 40 }, (_, i) => { const t = i / 39; const a = t * 4 * Math.PI; const r = 0.5 * (1 - 0.9 * t); return { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a) }; });
const S_CURVE: Array<{ x: number; y: number }> = Array.from({ length: 30 }, (_, i) => { const t = i / 29; return { x: 0.5 - 0.4 * Math.sin(t * TAU), y: t }; });

/** Draw a spell's actual symbol (the shape the player must draw) into a box centred on (cx, cy). */
export function drawSpellGlyph(ctx: CanvasRenderingContext2D, spell: SpellId, cx: number, cy: number, size: number): void {
  const pts = spell === 'undertow' ? SPIRAL : spell === 'gale' ? S_CURVE : idealOutline(spell);
  ctx.beginPath();
  pts.forEach((p, i) => { const x = cx + (p.x - 0.5) * size, y = cy + (p.y - 0.5) * size; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.stroke();
}

/** Weakness badge: element colour AND the glyph to draw AND (for the boss/inspection) its name, so colour is never the only cue. */
export function drawWeaknessBadge(ctx: CanvasRenderingContext2D, e: Enemy, x: number, y: number, r: number): void {
  const spell = SPELL_FOR_ELEMENT[e.weakness];
  const rgb = hexToRgb(SPELLS[spell].color);
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,24,0.82)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba(rgb, 0.95); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = rgba(rgb, 1); ctx.lineWidth = 1.7; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  drawSpellGlyph(ctx, spell, x, y, r * 1.15);
  ctx.restore();
}

function hpBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, frac: number, rgb: [number, number, number]): void {
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - w / 2, y, w, 4);
  ctx.fillStyle = rgba(rgb, 0.95); ctx.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, frac)), 4);
}

export class EnemyRenderer {
  draw(dc: DrawContext, e: Enemy): void {
    const { ctx, w, h, now } = dc;
    const x = e.x * w, y = e.y * h;
    const r = ENEMY_BALANCE[e.kind].radius * h * 1.25;
    const weakRgb = hexToRgb(SPELLS[SPELL_FOR_ELEMENT[e.weakness]].color);
    const born = Math.min(1, (now - Math.max(0, e.born)) / 0.5);
    const slowed = e.slowUntil > 0 && e.slowFactor < 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0.25, born);
    ctx.translate(x, y);
    const bob = Math.sin(now * 2.2 + e.id) * r * 0.08;
    ctx.translate(0, bob);
    switch (e.kind) {
      case 'hollow': this.hollow(ctx, r, now, e, weakRgb); break;
      case 'ravager': this.ravager(ctx, r, now, e, weakRgb); break;
      case 'channeler': this.channeler(ctx, r, now, e, weakRgb); break;
      case 'bulwark': this.bulwark(ctx, r, now, e, weakRgb, dc); break;
      case 'warden': this.warden(ctx, r, now, e, weakRgb, dc); break;
    }
    if (slowed) { ctx.strokeStyle = 'rgba(120,235,255,0.55)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    ctx.restore();

    // HP and weakness badge (screen-aligned, not bobbing).
    if (e.kind !== 'warden') {
      if (e.hp < e.maxHp) hpBar(ctx, x, y + r * 1.4, r * 2.2, e.hp / e.maxHp, [255, 120, 140]);
      drawWeaknessBadge(ctx, e, x, y - r * 1.9, Math.max(11, r * 0.62));
    }
    void w; void WARD_Y;
  }

  private hollow(ctx: CanvasRenderingContext2D, r: number, now: number, e: Enemy, rim: [number, number, number]): void {
    ctx.fillStyle = 'rgba(14,12,32,0.95)'; ctx.strokeStyle = rgba(rim, 0.9); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -r * 1.1);
    ctx.bezierCurveTo(r * 1.2, -r * 0.8, r * 1.1, r * 0.6, r * 0.7, r);
    for (let i = 0; i <= 4; i++) { const px = r * (0.7 - (i / 4) * 1.4); ctx.lineTo(px, r * (i % 2 ? 0.75 : 1.15) + Math.sin(now * 3 + i + e.id) * r * 0.08); }
    ctx.bezierCurveTo(-r * 1.1, r * 0.6, -r * 1.2, -r * 0.8, 0, -r * 1.1);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(230,225,255,0.9)';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * r * 0.38, -r * 0.2, r * 0.17, r * 0.26, 0, 0, TAU); ctx.fill(); }
  }

  private ravager(ctx: CanvasRenderingContext2D, r: number, now: number, e: Enemy, rim: [number, number, number]): void {
    ctx.fillStyle = 'rgba(22,10,28,0.96)'; ctx.strokeStyle = rgba(rim, 0.95); ctx.lineWidth = 2; ctx.lineJoin = 'miter';
    ctx.beginPath(); ctx.moveTo(0, r * 1.25); ctx.lineTo(r * 0.95, -r * 0.5); ctx.lineTo(r * 0.35, -r * 0.2); ctx.lineTo(0, -r * 1.1); ctx.lineTo(-r * 0.35, -r * 0.2); ctx.lineTo(-r * 0.95, -r * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,120,140,0.55)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { const k = (now * 2 + i / 3 + e.id * 0.1) % 1; ctx.beginPath(); ctx.moveTo((i - 1) * r * 0.5, -r * 1.2 - k * r * 1.8); ctx.lineTo((i - 1) * r * 0.5, -r * 1.2 - k * r * 1.8 - r * 0.7); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,90,110,0.95)'; ctx.beginPath(); ctx.moveTo(0, r * 0.2); ctx.lineTo(r * 0.18, -r * 0.15); ctx.lineTo(-r * 0.18, -r * 0.15); ctx.closePath(); ctx.fill();
  }

  private channeler(ctx: CanvasRenderingContext2D, r: number, now: number, e: Enemy, rim: [number, number, number]): void {
    const silenced = e.mode === 'silenced';
    ctx.fillStyle = silenced ? 'rgba(40,40,56,0.95)' : 'rgba(20,12,40,0.96)'; ctx.strokeStyle = rgba(rim, 0.9); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -r * 0.7); ctx.lineTo(r * 1.0, r * 1.1); ctx.lineTo(-r * 1.0, r * 1.1); ctx.closePath(); ctx.fill(); ctx.stroke();
    const orbY = -r * 1.25;
    ctx.fillStyle = silenced ? 'rgba(130,130,150,0.8)' : 'rgba(205,184,255,0.95)'; ctx.beginPath(); ctx.arc(0, orbY, r * 0.32 * (1 + Math.sin(now * 6) * 0.08), 0, TAU); ctx.fill();
    if (e.mode === 'channel') {
      const p = 1 - e.modeTimer / CHANNELER.channelSeconds;
      ctx.strokeStyle = 'rgba(255,120,150,0.95)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, orbY, r * 0.75, -Math.PI / 2, -Math.PI / 2 + TAU * p); ctx.stroke();
      ctx.strokeStyle = `rgba(255,120,150,${0.25 + 0.25 * Math.sin(now * 14)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, orbY, r * (0.9 + p * 0.9), 0, TAU); ctx.stroke();
      // Always-visible text cue: the charge is a threat that Null answers.
      ctx.fillStyle = 'rgba(255,200,210,0.95)'; ctx.font = `700 ${Math.max(11, r * 0.5)}px ui-sans-serif, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillText('!', 0, orbY + r * 0.18);
    } else if (silenced) {
      ctx.strokeStyle = 'rgba(205,184,255,0.8)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, orbY, r * 0.7, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  private bulwark(ctx: CanvasRenderingContext2D, r: number, now: number, e: Enemy, rim: [number, number, number], dc: DrawContext): void {
    const hex = (rr: number) => { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.PI / 6; const px = Math.cos(a) * rr, py = Math.sin(a) * rr; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.closePath(); };
    ctx.fillStyle = 'rgba(18,16,30,0.97)'; ctx.strokeStyle = rgba(rim, 0.9); ctx.lineWidth = 2.4; hex(r * 1.05); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(190,200,255,0.8)'; ctx.fillRect(-r * 0.5, -r * 0.12, r, r * 0.2);
    if (e.shield > 0) {
      const f = e.shield / e.maxShield;
      ctx.strokeStyle = `rgba(160,190,255,${0.55 + 0.2 * Math.sin(now * 3)})`; ctx.lineWidth = 3; ctx.fillStyle = 'rgba(120,150,255,0.14)'; hex(r * 1.55); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(190,210,255,0.4)'; hex(r * 1.3); ctx.stroke();
      ctx.strokeStyle = 'rgba(200,220,255,0.95)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r * 1.8, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
      // aura
      ctx.setLineDash([5, 6]); ctx.strokeStyle = 'rgba(160,190,255,0.25)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, BULWARK.auraRadius * dc.h, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    } else if (e.mode === 'staggered') {
      ctx.strokeStyle = 'rgba(255,214,130,0.95)'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) { const a = now * 3 + (i / 3) * TAU; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.9, -r * 1.3 + Math.sin(a) * r * 0.25, r * 0.1, 0, TAU); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,214,130,0.95)'; ctx.font = `700 ${Math.max(10, r * 0.4)}px ui-sans-serif, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillText('EXPOSED', 0, r * 1.9);
    }
  }

  private warden(ctx: CanvasRenderingContext2D, r: number, now: number, e: Enemy, rim: [number, number, number], dc: DrawContext): void {
    const b = e.boss!;
    const open = b.openingTimer > 0;
    const gold: [number, number, number] = [255, 214, 130];
    const accent = open ? gold : rim;
    // body: concentric rings, crown of spikes, central eye
    ctx.fillStyle = 'rgba(14,10,30,0.97)'; ctx.beginPath(); ctx.arc(0, 0, r * 1.0, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba(accent, 0.95); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(accent, 0.55); ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(gold, 0.9); ctx.lineWidth = 2.5; ctx.beginPath();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU - Math.PI / 2 + now * 0.15; const rr = i % 2 ? r * 1.15 : r * 1.5; const px = Math.cos(a) * rr, py = Math.sin(a) * rr; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = open ? 'rgba(255,214,130,0.95)' : 'rgba(205,184,255,0.95)'; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.26, r * 0.15 * (1 + Math.sin(now * 2) * 0.2), 0, 0, TAU); ctx.fill();

    // Telegraphs
    if (b.telegraphTotal > 0 && b.timer > 0) {
      const p = 1 - b.timer / b.telegraphTotal;
      if (b.pattern === 'barrage') {
        ctx.strokeStyle = `rgba(255,120,150,${0.4 + 0.5 * p})`; ctx.lineWidth = 2;
        for (let i = 0; i < WARDEN.barrageProjectiles; i++) { const fan = (i - (WARDEN.barrageProjectiles - 1) / 2) * 0.12; ctx.beginPath(); ctx.moveTo(0, r * 1.2); ctx.lineTo(fan * dc.h * 1.6, r * 1.2 + dc.h * 0.35 * p); ctx.stroke(); ctx.fillStyle = 'rgba(255,120,150,0.9)'; ctx.beginPath(); ctx.arc(fan * dc.h * 0.3 * p, r * 1.4, 3 + 5 * p, 0, TAU); ctx.fill(); }
        this.label(ctx, 'BARRAGE · Null cancels', r);
      } else if (b.pattern === 'slam') {
        ctx.strokeStyle = `rgba(255,90,90,${0.5 + 0.4 * Math.sin(now * 16)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r * (1.6 + (1 - p) * 0.8), 0, TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(255,90,90,0.85)'; ctx.beginPath(); ctx.moveTo(-r * 0.35, r * 1.7); ctx.lineTo(r * 0.35, r * 1.7); ctx.lineTo(0, r * 2.2); ctx.closePath(); ctx.fill();
        this.label(ctx, 'SLAM · Gale or Stoneward breaks it', r);
      }
    }
    // Seal: the glyph of the spell that breaks it sits IN the body (always on screen), with the instruction beneath.
    if (b.sealHp > 0 && b.sealElement) {
      const sealSpell = SPELL_FOR_ELEMENT[b.sealElement];
      const srgb = hexToRgb(SPELLS[sealSpell].color);
      ctx.strokeStyle = rgba(srgb, 0.9); ctx.lineWidth = 4; ctx.setLineDash([r * 0.3, r * 0.15]); ctx.lineDashOffset = -now * 30;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.75, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      const maxSeal = WARDEN.sealHp * (1 + 0.3 * (b.tier - 1));
      ctx.strokeStyle = rgba(srgb, 1); ctx.lineWidth = 3; ctx.beginPath();
      ctx.arc(0, 0, r * 1.95, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, b.sealHp / maxSeal)); ctx.stroke();
      ctx.fillStyle = 'rgba(8,10,24,0.88)'; ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(srgb, 1); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, TAU); ctx.stroke(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      drawSpellGlyph(ctx, sealSpell, 0, 0, r * 0.82);
      this.label(ctx, `SEALED · break with ${SPELLS[sealSpell].name}`, r * 1.5, r * 2.5);
    }
    if (open) this.label(ctx, 'OPEN · double damage', r * 1.5, r * 2.5, 'rgba(255,214,130,0.95)');
  }

  private label(ctx: CanvasRenderingContext2D, text: string, r: number, y = r * 1.4, color = 'rgba(255,200,210,0.95)'): void {
    ctx.save(); ctx.font = `700 ${Math.max(11, r * 0.22)}px ui-sans-serif, system-ui, sans-serif`; ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 14; ctx.fillStyle = 'rgba(6,8,20,0.78)'; ctx.fillRect(-w / 2, y - 12, w, 20); ctx.fillStyle = color; ctx.fillText(text, 0, y + 3); ctx.restore();
  }
}
