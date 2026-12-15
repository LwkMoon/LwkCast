import { describe, expect, it } from 'vitest';
import { masteryRank, newlyUnlocked, nextMastery, totalCasts } from '@/config/progression';
import { MemoryStorage, SaveManager, migrateLegacy, type StorageLike } from '@/storage/SaveManager';
import { LEGACY_KEY, PROGRESS_KEY, SETTINGS_KEY, defaultProgress, sanitizeProgress, sanitizeSettings } from '@/storage/schemas';

const LEGACY = { v: 2, b: 4210, w: 7, tr: 2, tut: 1, cal: 1, sp: [{ c: 40, b: 91, p: 72 }, { c: 30, b: 80, p: 50 }, { c: 20, b: 70, p: 40 }, { c: 10, b: 66, p: 90 }, { c: 5, b: 60, p: 100 }, { c: 0, b: 0, p: 0 }] };

class ThrowingStorage implements StorageLike {
  getItem(): string | null { throw new Error('SecurityError'); }
  setItem(): void { throw new Error('QuotaExceededError'); }
  removeItem(): void { throw new Error('SecurityError'); }
}

describe('save: fresh', () => {
  it('starts with defaults, spells all present, nothing recovered or migrated', () => {
    const m = new SaveManager(new MemoryStorage());
    expect(m.getProgress().stats.bestScore).toBe(0);
    expect(Object.keys(m.getProgress().spells)).toHaveLength(6);
    expect(m.status).toMatchObject({ persistent: true, recovered: false, migrated: false });
    expect(m.isUnlocked('trail-astral')).toBe(true);
    expect(m.isUnlocked('trail-gilded')).toBe(false);
  });
  it('chooses touch as the default input mode on touch devices', () => {
    expect(new SaveManager(new MemoryStorage(), { touch: true }).getSettings().inputMode).toBe('touch');
    expect(new SaveManager(new MemoryStorage(), { touch: false }).getSettings().inputMode).toBe('mouse');
  });
});

describe('save: migration from the v0.2 prototype (lwkcast1)', () => {
  it('imports scores, spell stats and tutorial flag from lwkcast1', () => {
    const s = new MemoryStorage(); s.setItem(LEGACY_KEY, JSON.stringify(LEGACY));
    const m = new SaveManager(s);
    const p = m.getProgress();
    expect(m.status.migrated).toBe(true);
    expect(p.stats.bestScore).toBe(4210); expect(p.stats.bestWave).toBe(7); expect(p.tutorialDone).toBe(true);
    expect(p.spells.cinder).toMatchObject({ casts: 40, bestAccuracy: 91, bestPower: 72 });
    expect(p.spells.null.casts).toBe(0);
    expect(totalCasts({ stats: p.stats, spells: p.spells })).toBe(105);
  });
  it('re-grants every trail the old casts had earned and restores the selected trail', () => {
    const s = new MemoryStorage(); s.setItem(LEGACY_KEY, JSON.stringify(LEGACY));
    const m = new SaveManager(s);
    expect(m.isUnlocked('trail-gilded')).toBe(true); // 30 casts
    expect(m.isUnlocked('trail-tidal')).toBe(true); // 100 casts
    expect(m.isUnlocked('trail-ember')).toBe(false); // 250
    expect(m.getProgress().selected.trail).toBe('trail-tidal'); // tr: 2
  });
  it('persists under the new key, keeps the legacy key, and does not migrate twice', () => {
    const s = new MemoryStorage(); s.setItem(LEGACY_KEY, JSON.stringify(LEGACY));
    new SaveManager(s);
    expect(s.getItem(PROGRESS_KEY)).not.toBeNull();
    expect(s.getItem(LEGACY_KEY)).not.toBeNull();
    s.setItem(LEGACY_KEY, JSON.stringify({ ...LEGACY, b: 1 })); // a stale legacy key must not overwrite newer LwkCast data
    const m2 = new SaveManager(s);
    expect(m2.status.migrated).toBe(false);
    expect(m2.getProgress().stats.bestScore).toBe(4210);
  });
  it('ignores a legacy save that selects a trail the player had not unlocked', () => {
    const p = migrateLegacy({ ...LEGACY, tr: 4 })!;
    expect(p.selected.trail).toBe('trail-astral');
  });
  it('rejects junk that is not a legacy save', () => {
    expect(migrateLegacy(null)).toBeNull(); expect(migrateLegacy('x')).toBeNull(); expect(migrateLegacy([])).toBeNull(); expect(migrateLegacy({ hello: 1 })).toBeNull();
  });
  it('survives a legacy save with garbage field types', () => {
    const p = migrateLegacy({ b: 'lots', w: NaN, tr: 'x', sp: [{ c: -5, b: 9999, p: 'a' }, 7, null] })!;
    expect(p.stats.bestScore).toBe(0); expect(p.spells.cinder.casts).toBe(0); expect(p.spells.cinder.bestAccuracy).toBe(100);
  });
});

describe('save: corruption, missing fields, unavailable storage', () => {
  it('recovers from corrupted JSON, keeps a backup and falls back to defaults', () => {
    const s = new MemoryStorage(); s.setItem(PROGRESS_KEY, '{not json'); s.setItem(SETTINGS_KEY, '}}}');
    const m = new SaveManager(s);
    expect(m.status.recovered).toBe(true);
    expect(m.getProgress().stats.bestScore).toBe(0);
    expect(s.getItem(`${PROGRESS_KEY}:corrupt`)).toBe('{not json');
  });
  it('keeps the valid fields of a partially valid save and defaults the rest', () => {
    const s = new MemoryStorage(); s.setItem(PROGRESS_KEY, JSON.stringify({ version: 1, stats: { bestScore: 900, bestWave: 'x' }, spells: { cinder: { casts: 12 } } }));
    const p = new SaveManager(s).getProgress();
    expect(p.stats.bestScore).toBe(900); expect(p.stats.bestWave).toBe(0);
    expect(p.spells.cinder.casts).toBe(12); expect(p.spells.gale).toEqual({ casts: 0, bestAccuracy: 0, bestPower: 0, effectiveHits: 0 });
  });
  it('drops unknown unlock ids and selections of locked items', () => {
    const p = sanitizeProgress({ unlocked: ['nope', 'trail-gilded'], selected: { trail: 'trail-rift', title: 'trail-gilded' } });
    expect(p.unlocked).toContain('trail-gilded'); expect(p.unlocked).not.toContain('nope');
    expect(p.selected.trail).toBe('trail-astral'); // rift is not unlocked
    expect(p.selected.title).toBe('title-apprentice'); // wrong kind
  });
  it('drops the removed camera-preview settings from old saves', () => {
    const s = sanitizeSettings({ camera: { previewVisible: true, previewDim: 0.4, showSkeleton: false } }) as unknown as { camera: Record<string, unknown> };
    expect(s.camera.previewVisible).toBeUndefined(); expect(s.camera.previewDim).toBeUndefined(); expect(s.camera.showSkeleton).toBe(false);
  });
  it('clamps absurd numbers', () => {
    const s = sanitizeSettings({ audio: { volume: 99, muted: 'yes' }, camera: { pinchThreshold: -4, sensitivity: NaN }, inputMode: 'telepathy', difficulty: 'nightmare' });
    expect(s.audio.volume).toBe(1); expect(s.audio.muted).toBe(false); expect(s.camera.pinchThreshold).toBe(0); expect(s.difficulty).toBe('medium'); expect(s.camera.sensitivity).toBe(0.5); expect(s.inputMode).toBe('mouse');
  });
  it('keeps working in memory when localStorage is unavailable', () => {
    const m = new SaveManager(new ThrowingStorage());
    m.recordCast({ spell: 'cinder', accuracy: 80, power: 60, effective: false });
    expect(m.getProgress().spells.cinder.casts).toBe(1);
    expect(m.status.persistent).toBe(false);
    expect(() => m.updateSettings((s) => { s.audio.volume = 0.2; })).not.toThrow();
    expect(m.getSettings().audio.volume).toBe(0.2);
  });
  it('treats a null storage as in-memory', () => {
    const m = new SaveManager(null);
    expect(m.status.persistent).toBe(false);
    m.recordSession({ score: 10, wave: 1, kills: 1, bosses: 0, interrupts: 0, perfectCasts: 0, bestCombo: 1 });
    expect(m.getProgress().stats.bestScore).toBe(10);
  });
});

describe('save: settings and progress are separate', () => {
  it('persists settings independently and across reloads', () => {
    const s = new MemoryStorage(); const a = new SaveManager(s);
    a.updateSettings((x) => { x.audio.volume = 0.25; x.audio.muted = true; x.camera.showSkeleton = false; x.difficulty = 'hard'; x.graphics.quality = 'low'; });
    const b = new SaveManager(s).getSettings();
    expect(b.audio).toEqual({ volume: 0.25, muted: true }); expect(b.camera.showSkeleton).toBe(false); expect(b.difficulty).toBe('hard'); expect(b.graphics.quality).toBe('low');
  });
  it('resetting progress keeps settings', () => {
    const s = new MemoryStorage(); const a = new SaveManager(s);
    a.updateSettings((x) => { x.audio.volume = 0.1; });
    a.recordCast({ spell: 'gale', accuracy: 90, power: 50, effective: true });
    a.resetProgress();
    const b = new SaveManager(s);
    expect(b.getProgress().spells.gale.casts).toBe(0); expect(b.getSettings().audio.volume).toBe(0.1);
  });
  it('explicit reset also removes the legacy key so it cannot resurrect', () => {
    const s = new MemoryStorage(); s.setItem(LEGACY_KEY, JSON.stringify(LEGACY));
    const a = new SaveManager(s); a.resetProgress();
    expect(s.getItem(LEGACY_KEY)).toBeNull();
    expect(new SaveManager(s).getProgress().stats.bestScore).toBe(0);
  });
  it('resetAll clears settings too', () => {
    const s = new MemoryStorage(); const a = new SaveManager(s);
    a.updateSettings((x) => { x.audio.volume = 0.1; }); a.resetAll();
    expect(new SaveManager(s).getSettings().audio.volume).toBe(0.7);
  });
});

describe('progression: threshold crossing never skips a reward', () => {
  it('unlocks every trail passed when casts jump past several thresholds at once', () => {
    const p = defaultProgress(); p.spells.cinder.casts = 29;
    const snap = () => ({ stats: p.stats, spells: p.spells });
    expect(newlyUnlocked(snap(), new Set(p.unlocked)).map((c) => c.id)).not.toContain('trail-gilded');
    p.spells.cinder.casts = 640; // e.g. imported or batch-added
    const ids = newlyUnlocked(snap(), new Set(p.unlocked)).map((c) => c.id);
    for (const id of ['trail-gilded', 'trail-tidal', 'trail-ember', 'trail-rift']) expect(ids).toContain(id);
  });
  it('recordCast returns an unlock exactly once, on the cast that earns it', () => {
    const m = new SaveManager(new MemoryStorage());
    let got: string[] = [];
    for (let i = 0; i < 30; i++) got = got.concat(m.recordCast({ spell: 'cinder', accuracy: 70, power: 50, effective: false }).map((c) => c.id));
    expect(got.filter((id) => id === 'trail-gilded')).toHaveLength(1);
    expect(m.recordCast({ spell: 'cinder', accuracy: 70, power: 50, effective: false }).map((c) => c.id)).not.toContain('trail-gilded');
  });
  it('first cast and perfect cast achievements fire', () => {
    const m = new SaveManager(new MemoryStorage());
    const fresh = m.recordCast({ spell: 'gale', accuracy: 97, power: 80, effective: true }).map((c) => c.id);
    expect(fresh).toContain('ach-first-cast'); expect(fresh).toContain('ach-perfect');
    expect(m.isUnlocked('ach-first-cast')).toBe(true); expect(m.isUnlocked('ach-perfect')).toBe(true);
  });
  it('select() only accepts unlocked items of the right kind', () => {
    const m = new SaveManager(new MemoryStorage());
    expect(m.select('trail', 'trail-rift')).toBe(false); expect(m.select('trail', 'title-apprentice')).toBe(false); expect(m.select('trail', 'trail-astral')).toBe(true);
  });
  it('mastery ranks need casts AND accuracy', () => {
    const r = { casts: 120, bestAccuracy: 70, bestPower: 0, effectiveHits: 0 };
    expect(masteryRank(r)).toBe('Adept');
    expect(nextMastery(r)?.need).toContain('85%');
    r.bestAccuracy = 90; expect(masteryRank(r)).toBe('Master');
    r.casts = 400; r.bestAccuracy = 96; expect(masteryRank(r)).toBe('Archmage'); expect(nextMastery(r)).toBeNull();
  });
  it('session records detect new personal bests, and Practice never needs to call it', () => {
    const m = new SaveManager(new MemoryStorage());
    expect(m.recordSession({ score: 500, wave: 3, kills: 9, bosses: 0, interrupts: 1, perfectCasts: 0, bestCombo: 3 })).toMatchObject({ newRecordScore: true, newRecordWave: true });
    expect(m.recordSession({ score: 300, wave: 5, kills: 4, bosses: 0, interrupts: 0, perfectCasts: 0, bestCombo: 2 })).toMatchObject({ newRecordScore: false, newRecordWave: true });
    expect(m.getProgress().stats).toMatchObject({ bestScore: 500, bestWave: 5, sessions: 2, kills: 13, bestCombo: 3 });
  });
});

describe('save: subscription works when detached (as useSyncExternalStore uses it)', () => {
  it('subscribe/unsubscribe work without a receiver and bump the revision snapshot', () => {
    const m = new SaveManager(new MemoryStorage()); const { subscribe } = m; let calls = 0;
    const off = subscribe(() => calls++); const rev = m.revision;
    m.updateSettings((s) => { s.audio.volume = 0.1; });
    expect(calls).toBe(1); expect(m.revision).toBe(rev + 1); off(); m.updateSettings((s) => { s.audio.volume = 0.2; }); expect(calls).toBe(1);
  });
});
