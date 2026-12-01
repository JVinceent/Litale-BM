# Benchmark: sampaguita story

Story: `references/crush.txt`. Model: FLUX.2 klein 4B, 1024x1024, seed 1.

| Experiment | Input | Status |
|---|---|---|
| A | Old text-only prompts (FLUX.1 schnell) | **Historical**, not a controlled baseline: different model, prompts and settings |
| B | Structured text prompt with character descriptions | 4 pages generated, not yet scored |
| C | B + character face references | 4 pages generated, not yet scored |
| C2 | C with black-and-white wording (all scenes) and new window layout (scene 3) | 4 pages generated, not yet scored |
| C3 | C2 with simple coloring-page style, 768x1024 portrait (overrides the size above) | 1 of 4 pages generated |
| C4 | C3 with crescent moon, soft smile, simpler guitar and a more child-friendly mood | 1 of 4 pages generated |
| C5 | C4 in landscape, 1024x768 (overrides the size above) | 1 of 4 pages generated |
| C6 | Shorter C5 prompt with exact layout, counts and adult proportions, 1024x768 | 2 of 4 pages generated |
| C7 | C6 with the owner's target line style: even medium outlines, layered outline background | 1 of 4 pages generated |
| D | C + fixed style reference | Blocked: no style image in `outline-inputs/style/` |

## Procedure

1. Run one experiment and one scene at a time, from the project folder:
   ```bash
   node --env-file=.env outline.mjs outline-inputs/benchmark/sampaguita-B-scene1.json
   ```
   Change `B` to `C` and the scene number (1-4). The image and its record (model, prompt, seed,
   references, latency) are saved in `results/outlines/sampaguita-<exp>-scene<n>/`.
2. Score the **original** image. Do not use `cleanup.py` for scoring; it is judged separately.
3. Add one row to the page log for every call, including failed calls and retries.
4. Do not edit a scene file between runs. A changed prompt is a new experiment: give it a new name.
5. Score an experiment only after all four of its pages exist.

## Page log

Neurons: write "unavailable" if the response or dashboard does not report it. Never write 0.

| Exp | Scene | Image | Seed | Latency (ms) | Retries | Neurons | Accepted without correction | Owner comments |
|---|---|---|---|---|---|---|---|---|
| A | 1 | `results/images/crush.whisper-large-v3.openai_gpt-oss-120b.v4.run2/scene1.jpg` | unavailable | unavailable | unavailable | unavailable | | |
| A | 2 | `results/images/crush.whisper-large-v3.openai_gpt-oss-120b.v4.run2/scene2.jpg` | unavailable | unavailable | unavailable | unavailable | | |
| A | 3 | `results/images/crush.whisper-large-v3.openai_gpt-oss-120b.v4.run2/scene3.jpg` | unavailable | unavailable | unavailable | unavailable | | |
| A | 4 | `results/images/crush.whisper-large-v3.openai_gpt-oss-120b.v4.run2/scene4.jpg` | unavailable | unavailable | unavailable | unavailable | | |
| B | 1 | `results/outlines/sampaguita-B-scene1/2026-11-30T20-14-54.481Z.jpg` | 1 | 215245 | 0 | unavailable | | |
| B | 2 | none: failed with HTTP 408 (request timeout) | 1 | unavailable | 0 | unavailable | | |
| B | 2 | none: failed with HTTP 408 (request timeout) | 1 | unavailable | 1 | unavailable | | |
| B | 2 | none: failed with HTTP 408 (request timeout) | 1 | unavailable | 2 | unavailable | | |
| B | 3 | `results/outlines/sampaguita-B-scene3/2026-11-30T20-37-13.279Z.jpg` | 1 | 202447 | 0 | unavailable | | |
| B | 4 | none: failed with HTTP 408 (request timeout) | 1 | unavailable | 0 | unavailable | | |
| B | 2 | `results/outlines/sampaguita-B-scene2/2026-11-30T20-44-25.925Z.jpg` | 1 | 39150 | 3 | unavailable | | |
| B | 4 | `results/outlines/sampaguita-B-scene4/2026-11-30T20-50-32.827Z.jpg` | 1 | 131506 | 1 | unavailable | | |
| C | 1 | `results/outlines/sampaguita-C-scene1/2026-11-30T20-52-14.553Z.jpg` | 1 | 52811 | 0 | unavailable | | |
| C | 2 | `results/outlines/sampaguita-C-scene2/2026-11-30T20-56-59.597Z.jpg` | 1 | 165202 | 0 | unavailable | | |
| C | 3 | `results/outlines/sampaguita-C-scene3/2026-11-30T21-01-03.817Z.jpg` | 1 | 28677 | 0 | unavailable | | |
| C | 4 | none: failed with HTTP 408 (request timeout) | 1 | unavailable | 0 | unavailable | | |
| C | 4 | `results/outlines/sampaguita-C-scene4/2026-11-30T21-12-52.362Z.jpg` | 1 | 8219 | 1 | unavailable | | |
| C2 | 3 | `results/outlines/sampaguita-C2-scene3/2026-11-30T21-22-43.855Z.jpg` | 1 | 39767 | 0 | unavailable | | |
| C2 | 1 | `results/outlines/sampaguita-C2-scene1/2026-11-30T21-23-52.288Z.jpg` | 1 | 10423 | 0 | unavailable | | |
| C2 | 2 | `results/outlines/sampaguita-C2-scene2/2026-11-30T21-31-19.889Z.jpg` | 1 | 52207 | 0 | unavailable | | |
| C2 | 4 | `results/outlines/sampaguita-C2-scene4/2026-11-30T21-38-55.269Z.jpg` | 1 | 51277 | 0 | unavailable | | |
| C3 | 3 | `results/outlines/sampaguita-C3-scene3/2026-11-30T22-16-18.211Z.jpg` | 1 | 237343 | 0 | unavailable | | |
| C4 | 3 | `results/outlines/sampaguita-C4-scene3/2026-11-30T22-22-43.202Z.jpg` | 1 | 162334 | 0 | unavailable | | |
| C5 | 3 | `results/outlines/sampaguita-C5-scene3/2026-11-30T22-31-02.019Z.jpg` | 1 | 51957 | 0 | unavailable | | |
| C6 | 3 | `results/outlines/sampaguita-C6-scene3/2026-11-30T22-40-40.892Z.jpg` | 1 | 34878 | 0 | unavailable | | |
| C6 | 4 | `results/outlines/sampaguita-C6-scene4/2026-11-30T22-43-46.255Z.jpg` | 1 | 16821 | 0 | unavailable | | |
| C7 | 3 | `results/outlines/sampaguita-C7-scene3/2026-11-30T23-45-13.338Z.jpg` | 1 | 9020 | 0 | unavailable | | |

## Scores (one row per experiment, all four pages together)

Rate 0-5 (0 = unacceptable, 5 = excellent; for defects, 5 = none noticeable).
Total out of 100 = character×6 + scene×5 + coloring×5 + style×3 + defects×1.

| Exp | Character consistency (30%) | Scene accuracy (25%) | Coloring usability (25%) | Art style consistency (15%) | Technical defects (5%) | Total /100 | Owner comments |
|---|---|---|---|---|---|---|---|
| A (historical) | | | | | | | |
| B | | | | | | | |
| C | | | | | | | |
| C2 | | | | | | | |
| C3 | | | | | | | |
| C4 | | | | | | | |
| C5 | | | | | | | |
| C6 | | | | | | | |
| C7 | | | | | | | |

## Decision

Is reference-based generation good enough to move to Phase 3? (owner)

- Decision: Good enough for now; proceed to Phase 3. Image quality still needs work (C6 scenes 1 and 2 not generated, gray fill and wrong details remain). Rubric scores not filled in.
- Date: 2026-12-01
