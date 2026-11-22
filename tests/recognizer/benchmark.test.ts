import { describe, expect, it } from 'vitest';
import { SPELL_IDS } from '@/config/spells';
import { formatReport, runBenchmark } from './benchmark';

/**
 * Repeatable recognition benchmark. Seed 9001 was NOT used while tuning thresholds (tuning used seed 1001);
 * it is the held-out set the numbers in the docs come from. Synthetic data only: real human strokes can be
 * added under tests/recognizer/fixtures/human (see docs/RECOGNITION.md) and evaluated by human.test.ts.
 */
describe('recognition benchmark (held-out seed 9001)', () => {
  const PER = 80;
  const clean = runBenchmark(9001, 'clean', PER, 40);
  const normal = runBenchmark(9001, 'normal', PER, 40);
  const sloppy = runBenchmark(9001, 'sloppy', PER, 40);
  const verbose = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.LWKCAST_VERBOSE;
  if (verbose) console.log([clean, normal, sloppy].map(formatReport).join('\n\n'));

  it('clean and deliberate drawings are classified correctly at least 95% of the time (target: 90%)', () => {
    expect(clean.accuracy).toBeGreaterThanOrEqual(0.95);
    expect(normal.accuracy).toBeGreaterThanOrEqual(0.95);
  });
  it('every individual spell reaches at least 90% on deliberate drawings', () => {
    for (const s of SPELL_IDS) { expect(clean.perSpell[s].accuracy).toBeGreaterThanOrEqual(0.9); expect(normal.perSpell[s].accuracy).toBeGreaterThanOrEqual(0.9); }
  });
  it('wrong-spell confusions are rare: misclassification under 2% on deliberate drawings', () => {
    const wrong = (b: typeof normal) => Object.entries(b.confusion).filter(([k]) => { const [t, p] = k.split('->'); return t !== p && (SPELL_IDS as readonly string[]).includes(p!); }).reduce((a, [, v]) => a + v, 0) / b.total;
    expect(wrong(clean)).toBeLessThan(0.02);
    expect(wrong(normal)).toBeLessThan(0.02);
  });
  it('false-positive rate on non-glyph drawings stays under 5% at deliberate noise', () => {
    expect(clean.negatives.falsePositiveRate).toBeLessThan(0.05);
    expect(normal.negatives.falsePositiveRate).toBeLessThan(0.05);
  });
  it('ambiguous classifications are under 3% on deliberate drawings', () => {
    expect(clean.ambiguousRate).toBeLessThan(0.03);
    expect(normal.ambiguousRate).toBeLessThan(0.03);
  });
  it('sloppy drawings degrade gracefully (documented weakness, regression floor 75%)', () => {
    expect(sloppy.accuracy).toBeGreaterThanOrEqual(0.75);
  });
  it('quality separates clean from sloppy drawings (graded scale is informative)', () => {
    expect(clean.quality.mean).toBeGreaterThan(normal.quality.mean);
    expect(normal.quality.mean).toBeGreaterThan(sloppy.quality.mean);
  });
});
