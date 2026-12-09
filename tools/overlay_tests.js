// Phase H1 overlay test, run inside the live app page by tools/check_overlay.mjs (headless Chromium).
// For every preset key pose: pose the rig -> 25 synthetic WebXR joint poses from the posed bones (random placement,
// a hand 7 % larger than the model) -> the same code the headset runs (overlay.process -> handtrack.js) -> compare.
import * as THREE from 'three';
import { ANGLE_DOFS } from '/js/handtrack.js';

export const S_TRUE = 1.07, DT = 1 / 72, NOISE = 0.002;          // noise: Gaussian, 2 mm RMS (3D) per joint per frame
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
export const randQ = () => new THREE.Quaternion(gauss(), gauss(), gauss(), gauss()).normalize();
export const place = (q) => new THREE.Matrix4().compose(new THREE.Vector3(0.1 + 0.2 * rnd(), 1 + 0.2 * rnd(), -0.4), q, new THREE.Vector3().setScalar(S_TRUE));

// 25 joint matrices (XRFrame.fillPoses layout) for a rig pose; G: hand frame -> world. -Z along the bone, +Y dorsal.
export function joints(ov, pose, G, noise = 0) {
  const T = ov.track, W = ov.app.move.rig.solve(pose).W, P = T.modelJoints(W), Hi = W['Capitate bone'].clone().invert();
  const buf = new Float32Array(400), q = new THREE.Quaternion(), m = new THREE.Matrix4(), x = new THREE.Vector3(), y = new THREE.Vector3();
  const Pw = P.map((p) => p.clone().applyMatrix4(Hi).applyMatrix4(G));
  const gq = new THREE.Quaternion(); G.decompose(x, gq, y);
  for (let i = 0; i < 25; i++) {
    const z = (i === 0 ? Pw[11].clone().sub(Pw[0]) : i % 5 === 4 ? Pw[i].clone().sub(Pw[i - 1]) : Pw[i + 1].clone().sub(Pw[i])).normalize().negate();
    q.setFromRotationMatrix(m.copy(Hi).multiply(W[T.D[i].bone])).premultiply(gq);
    y.copy(T.palmar).negate().applyQuaternion(q); x.crossVectors(y, z).normalize(); y.crossVectors(z, x);
    m.makeBasis(x, y, z).setPosition(Pw[i].x + noise * gauss() / Math.sqrt(3), Pw[i].y + noise * gauss() / Math.sqrt(3), Pw[i].z + noise * gauss() / Math.sqrt(3));
    buf.set(m.elements, 16 * i);
  }
  return buf;
}
const pos = (buf) => Array.from({ length: 25 }, (_, i) => new THREE.Vector3(buf[16 * i + 12], buf[16 * i + 13], buf[16 * i + 14]));
function worst(got, want) {                       // largest |angle error| over the H1 angles
  let e = 0, d0 = '';
  for (const d of ANGLE_DOFS) { const x = Math.abs(got[d] - want[d]); if (x > e) { e = x; d0 = d; } }
  return { e, d: d0 };
}

export async function run(app, log = () => {}) {
  const ov = app.overlay, mv = app.move, rig = mv.rig, T = ov.track, out = {};
  const saved = { scale: T.scale, adj: { ...T.adj } };
  ov.start(); T.scale = null; Object.assign(T.adj, { along: 0, across: 0, scale: 1 });
  // 1. calibration: flat hand, palm down, 2 mm noise
  const flat = rig.clamp({ ...rig.neutral });
  const qd = new THREE.Quaternion().setFromUnitVectors(T.palmar, new THREE.Vector3(0, -1, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7));
  const Gc = place(qd); T.reset(); T.startCal();
  let k = 0;
  for (; k < 400 && T.cal; k++) ov.process(joints(ov, flat, Gc, NOISE), DT);
  out.cal = { scale: T.scale, truth: S_TRUE, seconds: k * DT, ok: !T.cal };
  if (T.cal) { T.cal = null; T.scale = S_TRUE; }
  log('calibration done');

  // 2. every preset key pose: no noise (1 frame) and 2 mm noise (0.5 s = 36 frames through the filters)
  const base = rig.clamp({ ...rig.neutral });
  out.poses = [];
  for (const pr of mv.presets) pr.keys.forEach((key, i) => {
    const pose = mv.full(key, base), G = place(randQ()), clean = joints(ov, pose, G);
    T.reset(); ov.process(clean, DT);
    const r = { name: pr.name + (pr.keys.length > 1 ? ' (key ' + (i + 1) + ')' : ''), clean: worst(T.pose, pose), dist: { ...ov.err } };
    r.cmc = Math.max(Math.abs(T.pose.cmc4 - pose.cmc4), Math.abs(T.pose.cmc5 - pose.cmc5));
    T.reset(); let one = 0;
    for (let f = 0; f < 36; f++) { ov.process(joints(ov, pose, G, NOISE), DT); one = Math.max(one, worst(rig.clamp({ ...T.raw }), pose).e); }
    r.noisy = worst(T.pose, pose); r.single = one; r.distTrue = T.error(mv.W, pos(clean));
    out.poses.push(r);
  });
  log('presets done');

  // 3. lag of the angle filter: MCP2-5 flexion ramps at 150 and 300 deg/s (no noise)
  out.lag = [150, 300].map((v) => {
    const G = place(randQ()); T.reset();
    for (let f = 0; f < 36; f++) ov.process(joints(ov, base, G), DT);
    let a = 0;
    while (a + v * DT <= 75) { a += v * DT; ov.process(joints(ov, rig.clamp({ ...base, mcp2_flex: a, mcp3_flex: a, mcp4_flex: a, mcp5_flex: a }), G), DT); }
    return { speed: v, ms: 1e3 * (a - T.pose.mcp3_flex) / v };
  });

  // 4. JS time per frame: neutral <-> full fist, 1.6 s each way, 2 mm noise (joints made before timing)
  const fist = mv.full(mv.presets.find((p) => p.name === 'Full fist').keys[0], base), G = place(randQ()), bufs = [];
  for (let f = 0; f < 236; f++) {
    const s = 0.5 - 0.5 * Math.cos(Math.PI * f / 115), p = {};
    for (const d of rig.dofs) p[d] = base[d] + (fist[d] - base[d]) * s;
    bufs.push(joints(ov, rig.clamp(p), G, NOISE));
  }
  T.reset(); const t = [];
  bufs.forEach((b, f) => {
    const t0 = performance.now();
    ov.process(b, DT); app.root.updateMatrixWorld();
    if (f >= 20) t.push(performance.now() - t0);            // first 20: warm-up (JIT)
  });
  t.sort((a, b) => a - b);
  out.perf = { mean: t.reduce((a, b) => a + b, 0) / t.length, p95: t[Math.floor(0.95 * t.length)], max: t[t.length - 1], n: t.length };
  T.scale = saved.scale; Object.assign(T.adj, saved.adj); ov.stop();
  return out;
}
