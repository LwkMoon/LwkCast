import type { TrackingState } from './types';

export interface CameraProblem {
  state: Extract<TrackingState, 'denied' | 'unavailable' | 'error'>;
  /** Short, plain-language message for the interface. */
  message: string;
  /** What the player can do about it. */
  hint: string;
}

/** Map getUserMedia / model-loading failures to clear, actionable messages. */
export function classifyCameraError(err: unknown, secureContext = true): CameraProblem {
  const name = (err as { name?: string } | null)?.name ?? '';
  if (!secureContext) {
    return { state: 'unavailable', message: 'Camera needs a secure connection.', hint: 'Open LwkCast over https:// (or http://localhost). Mouse and touch still work.' };
  }
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return { state: 'denied', message: 'Camera permission was denied.', hint: 'Allow camera access in your browser’s site settings and try again, or play with mouse or touch.' };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return { state: 'unavailable', message: 'No camera was found.', hint: 'Connect a webcam, or play with mouse or touch.' };
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return { state: 'unavailable', message: 'The camera is in use by another app.', hint: 'Close other apps or tabs using the camera and try again, or play with mouse or touch.' };
    case 'ModelLoadError':
      return { state: 'error', message: 'Hand-tracking model failed to load.', hint: 'Check your connection and reload. Mouse and touch still work.' };
    case 'WebGLUnavailable':
      return { state: 'error', message: 'Hand tracking could not start on this device.', hint: 'Try another browser. Mouse and touch still work.' };
    case 'UnsupportedBrowser':
      return { state: 'unavailable', message: 'This browser does not support camera access.', hint: 'Use a current Chrome, Edge, Firefox or Safari, or play with mouse or touch.' };
    default:
      return { state: 'error', message: 'The camera could not be started.', hint: 'Reload and try again, or play with mouse or touch.' };
  }
}
