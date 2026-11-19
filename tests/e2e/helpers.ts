import type { Page } from '@playwright/test';

export type P = [number, number];
export const TRIANGLE: P[] = [[0.5, 0.3], [0.65, 0.62], [0.35, 0.62], [0.5, 0.3]];
export const SQUARE: P[] = [[0.36, 0.3], [0.64, 0.3], [0.64, 0.6], [0.36, 0.6], [0.36, 0.3]];
export const ZIGZAG: P[] = [[0.3, 0.55], [0.4, 0.35], [0.5, 0.55], [0.6, 0.35], [0.7, 0.55]];

/** Draw a polyline on the play surface with real pointer events (hold, drag, release). */
export async function draw(page: Page, path: P[], opts: { steps?: number; pointer?: 'mouse' | 'touch' } = {}): Promise<void> {
  const box = (await page.locator('.stage').boundingBox())!;
  const pt = ([x, y]: P) => ({ x: box.x + x * box.width, y: box.y + y * box.height });
  const dense: P[] = [];
  const steps = opts.steps ?? 14;
  for (let i = 0; i < path.length - 1; i++) for (let s = 0; s < steps; s++) { const t = s / steps; dense.push([path[i]![0] + (path[i + 1]![0] - path[i]![0]) * t, path[i]![1] + (path[i + 1]![1] - path[i]![1]) * t]); }
  dense.push(path[path.length - 1]!);
  if (opts.pointer === 'touch') {
    const cdp = await page.context().newCDPSession(page);
    const send = (type: string, p?: { x: number; y: number }) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
    await send('touchStart', pt(dense[0]!));
    for (const d of dense.slice(1)) await send('touchMove', pt(d));
    await send('touchEnd');
    return;
  }
  const first = pt(dense[0]!);
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const d of dense.slice(1)) { const p = pt(d); await page.mouse.move(p.x, p.y); }
  await page.mouse.up();
}

/** Test hooks: the app exposes its services on window.__sigil (no secrets). */
export const sigil = <T,>(page: Page, fn: (s: any) => T): Promise<T> => page.evaluate(fn as never, undefined as never) as Promise<T>; // eslint-disable-line @typescript-eslint/no-explicit-any
export const call = <T,>(page: Page, src: string): Promise<T> => page.evaluate(`(() => { const s = window.__sigil; ${src} })()`) as Promise<T>;
