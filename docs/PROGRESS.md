# PROGRESS (updated 2026-12-09)

## Done
- Phases A-C, E1-E4 movement (docs/MOTION.md, MOTION_CHECK.md). Overlay plan saved: docs/OVERLAY.md (H1-H3).
- Phase H1 Hand overlay: js/handtrack.js (25 WebXR joints -> 20 rig angles + ring/little cupping, Kabsch fit, one-euro, calibration); js/overlay.js (mode: bones only, forearm cut 8 cm from the wrist, label "Approximate – for learning only", fit mean/max mm, "Tracking lost" after 0.3 s, menu page: Redo calibration, nudges). Start: Tools tab > "Hand overlay (right hand, MR)" (only in VR/MR).
- Test: `node tools/check_overlay.mjs` (+ tools/overlay_tests.js) -> docs/OVERLAY_CHECK.md: all 26 preset poses PASS, calibration PASS, JS PASS.
- Small hooks: main.js (overlay drives the pose while on), menu.js (button + page), anatomy.js (clip mode 'custom'), move.js (keeps W). check_motion.mjs: same rows as before, only timings changed.

## Decisions
- Angles: tracked bone directions are turned into the model's own joint axes (exact 2-axis solve for MCP and thumb CMC; hinge angle for PIP, DIP, thumb MCP, IP) -> 0.0° error on all presets without noise.
- Palm frame = Kabsch (Horn) fit: pass 1 wrist + MCP2-3 (rigid), passes 2-3 wrist + MCP2-5 with ring/little CMC cupping estimated (5 points only gave 16° cupping error and 12° thumb error).
- Model points: wrist = rig.json wrist.rcs.origin (21 mm proximal to capitate centroid); MCP/PIP/DIP/CMC1/IP = rig axis centres; tips = rig landmarks; CMC2/3 estimated, not used.
- One-euro: angles min cutoff 1 Hz, beta 0.05 per °/s -> lag 11 ms at 150°/s, 8 ms at 300°/s. Placement: centroid 1.5 Hz (beta 30 per m/s), rotation slerp 1.5 Hz + 4 per rad/s.
- Wrist FE/RU = 0; pronation = model rest (forearm stub follows the hand). Forearm: hard cut at 8 cm (fade in H2).
- Calibration: fingers |flex| ≤ 20°, |abd| ≤ 12°, palm facing down (cos > 0.7), 3 s; scale = mean of wrist-MCP3 and MCP2-MCP5 ratios; saved in localStorage 'hanvr.overlay.v1' with nudges (±10 mm, ±5 %).
- Results with 2 mm noise: worst filtered angle 7.6° (DIP); joint distance 0.0 mm without noise; JS 0.20 ms mean (desktop).

## Known problems
- Not yet tried on a real Quest: real joint centres differ from the model (wrist point, finger lengths) -> nudges; panel shows the honest mean/max.
- DIP is the noisiest angle (short bone): single raw frame up to 27° with 2 mm noise; filtered ≤ 7.6°.
- Worst pose with noise: Key pinch, joint distance mean 5.2 / max 10.5 mm vs the true joints.
- Hands-only palm-up menu (item 5) not built: in H1 press buttons with the controller trigger or point + pinch.
- Tissues do not move in overlay mode yet (bones only, as planned). E4 failures unchanged (MCP collaterals, tissue in bone).

## Next step
- H2: ghost/outline skin, layer buttons, 3 landmarks, Freeze, spread tissue updates. Suggest adding the palm-up fingertip menu (item 5) to H2.

## Key files
- js/handtrack.js, js/overlay.js; tools/check_overlay.mjs, tools/overlay_tests.js; docs/OVERLAY.md, docs/OVERLAY_CHECK.md.
