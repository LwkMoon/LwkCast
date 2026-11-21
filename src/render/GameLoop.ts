export interface LoopStats {
  fps: number;
  /** Mean / 95th percentile / worst frame interval (ms) over the last ~2 s. */
  meanMs: number;
  p95Ms: number;
  worstMs: number;
}

/** One requestAnimationFrame loop. Everything per-frame (simulation step, drawing) hangs off `onFrame`. */
export class GameLoop {
  private raf = 0;
  private last = 0;
  private running = false;
  private intervals: number[] = [];

  constructor(private onFrame: (dt: number, nowMs: number) => void) {}

  get isRunning(): boolean { return this.running; }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (t: number) => {
      if (!this.running) return;
      const dtMs = t - this.last;
      this.last = t;
      this.intervals.push(dtMs);
      if (this.intervals.length > 120) this.intervals.shift();
      this.onFrame(Math.min(0.1, Math.max(0, dtMs / 1000)), t);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Forget recent intervals (after a quality change, so old slow frames do not count against the new setting). */
  resetStats(): void { this.intervals = []; }

  stop(): void { this.running = false; cancelAnimationFrame(this.raf); this.raf = 0; this.intervals = []; }

  get stats(): LoopStats {
    const a = this.intervals;
    if (a.length < 5) return { fps: 0, meanMs: 0, p95Ms: 0, worstMs: 0 };
    const mean = a.reduce((x, y) => x + y, 0) / a.length;
    const s = [...a].sort((x, y) => x - y);
    return { fps: 1000 / mean, meanMs: mean, p95Ms: s[Math.floor(s.length * 0.95)] ?? 0, worstMs: s[s.length - 1] ?? 0 };
  }
}
