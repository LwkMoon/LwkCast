import { COSMETIC_BY_ID, DEFAULT_SELECTION, type SelectionKind, type SpellRecord, type Stats } from '@/config/progression';
import { SPELL_IDS, type SpellId } from '@/config/spells';
import type { InputMode } from '@/input/types';
import { DIFFICULTIES, type Difficulty } from '@/config/balance';

export const PROGRESS_KEY = 'lwkcast:progress';
export const SETTINGS_KEY = 'lwkcast:settings';
export const LEGACY_KEY = 'lwkcast1';
export const SAVE_VERSION = 1;

/* ---------------- shapes ---------------- */
export interface ProgressSave {
  version: number;
  stats: Stats;
  spells: Record<SpellId, SpellRecord>;
  unlocked: string[];
  selected: Record<SelectionKind, string>;
  tutorialDone: boolean;
  migratedFrom?: 'lwkcast1';
}

export type QualityMode = 'auto' | 'high' | 'medium' | 'low';
export type MotionPref = 'system' | 'reduce' | 'full';

export interface CalibrationResult {
  completedAt: number;
  lighting: number; // 0..1
  handDistance: number; // 0..1 (fraction of frame the hand spans)
  pinchOpen: number;
  pinchClosed: number;
  stability: number; // 0..1
  /** Pinch threshold the calibration recommends (0..1 of hand size). */
  recommendedPinch: number;
}

export interface SettingsSave {
  version: number;
  inputMode: InputMode;
  difficulty: Difficulty;
  camera: {
    /** Small hand-skeleton panel in the corner (the camera image itself is never shown). */
    showSkeleton: boolean;
    sensitivity: number; // 0..1
    pinchThreshold: number; // 0..1 -> ratio of thumb-index distance to palm size
    smoothing: number; // 0..1
  };
  audio: { volume: number; muted: boolean };
  graphics: { quality: QualityMode; motion: MotionPref; showDiagnostics: boolean };
  developer: { enabled: boolean };
  calibration: CalibrationResult | null;
}

/* ---------------- defaults ---------------- */
export const defaultStats = (): Stats => ({ bestScore: 0, bestWave: 0, sessions: 0, kills: 0, bosses: 0, interrupts: 0, perfectCasts: 0, bestCombo: 0 });
export const defaultSpellRecord = (): SpellRecord => ({ casts: 0, bestAccuracy: 0, bestPower: 0, effectiveHits: 0 });
export const defaultSpells = (): Record<SpellId, SpellRecord> =>
  Object.fromEntries(SPELL_IDS.map((id) => [id, defaultSpellRecord()])) as Record<SpellId, SpellRecord>;

export const defaultProgress = (): ProgressSave => ({
  version: SAVE_VERSION,
  stats: defaultStats(),
  spells: defaultSpells(),
  unlocked: Object.values(COSMETIC_BY_ID).filter((c) => c.condition.kind === 'always').map((c) => c.id),
  selected: { ...DEFAULT_SELECTION },
  tutorialDone: false,
});

export const defaultSettings = (isTouchDevice = false): SettingsSave => ({
  version: SAVE_VERSION,
  inputMode: isTouchDevice ? 'touch' : 'mouse',
  difficulty: 'medium',
  camera: { showSkeleton: true, sensitivity: 0.5, pinchThreshold: 0.5, smoothing: 0.5 },
  audio: { volume: 0.7, muted: false },
  graphics: { quality: 'auto', motion: 'system', showDiagnostics: false },
  developer: { enabled: false },
  calibration: null,
});

/* ---------------- sanitisers: never throw, never trust ---------------- */
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const num = (v: unknown, fallback: number, min = -Infinity, max = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const int = (v: unknown, fallback: number, min = 0, max = 1e9): number => Math.round(num(v, fallback, min, max));
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
const oneOf = <T extends string>(v: unknown, opts: readonly T[], fallback: T): T => (typeof v === 'string' && (opts as readonly string[]).includes(v) ? (v as T) : fallback);

export function sanitizeProgress(raw: unknown): ProgressSave {
  const d = defaultProgress();
  if (!isObj(raw)) return d;
  const s = isObj(raw.stats) ? raw.stats : {};
  const stats: Stats = {
    bestScore: int(s.bestScore, 0), bestWave: int(s.bestWave, 0, 0, 10000), sessions: int(s.sessions, 0), kills: int(s.kills, 0),
    bosses: int(s.bosses, 0), interrupts: int(s.interrupts, 0), perfectCasts: int(s.perfectCasts, 0), bestCombo: int(s.bestCombo, 0, 0, 5),
  };
  const sp = isObj(raw.spells) ? raw.spells : {};
  const spells = defaultSpells();
  for (const id of SPELL_IDS) {
    const r = isObj(sp[id]) ? (sp[id] as Record<string, unknown>) : {};
    spells[id] = { casts: int(r.casts, 0), bestAccuracy: int(r.bestAccuracy, 0, 0, 100), bestPower: int(r.bestPower, 0), effectiveHits: int(r.effectiveHits, 0) };
  }
  const unlockedSet = new Set(d.unlocked);
  if (Array.isArray(raw.unlocked)) for (const id of raw.unlocked) if (typeof id === 'string' && COSMETIC_BY_ID[id]) unlockedSet.add(id);
  const selected = { ...d.selected };
  const sel = isObj(raw.selected) ? raw.selected : {};
  for (const kind of Object.keys(selected) as SelectionKind[]) {
    const id = sel[kind];
    if (typeof id === 'string' && COSMETIC_BY_ID[id]?.kind === kind && unlockedSet.has(id)) selected[kind] = id;
  }
  return {
    version: SAVE_VERSION, stats, spells, unlocked: [...unlockedSet], selected,
    tutorialDone: bool(raw.tutorialDone, false),
    ...(raw.migratedFrom === 'lwkcast1' ? { migratedFrom: 'lwkcast1' as const } : {}),
  };
}

export function sanitizeSettings(raw: unknown, touch = false): SettingsSave {
  const d = defaultSettings(touch);
  if (!isObj(raw)) return d;
  const c = isObj(raw.camera) ? raw.camera : {};
  const a = isObj(raw.audio) ? raw.audio : {};
  const g = isObj(raw.graphics) ? raw.graphics : {};
  const dev = isObj(raw.developer) ? raw.developer : {};
  let calibration: CalibrationResult | null = null;
  if (isObj(raw.calibration)) {
    const k = raw.calibration;
    calibration = {
      completedAt: num(k.completedAt, 0, 0), lighting: num(k.lighting, 0, 0, 1), handDistance: num(k.handDistance, 0, 0, 1),
      pinchOpen: num(k.pinchOpen, 0, 0, 5), pinchClosed: num(k.pinchClosed, 0, 0, 5), stability: num(k.stability, 0, 0, 1),
      recommendedPinch: num(k.recommendedPinch, 0.5, 0.1, 0.9),
    };
  }
  return {
    version: SAVE_VERSION,
    inputMode: oneOf(raw.inputMode, ['webcam', 'mouse', 'touch'] as const, d.inputMode),
    difficulty: oneOf(raw.difficulty, DIFFICULTIES, d.difficulty),
    camera: {
      showSkeleton: bool(c.showSkeleton, d.camera.showSkeleton), sensitivity: num(c.sensitivity, d.camera.sensitivity, 0, 1),
      pinchThreshold: num(c.pinchThreshold, d.camera.pinchThreshold, 0, 1), smoothing: num(c.smoothing, d.camera.smoothing, 0, 1),
    },
    audio: { volume: num(a.volume, d.audio.volume, 0, 1), muted: bool(a.muted, false) },
    graphics: {
      quality: oneOf(g.quality, ['auto', 'high', 'medium', 'low'] as const, 'auto'),
      motion: oneOf(g.motion, ['system', 'reduce', 'full'] as const, 'system'),
      showDiagnostics: bool(g.showDiagnostics, false),
    },
    developer: { enabled: bool(dev.enabled, false) },
    calibration,
  };
}
