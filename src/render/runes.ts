/**
 * Original procedural runes: a vertical stave with seeded side-strokes. Not a font, not a script: every
 * glyph is generated from a seed, so there is nothing to download and nothing that can render as an empty box.
 */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function drawRune(ctx: CanvasRenderingContext2D, seed: number, size: number, style: 'sigil' | 'celestial' | 'glyphic' = 'sigil'): void {
  const r = rng(seed * 7919 + 13);
  const h = size, w = size * 0.55;
  ctx.beginPath();
  ctx.moveTo(0, -h / 2); ctx.lineTo(0, h / 2);
  const branches = 1 + Math.floor(r() * 3);
  for (let i = 0; i < branches; i++) {
    const y = -h / 2 + h * (0.15 + r() * 0.7);
    const dir = r() < 0.5 ? -1 : 1;
    const len = w * (0.5 + r() * 0.6);
    ctx.moveTo(0, y);
    if (style === 'glyphic') ctx.quadraticCurveTo(dir * len * 0.9, y - h * 0.05, dir * len, y + (r() - 0.3) * h * 0.4);
    else ctx.lineTo(dir * len, y + (r() < 0.5 ? -1 : 1) * h * (0.1 + r() * 0.25));
  }
  ctx.stroke();
  if (style === 'celestial') {
    ctx.beginPath(); ctx.arc(0, -h / 2, size * 0.06, 0, Math.PI * 2); ctx.arc(0, h / 2, size * 0.06, 0, Math.PI * 2); ctx.fill();
  }
}

/** A ring of runes around (cx, cy). `lit` of `count` glow brightly; the rest are dim. */
export function drawRuneRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, count: number, lit: number, rot: number, runeSize: number, seed: number, style: 'sigil' | 'celestial' | 'glyphic', rgb: string, dim: string): void {
  ctx.save();
  ctx.lineWidth = Math.max(1, runeSize * 0.09);
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const a = rot + (i / count) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    ctx.rotate(a + Math.PI / 2);
    const on = i < lit;
    ctx.strokeStyle = on ? rgb : dim;
    ctx.fillStyle = on ? rgb : dim;
    drawRune(ctx, seed + i, runeSize, style);
    ctx.restore();
  }
  ctx.restore();
}
