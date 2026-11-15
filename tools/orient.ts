import { StrokeRecognizer } from '../src/recognizer/StrokeRecognizer';
import { SPELL_IDS } from '../src/config/spells';
import { NEGATIVE_KINDS, generate, generateNegative, makeRng } from '../tests/recognizer/synthetic';
const rec = new StrokeRecognizer(); const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]!.toFixed(1); };
const r = makeRng(1001);
for (const noise of ['normal', 'sloppy'] as const) { console.log('--', noise);
  for (const sp of SPELL_IDS) { const tilt: number[] = [], tor: number[] = []; for (let i = 0; i < 150; i++) { const f = rec.recognize(generate(sp, r, { noise })).features!; tilt.push(f.bboxAspect); tor.push(f.tortuosity); }
    console.log(sp.padEnd(10), 'bboxAspect p2', q(tilt, .02), 'p50', q(tilt, .5), 'p98', q(tilt, .98), '| tortuosity p2', q(tor, .02), 'p50', q(tor, .5), 'p98', q(tor, .98), 'max', q(tor, 1)); } }
console.log('negatives tortuosity'); for (const k of ['scribble', 'blob', 'figure8', 'circle', 'line'] as const) { const tor: number[] = []; for (let i = 0; i < 80; i++) tor.push(rec.recognize(generateNegative(k, r, { noise: 'normal' })).features?.tortuosity ?? 0); console.log(k.padEnd(10), 'p5', q(tor, .05), 'p50', q(tor, .5), 'p95', q(tor, .95)); }
