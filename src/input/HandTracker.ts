import type { Landmark } from './GestureDetector';

/** The subset of @mediapipe/tasks-vision this app uses (kept local so the loader stays a lazy dynamic import). */
interface HandLandmarkerLike {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): { landmarks: Array<Array<{ x: number; y: number; z: number }>> };
  close(): void;
}
interface MediapipeModule {
  FilesetResolver: { forVisionTasks(wasmPath: string): Promise<unknown> };
  HandLandmarker: { createFromOptions(fileset: unknown, options: Record<string, unknown>): Promise<HandLandmarkerLike> };
}

export interface HandTrackerOptions {
  /** URL of the folder holding the MediaPipe wasm files (self-hosted by default). */
  wasmPath: string;
  /** URL of hand_landmarker.task (self-hosted by default). */
  modelPath: string;
  /** Upper bound on detections per second. The game loop is independent of this. */
  targetFps: number;
}

export interface TrackerStats {
  /** Detections completed in the last second. */
  fps: number;
  /** Mean inference time (ms) over the last ~30 detections. */
  inferenceMs: number;
  delegate: 'GPU' | 'CPU' | null;
}

export class ModelLoadError extends Error { override name = 'ModelLoadError'; }
export class WebGLUnavailableError extends Error { override name = 'WebGLUnavailable'; }

/**
 * Wraps MediaPipe HandLandmarker. Detection runs on its own throttled schedule (video-frame callbacks), never inside
 * the render loop, and reports results through a callback instead of React state.
 *
 * Why not a Worker: MediaPipe Tasks Vision's browser bundle loads its wasm through script injection and WebGL, which is
 * not reliably supported inside module workers across browsers, and the capability could not be verified in this
 * environment. The measured, throttled main-thread loop below is the documented fallback; see docs/ARCHITECTURE.md.
 */
export class HandTracker {
  private landmarker: HandLandmarkerLike | null = null;
  private running = false;
  private videoCb: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastT = 0;
  private lastDetect = 0;
  private times: number[] = [];
  private stamps: number[] = [];
  delegate: 'GPU' | 'CPU' | null = null;

  constructor(private opts: HandTrackerOptions) {}

  async init(preferGpu = true): Promise<void> {
    let mod: MediapipeModule;
    try {
      mod = (await import('@mediapipe/tasks-vision')) as unknown as MediapipeModule;
    } catch (e) {
      throw new ModelLoadError(`Could not load the hand-tracking library: ${String(e)}`);
    }
    let fileset: unknown;
    try { fileset = await mod.FilesetResolver.forVisionTasks(this.opts.wasmPath); }
    catch (e) { throw new ModelLoadError(`Could not load MediaPipe runtime files: ${String(e)}`); }
    const make = (delegate: 'GPU' | 'CPU') => mod.HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: this.opts.modelPath, delegate },
      runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    if (preferGpu) {
      try { this.landmarker = await make('GPU'); this.delegate = 'GPU'; return; } catch { /* WebGL unavailable or blocked: fall back */ }
    }
    try { this.landmarker = await make('CPU'); this.delegate = 'CPU'; }
    catch (e) { throw new ModelLoadError(`Hand-tracking model failed to load: ${String(e)}`); }
  }

  get stats(): TrackerStats {
    const now = performance.now();
    const recent = this.stamps.filter((t) => now - t < 1000);
    const mean = this.times.length ? this.times.reduce((a, b) => a + b, 0) / this.times.length : 0;
    return { fps: recent.length, inferenceMs: mean, delegate: this.delegate };
  }

  start(video: HTMLVideoElement, onResult: (landmarks: Landmark[] | null, t: number) => void): void {
    if (!this.landmarker || this.running) return;
    this.running = true;
    const minInterval = 1000 / Math.max(5, this.opts.targetFps);
    const tick = () => {
      if (!this.running || !this.landmarker) return;
      const now = performance.now();
      if (video.readyState >= 2 && !video.paused && now - this.lastDetect >= minInterval - 2) {
        this.lastDetect = now;
        const t = Math.max(now, this.lastT + 1); // MediaPipe needs strictly increasing timestamps
        this.lastT = t;
        try {
          const t0 = performance.now();
          const r = this.landmarker.detectForVideo(video, t);
          const dt = performance.now() - t0;
          this.times.push(dt); if (this.times.length > 30) this.times.shift();
          this.stamps.push(now); if (this.stamps.length > 90) this.stamps.shift();
          onResult(r.landmarks[0] ?? null, now);
        } catch {
          onResult(null, now); // a bad frame must never kill the loop
        }
      }
      schedule();
    };
    const schedule = () => {
      if (!this.running) return;
      if ('requestVideoFrameCallback' in video) this.videoCb = (video as HTMLVideoElement & { requestVideoFrameCallback(cb: () => void): number }).requestVideoFrameCallback(tick);
      else this.timer = setTimeout(tick, minInterval / 2);
    };
    schedule();
  }

  stop(video?: HTMLVideoElement): void {
    this.running = false;
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (video && this.videoCb !== null && 'cancelVideoFrameCallback' in video) {
      (video as HTMLVideoElement & { cancelVideoFrameCallback(id: number): void }).cancelVideoFrameCallback(this.videoCb);
    }
    this.videoCb = null;
  }

  /** Release model and GPU resources. */
  dispose(): void {
    this.stop();
    try { this.landmarker?.close(); } catch { /* already closed */ }
    this.landmarker = null;
    this.delegate = null;
    this.times = [];
    this.stamps = [];
  }
}
