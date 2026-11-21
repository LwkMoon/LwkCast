// Recognizer latency (Node, this machine). Run: tsx tools/perf.ts
import { StrokeRecognizer } from '../src/recognizer/StrokeRecognizer';
import { SPELL_IDS } from '../src/config/spells';
import { generate, makeRng } from '../tests/recognizer/synthetic';
const rec = new StrokeRecognizer(); const r = makeRng(5); const strokes = SPELL_IDS.flatMap((s) => Array.from({ length: 50 }, () => generate(s, r, { noise: 'normal' })));
for (const s of strokes.slice(0, 30)) rec.recognize(s); // warm-up (JIT + template build)
const t: number[] = []; for (const s of strokes) { const t0 = performance.now(); rec.recognize(s); t.push(performance.now() - t0); }
t.sort((a, b) => a - b); const pts = strokes.map((s) => s.points.length).sort((a, b) => a - b);
console.log(`recognitions: ${t.length}  points/stroke: median ${pts[pts.length >> 1]} max ${pts.at(-1)}`);
console.log(`latency ms  mean ${(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2)}  p50 ${t[t.length >> 1]!.toFixed(2)}  p95 ${t[Math.floor(t.length * 0.95)]!.toFixed(2)}  max ${t.at(-1)!.toFixed(2)}`);
