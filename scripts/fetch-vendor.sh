#!/bin/sh
# Downloads MediaPipe assets so LwkCast runs fully offline/self-hosted (nothing loads from a CDN at runtime).
set -e
cd "$(dirname "$0")/.."
V=0.10.14
mkdir -p vendor/tasks-vision vendor/_t
npm pack @mediapipe/tasks-vision@$V --pack-destination vendor/_t
tar -xzf vendor/_t/*.tgz -C vendor/_t
cp vendor/_t/package/vision_bundle.mjs vendor/tasks-vision/
cp -r vendor/_t/package/wasm vendor/tasks-vision/
rm -rf vendor/_t
curl -L -o vendor/hand_landmarker.task https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
echo "Done. Start with: npm start"
