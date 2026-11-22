import { COSMETIC_BY_ID, newlyUnlocked, type Cosmetic, type ProgressSnapshot, type SelectionKind } from '@/config/progression';
import { SPELL_IDS, type SpellId } from '@/config/spells';
import {
  LEGACY_KEY, PROGRESS_KEY, SETTINGS_KEY, defaultProgress, defaultSettings, sanitizeProgress, sanitizeSettings,
  type ProgressSave, type SettingsSave,
} from './schemas';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Real localStorage if it genuinely works (private mode / blocked storage throws), otherwise null. */
export function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const probe = '__lwkcast_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

export class MemoryStorage implements StorageLike {
  private m = new Map<string, string>();
  getItem(k: string): string | null { return this.m.get(k) ?? null; }
  setItem(k: string, v: string): void { this.m.set(k, v); }
  removeItem(k: string): void { this.m.delete(k); }
}

const LEGACY_TRAIL_IDS = ['trail-astral', 'trail-gilded', 'trail-tidal', 'trail-ember', 'trail-rift'];

/**
 * Convert a v0.2 prototype `lwkcast1` save into the current versioned progress format.
 * Legacy shape: { v, b: bestScore, w: bestWave, tr: trailIndex, tut, cal, sp: [{ c: casts, b: bestAccuracy, p: bestPower }] }
 */
export function migrateLegacy(raw: unknown): ProgressSave | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const looksLegacy = 'sp' in o || 'b' in o || 'w' in o || 'tr' in o;
  if (!looksLegacy) return null;
  const p = defaultProgress();
  const n = (v: unknown, max = 1e9) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0);
  p.stats.bestScore = n(o.b);
  p.stats.bestWave = n(o.w, 10000);
  p.tutorialDone = o.tut === 1 || o.tut === true;
  if (Array.isArray(o.sp)) {
    SPELL_IDS.forEach((id, i) => {
      const r = o.sp && (o.sp as unknown[])[i];
      if (typeof r === 'object' && r !== null) {
        const rr = r as Record<string, unknown>;
        p.spells[id] = { casts: n(rr.c), bestAccuracy: n(rr.b, 100), bestPower: n(rr.p), effectiveHits: 0 };
      }
    });
  }
  p.migratedFrom = 'lwkcast1';
  // Unlock everything the migrated numbers earn, then restore the player's chosen trail if it is now unlocked.
  const unlocked = new Set(p.unlocked);
  for (const c of newlyUnlocked(p, unlocked)) unlocked.add(c.id);
  p.unlocked = [...unlocked];
  const trailId = LEGACY_TRAIL_IDS[n(o.tr, 4)];
  if (trailId && unlocked.has(trailId)) p.selected.trail = trailId;
  return p;
}

export interface SaveStatus {
  /** False when localStorage is unavailable: progress lasts only for this tab. */
  persistent: boolean;
  /** True when corrupted data was found and replaced with defaults (the raw text is kept under a backup key). */
  recovered: boolean;
  /** True when a legacy v0.2 (`lwkcast1`) save was imported on this load. */
  migrated: boolean;
  lastError: string | null;
}

export interface CastRecord { spell: SpellId; accuracy: number; /** Legacy convenience: prefer recordHit, which knows the real damage. */ power?: number; effective?: boolean }
export interface SessionRecord { score: number; wave: number; kills: number; bosses: number; interrupts: number; perfectCasts: number; bestCombo: number }

type Listener = () => void;

export class SaveManager {
  private storage: StorageLike;
  private progress: ProgressSave;
  private settings: SettingsSave;
  private listeners = new Set<Listener>();
  private rev = 0;
  readonly status: SaveStatus;

  constructor(storage: StorageLike | null | undefined = getBrowserStorage(), opts: { touch?: boolean } = {}) {
    this.status = { persistent: !!storage, recovered: false, migrated: false, lastError: null };
    this.storage = storage ?? new MemoryStorage();
    this.settings = this.loadSettings(opts.touch ?? false);
    this.progress = this.loadProgress();
  }

  /* ---------- loading ---------- */
  private readJson(key: string): { ok: true; value: unknown } | { ok: false; raw: string } | null {
    let raw: string | null;
    try { raw = this.storage.getItem(key); } catch (e) { this.status.lastError = String(e); return null; }
    if (raw === null) return null;
    try { return { ok: true, value: JSON.parse(raw) }; } catch { return { ok: false, raw }; }
  }

  private backupCorrupt(key: string, raw: string): void {
    this.status.recovered = true;
    try { this.storage.setItem(`${key}:corrupt`, raw.slice(0, 20000)); } catch { /* storage full: drop the backup */ }
  }

  private loadSettings(touch: boolean): SettingsSave {
    const r = this.readJson(SETTINGS_KEY);
    if (!r) return defaultSettings(touch);
    if (!r.ok) { this.backupCorrupt(SETTINGS_KEY, r.raw); return defaultSettings(touch); }
    return sanitizeSettings(r.value, touch);
  }

  private loadProgress(): ProgressSave {
    const r = this.readJson(PROGRESS_KEY);
    if (r) {
      if (!r.ok) { this.backupCorrupt(PROGRESS_KEY, r.raw); return defaultProgress(); }
      const p = sanitizeProgress(r.value);
      this.applyUnlocks(p);
      return p;
    }
    // No versioned save yet: import a legacy v0.2 (`lwkcast1`) save if one exists. The legacy key is left in place.
    const legacy = this.readJson(LEGACY_KEY);
    if (legacy && legacy.ok) {
      const migrated = migrateLegacy(legacy.value);
      if (migrated) {
        this.status.migrated = true;
        this.progress = migrated;
        this.persistProgress();
        return migrated;
      }
    }
    if (legacy && !legacy.ok) this.backupCorrupt(LEGACY_KEY, legacy.raw);
    return defaultProgress();
  }

  /* ---------- reading ---------- */
  getProgress(): Readonly<ProgressSave> { return this.progress; }
  getSettings(): Readonly<SettingsSave> { return this.settings; }
  snapshot(): ProgressSnapshot { return { stats: this.progress.stats, spells: this.progress.spells }; }
  isUnlocked(id: string): boolean { return this.progress.unlocked.includes(id); }

  /** Arrow property: React's useSyncExternalStore receives it detached from the instance. */
  subscribe = (fn: Listener): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  /** Bumps on every change; a stable snapshot for useSyncExternalStore (progress is mutated in place). */
  get revision(): number { return this.rev; }
  private emit(): void { this.rev++; for (const l of this.listeners) l(); }

  /* ---------- writing ---------- */
  private write(key: string, value: unknown): void {
    try { this.storage.setItem(key, JSON.stringify(value)); this.status.lastError = null; }
    catch (e) { this.status.lastError = String(e); this.status.persistent = false; }
  }
  private persistProgress(): void { this.write(PROGRESS_KEY, this.progress); }
  private persistSettings(): void { this.write(SETTINGS_KEY, this.settings); }

  updateSettings(patch: (s: SettingsSave) => void): Readonly<SettingsSave> {
    const next = structuredClone(this.settings);
    patch(next);
    this.settings = sanitizeSettings(next);
    this.persistSettings();
    this.emit();
    return this.settings;
  }

  private applyUnlocks(p: ProgressSave): Cosmetic[] {
    const have = new Set(p.unlocked);
    const fresh = newlyUnlocked({ stats: p.stats, spells: p.spells }, have);
    for (const c of fresh) have.add(c.id);
    p.unlocked = [...have];
    return fresh;
  }

  /** Record one validated, successful in-game cast. Returns cosmetics newly unlocked by it. */
  recordCast(c: CastRecord): Cosmetic[] {
    const r = this.progress.spells[c.spell];
    r.casts += 1;
    r.bestAccuracy = Math.max(r.bestAccuracy, Math.round(c.accuracy));
    if (c.power !== undefined) r.bestPower = Math.max(r.bestPower, Math.round(c.power));
    if (c.effective) r.effectiveHits += 1;
    if (c.accuracy >= 95) this.progress.stats.perfectCasts += 1;
    const fresh = this.applyUnlocks(this.progress);
    this.persistProgress();
    this.emit();
    return fresh;
  }

  /** Record one landed hit: best single-hit damage and weakness hits. Does NOT count a cast (that happens once, at cast time). */
  recordHit(spell: SpellId, damage: number, effective: boolean): void {
    const r = this.progress.spells[spell];
    if (Number.isFinite(damage)) r.bestPower = Math.max(r.bestPower, Math.round(damage));
    if (effective) r.effectiveHits += 1;
    this.persistProgress();
    this.emit();
  }

  /** Record the end of a Rift Defense session. Practice never calls this. */
  recordSession(s: SessionRecord): { newRecordScore: boolean; newRecordWave: boolean; unlocked: Cosmetic[] } {
    const st = this.progress.stats;
    const newRecordScore = s.score > st.bestScore;
    const newRecordWave = s.wave > st.bestWave;
    st.sessions += 1;
    st.bestScore = Math.max(st.bestScore, s.score);
    st.bestWave = Math.max(st.bestWave, s.wave);
    st.kills += s.kills;
    st.bosses += s.bosses;
    st.interrupts += s.interrupts;
    st.bestCombo = Math.max(st.bestCombo, s.bestCombo);
    const unlocked = this.applyUnlocks(this.progress);
    this.persistProgress();
    this.emit();
    return { newRecordScore, newRecordWave, unlocked };
  }

  markTutorialDone(): void {
    if (this.progress.tutorialDone) return;
    this.progress.tutorialDone = true;
    this.persistProgress();
    this.emit();
  }

  select(kind: SelectionKind, id: string): boolean {
    const c = COSMETIC_BY_ID[id];
    if (!c || c.kind !== kind || !this.isUnlocked(id)) return false;
    this.progress.selected[kind] = id;
    this.persistProgress();
    this.emit();
    return true;
  }

  /** Explicit reset: removes progress and the legacy key so an old save cannot resurrect itself. Settings are kept. */
  resetProgress(): void {
    this.progress = defaultProgress();
    try { this.storage.removeItem(PROGRESS_KEY); this.storage.removeItem(`${PROGRESS_KEY}:corrupt`); this.storage.removeItem(LEGACY_KEY); } catch (e) { this.status.lastError = String(e); }
    this.persistProgress();
    this.emit();
  }

  resetAll(): void {
    this.settings = defaultSettings();
    try { this.storage.removeItem(SETTINGS_KEY); this.storage.removeItem(`${SETTINGS_KEY}:corrupt`); } catch (e) { this.status.lastError = String(e); }
    this.resetProgress();
  }
}
