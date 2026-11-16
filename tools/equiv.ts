import { HandStrokeProcessor, defaultHandConfig } from '../src/input/HandStrokeProcessor';
import { InputManager } from '../src/input/InputManager';
import { StrokeRecognizer } from '../src/recognizer/StrokeRecognizer';
import { SPELL_IDS } from '../src/config/spells';
import type { Stroke, InputHandlers } from '../src/input/types';
import { generate, makeRng, type Noise } from '../tests/recognizer/synthetic';
import { strokeToHandFrames } from '../tests/input/helpers';
const rec = new StrokeRecognizer();
function viaWebcam(s: Stroke, smoothing: number): Stroke | null {
  const p = new HandStrokeProcessor({ ...defaultHandConfig(), videoWidth: s.viewport.width, videoHeight: s.viewport.height, viewWidth: s.viewport.width, viewHeight: s.viewport.height, sensitivity: 0.125, smoothing });
  const mgr = new InputManager(() => s.viewport); let out: Stroke | null = null; mgr.onStroke((x) => (out = x));
  mgr.register({ mode: 'webcam', start: async () => undefined, stop: () => undefined, getTrackingStatus: () => ({ mode: 'webcam', state: 'tracking', message: '' }), getCursor: () => p.cursor, setHandlers: (h: InputHandlers) => p.setHandlers(h) });
  void mgr.start('webcam'); for (const f of strokeToHandFrames(s)) p.process(f); return out;
}
for (const smoothing of [0, 0.5, 1]) for (const noise of ['normal', 'sloppy'] as Noise[]) {
  const r = makeRng(777); let n = 0, agree = 0, dq = 0, k = 0, bias = 0, rawOk = 0, webOk = 0;
  for (const sp of SPELL_IDS) for (let i = 0; i < 60; i++) {
    const raw = generate(sp, r, { noise, source: 'webcam', hz: 30 }); const w = viaWebcam(raw, smoothing); n++; if (!w) continue;
    const a = rec.recognize(raw), b = rec.recognize(w); if (a.spell === sp) rawOk++; if (b.spell === sp) webOk++; if (a.spell === b.spell) agree++;
    if (a.status === 'recognized' && b.status === 'recognized') { dq += Math.abs(a.quality - b.quality); bias += b.quality - a.quality; k++; }
  }
  console.log(`smoothing=${smoothing} ${noise.padEnd(6)} n=${n} | correct raw ${(100 * rawOk / n).toFixed(1)}% vs webcam ${(100 * webOk / n).toFixed(1)}% | same-verdict ${(100 * agree / n).toFixed(1)}% | mean |Δquality| ${(dq / k).toFixed(2)}  mean Δquality ${(bias / k).toFixed(2)}`);
}
