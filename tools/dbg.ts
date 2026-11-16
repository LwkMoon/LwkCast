import { HandStrokeProcessor, defaultHandConfig } from '../src/input/HandStrokeProcessor';
import { generate, makeRng } from '../tests/recognizer/synthetic';
import { strokeToHandFrames } from '../tests/input/helpers';
const raw = generate('cinder', makeRng(404), { noise: 'normal', source: 'webcam', hz: 30 });
const p = new HandStrokeProcessor({ ...defaultHandConfig(), videoWidth: raw.viewport.width, videoHeight: raw.viewport.height, viewWidth: raw.viewport.width, viewHeight: raw.viewport.height, sensitivity: 0.125 });
const log: string[] = []; p.setHandlers({ onStrokeStart: () => log.push('start'), onStrokePoint: () => log.push('p'), onStrokeEnd: () => log.push('end'), onStrokeCancel: () => log.push('cancel') });
const frames = strokeToHandFrames(raw); console.log('points', raw.points.length, 'frames', frames.length);
for (const f of frames) p.process(f);
console.log(log.filter(l => l !== 'p').join(','), 'points emitted', log.filter(l => l === 'p').length);
