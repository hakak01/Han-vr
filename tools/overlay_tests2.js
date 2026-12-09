// Phase H2 overlay test, run inside the live app page by tools/check_overlay.mjs (headless Chromium).
// Speed with each layer shown (synthetic tracked hand: neutral <-> full fist, 2 mm noise), the spread tissue update
// against a normal full update, Freeze, landmarks found, the left-palm menu, shader compile, and that Stop restores.
import * as THREE from 'three';
import { joints, place, randQ, DT, NOISE } from '/tools/overlay_tests.js';
import { OV_LAYERS } from '/js/ovlook.js';

const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
const stats = (t) => { t = [...t].sort((a, b) => a - b); return { mean: t.reduce((a, b) => a + b, 0) / t.length, p95: t[Math.floor(0.95 * t.length)], max: t[t.length - 1], n: t.length }; };

export async function run(app, log = () => {}) {
  const ov = app.overlay, mv = app.move, rig = mv.rig, A = app.anatomy, T = ov.track, out = {};
  const errs = [], ce = console.error; console.error = (...a) => { errs.push(String(a[0]).slice(0, 200)); ce(...a); };
  const before = { layers: JSON.stringify(A.layers), iso: A.isolated, clip: A.clip.mode, mats: A.structs.flatMap((s) => s.meshes.map((m) => m.material)) };
  const saved = { scale: T.scale, adj: { ...T.adj }, prefs: ov.look.prefs() };
  ov.start(); T.scale = 1.07; Object.assign(T.adj, { along: 0, across: 0, scale: 1 }); T.cal = null;
  out.landmarks = ov.marks.report;

  // the tracked hand: neutral <-> full fist, 1.6 s each way, 2 mm noise (joint buffers made before timing)
  const base = rig.clamp({ ...rig.neutral }), fist = mv.full(mv.presets.find((p) => p.name === 'Full fist').keys[0], base);
  const G = place(randQ()), bufs = [];
  for (let f = 0; f < 236; f++) {
    const s = 0.5 - 0.5 * Math.cos(Math.PI * f / 115), p = {};
    for (const d of rig.dofs) p[d] = base[d] + (fist[d] - base[d]) * s;
    bufs.push(joints(ov, rig.clamp(p), G, NOISE));
  }
  // 1. speed: JS per frame = overlay.frame (tracking, pose, bones, tissue jobs) + scene matrices + labels
  const one = (k) => Object.fromEntries(OV_LAYERS.map((l) => [l.k, l.k === 'bones' || l.k === k]));
  const cfgs = [['Bones only', one('')], ...OV_LAYERS.slice(1).map((l) => ['Bones + ' + l.label.toLowerCase(), one(l.k), true]),
    ['All five layers', Object.fromEntries(OV_LAYERS.map((l) => [l.k, true]))], ['Bones + tendons + carpal tunnel landmark', one('tendons'), false, 0]];
  out.speed = [];
  for (const [name, on, pass, lm] of cfgs) {
    Object.assign(ov.look.on, on); ov.marks.set(lm ?? -1); ov.look.apply(ov.marks.extra); ov.spread.refresh(); T.reset();
    const c0 = ov.spread.stats.cycles, t = [];
    bufs.forEach((b, f) => {
      const t0 = performance.now();
      ov.frame(b, null, DT); app.root.updateMatrixWorld(); ov.late();
      if (f >= 20) t.push(performance.now() - t0);
    });
    const cyc = ov.spread.stats.cycles - c0;
    out.speed.push({ name, pass: !!pass, ...stats(t), jobs: ov.spread.stats.jobs, framesPerCycle: bufs.length / Math.max(cyc, 1),
      shown: A.structs.filter((s) => A.visibleOf(s)).length });
  }
  // the old way for comparison: full soft-tissue update of every layer every frame (move.js apply(true))
  const t = [];
  bufs.slice(0, 120).forEach((b, f) => { ov.process(b, DT); const t0 = performance.now(); mv.apply(true); if (f >= 20) t.push(performance.now() - t0); });
  out.fullEveryFrame = stats(t);
  log('speed done');

  // 2. spread = normal update: shown layer (tendons) after Freeze vs a full move.js update of the same pose
  Object.assign(ov.look.on, one('tendons')); ov.marks.set(-1); ov.look.apply(); ov.spread.refresh();
  ov.frame(bufs[60], null, DT); ov.setFreeze(true);
  const poseF = { ...mv.pose }, ms = performance.now(); ov.frame(bufs[200], null, DT); out.freezeMs = performance.now() - ms;
  const items = mv.tissue.items.filter((it) => A.visibleOf(it.s)), got = items.map((it) => Float32Array.from(it.delta));
  out.frozenPoseKept = rig.dofs.every((d) => mv.pose[d] === poseF[d]) && !ov.spread.busy;
  for (let f = 0; f < 30; f++) ov.frame(null, null, DT);              // 0.4 s without a hand: stays visible when frozen
  out.frozenVisible = app.root.visible;
  mv.cables.prev = null; mv.apply(true);
  let dmax = 0; items.forEach((it, i) => { for (let k = 0; k < it.delta.length; k++) dmax = Math.max(dmax, Math.abs(it.delta[k] - got[i][k])); });
  out.spreadVsFull = { items: items.length, maxDiffMm: dmax * 1e3 };
  ov.setFreeze(false);
  for (let f = 0; f < 30; f++) ov.frame(null, null, DT);
  out.lostHides = !app.root.visible && ov.state === 'lost';
  log('freeze done');

  // 3. left-palm menu: palm up -> shown; right index tip touches 'Freeze' -> frozen; palm down -> hidden
  const L = new Float32Array(400), R = new Float32Array(400), eye = new THREE.Vector3(0, 1.45, 0);
  const setHand = (up) => {
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, up ? -1 : 1, 0), new THREE.Vector3(0, 0, up ? -1 : 1));
    for (let i = 0; i < 25; i++) L.set(m.clone().setPosition(0, 1, -0.3 - (i === 11 ? 0.08 : 0)).elements, 16 * i);
  };
  const tipAt = (px, py, z) => { const P = ov.palm.panel, v = new THREE.Vector3((px / P.W - 0.5) * 0.15, (0.5 - py / P.H) * 0.1, z); ov.palm.mesh.localToWorld(v); R.set([v.x, v.y, v.z], 16 * 9 + 12); };
  const pm = {};
  setHand(true); ov.palm.update(L, null, eye, DT); pm.shownPalmUp = ov.palm.shown;
  const fz = ov.frozen; tipAt(103, 108, 0.06); ov.palm.update(L, R, eye, DT); pm.noPressAt6cm = ov.frozen === fz;
  tipAt(103, 108, 0.004); ov.palm.update(L, R, eye, DT); pm.pressToggles = ov.frozen !== fz;
  ov.palm.update(L, R, eye, DT); pm.holdDoesNotRepeat = ov.frozen !== fz;
  ov.setFreeze(false);
  setHand(false); ov.palm.update(L, null, eye, DT); pm.hiddenPalmDown = !ov.palm.shown;
  ov.palm.update(null, null, eye, DT); pm.hiddenNoHand = !ov.palm.shown;
  out.palm = pm;

  // 4. shaders: outline skin, ghost skin, every landmark, a few rendered frames, no WebGL errors
  ov.frame(bufs[0], null, DT);
  for (const [skin, lm] of [['outline', 0], ['ghost', 1], ['ghost', 2], ['off', -1]]) {
    ov.setSkin(skin); ov.marks.set(lm); ov.look.apply(ov.marks.extra);
    for (let f = 0; f < 3; f++) await raf();
  }
  out.labels = ov.marks.report.groups.map((g) => g.items.length);
  out.glErrors = errs.filter((e) => /shader|program|webgl/i.test(e));

  // 5. Stop restores what was there before
  T.scale = saved.scale; Object.assign(T.adj, saved.adj); ov.look.setPrefs(saved.prefs); ov.stop();
  out.restored = JSON.stringify(A.layers) === before.layers && A.isolated === before.iso && A.clip.mode === before.clip &&
    A.structs.flatMap((s) => s.meshes.map((m) => m.material)).every((m, i) => m === before.mats[i]);
  console.error = ce;
  return out;
}
