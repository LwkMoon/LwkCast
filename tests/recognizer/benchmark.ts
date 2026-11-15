import { SPELL_IDS, type SpellId } from '@/config/spells';
import { StrokeRecognizer } from '@/recognizer/StrokeRecognizer';
import { NEGATIVE_KINDS, generate, generateNegative, makeRng, type GenOptions, type Noise } from './synthetic';

export interface BenchReport {
  seed: number;
  noise: Noise;
  perClass: number;
  total: number;
  correct: number;
  accuracy: number;
  perSpell: Record<SpellId, { n: number; correct: number; accuracy: number }>;
  confusion: Record<string, number>; // "truth->predicted|ambiguous|unrecognized"
  ambiguousRate: number;
  rejectedRate: number;
  negatives: { n: number; falsePositives: number; falsePositiveRate: number; byKind: Record<string, number> };
  quality: { mean: number; p10: number; p50: number; p90: number };
}

export function runBenchmark(seed: number, noise: Noise, perClass = 120, negPerKind = 40, opts: GenOptions = {}): BenchReport {
  const rec = new StrokeRecognizer();
  const r = makeRng(seed);
  const perSpell = {} as BenchReport['perSpell'];
  const confusion: Record<string, number> = {};
  let correct = 0, total = 0, amb = 0, rej = 0;
  const q: number[] = [];
  for (const spell of SPELL_IDS) {
    let c = 0;
    for (let i = 0; i < perClass; i++) {
      const res = rec.recognize(generate(spell, r, { ...opts, noise }));
      total++;
      const pred = res.status === 'recognized' ? res.spell! : res.status;
      confusion[`${spell}->${pred}`] = (confusion[`${spell}->${pred}`] ?? 0) + 1;
      if (res.status === 'recognized' && res.spell === spell) { c++; correct++; q.push(res.quality); }
      if (res.status === 'ambiguous') amb++;
      if (res.status === 'unrecognized' || res.status === 'too-short') rej++;
    }
    perSpell[spell] = { n: perClass, correct: c, accuracy: c / perClass };
  }
  let fp = 0, nn = 0;
  const byKind: Record<string, number> = {};
  for (const kind of NEGATIVE_KINDS) {
    for (let i = 0; i < negPerKind; i++) {
      const res = rec.recognize(generateNegative(kind, r, { ...opts, noise }));
      nn++;
      if (res.status === 'recognized') { fp++; byKind[kind] = (byKind[kind] ?? 0) + 1; }
    }
  }
  q.sort((a, b) => a - b);
  const at = (p: number) => q[Math.floor(p * (q.length - 1))] ?? 0;
  return {
    seed, noise, perClass, total, correct, accuracy: correct / total, perSpell, confusion,
    ambiguousRate: amb / total, rejectedRate: rej / total,
    negatives: { n: nn, falsePositives: fp, falsePositiveRate: fp / nn, byKind },
    quality: { mean: q.reduce((a, b) => a + b, 0) / (q.length || 1), p10: at(0.1), p50: at(0.5), p90: at(0.9) },
  };
}

export function formatReport(b: BenchReport): string {
  const pct = (x: number) => (x * 100).toFixed(1) + '%';
  const lines = [
    `── noise=${b.noise} seed=${b.seed} (${b.perClass}/spell) ──`,
    `overall accuracy: ${pct(b.accuracy)} (${b.correct}/${b.total})   ambiguous: ${pct(b.ambiguousRate)}   rejected: ${pct(b.rejectedRate)}`,
    'per spell: ' + SPELL_IDS.map((s) => `${s} ${pct(b.perSpell[s].accuracy)}`).join(' | '),
    `false positives: ${pct(b.negatives.falsePositiveRate)} (${b.negatives.falsePositives}/${b.negatives.n})  by kind: ${JSON.stringify(b.negatives.byKind)}`,
    `quality of correct casts: mean ${b.quality.mean.toFixed(1)}  p10 ${b.quality.p10}  p50 ${b.quality.p50}  p90 ${b.quality.p90}`,
    'confusions: ' + Object.entries(b.confusion).filter(([k]) => { const [t, p] = k.split('->'); return t !== p; }).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join('  '),
  ];
  return lines.join('\n');
}
