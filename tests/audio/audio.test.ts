import { describe, expect, it } from 'vitest';
import { AudioEngine } from '@/audio/AudioEngine';
import { soundsForEvent } from '@/audio/gameAudio';
import { RECIPES, SOUND_IDS, castSoundFor } from '@/audio/soundRecipes';
import { SPELL_IDS } from '@/config/spells';
import { FakeContext, liveNodes, resetLive, FakeOsc } from './fakeAudio';

const make = () => { resetLive(); const ctx = new FakeContext(); return { ctx, a: new AudioEngine(() => ctx) }; };

describe('audio: volume and mute are independent', () => {
  it('toggling mute never changes the preferred volume, and unmuting restores it exactly', async () => {
    const { a, ctx } = make(); await a.unlock(); a.setVolume(0.42);
    expect(a.toggleMute()).toBe(true); expect(a.volume).toBe(0.42); expect(a.effectiveGain).toBe(0);
    expect(a.toggleMute()).toBe(false); expect(a.volume).toBe(0.42); expect(a.effectiveGain).toBe(0.42);
    expect(ctx.masterGains[0]!.gain.targets.at(-1)).toBe(0.42);
  });
  it('changing volume while muted keeps it muted; volume 0 is not the same as muted', async () => {
    const { a } = make(); await a.unlock(); a.setMuted(true); a.setVolume(0.9); expect(a.muted).toBe(true); expect(a.effectiveGain).toBe(0); a.setMuted(false); expect(a.effectiveGain).toBe(0.9);
    a.setVolume(0); expect(a.muted).toBe(false);
  });
  it('clamps and sanitises volume', () => { const { a } = make(); a.setVolume(7); expect(a.volume).toBe(1); a.setVolume(-1); expect(a.volume).toBe(0); a.setVolume(NaN); expect(a.volume).toBe(0); });
  it('settings made before the first gesture apply once the context exists', async () => {
    const { a, ctx } = make(); a.setVolume(0.3); a.setMuted(true); await a.unlock(); expect(ctx.masterGains[0]!.gain.value).toBe(0);
    a.setMuted(false); expect(ctx.masterGains[0]!.gain.value).toBe(0.3);
  });
  it('muted playback creates no voices at all', async () => { const { a, ctx } = make(); await a.unlock(); a.setMuted(true); expect(a.play('cast-cinder')).toBe(false); expect(ctx.sources).toHaveLength(0); });
});

describe('audio: unlock, suspend and resume', () => {
  it('does nothing until unlocked (no context before a user gesture)', () => { const { a, ctx } = make(); expect(a.play('ui-click')).toBe(false); expect(a.state.unlocked).toBe(false); expect(ctx.sources).toHaveLength(0); });
  it('unlock creates the context once and resumes a suspended one', async () => {
    const { a, ctx } = make(); expect(await a.unlock()).toBe(true); expect(ctx.resumed).toBe(1); await a.unlock(); expect(ctx.masterGains).toHaveLength(1);
    ctx.state = 'suspended'; await a.unlock(); expect(ctx.state).toBe('running');
  });
  it('re-resumes when the browser suspends the context while visible', async () => {
    const { a, ctx } = make(); await a.unlock(); ctx.state = 'suspended'; ctx.onstatechange?.(); await Promise.resolve(); expect(ctx.state).toBe('running');
  });
  it('suspends when the tab is hidden and resumes when visible', async () => { const { a, ctx } = make(); await a.unlock(); a.setVisible(false); await Promise.resolve(); expect(ctx.state).toBe('suspended'); a.setVisible(true); await Promise.resolve(); expect(ctx.state).toBe('running'); });
  it('reports unsupported browsers gracefully', async () => { const a = new AudioEngine(null); expect(a.supported).toBe(false); expect(await a.unlock()).toBe(false); expect(a.play('ui-click')).toBe(false); });
  it('a throwing AudioContext constructor does not break the game', async () => { const a = new AudioEngine(() => { throw new Error('NotAllowed'); }); expect(await a.unlock()).toBe(false); expect(a.play('ui-click')).toBe(false); });
});

describe('audio: voices are bounded and cleaned up', () => {
  it('every started node is disconnected when its sound ends (no accumulation)', async () => {
    const { a, ctx } = make(); await a.unlock(); const baseline = liveNodes();
    for (let i = 0; i < 40; i++) { a.play('impact-fire'); a.play('combo'); a.play('hit-effective'); ctx.finishAll(); }
    expect(a.state.activeVoices).toBe(0); expect(liveNodes()).toBe(baseline);
  });
  it('caps overlapping instances per sound and total voices', async () => {
    const { a } = make(); await a.unlock();
    const played = Array.from({ length: 10 }, () => a.play('wave-start')).filter(Boolean).length; expect(played).toBe(RECIPES['wave-start'].maxVoices);
    for (let i = 0; i < 100; i++) a.play('ui-click'); expect(a.state.activeVoices).toBeLessThanOrEqual(28);
  });
  it('a finished sound frees its slot so it can play again', async () => { const { a, ctx } = make(); await a.unlock(); a.play('boss-intro'); expect(a.play('boss-intro')).toBe(false); ctx.finishAll(); expect(a.play('boss-intro')).toBe(true); });
  it('low quality skips optional layers', async () => {
    const hi = make(); await hi.a.unlock(); hi.a.play('boss-intro'); const lo = make(); await lo.a.unlock(); lo.a.setHighQuality(false); lo.a.play('boss-intro');
    expect(lo.ctx.sources.length).toBeLessThan(hi.ctx.sources.length);
  });
  it('stopAll stops running voices', async () => { const { a, ctx } = make(); await a.unlock(); a.play('cast-cinder'); a.stopAll(); expect(ctx.sources.filter((s): s is FakeOsc => s instanceof FakeOsc).every((o) => o.stopped)).toBe(true); });
  it('pitch scales frequencies', async () => {
    const { a, ctx } = make(); await a.unlock(); a.play('ui-click', { pitch: 2 }); const o = ctx.sources.find((s): s is FakeOsc => s instanceof FakeOsc)!; expect(o.frequency.value).toBeCloseTo(1800, 0);
  });
});

describe('audio: ambient lifecycle', () => {
  it('starts once, stops cleanly and leaves no nodes behind, over repeated sessions', async () => {
    const { a } = make(); await a.unlock(); const baseline = liveNodes();
    for (let i = 0; i < 5; i++) { a.startAmbient(); a.startAmbient(); expect(a.state.ambient).toBe(true); a.stopAmbient(); expect(a.state.ambient).toBe(false); }
    expect(liveNodes()).toBe(baseline);
  });
  it('uses no timers: it is oscillators only', async () => {
    const { a, ctx } = make(); await a.unlock(); a.startAmbient(); expect(ctx.sources.every((s) => s instanceof FakeOsc)).toBe(true); expect(ctx.sources.length).toBeGreaterThanOrEqual(4);
  });
  it('start requested before unlock begins as soon as the context exists', async () => { const { a } = make(); a.startAmbient(); expect(a.state.ambient).toBe(false); await a.unlock(); expect(a.state.ambient).toBe(true); });
  it('stopAll ends the ambient bed and dispose closes the context', async () => { const { a, ctx } = make(); await a.unlock(); a.startAmbient(); a.stopAll(); expect(a.state.ambient).toBe(false); await a.dispose(); expect(ctx.closed).toBe(true); });
});

describe('audio: recipes and event mapping', () => {
  it('every recipe is valid, finite and short enough to be a sound effect', () => {
    for (const id of SOUND_IDS) {
      const r = RECIPES[id]; expect(r.layers.length).toBeGreaterThan(0);
      for (const l of r.layers) { expect(Number.isFinite(l.from) && l.from > 0).toBe(true); expect(Number.isFinite(l.to) && l.to > 0).toBe(true); expect(l.dur).toBeGreaterThan(0); expect(l.dur).toBeLessThanOrEqual(2.5); expect(l.gain).toBeGreaterThan(0); expect(l.gain).toBeLessThanOrEqual(1); }
    }
  });
  it('each spell has its own cast sound built from different layers', () => {
    const sigs = SPELL_IDS.map((s) => JSON.stringify(RECIPES[castSoundFor(s)].layers.map((l) => [l.kind, l.kind === 'osc' ? l.wave : l.filter, Math.round(l.from), Math.round(l.to)])));
    expect(new Set(sigs).size).toBe(6);
  });
  it('maps game events to sounds, adds weakness feedback, and ignores housekeeping events', () => {
    const ids = (e: Parameters<typeof soundsForEvent>[0]) => soundsForEvent(e).map((c) => c.id);
    expect(ids({ type: 'cast', spell: 'gale', quality: 90, power: 1, targetId: 1, aimX: 0, aimY: 0 })).toEqual(['cast-gale']);
    expect(ids({ type: 'hit', enemyId: 1, spell: 'cinder', damage: 10, shieldDamage: 0, effectiveness: 'effective', shielded: false, x: 0, y: 0, kill: false })).toEqual(['impact-fire', 'hit-effective']);
    expect(ids({ type: 'hit', enemyId: 1, spell: 'cinder', damage: 0, shieldDamage: 5, effectiveness: 'resisted', shielded: true, x: 0, y: 0, kill: false })).toEqual(['hit-resisted']);
    expect(ids({ type: 'combo', chain: 1, multiplier: 1 })).toEqual([]); expect(ids({ type: 'combo', chain: 3, multiplier: 3 })).toEqual(['combo']);
    expect(ids({ type: 'wave-clear', wave: 1, bonus: 0 })).toEqual([]);
  });
});
