import { SPELL_IDS, type SpellId } from '@/config/spells';
import { boundingBox, resampleByArcLength, rotateAround, type Pt } from '@/utils/geometry';
import { normalizeToUnitBox, smoothResampled } from '../preprocessing';
import { GLYPHS, type GlyphFamily } from './glyphs';

export interface Template {
  spell: SpellId;
  points: Pt[];
}

export const TEMPLATE_POINTS = 64;

/** Same pipeline the stroke goes through: resample → smooth → normalise. */
function prepare(path: Pt[]): Pt[] {
  return normalizeToUnitBox(smoothResampled(resampleByArcLength(path, TEMPLATE_POINTS), 2));
}

function expandFamily(f: GlyphFamily): Template[] {
  const out: Template[] = [];
  const centre = { x: 0.5, y: 0.5 };
  for (const base of f.variants) {
    for (const deg of f.rotations) {
      const rotated = rotateAround(base, (deg * Math.PI) / 180, centre);
      out.push({ spell: f.spell, points: prepare(rotated) });
      if (f.mirror) out.push({ spell: f.spell, points: prepare(rotated.map((q) => ({ x: 1 - q.x, y: q.y }))) });
    }
  }
  return out;
}

let cache: Map<SpellId, Template[]> | null = null;

export function getTemplates(): Map<SpellId, Template[]> {
  if (cache) return cache;
  const m = new Map<SpellId, Template[]>();
  for (const id of SPELL_IDS) m.set(id, []);
  for (const fam of GLYPHS) m.get(fam.spell)!.push(...expandFamily(fam));
  for (const [, list] of m) {
    for (const t of list) {
      const b = boundingBox(t.points);
      if (t.points.length !== TEMPLATE_POINTS || !Number.isFinite(b.w) || b.w > 1.01 || b.h > 1.01) throw new Error('Bad template');
    }
  }
  cache = m;
  return m;
}

export function templateCount(): number {
  let n = 0;
  for (const [, l] of getTemplates()) n += l.length;
  return n;
}

/** Idealised glyph outline for each spell, in the unit box, used for the practice ghost and Grimoire art. */
export function idealOutline(spell: SpellId): Pt[] {
  const fam = GLYPHS.find((g) => g.spell === spell)!;
  return fam.variants[0]!.map((p) => ({ ...p }));
}
