import { composeWave } from '../src/game/WaveManager';
import { mulberry32 } from '../src/game/GameEngine';
for (const n of [1, 2, 3, 4, 6, 7, 9, 11, 12, 14]) {
  const r = mulberry32(100 + n); const { spawns } = composeWave(n, r);
  const counts: Record<string, number> = {}; spawns.forEach((s) => (counts[s.kind] = (counts[s.kind] ?? 0) + 1));
  const dur = spawns.length ? spawns[spawns.length - 1]!.at : 0;
  console.log(`wave ${String(n).padStart(2)}: ${String(spawns.length).padStart(2)} spawns over ${dur.toFixed(1)}s`, JSON.stringify(counts));
}
const bad = (() => { let s = 84; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); })();
console.log('the test LCG, first 8 values:', Array.from({ length: 8 }, () => bad().toFixed(3)).join(' '));
