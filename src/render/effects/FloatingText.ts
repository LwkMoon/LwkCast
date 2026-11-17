export interface FloatingTextSpec { text: string; x: number; y: number; rgb: [number, number, number]; size?: number; life?: number; rise?: number }

interface T extends Required<FloatingTextSpec> { age: number; alive: boolean }

/** Fixed pool of floating labels (damage numbers, "WEAKNESS", "SILENCED"…). Text, never colour alone. */
export class FloatingText {
  private pool: T[] = Array.from({ length: 28 }, () => ({ text: '', x: 0, y: 0, rgb: [255, 255, 255] as [number, number, number], size: 16, life: 1, rise: 40, age: 0, alive: false }));

  add(s: FloatingTextSpec): void {
    const slot = this.pool.find((t) => !t.alive) ?? this.pool.reduce((a, b) => (b.age > a.age ? b : a));
    Object.assign(slot, { size: 16, life: 0.95, rise: 46, ...s, age: 0, alive: true });
  }
  update(dt: number): void { for (const t of this.pool) if (t.alive) { t.age += dt; if (t.age >= t.life) t.alive = false; } }
  clear(): void { for (const t of this.pool) t.alive = false; }
  draw(ctx: CanvasRenderingContext2D): void {
    ctx.save(); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (const t of this.pool) {
      if (!t.alive) continue;
      const k = t.age / t.life; const a = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.55) / 0.45);
      ctx.font = `700 ${t.size * (1 + (1 - Math.min(1, k * 5)) * 0.35)}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = `rgba(4,6,16,${0.75 * a})`; ctx.strokeText(t.text, t.x, t.y - t.rise * k);
      ctx.fillStyle = `rgba(${t.rgb[0]},${t.rgb[1]},${t.rgb[2]},${a})`; ctx.fillText(t.text, t.x, t.y - t.rise * k);
    }
    ctx.restore();
  }
}
