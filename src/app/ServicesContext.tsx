import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { HudState } from '@/game/SessionController';
import type { TrackingStatus } from '@/input/types';
import type { ProgressSave, SettingsSave } from '@/storage/schemas';
import type { Services } from './services';

const Ctx = createContext<Services | null>(null);

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <Ctx.Provider value={services}>{children}</Ctx.Provider>;
}

export function useServices(): Services {
  const s = useContext(Ctx);
  if (!s) throw new Error('useServices must be used inside <ServicesProvider>');
  return s;
}

/** Session HUD snapshot (~10 Hz while playing). Never per-frame. */
export function useHud(): HudState {
  const { session } = useServices();
  return useSyncExternalStore(session.subscribe, session.getHud, session.getHud);
}

export function useSettings(): SettingsSave {
  const { save } = useServices();
  useSyncExternalStore(save.subscribe, () => save.revision, () => save.revision);
  return save.getSettings() as SettingsSave;
}

export function useProgress(): ProgressSave {
  const { save } = useServices();
  useSyncExternalStore(save.subscribe, () => save.revision, () => save.revision);
  return save.getProgress() as ProgressSave;
}

/** Camera / input status, polled at 4 Hz (low frequency by design). */
export function useTracking(): TrackingStatus {
  const { input, webcam } = useServices();
  const [st, setSt] = useState<TrackingStatus>(() => (input.mode === 'webcam' ? webcam.getTrackingStatus() : input.getTrackingStatus()));
  useEffect(() => {
    const read = () => setSt((prev) => {
      const next = webcam.cameraActive || webcam.getTrackingStatus().state !== 'idle' ? webcam.getTrackingStatus() : input.getTrackingStatus();
      return prev.state === next.state && prev.message === next.message && prev.handVisible === next.handVisible && prev.pinching === next.pinching && prev.detectionFps === next.detectionFps ? prev : next;
    });
    read();
    const id = setInterval(read, 250);
    return () => clearInterval(id);
  }, [input, webcam]);
  return st;
}

export const CAMERA_LIVE_STATES = ['requesting-permission', 'loading-model', 'searching', 'tracking', 'lost'] as const;
export const isCameraLive = (s: TrackingStatus): boolean => s.mode === 'webcam' && (CAMERA_LIVE_STATES as readonly string[]).includes(s.state);

export function useReducedMotion(): boolean {
  const { stage } = useServices();
  const settings = useSettings();
  void settings;
  return stage.reducedMotion();
}

/** Tiny hash router: refresh-safe on static hosting with no server rewrites. */
export type Route = 'menu' | 'play' | 'practice' | 'grimoire' | 'settings' | 'calibrate' | 'privacy';
const ROUTES: Route[] = ['play', 'practice', 'grimoire', 'settings', 'calibrate', 'privacy'];
export const parseRoute = (hash: string): Route => {
  const r = hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? '';
  return (ROUTES as string[]).includes(r) ? (r as Route) : 'menu';
};
export function useRoute(): [Route, (r: Route) => void] {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return [route, (r) => { window.location.hash = r === 'menu' ? '#/' : `#/${r}`; }];
}

/** Start a session from a click: the click is the user gesture that permits the camera prompt and unlocks audio. */
export function useBegin() {
  const { stage, session, save } = useServices();
  const [, go] = useRoute();
  return useCallback(async (mode: 'rift' | 'practice') => {
    if (session.getHud().loading) return; // already starting: ignore repeat clicks
    const wantsCamera = save.getSettings().inputMode === 'webcam';
    if (wantsCamera) session.setLoading('Starting camera… allow access if your browser asks.');
    let r;
    try { r = await stage.startInput(); } finally { session.setLoading(null); }
    if (r.fellBack && r.message) session.notify(`${r.message} Playing with ${r.mode === 'touch' ? 'touch' : 'mouse'} instead.`);
    if (mode === 'rift') session.startRift(); else session.startPractice();
    go(mode === 'rift' ? 'play' : 'practice');
  }, [stage, session, save, go]);
}
