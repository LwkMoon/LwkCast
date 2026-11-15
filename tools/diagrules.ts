import { StrokeRecognizer } from '../src/recognizer/StrokeRecognizer';
import { RULES } from '../src/recognizer/rules';
import { generate, makeRng } from '../tests/recognizer/synthetic';
import type { SpellId } from '../src/config/spells';
const rec = new StrokeRecognizer(); const r = makeRng(1001);
for (const sp of ['cinder', 'stoneward', 'gale', 'arcflash'] as SpellId[]) {
  const fired: Record<string, { n: number; sum: number; vals: number[] }> = {}; const N = 100;
  for (let i = 0; i < N; i++) { const res = rec.recognize(generate(sp, r, { noise: 'normal' })); const f = res.features!;
    for (const rule of RULES[sp]) { const v = f[rule.feature] as number; let viol = 0; if (rule.min !== undefined && v < rule.min) viol += rule.min - v; if (rule.max !== undefined && v > rule.max) viol += v - rule.max;
      if (viol > 0) { const k = rule.feature; (fired[k] ??= { n: 0, sum: 0, vals: [] }); fired[k]!.n++; fired[k]!.sum += viol * rule.weight; fired[k]!.vals.push(+v.toFixed(2)); } } }
  console.log(sp, Object.entries(fired).map(([k, v]) => `${k}: fired ${v.n}/${N}, avg pen ${(v.sum / v.n).toFixed(3)}, vals ${v.vals.slice(0, 12).join(',')}`).join('\n   '));
}
