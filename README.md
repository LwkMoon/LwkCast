# LwkCast

**Your hand draws the magic. Your drawing determines the spell. Your spell changes the world.**

**Play now: [lwkcast.vercel.app](https://lwkcast.vercel.app)** (webcam, mouse or touch)

LwkCast is a browser fantasy action game. Pinch your thumb and index finger in front of your webcam and draw a symbol in the air: a triangle, a spiral, an S, a square, a zigzag, or the single-stroke Null glyph. The game recognises it, grades how cleanly you drew it, turns your stroke into an animated magic circle and casts the spell at the enemies marching on your ward.

It also plays with a mouse or a touchscreen. All three inputs go through one shared stroke pipeline.

![Rift Defense](docs/screenshots/04-rift-defense.png)

| Spell | Symbol | Element | Role |
|---|---|---|---|
| Cinder | Triangle | Fire | Explosive area damage |
| Undertow | Spiral | Water | Damage and slowing |
| Gale | S-curve | Wind | Fast attack, knockback |
| Stoneward | Square | Earth | Heavy hit, shatters wards |
| Arcflash | Zigzag | Lightning | Near-instant burst, chains |
| Null | X-shaped glyph | Anti-magic | Interrupts Channelers, erases hostile shots, strips wards |

## Features

- **Rift Defense**: survive escalating waves with three points of Ward Integrity, one mana pool (100, +8/s), a shared casting recovery, and a ×5 combo for chaining *different* spells within four seconds.
- **Five enemy archetypes**: Hollow (basic), Ravager (fast), Channeler (charges a hostile spell; only Null stops it), Bulwark (warded, projects a damage-reducing aura; Stoneward or Null breaks the ward), and the **Warden** boss (telegraphed Barrage and Slam, a Seal that only one element can break, an Opening window, periodic adds; appears every 5th wave).
- **Readable weaknesses**: every foe wears the actual glyph of the spell it is weak to, never colour alone. The Grimoire shows the element wheel.
- **Three difficulties**: Easy (weaker, slower enemies, stronger spells, rough drawings still cast), Medium (the intended balance), Hard (tougher, faster enemies, weaker spells, only precise drawings cast). Pick it on the main menu or in Settings.
- **Steady webcam drawing**: hand tremor is filtered out, so a shaky hand draws a smooth line and a still hand draws nothing. A pinch only counts when the fingertips actually touch, and a small corner panel shows your hand and when the game sees a pinch. Your camera image is never shown on screen.
- **Drawing quality matters**: recognition confidence and drawing quality are separate measurements. A wobbly-but-clear triangle still casts, with less power.
- **Practice Chamber**: pick any spell, ghost outline, live recognition, accuracy grade, redraw. Never touches your records.
- **Grimoire**: per-spell stats, mastery ranks (Novice → Archmage), unlockable trails, magic-circle variants, rune styles, themes, titles, achievements.
- **Calibration** driven by real tracking data (lighting, hand visibility, distance, pinch range, stability).
- **Accessible**: keyboard navigation, visible focus, reduced-motion mode, text/icon cues alongside colour, 44px touch targets.
- **Private**: no backend, no analytics, no uploads. Camera frames never leave your device (see [Privacy](#privacy)).

## Technology

TypeScript (strict) · React 19 · Vite · Canvas 2D · Web Audio (all sound is synthesised) · MediaPipe Tasks Vision (hand landmarks) · Vitest · Playwright · static hosting on Vercel. No backend, auth, database or paid service.

## Getting started

Requires Node 20+.

```bash
npm install
npm run dev          # http://localhost:5173
```

`npm run dev` and `npm run build` first run `scripts/fetch-vendor.mjs`, which copies the MediaPipe wasm files from `node_modules` into `public/mediapipe/` and downloads `hand_landmarker.task` (about 7.5 MB, once) into `public/models/`. The shipped game therefore makes **no third-party requests at runtime**. If the download fails, webcam mode shows a clear error and mouse/touch still work.

The camera needs a secure context: `https://` or `http://localhost`.

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm test` / `npm run test:watch` | Vitest unit tests |
| `npm run bench:recognizer` | Recognition benchmark (verbose) |
| `npm run test:e2e` | Playwright E2E (`npx playwright install chromium` first) |

## Controls

- **Webcam**: touch thumb and index together to draw, open them to cast. Either hand works. The corner panel turns gold while you are drawing.
- **Mouse**: hold the button and drag. **Touch**: drag a finger.
- **Esc** pauses · **M** mutes (your volume setting is kept).
- Draw the glyph *over* an enemy to aim at it; otherwise the spell goes to the foe closest to your ward.

## Privacy

> Your camera is used for real-time hand tracking. Video is processed on your device and is never uploaded to our servers.

This is how it is actually implemented:

- The camera starts only after you press a button that says so (or start a game in webcam mode). It is released when you leave the game, settings or calibration screen. A "Camera on" indicator shows whenever a stream is live.
- Frames go from the `<video>` element straight into the local MediaPipe model and are discarded. Nothing is recorded or sent.
- LwkCast is a static site with no backend; there is nothing to upload to. The E2E suite asserts that every request is same-origin and none is a POST.
- Calibration samples a 32×24 copy of the frame to measure brightness; the pixels are not stored.
- Progress and settings live in `localStorage` (`lwkcast:progress`, `lwkcast:settings`). Old `lwkcast1` saves are migrated automatically.

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). In short: `input/` adapters emit one normalised stroke format → `recognizer/` (deterministic preprocessing, order-free chamfer template matching, structural rules) → `game/` (renderer-independent fixed-step simulation that emits events) → `render/` (one transparent canvas) and `audio/` (procedural), with React only for chrome around them. Recognition details: [docs/RECOGNITION.md](docs/RECOGNITION.md). Testing and manual hardware procedures: [docs/TESTING.md](docs/TESTING.md).

```
src/  app/ input/ recognizer/ game/ render/ audio/ storage/ ui/ config/ utils/
tests/  input/ recognizer/ game/ storage/ audio/ e2e/
legacy/   the original vanilla-JS v0.2.0 prototype sources, kept for reference
```

## Deployment (Vercel)

Static hosting; `vercel.json` is included (Vite framework, `npm run build`, output `dist`, a `Permissions-Policy` that allows the camera for the site only, and no rewrites are needed because routing is hash-based so refreshes are safe). Import the repository in Vercel and deploy; no environment variables or secrets are used. The build needs network access once, to fetch the hand model.

## Troubleshooting

- **"Camera needs a secure connection"**: open the site over https or localhost.
- **"Camera permission was denied"**: allow the camera in your browser's site settings; mouse/touch work meanwhile.
- **"The camera is in use"**: close other apps/tabs using it.
- **"Hand-tracking model failed to load"**: run `npm run vendor` (needs network) or check that `public/models/hand_landmarker.task` exists.
- **Pinch won't register**: make sure the fingertips really touch; run Settings → Calibrate camera; improve lighting; keep your palm toward the camera; raise "Pinch threshold" a little.
- **Line feels laggy or too shaky**: adjust Settings → Drawing smoothing (higher ignores more tremor, lower reacts faster).
- **Choppy visuals**: Settings → Visual quality → Medium/Low (Auto steps down on its own).

## License

[MIT](LICENSE) © 2026 LwkMoon

## Known limitations

See the end of [IMPLEMENTATION_PROGRESS.md](IMPLEMENTATION_PROGRESS.md) for the complete, honest list: notably that real-webcam hand tracking, Vite/Vitest runs, non-Chromium browsers and real mobile devices could not be exercised in the environment this was built in, and recognition accuracy was measured on synthetic strokes only.
