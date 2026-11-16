import { HandStrokeProcessor, defaultHandConfig } from '../src/input/HandStrokeProcessor';
import { SPELL_IDS } from '../src/config/spells';
import { generate, makeRng } from '../tests/recognizer/synthetic';
import { strokeToHandFrames } from '../tests/input/helpers';
const r = makeRng(404); let bad = 0;
for (const spell of SPELL_IDS) for (let i = 0; i < 12; i++) {
  const raw = generate(spell, r, { noise: 'normal', source: 'webcam', hz: 30 });
  const p = new HandStrokeProcessor({ ...defaultHandConfig(), videoWidth: raw.viewport.width, videoHeight: raw.viewport.height, viewWidth: raw.viewport.width, viewHeight: raw.viewport.height, sensitivity: 0.125 });
  const log: string[] = []; p.setHandlers({ onStrokeStart: () => log.push('start'), onStrokePoint: () => {}, onStrokeEnd: () => log.push('end'), onStrokeCancel: () => log.push('cancel') });
  for (const f of strokeToHandFrames(raw)) p.process(f);
  if (!log.includes('end')) { bad++; console.log(spell, 'points', raw.points.length, 'log', log.join(','), 'vp', raw.viewport.width, raw.viewport.height); }
}
console.log('bad', bad);
