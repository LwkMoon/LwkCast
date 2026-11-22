# Recognition

## Pipeline (`src/recognizer/`)

Every input mode emits the same `Stroke` (points normalised to the drawing surface, plus viewport). `StrokeRecognizer.recognize` then:

1. **Validate**: reject empty/NaN/zero-viewport strokes; drop non-finite points.
2. **Isotropic space**: multiply by viewport size so a square is a square on any screen.
3. **De-duplicate** points closer than 0.2% of the shorter side.
4. **Length check**: too short / too small ⇒ `too-short`, never a cast.
5. **Resample by arc length** to 64 points. This is what makes the result independent of drawing speed and sampling rate.
6. **Smooth** with a fixed [1,2,1] kernel *after* resampling (so strength never depends on input density).
7. **Features** (on the smoothed path; turning-based ones on a 32-point coarse path, which averages out hand jitter): closure, signed/absolute turning, corners (short same-sign turning runs ≥60° within ≤7 joints), curvature lobes, deliberate self-crossings, winding and radial monotonicity (spirals), bounding-box aspect.
8. **Normalise** into the unit box (per-axis, never expanding an axis under 15% of the other).
9. **Match** against templates with a **symmetric chamfer distance** (mean nearest-neighbour distance both ways). It is order-free, so start point and drawing direction never matter, and it tolerates unevenly spaced corners (the weakness of index-by-index matching, which is what failed first for zigzags).
10. **Rules**: explicit tolerance bands per spell (`rules.ts`) add `weight × violation` to a spell's score: closed vs open, corner counts, turning, crossings, aspect.
11. **Decide**: best score above `maxScore` ⇒ unrecognized; best-vs-second margin under `minMargin` ⇒ ambiguous; quality under 55 ⇒ unrecognized; otherwise recognized.

**Confidence** is the winner's relative margin over the runner-up. **Quality** is a monotone mapping of the winning glyph's chamfer distance. They are independent: a wobbly but obvious triangle is high-confidence/low-quality. Grades: Perfect ≥95, Excellent ≥85, Stable ≥70, Unstable ≥55, else Unrecognized (`GRADE_BANDS`, configurable). Spell power = `0.55 + 0.65 × quality/100`.

## Orientation policy (per spell)

| Spell | Rotation | Mirror |
|---|---|---|
| Cinder (triangle) | any | n/a |
| Stoneward (square) | ±45° (covers every orientation) | n/a |
| Undertow (spiral) | any | yes (either handedness) |
| Gale (S) | ±30°, plus a rule that the stroke is not wider than tall | yes |
| Arcflash (zigzag) | ±30°, plus a rule that it is not a tall stack | yes |
| Null | quarter turns and mirrors, ±12° each | yes |

A slim S turned sideways is rejected as Gale (tested). A very fat S turned 90° is nearly square and can still be accepted: a known limit of bounding-box-based orientation.

## The Null glyph

One continuous stroke with one deliberate crossing: ↘ diagonal, back along an edge, ↗ diagonal (an X joined by one side). The crossing must be interior to the stroke (between 8% and 92% of its length, ≥25% apart), so an overshoot at the end of a closed shape is not mistaken for it.

## Benchmark (`tests/recognizer/benchmark.ts`)

Synthetic labelled strokes, generated independently of the templates: random vertex placement, aspect, rotation, corner rounding, wobble, jitter, closure gaps/overshoot, random start points, speed profiles sampled at 30/60/125 Hz (12 to ~600 points per stroke), three viewport shapes including portrait phones. Three noise levels. 10 negative classes (line, arc, circle, L, V, tick, scribble, short spiral, figure-eight, blob).

Thresholds were tuned on seed **1001**. The numbers below are from seed **9001**, never used for tuning (200 strokes per spell per level, 400 negatives):

| Noise | Overall | Cinder | Undertow | Gale | Stoneward | Arcflash | Null | False positives |
|---|---|---|---|---|---|---|---|---|
| clean | 100.0% | 100 | 100 | 100 | 100 | 100 | 100 | 0.0% |
| normal ("deliberate") | 98.8% | 100 | 100 | 99.0 | 95.5 | 98.5 | 99.5 | 1.0% |
| sloppy | 82.4% | 81.0 | 98.5 | 91.0 | 58.5 | 83.0 | 82.5 | 0.8% |

At deliberate noise: ambiguous 0.4%, rejected 0.8%, wrong-spell confusions ≈0%. Sloppy weak spot: a square with rounded corners reads as a triangle or is rejected (Stoneward 58.5%). Latency in Node on the build machine: mean 5.4 ms, p95 8.3 ms per recognition (300 strokes).

**Honest caveat:** these are *synthetic* strokes. The 90% target is met on synthetic deliberate drawings; real human data has not been collected. Webcam strokes are noisier than the generator's "normal" level, so expect lower numbers until the thresholds are re-tuned on real data.

### Webcam vs mouse, same geometry

Synthetic strokes were re-expressed as hand-landmark frames at 30 fps and pushed through the real `HandStrokeProcessor` (pinch debounce, One Euro smoothing, mirroring, gain). At the default smoothing: 97.2% correct vs 99.4% for the raw strokes at normal noise, mean quality −1.8 points (96.1% / −3.1 at maximum smoothing). Webcam is slightly *worse* (lag rounds corners, the debounce drops the first pinched frame); there is no webcam-specific bonus anywhere. Mouse and touch are bit-identical for identical geometry.

## Collecting real human data

1. Settings → enable **Developer mode**.
2. Practice Chamber → select the spell you are about to draw → draw it.
3. **Save sample (dev)** downloads `lwkcast-sample-<spell>-<time>.json` (`{label, source, viewport, points[]}`).
4. Put the files in `tests/recognizer/fixtures/human/`. `tests/recognizer/human.test.ts` picks them up automatically, prints per-spell accuracy and enforces an 80% regression floor. Then re-tune `QUALITY_ANCHORS`, `maxScore` and `rules.ts` against them.

Tune against the data; never weaken a threshold only to make a number pass.
