import type { AudioEngine } from '@/audio/AudioEngine';
import { soundsForEvent } from '@/audio/gameAudio';
import { COSMETIC_BY_ID, type Cosmetic } from '@/config/progression';
import { SPELLS, SPELL_FOR_ELEMENT, type SpellId } from '@/config/spells';
import { DIFFICULTY, WARDEN, type Difficulty } from '@/config/balance';
import type { Stroke, StrokePoint } from '@/input/types';
import { StrokeRecognizer } from '@/recognizer/StrokeRecognizer';
import type { QualityGrade, RecognitionResult } from '@/recognizer/types';
import type { SaveManager } from '@/storage/SaveManager';
import { GameEngine } from './GameEngine';
import type { GameEvent, RejectReason, SessionSummary } from './types';

export type SessionMode = 'rift' | 'practice';
export type SessionPhase = 'idle' | 'playing' | 'paused' | 'over';

/** What the interface needs from a renderer; keeps the controller free of canvas code. */
export interface RendererPort {
  castCircle(spell: SpellId, stroke: readonly StrokePoint[], quality: number): void;
  fizzle(stroke: readonly StrokePoint[]): void;
  handleEvent(e: GameEvent): void;
  reset(): void;
}

export interface Banner { id: number; text: string; sub?: string; kind: 'wave' | 'boss' | 'clear' | 'info' }
export interface Feedback { id: number; text: string; kind: 'good' | 'warn' | 'bad' }
export interface AttemptView { status: RecognitionResult['status']; spell?: SpellId; bestGuess?: SpellId; quality: number; grade: QualityGrade; confidence: number; reason?: string; matchedTarget?: boolean }

export interface Results { summary: SessionSummary; newRecordScore: boolean; newRecordWave: boolean; unlocked: Cosmetic[]; bestScore: number; bestWave: number; abandoned: boolean }

export interface HudState {
  mode: SessionMode | null;
  phase: SessionPhase;
  difficulty: Difficulty;
  score: number; wave: number; ward: number;
  mana: number; manaMax: number;
  combo: number; comboRemaining: number;
  recovery: number;
  intermission: number;
  boss: { hp: number; max: number; name: string; sealPct: number; sealSpell: SpellId | null; opening: boolean } | null;
  tutorial: boolean;
  banner: Banner | null;
  feedback: Feedback | null;
  attempt: AttemptView | null;
  /** Practice only. */
  practice: { target: SpellId; guide: boolean; attempts: number; matches: number } | null;
  results: Results | null;
  /** Text shown while input (e.g. the camera) is starting; null when idle. */
  loading: string | null;
  bestScore: number;
  toasts: Array<{ id: number; text: string }>;
}

export interface SessionDeps {
  save: SaveManager;
  audio: AudioEngine;
  recognizer: StrokeRecognizer;
  renderer: () => RendererPort | null;
  getAspect: () => number;
  now?: () => number;
}

const REJECT_TEXT: Record<RejectReason, string> = {
  inactive: '', 'no-mana': 'Not enough mana', recovering: 'Recovering…', 'no-target': 'Nothing to target', 'invalid-spell': 'Unknown glyph',
};

const centroid = (pts: readonly StrokePoint[]): { x: number; y: number } => {
  let x = 0, y = 0;
  for (const p of pts) { x += p.x; y += p.y; }
  return { x: x / pts.length, y: y / pts.length };
};

/**
 * Wires one play session together: input strokes → recognizer → engine, engine events → audio / renderer / save.
 * React only ever sees `getHud()`, a snapshot refreshed at ~10 Hz and on notable events: never per frame.
 */
export class SessionController {
  engine: GameEngine | null = null;
  private mode: SessionMode | null = null;
  private phase: SessionPhase = 'idle';
  private unsubEngine: (() => void) | null = null;
  private listeners = new Set<() => void>();
  private hud: HudState;
  private idSeq = 0;
  private banner: Banner | null = null;
  private feedback: Feedback | null = null;
  private toasts: Array<{ id: number; text: string }> = [];
  private attempt: AttemptView | null = null;
  private results: Results | null = null;
  private recorded = false;
  private lastHudAt = 0;
  private practice = { target: 'cinder' as SpellId, guide: true, attempts: 0, matches: 0 };
  private lastStroke: Stroke | null = null;
  private lastResult: RecognitionResult | null = null;
  private tutorialRun = false;
  private loadingText: string | null = null;
  private strictness = new Map<Difficulty, StrokeRecognizer>();

  constructor(private deps: SessionDeps) { this.hud = this.build(); }

  /* ---------- subscription (useSyncExternalStore-friendly) ---------- */
  subscribe = (cb: () => void): (() => void) => { this.listeners.add(cb); return () => this.listeners.delete(cb); };
  getHud = (): HudState => this.hud;
  private publish(): void { this.hud = this.build(); for (const l of this.listeners) l(); }
  private now(): number { return (this.deps.now ?? (() => performance.now()))(); }

  get currentMode(): SessionMode | null { return this.mode; }
  get currentPhase(): SessionPhase { return this.phase; }
  get lastRecognition(): RecognitionResult | null { return this.lastResult; }
  get lastStrokeCaptured(): Stroke | null { return this.lastStroke; }
  getPracticeTarget(): SpellId { return this.practice.target; }
  getGhost(): SpellId | null { return this.mode === 'practice' && this.practice.guide ? this.practice.target : null; }

  /** The chosen difficulty (a Rift run keeps the one it started with). */
  private get difficulty(): Difficulty { return this.engine?.difficulty ?? this.deps.save.getSettings().difficulty ?? 'medium'; }

  /** Medium uses the shared recognizer as is; easy and hard use the same templates with looser or stricter cut-offs. */
  private recognizerFor(d: Difficulty): StrokeRecognizer {
    if (d === 'medium') return this.deps.recognizer;
    let r = this.strictness.get(d);
    if (!r) { r = new StrokeRecognizer({ ...this.deps.recognizer.config, ...DIFFICULTY[d].recognizer }); this.strictness.set(d, r); }
    return r;
  }

  /* ---------- lifecycle ---------- */
  startRift(opts: { seed?: number } = {}): void {
    this.teardown();
    this.mode = 'rift';
    this.tutorialRun = !this.deps.save.getProgress().tutorialDone;
    const engine = new GameEngine({ aspect: this.deps.getAspect(), tutorial: this.tutorialRun, difficulty: this.deps.save.getSettings().difficulty ?? 'medium', ...(opts.seed !== undefined ? { seed: opts.seed } : {}) });
    this.engine = engine;
    this.unsubEngine = engine.on((e) => this.onEngineEvent(e));
    this.recorded = false; this.results = null; this.attempt = null; this.banner = null; this.feedback = null; // toasts are kept: a camera-fallback notice may have been posted just before the session started
    this.deps.renderer()?.reset();
    engine.start();
    this.phase = 'playing';
    this.deps.audio.startAmbient();
    this.publish();
  }

  startPractice(target: SpellId = this.practice.target): void {
    this.teardown();
    this.mode = 'practice';
    this.practice = { target, guide: true, attempts: 0, matches: 0 };
    this.attempt = null; this.results = null; this.banner = null; this.feedback = null;
    this.deps.renderer()?.reset();
    this.phase = 'playing';
    this.publish();
  }

  pause(): void {
    if (this.phase !== 'playing' || this.mode !== 'rift') return;
    this.engine?.pause();
    this.phase = 'paused';
    this.publish();
  }
  resume(): void {
    if (this.phase !== 'paused') return;
    this.engine?.resume();
    this.phase = 'playing';
    this.publish();
  }
  togglePause(): void { if (this.phase === 'playing') this.pause(); else if (this.phase === 'paused') this.resume(); }

  restart(): void { if (this.mode === 'practice') this.startPractice(this.practice.target); else this.startRift(); }

  /** Leave the session (menu, route change). A Rift session in progress is recorded once, so progress is never lost. */
  leave(): void {
    if (this.mode === 'rift' && this.engine && !this.recorded && this.engine.stats.casts > 0) this.finish(this.engine.getSummary(), true);
    this.teardown();
    this.publish();
  }

  private teardown(): void {
    this.unsubEngine?.(); this.unsubEngine = null;
    this.engine = null;
    this.deps.audio.stopAll();
    this.phase = 'idle';
    this.mode = null;
    this.deps.renderer()?.reset();
  }

  /** The browser tab went to the background: freeze the simulation so it cannot be unfair. */
  onVisibilityChange(hidden: boolean): void {
    this.deps.audio.setVisible(!hidden);
    if (hidden) this.pause();
  }

  /* ---------- the stroke → spell pipeline ---------- */
  submitStroke(stroke: Stroke): RecognitionResult | null {
    if (this.phase !== 'playing' || !this.mode) return null;
    this.lastStroke = stroke;
    const rec = this.recognizerFor(this.difficulty).recognize(stroke);
    this.lastResult = rec;
    const view: AttemptView = { status: rec.status, ...(rec.spell ? { spell: rec.spell } : {}), ...(rec.bestGuess ? { bestGuess: rec.bestGuess } : {}), quality: rec.quality, grade: rec.grade, confidence: rec.confidence, ...(rec.reason ? { reason: rec.reason } : {}) };
    const renderer = this.deps.renderer();

    if (this.mode === 'practice') {
      this.practice.attempts += 1;
      if (rec.status === 'recognized' && rec.spell) {
        view.matchedTarget = rec.spell === this.practice.target;
        if (view.matchedTarget) this.practice.matches += 1;
        renderer?.castCircle(rec.spell, stroke.points, rec.quality);
        this.deps.audio.play(`cast-${rec.spell}` as never, { pitch: 0.92 + (rec.quality / 100) * 0.2 });
      } else renderer?.fizzle(stroke.points);
      this.attempt = view;
      this.publish();
      return rec;
    }

    // Rift Defense
    const engine = this.engine;
    if (!engine) return rec;
    if (rec.status !== 'recognized' || !rec.spell) {
      renderer?.fizzle(stroke.points);
      this.setFeedback(rec.status === 'ambiguous' ? 'Unclear glyph: draw it more deliberately' : rec.status === 'too-short' ? 'Draw a bigger glyph' : 'Not a glyph. Try again', 'warn');
      this.attempt = view;
      this.publish();
      return rec;
    }
    const c = centroid(stroke.points);
    const out = engine.cast({ spell: rec.spell, quality: rec.quality, aim: c });
    if (out.accepted) renderer?.castCircle(rec.spell, stroke.points, rec.quality);
    else renderer?.fizzle(stroke.points);
    if (!out.accepted && REJECT_TEXT[out.reason]) this.setFeedback(REJECT_TEXT[out.reason], 'bad');
    else if (out.accepted) this.setFeedback(`${SPELLS[rec.spell].name} · ${rec.grade} ${rec.quality}%`, rec.quality >= 85 ? 'good' : 'warn');
    this.attempt = view;
    this.publish();
    return rec;
  }

  /* ---------- practice controls ---------- */
  setPracticeTarget(s: SpellId): void { this.practice.target = s; this.attempt = null; this.publish(); }
  togglePracticeGuide(): void { this.practice.guide = !this.practice.guide; this.publish(); }
  clearAttempt(): void { this.attempt = null; this.deps.renderer()?.reset(); this.publish(); }

  /** Developer tool: the last stroke as a labelled JSON sample for the recognizer dataset. */
  exportSample(label: SpellId): string | null {
    if (!this.lastStroke) return null;
    return JSON.stringify({ label, source: this.lastStroke.source, viewport: this.lastStroke.viewport, points: this.lastStroke.points.map((p) => ({ x: +p.x.toFixed(5), y: +p.y.toFixed(5), t: Math.round(p.t) })) });
  }

  /* ---------- engine events ---------- */
  private onEngineEvent(e: GameEvent): void {
    const { audio, save } = this.deps;
    for (const cue of soundsForEvent(e)) audio.play(cue.id, cue.pitch !== undefined ? { pitch: cue.pitch } : {});
    this.deps.renderer()?.handleEvent(e);

    switch (e.type) {
      case 'cast': {
        const fresh = save.recordCast({ spell: e.spell, accuracy: e.quality });
        this.toastUnlocks(fresh);
        if (this.tutorialRun) { save.markTutorialDone(); this.tutorialRun = false; }
        break;
      }
      case 'hit': if (!e.shielded && e.damage > 0) save.recordHit(e.spell, e.damage, e.effectiveness === 'effective'); break;
      case 'wave-start': this.banner = { id: ++this.idSeq, text: e.boss ? 'THE WARDEN' : `WAVE ${e.wave}`, ...(e.boss ? { sub: 'Break its seal. Silence its barrage.' } : this.waveHint(e.wave)), kind: e.boss ? 'boss' : 'wave' }; audio.setAmbientIntensity(e.boss ? 1 : Math.min(0.6, e.wave * 0.06)); this.publish(); break;
      case 'wave-clear': this.banner = { id: ++this.idSeq, text: 'WAVE CLEARED', ...(e.bonus ? { sub: `+${e.bonus} bonus` } : {}), kind: 'clear' }; this.publish(); break;
      case 'boss-defeated': this.banner = { id: ++this.idSeq, text: 'WARDEN DEFEATED', sub: `+${e.points}`, kind: 'clear' }; audio.setAmbientIntensity(0.3); this.publish(); break;
      case 'game-over': this.finish(e.summary, false); break;
      case 'combo': case 'ward-hit': case 'enemy-defeated': break;
      default: break;
    }
  }

  private waveHint(wave: number): { sub?: string } {
    const hints: Record<number, string> = { 2: 'Ravagers are fast. Gale and Arcflash keep up.', 4: 'Channelers charge hostile spells. Null silences them.', 7: 'Bulwarks hide behind wards. Stoneward shatters them.' };
    const h = hints[wave];
    return h ? { sub: h } : {};
  }

  private finish(summary: SessionSummary, abandoned: boolean): void {
    if (this.recorded) return;
    this.recorded = true;
    const rec = this.deps.save.recordSession({ score: summary.score, wave: summary.wave, kills: summary.kills, bosses: summary.bosses, interrupts: summary.interrupts, perfectCasts: 0, bestCombo: summary.bestCombo });
    this.toastUnlocks(rec.unlocked);
    const p = this.deps.save.getProgress();
    this.results = { summary, newRecordScore: rec.newRecordScore, newRecordWave: rec.newRecordWave, unlocked: rec.unlocked, bestScore: p.stats.bestScore, bestWave: p.stats.bestWave, abandoned };
    if (!abandoned) { this.phase = 'over'; this.deps.audio.stopAmbient(); }
    this.publish();
  }

  private toastUnlocks(list: Cosmetic[]): void {
    for (const c of list) {
      if (c.id === 'trail-astral') continue;
      this.toasts = [...this.toasts, { id: ++this.idSeq, text: `Unlocked: ${COSMETIC_BY_ID[c.id]?.name ?? c.name}` }].slice(-3);
      this.deps.audio.play('unlock');
    }
    if (list.length) this.publish();
  }

  /** Mark input start-up in progress (camera permission / model load) so the interface can say so. */
  setLoading(text: string | null): void { this.loadingText = text; this.publish(); }

  /** Show a short notice (e.g. the camera fell back to mouse). */
  notify(text: string): void { this.toasts = [...this.toasts, { id: ++this.idSeq, text }].slice(-3); this.publish(); }

  dismissToast(id: number): void { this.toasts = this.toasts.filter((t) => t.id !== id); this.publish(); }
  private setFeedback(text: string, kind: Feedback['kind']): void { this.feedback = { id: ++this.idSeq, text, kind }; }

  /** Called by the loop each frame; refreshes the HUD snapshot ~10×/s. Cheap when nothing changed. */
  tick(): void {
    const t = this.now();
    if (t - this.lastHudAt < 100) return;
    this.lastHudAt = t;
    if (this.phase === 'playing' && this.mode === 'rift') this.publish();
  }

  /* ---------- HUD snapshot ---------- */
  private build(): HudState {
    const g = this.engine;
    const boss = g?.enemies.find((e) => e.kind === 'warden' && !e.dead);
    const maxSeal = boss?.boss ? WARDEN.sealHp * (1 + 0.3 * (boss.boss.tier - 1)) : 1;
    return {
      mode: this.mode, phase: this.phase, difficulty: this.difficulty,
      score: g?.scoring.score ?? 0, wave: g?.wave ?? 0, ward: g?.ward ?? 3,
      mana: g?.mana.value ?? 100, manaMax: g?.mana.max ?? 100,
      combo: g?.combo.multiplier ?? 1, comboRemaining: g && g.combo.chain > 0 ? g.combo.remaining(g.time) / 4 : 0,
      recovery: g ? Math.min(1, g.recoveryRemaining / 0.45) : 0,
      intermission: g?.waves.intermissionRemaining ?? 0,
      boss: boss ? { hp: boss.hp, max: boss.maxHp, name: 'The Warden', sealPct: boss.boss && boss.boss.sealHp > 0 ? boss.boss.sealHp / maxSeal : 0, sealSpell: boss.boss && boss.boss.sealHp > 0 && boss.boss.sealElement ? SPELL_FOR_ELEMENT[boss.boss.sealElement] : null, opening: (boss.boss?.openingTimer ?? 0) > 0 } : null,
      tutorial: this.tutorialRun && (g?.wave ?? 0) <= 1,
      banner: this.banner, feedback: this.feedback, attempt: this.attempt,
      practice: this.mode === 'practice' ? { ...this.practice } : null,
      results: this.results, loading: this.loadingText, bestScore: this.deps.save.getProgress().stats.bestScore, toasts: this.toasts,
    };
  }
}
