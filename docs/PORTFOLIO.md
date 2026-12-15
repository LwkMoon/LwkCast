# LwkCast: portfolio materials

All figures here come from measurements recorded in IMPLEMENTATION_PROGRESS.md and docs/RECOGNITION.md, with their caveats. Nothing is estimated. Gameplay-video capture and the screenshots below are of the real running build.

## 1. Project description (polished)

LwkCast is a browser-based fantasy action game controlled by drawing in the air. Pinch your fingers in front of a webcam, sketch a triangle, spiral, S, square, zigzag or the single-stroke Null glyph, and watch your own line unfold into an animated magic circle that fires the spell at enemies advancing on your ward. A custom stroke recogniser judges both *which* spell you meant and *how cleanly* you drew it, so skill changes power, and a layered enemy design (weaknesses, wards, interruptible casters, a boss with a sealed core) turns the six symbols into real tactical choices. It runs entirely in the browser with on-device hand tracking: no backend, no accounts, and video never leaves the device. It also plays with mouse or touch.

## 2. Short feature summary

- Draw-to-cast with webcam pinch, mouse or touch, through one shared stroke pipeline
- Six spells with distinct mechanics, magic circles, particles and procedurally synthesised sound
- Rift Defense survival mode: waves, combo chains, mana, five enemy types, a telegraphed boss
- Practice Chamber with ghost guide and live recognition feedback
- Grimoire progression: mastery ranks, cosmetics, achievements; versioned local saves with migration
- Calibration driven by live tracking data; accessibility, reduced motion, responsive/mobile layout
- Strict TypeScript, ~250 unit tests, 20 end-to-end tests

## 3. Technical architecture explanation

Input adapters (webcam / mouse / touch) emit one normalised stroke format. A deterministic recogniser (arc-length resampling, a symmetric chamfer template match, explicit structural rules) returns a spell, a confidence and a quality grade. A renderer-independent fixed-timestep game engine consumes casts and emits events that drive a single transparent Canvas 2D renderer, a procedural Web Audio engine and a versioned save layer. React renders only the chrome around them and never per frame. The camera image is never shown; hand tracking drives the cursor, and a small corner panel shows the hand skeleton and pinch state. See docs/ARCHITECTURE.md.

## 4. Case-study outline

1. **Premise**: spells you literally draw; the promise "your hand draws the magic".
2. **Constraints I set**: static site, privacy-first, no backend, three input modes, original art/sound/design.
3. **Starting point**: a 41 KB vanilla-JS prototype with global state; what to keep, what to rewrite.
4. **Real-time hand tracking**: pinch metric normalised by palm size, hysteresis and debounce, One Euro smoothing, hand-loss grace, mirroring, camera lifecycle.
5. **Gesture recognition**: why correspondence matching failed on zigzags; the chamfer switch; corners as short turning runs; independence from speed, density and input source.
6. **Procedural rendering**: stroke → ring morph, six distinct circle structures, original procedural runes, particle pooling, quality tiers.
7. **Audio synthesis**: declarative sound recipes, voice caps, node cleanup, mute vs volume.
8. **Game design and architecture**: counters, wards, interrupts, the boss as a pattern machine; fixed-step simulation and event-driven presentation.
9. **Performance engineering**: measuring, finding that `shadowBlur` dominates, splitting `glow`/`blur`, adaptive quality driven by real frame interval.
10. **Privacy**: what the claim means technically and how it is verified in tests.
11. **Testing and honesty**: benchmark with a held-out seed; what could not be tested and how that is disclosed.
12. **Results and what's next**: real human data, worker inference, more bosses.

## 5. Technical challenges and how they were solved

| Challenge | What happened | Solution |
|---|---|---|
| Recognition depended on how a stroke was sampled | Index-by-index matching punished unevenly spaced corners (zigzag accuracy 35% at deliberate noise) | Arc-length resampling + order-free symmetric chamfer distance: 78% → 92.5% on the tuning set, with no start-point/direction expansion needed |
| Phantom corners | Per-joint turning on a dense path is dominated by hand jitter (up to ~2 spurious turns on a clean triangle) | Measure turning on a coarse path; define a corner as a *short same-sign run* rather than a peak, which also separates S-lobes from corners |
| Rotation made spells indistinguishable | A slim S turned 90° was accepted as Gale | Per-spell orientation policy plus a bounding-box aspect rule, with a test |
| Webcam vs mouse fairness | Smoothing could bias results | Same recogniser for all sources; webcam strokes re-expressed as landmark frames and compared: webcam is slightly worse (97.2% vs 99.4%), never better |
| Clipped strokes at screen edges | Sensitivity gain clamped to 0..1 flattened strokes | Unclamped geometry; only the cursor is clamped |
| Shaky webcam lines, accidental pinches | Raw fingertip midpoint, loose 2D pinch | One Euro filter + tremor dead zone; 3D pinch with tighter threshold, start back-fill and release trimming |
| Impact before animation | Bolt landed before the circle released | Uniform 0.3 s cast wind-up tied to the circle timeline |
| Glow cost | 15 fps vs 57 fps in the same stress scene (software-rendered) | Split cheap additive glow from `shadowBlur`; Auto quality steps down from the measured frame interval |
| Bugs only a real browser showed | Unbound `subscribe`, lost fallback notice, swallowed strokes under UI panels, boss glyph off-screen, HUD hiding the ward line | Ran the actual build in Chromium, fixed each, added regression tests |

## 6. Gameplay video: 20-second shot plan

Capture at 1080p from the real build, with a picture-in-picture of the player's hand if you want to show the gesture; the game itself never shows the camera.

| Time | Shot | What to show |
|---|---|---|
| 0:00–0:02 | Main menu | LWKCAST wordmark, slowly turning ring, tagline |
| 0:02–0:05 | Hand in frame (corner hand panel) | Pinch turns the panel gold, glowing trail begins |
| 0:05–0:08 | Draw a triangle over a fire-weak Hollow | Trail → **stroke morphs into the Cinder circle**, runes light up, "Cinder · Excellent 91%" |
| 0:08–0:11 | Cut: Gale S on a Ravager, Arcflash zigzag chain | Distinct circles and impacts; combo ×3 appears |
| 0:11–0:14 | Channeler charging ring → Null glyph | Violet void circle, "SILENCED" |
| 0:14–0:18 | Warden: seal with a spell glyph, break it with the matching spell, "OPEN · double damage" | Boss telegraph, seal break flash |
| 0:18–0:20 | Wordmark + "Draw the magic" + privacy line | "Video never leaves your device." |

## 7. Image assets

Real screenshots of the finished game are in `docs/screenshots/`: menu, practice with ghost guide, mid-stroke trail, a magic circle per spell (`circle-*.png`), Rift Defense with all enemy types, the Warden's seal and barrage telegraph, pause, results, Grimoire (spells and rewards), settings, calibration, privacy, and two mobile screens. Re-capture on a real GPU-accelerated browser with the camera live for the final case-study hero image (these were captured in headless Chromium without a camera).

## 8. Notes for the case study

Do not quote an accuracy figure without saying it is measured on synthetic strokes. Do not quote a frame rate without the device. The honest framing (what was measured, how, and what remains) is a strength of this project.
