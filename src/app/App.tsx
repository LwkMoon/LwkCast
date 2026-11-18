import { useCallback, useEffect, useRef } from 'react';
import { COSMETIC_BY_ID } from '@/config/progression';
import { Stage } from '@/ui/components/Stage';
import { Toasts } from '@/ui/components/common';
import { CalibrationScreen } from '@/ui/settings/CalibrationScreen';
import { SettingsScreen } from '@/ui/settings/SettingsScreen';
import { GrimoireScreen } from '@/ui/grimoire/GrimoireScreen';
import { PlayScreen } from '@/ui/hud/PlayScreen';
import { PracticeScreen } from '@/ui/hud/PracticeScreen';
import { MainMenu } from '@/ui/menus/MainMenu';
import { PrivacyScreen } from '@/ui/menus/PrivacyScreen';
import { ServicesProvider, useHud, useProgress, useRoute, useServices, useSettings, type Route } from './ServicesContext';
import type { Services } from './services';

const STAGE_ROUTES: Route[] = ['play', 'practice', 'calibrate'];

export function App({ services }: { services: Services }) {
  return <ServicesProvider services={services}><Shell /></ServicesProvider>;
}

function Shell() {
  const { stage, session, save, audio } = useServices();
  const [route, go] = useRoute();
  const settings = useSettings();
  const progress = useProgress();
  const hud = useHud();
  const prev = useRef<Route>(route);

  // Leaving a play/practice/calibration screen ends the session and releases the camera.
  useEffect(() => {
    const was = prev.current;
    prev.current = route;
    if (was === route) return;
    if ((was === 'play' || was === 'practice') && route !== was) { session.leave(); stage.stopInput(); }
    else if (was === 'calibrate') stage.stopInput();
  }, [route, session, stage]);

  // First gesture unlocks audio (browsers require it); `M` toggles mute without touching the saved volume.
  useEffect(() => {
    const unlock = () => { void audio.unlock(); };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
      if (e.key === 'm' || e.key === 'M') { const m = !save.getSettings().audio.muted; save.updateSettings((s) => { s.audio.muted = m; }); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); window.removeEventListener('keydown', onKey); };
  }, [audio, save]);

  // Theme accent + reduced-motion flags on the root.
  const theme = COSMETIC_BY_ID[progress.selected.theme]?.rgb ?? [124, 140, 255];
  const reduced = stage.reducedMotion();
  useEffect(() => {
    const el = document.documentElement;
    el.style.setProperty('--accent-rgb', theme.join(','));
    el.dataset.reducedMotion = String(reduced);
    el.dataset.quality = settings.graphics.quality;
  }, [theme, reduced, settings.graphics.quality]);

  const stageActive = STAGE_ROUTES.includes(route);
  const dismiss = useCallback((id: number) => session.dismissToast(id), [session]);

  return (
    <div className="app" data-route={route}>
      <Stage active={stageActive} />
      <a className="skip-link" href="#main">Skip to content</a>
      <main id="main" className="screen" tabIndex={-1}>
        {route === 'menu' && <MainMenu />}
        {route === 'play' && <PlayScreen />}
        {route === 'practice' && <PracticeScreen />}
        {route === 'grimoire' && <GrimoireScreen onBack={() => go('menu')} />}
        {route === 'settings' && <SettingsScreen onBack={() => go('menu')} onCalibrate={() => go('calibrate')} />}
        {route === 'calibrate' && <CalibrationScreen onDone={() => go('settings')} />}
        {route === 'privacy' && <PrivacyScreen onBack={() => go('menu')} />}
      </main>
      <Toasts items={hud.toasts} onDismiss={dismiss} />
    </div>
  );
}
