NEW FEATURE: "Hand overlay" (anatomy on my own hand, in mixed reality)
Quest 3 hand tracking (WebXR Hand Input, 25 joints per hand) moves the existing model over my real RIGHT hand in passthrough. When I move my fingers, I should see the bones, tendons and nerves move with them. This is for learning surface anatomy, not for needle depth. Always show a small label: "Approximate – for learning only".

STEP 0: Save everything from "NEW FEATURE" to the end as docs/OVERLAY.md. Add this line to CLAUDE.md: "- Overlay plan: docs/OVERLAY.md (Phases H1-H3)". Then do ONLY Phase H1. Stop and report in 10 lines or fewer.

REUSE, DON'T REBUILD
- Reuse hand.glb, hand_rig.glb, rig.json, joints.json, gaps.glb, the cables, nervetree.js and the MR session in js/xr.js (it already asks for 'hand-tracking').
- Add "Hand overlay" as a new mode. Do not change how the current viewer, the Move tab or the tests behave. Run tools/check_motion.mjs at the end of each phase to show nothing broke.
- Put new code in new files (for example js/handtrack.js, js/overlay.js, js/landmarks.js), each under about 300 lines.

HOW IT SHOULD WORK
1. Tracking to rig angles (do not snap bones straight to the tracked joints): every frame, read the right-hand joints and build a palm frame from the wrist, index MCP and little MCP. Work out these rig.json angles: MCP2-5 flexion and abduction, PIP2-5, DIP2-5, thumb CMC FE/AA, thumb MCP and thumb IP. Clamp them to the joints.json ranges and smooth them lightly (one-euro filter; no lag I can see at normal speed). Feed the angles into the existing rig so the tissues move by the rules already built.
2. Wrist and forearm: Quest does not track the forearm. In v1, keep wrist FE and RU at neutral. Show only the last ~8 cm of the forearm, fading out towards the elbow. Forearm rotation comes from the hand's own orientation.
3. Placement: rigid best fit (Kabsch) of the model's wrist centre and MCP2-5 heads onto the tracked points, plus ONE uniform scale.
4. Calibration (done once, saved in localStorage): I hold my right hand flat, palm down, fingers straight and together, for 3 seconds. Set the scale from the wrist-to-MCP3 and MCP2-to-MCP5 distances. Add manual nudge buttons (move ±10 mm along or across the hand, scale ±5%) and a "Redo calibration" button.
5. Hands-only controls: a menu on the left wrist that shows when my left palm faces up. I press its buttons by touching them with my right index fingertip. Keep the controller controls working too.
6. Passthrough look: skin as a faint ghost (opacity slider 0–60%) or "outline only", with bones and the chosen layers solid. Layer buttons: bones, tendons, nerves, vessels, pulleys/retinacula.
7. Speed: Quest 3 runs at 72 Hz. With live tracking the pose changes every frame, and PROGRESS.md shows soft-tissue frames of 12–18 ms. So in overlay mode, update the bones every frame, update tissues only for the layers shown, and spread the rest over several frames (PROGRESS next step option c). Add a "Freeze" button: the pose stops and full detail appears.
8. Honest accuracy panel: show the mean and max distance (mm) between the model's joint centres and the tracked joints. If the hand is lost for more than 0.3 s, hide the overlay and show "Tracking lost".

LANDMARKS (v1): highlight in colour with a label; a "Next landmark" button goes through them
- Carpal tunnel: flexor retinaculum and its four bony attachments (pisiform, hook of hamate, scaphoid tubercle, trapezial ridge), the median nerve, its palmar branch, and the recurrent motor branch if present.
- A1 pulleys of fingers 2-5 and the thumb (gaps.json names "A1 pulley of ..."), plus a small dot on the palm skin directly over each one (project the pulley centre onto the skin).
- First dorsal compartment: APL and EPB under the extensor retinaculum, the radial styloid, and the superficial branch of the radial nerve. If compartment 1 is not a separate object, highlight the part of the retinaculum over APL+EPB.
Use the structure names in manifest.json and gaps.json. If you cannot find a structure, list it and ask me. Do not invent geometry.

PHASES
H1 Tracking to rig (no visual polish): joint reader, angle maths, clamping, smoothing, placement fit, calibration, accuracy panel, and a bones-only overlay.
   Test without a headset: write tools/check_overlay.mjs (headless, same style as check_motion.mjs). For each preset in presets.json, pose the rig, generate the 25 WebXR joint poses from the posed bones, run them through handtrack.js and compare the angles. PASS: every angle within 3° with no noise and within 10° with 2 mm noise; mean joint distance ≤ 3 mm; overlay JS time ≤ 3 ms mean. Write the results in docs/OVERLAY_CHECK.md.
H2 Look, landmarks and speed: ghost/outline skin, layer buttons, the three landmarks, Freeze, and spreading the tissue updates. PASS: mean JS ≤ 5 ms and 95th percentile ≤ 11 ms with one layer shown.
H3 Extras, only when I ask: touch a landmark with my left index tip to see its name (within 15 mm), quiz mode ("touch the hook of hamate"), a mirrored model for my LEFT hand, and a manual wrist-angle slider.

END OF EACH PHASE
Rewrite docs/PROGRESS.md (max 30 lines: Done, Decisions with numbers, Known problems, Next step, Key files). Commit, push to main, and tell me step by step, in simple English, what to test on my Quest 3. Then I will /clear and start the next session.
