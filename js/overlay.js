// Hand overlay mode (Phase H1, docs/OVERLAY.md): in MR the model follows my real RIGHT hand. Bones only, no polish.
// Each frame: 25 WebXR joints -> handtrack.js (angles, fit, smoothing) -> rig pose (wrist neutral) -> bones; the model
// root is placed on the hand; the forearm is cut 8 cm proximal to the wrist. Calibration + nudges in localStorage.
// A label above the hand always says "Approximate – for learning only" and shows the fit (mean / max mm).
import * as THREE from 'three';
import { HandTrack, XR_JOINTS, CAL } from './handtrack.js';
import { Panel } from './panel.js';

const KEY = 'hanvr.overlay.v1', LOST = 0.3, FOREARM = 0.08;
export const LABEL = 'Approximate – for learning only';

export class Overlay {
  constructor(app) {
    this.app = app; this.on = false; this.track = new HandTrack(app.move.rig);
    this.buf = new Float32Array(16 * 25); this.lost = 0; this.err = null; this.state = 'off'; this.lastDraw = 0;
    this.label = new Panel(640, 150, 0.12); this.label.mesh.visible = false; app.scene.add(this.label.mesh);
    this.M = new THREE.Matrix4(); this.S = new THREE.Vector3();
    this.load();
  }
  load() {
    try {
      const c = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (c) { this.track.scale = c.scale || null; Object.assign(this.track.adj, c.adj || {}); }
    } catch (e) { /* no storage: calibrate each time */ }
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ scale: this.track.scale, adj: this.track.adj })); } catch (e) { /* ignore */ } }

  // ---- mode on / off ---------------------------------------------------------------------------------------
  start() {
    if (this.on) return;
    const app = this.app, A = app.anatomy, mv = app.move, root = app.root;
    mv.stop(); mv.grab.mirror = false;
    this.saved = { layers: Object.fromEntries(Object.entries(A.layers).map(([k, L]) => [k, L.on])), clip: A.clip.mode, teno: mv.tenodesis, pose: { ...mv.pose } };
    mv.tenodesis = false;
    for (const k in A.layers) A.layers[k].on = k === 'bone';
    A.apply(); A.setClip('custom');
    root.updateMatrixWorld(true);
    const g = A.center.children[0];                      // glTF scene: the bones' matrices are in its space
    this.innerInv = root.matrixWorld.clone().invert().multiply(g.matrixWorld).invert();
    this.track.reset(); if (!this.track.scale) this.track.startCal();
    this.on = true; this.lost = 0; this.state = 'waiting';
  }
  stop() {
    if (!this.on) return;
    const app = this.app, A = app.anatomy, mv = app.move, s = this.saved;
    this.on = false; this.state = 'off'; this.track.cal = null;
    for (const k in s.layers) A.layers[k].on = s.layers[k];
    A.apply(); A.setClip(s.clip); mv.tenodesis = s.teno;
    app.root.visible = true; this.label.mesh.visible = false;
    mv.pose = s.pose; mv.dirty = true;
    if (app.menus.tab === 'overlay') app.menus.tab = 'tools';
    app.resetView(); app.menus.refresh();
  }
  open() { this.start(); this.app.menus.tab = 'overlay'; this.app.menus.refresh(); }

  // ---- per frame -------------------------------------------------------------------------------------------
  read() {
    const r = this.app.renderer, frame = r.xr.getFrame && r.xr.getFrame(), ref = r.xr.getReferenceSpace();
    if (!frame || !ref) return null;
    let src = null;
    for (const s of frame.session.inputSources) if (s.hand && s.handedness === 'right') src = s;
    if (!src) return null;
    if (this.hand !== src.hand) { this.hand = src.hand; this.spaces = XR_JOINTS.map((n) => src.hand.get(n)); }
    if (frame.fillPoses) return frame.fillPoses(this.spaces, ref, this.buf) ? this.buf : null;
    for (let i = 0; i < 25; i++) {
      const p = frame.getJointPose(this.spaces[i], ref); if (!p) return null;
      this.buf.set(p.transform.matrix, 16 * i);
    }
    return this.buf;
  }
  update(dt) {
    const buf = this.app.inXR() ? this.read() : null;
    if (buf) { this.lost = 0; this.process(buf, dt); }
    else {
      this.lost += dt;
      if (this.lost > LOST) { this.app.root.visible = false; this.state = 'lost'; this.track.reset(); }
    }
    const now = performance.now();
    if (now - this.lastDraw > 250) { this.lastDraw = now; this.drawLabel(); if (this.app.menus.tab === 'overlay' && !this.app.menus.menu.drag) this.app.menus.buildMenu(); }
  }
  // everything after the XR read (also run by tools/overlay_tests.js with synthetic joints)
  process(buf, dt) {
    const T = this.track, mv = this.app.move, root = this.app.root;
    T.step(buf, dt);
    const c = T.calStep(dt);
    if (c && c.done) this.save();
    this.state = T.cal ? 'calibrating' : 'tracking';
    mv.pose = T.pose; mv.apply(false);                  // bones (+ bounding spheres) only; tissues wait for H2
    const W = mv.W, P = T.place;
    this.M.compose(P.t, P.q, this.S.setScalar(P.s)).multiply(W['Capitate bone'].clone().invert()).multiply(this.innerInv);
    this.M.decompose(root.position, root.quaternion, root.scale);
    root.visible = true;
    // forearm: keep only the last 8 cm (plane normal = distal direction of the radius)
    const n = T.distal.clone().applyQuaternion(P.q), w = T.toWorld(T.D[0].p);
    this.app.anatomy.worldPlane.setFromNormalAndCoplanarPoint(n, w.addScaledVector(n, -FOREARM));
    this.err = T.error(W);
  }

  // ---- label above the hand + menu page ----------------------------------------------------------------------
  statusText() {
    const T = this.track, c = T.cal;
    if (this.state === 'lost') return 'Tracking lost';
    if (this.state === 'waiting') return 'Put the controllers down and show your right hand';
    if (c) return `Calibrating: right hand flat, palm down, fingers together ${c.t.toFixed(1)} / ${CAL.seconds} s`;
    return this.err ? `Joint fit: mean ${this.err.mean.toFixed(1)} mm, max ${this.err.max.toFixed(1)} mm` : '';
  }
  drawLabel() {
    const p = this.label, m = p.mesh, T = this.track;
    m.visible = this.on && this.app.inXR() && this.state !== 'off';
    if (!m.visible) return;
    p.clear();
    p.text(320, 40, LABEL, { size: 30, bold: true, align: 'center', color: '#ffd24a' });
    p.text(320, 100, this.statusText(), { size: 24, align: 'center', color: this.state === 'lost' ? '#ff7070' : '#dde' });
    p.draw();
    if (this.state === 'lost') return;                   // keep the last place, so "Tracking lost" stays readable
    const P = T.place, mid = T.toWorld(T.D[0].p.clone().add(T.D[11].p).multiplyScalar(0.5));
    m.position.copy(mid).addScaledVector(T.palmar.clone().applyQuaternion(P.q), -0.07);
    const cam = this.app.renderer.xr.getCamera(), eye = new THREE.Vector3(); cam.getWorldPosition(eye); m.lookAt(eye);
  }
  ui(p) {
    const T = this.track, A = T.adj, re = () => { this.save(); this.app.menus.refresh(); };
    let y = 88;
    p.text(20, y + 14, 'Hand overlay – right hand (bones only)', { size: 24, bold: true }); y += 38;
    p.text(20, y + 12, LABEL, { size: 20, bold: true, color: '#ffd24a' }); y += 32;
    p.text(20, y + 12, this.statusText(), { size: 18, color: this.state === 'lost' ? '#ff7070' : '#dde' }); y += 40;
    p.button(15, y, 300, 56, 'Redo calibration', () => { T.startCal(); re(); }, { active: !!T.cal });
    p.button(325, y, 300, 56, 'Stop overlay', () => this.stop(), { active: true, color: '#b03030' }); y += 72;
    p.text(20, y + 10, 'Nudge the model (saved)', { size: 22, bold: true }); y += 30;
    for (const [k, l, d, u] of [['along', 'Along (to fingers)', 0.01, 'mm'], ['across', 'Across (to thumb)', 0.01, 'mm'], ['scale', 'Size', 0, '%']]) {
      const v = k === 'scale' ? ((A.scale - 1) * 100).toFixed(0) + ' %' : (A[k] * 1e3).toFixed(0) + ' mm';
      p.text(20, y + 26, `${l}: ${v}`, { size: 20 });
      p.button(330, y, 140, 52, k === 'scale' ? '−5 %' : '−10 mm', () => { if (d) A[k] -= d; else A.scale *= 0.95; re(); });
      p.button(485, y, 140, 52, k === 'scale' ? '+5 %' : '+10 mm', () => { if (d) A[k] += d; else A.scale *= 1.05; re(); });
      y += 60;
    }
    p.button(15, y, 300, 52, 'Reset nudges', () => { Object.assign(A, { along: 0, across: 0, scale: 1 }); re(); }); y += 66;
    const s = (T.scale || T.sLive || 1) * A.scale;
    p.text(20, y + 10, `Model size ×${s.toFixed(3)} ${T.scale ? '(calibrated)' : '(not calibrated yet: live estimate)'}`, { size: 18, color: '#9aa' }); y += 30;
    p.text(20, y + 10, 'Wrist kept straight (Quest does not track the forearm).', { size: 18, color: '#9aa' }); y += 30;
    p.text(20, y + 10, 'Press buttons: controller trigger, or point and pinch.', { size: 18, color: '#9aa' });
    p.text(625, 785, this.app.fps ? this.app.fps + ' fps' : '', { size: 18, align: 'right', color: '#9aa' });
  }
}
