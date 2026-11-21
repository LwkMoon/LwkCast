import { useBegin, useHud, useProgress, useRoute, useSettings } from '@/app/ServicesContext';
import { COSMETIC_BY_ID } from '@/config/progression';
import { Button, Wordmark } from '@/ui/components/common';

const MODE_LABEL = { webcam: 'Webcam: pinch to draw', mouse: 'Mouse: hold and drag', touch: 'Touch: drag a finger' } as const;

export function MainMenu() {
  const begin = useBegin();
  const [, go] = useRoute();
  const settings = useSettings();
  const progress = useProgress();
  const hud = useHud();
  const busy = !!hud.loading;
  return (
    <div className="menu">
      <header className="menu__hero">
        <Wordmark />
        <p className="menu__title" aria-label={`Title: ${COSMETIC_BY_ID[progress.selected.title]?.name ?? 'Apprentice'}`}>✦ {COSMETIC_BY_ID[progress.selected.title]?.name ?? 'Apprentice'} ✦</p>
        <p className="menu__tagline">Your hand draws the magic. Your drawing determines the spell. Your spell changes the world.</p>
      </header>
      <nav className="menu__nav" aria-label="Main menu">
        <Button kind="primary" onClick={() => void begin('rift')} autoFocus disabled={busy}>Rift Defense</Button>
        <Button onClick={() => void begin('practice')} disabled={busy}>Practice Chamber</Button>
        <Button onClick={() => go('grimoire')}>Grimoire</Button>
        <Button onClick={() => go('settings')}>Settings</Button>
      </nav>
      <p className="menu__loading" role="status" aria-live="polite">{hud.loading ?? ''}</p>
      <p className="menu__input">
        <span className="chip" title="Change in Settings">Input · {MODE_LABEL[settings.inputMode]}</span>
        {progress.stats.bestScore > 0 && <span className="chip chip--gold">Best {progress.stats.bestScore.toLocaleString()} · Wave {progress.stats.bestWave}</span>}
      </p>
      <footer className="menu__foot">
        <button className="link" onClick={() => go('privacy')}>Privacy</button>
        <span aria-hidden="true">·</span>
        <span>Camera stays on your device</span>
      </footer>
    </div>
  );
}
