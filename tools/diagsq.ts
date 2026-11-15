import { StrokeRecognizer } from '../src/recognizer/StrokeRecognizer';
import { generate, makeRng } from '../tests/recognizer/synthetic';
const rec = new StrokeRecognizer(); const r = makeRng(1001); const hist: Record<string, number> = {}; const ex: string[] = [];
for (let i = 0; i < 200; i++) { const s = generate('stoneward', r, { noise: 'normal' }); const res = rec.recognize(s); const f = res.features!;
  hist[f.corners] = (hist[f.corners] ?? 0) + 1;
  if (f.corners !== 4 && ex.length < 8) ex.push(`corners=${f.corners} closure=${f.closure.toFixed(2)} absT=${f.absTurns.toFixed(2)} signed=${f.signedTurns.toFixed(2)} pts=${s.points.length} status=${res.status} cind=${res.candidates.find(c=>c.spell==='cinder')!.score.toFixed(3)} stone=${res.candidates.find(c=>c.spell==='stoneward')!.score.toFixed(3)}`); }
console.log('corner histogram (true square):', hist); console.log(ex.join('\n'));
const h2: Record<string, number> = {};
for (let i = 0; i < 200; i++) { const res = rec.recognize(generate('cinder', r, { noise: 'normal' })); h2[res.features!.corners] = (h2[res.features!.corners] ?? 0) + 1; }
console.log('corner histogram (true triangle):', h2);
