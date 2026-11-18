import type { CursorSample, InputAdapter, InputHandlers, InputMode, TrackingStatus } from './types';

/** The slice of an element PointerInput needs; real DOM elements satisfy it, and tests can fake it. */
export interface PointerTarget {
  // `any`: DOM listeners are contravariant in the event type; PointerInput narrows the event itself.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  addEventListener(type: string, fn: (e: any) => void, opts?: unknown): void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  removeEventListener(type: string, fn: (e: any) => void, opts?: unknown): void;
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  setPointerCapture?(id: number): void;
  releasePointerCapture?(id: number): void;
}

export interface PointerLike {
  pointerId: number;
  pointerType: string;
  clientX: number;
  clientY: number;
  button?: number;
  isPrimary?: boolean;
  timeStamp: number;
  preventDefault(): void;
}

/**
 * Hold-and-drag drawing via Pointer Events. One implementation serves mouse and touch: they differ only in which
 * pointer types they accept. Emits the shared stroke events; knows nothing about spells.
 */
export class PointerInput implements InputAdapter {
  private handlers: InputHandlers | null = null;
  private activeId: number | null = null;
  private cursor: CursorSample = { x: 0.5, y: 0.5, active: false, visible: false };
  private started = false;
  private bound: Array<[string, (e: any) => void]> = [];

  constructor(readonly mode: InputMode, private target: PointerTarget, private accepts: (type: string) => boolean) {}

  setHandlers(h: InputHandlers): void { this.handlers = h; }
  getCursor(): CursorSample { return this.cursor; }
  getTrackingStatus(): TrackingStatus {
    return { mode: this.mode, state: this.started ? 'tracking' : 'idle', message: this.started ? (this.mode === 'touch' ? 'Touch ready' : 'Mouse ready') : 'Stopped' };
  }

  private norm(e: PointerLike): { x: number; y: number } {
    const r = this.target.getBoundingClientRect();
    const w = r.width || 1, h = r.height || 1;
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / w)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / h)) };
  }

  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    const on = (type: string, fn: (e: PointerLike) => void) => {
      const f = fn as unknown as (e: any) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
      this.target.addEventListener(type, f, { passive: false });
      this.bound.push([type, f]);
    };
    on('pointerdown', (e) => {
      if (!this.accepts(e.pointerType)) return;
      if (e.pointerType === 'mouse' && e.button !== undefined && e.button !== 0) return;
      if (this.activeId !== null) return; // a second finger / button never hijacks the stroke
      e.preventDefault();
      this.activeId = e.pointerId;
      try { this.target.setPointerCapture?.(e.pointerId); } catch { /* element may not support capture */ }
      const p = this.norm(e);
      this.cursor = { ...p, active: true, visible: true };
      this.handlers?.onStrokeStart({ ...p, t: e.timeStamp }, this.mode);
    });
    on('pointermove', (e) => {
      if (!this.accepts(e.pointerType)) return;
      const p = this.norm(e);
      if (this.activeId === e.pointerId) {
        e.preventDefault();
        this.cursor = { ...p, active: true, visible: true };
        this.handlers?.onStrokePoint({ ...p, t: e.timeStamp });
      } else if (this.activeId === null && e.pointerType === 'mouse') {
        this.cursor = { ...p, active: false, visible: true }; // hover cursor for the mouse
      }
    });
    const release = (cancel: boolean) => (e: PointerLike) => {
      if (this.activeId !== e.pointerId) return;
      this.activeId = null;
      try { this.target.releasePointerCapture?.(e.pointerId); } catch { /* already released */ }
      this.cursor = { ...this.cursor, active: false, visible: e.pointerType === 'mouse' };
      if (cancel) this.handlers?.onStrokeCancel();
      else this.handlers?.onStrokeEnd();
    };
    on('pointerup', release(false));
    on('pointercancel', release(true)); // OS gesture, palm rejection, scroll takeover: never cast from a cancelled stroke
    on('lostpointercapture', release(true));
  }

  stop(): void {
    if (!this.started) return;
    for (const [t, f] of this.bound) this.target.removeEventListener(t, f);
    this.bound = [];
    this.started = false;
    if (this.activeId !== null) {
      this.activeId = null;
      this.handlers?.onStrokeCancel();
    }
    this.cursor = { ...this.cursor, active: false, visible: false };
  }
}
