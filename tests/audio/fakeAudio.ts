import type { AudioContextLike, FilterLike, GainLike, OscLike, ParamLike, SourceLike } from '@/audio/AudioEngine';

export class FakeParam implements ParamLike {
  value = 0; targets: number[] = [];
  setValueAtTime(v: number): void { this.value = v; }
  linearRampToValueAtTime(v: number): void { this.value = v; }
  exponentialRampToValueAtTime(v: number): void { this.value = v; }
  setTargetAtTime(v: number): void { this.value = v; this.targets.push(v); }
  cancelScheduledValues(): void { /* noop */ }
}
let live = 0;
export const liveNodes = (): number => live;
export const resetLive = (): void => { live = 0; };

class FakeNode {
  connected = true;
  constructor() { live++; }
  connect(n: unknown): unknown { return n; }
  disconnect(): void { if (this.connected) { this.connected = false; live--; } }
}
export class FakeGain extends FakeNode implements GainLike { gain = new FakeParam(); }
export class FakeFilter extends FakeNode implements FilterLike { type: BiquadFilterType = 'lowpass'; frequency = new FakeParam(); Q = new FakeParam(); }
export class FakeOsc extends FakeNode implements OscLike {
  type: OscillatorType = 'sine'; frequency = new FakeParam(); detune = new FakeParam(); onended: (() => void) | null = null; started = false; stopped = false;
  start(): void { this.started = true; }
  stop(): void { this.stopped = true; }
}
export class FakeSource extends FakeNode implements SourceLike {
  buffer: unknown = null; loop = false; onended: (() => void) | null = null; started = false;
  start(): void { this.started = true; }
  stop(): void { /* noop */ }
}

export class FakeContext implements AudioContextLike {
  currentTime = 0; sampleRate = 8000; state: AudioContextLike['state'] = 'suspended'; destination = {}; onstatechange: (() => void) | null = null;
  sources: Array<FakeOsc | FakeSource> = []; masterGains: FakeGain[] = []; resumed = 0; suspended = 0; closed = false;
  createGain(): GainLike { const g = new FakeGain(); this.masterGains.push(g); return g; }
  createOscillator(): OscLike { const o = new FakeOsc(); this.sources.push(o); return o; }
  createBiquadFilter(): FilterLike { return new FakeFilter(); }
  createBufferSource(): SourceLike { const s = new FakeSource(); this.sources.push(s); return s; }
  createBuffer(_c: number, length: number): { getChannelData(c: number): Float32Array } { const d = new Float32Array(length); return { getChannelData: () => d }; }
  async resume(): Promise<void> { this.resumed++; this.state = 'running'; }
  async suspend(): Promise<void> { this.suspended++; this.state = 'suspended'; }
  async close(): Promise<void> { this.state = 'closed'; this.closed = true; }
  /** Simulate time passing: every started source ends and fires onended. */
  finishAll(): void { for (const s of [...this.sources]) if (s.started) { s.onended?.(); } this.sources = this.sources.filter((s) => !s.started || s instanceof FakeOsc && !s.stopped && false); }
}
