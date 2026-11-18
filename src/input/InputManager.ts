import type { CursorSample, InputAdapter, InputHandlers, InputMode, Stroke, StrokePoint, TrackingStatus, Viewport } from './types';

const MAX_POINTS = 3000;

type Cb<A extends unknown[] = []> = (...a: A) => void;

/**
 * Owns the active input adapter and turns its events into one stream of `Stroke` objects.
 * Mouse, touch and webcam are indistinguishable downstream: same events, same normalised stroke.
 */
export class InputManager {
  private adapters = new Map<InputMode, InputAdapter>();
  private active: InputAdapter | null = null;
  private current: Stroke | null = null;
  private nextId = 1;
  private cbs = {
    start: new Set<Cb<[StrokePoint, InputMode]>>(), point: new Set<Cb<[StrokePoint]>>(), end: new Set<Cb>(), cancel: new Set<Cb>(),
    stroke: new Set<Cb<[Stroke]>>(), status: new Set<Cb<[TrackingStatus]>>(),
  };

  constructor(private getViewport: () => Viewport) {}

  register(adapter: InputAdapter): void {
    this.adapters.set(adapter.mode, adapter);
    const h: InputHandlers = {
      onStrokeStart: (p, src) => this.begin(adapter, p, src),
      onStrokePoint: (p) => this.push(adapter, p),
      onStrokeEnd: () => this.finish(adapter),
      onStrokeCancel: () => this.abort(adapter),
    };
    adapter.setHandlers(h);
  }

  get mode(): InputMode | null { return this.active?.mode ?? null; }
  get strokeInProgress(): Stroke | null { return this.current; }

  /** Activate an adapter. A stroke in progress on the previous one is cancelled, never cast. */
  async start(mode: InputMode): Promise<TrackingStatus> {
    const next = this.adapters.get(mode);
    if (!next) throw new Error(`No input adapter registered for "${mode}"`);
    // Asking for the mode that is already running must never tear it down (that would drop a live camera).
    if (this.active === next && !['idle', 'denied', 'unavailable', 'error'].includes(next.getTrackingStatus().state)) return next.getTrackingStatus();
    this.stop();
    this.active = next;
    try { await next.start(); } finally { this.emitStatus(); }
    return next.getTrackingStatus();
  }

  stop(): void {
    if (this.current) this.cancelCurrent();
    this.active?.stop();
    this.active = null;
    this.emitStatus();
  }

  getTrackingStatus(): TrackingStatus {
    return this.active?.getTrackingStatus() ?? { mode: 'mouse', state: 'idle', message: 'No input active' };
  }
  getCursor(): CursorSample { return this.active?.getCursor() ?? { x: 0.5, y: 0.5, active: false, visible: false }; }

  /* subscriptions (each returns an unsubscribe) */
  onStrokeStart(cb: Cb<[StrokePoint, InputMode]>): () => void { this.cbs.start.add(cb); return () => this.cbs.start.delete(cb); }
  onStrokePoint(cb: Cb<[StrokePoint]>): () => void { this.cbs.point.add(cb); return () => this.cbs.point.delete(cb); }
  onStrokeEnd(cb: Cb): () => void { this.cbs.end.add(cb); return () => this.cbs.end.delete(cb); }
  onStrokeCancel(cb: Cb): () => void { this.cbs.cancel.add(cb); return () => this.cbs.cancel.delete(cb); }
  /** Fired once per completed stroke with the full normalised stroke. */
  onStroke(cb: Cb<[Stroke]>): () => void { this.cbs.stroke.add(cb); return () => this.cbs.stroke.delete(cb); }
  onStatus(cb: Cb<[TrackingStatus]>): () => void { this.cbs.status.add(cb); return () => this.cbs.status.delete(cb); }
  emitStatus(): void { const s = this.getTrackingStatus(); for (const c of this.cbs.status) c(s); }

  /* internals: events from a non-active adapter are ignored */
  private begin(a: InputAdapter, p: StrokePoint, source: InputMode): void {
    if (a !== this.active) return;
    if (this.current) this.cancelCurrent();
    this.current = { id: this.nextId++, source, viewport: { ...this.getViewport() }, points: [p] };
    for (const c of this.cbs.start) c(p, source);
  }
  private push(a: InputAdapter, p: StrokePoint): void {
    if (a !== this.active || !this.current) return;
    if (this.current.points.length >= MAX_POINTS) return;
    this.current.points.push(p);
    for (const c of this.cbs.point) c(p);
  }
  private finish(a: InputAdapter): void {
    if (a !== this.active || !this.current) return;
    const s = this.current;
    this.current = null;
    for (const c of this.cbs.end) c();
    for (const c of this.cbs.stroke) c(s);
  }
  private abort(a: InputAdapter): void { if (a === this.active && this.current) this.cancelCurrent(); }
  private cancelCurrent(): void { this.current = null; for (const c of this.cbs.cancel) c(); }
}
