# Implementation progress

_Product name: **LwkCast** (the interim name "Sigil" was reverted at the owner's request; the `legacy/` folder and the `lwkcast1` migration are unchanged). Save keys are now `lwkcast:progress` and `lwkcast:settings`._

Legend: ✅ done and verified as described · 🟡 done, verification limited (see note) · ❌ not done

**Environment constraint that shaped verification:** no npm registry access, no webcam, one headless Chromium. Vite, Vitest and `@mediapipe/tasks-vision` could not be installed or run; see "Verification method" at the end.

## Phase 1: Stabilise the foundation

| # | Task | Status | Where | Verified by / limits |
|---|---|---|---|---|
| 1.1 | Camera/canvas layering, preview visible, mirror, dim/hide, aligned skeleton, tracking independent of preview, cleanup | 🟡 | `ui/components/Stage.tsx`, `render/CanvasRenderer.ts`, `input/coordinates.ts`, `WebcamInput.ts` | E2E: canvas pixel alpha = 0, DOM layer order, video `scaleX(-1)` + `cover`; coordinate-mapping unit tests; fake-camera E2E proves tracks end and `srcObject` clears. **Not verified with a real camera image** (preview/skeleton alignment, "hidden video keeps decoding") → manual M1 |
| 1.2 | Deterministic preprocessing | ✅ | `recognizer/preprocessing.ts`, `features.ts` | Density (4× resample), speed/Hz grid, source-label and translation/scale invariance tests |
| 1.3 | Recognition algorithm (templates, per-spell rotation, mirror, closed shapes, spiral, zigzag, S, X, ambiguity, confidence, quality, grades) | ✅ | `recognizer/*` | Chosen on test evidence (index matching 78% → chamfer 92.5% on tuning set). See docs/RECOGNITION.md |
| 1.4 | Dataset + benchmark + real-data collection | 🟡 | `tests/recognizer/{synthetic,benchmark}.ts`, Practice "Save sample", `human.test.ts` | Held-out synthetic results below. **No real human strokes collected.** |
| 1.5 | Casting transaction order | ✅ | `game/SpellManager.ts` | Tests: inactive/no-mana/recovering/no-target/invalid reject without counting; once-only counting through frames |
| 1.6 | Audio: volume vs mute, unlock, suspend/resume, cleanup | 🟡 | `audio/*` | 24 tests with a fake `AudioContext` (nodes return to baseline, caps, ambient lifecycle, mute independence); `M` and slider verified in E2E. **Audible output not verified** → M6 |
| 1.7 | Calibration from real tracking data | 🟡 | `input/calibration.ts`, `ui/settings/CalibrationScreen.tsx` | 9 analyzer tests (lighting from pixels, visibility, distance, pinch must be observed open AND closed, stability, readiness, persisted recommendation). Live camera loop not run → M2 |
| 1.8 | Progression thresholds + versioned storage | ✅ | `config/progression.ts`, `storage/*` | 25 tests: set-based threshold crossing, v0.2 (`lwkcast1`) migration, corruption backup, missing fields, storage unavailable, reset |

## Phase 2: Architecture

| # | Task | Status | Notes |
|---|---|---|---|
| 2.1 | TypeScript + Vite + React + scripts + lockfile | 🟡 | All configs and scripts written (`package.json`, `vite.config.ts`, `tsconfig.json`, `vercel.json`). **`npm install`, `vite build`, `vite preview` were never run; no lockfile; dependency ranges were not checked against the registry.** Strict `tsc` passes (TS 6.0.3 with stand-in React typings) |
| 2.2 | Module boundaries | ✅ | See docs/ARCHITECTURE.md. Structure adjusted from the sketch where it helped (e.g. `config/`, `SessionController`) |
| 2.3 | Input contract | ✅ | `input/types.ts`; adapters never reference spells (tested via `InputManager`) |
| 2.4 | Webcam subsystem | 🟡 | Permission-after-gesture, loading states, hysteresis, One Euro, either hand, mirroring, grace period, stroke cancel, track/model cleanup, denied recovery all implemented; pure parts unit-tested. **Worker inference NOT implemented** (documented decision, throttled `requestVideoFrameCallback` loop instead). MediaPipe API usage written from knowledge of `@mediapipe/tasks-vision`, never executed against the real package |
| 2.5 | Simulation independent of rendering, fixed step | ✅ | `game/GameEngine.ts`; 30 vs 144 fps equivalence, determinism, pause freeze tests |
| 2.6 | React chrome, canvas for the world, no per-frame React | ✅ | 10 Hz HUD snapshot via `useSyncExternalStore` |
| 2.7 | Test foundation | 🟡 | 247 Vitest-API tests + 20 Playwright E2E; run through the shim/offline config, not by Vitest itself |

## Phase 3: The game

| Area | Status | Notes |
|---|---|---|
| Rift Defense loop, waves, progressive difficulty, 3-point ward, mana 100/+8s, costs 18/22/16/24/26/32, shared recovery, combo ×5/4 s, scoring | ✅ | Balance in `config/balance.ts`. **Not playtested by a human**: numbers are initial and tested for consistency, not for fun |
| Enemies: Hollow, Ravager, Channeler (Null-only counter), Bulwark (ward + aura + exposed state), Warden boss (telegraphs, seal, opening, adds, tiers) | ✅ | Engine tests for each rule |
| Weakness readability (glyph badge + colour + text labels), central table | ✅ | Badge uses the spell's actual symbol; Grimoire wheel generated from the table (with a consistency test) |
| Six distinct spells (splash, slow, knockback, ward-shatter, chain, counterspell) | ✅ | |
| Pause/resume/restart/quit, Escape, tab-hidden auto-pause, game over, results, records | ✅ | Pause freezes enemies, bolts, mana, timers (tested + E2E) |
| Practice Chamber | ✅ | Isolated: no engine, no scores, no saves (tested) |
| Grimoire: stats, mastery ranks, cosmetics (trails, circles, rune styles, themes, titles), achievements | ✅ | Themes recolour the accent only; titles are shown on the main menu |
| Cast wind-up (0.3 s) | ✅ | Added so impact follows the circle animation |

## Phase 4: Polish and launch

| Area | Status | Notes |
|---|---|---|
| Visual design system, six distinct circles, runes, particles | ✅ | Screenshots in `docs/screenshots/`. Display type is a system serif stack (no web fonts fetched) |
| Menu, full settings, calibration UI, privacy page | ✅ | |
| Accessibility | 🟡 | Keyboard E2E, focus-visible, roles/labels, live regions, reduced motion (E2E asserts the flag and CSS), text+glyph cues, 44 px targets (E2E on a phone profile). **No screen-reader, high-contrast or automated axe/Lighthouse audit** |
| Responsive/mobile | 🟡 | Emulated Pixel 7: touch default, `touch-action: none`, no scroll, no overflow, safe-area meta. Real iOS/Android not tested |
| Performance | 🟡 | Measured (below). Diagnostics overlay, quality tiers, Auto adaptation implemented and verified in headless Chromium. **No mid-range desktop GPU measurement** |
| Privacy | 🟡 | E2E: every request same-origin, no non-GET; camera never starts unprompted; tracks stopped on failure. Network audit with a real live camera session not done → M5 |
| Reliability | 🟡 | No camera / denied / in use / unsupported / insecure / model failure / storage errors / audio errors all have messages and a working mouse-touch fallback. WebGL→CPU fallback code exists but was not exercised |
| Browser testing | 🟡 | Playwright's headless Chromium (desktop + Pixel 7 emulation) only. Firefox, Safari, Edge, real devices: not tested |
| README, ARCHITECTURE, RECOGNITION, TESTING, PORTFOLIO | ✅ | |
| Vercel readiness | 🟡 | `vercel.json` present, hash routing so refresh is safe, no secrets/backend. **Not built with Vite, not deployed** (no authorisation, no network) |
| Portfolio materials | 🟡 | Written; screenshots are real but headless/no camera; the 20 s video is a plan, not a recording |

## Measured results

**Recognition** (synthetic, held-out seed 9001, 1200 strokes per level, 400 negatives): clean 100.0%, deliberate 98.8%, sloppy 82.4%; false positives 0.0 / 1.0 / 0.8%; ambiguous 0.4% and rejected 0.8% at deliberate noise; per-spell and confusion data in docs/RECOGNITION.md. Latency (Node, 300 strokes): mean 5.4 ms, p95 8.3 ms, max ~18 ms.
**Webcam vs raw geometry** (same strokes as 30 fps landmark frames through the real processor): 97.2% vs 99.4% correct, mean quality −1.8 (default smoothing).
**Tests:** 247 unit (audio 24, combat 28, engine 59, session 21, calibration 9, input 37, recognizer 36, benchmark 7, human 1, storage 25) · 20 E2E (+2 mobile-only specs skipped in the desktop project by design) · strict typecheck clean.
**Rendering** (headless Chromium, software-rasterised, 1280×720, stress scene: 14 enemies and a magic circle every ~0.45 s; this is NOT a user's GPU): High 14.8 fps / Medium 57.1 / Low 56.3; JS draw time 1.1–2.0 ms in all three, so cost is rasterisation (`shadowBlur`). Auto started at High and settled on Medium at 60 fps within ~1 s. Offline production bundle: 369 KB total including React (esbuild, not Vite).

## Known limitations and genuinely unfinished work

1. Vite/Vitest/npm install never run; no lockfile; dependency versions unverified. First step on a real machine: `npm install && npm test && npm run build && npm run test:e2e`, fix whatever differs.
2. **Real webcam tracking is unverified** (the MediaPipe integration is the least-verified code). Expect tuning of pinch thresholds/smoothing once run on real hands.
3. Hand inference is on the main thread (no Worker); cost must be measured on target devices (`inferenceMs` in the overlay).
4. Recognition accuracy is synthetic-only; real strokes will be noisier. Sloppy squares (58.5% at sloppy noise) and a very fat S turned 90° are known weak spots.
5. Balance has not been human-playtested.
6. Untested: Firefox, Safari, Edge, iOS, Android, screen readers, high-contrast mode, audible audio, real GPU performance.
7. Not deployed to Vercel; the 20 s gameplay video is not recorded.
8. Hand tracking needs the model file at build time (`scripts/fetch-vendor.mjs` downloads it); without it webcam mode reports an error and mouse/touch still work.
9. `legacy/` holds the original v0.2.0 prototype sources for reference; it is not part of the build.

## First real-machine build (reported by the owner)

`npm run build` on a real install failed with two type errors that the stand-in typings in the build sandbox had hidden: `tests/e2e/helpers.ts` (`Input.dispatchTouchEvent` needs a union type, not `string`) and `vite.config.ts` (imported `node:url` with no Node typings). Both are fixed (the config no longer uses any Node API). Two further spots that real `@types/react` would have rejected were fixed pre-emptively (inline CSS custom properties now go through a typed `cssVars` helper; an untyped `let` across `try/finally` in `useBegin`), `WebWorker` was dropped from the `lib` list, and the E2E files are now type-checked here against the **real** Playwright typings (`tools/offline-verify/tsconfig.e2e.json`; a negative control reproduces the original error). Still not checkable here: real `@types/react` and Vitest typings.

## Verification method (honest account)

Unit tests: `tools/offline-verify/run-tests.mjs` (esbuild + a Vitest-API shim). Type check: TypeScript 6.0.3 with stand-in typings (`tools/offline-verify/tsconfig.json`). E2E: the real Playwright runner against an esbuild bundle (MediaPipe stubbed to fail like a missing model) with Chromium's fake camera device. Several real bugs were found only by running the actual build in a browser and fixed (unbound `subscribe`, lost camera-fallback notice, strokes swallowed by UI panels, boss seal glyph off-screen, HUD covering the ward, no loading feedback during camera start-up, dropped guidance text, broken Auto-quality metric, `shadowBlur` cost).
