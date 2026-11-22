import { SPELL_LIST, SPELLS } from '@/config/spells';
import { useBegin, useHud, useRoute, useServices, useSettings } from '@/app/ServicesContext';
import { Button, Modal, SpellGlyph, cssVars } from '@/ui/components/common';
import { CameraBadge } from './PlayScreen';

const STATUS_TEXT: Record<string, string> = {
  recognized: 'Recognised', ambiguous: 'Unclear', unrecognized: 'Not recognised', 'too-short': 'Too short', invalid: 'No stroke',
};

export function PracticeScreen() {
  const hud = useHud();
  const { session } = useServices();
  const settings = useSettings();
  const begin = useBegin();
  const [, go] = useRoute();

  if (hud.mode !== 'practice' || !hud.practice) {
    return (
      <Modal title="Practice Chamber" onClose={() => go('menu')}>
        <p>Practise any glyph as long as you like. Nothing here affects your scores or records.</p>
        <div className="row"><Button kind="primary" onClick={() => void begin('practice')} autoFocus>Enter</Button><Button onClick={() => go('menu')}>Menu</Button></div>
      </Modal>
    );
  }
  const p = hud.practice;
  const a = hud.attempt;
  const spell = SPELLS[p.target];
  const dev = settings.developer.enabled;

  const exportSample = () => {
    const json = session.exportSample(p.target);
    if (!json) return;
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const el = document.createElement('a');
    el.href = url; el.download = `lwkcast-sample-${p.target}-${Date.now()}.json`; el.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="practice">
      <div className="practice__top">
        <Button kind="ghost" onClick={() => go('menu')}>← Menu</Button>
        <h1 className="practice__title">Practice Chamber</h1>
        <CameraBadge />
      </div>

      <div className="practice__panel panel" aria-label="Practice controls">
        <div className="practice__pick" role="radiogroup" aria-label="Target spell">
          {SPELL_LIST.map((s) => (
            <button key={s.id} role="radio" aria-checked={p.target === s.id} className={`pick ${p.target === s.id ? 'is-on' : ''}`} style={cssVars({ '--c': s.color })} onClick={() => session.setPracticeTarget(s.id)}>
              <SpellGlyph spell={s.id} size={34} />
              <span>{s.name}</span>
            </button>
          ))}
        </div>
        <p className="practice__how"><strong>{spell.name}</strong> · {spell.symbol}. {spell.drawHint}. {settings.inputMode === 'webcam' ? 'Pinch thumb and index finger to draw, release to cast.' : settings.inputMode === 'touch' ? 'Drag a finger to draw.' : 'Hold the mouse button and drag.'}</p>
        <div className="row">
          <Button onClick={() => session.togglePracticeGuide()}>{p.guide ? 'Hide guide' : 'Show guide'}</Button>
          <Button onClick={() => session.clearAttempt()}>Redraw</Button>
          {dev && <Button onClick={exportSample} disabled={!session.lastStrokeCaptured}>Save sample (dev)</Button>}
        </div>
      </div>

      <div className="practice__result panel" aria-live="polite">
        {!a ? <p className="muted">Draw the glyph. The result appears here.</p> : (
          <>
            <div className={`result result--${a.status === 'recognized' ? (a.matchedTarget ? 'match' : 'other') : 'miss'}`}>
              <div className="result__head">{a.status === 'recognized' && a.spell ? (a.matchedTarget ? `✓ ${SPELLS[a.spell].name}` : `That looks like ${SPELLS[a.spell].name}`) : STATUS_TEXT[a.status]}</div>
              {a.status === 'recognized' ? (
                <div className="result__acc"><span className="result__n">{a.quality}%</span><span className="result__g">{a.grade}</span></div>
              ) : (
                <p className="muted">{a.reason ?? 'Try again.'}{a.bestGuess ? ` Closest: ${SPELLS[a.bestGuess].name}.` : ''}</p>
              )}
              {a.status === 'recognized' && !a.matchedTarget && <p className="muted">Aim for the {spell.symbol.toLowerCase()} to cast {spell.name}.</p>}
              {dev && <p className="dev">confidence {(a.confidence * 100).toFixed(0)}% · accuracy {a.quality}% · status {a.status}</p>}
            </div>
          </>
        )}
        <p className="practice__tally">Attempts {p.attempts} · Matches {p.matches}</p>
      </div>
    </div>
  );
}
