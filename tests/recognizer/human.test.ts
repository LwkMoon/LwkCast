import { describe, expect, it } from 'vitest';
import { SPELL_IDS, type SpellId } from '@/config/spells';
import type { Stroke } from '@/input/types';
import { StrokeRecognizer } from '@/recognizer/StrokeRecognizer';

interface Sample { label: SpellId; source: Stroke['source']; viewport: Stroke['viewport']; points: Stroke['points'] }

// Vite statically replaces import.meta.glob; runtimes without it (the offline runner) fall through to "no samples".
let files: Record<string, Sample> = {};
try { files = import.meta.glob('./fixtures/human/*.json', { eager: true, import: 'default' }) as Record<string, Sample>; } catch { /* no glob support */ }

describe('real human strokes (exported from the Practice Chamber)', () => {
  const samples = Object.values(files).filter((s) => s && (SPELL_IDS as readonly string[]).includes(s.label) && Array.isArray(s.points));
  it(samples.length ? `evaluates ${samples.length} human samples` : 'no human samples yet (see docs/RECOGNITION.md); nothing to evaluate', () => {
    if (!samples.length) { expect(samples).toHaveLength(0); return; }
    const rec = new StrokeRecognizer();
    const per: Record<string, { n: number; ok: number }> = {};
    for (const s of samples) {
      const r = rec.recognize({ id: 1, source: s.source, viewport: s.viewport, points: s.points });
      const p = (per[s.label] ??= { n: 0, ok: 0 }); p.n++; if (r.status === 'recognized' && r.spell === s.label) p.ok++;
    }
    console.log('human accuracy:', Object.entries(per).map(([k, v]) => `${k} ${v.ok}/${v.n}`).join('  '));
    const total = Object.values(per).reduce((a, v) => a + v.n, 0), ok = Object.values(per).reduce((a, v) => a + v.ok, 0);
    expect(ok / total).toBeGreaterThanOrEqual(0.8); // regression floor, not a target: re-tune thresholds against this data
  });
});
