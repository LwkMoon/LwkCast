import { formatReport, runBenchmark } from '../tests/recognizer/benchmark';
const seed = Number(process.argv[2] ?? 9001);
const per = Number(process.argv[3] ?? 120);
for (const noise of ['clean', 'normal', 'sloppy'] as const) {
  const t0 = performance.now();
  console.log(formatReport(runBenchmark(seed, noise, per)));
  console.log(`(${((performance.now() - t0) / 1000).toFixed(1)}s)\n`);
}
