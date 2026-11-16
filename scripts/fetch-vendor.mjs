#!/usr/bin/env node
/**
 * Prepares self-hosted MediaPipe assets so the shipped app makes NO third-party requests at runtime:
 *   public/mediapipe/wasm/*      ← copied from node_modules/@mediapipe/tasks-vision/wasm (no network needed)
 *   public/models/hand_landmarker.task ← downloaded once from Google's model bucket if missing (needs network)
 * Runs automatically before `dev` and `build` (see package.json). Safe to re-run.
 */
import { cpSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wasmSrc = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const wasmDst = join(root, 'public/mediapipe/wasm');
const modelDst = join(root, 'public/models/hand_landmarker.task');
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

if (existsSync(wasmSrc)) {
  mkdirSync(wasmDst, { recursive: true });
  cpSync(wasmSrc, wasmDst, { recursive: true });
  console.log('✓ MediaPipe wasm copied to public/mediapipe/wasm');
} else {
  console.warn('! @mediapipe/tasks-vision not installed yet; run `npm install` first. Webcam mode will be unavailable.');
}

if (existsSync(modelDst) && statSync(modelDst).size > 1_000_000) {
  console.log('✓ hand_landmarker.task already present');
} else {
  try {
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    mkdirSync(dirname(modelDst), { recursive: true });
    writeFileSync(modelDst, Buffer.from(await res.arrayBuffer()));
    console.log('✓ hand_landmarker.task downloaded to public/models');
  } catch (e) {
    console.warn(`! Could not download the hand model (${e.message}). Webcam mode will show a clear error; mouse and touch are unaffected.`);
  }
}
