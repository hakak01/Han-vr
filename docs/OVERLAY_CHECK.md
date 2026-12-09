# OVERLAY CHECK (Phase H1: tracking to rig)

Run 2026-12-09 with `node tools/check_overlay.mjs` (headless Chromium, live viewer code). For each preset key pose the rig is posed, 25 WebXR joint poses are made from the posed bones (random rotation and position, hand 7 % larger than the model), and fed through js/overlay.js (process) and js/handtrack.js. Angles compared: MCP2-5 flexion and abduction, PIP2-5, DIP2-5, thumb CMC FE/AA, thumb MCP, thumb IP (20). Noise = Gaussian, 2 mm RMS per joint per frame, new each frame, 36 frames (0.5 s at 72 Hz) through the one-euro filter. Joint distance = 21 joint centres (all but CMC2-5), model vs tracked.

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

Overlay JS per frame (process: angles, fit, filters, rig solve, bone matrices, error; + scene matrices), neutral <-> full fist with 2 mm noise, 216 frames, desktop CPU of this run: mean 0.20 ms, 95th pct 0.30 ms, max 0.8 ms: PASS.

H1 failed: none
