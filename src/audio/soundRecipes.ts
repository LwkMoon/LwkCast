import { SPELL_IDS, type SpellId } from '@/config/spells';

/** Declarative sound design: a recipe is a stack of oscillator and noise layers. All original, all synthesised. */
export type SoundId =
  | `cast-${SpellId}` | 'impact-fire' | 'impact-water' | 'impact-wind' | 'impact-earth' | 'impact-lightning'
  | 'hit-effective' | 'hit-resisted' | 'shield-break' | 'interrupt' | 'cancel' | 'telegraph' | 'hostile-launch'
  | 'ward-hit' | 'defeat' | 'combo' | 'wave-start' | 'boss-intro' | 'seal-up' | 'seal-break' | 'boss-defeated'
  | 'game-over' | 'ui-click' | 'ui-confirm' | 'reject' | 'unlock' | 'calibrated';

export interface OscLayer {
  kind: 'osc';
  wave: OscillatorType;
  from: number;
  to: number;
  dur: number;
  gain: number;
  delay?: number;
  attack?: number;
  /** Detune in cents (for chorus / dissonance). */
  detune?: number;
  /** Only played at high visual/audio quality. */
  highOnly?: boolean;
}
export interface NoiseLayer {
  kind: 'noise';
  filter: BiquadFilterType;
  from: number;
  to: number;
  q?: number;
  dur: number;
  gain: number;
  delay?: number;
  attack?: number;
  highOnly?: boolean;
}
export type Layer = OscLayer | NoiseLayer;
export interface Recipe { layers: Layer[]; /** Max simultaneous instances; extra triggers are dropped. */ maxVoices?: number }

const o = (wave: OscillatorType, from: number, to: number, dur: number, gain: number, extra: Partial<OscLayer> = {}): OscLayer => ({ kind: 'osc', wave, from, to, dur, gain, ...extra });
const n = (filter: BiquadFilterType, from: number, to: number, dur: number, gain: number, extra: Partial<NoiseLayer> = {}): NoiseLayer => ({ kind: 'noise', filter, from, to, dur, gain, ...extra });

export const RECIPES: Record<SoundId, Recipe> = {
  'cast-cinder': { layers: [o('sine', 90, 55, 0.5, 0.5), n('lowpass', 300, 2600, 0.45, 0.35, { attack: 0.08 }), o('triangle', 220, 440, 0.3, 0.12, { highOnly: true })] },
  'cast-undertow': { layers: [o('sine', 520, 180, 0.7, 0.3), o('sine', 528, 186, 0.7, 0.25, { detune: 12 }), n('bandpass', 700, 260, 0.6, 0.18, { q: 6 })] },
  'cast-gale': { layers: [n('bandpass', 400, 2600, 0.38, 0.4, { q: 1.6, attack: 0.06 }), o('sine', 900, 1500, 0.25, 0.08, { highOnly: true })] },
  'cast-stoneward': { layers: [o('sine', 140, 42, 0.6, 0.6), n('lowpass', 420, 120, 0.4, 0.45), o('square', 70, 40, 0.3, 0.12, { highOnly: true })] },
  'cast-arcflash': { layers: [o('sawtooth', 2000, 180, 0.22, 0.2), n('highpass', 3000, 6000, 0.18, 0.28), o('square', 1200, 90, 0.12, 0.1, { delay: 0.05, highOnly: true })] },
  'cast-null': { layers: [o('sine', 660, 330, 0.8, 0.22), o('sine', 466, 233, 0.8, 0.22, { detune: -8 }), o('triangle', 120, 480, 0.5, 0.12, { attack: 0.3 })] },
  'impact-fire': { layers: [n('lowpass', 1800, 200, 0.5, 0.55), o('sine', 120, 40, 0.4, 0.5)], maxVoices: 4 },
  'impact-water': { layers: [o('sine', 600, 200, 0.35, 0.35), n('bandpass', 900, 300, 0.4, 0.25, { q: 4 })], maxVoices: 4 },
  'impact-wind': { layers: [n('bandpass', 1800, 500, 0.25, 0.3, { q: 2 })], maxVoices: 4 },
  'impact-earth': { layers: [o('sine', 100, 34, 0.5, 0.7), n('lowpass', 500, 80, 0.45, 0.5)], maxVoices: 3 },
  'impact-lightning': { layers: [n('highpass', 5000, 2000, 0.2, 0.4), o('sawtooth', 1500, 120, 0.15, 0.2)], maxVoices: 4 },
  'hit-effective': { layers: [o('triangle', 880, 1760, 0.18, 0.2), o('sine', 1320, 2640, 0.22, 0.12, { delay: 0.04 })], maxVoices: 3 },
  'hit-resisted': { layers: [o('square', 180, 120, 0.15, 0.1)], maxVoices: 3 },
  'shield-break': { layers: [n('highpass', 2000, 6000, 0.35, 0.45), o('triangle', 1600, 300, 0.3, 0.2)], maxVoices: 2 },
  interrupt: { layers: [o('sine', 880, 220, 0.4, 0.3), o('sine', 1320, 330, 0.4, 0.2, { detune: 7 }), n('bandpass', 2200, 400, 0.3, 0.15, { q: 5 })], maxVoices: 2 },
  cancel: { layers: [n('bandpass', 3000, 800, 0.2, 0.2, { q: 3 })], maxVoices: 2 },
  telegraph: { layers: [o('sine', 300, 520, 0.55, 0.22, { attack: 0.25 }), o('sine', 304, 524, 0.55, 0.18, { attack: 0.25, detune: 15 })], maxVoices: 2 },
  'hostile-launch': { layers: [o('sawtooth', 200, 420, 0.3, 0.15), n('bandpass', 600, 1400, 0.25, 0.15, { q: 3 })], maxVoices: 3 },
  'ward-hit': { layers: [o('sine', 90, 35, 0.6, 0.8), n('lowpass', 800, 90, 0.55, 0.55), o('square', 55, 30, 0.5, 0.2)], maxVoices: 2 },
  defeat: { layers: [o('triangle', 440, 220, 0.25, 0.18), n('bandpass', 1200, 300, 0.25, 0.14, { q: 2 })], maxVoices: 4 },
  combo: { layers: [o('triangle', 660, 990, 0.14, 0.14), o('triangle', 990, 1485, 0.2, 0.12, { delay: 0.07 })], maxVoices: 2 },
  'wave-start': { layers: [o('sine', 220, 330, 0.9, 0.25, { attack: 0.3 }), o('sine', 330, 495, 0.9, 0.18, { attack: 0.4, delay: 0.1 }), o('sine', 110, 110, 1.1, 0.3, { attack: 0.35 })], maxVoices: 1 },
  'boss-intro': { layers: [o('sawtooth', 55, 40, 2.2, 0.35, { attack: 0.8 }), o('sine', 110, 82, 2.2, 0.3, { attack: 0.9 }), n('lowpass', 200, 60, 2.0, 0.4, { attack: 0.9 }), o('triangle', 440, 220, 1.4, 0.1, { delay: 0.8, highOnly: true })], maxVoices: 1 },
  'seal-up': { layers: [o('sine', 600, 900, 0.7, 0.22, { attack: 0.2 }), o('sine', 900, 1350, 0.7, 0.16, { attack: 0.25, detune: 10 })], maxVoices: 1 },
  'seal-break': { layers: [n('highpass', 1500, 7000, 0.5, 0.5), o('triangle', 1760, 220, 0.5, 0.3), o('sine', 110, 40, 0.6, 0.5)], maxVoices: 1 },
  'boss-defeated': { layers: [o('sine', 110, 55, 2.0, 0.5), o('triangle', 440, 880, 1.2, 0.2, { delay: 0.3 }), o('triangle', 660, 1320, 1.4, 0.18, { delay: 0.5 }), n('lowpass', 1200, 100, 1.6, 0.4)], maxVoices: 1 },
  'game-over': { layers: [o('sine', 330, 110, 1.4, 0.3, { attack: 0.1 }), o('sine', 247, 82, 1.6, 0.25, { attack: 0.2 }), n('lowpass', 600, 60, 1.2, 0.3)], maxVoices: 1 },
  'ui-click': { layers: [o('sine', 1200, 900, 0.06, 0.1)], maxVoices: 3 },
  'ui-confirm': { layers: [o('triangle', 660, 880, 0.12, 0.12), o('triangle', 880, 1320, 0.16, 0.1, { delay: 0.06 })], maxVoices: 2 },
  reject: { layers: [o('square', 200, 140, 0.12, 0.08)], maxVoices: 2 },
  unlock: { layers: [o('triangle', 880, 1320, 0.3, 0.14), o('triangle', 1320, 1980, 0.4, 0.12, { delay: 0.1 }), o('sine', 1760, 2640, 0.5, 0.08, { delay: 0.2, highOnly: true })], maxVoices: 2 },
  calibrated: { layers: [o('triangle', 523, 784, 0.25, 0.14), o('triangle', 784, 1175, 0.4, 0.12, { delay: 0.12 })], maxVoices: 1 },
};

export const SOUND_IDS = Object.keys(RECIPES) as SoundId[];
export const castSoundFor = (s: SpellId): SoundId => `cast-${s}`;
export const ALL_CAST_SOUNDS: SoundId[] = SPELL_IDS.map(castSoundFor);
