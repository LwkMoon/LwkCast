import { StrokeRecognizer } from '../src/recognizer/StrokeRecognizer';
import { generate, makeRng, type Noise } from '../tests/recognizer/synthetic';
import type { SpellId } from '../src/config/spells';
const spell = (process.argv[2] ?? 'arcflash') as SpellId; const noise = (process.argv[3] ?? 'normal') as Noise;
const rec = new StrokeRecognizer(); const r = makeRng(1001); let shown = 0; let fails = 0; const reasons: Record<string, number> = {};
for (let i = 0; i < 80; i++) {
  const s = generate(spell, r, { noise }); const res = rec.recognize(s);
  if (res.status === 'recognized' && res.spell === spell) continue;
  fails++; const own = res.candidates.find((c) => c.spell === spell)!; const f = res.features!;
  const why = res.reason ?? res.status; reasons[why] = (reasons[why] ?? 0) + 1;
  if (shown++ < 6 && f) console.log(`pts=${s.points.length} ${res.status} best=${res.bestGuess} reason="${res.reason}" own: d=${own.distance.toFixed(3)} pen=${own.penalty.toFixed(3)} score=${own.score.toFixed(3)} q=${res.quality} | corners=${f.corners} alt=${f.cornerAlternation.toFixed(2)} signedT=${f.signedTurns.toFixed(2)} absT=${f.absTurns.toFixed(2)} closure=${f.closure.toFixed(2)} lobes=${f.lobes} cross=${f.crossings} wind=${f.windingTurns.toFixed(2)} mono=${f.radialMonotonicity.toFixed(2)}`);
}
console.log(spell, noise, 'fails', fails, reasons);
