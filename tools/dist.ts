import { StrokeRecognizer } from '../src/recognizer/StrokeRecognizer';
import { SPELL_IDS } from '../src/config/spells';
import { generate, makeRng, type Noise } from '../tests/recognizer/synthetic';
const rec = new StrokeRecognizer(); const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]!.toFixed(3); };
for (const noise of ['clean', 'normal', 'sloppy'] as Noise[]) { const r = makeRng(1001); const d: number[] = [], sc: number[] = [];
  for (const sp of SPELL_IDS) for (let i = 0; i < 100; i++) { const res = rec.recognize(generate(sp, r, { noise })); const c = res.candidates.find((x) => x.spell === sp)!; d.push(c.distance); sc.push(c.score); }
  console.log(noise.padEnd(7), 'distance p10', q(d, .1), 'p50', q(d, .5), 'p90', q(d, .9), 'p98', q(d, .98), '| score p50', q(sc, .5), 'p90', q(sc, .9), 'p95', q(sc, .95), 'p98', q(sc, .98), 'p99', q(sc, .99)); }
