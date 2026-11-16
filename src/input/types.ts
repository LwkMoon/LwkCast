/**
 * The ONE stroke format every input adapter emits (webcam, mouse, touch).
 * Coordinates are normalised to the drawing surface: x,y ∈ [0,1], timestamps in ms (performance.now clock).
 */
export type InputMode = 'webcam' | 'mouse' | 'touch';

export interface StrokePoint {
  x: number;
  y: number;
  t: number;
  /** Optional adapter metadata (e.g. pinch distance, pressure). Never read by the recognizer. */
  meta?: Record<string, number | string | boolean>;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface Stroke {
  id: number;
  source: InputMode;
  viewport: Viewport;
  points: StrokePoint[];
}

export type TrackingState =
  | 'idle'
  | 'requesting-permission'
  | 'loading-model'
  | 'searching'
  | 'tracking'
  | 'lost'
  | 'denied'
  | 'unavailable'
  | 'error';

export interface TrackingStatus {
  mode: InputMode;
  state: TrackingState;
  message: string;
  /** Webcam-only. Detection rate over the last second. */
  detectionFps?: number;
  handVisible?: boolean;
  pinching?: boolean;
  delegate?: 'GPU' | 'CPU';
}

export interface CursorSample {
  x: number;
  y: number;
  /** True while drawing (pinch / pointer down). */
  active: boolean;
  visible: boolean;
}

export interface InputHandlers {
  onStrokeStart: (point: StrokePoint, source: InputMode) => void;
  onStrokePoint: (point: StrokePoint) => void;
  onStrokeEnd: () => void;
  onStrokeCancel: () => void;
}

/** Contract implemented by InputManager and every adapter. */
export interface InputAdapter {
  readonly mode: InputMode;
  start(): Promise<void>;
  stop(): void;
  getTrackingStatus(): TrackingStatus;
  /** Latest cursor position for rendering; read once per frame (never drives React state). */
  getCursor(): CursorSample;
  setHandlers(h: InputHandlers): void;
}
