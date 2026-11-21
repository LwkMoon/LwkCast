# Real human strokes

Drop JSON files exported from the Practice Chamber ("Save sample (dev)", Settings → Developer mode) in this folder.
Each file is `{ "label": "<spell id>", "source": "webcam|mouse|touch", "viewport": {width,height}, "points": [{x,y,t}] }`.
`human.test.ts` evaluates every file here with the same recognizer used in the game and prints per-spell accuracy.
