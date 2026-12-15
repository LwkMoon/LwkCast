import { useEffect } from 'react';
import { SPELL_LIST, SPELLS } from '@/config/spells';
import { DIFFICULTY, spellCost } from '@/config/balance';
import { isCameraLive, useBegin, useHud, useRoute, useServices, useSettings, useTracking } from '@/app/ServicesContext';
import { Button, Meter, Modal, SpellGlyph, cssVars } from '@/ui/components/common';

export function CameraBadge() {
  const t = useTracking();
  if (!isCameraLive(t)) return null;
  return <span className="cam-badge" role="status"><span className="cam-badge__dot" aria-hidden="true" />Camera on <span className="cam-badge__sub">· stays on this device</span></span>;
}

function TrackingHint() {
  const t = useTracking();
  if (t.mode !== 'webcam' || t.state === 'tracking' || t.state === 'idle') return null;
  return <div className="hint-bar" role="status">{t.message}</div>;
}

export function PlayScreen() {
  const hud = useHud();
  const { session } = useServices();
  const begin = useBegin();
  const [, go] = useRoute();

  // Escape pauses. (Practice never pauses.)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); session.togglePause(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [session]);

  // Opened directly (refresh / deep link): a click is required to start input and the camera.
  if (hud.mode !== 'rift') {
    return (
      <Modal title="Rift Defense" onClose={() => go('menu')}>
        <p>Hold the Rift. Draw glyphs to cast spells.</p>
        <div className="row"><Button kind="primary" onClick={() => void begin('rift')} autoFocus>Begin</Button><Button onClick={() => go('menu')}>Menu</Button></div>
      </Modal>
    );
  }
  return (
    <>
      <Hud />
      {hud.phase === 'paused' && <PauseMenu />}
      {hud.phase === 'over' && hud.results && <Results />}
    </>
  );
}

function Hud() {
  const hud = useHud();
  const { session, save } = useServices();
  const settings = useSettings();
  const mana = Math.floor(hud.mana);
  return (
    <div className="hud">
      <div className="hud__upper">
      <div className="hud__top">
        <div className="ward" role="img" aria-label={`Ward integrity ${hud.ward} of 3`}>
          {[0, 1, 2].map((i) => <svg key={i} className={`ward__pip ${i < hud.ward ? 'is-on' : 'is-off'}`} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 L21 6 V13 C21 18 17 21 12 22 C7 21 3 18 3 13 V6 Z" /></svg>)}
          <span className="ward__text">Ward {hud.ward}/3</span>
        </div>
        <div className="hud__score" aria-label={`Score ${hud.score}`}>
          <span className="hud__score-n">{hud.score.toLocaleString()}</span>
          <span className="hud__score-b">Best {Math.max(hud.bestScore, hud.score).toLocaleString()}</span>
        </div>
        <div className="hud__right">
          <span className="chip">Wave {Math.max(1, hud.wave)}</span>
          <span className={`chip chip--diff chip--${hud.difficulty}`}>{DIFFICULTY[hud.difficulty].label}</span>
          <CameraBadge />
          <button className="icon-btn" aria-pressed={settings.audio.muted} aria-label={settings.audio.muted ? 'Unmute (M)' : 'Mute (M)'} onClick={() => save.updateSettings((s) => { s.audio.muted = !s.audio.muted; })}>{settings.audio.muted ? '🔇' : '🔊'}</button>
          <button className="icon-btn" aria-label="Pause (Esc)" onClick={() => session.pause()}>❚❚</button>
        </div>
      </div>

      {hud.boss && (
        <div className="boss" aria-label="The Warden">
          <div className="boss__name">{hud.boss.name}{hud.boss.opening && <span className="chip chip--gold"> Open · double damage</span>}</div>
          <div className="boss__row"><span className="boss__lbl">Health</span><Meter kind="boss" value={hud.boss.hp} max={hud.boss.max} label="Warden health" /></div>
          {hud.boss.sealPct > 0 && hud.boss.sealSpell && <div className="boss__row"><span className="boss__lbl">Seal · {SPELLS[hud.boss.sealSpell].name}</span><Meter kind="seal" value={hud.boss.sealPct} max={1} label={`Warden seal, broken by ${SPELLS[hud.boss.sealSpell].name}`} /></div>}
        </div>
      )}

      <TrackingHint />
      </div>

      <div className="hud__center" aria-live="polite">
        {hud.banner && <div key={hud.banner.id} className={`banner banner--${hud.banner.kind}`}><div className="banner__t">{hud.banner.text}</div>{hud.banner.sub && <div className="banner__s">{hud.banner.sub}</div>}</div>}
        {hud.feedback && <div key={hud.feedback.id} className={`feedback feedback--${hud.feedback.kind}`}>{hud.feedback.text}</div>}
        {hud.intermission > 0 && hud.wave > 0 && <div className="intermission">Next wave in {Math.ceil(hud.intermission)}</div>}
      </div>

      {hud.tutorial && (
        <div className="tutorial" role="note">
          <SpellGlyph spell="cinder" size={52} label />
          <div><strong>Draw a triangle over the enemy.</strong> Each foe wears the symbol of the spell it is weak to. {SPELLS.cinder.drawHint}.</div>
        </div>
      )}

      <div className="hud__bottom">
        <div className="mana-block">
          <div className="mana-block__row"><span>Mana</span><span>{mana}/{hud.manaMax}</span></div>
          <Meter value={hud.mana} max={hud.manaMax} label="Mana" />
          <div className="recovery" aria-hidden="true"><div style={{ width: `${(1 - hud.recovery) * 100}%` }} /></div>
        </div>
        <div className={`combo ${hud.combo > 1 ? 'is-live' : ''}`} aria-label={`Combo multiplier ${hud.combo}`}>
          <span className="combo__x">×{hud.combo}</span><span className="combo__l">combo</span>
          <div className="combo__t" aria-hidden="true"><div style={{ width: `${hud.comboRemaining * 100}%` }} /></div>
        </div>
        <ul className="spellbar" aria-label="Spell reference">
          {SPELL_LIST.map((s) => (
            <li key={s.id} className={`spellbar__i ${mana < spellCost(s.id) ? 'is-low' : ''}`} style={cssVars({ '--c': s.color })} title={`${s.name}: ${s.drawHint}. ${s.role}`}>
              <SpellGlyph spell={s.id} size={34} />
              <span className="spellbar__n">{s.name}</span>
              <span className="spellbar__c">{spellCost(s.id)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function PauseMenu() {
  const { session } = useServices();
  const [, go] = useRoute();
  return (
    <Modal title="Paused" onClose={() => session.resume()}>
      <p className="muted">The Rift is frozen.</p>
      <div className="stack">
        <Button kind="primary" onClick={() => session.resume()} autoFocus>Resume</Button>
        <Button onClick={() => session.restart()}>Restart</Button>
        <Button onClick={() => go('menu')}>Quit to menu</Button>
      </div>
    </Modal>
  );
}

function Results() {
  const hud = useHud();
  const { session } = useServices();
  const [, go] = useRoute();
  const r = hud.results!;
  const s = r.summary;
  return (
    <Modal title="The Ward Falls" onClose={undefined}>
      <div className="results">
        <div className="results__score" aria-label={`Final score ${s.score}`}>{s.score.toLocaleString()}</div>
        {r.newRecordScore && <div className="results__rec">New best score</div>}
        <dl className="results__grid">
          <div><dt>Wave reached</dt><dd>{s.wave}{r.newRecordWave && <span className="chip chip--gold">Best</span>}</dd></div>
          <div><dt>Foes defeated</dt><dd>{s.kills}</dd></div>
          <div><dt>Spells cast</dt><dd>{s.casts}</dd></div>
          <div><dt>Average accuracy</dt><dd>{s.accuracyAverage}%</dd></div>
          <div><dt>Best combo</dt><dd>×{s.bestCombo}</dd></div>
          <div><dt>Interrupts</dt><dd>{s.interrupts}</dd></div>
          <div><dt>Wardens defeated</dt><dd>{s.bosses}</dd></div>
          <div><dt>Personal best</dt><dd>{r.bestScore.toLocaleString()} · wave {r.bestWave}</dd></div>
        </dl>
        {r.unlocked.filter((u) => u.id !== 'trail-astral').length > 0 && (
          <div className="results__unlocks"><h3 className="h3">Unlocked</h3><ul>{r.unlocked.filter((u) => u.id !== 'trail-astral').map((u) => <li key={u.id}>{u.name} <span className="muted">({u.kind})</span></li>)}</ul></div>
        )}
        <div className="row">
          <Button kind="primary" onClick={() => session.restart()} autoFocus>Play again</Button>
          <Button onClick={() => go('grimoire')}>Grimoire</Button>
          <Button onClick={() => go('menu')}>Menu</Button>
        </div>
      </div>
    </Modal>
  );
}
