/** One Euro filter (Casiez et al. 2012): low jitter when slow, low lag when fast. Time is in seconds. */
export class OneEuroFilter {
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev = 0;

  constructor(public minCutoff: number, public beta: number, public dCutoff = 1) {}

  private static alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(x: number, t: number): number {
    if (this.xPrev === null) { this.xPrev = x; this.tPrev = t; return x; }
    const dt = Math.max(1e-3, t - this.tPrev);
    this.tPrev = t;
    const dx = (x - this.xPrev) / dt;
    const ad = OneEuroFilter.alpha(this.dCutoff, dt);
    this.dxPrev = this.dxPrev + ad * (dx - this.dxPrev);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dxPrev);
    const a = OneEuroFilter.alpha(cutoff, dt);
    this.xPrev = this.xPrev + a * (x - this.xPrev);
    return this.xPrev;
  }

  reset(): void { this.xPrev = null; this.dxPrev = 0; }
}
