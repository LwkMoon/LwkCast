# Architecture

```
            ┌──────────── input/ ─────────────┐
 webcam ──► WebcamInput ─► HandTracker (MediaPipe, throttled loop)
            └► HandStrokeProcessor (pinch hysteresis, mirror, One Euro, hand-loss grace)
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

## Layering (camera preview)

`stage__bg` (stars) → `<video>` (mirrored, `object-fit: cover`, dimmable) → `stage__tint` → `stage__fx` (transparent canvas) → React HUD. The canvas never paints an opaque background, so the preview cannot be hidden by it. The video keeps playing at near-zero opacity when the preview is "hidden", so tracking is unaffected. The hand skeleton and the drawing cursor use the *same* cover/mirror transform as the video CSS (`input/coordinates.ts`), which keeps them aligned on any screen shape.

## Simulation design

- Arena: x and y are fractions of the stage; distances are aspect-corrected. The ward line is `WARD_Y = 0.82`, above the bottom HUD on every screen shape.
- Weakness: every enemy has one visible weakness (drawn as the spell glyph) and one resistance from a fixed wheel (`config/elements.ts`); effective ×2, resisted ×0.55. The Grimoire text is generated from the same table, with a test that it matches combat.
- **Cast wind-up** (0.3 s, uniform): the bolt leaves as the magic circle releases, so impact never precedes the animation that caused it.
- Warden: a data-driven pattern machine (`entities/warden.ts`): rotation of `seal-up`, `barrage`, `slam`; telegraph timers; seal HP and element; opening window; adds. More bosses need new definitions, not new engine code.
- Waves (`WaveManager`): composition by unlock thresholds and budget (Hollows → Ravagers at 2 → Channelers at 4 → Bulwarks at 7 → coordinated groups from 9; a Warden every 5th wave), seeded RNG, no stalling (next wave starts when ≤1 enemy remains or after 45 s).

## Webcam subsystem

`WebcamInput` (permission after a user gesture, stream lifecycle, track cleanup, error classification) → `HandTracker` (lazy `import('@mediapipe/tasks-vision')`, GPU→CPU fallback, detection on its own schedule via `requestVideoFrameCallback`, throttled to 30 Hz, never inside the render loop, with measured fps and inference time) → `HandStrokeProcessor` (pure, frame-driven, unit-tested). Pinch ratio = thumb–index distance ÷ palm size, so it is independent of hand distance; hysteresis (open threshold = 1.6× close) plus a 2-frame debounce prevents flicker; a hand lost beyond 250 ms *cancels* the stroke.

**Worker decision:** inference runs on the main thread in a throttled, decoupled loop, not in a Web Worker. MediaPipe Tasks Vision loads its runtime through script injection and WebGL, which is not reliably supported in module workers across browsers, and this could not be verified without hardware or the package, so no unsupported capability was invented. The loop reports `inferenceMs` and tracking fps in the diagnostics overlay so the cost is measurable on real devices.

## Persistence

Two keys: `lwkcast:progress` and `lwkcast:settings` (versioned, sanitised field-by-field, never throws). Legacy `lwkcast1` is migrated once (scores, wave, per-spell casts/accuracy/power, tutorial flag, selected trail; earned trails re-granted) and left in place; explicit reset removes it too. Corrupt JSON is backed up under `<key>:corrupt` and replaced with defaults. If `localStorage` throws, an in-memory store takes over and the UI says progress is not being saved. Unlocks are set-based (`newlyUnlocked`), so jumping from 29 to 640 casts still grants every threshold passed.

## Performance design

- Particle pool is fixed-size (`particleCap`: 700 / 320 / 110) with no per-frame allocation; emitters scale by pool pressure and reduced motion.
- Quality profiles separate `glow` (cheap additive blending) from `blur` (`shadowBlur`, the dominant rasterisation cost). **Auto** starts at the device default and steps down if the measured frame interval stays above ~28 ms; it never steps back up in a session.
- Audio: voices capped (28 total, per-sound caps), every node disconnected on `ended`, ambient bed built from oscillators + an LFO (no timers).

Measured numbers are in IMPLEMENTATION_PROGRESS.md, with their caveats.
