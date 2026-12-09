// Hand overlay (Phase H1, docs/OVERLAY.md): WebXR right-hand joints -> rig angles + placement. Pure maths (no DOM,
// no XR calls), so tools/overlay_tests.js runs this exact code on synthetic joints.
// Input: 25 joint matrices in XRFrame.fillPoses layout (16 floats each, column-major, metres); only positions are used.
// "Hand frame" = rest model space of the hand bones (= capitate frame; metacarpals 2-3 rigid with the capitate).
// Placement: tracked = s * q * (hand point) + t, one uniform scale s (calibrated), q/t from a Kabsch fit of
// wrist + MCP2-5 (cmc4 / cmc5 cupping estimated in the same loop).
import * as THREE from 'three';

const D2R = Math.PI / 180;
const FING = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
export const XR_JOINTS = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  ...FING.flatMap((f) => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((s) => f + '-' + s))];
const B = (f) => 5 * (f - 1);                    // finger f (2-5): B = metacarpal base, +1 MCP, +2 PIP, +3 DIP, +4 tip
export const FIT_JOINTS = [0, 6, 11, 16, 21];     // wrist + MCP2-5 heads
export const SCORE_JOINTS = XR_JOINTS.map((_, i) => i).filter((i) => i < 5 || i % 5 !== 0);   // 21: all but CMC2-5
export const ANGLE_DOFS = [...[2, 3, 4, 5].flatMap((f) => [`mcp${f}_flex`, `mcp${f}_abd`, `pip${f}`, `dip${f}`]),
  'cmc1_fe', 'cmc1_aa', 'mcp1', 'ip1'];
const ORD = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth' };
const MC = (f) => ORD[f][0].toUpperCase() + ORD[f].slice(1) + ' metacarpal bone';
const PH = (k, f) => `${k} phalanx of ${ORD[f]} finger of hand`;
export const CAL = { seconds: 3, maxFlex: 20, maxAbd: 12, palmDown: -0.7 };   // calibration pose limits (deg, cos)

// One-euro filter (Casiez 2012): cutoff = minCut + beta * |speed|; units of x per second
export class OneEuro {
  constructor(minCut, beta, dCut = 1) { this.minCut = minCut; this.beta = beta; this.dCut = dCut; this.x = null; }
  reset() { this.x = null; }
  filter(x, dt) {
    if (this.x === null || !(dt > 0)) { this.x = x; this.dx = 0; return x; }
    const a = (fc) => { const r = 2 * Math.PI * fc * dt; return r / (r + 1); };
    this.dx += a(this.dCut) * ((x - this.x) / dt - this.dx);
    this.x += a(this.minCut + this.beta * Math.abs(this.dx)) * (x - this.x);
    return this.x;
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion();
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
// angle (rad) from v0 to v1 about the unit axis k, both projected on the plane normal to k
function signed(v0, v1, k) {
  const x = _a.copy(v0).addScaledVector(k, -v0.dot(k)), y = _b.copy(v1).addScaledVector(k, -v1.dot(k));
  return Math.atan2(_c.crossVectors(x, y).dot(k), x.dot(y));
}
// eigenvector of the largest eigenvalue of a symmetric 4x4 matrix (cyclic Jacobi)
function topEigen4(a) {
  const v = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  for (let sweep = 0; sweep < 12; sweep++) {
    let off = 0;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) off += a[p][q] * a[p][q];
    if (off < 1e-24) break;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) {
      if (Math.abs(a[p][q]) < 1e-30) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 4; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
      for (let k = 0; k < 4; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
      for (let k = 0; k < 4; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
    }
  }
  let b = 0; for (let i = 1; i < 4; i++) if (a[i][i] > a[b][b]) b = i;
  return [v[0][b], v[1][b], v[2][b], v[3][b]];
}
// rotation (quaternion) that best takes the centred points A onto the centred points B (Horn 1987)
export function horn(A, B, out = new THREE.Quaternion()) {
  let xx = 0, xy = 0, xz = 0, yx = 0, yy = 0, yz = 0, zx = 0, zy = 0, zz = 0;
  for (let i = 0; i < A.length; i++) {
    const a = A[i], b = B[i];
    xx += a.x * b.x; xy += a.x * b.y; xz += a.x * b.z; yx += a.y * b.x; yy += a.y * b.y; yz += a.y * b.z;
    zx += a.z * b.x; zy += a.z * b.y; zz += a.z * b.z;
  }
  const e = topEigen4([[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy], [xy - yx, zx + xz, yz + zy, -xx - yy + zz]]);
  return out.set(e[1], e[2], e[3], e[0]).normalize();
}

export class HandTrack {
  constructor(rig) {
    this.rig = rig;
    const R = rig.rig, J = Object.fromEntries(rig.joints.map((j) => [j.id, j]));
    const ax = (id, k = 0) => { const a = J[id].axes[k], lim = rig.limits(a.dof);
      return { dof: a.dof, c: a.c, k: a.a, sign: a.sign ?? 1, rest: rig.rest[a.dof], mid: (lim[0] + lim[1]) / 2 }; };
    const tip = (f) => new THREE.Vector3(...R.landmarks.fingertip[f]);
    const L4 = ax('mcp4').c.distanceTo(ax('cmc4').c);
    // the 25 joints on the model: rest position + the bone that carries it (proximal end of that bone)
    const D = this.D = [{ bone: 'Capitate bone', p: new THREE.Vector3(...R.wrist.rcs.origin) },
      { bone: MC(1), p: ax('cmc1').c }, { bone: PH('Proximal', 1), p: ax('mcp1').c },
      { bone: PH('Distal', 1), p: ax('ip1').c }, { bone: PH('Distal', 1), p: tip(1) }];
    this.fing = {};
    for (const f of [2, 3, 4, 5]) {
      const m = ax('mcp' + f).c, base = f >= 4 ? ax('cmc' + f).c          // CMC2/3: not used by the maths or the score
        : m.clone().addScaledVector(new THREE.Vector3(...J['mcp' + f].axes[0].ref[0]).normalize(), -L4);
      D.push({ bone: MC(f), p: base }, { bone: PH('Proximal', f), p: m }, { bone: PH('Middle', f), p: ax('pip' + f).c },
        { bone: PH('Distal', f), p: ax('dip' + f).c }, { bone: PH('Distal', f), p: tip(f) });
      const b = B(f), d0 = [1, 2, 3].map((i) => D[b + i + 1].p.clone().sub(D[b + i].p).normalize());
      this.fing[f] = { mcp: [ax('mcp' + f, 0), ax('mcp' + f, 1)], pip: ax('pip' + f), dip: ax('dip' + f), d0, cmc: f >= 4 ? ax('cmc' + f) : null };
    }
    this.thumb = { cmc: [ax('cmc1', 0), ax('cmc1', 1)], mcp: ax('mcp1'), ip: ax('ip1'),
      d0: [1, 2, 3].map((i) => D[i + 1].p.clone().sub(D[i].p).normalize()) };
    this.mdl = { d1: D[0].p.distanceTo(D[11].p), d2: D[6].p.distanceTo(D[21].p) };
    this.palmar = new THREE.Vector3(...R.wrist.dorsal).normalize().negate();
    this.distal = new THREE.Vector3(...R.wrist.distal).normalize();
    this.Q = Array.from({ length: 25 }, () => new THREE.Vector3());
    this.f = Object.fromEntries([...ANGLE_DOFS, 'cmc4', 'cmc5'].map((d) => [d, new OneEuro(1, 0.05)]));   // deg
    this.fc = [0, 1, 2].map(() => new OneEuro(1.5, 30));                                                   // m
    this.scale = null;                                  // calibrated scale (null = live estimate)
    this.adj = { along: 0, across: 0, scale: 1 };       // nudges: metres along / across the hand, scale factor
    this.eAlong = D[11].p.clone().sub(D[0].p).normalize();
    this.eAcross = D[6].p.clone().sub(D[21].p).projectOnPlane(this.eAlong).normalize();   // towards the thumb
    this.place = { s: 1, q: new THREE.Quaternion(), t: new THREE.Vector3() };
    this.reset();
  }
  reset() {
    for (const k in this.f) this.f[k].reset();
    this.fc.forEach((f) => f.reset()); this.qs = null; this.sLive = null; this.cmc = { 4: 0, 5: 0 }; this.raw = null;
  }

  // ---- one frame -------------------------------------------------------------------------------------------
  step(buf, dt) {
    const Q = this.Q;
    for (let i = 0; i < 25; i++) Q[i].set(buf[16 * i + 12], buf[16 * i + 13], buf[16 * i + 14]);
    const sl = this.liveScale();
    this.sLive = this.sLive === null ? sl : this.sLive + (sl - this.sLive) * Math.min(1, dt / 0.5);
    const s = (this.scale || this.sLive) * this.adj.scale, fit = this.fit(Q, this.scale || this.sLive);
    this.raw = this.angles(Q, fit.q);
    const pose = { wrist_fe: 0, wrist_ru: 0 };          // wrist neutral in v1; pronation stays at rest (missing)
    for (const d in this.raw) pose[d] = this.f[d].filter(this.raw[d], dt);
    this.pose = this.rig.clamp(pose);
    // placement: smoothed centroid + rotation, then t so that the fit centroid lands on it
    const c = new THREE.Vector3(...this.fc.map((f, i) => f.filter(fit.tc.getComponent(i), dt)));
    if (!this.qs || !(dt > 0)) this.qs = fit.q.clone();
    else { const r = 2 * Math.PI * (1.5 + 4 * this.qs.angleTo(fit.q) / dt) * dt; this.qs.slerp(fit.q, r / (r + 1)); }
    const P = this.place, off = this.eAlong.clone().multiplyScalar(this.adj.along).addScaledVector(this.eAcross, this.adj.across);
    P.s = s; P.q.copy(this.qs);
    P.t.copy(c).sub(fit.mc.clone().multiplyScalar(s).applyQuaternion(P.q)).add(off.applyQuaternion(P.q));
    return this;
  }
  liveScale() {
    const Q = this.Q;
    return (Q[0].distanceTo(Q[11]) / this.mdl.d1 + Q[6].distanceTo(Q[21]) / this.mdl.d2) / 2;
  }
  // hand-frame position of MCP f (4, 5) with the CMC cupping angle deg
  mcpCupped(f, deg) {
    const h = this.fing[f].cmc;
    return this.D[B(f) + 1].p.clone().sub(h.c).applyAxisAngle(h.k, (deg - h.rest) * h.sign * D2R).add(h.c);
  }
  // Kabsch (Horn) onto the tracked points. Pass 1: wrist + MCP2-3 (rigid with the capitate) -> cmc4 / cmc5 cupping
  // from the tracked MCP4-5; passes 2-3: wrist + MCP2-5 with that cupping (wider base, less noise).
  fit(Q, s) {
    const sum = (P) => P.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(P.length), q = new THREE.Quaternion();
    let tc, mc;
    for (let it = 0; it < 3; it++) {
      const n = it ? 5 : 3, T = FIT_JOINTS.slice(0, n).map((i) => Q[i]);
      const M = [this.D[0].p, this.D[6].p, this.D[11].p, this.mcpCupped(4, this.cmc[4]), this.mcpCupped(5, this.cmc[5])].slice(0, n);
      tc = sum(T); mc = sum(M);
      horn(M.map((p) => p.clone().sub(mc)), T.map((p) => p.clone().sub(tc)), q);
      const qi = q.clone().invert();
      for (const f of [4, 5]) {                        // tracked MCP in the hand frame -> angle about the CMC hinge
        const h = this.fing[f].cmc, p = Q[B(f) + 1].clone().sub(tc).applyQuaternion(qi).divideScalar(s).add(mc);
        const [lo, hi] = this.rig.limits('cmc' + f);
        const d = h.rest + signed(this.D[B(f) + 1].p.clone().sub(h.c), p.sub(h.c), h.k) / D2R / h.sign;
        this.cmc[f] = Math.min(hi, Math.max(lo, d));
      }
    }
    return { q, tc, mc };
  }

  // ---- angles (degrees, unclamped) ---------------------------------------------------------------------------
  // two axes: k fixed in the parent, a riding on the child; child = Rk(f) Ra(g) d0 = u (exact for noise-free data)
  two(k, a, d0, u) {
    const ku = k.k.dot(u), ka = k.k.dot(a.k);
    const P = u.dot(a.k) - ku * ka, Qq = -_c.crossVectors(k.k, u).dot(a.k), r = d0.dot(a.k) - ku * ka;
    const rho = Math.hypot(P, Qq), al = Math.atan2(Qq, P), be = Math.acos(Math.max(-1, Math.min(1, r / (rho || 1e-9))));
    const mid = (k.mid - k.rest) * k.sign * D2R, f1 = al + be, f2 = al - be;
    const f = Math.abs(wrap(f1 - mid)) <= Math.abs(wrap(f2 - mid)) ? wrap(f1) : wrap(f2);
    const v = u.clone().applyAxisAngle(k.k, -f), g = signed(d0, v, a.k);
    return [f, g];
  }
  deg(h, rad) { return h.rest + rad / D2R / h.sign; }
  angles(Q, q) {
    const qi = q.clone().invert(), out = { cmc4: this.cmc[4], cmc5: this.cmc[5] };
    const seg = (i, Rp) => Q[i + 1].clone().sub(Q[i]).applyQuaternion(qi).normalize().applyQuaternion(_q.copy(Rp).invert());
    const rot = (h, rad) => new THREE.Quaternion().setFromAxisAngle(h.k, rad);
    for (const f of [2, 3, 4, 5]) {
      const F = this.fing[f], b = B(f);
      const Rp = F.cmc ? rot(F.cmc, (this.cmc[f] - F.cmc.rest) * F.cmc.sign * D2R) : new THREE.Quaternion();
      const [fl, ab] = this.two(F.mcp[0], F.mcp[1], F.d0[0], seg(b + 1, Rp));
      out[`mcp${f}_flex`] = this.deg(F.mcp[0], fl); out[`mcp${f}_abd`] = this.deg(F.mcp[1], ab);
      Rp.multiply(rot(F.mcp[0], fl)).multiply(rot(F.mcp[1], ab));
      const p = signed(F.d0[1], seg(b + 2, Rp), F.pip.k); out[`pip${f}`] = this.deg(F.pip, p);
      Rp.multiply(rot(F.pip, p));
      out[`dip${f}`] = this.deg(F.dip, signed(F.d0[2], seg(b + 3, Rp), F.dip.k));
    }
    const T = this.thumb, [fe, aa] = this.two(T.cmc[0], T.cmc[1], T.d0[0], seg(1, new THREE.Quaternion()));
    out.cmc1_fe = this.deg(T.cmc[0], fe); out.cmc1_aa = this.deg(T.cmc[1], aa);
    const Rp = rot(T.cmc[0], fe).multiply(rot(T.cmc[1], aa)), m = signed(T.d0[1], seg(2, Rp), T.mcp.k);
    out.mcp1 = this.deg(T.mcp, m);
    Rp.multiply(rot(T.mcp, m)); out.ip1 = this.deg(T.ip, signed(T.d0[2], seg(3, Rp), T.ip.k));
    return out;
  }

  // ---- model joints, accuracy, calibration ----------------------------------------------------------------
  modelJoints(W, out = this.D.map(() => new THREE.Vector3())) {        // model space, posed bones W
    this.D.forEach((d, i) => out[i].copy(d.p).applyMatrix4(W[d.bone]));
    return out;
  }
  toWorld(x, out = new THREE.Vector3()) { const P = this.place; return out.copy(x).multiplyScalar(P.s).applyQuaternion(P.q).add(P.t); }
  // mean / max distance (mm) between the placed model joints (posed W) and the tracked joints Q (default: this frame)
  error(W, Q = this.Q) {
    const Hi = W['Capitate bone'].clone().invert(), p = new THREE.Vector3();
    let sum = 0, max = 0;
    for (const i of SCORE_JOINTS) {
      const d = this.toWorld(p.copy(this.D[i].p).applyMatrix4(W[this.D[i].bone]).applyMatrix4(Hi), p).distanceTo(Q[i]) * 1e3;
      sum += d; max = Math.max(max, d);
    }
    return { mean: sum / SCORE_JOINTS.length, max };
  }
  isFlat(up = new THREE.Vector3(0, 1, 0)) {
    const r = this.raw; if (!r) return false;
    for (const f of [2, 3, 4, 5]) {
      if ([`mcp${f}_flex`, `pip${f}`, `dip${f}`].some((d) => Math.abs(r[d]) > CAL.maxFlex)) return false;
      if (Math.abs(r[`mcp${f}_abd`]) > CAL.maxAbd) return false;
    }
    return this.palmar.clone().applyQuaternion(this.place.q).dot(up) < CAL.palmDown;
  }
  startCal() { this.cal = { t: 0, n: 0, sum: 0 }; }
  // call after step(): hand flat + palm down for 3 s -> scale = mean of (wrist-MCP3, MCP2-MCP5) ratios
  calStep(dt) {
    const c = this.cal; if (!c) return null;
    if (!this.isFlat()) { c.t = 0; c.n = 0; c.sum = 0; return c; }
    c.t += dt; c.n++; c.sum += this.liveScale();
    if (c.t >= CAL.seconds) { this.scale = c.sum / c.n; this.adj.scale = 1; this.cal = null; return { done: true, scale: this.scale }; }
    return c;
  }
}
