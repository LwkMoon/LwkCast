import type { AudioEngine } from '@/audio/AudioEngine';
import { COSMETIC_BY_ID } from '@/config/progression';
import type { SessionController } from '@/game/SessionController';
import { MouseInput } from '@/input/MouseInput';
import { TouchInput } from '@/input/TouchInput';
import type { InputManager } from '@/input/InputManager';
import type { InputMode, Viewport } from '@/input/types';
import type { WebcamInput } from '@/input/WebcamInput';
import { CanvasRenderer, type SceneSource } from '@/render/CanvasRenderer';
import type { CircleVariant, RuneStyle } from '@/render/CircleRenderer';
import { GameLoop } from '@/render/GameLoop';
import { HandPanel, type HandPanelData } from '@/render/HandPanel';
import { paintStarField } from '@/render/StarField';
import { QUALITY, type RenderQuality } from '@/render/types';
import type { SaveManager } from '@/storage/SaveManager';

export interface StageElements { container: HTMLElement; canvas: HTMLCanvasElement; bg: HTMLCanvasElement; video: HTMLVideoElement; hand: HTMLCanvasElement }
interface Deps { save: SaveManager; audio: AudioEngine; input: InputManager; webcam: WebcamInput; session: SessionController }

export interface Diagnostics { fps: number; frameMeanMs: number; frameP95Ms: number; renderMs: number; trackingFps: number; inferenceMs: number; delegate: string; quality: RenderQuality; particles: number }

/**
 * Owns everything frame-rate-sensitive: the render loop, the canvas, input adapters on the stage element, resize handling,
 * quality adaptation. React renders the chrome around it and never re-renders per frame.
 */
export class StageHost implements SceneSource {
  renderer: CanvasRenderer | null = null;
  viewport: Viewport = { width: 1280, height: 720 };
  private deps!: Deps;
  private els: StageElements | null = null;
  private loop: GameLoop | null = null;
  private ro: ResizeObserver | null = null;
  private active = false;
  private quality: RenderQuality = 'high';
  private lastAdapt = 0;
  private cleanups: Array<() => void> = [];
  private mouse: MouseInput | null = null;
  private touch: TouchInput | null = null;
  private handPanel: HandPanel | null = null;

  bind(d: Deps): void { this.deps = d; }

  /* ---------- SceneSource ---------- */
  getEngine() { return this.deps.session.engine; }
  getLiveStroke() { return this.deps.input.strokeInProgress?.points ?? null; }
  getCursor() { return this.deps.input.getCursor(); }
  getGhost() { return this.deps.session.getGhost(); }
  /** Data for the corner hand panel; null hides it (skeleton off, or the camera is not running). */
  getHand(): HandPanelData | null {
    const s = this.deps.save.getSettings();
    const { webcam } = this.deps;
    if (!s.camera.showSkeleton || this.deps.input.mode !== 'webcam' || !webcam.cameraActive) return null;
    const f = webcam.getLatest();
    return { landmarks: f?.landmarks ?? null, videoWidth: f?.videoWidth ?? 640, videoHeight: f?.videoHeight ?? 480, pinching: webcam.isPinching() };
  }

  /* ---------- mounting ---------- */
  mount(els: StageElements): void {
    this.unmount();
    this.els = els;
    this.quality = window.matchMedia?.('(pointer: coarse)').matches ? 'medium' : 'high'; // device default for "Auto"
    const { save, input, webcam, session } = this.deps;
    webcam.setVideoElement(els.video);
    this.mouse = new MouseInput(els.container);
    this.touch = new TouchInput(els.container);
    input.register(this.mouse);
    input.register(this.touch);
    this.cleanups.push(input.onStroke((s) => session.submitStroke(s)));

    this.handPanel = new HandPanel(els.hand);
    this.renderer = new CanvasRenderer(els.canvas, this, { quality: this.resolveQuality(), reducedMotion: this.reducedMotion() });
    this.applyCosmetics();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(els.container);
    this.resize();

    this.cleanups.push(save.subscribe(() => this.applySettings()));
    const vis = () => session.onVisibilityChange(document.hidden);
    document.addEventListener('visibilitychange', vis);
    this.cleanups.push(() => document.removeEventListener('visibilitychange', vis));
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const mqf = () => this.applySettings();
    mq?.addEventListener?.('change', mqf);
    this.cleanups.push(() => mq?.removeEventListener?.('change', mqf));

    this.loop = new GameLoop((dt) => this.frame(dt));
    this.applySettings();
  }

  unmount(): void {
    this.setActive(false);
    for (const c of this.cleanups.splice(0)) c();
    this.ro?.disconnect(); this.ro = null;
    this.loop?.stop(); this.loop = null;
    this.renderer?.dispose(); this.renderer = null;
    this.handPanel?.draw(null); this.handPanel = null;
    this.mouse?.stop(); this.touch?.stop();
    this.deps.webcam.setVideoElement(null);
    this.els = null;
  }

  /** Run the simulation + draw loop only while a play/practice/calibration screen is showing. */
  setActive(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    if (on) this.loop?.start(); else { this.loop?.stop(); this.renderer?.reset(); this.handPanel?.draw(null); }
  }

  private frame(dt: number): void {
    const { session } = this.deps;
    const e = session.engine;
    if (e && session.currentPhase === 'playing') e.update(dt);
    session.tick();
    const r = this.renderer;
    if (!r) return;
    r.frame(dt);
    this.handPanel?.draw(this.getHand());
    this.adaptQuality();
  }

  /**
   * "Auto" quality: if the REAL frame interval (what the player experiences, rasterisation included) stays above ~28 ms
   * (≈ under 36 fps) over a sample, step down one level. It never steps back up within a session, so it cannot oscillate.
   */
  private adaptQuality(): void {
    if (this.deps.save.getSettings().graphics.quality !== 'auto' || !this.loop || !this.renderer) return;
    const now = performance.now();
    if (now - this.lastAdapt < 1500) return;
    const st = this.loop.stats;
    if (st.fps === 0) return;
    this.lastAdapt = now;
    const cur = this.renderer.settings.quality;
    if (st.meanMs > 28 && cur !== 'low') {
      const next: RenderQuality = cur === 'high' ? 'medium' : 'low';
      this.quality = next;
      this.renderer.setSettings({ quality: next, reducedMotion: this.reducedMotion() });
      this.deps.audio.setHighQuality(false);
      this.loop.resetStats();
    }
  }

  /* ---------- settings ---------- */
  reducedMotion(): boolean {
    const m = this.deps.save.getSettings().graphics.motion;
    if (m === 'reduce') return true;
    if (m === 'full') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }
  private resolveQuality(): RenderQuality {
    const q = this.deps.save.getSettings().graphics.quality;
    return q !== 'auto' ? q : this.quality; // `this.quality` starts at the device default and only ever steps down
  }
  applySettings(): void {
    const s = this.deps.save.getSettings();
    this.deps.audio.setVolume(s.audio.volume);
    this.deps.audio.setMuted(s.audio.muted);
    this.deps.webcam.refresh();
    const q = this.resolveQuality();
    this.deps.audio.setHighQuality(q === 'high');
    this.renderer?.setSettings({ quality: q, reducedMotion: this.reducedMotion() });
    this.applyCosmetics();
    if (this.els) paintStarField(this.els.bg, this.viewport.width, this.viewport.height, QUALITY[q].stars, Math.min(window.devicePixelRatio || 1, 2));
  }
  applyCosmetics(): void {
    if (!this.renderer) return;
    const sel = this.deps.save.getProgress().selected;
    this.renderer.cosmetics = {
      trailRgb: COSMETIC_BY_ID[sel.trail]?.rgb ?? [215, 200, 255],
      variant: (sel.circle as CircleVariant) ?? 'circle-astrolabe',
      runeStyle: (sel.rune.replace('rune-', '') as RuneStyle) ?? 'sigil',
    };
  }

  private resize(): void {
    if (!this.els) return;
    const r = this.els.container.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    this.viewport = { width: w, height: h };
    this.renderer?.resize(w, h);
    paintStarField(this.els.bg, w, h, QUALITY[this.resolveQuality()].stars, Math.min(window.devicePixelRatio || 1, 2));
    this.deps.webcam.refresh();
  }

  /* ---------- input orchestration ---------- */
  /**
   * Activate the player's chosen input. Must be called from a user gesture for webcam mode (permission prompt).
   * Returns the mode actually in use; falls back to mouse/touch if the camera cannot start.
   */
  async startInput(): Promise<{ mode: InputMode; fellBack: boolean; message?: string }> {
    const { save, input, webcam, audio } = this.deps;
    void audio.unlock();
    const want = save.getSettings().inputMode;
    if (want === 'webcam') {
      await input.start('webcam');
      const st = webcam.getTrackingStatus();
      if (st.state === 'denied' || st.state === 'unavailable' || st.state === 'error') {
        const explanation = `${st.message} ${webcam.getHint()}`.trim(); // read BEFORE falling back: stopping the adapter resets its hint
        const fallback: InputMode = (navigator.maxTouchPoints ?? 0) > 0 && window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse';
        await input.start(fallback);
        return { mode: fallback, fellBack: true, message: explanation };
      }
      return { mode: 'webcam', fellBack: false };
    }
    await input.start(want);
    return { mode: want, fellBack: false };
  }

  /** Release the camera and every adapter. Called whenever the player leaves a play/practice screen. */
  stopInput(): void { this.deps.input.stop(); this.deps.webcam.stop(); }

  get diagnostics(): Diagnostics {
    const s = this.loop?.stats ?? { fps: 0, meanMs: 0, p95Ms: 0, worstMs: 0 };
    const t = this.deps.webcam.getStats();
    return { fps: s.fps, frameMeanMs: s.meanMs, frameP95Ms: s.p95Ms, renderMs: this.renderer?.averageFrameMs ?? 0, trackingFps: t.fps, inferenceMs: t.inferenceMs, delegate: t.delegate ?? 'n/a', quality: this.renderer?.settings.quality ?? this.quality, particles: this.renderer?.particles.count ?? 0 };
  }
}
