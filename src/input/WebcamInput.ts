import { classifyCameraError } from './cameraErrors';
import { LM, pinchRatio, type Landmark } from './GestureDetector';
import { HandTracker } from './HandTracker';
import { HandStrokeProcessor, defaultHandConfig } from './HandStrokeProcessor';
import type { CursorSample, InputAdapter, InputHandlers, TrackingState, TrackingStatus, Viewport } from './types';

export interface CameraSettings {
  showSkeleton: boolean;
  sensitivity: number;
  pinchThreshold: number;
  smoothing: number;
}

export interface FrameInfo {
  t: number;
  landmarks: Landmark[] | null;
  pinchRatio: number | null;
  videoWidth: number;
  videoHeight: number;
}

export interface WebcamDeps {
  getViewport: () => Viewport;
  getSettings: () => CameraSettings;
  wasmPath: string;
  modelPath: string;
}

/**
 * Webcam adapter. The camera starts only when `start()` is called from an explicit user action. Everything it
 * knows about spells is nothing: it emits the same stroke events as the mouse. Frames never leave the device:
 * they go from the `<video>` element straight into the local model, and nothing here makes a network request
 * about them.
 */
export class WebcamInput implements InputAdapter {
  readonly mode = 'webcam' as const;
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private tracker: HandTracker;
  private processor: HandStrokeProcessor;
  private state: TrackingState = 'idle';
  private message = 'Camera off';
  private hint = '';
  private frameCbs = new Set<(f: FrameInfo) => void>();
  private latest: FrameInfo | null = null;
  private everSawHand = false;

  constructor(private deps: WebcamDeps) {
    this.tracker = new HandTracker({ wasmPath: deps.wasmPath, modelPath: deps.modelPath, targetFps: 30 });
    const s = deps.getSettings();
    const vp = deps.getViewport();
    this.processor = new HandStrokeProcessor({ ...defaultHandConfig(), viewWidth: vp.width, viewHeight: vp.height, sensitivity: s.sensitivity, smoothing: s.smoothing, pinchThreshold: s.pinchThreshold });
  }

  /** The `<video>` element that displays (and feeds) the camera. Owned by the UI layer. */
  setVideoElement(v: HTMLVideoElement | null): void { this.video = v; if (v && this.stream) this.attach(v); }
  getVideo(): HTMLVideoElement | null { return this.video; }
  getLatest(): FrameInfo | null { return this.latest; }
  getStats() { return this.tracker.stats; }
  getHint(): string { return this.hint; }
  onFrame(cb: (f: FrameInfo) => void): () => void { this.frameCbs.add(cb); return () => this.frameCbs.delete(cb); }
  setHandlers(h: InputHandlers): void { this.processor.setHandlers(h); }
  getCursor(): CursorSample { return this.processor.cursor; }
  isPinching(): boolean { return this.processor.pinching; }

  /** Re-read settings and viewport (called when the player changes settings or the window resizes). */
  refresh(): void {
    const s = this.deps.getSettings();
    const vp = this.deps.getViewport();
    this.processor.configure({ viewWidth: vp.width, viewHeight: vp.height, sensitivity: s.sensitivity, smoothing: s.smoothing, pinchThreshold: s.pinchThreshold });
  }

  getTrackingStatus(): TrackingStatus {
    const stats = this.tracker.stats;
    return {
      mode: 'webcam', state: this.state, message: this.message,
      detectionFps: stats.fps, handVisible: this.processor.handVisible, pinching: this.processor.pinching,
      ...(stats.delegate ? { delegate: stats.delegate } : {}),
    };
  }

  private setState(state: TrackingState, message: string, hint = ''): void { this.state = state; this.message = message; this.hint = hint; }

  private attach(v: HTMLVideoElement): void {
    v.srcObject = this.stream;
    v.muted = true;
    v.playsInline = true;
  }

  async start(): Promise<void> {
    if (this.state === 'tracking' || this.state === 'searching' || this.state === 'loading-model' || this.state === 'requesting-permission') return;
    const secure = typeof window !== 'undefined' ? window.isSecureContext : true;
    if (!secure) { const p = classifyCameraError(null, false); this.setState(p.state, p.message, p.hint); return; }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const p = classifyCameraError({ name: 'UnsupportedBrowser' }); this.setState(p.state, p.message, p.hint); return;
    }
    try {
      this.setState('requesting-permission', 'Waiting for camera permission…');
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }, audio: false });
      for (const track of this.stream.getVideoTracks()) {
        track.addEventListener('ended', () => { if (this.stream) { this.processor.cancel(); this.setState('error', 'The camera was disconnected.', 'Reconnect it and re-enable the camera.'); } });
      }
      const video = this.video;
      if (!video) throw Object.assign(new Error('No video element'), { name: 'AbortError' });
      this.attach(video);
      await video.play();

      this.setState('loading-model', 'Loading hand tracking…');
      await this.tracker.init(true);
      if (!this.stream) return; // stopped while the model was loading

      this.refresh();
      this.setState('searching', 'Show your hand to the camera');
      this.tracker.start(video, (lm, t) => this.onResult(lm, t));
    } catch (e) {
      this.teardown();
      const p = classifyCameraError(e, secure);
      this.setState(p.state, p.message, p.hint);
    }
  }

  private onResult(lm: Landmark[] | null, t: number): void {
    const v = this.video;
    if (!v) return;
    const vw = v.videoWidth || 640, vh = v.videoHeight || 480;
    const vp = this.deps.getViewport();
    this.processor.configure({ videoWidth: vw, videoHeight: vh, viewWidth: vp.width, viewHeight: vp.height });
    this.processor.process({ t, landmarks: lm });
    const ratio = lm ? pinchRatio(lm, vw / vh) : null;
    this.latest = { t, landmarks: lm, pinchRatio: ratio, videoWidth: vw, videoHeight: vh };
    if (lm && lm[LM.wrist]) {
      this.everSawHand = true;
      if (this.state !== 'tracking') this.setState('tracking', 'Hand tracked');
    } else if (!this.processor.handVisible && this.state === 'tracking') {
      this.setState('lost', 'Hand lost: bring it back into view');
    } else if (!this.everSawHand && this.state === 'searching') {
      this.message = 'Show your hand to the camera';
    }
    for (const cb of this.frameCbs) cb(this.latest);
  }

  private teardown(): void {
    this.tracker.stop(this.video ?? undefined);
    this.tracker.dispose();
    this.processor.cancel();
    if (this.stream) { for (const track of this.stream.getTracks()) track.stop(); this.stream = null; }
    if (this.video) { this.video.pause?.(); this.video.srcObject = null; }
    this.latest = null;
    this.everSawHand = false;
  }

  /** Releases the camera completely: stops every track, drops the stream, frees the model. */
  stop(): void {
    this.teardown();
    this.setState('idle', 'Camera off');
  }

  get cameraActive(): boolean { return !!this.stream; }
}
