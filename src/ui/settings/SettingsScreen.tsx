import { useState } from 'react';
import { isCameraLive, useServices, useSettings, useTracking } from '@/app/ServicesContext';
import type { InputMode } from '@/input/types';
import { DIFFICULTIES, DIFFICULTY, type Difficulty } from '@/config/balance';
import { Button, Modal } from '@/ui/components/common';
import { Choice, Section, Slider, Switch } from './controls';

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function SettingsScreen({ onBack, onCalibrate }: { onBack: () => void; onCalibrate: () => void }) {
  const { save, stage, input, webcam, audio } = useServices();
  const s = useSettings();
  const tracking = useTracking();
  const [confirmReset, setConfirmReset] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (fn: (x: typeof s) => void) => save.updateSettings(fn as never);
  const camLive = isCameraLive(tracking);
  const secure = typeof window === 'undefined' ? true : window.isSecureContext;

  const setMode = async (mode: InputMode) => {
    set((x) => { x.inputMode = mode; });
    if (mode !== 'webcam' && camLive) { input.stop(); webcam.stop(); }
    if (mode === 'webcam' && !camLive) setMsg('Choose “Turn camera on” to start hand tracking.');
    else setMsg('');
  };
  const toggleCamera = async () => {
    if (camLive) { input.stop(); webcam.stop(); setMsg('Camera off.'); return; }
    set((x) => { x.inputMode = 'webcam'; });
    setMsg('');
    const r = await stage.startInput();
    if (r.fellBack) setMsg(r.message ?? 'Camera unavailable.');
  };
  const fullscreen = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => setMsg('Fullscreen is not available here.')); };

  return (
    <section className="settings" aria-labelledby="settings-h">
      <div className="page-head"><Button kind="ghost" onClick={onBack}>← Back</Button><h1 id="settings-h" className="page-title">Settings</h1></div>

      <Section title="Input">
        <Choice<InputMode> label="Drawing input" value={s.inputMode} onChange={(m) => void setMode(m)} options={[{ value: 'webcam', label: 'Webcam' }, { value: 'mouse', label: 'Mouse' }, { value: 'touch', label: 'Touch' }]} hint="Webcam: pinch to draw. Mouse: hold and drag. Touch: drag a finger." />
        <div className="field">
          <div className="field__label"><span>Camera</span><span className="field__hint" role="status">{camLive ? `On · ${tracking.message}` : tracking.state === 'denied' || tracking.state === 'unavailable' || tracking.state === 'error' ? tracking.message : 'Off'}</span></div>
          <Button onClick={() => void toggleCamera()} kind={camLive ? 'secondary' : 'primary'}>{camLive ? 'Turn camera off' : 'Turn camera on'}</Button>
        </div>
        {!secure && <p className="notice notice--warn">The camera needs a secure connection (https:// or localhost). Mouse and touch still work.</p>}
        {msg && <p className="notice" role="status">{msg}</p>}
        {camLive && tracking.delegate && <p className="muted">Hand tracking runs on your {tracking.delegate === 'GPU' ? 'graphics chip' : 'processor'}, in this browser.</p>}
        <div className="row"><Button onClick={onCalibrate}>Calibrate camera</Button>{s.calibration && <span className="muted">Calibrated {new Date(s.calibration.completedAt).toLocaleDateString()}</span>}</div>
      </Section>

      <Section title="Camera & tracking">
        <Switch label="Show hand skeleton" checked={s.camera.showSkeleton} onChange={(v) => set((x) => { x.camera.showSkeleton = v; })} hint="A small panel in the corner. Your camera image is never shown." />
        <Slider label="Tracking sensitivity" value={s.camera.sensitivity} onChange={(v) => set((x) => { x.camera.sensitivity = v; })} format={pct} hint="Higher: small hand movements reach further." />
        <Slider label="Pinch threshold" value={s.camera.pinchThreshold} onChange={(v) => set((x) => { x.camera.pinchThreshold = v; })} format={pct} hint="Higher: the pinch registers from further apart. Lower: fingers must really touch." />
        <Slider label="Drawing smoothing" value={s.camera.smoothing} onChange={(v) => set((x) => { x.camera.smoothing = v; })} format={pct} hint="Higher: ignores more hand tremor, slightly more lag." />
      </Section>

      <Section title="Gameplay">
        <Choice<Difficulty> label="Difficulty" value={s.difficulty} onChange={(d) => set((x) => { x.difficulty = d; })} options={DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY[d].label }))} hint={DIFFICULTY[s.difficulty].blurb} />
      </Section>

      <Section title="Audio">
        <Slider label="Master volume" value={s.audio.volume} onChange={(v) => { set((x) => { x.audio.volume = v; }); void audio.unlock(); }} format={pct} />
        <Switch label="Mute" checked={s.audio.muted} onChange={(v) => set((x) => { x.audio.muted = v; })} hint="Shortcut: M. Muting keeps your volume setting." />
      </Section>

      <Section title="Graphics & motion">
        <Choice label="Visual quality" value={s.graphics.quality} onChange={(v) => set((x) => { x.graphics.quality = v; })} options={[{ value: 'auto', label: 'Auto' }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]} hint="Auto lowers effects if the game runs slowly." />
        <Choice label="Motion" value={s.graphics.motion} onChange={(v) => set((x) => { x.graphics.motion = v; })} options={[{ value: 'system', label: 'Follow system' }, { value: 'reduce', label: 'Reduced' }, { value: 'full', label: 'Full' }]} hint="Reduced removes screen shake and flashes and calms particles." />
        <Switch label="Performance overlay" checked={s.graphics.showDiagnostics} onChange={(v) => set((x) => { x.graphics.showDiagnostics = v; })} />
        <div className="field"><div className="field__label"><span>Fullscreen</span></div><Button onClick={fullscreen}>Toggle fullscreen</Button></div>
      </Section>

      <Section title="Data">
        <Switch label="Developer mode" checked={s.developer.enabled} onChange={(v) => set((x) => { x.developer.enabled = v; })} hint="Shows recognition confidence and lets you save labelled strokes in Practice." />
        {!save.status.persistent && <p className="notice notice--warn">Browser storage is unavailable, so progress lasts only until you close this tab.</p>}
        {save.status.recovered && <p className="notice">Some saved data was damaged and has been reset. A backup was kept.</p>}
        <div className="row"><Button kind="danger" onClick={() => setConfirmReset(true)}>Reset progress…</Button></div>
      </Section>

      {confirmReset && (
        <Modal title="Reset all progress?" onClose={() => setConfirmReset(false)}>
          <p>This erases your scores, spell mastery, unlocks and achievements on this device. Settings are kept. It cannot be undone.</p>
          <div className="row"><Button onClick={() => setConfirmReset(false)} autoFocus>Cancel</Button><Button kind="danger" onClick={() => { save.resetProgress(); setConfirmReset(false); setMsg('Progress reset.'); }}>Erase progress</Button></div>
        </Modal>
      )}
    </section>
  );
}
