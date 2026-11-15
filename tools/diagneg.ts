import { StrokeRecognizer } from '../src/recognizer/StrokeRecognizer';
import { NEGATIVE_KINDS, generate, generateNegative, makeRng } from '../tests/recognizer/synthetic';
import { SPELL_IDS } from '../src/config/spells';
const rec = new StrokeRecognizer(); const r = makeRng(1001);
const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]!.toFixed(3); };
console.log('POSITIVES (normal): best-spell distance / penalty / score quantiles [p50 p90 p95 max]');
for (const sp of SPELL_IDS) { const d: number[] = [], pe: number[] = [], sc: number[] = [];
  for (let i = 0; i < 100; i++) { const res = rec.recognize(generate(sp, r, { noise: 'normal' })); const c = res.candidates.find((x) => x.spell === sp)!; d.push(c.distance); pe.push(c.penalty); sc.push(c.score); }
  console.log(sp.padEnd(10), 'dist', q(d, .5), q(d, .9), q(d, .95), q(d, 1), '| pen', q(pe, .5), q(pe, .9), q(pe, 1), '| score', q(sc, .5), q(sc, .9), q(sc, .95), q(sc, 1)); }
console.log('\nNEGATIVES (normal): what wins, with score quantiles');
for (const k of NEGATIVE_KINDS) { const wins: Record<string, number> = {}; const sc: number[] = []; const di: number[] = [];
  for (let i = 0; i < 60; i++) { const res = rec.recognize(generateNegative(k, r, { noise: 'normal' })); const b = res.candidates[0]; if (!b) continue; wins[b.spell] = (wins[b.spell] ?? 0) + 1; sc.push(b.score); di.push(b.distance); }
  console.log(k.padEnd(13), JSON.stringify(wins), 'score p5', q(sc, .05), 'p50', q(sc, .5), '| dist p5', q(di, .05), 'p50', q(di, .5)); }
