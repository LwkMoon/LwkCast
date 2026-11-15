import { StrokeRecognizer } from '../src/recognizer/StrokeRecognizer';
import { generateNegative, makeRng } from '../tests/recognizer/synthetic';
const rec = new StrokeRecognizer(); const r = makeRng(31); let shown = 0, n = 0, casts = 0;
for (let i = 0; i < 200; i++) { const res = rec.recognize(generateNegative('scribble', r, { noise: 'normal' })); n++; if (res.status === 'recognized') { casts++; const f = res.features!; const b = res.candidates[0]!; if (shown++ < 8) console.log(`${res.spell} d=${b.distance.toFixed(3)} pen=${b.penalty.toFixed(3)} q=${res.quality} | corners=${f.corners} lobes=${f.lobes} cross=${f.crossings} absT=${f.absTurns.toFixed(2)} signed=${f.signedTurns.toFixed(2)} closure=${f.closure.toFixed(2)} wind=${f.windingTurns.toFixed(2)} mono=${f.radialMonotonicity.toFixed(2)}`); } }
console.log(`scribble casts ${casts}/${n}`);
