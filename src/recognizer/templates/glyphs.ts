import type { SpellId } from '@/config/spells';
import { polylineFrom, type Pt } from '@/utils/geometry';

/**
 * Ideal glyphs. Each spell has several variants (human proportions differ) and an explicit
 * orientation policy: which rotations / mirrors are treated as the same spell. Matching uses an
 * order-free chamfer distance, so drawing direction and start point never matter.
 */
export interface GlyphFamily {
  spell: SpellId;
  variants: Pt[][];
  /** Rotation offsets (degrees) the spell tolerates. Narrow on purpose where rotation would change identity. */
  rotations: number[];
  /** Also accept the mirror image (e.g. an S drawn backwards). */
  mirror: boolean;
}

const range = (from: number, to: number, step: number): number[] => {
  const out: number[] = [];
  for (let a = from; a <= to + 1e-9; a += step) out.push(a);
  return out;
};

function spiral(turns: number, r0 = 1, r1 = 0.08, n = 80): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const a = t * turns * 2 * Math.PI;
    const r = r0 + (r1 - r0) * t;
    return { x: 0.5 + 0.5 * r * Math.cos(a), y: 0.5 + 0.5 * r * Math.sin(a) };
  });
}

function sine(n = 40, amp = 0.5): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return { x: 0.5 - amp * Math.sin(t * 2 * Math.PI), y: t };
  });
}

function circularS(n = 48): Pt[] {
  // Two stacked elliptical bowls of opposite sense that meet tangentially at the centre: a "round" S.
  const deg = Math.PI / 180;
  const pts: Pt[] = [];
  const half = n / 2;
  for (let i = 0; i < half; i++) {
    const a = (-30 - (i / (half - 1)) * 240) * deg; // top bowl: over the top, down the left side
    pts.push({ x: 0.5 + 0.5 * Math.cos(a), y: 0.25 + 0.25 * Math.sin(a) });
  }
  for (let i = 1; i < half; i++) {
    const a = (-90 + (i / (half - 1)) * 240) * deg; // bottom bowl: round the right side, back along the bottom
    pts.push({ x: 0.5 + 0.5 * Math.cos(a), y: 0.75 + 0.25 * Math.sin(a) });
  }
  return pts;
}

function zigzag(segments: number): Pt[] {
  return Array.from({ length: segments + 1 }, (_, i) => ({ x: i / segments, y: i % 2 === 0 ? 0.9 : 0.1 }));
}

const closeLoop = (p: Pt[]): Pt[] => [...p, p[0]!];

export const GLYPHS: GlyphFamily[] = [
  {
    spell: 'cinder',
    // A triangle is a triangle in any orientation, so the whole circle of rotations is allowed.
    rotations: range(0, 345, 15),
    mirror: false,
    variants: [
      closeLoop(polylineFrom([[0.5, 0], [1, 1], [0, 1]])),
      closeLoop(polylineFrom([[0.22, 0], [1, 1], [0, 1]])),
      closeLoop(polylineFrom([[0, 0], [1, 1], [0, 1]])),
    ],
  },
  {
    spell: 'stoneward',
    // Squares are 4-fold symmetric; ±45° covers every orientation including the diamond.
    rotations: range(-45, 45, 15),
    mirror: false,
    variants: [
      closeLoop(polylineFrom([[0, 0], [1, 0], [1, 1], [0, 1]])),
      // Slightly trapezoidal squares are common in hand drawing.
      closeLoop(polylineFrom([[0.08, 0], [0.94, 0.04], [1, 1], [0, 0.96]])),
    ],
  },
  {
    spell: 'undertow',
    rotations: range(0, 330, 30),
    mirror: true, // clockwise and counter-clockwise
    variants: [spiral(2), spiral(1.5), spiral(2.6, 1, 0.06, 100)],
  },
  {
    spell: 'gale',
    // Rotating an S by ~90° turns it into a wave, so tolerance stays narrow.
    rotations: range(-30, 30, 10),
    mirror: true,
    variants: [sine(), circularS(), sine(40, 0.32)],
  },
  {
    spell: 'arcflash',
    rotations: range(-30, 30, 10),
    mirror: true,
    variants: [zigzag(4), zigzag(5), zigzag(6)],
  },
  {
    spell: 'null',
    // The Null glyph is a single stroke: ↘ diagonal, back along an edge, ↗ diagonal. It crosses itself once.
    // All 90° turns and mirrors of it are the same sigil (4 rotations x mirror); ±12° tolerance on each.
    rotations: [-12, 0, 12, 78, 90, 102, 168, 180, 192, 258, 270, 282],
    mirror: true,
    variants: [
      polylineFrom([[0, 0], [1, 1], [0, 1], [1, 0]]),
      polylineFrom([[0, 0], [1, 0.88], [0.05, 1], [1, 0.08]]),
    ],
  },
];
