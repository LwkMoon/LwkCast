import { SPELL_IDS, type SpellId } from '@/config/spells';
import type { Stroke } from '@/input/types';
import type { Pt } from '@/utils/geometry';
import { extractFeatures } from './features';
import { DEFAULT_CONFIG, preprocess } from './preprocessing';
import { rulePenalty } from './rules';
import { confidenceFromScores, gradeFor, qualityFromDistance } from './scoring';
import { getTemplates } from './templates';
import type { Candidate, RecognitionResult, RecognizerConfig } from './types';

/** Mean distance from each point of `a` to its nearest point in `b`. Aborts early past `limit`. */
const oneWay = (a: readonly Pt[], b: readonly Pt[], limit: number): number => {
  let sum = 0;
  const cap = limit * a.length;
  for (let i = 0; i < a.length; i++) {
    const ax = a[i]!.x, ay = a[i]!.y;
    let m = Infinity;
    for (let j = 0; j < b.length; j++) {
      const dx = ax - b[j]!.x, dy = ay - b[j]!.y;
      const d = dx * dx + dy * dy;
      if (d < m) m = d;
    }
    sum += Math.sqrt(m);
    if (sum > cap) return Infinity;
  }
  return sum / a.length;
};

/**
 * Symmetric chamfer distance: how far, on average, the drawn path strays from the glyph AND the glyph
 * from the drawn path. Independent of point correspondence, start point and drawing direction.
 */
export const chamferDistance = (a: readonly Pt[], b: readonly Pt[], cutoff = Infinity): number => {
  const d1 = oneWay(a, b, cutoff * 2);
  if (d1 === Infinity) return Infinity;
  const d2 = oneWay(b, a, cutoff * 2 - d1);
  if (d2 === Infinity) return Infinity;
  return (d1 + d2) / 2;
};

/**
 * Template-based unistroke recognizer.
 * Deterministic: depends only on the geometric path, not on timing, point density or input source.
 */
export class StrokeRecognizer {
  readonly config: RecognizerConfig;

  constructor(config: Partial<RecognizerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  recognize(stroke: Stroke): RecognitionResult {
    const pre = preprocess(stroke, this.config);
    if (!pre.ok) {
      return { status: pre.reason, confidence: 0, quality: 0, grade: 'Unrecognized', candidates: [], reason: pre.detail };
    }
    const features = extractFeatures(pre.points, pre.pathLength);
    const templates = getTemplates();

    const candidates: Candidate[] = SPELL_IDS.map((spell) => {
      let best = Infinity;
      for (const t of templates.get(spell)!) {
        const d = chamferDistance(pre.normalized, t.points, best);
        if (d < best) best = d;
      }
      const penalty = rulePenalty(spell, features);
      return { spell, distance: best, penalty, score: best + penalty };
    }).sort((a, b) => a.score - b.score);

    const best = candidates[0]!;
    const second = candidates[1]!;
    const confidence = confidenceFromScores(best.score, second.score);
    const quality = qualityFromDistance(best.distance);
    const grade = gradeFor(quality);
    const base = { confidence, quality, grade, candidates, features, bestGuess: best.spell as SpellId };

    if (best.score > this.config.maxScore) {
      return { ...base, status: 'unrecognized', grade: 'Unrecognized', reason: 'No glyph matches closely enough' };
    }
    if (second.score - best.score < this.config.minMargin) {
      return { ...base, status: 'ambiguous', reason: `Could be ${best.spell} or ${second.spell}` };
    }
    if (quality < this.config.qualityFloor) {
      return { ...base, status: 'unrecognized', grade: 'Unrecognized', reason: 'Too rough to read' };
    }
    return { ...base, status: 'recognized', spell: best.spell };
  }
}

let shared: StrokeRecognizer | null = null;
export function getRecognizer(): StrokeRecognizer {
  return (shared ??= new StrokeRecognizer());
}
