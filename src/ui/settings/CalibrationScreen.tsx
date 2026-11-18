import { useEffect, useMemo, useRef, useState } from 'react';
import { isCameraLive, useServices, useTracking } from '@/app/ServicesContext';
import { CalibrationAnalyzer, analyzeLuma, type Check } from '@/input/calibration';
import { Button } from '@/ui/components/common';
import { CameraBadge } from '@/ui/hud/PlayScreen';

const ICON: Record<Check['state'], string> = { ok: '✓', warn: '!', fail: '✕', pending: '…' };
const WORD: Record<Check['state'], string> = { ok: 'Good', warn: 'Check', fail: 'Problem', pending: 'Waiting' };

export function CalibrationScreen({ onDone }: { onDone: () => void }) {
  const { webcam, stage, input, save } = useServices();
  const tracking = useTracking();
  const analyzer = useMemo(() => new CalibrationAnalyzer(), []);
  const [checks, setChecks] = useState<Check[]>(() => analyzer.checks());
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState('');
  const live = isCameraLive(tracking);
  const probe = useRef<HTMLCanvasElement | null>(null);

  // Real tracking frames feed the analyzer.
  useEffect(() => {
    const off = webcam.onFrame((f) => analyzer.addFrame({ t: f.t, landmarks: f.landmarks, pinchRatio: f.pinchRatio, videoWidth: f.videoWidth, videoHeight: f.videoHeight }));
    return off;
  }, [webcam, analyzer]);

  // Brightness from a tiny, local, throwaway copy of the video frame. Pixels are never stored or sent.
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => {
      const v = webcam.getVideo();
      if (!v || v.readyState < 2) return;
      const c = (probe.current ??= document.createElement('canvas'));
      c.width = 32; c.height = 24;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, 32, 24);
      const { mean, contrast } = analyzeLuma(ctx.getImageData(0, 0, 32, 24).data);
      analyzer.addLuma(mean, contrast);
    }, 400);
    return () => clearInterval(id);
  }, [live, webcam, analyzer]);

  useEffect(() => {
    analyzer.setCameraActive(live);
    const id = setInterval(() => setChecks(analyzer.checks()), 250);
    return () => clearInterval(id);
  }, [live, analyzer]);

  const start = async () => {
    setBusy(true); setProblem(''); analyzer.reset(); setSaved(false);
    save.updateSettings((s) => { s.inputMode = 'webcam'; });
    const r = await stage.startInput();
    if (r.fellBack) setProblem(r.message ?? 'The camera could not be started.');
    setBusy(false);
  };
  const stop = () => { input.stop(); webcam.stop(); analyzer.reset(); };
  const ready = analyzer.ready;
  const apply = () => {
    const r = analyzer.result(Date.now());
    if (!r) return;
    save.updateSettings((s) => { s.calibration = r; s.camera.pinchThreshold = r.recommendedPinch; });
    setSaved(true);
  };
  const skip = () => { stop(); save.updateSettings((s) => { s.inputMode = (navigator.maxTouchPoints ?? 0) > 0 ? 'touch' : 'mouse'; }); onDone(); };

  const first = checks.find((c) => c.state === 'fail') ?? checks.find((c) => c.state === 'warn') ?? checks.find((c) => c.state === 'pending');

  return (
    <section className="calib" aria-labelledby="cal-h">
      <div className="calib__panel panel">
        <div className="page-head"><Button kind="ghost" onClick={() => { stop(); onDone(); }}>← Back</Button><h1 id="cal-h" className="page-title">Calibrate camera</h1><CameraBadge /></div>
        <p className="muted">Hold one hand up, palm toward the camera. Open it, then pinch thumb and index together a few times. Everything below is measured live from your camera.</p>

        {!live ? (
          <div className="calib__start">
            <p>The camera starts only when you press the button. Video stays on this device.</p>
            <Button kind="primary" onClick={() => void start()} disabled={busy} autoFocus>{busy ? 'Starting…' : 'Turn camera on'}</Button>
            {(problem || ['denied', 'unavailable', 'error'].includes(tracking.state)) && <p className="notice notice--warn" role="alert">{problem || `${tracking.message} ${webcam.getHint()}`}</p>}
          </div>
        ) : (
          <>
            <ul className="checks" aria-label="Calibration checks">
              {checks.map((c) => <li key={c.id} className={`check check--${c.state}`}><span className="check__i" aria-hidden="true">{ICON[c.state]}</span><span className="check__l">{c.label}<span className="sr-only">: {WORD[c.state]}</span></span><span className="check__m">{c.message}</span></li>)}
            </ul>
            <p className="calib__status" role="status" aria-live="polite">{saved ? 'Calibration saved.' : ready ? 'Ready: your setup looks good.' : first ? first.message : ''}</p>
            <div className="row">
              <Button kind="primary" onClick={apply} disabled={!ready || saved}>{saved ? 'Saved' : 'Save calibration'}</Button>
              {saved && <Button onClick={() => { stop(); onDone(); }} autoFocus>Done</Button>}
              {!ready && !saved && <Button onClick={() => { const r = analyzer.result(Date.now()); if (r) save.updateSettings((s) => { s.calibration = r; s.camera.pinchThreshold = r.recommendedPinch; }); stop(); onDone(); }}>Continue anyway</Button>}
              <Button onClick={stop}>Turn camera off</Button>
            </div>
          </>
        )}
        <div className="row"><Button kind="ghost" onClick={skip}>Skip: use mouse or touch instead</Button></div>
      </div>
    </section>
  );
}
