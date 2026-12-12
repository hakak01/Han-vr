# PROGRESS (updated 2026-12-12)

## Done
- Phases A-C, E1-E4 movement (docs/MOTION.md, MOTION_CHECK.md); H1 tracking to rig (docs/OVERLAY.md).
- Phase H2 Look, landmarks, speed: ghost skin (0-60 %) or outline only; layer buttons Bones / Tendons / Nerves / Vessels / Pulleys; forearm fades out 4.5-8 cm from the wrist; 3 landmarks (Next landmark); Freeze; tissue updates of the shown layers spread over frames; left-palm menu pressed with the right index tip (spec item 5).
- H2.1 fix (user: "button does nothing"): with controllers held the model hid after 0.3 s and "Tracking lost" was drawn at the floor. Now: help label 45 cm in front of the eyes (controllers / left only / no hand), page line "Quest sends: right hand, left hand, controllers N · build H2.1", errors caught and shown (no frozen XR loop). Checked in Meta's IWER Quest 3 emulator (data/raw/npm/iwer): button by pinch and by trigger, controllers -> hands: overlay tracks.
- H2.2 fix (user: overlay works only if the controllers were put down BEFORE entering MR): the Quest can add the hands before it removes the controllers, so the hands got input slots 2-3; xr.js made only slots 0-1, so three.js never linked them (no ray, no pinch, no wrist menu). Now 4 slots (js/xr.js). Emulator test with that event order (data/raw/probe/order.mjs): before fix right hand = none; after: ray + wrist menu on hands, overlay tracks, back to controllers and to hands again OK.
- Test: `node tools/check_overlay.mjs` (H1 + new tools/overlay_tests2.js) -> docs/OVERLAY_CHECK.md: H1 and H2 all PASS. check_motion.mjs: only timing rows changed.

## Decisions
- Speed (js/spread.js): 3 ms tissue budget per frame; jobs = one cable, nerve trees, muscle sums, one tissue mesh; one pose snapshot per cycle; hidden layers not updated. Same result as the full update (0.0 mm). Desktop, one layer: mean 2.4-2.7 ms, 95th pct ≤ 4.0 ms (limit 5 / 11); all five layers 3.0 / 3.7 ms; old full update every frame 6.7 / 7.7 ms. Full update takes 1-2.3 frames (one layer), 3.6 (all).
- Look (js/ovlook.js): ghost default 25 %, skin single-sided in the overlay; outline = rim 1-|n·v|, smoothstep 0.55-0.9, #c8ecff; dithered fade 45 -> 80 mm + cut at 80 mm (world). Overlay uses the 'present' look (realistic comes back on Stop). Pulleys button = fascia structures named pulley / retinaculum / fibrous sheath.
- Landmarks (js/landmarks.js): shader 'spot' capsule colours a whole structure or a part: hook of hamate r 7 mm, scaphoid tubercle 5, trapezial ridge 5 (= most palmar vertex of each bone), radial styloid 7 (rig.json landmark), extensor retinaculum over APL+EPB = vertices within 6 mm of cables APL/EPB1 (77 of 262; capsule 30 mm, r 9.7). Colours: bone #ff6a00, sheets #33d6ff, nerves #ff5ce1. Labels: sprites 9 mm high, 3 cm leader lines.
- A1 dots: skin vertex hit by the ray MCP centre -> pulley centre (within 3 mm of the ray), r 2.5 mm, ride on the skin.
- Freeze: pose and placement held, full detail at once (4.0 ms desktop), stays visible without a hand; Follow resets the filters.
- Palm menu: shows when left palm faces up (cos > 0.6, hides < 0.4), 7 cm above the palm, 15 x 10 cm, 9 buttons 4.7 x 2.6 cm; press = right index tip within 12 mm in front (to 4 cm behind), 0.45 s lock. Big wrist menu hides meanwhile.
- Look choices saved with calibration in localStorage 'hanvr.overlay.v1'.

## Known problems
- Overlay works on the Quest only when controllers were down before MR (fixed in H2.2, to be checked on the Quest). Palm-menu angles/distances and label sizes may need tuning.
- The model's flexor retinaculum does not reach the hook of hamate (9.1 mm gap), scaphoid tubercle (6.8), trapezial ridge (5.2); pisiform 1.5 mm. Trapezial ridge point is least sure (broad 12 x 15 mm palmar cap).
- Skin over the A1 pulleys is thin in the model: little 1.2 mm, thumb 2.7, ring 2.9 (index 4.8, middle 6.7).
- "Tendons" shows the whole Muscles & tendons layer; sheaths have no button. Labels may overlap when the hand is seen edge-on.
- Quest CPU is slower: same 3 ms budget, so tissue lags more frames (bones never lag). E4 failures unchanged.

## Next step
- User reads the new label / "Quest sends" line on the Quest and reports it; then fix the real cause. H3 only when asked: touch a landmark with the left index tip, quiz, mirrored left-hand model, wrist slider.

## Key files
- js/overlay.js, overlaymenu.js, ovlook.js, landmarks.js, spread.js, palmmenu.js, handtrack.js; js/looks.js (uSpot, fade); tools/check_overlay.mjs, overlay_tests2.js; docs/OVERLAY_CHECK.md.
