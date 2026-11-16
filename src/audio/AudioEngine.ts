import { RECIPES, type Layer, type SoundId } from './soundRecipes';

/** The slice of the Web Audio API the engine uses; a fake implements it in tests. */
export interface AudioNodeLike { connect(n: unknown): unknown; disconnect(): void }
export interface ParamLike {
  value: number;
  setValueAtTime(v: number, t: number): unknown;
  linearRampToValueAtTime(v: number, t: number): unknown;
  exponentialRampToValueAtTime(v: number, t: number): unknown;
  setTargetAtTime(v: number, t: number, c: number): unknown;
  cancelScheduledValues(t: number): unknown;
}
export interface GainLike extends AudioNodeLike { gain: ParamLike }
export interface OscLike extends AudioNodeLike { type: OscillatorType; frequency: ParamLike; detune: ParamLike; start(t?: number): void; stop(t?: number): void; onended: (() => void) | null }
export interface FilterLike extends AudioNodeLike { type: BiquadFilterType; frequency: ParamLike; Q: ParamLike }
export interface SourceLike extends AudioNodeLike { buffer: unknown; loop: boolean; start(t?: number): void; stop(t?: number): void; onended: (() => void) | null }
export interface AudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: 'running' | 'suspended' | 'closed' | 'interrupted';
  readonly destination: unknown;
  createGain(): GainLike;
  createOscillator(): OscLike;
  createBiquadFilter(): FilterLike;
  createBufferSource(): SourceLike;
  createBuffer(channels: number, length: number, rate: number): { getChannelData(c: number): Float32Array };
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
  onstatechange: (() => void) | null;
}

export type AudioFactory = () => AudioContextLike;

const MAX_VOICES = 28;
const clampVol = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

export interface AudioState { volume: number; muted: boolean; unlocked: boolean; contextState: string; activeVoices: number; ambient: boolean }

/**
 * Procedural audio.
 *  - Volume and mute are SEPARATE: effective gain = muted ? 0 : volume, so toggling mute never touches the preference.
 *  - The context is created lazily on the first user gesture (`unlock`) and resumed if the browser suspends it.
 *  - Every voice is tracked and disconnected on its own `ended` event; total voices are capped, so nodes cannot pile up.
 *  - Ambient sound is two oscillators and an LFO oscillator: no timers, started/stopped explicitly.
 */
export class AudioEngine {
  private ctx: AudioContextLike | null = null;
  private master: GainLike | null = null;
  private noise: { getChannelData(c: number): Float32Array } | null = null;
  private voices = new Set<{ stop(): void }>();
  private perSound = new Map<SoundId, number>();
  private ambientNodes: Array<{ stop(t?: number): void; disconnect(): void }> = [];
  private ambientGain: GainLike | null = null;
  private _volume = 0.7;
  private _muted = false;
  private highQuality = true;
  private visible = true;
  private ambientWanted = false;

  constructor(private factory: AudioFactory | null = AudioEngine.defaultFactory()) {}

  static defaultFactory(): AudioFactory | null {
    const g = globalThis as { AudioContext?: new () => AudioContextLike; webkitAudioContext?: new () => AudioContextLike };
    const C = g.AudioContext ?? g.webkitAudioContext;
    return C ? () => new C() : null;
  }

  /* ---------- settings ---------- */
  get volume(): number { return this._volume; }
  get muted(): boolean { return this._muted; }
  /** The gain actually applied. */
  get effectiveGain(): number { return this._muted ? 0 : this._volume; }

  setVolume(v: number): void { this._volume = clampVol(v); this.applyGain(); }
  setMuted(m: boolean): void { this._muted = !!m; this.applyGain(); }
  toggleMute(): boolean { this.setMuted(!this._muted); return this._muted; }
  setHighQuality(on: boolean): void { this.highQuality = on; }

  private applyGain(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.effectiveGain, t, 0.03);
  }

  /* ---------- lifecycle ---------- */
  get supported(): boolean { return this.factory !== null; }

  /** Call from a user-gesture handler (pointerdown / keydown / click). Safe to call repeatedly. */
  async unlock(): Promise<boolean> {
    if (!this.factory) return false;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = this.factory();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.effectiveGain;
        this.master.connect(this.ctx.destination);
        this.ctx.onstatechange = () => { if (this.ctx?.state === 'suspended' && this.visible) void this.ctx.resume().catch(() => undefined); };
      }
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') await this.ctx.resume();
      if (this.ambientWanted) this.startAmbient();
      return this.ctx.state === 'running';
    } catch {
      return false; // audio failures must never break the game
    }
  }

  /** Suspend when the tab is hidden (saves battery, silences the background); resume on return. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    if (!this.ctx) return;
    if (visible) void this.ctx.resume().catch(() => undefined);
    else void this.ctx.suspend().catch(() => undefined);
  }

  private getNoise(): { getChannelData(c: number): Float32Array } {
    if (this.noise) return this.noise;
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (this.noise = buf);
  }

  /* ---------- playback ---------- */
  play(id: SoundId, opts: { pitch?: number; gain?: number } = {}): boolean {
    const ctx = this.ctx, master = this.master;
    if (!ctx || !master || ctx.state !== 'running' || this.effectiveGain === 0) return false;
    const recipe = RECIPES[id];
    if (!recipe) return false;
    if (this.voices.size >= MAX_VOICES) return false;
    const cap = recipe.maxVoices ?? 6;
    if ((this.perSound.get(id) ?? 0) >= cap) return false;
    const layers = recipe.layers.filter((l) => this.highQuality || !l.highOnly);
    if (layers.length === 0) return false;

    this.perSound.set(id, (this.perSound.get(id) ?? 0) + 1);
    let remaining = layers.length;
    const release = () => {
      if (--remaining > 0) return;
      this.perSound.set(id, Math.max(0, (this.perSound.get(id) ?? 1) - 1));
    };
    const pitch = opts.pitch ?? 1;
    const t0 = ctx.currentTime;
    for (const layer of layers) {
      try { this.startLayer(ctx, master, layer, t0, pitch, opts.gain ?? 1, release); }
      catch { release(); }
    }
    return true;
  }

  private startLayer(ctx: AudioContextLike, master: GainLike, l: Layer, t0: number, pitch: number, gainMul: number, done: () => void): void {
    const start = t0 + (l.delay ?? 0);
    const end = start + l.dur;
    const attack = Math.min(l.attack ?? 0.008, l.dur * 0.5);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, l.gain * gainMul), start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    env.connect(master);

    let src: OscLike | SourceLike;
    const nodes: AudioNodeLike[] = [env];
    if (l.kind === 'osc') {
      const osc = ctx.createOscillator();
      osc.type = l.wave;
      osc.frequency.setValueAtTime(Math.max(1, l.from * pitch), start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, l.to * pitch), end);
      if (l.detune) osc.detune.setValueAtTime(l.detune, start);
      osc.connect(env);
      src = osc;
      nodes.push(osc);
    } else {
      const s = ctx.createBufferSource();
      s.buffer = this.getNoise();
      s.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = l.filter;
      f.frequency.setValueAtTime(Math.max(20, l.from * pitch), start);
      f.frequency.exponentialRampToValueAtTime(Math.max(20, l.to * pitch), end);
      if (l.q) f.Q.value = l.q;
      s.connect(f);
      f.connect(env);
      src = s;
      nodes.push(s, f);
    }

    const voice = {
      stop: () => { try { src.stop(); } catch { /* already stopped */ } },
    };
    this.voices.add(voice);
    src.onended = () => {
      for (const n of nodes) { try { n.disconnect(); } catch { /* already disconnected */ } }
      this.voices.delete(voice);
      done();
    };
    src.start(start);
    src.stop(end + 0.05);
  }

  /* ---------- ambient ---------- */
  startAmbient(): void {
    this.ambientWanted = true;
    const ctx = this.ctx, master = this.master;
    if (!ctx || !master || this.ambientNodes.length > 0) return;
    const out = ctx.createGain();
    out.gain.value = 0.0001;
    out.gain.linearRampToValueAtTime(0.06, ctx.currentTime + 3);
    out.connect(master);
    this.ambientGain = out;
    const make = (freq: number, detune: number): OscLike => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq; o.detune.value = detune; o.connect(out); o.start(); return o;
    };
    const a = make(55, 0), b = make(82.4, 7), c = make(110, -5);
    // Slow breathing: an LFO oscillator modulating the ambient gain (no setInterval/setTimeout anywhere).
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain); lfoGain.connect(out.gain as unknown as AudioNodeLike); lfo.start();
    this.ambientNodes = [a, b, c, lfo, lfoGain as unknown as { stop(t?: number): void; disconnect(): void }, out as unknown as { stop(t?: number): void; disconnect(): void }];
  }

  /** 0 = calm, 1 = boss. */
  setAmbientIntensity(x: number): void {
    if (!this.ctx || !this.ambientGain) return;
    const t = this.ctx.currentTime;
    this.ambientGain.gain.setTargetAtTime(0.05 + 0.07 * Math.min(1, Math.max(0, x)), t, 1.2);
  }

  stopAmbient(): void {
    this.ambientWanted = false;
    for (const n of this.ambientNodes) {
      try { n.stop?.(); } catch { /* not a source */ }
      try { n.disconnect(); } catch { /* already gone */ }
    }
    this.ambientNodes = [];
    this.ambientGain = null;
  }

  /** Stop every running voice and the ambient bed (leaving a session). */
  stopAll(): void {
    for (const v of [...this.voices]) v.stop();
    this.stopAmbient();
  }

  get state(): AudioState {
    return { volume: this._volume, muted: this._muted, unlocked: !!this.ctx, contextState: this.ctx?.state ?? 'none', activeVoices: this.voices.size, ambient: this.ambientNodes.length > 0 };
  }

  async dispose(): Promise<void> {
    this.stopAll();
    try { await this.ctx?.close(); } catch { /* ignore */ }
    this.ctx = null; this.master = null; this.noise = null;
  }
}
