import { preprocess } from '../src/recognizer/preprocessing';
import { extractFeatures } from '../src/recognizer/features';
import { generate, makeRng } from '../tests/recognizer/synthetic';
import { resampleByArcLength, wrapAngle } from '../src/utils/geometry';
const r = makeRng(1001); let shown = 0; const deg = (x: number) => Math.round((x * 180) / Math.PI);
for (let i = 0; i < 300 && shown < 5; i++) {
  const s = generate('stoneward', r, { noise: 'normal' }); const pre = preprocess(s); if (!pre.ok) continue;
  const f = extractFeatures(pre.points, pre.pathLength); if (f.corners !== 3) continue; shown++;
  const c = resampleByArcLength(pre.points, 32); const h: number[] = []; for (let k = 0; k < 31; k++) h.push(Math.atan2(c[k + 1]!.y - c[k]!.y, c[k + 1]!.x - c[k]!.x));
  const gap = Math.hypot(c[0]!.x - c[31]!.x, c[0]!.y - c[31]!.y) / pre.diagonal; const t: number[] = []; for (let k = 0; k < 30; k++) t.push(wrapAngle(h[k + 1]! - h[k]!)); if (gap > 0.12) t.push(wrapAngle(Math.atan2(c[0]!.y - c[31]!.y, c[0]!.x - c[31]!.x) - h[30]!)), t.push(wrapAngle(h[0]! - Math.atan2(c[0]!.y - c[31]!.y, c[0]!.x - c[31]!.x))); else t.push(wrapAngle(h[0]! - h[30]!));
  console.log(`gap=${gap.toFixed(2)} total=${deg(t.reduce((a, b) => a + b, 0))}\n  joints: ${t.map(deg).join(' ')}`);
}
