export interface Pt {
  x: number;
  y: number;
}

export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

export function pathLength(p: readonly Pt[]): number {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += dist(p[i - 1]!, p[i]!);
  return L;
}

export function boundingBox(p: readonly Pt[]): { minX: number; minY: number; maxX: number; maxY: number; w: number; h: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const q of p) {
    if (q.x < minX) minX = q.x;
    if (q.x > maxX) maxX = q.x;
    if (q.y < minY) minY = q.y;
    if (q.y > maxY) maxY = q.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

export function centroid(p: readonly Pt[]): Pt {
  let x = 0, y = 0;
  for (const q of p) { x += q.x; y += q.y; }
  return { x: x / p.length, y: y / p.length };
}

/**
 * Resample a polyline to exactly `n` points equally spaced by arc length.
 * Result depends only on the geometric path, never on how many input samples described it.
 */
export function resampleByArcLength(p: readonly Pt[], n: number): Pt[] {
  if (p.length === 0) return [];
  if (p.length === 1) return Array.from({ length: n }, () => ({ ...p[0]! }));
  const total = pathLength(p);
  if (total === 0) return Array.from({ length: n }, () => ({ ...p[0]! }));
  const step = total / (n - 1);
  const out: Pt[] = [{ ...p[0]! }];
  let acc = 0;
  let prev = p[0]!;
  let i = 1;
  while (i < p.length && out.length < n) {
    const cur = p[i]!;
    const d = dist(prev, cur);
    if (acc + d >= step && d > 0) {
      const t = (step - acc) / d;
      const q = { x: prev.x + t * (cur.x - prev.x), y: prev.y + t * (cur.y - prev.y) };
      out.push(q);
      prev = q;
      acc = 0;
    } else {
      acc += d;
      prev = cur;
      i++;
    }
  }
  const last = p[p.length - 1]!;
  while (out.length < n) out.push({ ...last });
  out.length = n;
  out[n - 1] = { ...last };
  return out;
}

/** Sample a parametric curve densely; helper for template construction. */
export function polylineFrom(points: ReadonlyArray<readonly [number, number]>): Pt[] {
  return points.map(([x, y]) => ({ x, y }));
}

export function rotateAround(p: readonly Pt[], angle: number, c: Pt): Pt[] {
  const cs = Math.cos(angle), sn = Math.sin(angle);
  return p.map((q) => {
    const x = q.x - c.x, y = q.y - c.y;
    return { x: x * cs - y * sn + c.x, y: x * sn + y * cs + c.y };
  });
}

/** Proper segment intersection (excludes touching endpoints). */
export function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
export const clamp01 = (v: number): number => clamp(v, 0, 1);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
