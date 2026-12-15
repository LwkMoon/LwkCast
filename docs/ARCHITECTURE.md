# Architecture

```
            ┌──────────── input/ ─────────────┐
 webcam ──► WebcamInput ─► HandTracker (MediaPipe, throttled loop)
            └► HandStrokeProcessor (3D pinch + hysteresis, mirror, One Euro + tremor dead zone, hand-loss grace)
 mouse  ──► MouseInput ┐
 touch  ──► TouchInput ┴► PointerInput (Pointer Events, capture, cancel)
                          │   all emit the same events
                          ▼
                    InputManager ──► Stroke { id, source, viewport, points[x,y,t] }
                          ▼
                    recognizer/  StrokeRecognizer ──► { status, spell, confidence, quality, grade }
                          ▼
                    game/SessionController ──► GameEngine.cast({ spell, quality, aim })
                          │                          │ fixed-step simulation, emits GameEvents
        ┌─────────────────┼──────────────────────────┤
        ▼                 ▼                          ▼
   render/CanvasRenderer  audio/AudioEngine      storage/SaveManager
   (one transparent canvas)  (procedural)         (versioned localStorage)
        ▲
   StageHost (loop, resize, quality) ◄── React (ui/): menus, HUD, settings, grimoire; 10 Hz HUD snapshot
```

## Boundaries

- **Input adapters know nothing about spells or enemies.** They emit `onStrokeStart/Point/End/Cancel` with normalised points. Switching mode mid-stroke cancels it (never casts). `InputManager.start(sameMode)` is a no-op so a live camera is never torn down by accident.
- **The recognizer is a pure function of geometry.** It ignores `source`, timestamps and point density (tested).
- **The game engine knows nothing about canvas, React or audio.** `GameEngine.update(dt)` accumulates frame time into fixed 1/60 s steps (clamped to 0.1 s per frame, max 8 steps), so gameplay is frame-rate independent (tested at 30 and 144 fps). `pause()` makes `update` a no-op, so nothing moves while paused. State changes are announced as `GameEvent`s; the renderer, audio, HUD and save layer all subscribe.
- **Cast transaction order** (`SpellManager.castSpell`): active → known spell → recovery → mana → target → *only then* spend mana, set recovery, count the cast, register combo, emit `cast`. A rejected cast cannot change statistics. Persistence listens to the single `cast` event, so a cast is counted exactly once.
- **Rendering** reads simulation state each frame and draws onto a transparent canvas. It decides no outcomes. React never re-renders per frame: HUD state is a snapshot refreshed ~10 Hz and on notable events (`useSyncExternalStore`).

## Layering

`stage__bg` (stars) → `<video>` → `stage__tint` → `stage__fx` (transparent canvas) → `stage__hand` (corner panel) → React HUD. The camera image is never shown: the `<video>` element only feeds hand tracking and sits at near-zero opacity (not `display: none`, which can stop decoding in some browsers). The drawing cursor uses the same cover/mirror transform the camera frame would have (`input/coordinates.ts`), so hand movement maps to the screen the same way on any screen shape.

The hand skeleton lives in a small fixed panel in the bottom-right corner (`render/HandPanel.ts`). It is centred on the palm and scaled by palm size, so it shows the hand's pose and pinch state without moving around the screen. The thumb and index tips turn gold while a pinch is registered.

## Simulation design

- Arena: x and y are fractions of the stage; distances are aspect-corrected. The ward line is `WARD_Y = 0.82`, above the bottom HUD on every screen shape.
- Weakness: every enemy has one visible weakness (drawn as the spell glyph) and one resistance from a fixed wheel (`config/elements.ts`); effective ×2, resisted ×0.55. The Grimoire text is generated from the same table, with a test that it matches combat.
- **Cast wind-up** (0.3 s, uniform): the bolt leaves as the magic circle releases, so impact never precedes the animation that caused it.
- Warden: a data-driven pattern machine (`entities/warden.ts`): rotation of `seal-up`, `barrage`, `slam`; telegraph timers; seal HP and element; opening window; adds. More bosses need new definitions, not new engine code.
- Waves (`WaveManager`): composition by unlock thresholds and budget (Hollows → Ravagers at 2 → Channelers at 4 → Bulwarks at 7 → coordinated groups from 9; a Warden every 5th wave), seeded RNG, no stalling (next wave starts when ≤1 enemy remains or after 45 s).

## Webcam subsystem

`WebcamInput` (permission after a user gesture, stream lifecycle, track cleanup, error classification) → `HandTracker` (lazy `import('@mediapipe/tasks-vision')`, GPU→CPU fallback, detection on its own schedule via `requestVideoFrameCallback`, throttled to 30 Hz, never inside the render loop, with measured fps and inference time) → `HandStrokeProcessor` (pure, frame-driven, unit-tested). Pinch ratio = thumb–index distance ÷ palm size, measured in 3D (MediaPipe depth included, so fingers that overlap on screen but are apart in depth are not a pinch), which makes it independent of hand distance. The default close threshold (0.21 of palm size) needs the fingertips to actually meet. Closing must hold for 3 frames (about 100 ms) and the stroke is then back-filled from the first closed frame, so the debounce never clips the start of a glyph. Releasing needs only a partial opening (open threshold = 1.6× close) for 2 frames, and the points from those release frames are dropped, so opening fingers leave no tail. A hand lost beyond 250 ms *cancels* the stroke.

Steadiness: the drawing point goes through a One Euro filter (low base cutoff, high speed coefficient: heavy smoothing when the hand is slow or still, little lag in a real stroke) and then a tremor dead zone ("string pull"): movement inside a small radius is ignored, and beyond it the point is pulled along behind the hand. A trembling but stationary hand draws nothing and the cursor stays still. The "Drawing smoothing" setting scales both.

## Difficulty

`config/balance.ts` holds one `DIFFICULTY` table. A Rift run takes the chosen profile when it starts (`GameEngine` `mods`): enemy health and speed, enemy shot speed, spell damage, mana regeneration and a score multiplier. The same table sets the recognizer cut-offs (`qualityFloor`, `maxScore`, `minMargin`): Easy casts rough drawings (38%+), Medium is the baseline (55%+), Hard needs precise ones (72%+). Medium uses the shared recognizer unchanged.

**Worker decision:** inference runs on the main thread in a throttled, decoupled loop, not in a Web Worker. MediaPipe Tasks Vision loads its runtime through script injection and WebGL, which is not reliably supported in module workers across browsers, and this could not be verified without hardware or the package, so no unsupported capability was invented. The loop reports `inferenceMs` and tracking fps in the diagnostics overlay so the cost is measurable on real devices.

## Persistence

Two keys: `lwkcast:progress` and `lwkcast:settings` (versioned, sanitised field-by-field, never throws). Legacy `lwkcast1` is migrated once (scores, wave, per-spell casts/accuracy/power, tutorial flag, selected trail; earned trails re-granted) and left in place; explicit reset removes it too. Corrupt JSON is backed up under `<key>:corrupt` and replaced with defaults. If `localStorage` throws, an in-memory store takes over and the UI says progress is not being saved. Unlocks are set-based (`newlyUnlocked`), so jumping from 29 to 640 casts still grants every threshold passed.

## Performance design

- Particle pool is fixed-size (`particleCap`: 700 / 320 / 110) with no per-frame allocation; emitters scale by pool pressure and reduced motion.
- Quality profiles separate `glow` (cheap additive blending) from `blur` (`shadowBlur`, the dominant rasterisation cost). **Auto** starts at the device default and steps down if the measured frame interval stays above ~28 ms; it never steps back up in a session.
- Audio: voices capped (28 total, per-sound caps), every node disconnected on `ended`, ambient bed built from oscillators + an LFO (no timers).

Measured numbers are in IMPLEMENTATION_PROGRESS.md, with their caveats.
