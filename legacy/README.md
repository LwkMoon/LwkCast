# LwkCast
Draw spells in the air. Webcam hand tracking (MediaPipe), template stroke recognition, procedural Canvas visuals and Web Audio.

## Run
Camera needs https or localhost, so serve the folder (don't double-click index.html):

    npm start            # or: python3 -m http.server 5173
    open http://localhost:5173

Optional, fully self-hosted tracking (otherwise it loads MediaPipe from jsdelivr + Google storage):

    npm run vendor

## Layout
- `js/core.js` canvas + helpers · `recognizer.js` $1-style templates · `audio.js` synth
- `js/state.js` game state/menu · `input.js` pointer + stroke pipeline (shared by all inputs)
- `js/webcam.js` MediaPipe, One Euro smoothing, pinch hysteresis, skeleton · `calibration.js`
- `js/game.js` spells, enemies, mana, combos · `render.js` visuals · `ui.js` menus

Controls: [ and ] resize the webcam reach zone · pinch (webcam) or drag (mouse/touch) to draw · Esc cancel/menu · H skeleton · M mute.
- `js/grimoire.js` Grimoire, unlockable trails, spell bar, tutorial, environment
