import { rgba } from './types';

export interface ParticleSpec {
  x: number; y: number; vx: number; vy: number;
  life: number; size: number;
  rgb: [number, number, number];
  kind?: 'dot' | 'streak' | 'ring';
  drag?: number; gravity?: number; shrink?: boolean; alpha?: number;
}

interface P extends ParticleSpec { age: number; alive: boolean }

/** Fixed-size pool: no per-frame allocation, hard cap on cost. Emitters ask `scale()` how many particles they can afford. */
export class ParticleSystem {
  private pool: P[] = [];
  private live = 0;
  private _cap: number;
  private reduced = false;

  constructor(cap: number) {
    this._cap = cap;
    for (let i = 0; i < cap; i++) this.pool.push({ x: 0, y: 0, vx: 0, vy: 0, life: 1, size: 1, rgb: [255, 255, 255], age: 0, alive: false });
  }

  get count(): number { return this.live; }
  get capacity(): number { return this._cap; }
  setReduced(r: boolean): void { this.reduced = r; }

  setCapacity(cap: number): void {
    while (this.pool.length < cap) this.pool.push({ x: 0, y: 0, vx: 0, vy: 0, life: 1, size: 1, rgb: [255, 255, 255], age: 0, alive: false });
    this._cap = cap;
    let seen = 0;
    for (const p of this.pool) { if (p.alive && ++seen > cap) p.alive = false; }
  }

  /** Multiplier for how many particles an emitter should spawn right now (pool pressure × reduced motion). */
  scale(): number {
    const room = 1 - this.live / this._cap;
    return Math.max(0.1, room) * (this.reduced ? 0.4 : 1);
  }

  emit(s: ParticleSpec): void {
    if (this.live >= this._cap) return;
    for (let i = 0; i < this._cap; i++) {
      const p = this.pool[i]!;
      if (!p.alive) { Object.assign(p, s, { age: 0, alive: true }); this.live++; return; }
    }
  }

  burst(x: number, y: number, n: number, rgb: [number, number, number], speed: number, life: number, size = 2.2, extra: Partial<ParticleSpec> = {}): void {
    const count = Math.round(n * this.scale());
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.65);
      this.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + Math.random() * 0.6), size: size * (0.6 + Math.random() * 0.8), rgb, drag: 1.5, ...extra });
    }
  }

  update(dt: number): void {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.age >= p.life) { p.alive = false; this.live--; continue; }
      const d = Math.max(0, 1 - (p.drag ?? 0) * dt);
      p.vx *= d; p.vy *= d; p.vy += (p.gravity ?? 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D, glow: boolean): void {
    ctx.save();
    ctx.globalCompositeOperation = glow ? 'lighter' : 'source-over';
    for (const p of this.pool) {
      if (!p.alive) continue;
      const k = p.age / p.life;
      const a = (p.alpha ?? 1) * (1 - k) * (1 - k * 0.3);
      const r = p.size * (p.shrink === false ? 1 : 1 - k * 0.6);
      if (r <= 0.05 || a <= 0.01) continue;
      if (p.kind === 'streak') {
        ctx.strokeStyle = rgba(p.rgb, a); ctx.lineWidth = Math.max(1, r * 0.6); ctx.beginPath();
        ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); ctx.stroke();
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = rgba(p.rgb, a); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, r * (1 + k * 4), 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.fillStyle = rgba(p.rgb, a); ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  clear(): void { for (const p of this.pool) p.alive = false; this.live = 0; }
}
