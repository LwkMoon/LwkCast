# Testing

## Automated

| Suite | Command | Covers |
|---|---|---|
| Unit (Vitest) | `npm test` | recognizer (ideal glyphs, validation, density/speed/source invariance, orientation policy, confidence ≠ quality, negatives), held-out benchmark, human-sample loader, storage (fresh, v0.2 (`lwkcast1`) migration, corruption, missing fields, reset, storage unavailable), progression, combat/elements/mana/combo/scoring, engine (casting transaction, Channeler vs Null, Bulwark, Warden telegraph/seal/opening, waves, pause, determinism, frame-rate independence), session controller (Practice isolation, abandon/game-over recording once), input (pointer adapters, InputManager, pinch hysteresis, hand loss, mirroring, mouse/touch/webcam equivalence), calibration, audio (volume vs mute, lifecycle, node cleanup, ambient) |
| E2E (Playwright) | `npm run test:e2e` | menu, Practice with simulated drawing, Rift Defense cast/pause/resume/finish/results/restart, Grimoire, settings persistence across reload, reset, legacy migration, privacy text, transparent-canvas layering, quality budgets, keyboard, direct-URL refresh, fake-camera permission/cleanup/fallback, denied permission, mobile touch drawing, 44 px targets |

**How this was actually run in the build environment.** Vite, Vitest and `@mediapipe/tasks-vision` could not be installed (no network), so: unit tests ran through a small Vitest-API shim (`tools/offline-verify/`), the E2E ran against an esbuild bundle of the same sources served statically (MediaPipe stubbed to fail like a missing model), and the type check ran on TypeScript 6 with stand-in React/Vitest typings. Run the real commands above on a normal machine to confirm: the tests import from `vitest` and `@playwright/test` and are unchanged. `npm run typecheck` uses the real `@types/react`, which the stand-ins only approximate.

## Not verified here (needs you)

Camera hardware and real hand tracking were not tested. Neither were any non-Chromium browser, real phones/tablets, audible audio, screen readers, or a Vercel deployment. Procedures:

**M1 Hand tracking (desktop Chrome, Edge, Firefox, Safari).** `npm run dev`; Settings → Input: Webcam → Turn camera on. Check: permission prompt appears only after the click; "Camera on" badge shows; the corner hand panel shows your hand and turns gold only when thumb and index actually touch (hold them a finger-width apart: it must stay OPEN); moving left moves the cursor left; pinch draws a smooth trail; holding still while pinched draws nothing; releasing casts with no tail; no camera image appears anywhere; "Turn camera off" ends the camera LED/indicator; leaving a game screen does too. Try both hands. Record the diagnostics overlay (tracking Hz, inference ms, GPU/CPU).
**M2 Calibration.** Settings → Calibrate. In a dark room expect a Lighting failure; with a bright window behind you expect "too bright"; far/close hand expect distance messages; cover the camera mid-way expect tracking-loss messages; check it only reaches Ready after you really open and pinch.
**M3 Recognition on real hands.** Draw each of the six glyphs 20 times in Practice with Developer mode on; save samples to `tests/recognizer/fixtures/human/`; run `npm test`.
**M4 Mobile.** iOS Safari and Android Chrome: defaults to Touch; no page scroll/zoom while drawing; safe areas under notches; pause on app-switch; Rift playable one-handed.
**M5 Privacy.** DevTools → Network while using the camera: all requests are same-origin GETs for static files; no request carries image data; Application → camera permission revoked ⇒ clear message.
**M6 Audio.** First gesture unlocks sound; each spell sounds distinct; mute keeps the slider value; tab-switch silences.
**M7 Accessibility.** Keyboard-only run through every screen; VoiceOver/NVDA on the menu, HUD announcements (wave banners, feedback), settings controls; Windows High Contrast.
**M8 Performance.** On the target mid-range desktop with Quality = High, run the performance overlay for a full session including a Warden fight and record fps/p95.
