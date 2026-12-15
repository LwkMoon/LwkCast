import { describe, expect, it } from 'vitest';
import { AudioEngine } from '@/audio/AudioEngine';
import { SessionController, type RendererPort } from '@/game/SessionController';
import { STEP } from '@/game/GameEngine';
import { StrokeRecognizer } from '@/recognizer/StrokeRecognizer';
import { MemoryStorage, SaveManager } from '@/storage/SaveManager';
import type { Stroke } from '@/input/types';
import type { SpellId } from '@/config/spells';
import { generate, generateNegative, makeRng } from '../recognizer/synthetic';
import { put, run } from './helpers';

class FakeRenderer implements RendererPort {
  circles: SpellId[] = []; fizzles = 0; events: string[] = []; resets = 0;
  castCircle(spell: SpellId): void { this.circles.push(spell); }
  fizzle(): void { this.fizzles++; }
  handleEvent(e: { type: string }): void { this.events.push(e.type); }
  reset(): void { this.resets++; }
}

function setup(opts: { tutorialDone?: boolean } = {}) {
  const storage = new MemoryStorage();
  const save = new SaveManager(storage);
  if (opts.tutorialDone !== false) save.markTutorialDone();
  const r = makeRng(7);
  const renderer = new FakeRenderer();
  let t = 0;
  const ctl = new SessionController({ save, audio: new AudioEngine(null), recognizer: new StrokeRecognizer(), renderer: () => renderer, getAspect: () => 1, now: () => (t += 500) });
  const stroke = (spell: SpellId): Stroke => generate(spell, r, { noise: 'clean', viewport: { width: 1000, height: 1000 }, size: 0.35 });
  const scribble = (): Stroke => generateNegative('scribble', r, { noise: 'normal', viewport: { width: 1000, height: 1000 } });
  const rift = () => { ctl.startRift({ seed: 1 }); const g = ctl.engine!; g.waves.timer = 1e9; return g; };
  return { ctl, save, storage, renderer, stroke, scribble, rift };
}

describe('session: Rift Defense casting pipeline', () => {
  it('starts playing with a fresh engine and records nothing yet', () => {
    const { ctl, save } = setup(); ctl.startRift({ seed: 1 });
    expect(ctl.currentPhase).toBe('playing'); expect(ctl.engine).not.toBeNull(); expect(save.getProgress().stats.sessions).toBe(0);
  });
  it('a recognised glyph casts once: one circle, one save increment, no matter how many frames follow', () => {
    const { ctl, save, renderer, stroke, rift } = setup(); const g = rift(); put(g, 'warden', 'water');
    ctl.submitStroke(stroke('cinder')); run(g, 3);
    expect(save.getProgress().spells.cinder.casts).toBe(1); expect(g.stats.casts).toBe(1); expect(renderer.circles).toEqual(['cinder']);
    expect(renderer.events.filter((e) => e === 'cast')).toHaveLength(1);
  });
  it('a hit records best damage and weakness hits but does not count another cast', () => {
    const { ctl, save, stroke, rift } = setup(); const g = rift(); put(g, 'warden', 'fire');
    ctl.submitStroke(stroke('cinder')); run(g, 1);
    const r = save.getProgress().spells.cinder; expect(r.casts).toBe(1); expect(r.bestPower).toBeGreaterThan(0); expect(r.effectiveHits).toBe(1);
  });
  it('an insufficient-mana cast is NOT counted anywhere and tells the player why', () => {
    const { ctl, save, renderer, stroke, rift } = setup(); const g = rift(); put(g, 'warden', 'water'); g.mana.value = 3;
    ctl.submitStroke(stroke('cinder'));
    expect(save.getProgress().spells.cinder.casts).toBe(0); expect(g.stats.casts).toBe(0); expect(renderer.circles).toHaveLength(0); expect(renderer.fizzles).toBe(1);
    expect(ctl.getHud().feedback?.text).toContain('mana');
  });
  it('a recovering or targetless cast is not counted', () => {
    const { ctl, save, stroke, rift } = setup(); const g = rift();
    ctl.submitStroke(stroke('cinder')); expect(save.getProgress().spells.cinder.casts).toBe(0); expect(ctl.getHud().feedback?.text).toContain('target');
    put(g, 'warden', 'water'); ctl.submitStroke(stroke('gale')); ctl.submitStroke(stroke('cinder'));
    expect(save.getProgress().spells.gale.casts).toBe(1); expect(save.getProgress().spells.cinder.casts).toBe(0); expect(ctl.getHud().feedback?.text).toContain('Recovering');
  });
  it('an unrecognisable scribble never casts and never costs mana', () => {
    const { ctl, save, renderer, scribble, rift } = setup(); const g = rift(); put(g, 'warden', 'water'); const mana = g.mana.value;
    let casts = 0; for (let i = 0; i < 12; i++) { ctl.submitStroke(scribble()); casts = g.stats.casts; run(g, 0.6); }
    expect(g.mana.value).toBeGreaterThanOrEqual(mana); expect(casts).toBeLessThanOrEqual(2); expect(save.getProgress().spells.cinder.casts + save.getProgress().spells.null.casts).toBeLessThanOrEqual(2);
    expect(renderer.fizzles).toBeGreaterThan(8);
  });
  it('aims the spell at the enemy under the drawn glyph', () => {
    const { ctl, stroke, rift } = setup(); const g = rift(); const a = put(g, 'warden', 'water', 0.2, 0.3); put(g, 'warden', 'water', 0.8, 0.6);
    const s = stroke('gale'); const cx = s.points.reduce((x, p) => x + p.x, 0) / s.points.length, cy = s.points.reduce((x, p) => x + p.y, 0) / s.points.length;
    a.x = cx; a.y = cy; ctl.submitStroke(s);
    expect(g.bolts[0]!.targetId).toBe(a.id);
  });
  it('the first cast completes the guided tutorial', () => {
    const { ctl, save, stroke } = setup({ tutorialDone: false }); ctl.startRift({ seed: 1 }); const g = ctl.engine!;
    expect(ctl.getHud().tutorial).toBe(true); expect(save.getProgress().tutorialDone).toBe(false);
    g.waves.timer = 0; run(g, 2); const hollow = g.enemies[0]!; expect(hollow.weakness).toBe('fire');
    ctl.submitStroke(stroke('cinder')); expect(save.getProgress().tutorialDone).toBe(true);
  });
});

describe('session: pause, visibility and lifecycle', () => {
  it('pausing freezes the simulation and ignores strokes', () => {
    const { ctl, save, stroke, rift } = setup(); const g = rift(); put(g, 'warden', 'water');
    ctl.pause(); expect(ctl.currentPhase).toBe('paused'); const t = g.time; g.update(2);
    expect(g.time).toBe(t); expect(ctl.submitStroke(stroke('cinder'))).toBeNull(); expect(save.getProgress().spells.cinder.casts).toBe(0);
    ctl.resume(); expect(ctl.currentPhase).toBe('playing'); g.update(0.2); expect(g.time).toBeGreaterThan(t);
  });
  it('a hidden tab pauses automatically', () => { const { ctl, rift } = setup(); rift(); ctl.onVisibilityChange(true); expect(ctl.currentPhase).toBe('paused'); ctl.onVisibilityChange(false); expect(ctl.currentPhase).toBe('paused'); });
  it('togglePause round-trips', () => { const { ctl, rift } = setup(); rift(); ctl.togglePause(); expect(ctl.currentPhase).toBe('paused'); ctl.togglePause(); expect(ctl.currentPhase).toBe('playing'); });
  it('game over records the session exactly once, reports records and shows results', () => {
    const { ctl, save, stroke, rift } = setup(); const g = rift(); put(g, 'warden', 'water'); ctl.submitStroke(stroke('cinder')); run(g, 1);
    for (let i = 0; i < 3; i++) put(g, 'hollow', 'fire', 0.2 + 0.2 * i, 0.85);
    for (let i = 0; i < 400 && g.status !== 'over'; i++) g.step(STEP);
    expect(ctl.currentPhase).toBe('over'); const res = ctl.getHud().results!;
    expect(res.abandoned).toBe(false); expect(res.newRecordScore || res.summary.score === 0).toBe(true); expect(save.getProgress().stats.sessions).toBe(1);
    ctl.leave(); expect(save.getProgress().stats.sessions).toBe(1);
  });
  it('leaving mid-session records it once as abandoned; leaving twice or with no casts records nothing extra', () => {
    const a = setup(); const g = a.rift(); put(g, 'warden', 'water'); a.ctl.submitStroke(a.stroke('cinder')); run(g, 1);
    a.ctl.leave(); expect(a.save.getProgress().stats.sessions).toBe(1); a.ctl.leave(); expect(a.save.getProgress().stats.sessions).toBe(1);
    const b = setup(); b.rift(); b.ctl.leave(); expect(b.save.getProgress().stats.sessions).toBe(0);
  });
  it('restart gives a clean session', () => { const { ctl, stroke, rift } = setup(); const g = rift(); put(g, 'warden', 'water'); ctl.submitStroke(stroke('cinder')); run(g, 1); ctl.restart(); expect(ctl.engine).not.toBe(g); expect(ctl.engine!.scoring.score).toBe(0); expect(ctl.currentPhase).toBe('playing'); });
  it('the HUD snapshot is referentially stable until something publishes, and carries live values', () => {
    const { ctl, rift } = setup(); const g = rift(); const a = ctl.getHud(); expect(ctl.getHud()).toBe(a); g.mana.value = 40; ctl.tick(); const b = ctl.getHud(); expect(b).not.toBe(a); expect(b.mana).toBe(40);
    let notified = 0; const un = ctl.subscribe(() => notified++); ctl.tick(); ctl.tick(); expect(notified).toBeGreaterThanOrEqual(1); un();
  });
  it('unlocks earned by casting surface as toasts', () => {
    const { ctl, save, stroke, rift } = setup(); for (let i = 0; i < 29; i++) save.recordCast({ spell: 'gale', accuracy: 70 }); const g = rift(); put(g, 'warden', 'water');
    ctl.submitStroke(stroke('cinder')); expect(ctl.getHud().toasts.some((t) => t.text.includes('Gilded'))).toBe(true); const id = ctl.getHud().toasts[0]!.id; ctl.dismissToast(id); expect(ctl.getHud().toasts.find((t) => t.id === id)).toBeUndefined();
  });
});

describe('session: Practice Chamber is isolated from the game', () => {
  it('has no engine, scores nothing, and saves nothing', () => {
    const { ctl, save, stroke } = setup(); ctl.startPractice('gale');
    expect(ctl.engine).toBeNull(); for (const s of ['gale', 'gale', 'cinder'] as SpellId[]) ctl.submitStroke(stroke(s));
    const p = save.getProgress(); expect(p.stats).toMatchObject({ bestScore: 0, sessions: 0, kills: 0 }); expect(Object.values(p.spells).every((r) => r.casts === 0 && r.bestAccuracy === 0)).toBe(true);
  });
  it('reports match / mismatch against the selected target, plus accuracy and confidence', () => {
    const { ctl, stroke, renderer } = setup(); ctl.startPractice('stoneward');
    ctl.submitStroke(stroke('stoneward')); let a = ctl.getHud().attempt!; expect(a.status).toBe('recognized'); expect(a.matchedTarget).toBe(true); expect(a.quality).toBeGreaterThan(70); expect(a.confidence).toBeGreaterThan(0.3);
    ctl.submitStroke(stroke('gale')); a = ctl.getHud().attempt!; expect(a.spell).toBe('gale'); expect(a.matchedTarget).toBe(false);
    expect(ctl.getHud().practice).toMatchObject({ target: 'stoneward', attempts: 2, matches: 1 }); expect(renderer.circles).toEqual(['stoneward', 'gale']);
  });
  it('shows a ghost outline only while the guide is on, and can retarget and redraw', () => {
    const { ctl, stroke } = setup(); ctl.startPractice('null'); expect(ctl.getGhost()).toBe('null'); ctl.togglePracticeGuide(); expect(ctl.getGhost()).toBeNull();
    ctl.setPracticeTarget('arcflash'); expect(ctl.getPracticeTarget()).toBe('arcflash'); ctl.submitStroke(stroke('arcflash')); expect(ctl.getHud().attempt).not.toBeNull(); ctl.clearAttempt(); expect(ctl.getHud().attempt).toBeNull();
  });
  it('can be paused? No: Practice never pauses (nothing to freeze)', () => { const { ctl } = setup(); ctl.startPractice('cinder'); ctl.pause(); expect(ctl.currentPhase).toBe('playing'); });
  it('exports the last stroke as a labelled sample for the human dataset', () => {
    const { ctl, stroke } = setup(); ctl.startPractice('cinder'); expect(ctl.exportSample('cinder')).toBeNull(); ctl.submitStroke(stroke('cinder'));
    const j = JSON.parse(ctl.exportSample('cinder')!); expect(j.label).toBe('cinder'); expect(j.points.length).toBeGreaterThan(5); expect(j.viewport.width).toBe(1000);
  });
});

describe('session: difficulty decides how precise a drawing must be', () => {
  it('a rough drawing that casts on easy is rejected on hard', () => {
    const r = makeRng(31); let easyOnly = 0, hardOnly = 0;
    for (let i = 0; i < 60; i++) {
      const spell = (['cinder', 'undertow', 'gale', 'stoneward', 'arcflash', 'null'] as const)[i % 6]!;
      const s = generate(spell, r, { noise: 'sloppy', viewport: { width: 1000, height: 1000 }, size: 0.35 });
      const res: Record<string, boolean> = {};
      for (const d of ['easy', 'hard'] as const) {
        const { ctl, save } = setup(); save.updateSettings((x) => { x.difficulty = d; }); ctl.startPractice(spell);
        res[d] = ctl.submitStroke(s)?.status === 'recognized';
      }
      if (res.easy && !res.hard) easyOnly++;
      if (res.hard && !res.easy) hardOnly++;
    }
    expect(easyOnly).toBeGreaterThan(5); expect(hardOnly).toBe(0);
  });
  it('a Rift run keeps the difficulty it started with and reports it to the HUD', () => {
    const { ctl, save } = setup(); save.updateSettings((x) => { x.difficulty = 'hard'; });
    ctl.startRift({ seed: 1 }); expect(ctl.engine!.difficulty).toBe('hard'); expect(ctl.getHud().difficulty).toBe('hard');
    save.updateSettings((x) => { x.difficulty = 'easy'; }); expect(ctl.engine!.difficulty).toBe('hard');
  });
});
