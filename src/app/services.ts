import { AudioEngine } from '@/audio/AudioEngine';
import { InputManager } from '@/input/InputManager';
import { WebcamInput } from '@/input/WebcamInput';
import { SessionController } from '@/game/SessionController';
import { StrokeRecognizer } from '@/recognizer/StrokeRecognizer';
import { SaveManager } from '@/storage/SaveManager';
import { StageHost } from './StageHost';

export interface Services {
  save: SaveManager;
  audio: AudioEngine;
  recognizer: StrokeRecognizer;
  input: InputManager;
  webcam: WebcamInput;
  session: SessionController;
  stage: StageHost;
}

const isTouchDevice = (): boolean => typeof window !== 'undefined' && ('ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0) && window.matchMedia?.('(pointer: coarse)').matches === true;

/** Assemble the app's singletons. No global state: everything hangs off this object and is passed via context. */
export function createServices(): Services {
  const save = new SaveManager(undefined, { touch: isTouchDevice() });
  const audio = new AudioEngine();
  const recognizer = new StrokeRecognizer();
  const stage = new StageHost();
  const base = import.meta.env.BASE_URL || './';
  const abs = (p: string) => new URL(p, document.baseURI).href;
  const webcam = new WebcamInput({
    getViewport: () => stage.viewport,
    getSettings: () => save.getSettings().camera,
    wasmPath: abs(`${base}mediapipe/wasm`),
    modelPath: abs(`${base}models/hand_landmarker.task`),
  });
  const input = new InputManager(() => stage.viewport);
  input.register(webcam);
  const session = new SessionController({ save, audio, recognizer, renderer: () => stage.renderer, getAspect: () => stage.viewport.width / Math.max(1, stage.viewport.height) });
  stage.bind({ save, audio, input, webcam, session });
  return { save, audio, recognizer, input, webcam, session, stage };
}
