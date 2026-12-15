import { DIFFICULTY, MANA, WARD_MAX, type Difficulty, type DifficultyProfile, type EnemyKind } from '@/config/balance';
import { DAMAGE_ELEMENTS, type DamageElement } from '@/config/spells';
import { ComboSystem } from './ComboSystem';
import { updateEnemies, updateHostiles } from './EnemyManager';
import { createEnemy } from './entities/enemies';
import { ManaSystem } from './ManaSystem';
import { ScoringSystem } from './ScoringSystem';
import type { SessionStats, Sim } from './sim';
import { castSpell, updateBolts, type SpellState } from './SpellManager';
import { WaveManager } from './WaveManager';
import type { Bolt, CastOutcome, CastRequest, Enemy, GameEvent, GameStatus, HostileProjectile, SessionSummary } from './types';

/** Fixed simulation step: gameplay never depends on render frame rate. */
export const STEP = 1 / 60;
const MAX_FRAME = 0.1; // clamp long frames (tab switches, breakpoints)
const MAX_STEPS_PER_UPDATE = 8;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface EngineOptions {
  seed?: number;
  /** Arena width ÷ height. */
  aspect?: number;
  /** First-run guided session: wave 1 is a single fire-weak Hollow. */
  tutorial?: boolean;
  /** Defaults to medium. */
  difficulty?: Difficulty;
}

type Listener = (e: GameEvent) => void;

/**
 * Rift Defense simulation. Knows nothing about canvas, React or audio: it advances state in fixed steps,
 * accepts cast requests, and reports what happened as events.
 */
export class GameEngine implements Sim {
  status: GameStatus = 'idle';
  time = 0;
  aspect: number;
  rng: () => number;
  wave = 0;
  ward = WARD_MAX;
  enemies: Enemy[] = [];
  hostiles: HostileProjectile[] = [];
  bolts: Bolt[] = [];
  mana: ManaSystem;
  combo = new ComboSystem();
  scoring: ScoringSystem;
  readonly difficulty: Difficulty;
  readonly mods: DifficultyProfile;
  stats: SessionStats = { kills: 0, bosses: 0, interrupts: 0, perfectCasts: 0, casts: 0, accuracySum: 0 };
  waves: WaveManager;
  readonly spellState: SpellState = { recoveryUntil: 0 };

  private id = 0;
  private acc = 0;
  private listeners = new Set<Listener>();
  private bag: DamageElement[] = [];
  private lastWeakness: DamageElement | null = null;
  private summary: SessionSummary | null = null;
  readonly tutorial: boolean;

  constructor(opts: EngineOptions = {}) {
    this.rng = mulberry32(opts.seed ?? (Date.now() & 0xffffffff));
    this.aspect = opts.aspect ?? 16 / 9;
    this.tutorial = !!opts.tutorial;
    this.difficulty = opts.difficulty ?? 'medium';
    this.mods = DIFFICULTY[this.difficulty];
    this.mana = new ManaSystem(MANA.max, MANA.regenPerSecond * this.mods.manaRegen);
    this.scoring = new ScoringSystem(this.mods.score);
    this.waves = new WaveManager(this.tutorial);
  }

  /* ---------- Sim ---------- */
  emit(e: GameEvent): void { for (const l of this.listeners) l(e); }
  nextId(): number { return ++this.id; }

  hitWard(source: EnemyKind | 'projectile'): void {
    if (this.status !== 'running') return;
    this.ward = Math.max(0, this.ward - 1);
    this.combo.reset();
    this.emit({ type: 'ward-hit', remaining: this.ward, source });
    if (this.ward === 0) this.end();
  }

  /** Weaknesses come from a shuffled bag so the same element never streaks. */
  nextWeakness(): DamageElement {
    if (this.bag.length === 0) {
      this.bag = [...DAMAGE_ELEMENTS];
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j]!, this.bag[i]!]; }
      if (this.bag[this.bag.length - 1] === this.lastWeakness && this.bag.length > 1) this.bag.unshift(this.bag.pop()!);
    }
    const w = this.bag.pop()!;
    this.lastWeakness = w;
    return w;
  }

  spawn(kind: EnemyKind, x: number, opts: { weakness?: DamageElement; tier?: number } = {}): Enemy {
    const guided = this.tutorial && this.wave <= 1; // the guided first Hollow is always fire-weak: the hint says "draw a triangle"
    const e = createEnemy({ id: this.nextId(), kind, x, weakness: opts.weakness ?? (guided ? 'fire' : this.nextWeakness()), wave: Math.max(1, this.wave), time: this.time, tier: opts.tier, hpMultiplier: this.mods.enemyHp });
    this.enemies.push(e);
    this.emit({ type: 'enemy-spawn', enemyId: e.id, kind });
    if (e.boss) this.emit({ type: 'boss-intro', enemyId: e.id, tier: e.boss.tier });
    return e;
  }

  /* ---------- lifecycle ---------- */
  on(l: Listener): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }

  start(): void {
    if (this.status === 'running') return;
    this.status = 'running';
  }
  pause(): void { if (this.status === 'running') this.status = 'paused'; }
  resume(): void { if (this.status === 'paused') { this.status = 'running'; this.acc = 0; } }
  get isActive(): boolean { return this.status === 'running'; }

  setAspect(aspect: number): void { if (Number.isFinite(aspect) && aspect > 0.2 && aspect < 6) this.aspect = aspect; }

  private end(): void {
    if (this.status === 'over') return;
    this.status = 'over';
    this.summary = this.buildSummary();
    this.emit({ type: 'game-over', summary: this.summary });
  }

  getSummary(): SessionSummary { return this.summary ?? this.buildSummary(); }

  private buildSummary(): SessionSummary {
    const s = this.stats;
    return {
      score: this.scoring.score, wave: this.wave, kills: s.kills, bosses: s.bosses, interrupts: s.interrupts, perfectCasts: s.perfectCasts, casts: s.casts,
      bestCombo: this.combo.best, duration: this.time, accuracyAverage: s.casts ? Math.round(s.accuracySum / s.casts) : 0,
    };
  }

  /* ---------- casting ---------- */
  cast(req: CastRequest): CastOutcome { return castSpell(this, this.spellState, req, this.status === 'running'); }

  get recoveryRemaining(): number { return Math.max(0, this.spellState.recoveryUntil - this.time); }

  /* ---------- stepping ---------- */
  /** Advance by a render-frame delta. Does nothing unless running, so pausing genuinely freezes the world. */
  update(frameDt: number): void {
    if (this.status !== 'running') return;
    this.acc += Math.min(Math.max(frameDt, 0), MAX_FRAME);
    let steps = 0;
    while (this.acc >= STEP && steps < MAX_STEPS_PER_UPDATE && this.status === 'running') {
      this.step(STEP);
      this.acc -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS_PER_UPDATE) this.acc = 0;
  }

  step(dt: number): void {
    if (this.status !== 'running') return;
    this.time += dt;
    this.mana.update(dt);
    if (this.combo.update(this.time)) this.emit({ type: 'combo-reset' });
    this.waves.update(this, dt);
    updateEnemies(this, dt);
    updateHostiles(this, dt);
    updateBolts(this, dt);
    // Remove the dead; the defeat event already told the renderer to animate them.
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
  }
}

