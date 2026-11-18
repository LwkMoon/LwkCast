import type { Landmark } from '@/input/GestureDetector';
import type { HandFrame } from '@/input/HandStrokeProcessor';
import type { PointerLike, PointerTarget } from '@/input/PointerInput';
import type { Stroke } from '@/input/types';

export class FakeTarget implements PointerTarget {
  listeners = new Map<string, Array<(e: any) => void>>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  captured: number[] = [];
  released: number[] = [];
  constructor(public rect = { left: 0, top: 0, width: 1000, height: 500 }) {}
  addEventListener(type: string, fn: (e: any) => void): void // eslint-disable-line @typescript-eslint/no-explicit-any
   { this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]); }
  removeEventListener(type: string, fn: (e: any) => void): void // eslint-disable-line @typescript-eslint/no-explicit-any
   { this.listeners.set(type, (this.listeners.get(type) ?? []).filter((f) => f !== fn)); }
  getBoundingClientRect(): { left: number; top: number; width: number; height: number } { return this.rect; }
  setPointerCapture(id: number): void { this.captured.push(id); }
  releasePointerCapture(id: number): void { this.released.push(id); }
  get listenerCount(): number { let n = 0; for (const l of this.listeners.values()) n += l.length; return n; }
  fire(type: string, e: Partial<PointerLike> & { pointerType?: string }): { prevented: boolean } {
    let prevented = false;
    const ev: PointerLike = { pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 0, button: 0, timeStamp: 0, preventDefault: () => { prevented = true; }, ...e };
    for (const f of this.listeners.get(type) ?? []) (f as (x: PointerLike) => void)(ev);
    return { prevented };
  }
}

/** Landmark set whose thumb/index midpoint is at (mx,my) in camera coords; `pinched` closes the fingers. */
export function hand(mx: number, my: number, pinched: boolean, scale = 1, aspect = 1): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const palm = 0.15 * scale;
  lm[0] = { x: mx, y: my + palm * 2.2, z: 0 }; // wrist
  lm[9] = { x: mx, y: my + palm * 1.2, z: 0 }; // middle knuckle  → palm size = palm
  // Horizontal camera-space distances are divided by the frame aspect so the hand is physically the same shape on any frame.
  const gap = (pinched ? 0.13 * palm : 1.0 * palm) / aspect;
  lm[4] = { x: mx - gap / 2, y: my, z: 0 };
  lm[8] = { x: mx + gap / 2, y: my, z: 0 };
  return lm;
}

/**
 * Re-describe a mouse-style stroke as webcam frames: hand opens, pinches along the path, opens again.
 * Viewport and video have the same aspect so `cover` is the identity; the camera image is mirrored.
 */
export function strokeToHandFrames(s: Stroke, fps = 30): HandFrame[] {
  const dt = 1000 / fps;
  const frames: HandFrame[] = [];
  let t = 0;
  const first = s.points[0]!, last = s.points[s.points.length - 1]!;
  const cam = (x: number) => 1 - x; // mirrored preview
  const aspect = s.viewport.width / s.viewport.height;
  for (let i = 0; i < 3; i++) frames.push({ t: (t += dt), landmarks: hand(cam(first.x), first.y, false, 1, aspect) });
  for (const p of s.points) frames.push({ t: (t += dt), landmarks: hand(cam(p.x), p.y, true, 1, aspect) });
  for (let i = 0; i < 4; i++) frames.push({ t: (t += dt), landmarks: hand(cam(last.x), last.y, false, 1, aspect) });
  return frames;
}
