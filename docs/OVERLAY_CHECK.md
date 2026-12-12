# OVERLAY CHECK (Phases H1-H2)

## H1: tracking to rig

Run 2026-12-12 with `node tools/check_overlay.mjs` (headless Chromium, live viewer code). For each preset key pose the rig is posed, 25 WebXR joint poses are made from the posed bones (random rotation and position, hand 7 % larger than the model), and fed through js/overlay.js (process) and js/handtrack.js. Angles compared: MCP2-5 flexion and abduction, PIP2-5, DIP2-5, thumb CMC FE/AA, thumb MCP, thumb IP (20). Noise = Gaussian, 2 mm RMS per joint per frame, new each frame, 36 frames (0.5 s at 72 Hz) through the one-euro filter. Joint distance = 21 joint centres (all but CMC2-5), model vs tracked.

PASS (docs/OVERLAY.md): every angle within 3° (no noise) and 10° (2 mm noise); mean joint distance ≤ 3 mm; overlay JS ≤ 3 ms mean.

Calibration (flat hand, palm down, 2 mm noise): scale 1.07 (truth 1.07), finished after 3.0 s: PASS (pass = within 2 %).

| pose | worst angle, no noise (°) | worst angle, 2 mm noise, filtered (°) | single frame, 2 mm noise (°) | joint distance, no noise: mean / max (mm) | 2 mm noise vs true joints: mean / max (mm) | pass |
|---|---|---|---|---|---|---|
| Neutral | 0.0 mcp4_flex | 2.3 ip1 | 18.2 | 0.0 / 0.1 | 1.2 / 3.5 | PASS |
| Full fist | 0.0 mcp2_abd | 3.3 dip4 | 15.6 | 0.0 / 0.0 | 1.5 / 2.7 | PASS |
| Hook fist | 0.0 mcp4_flex | 4.4 dip2 | 18.1 | 0.0 / 0.0 | 1.6 / 2.9 | PASS |
| Straight fist | 0.0 mcp2_abd | 4.7 dip5 | 16.1 | 0.0 / 0.0 | 1.1 / 2.6 | PASS |
| Intrinsic plus | 0.0 mcp4_abd | 5.1 dip2 | 13.0 | 0.0 / 0.0 | 1.3 / 3.2 | PASS |
| Claw (intr. minus) | 0.0 cmc1_fe | 5.2 pip5 | 19.8 | 0.0 / 0.0 | 2.5 / 5.0 | PASS |
| Tip pinch | 0.0 mcp4_flex | 5.6 dip4 | 16.6 | 0.0 / 0.0 | 1.2 / 3.0 | PASS |
| Key pinch | 0.0 mcp4_abd | 7.0 dip5 | 17.7 | 0.0 / 0.0 | 5.2 / 10.5 | PASS |
| Finkelstein (key 1) | 0.0 mcp3_abd | 5.1 dip5 | 21.9 | 0.0 / 0.0 | 1.3 / 3.2 | PASS |
| Finkelstein (key 2) | 0.0 mcp3_abd | 2.8 dip3 | 13.5 | 0.0 / 0.0 | 0.9 / 1.8 | PASS |
| Phalen | 0.0 mcp4_flex | 5.6 dip4 | 19.5 | 0.0 / 0.0 | 1.3 / 2.7 | PASS |
| Reverse Phalen | 0.0 mcp4_flex | 3.4 dip4 | 19.5 | 0.0 / 0.1 | 1.0 / 2.7 | PASS |
| Dart-thrower's (key 1) | 0.0 mcp4_flex | 4.7 dip4 | 26.7 | 0.0 / 0.0 | 1.3 / 2.6 | PASS |
| Dart-thrower's (key 2) | 0.0 mcp4_flex | 3.8 dip5 | 16.5 | 0.0 / 0.0 | 1.3 / 3.8 | PASS |
| Pronation-supination (key 1) | 0.0 mcp4_flex | 1.5 dip3 | 15.6 | 0.0 / 0.1 | 1.1 / 2.2 | PASS |
| Pronation-supination (key 2) | 0.0 mcp4_flex | 5.2 dip5 | 17.2 | 0.0 / 0.1 | 1.5 / 3.5 | PASS |
| Kapandji 1 | 0.0 mcp4_flex | 2.6 dip5 | 14.8 | 0.0 / 0.1 | 1.2 / 3.8 | PASS |
| Kapandji 2 | 0.0 mcp4_flex | 4.0 dip5 | 14.4 | 0.0 / 0.1 | 1.5 / 4.3 | PASS |
| Kapandji 3 | 0.0 mcp4_flex | 6.0 dip5 | 13.5 | 0.0 / 0.1 | 1.2 / 2.6 | PASS |
| Kapandji 4 | 0.0 mcp4_flex | 3.2 dip4 | 15.7 | 0.0 / 0.1 | 1.3 / 4.0 | PASS |
| Kapandji 5 | 0.0 mcp5_flex | 4.4 dip5 | 20.5 | 0.0 / 0.1 | 1.3 / 3.1 | PASS |
| Kapandji 6 | 0.0 mcp5_flex | 3.7 dip4 | 15.1 | 0.0 / 0.1 | 0.8 / 2.1 | PASS |
| Kapandji 7 | 0.0 mcp4_flex | 7.6 dip2 | 13.8 | 0.0 / 0.1 | 1.2 / 3.4 | PASS |
| Kapandji 8 | 0.0 mcp4_flex | 6.8 dip2 | 15.7 | 0.0 / 0.1 | 1.2 / 2.3 | PASS |
| Kapandji 9 | 0.0 mcp4_flex | 5.3 dip5 | 19.3 | 0.0 / 0.1 | 1.0 / 2.9 | PASS |
| Kapandji 10 | 0.0 mcp4_flex | 4.0 ip1 | 22.2 | 0.0 / 0.1 | 1.7 / 4.7 | PASS |

Ring / little CMC cupping (estimated in the fit, not in the pass rule): worst error 0.0° (no noise).

Filter lag (MCP2-5 flexion ramps, no noise; one-euro min cutoff 1 Hz, beta 0.05): 150°/s -> 11.1 ms; 300°/s -> 7.6 ms.

Overlay JS per frame (process: angles, fit, filters, rig solve, bone matrices, error; + scene matrices), neutral <-> full fist with 2 mm noise, 216 frames, desktop CPU of this run: mean 0.25 ms, 95th pct 0.40 ms, max 0.7 ms: PASS.

H1 failed: none

## H2: look, landmarks and speed

Speed: the H1 hand sequence (neutral <-> full fist, 2 mm noise, 216 timed frames). JS per frame = overlay.frame (tracking, pose, bones, tissue jobs of the shown layers within the 3 ms budget) + scene matrices + landmark labels. Desktop CPU of this run; Quest 3 is slower, but the budget is in ms, so it only takes more frames per tissue update. Ghost skin on, no landmark unless named.

PASS (docs/OVERLAY.md): mean ≤ 5 ms and 95th percentile ≤ 11 ms with one layer shown.

| shown | structures | tissue jobs | frames per full tissue update | mean (ms) | 95th pct (ms) | max (ms) | pass |
|---|---|---|---|---|---|---|---|
| Bones only | 50 | 2 | 1.0 | 0.31 | 0.50 | 0.8 | info |
| Bones + tendons | 104 | 71 | 2.4 | 2.87 | 4.10 | 11.3 | PASS |
| Bones + nerves | 81 | 94 | 1.0 | 2.34 | 3.10 | 3.5 | PASS |
| Bones + vessels | 84 | 119 | 1.6 | 2.34 | 3.50 | 5.0 | PASS |
| Bones + pulleys | 88 | 2 | 1.0 | 0.29 | 0.50 | 1.2 | PASS |
| All five layers | 207 | 280 | 3.7 | 2.97 | 3.70 | 4.0 | info |
| Bones + tendons + carpal tunnel landmark | 108 | 86 | 2.1 | 2.85 | 3.70 | 4.4 | info |

For comparison, the normal full soft-tissue update of every layer (move.js), every frame: mean 8.37 ms, 95th pct 10.30 ms.

Spread update = normal update: tendons shown, after Freeze, 42 tissue meshes, largest vertex difference 0.0e+0 mm: PASS.
Freeze: pose kept, all shown tissue updated in the same frame (5.2 ms): PASS; stays visible with no hand: PASS; after Follow, no hand for 0.4 s -> hidden, "Tracking lost": PASS.
Left-palm menu: shown palm up PASS; no press at 6 cm PASS; fingertip touch presses Freeze PASS; holding does not repeat PASS; hidden palm down PASS; hidden without a left hand PASS.
Shaders (outline skin, ghost skin, 3 landmarks, forearm fade), rendered: WebGL errors 0: PASS. Stop restores layers, clip and materials: PASS.

Landmarks: missing structures: none (PASS).

- Carpal tunnel: Flexor retinaculum; Pisiform, 1.5 mm from the flexor retinaculum; Hook of hamate (part), 9.1 mm from the flexor retinaculum; Scaphoid tubercle (part), 6.8 mm from the flexor retinaculum; Trapezial ridge (part), 5.2 mm from the flexor retinaculum; Median nerve; Palmar branch (median n.); Recurrent motor branch
- A1 pulleys: A1 index, palm dot 4.8 mm above the pulley centre; A1 middle, palm dot 6.7 mm above the pulley centre; A1 ring, palm dot 2.9 mm above the pulley centre; A1 little, palm dot 1.2 mm above the pulley centre; A1 thumb, palm dot 2.7 mm above the pulley centre
- First dorsal compartment: 1st compartment (retinaculum over APL + EPB) (part); APL; EPB; Radial styloid (part); Superficial branch (radial n.)
- Retinaculum over APL + EPB (EPB1, APL): 77 of 262 vertices within 6 mm of the tendons, coloured capsule 30.2 mm long, radius 9.7 mm.

H2 failed: none
