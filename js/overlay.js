// Hand overlay mode (Phases H1-H2, docs/OVERLAY.md): in MR the model follows my real RIGHT hand.
// Each frame: 25 WebXR joints -> handtrack.js (angles, fit, smoothing) -> rig pose (wrist neutral) -> bones; the model
// root is placed on the hand; the forearm fades out 4.5-8 cm proximal to the wrist and is cut at 8 cm.
// H2: look (ovlook.js), landmarks (landmarks.js), tissue updates of the shown layers spread over frames (spread.js),
// Freeze, left-palm menu (palmmenu.js), menu pages (overlaymenu.js). Calibration, nudges and look in localStorage.
// A label above the hand always says "Approximate – for learning only" and shows the fit (mean / max mm).
import * as THREE from 'three';
import { HandTrack, XR_JOINTS, CAL } from './handtrack.js';
import { Panel } from './panel.js';
import { Spread, BUDGET } from './spread.js';
import { OverlayLook } from './ovlook.js';
import { Landmarks } from './landmarks.js';
import { PalmMenu } from './palmmenu.js';
import { overlayPage, palmButtons } from './overlaymenu.js';

const KEY = 'hanvr.overlay.v1', LOST = 0.3, FOREARM = 0.08;
export const LABEL = 'Approximate – for learning only';
export const BUILD = 'H2.1 (12 Dec 2026)';            // shown on the overlay page: tells an old cached copy apart

export class Overlay {
  constructor(app) {
    this.app = app; this.on = false; this.track = new HandTrack(app.move.rig);
    this.buf = new Float32Array(16 * 25); this.bufL = new Float32Array(16 * 25); this.hands = {};
    this.lost = 0; this.err = null; this.state = 'off'; this.lastDraw = 0; this.frozen = false; this.page = 'main';
    this.label = new Panel(640, 230, 0.14); this.label.mesh.visible = false; app.scene.add(this.label.mesh);
    this.M = new THREE.Matrix4(); this.S = new THREE.Vector3(); this.eye = new THREE.Vector3();
    this.spread = new Spread(app.move); this.look = new OverlayLook(app); this.marks = new Landmarks(app);
    this.palm = new PalmMenu(app, (p) => palmButtons(this, p));
    this.visible = (s) => app.anatomy.visibleOf(s);
    this.load();
  }
  load() {
    try {
      const c = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (c) { this.track.scale = c.scale || null; Object.assign(this.track.adj, c.adj || {}); this.look.setPrefs(c.look); }
    } catch (e) { /* no storage: calibrate each time */ }
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ scale: this.track.scale, adj: this.track.adj, look: this.look.prefs() })); } catch (e) { /* ignore */ } }

  // ---- mode on / off ---------------------------------------------------------------------------------------
  start() {
    if (this.on) return;
    const app = this.app, A = app.anatomy, mv = app.move, root = app.root;
    mv.stop(); mv.grab.mirror = false;
    const R = app.realism;
    this.saved = { layers: JSON.parse(JSON.stringify(A.layers)), clip: A.clip.mode, teno: mv.tenodesis, pose: { ...mv.pose },
      isolated: A.isolated, fp: [A.showOrigins, A.showInsertions], view: R ? R.view : 'present' };
    mv.tenodesis = false;
    if (R && R.view !== 'present') R.setView('present');     // overlay colours (landmarks, fade) use the present look
    A.setClip('custom'); this.marks.build(); this.look.apply(this.marks.extra);
    root.updateMatrixWorld(true);
    const g = A.center.children[0];                      // glTF scene: the bones' matrices are in its space
    this.innerInv = root.matrixWorld.clone().invert().multiply(g.matrixWorld).invert();
    this.track.reset(); if (!this.track.scale) this.track.startCal();
    this.placedOnce = false; this.crash = null;
    this.on = true; this.lost = 0; this.state = 'waiting'; this.frozen = false; this.page = 'main'; this.spread.refresh();
  }
  stop() {
    if (!this.on) return;
    const app = this.app, A = app.anatomy, mv = app.move, s = this.saved;
    this.on = false; this.state = 'off'; this.track.cal = null; this.frozen = false;
    this.marks.set(-1); this.look.restore(); this.palm.hide();
    for (const k in s.layers) Object.assign(A.layers[k], s.layers[k]);
    A.isolated = s.isolated; [A.showOrigins, A.showInsertions] = s.fp;
    A.apply(); A.setClip(s.clip); mv.tenodesis = s.teno;
    if (app.realism && s.view !== 'present') app.realism.setView(s.view);
    app.root.visible = true; this.label.mesh.visible = false;
    mv.cables.prev = null; mv.pose = s.pose; mv.dirty = true;     // full soft-tissue update of every layer
    if (app.menus.tab === 'overlay') app.menus.tab = 'tools';
    app.resetView(); app.menus.refresh();
  }
  open() { this.start(); this.app.menus.tab = 'overlay'; this.app.menus.refresh(); }

  // ---- per frame -------------------------------------------------------------------------------------------
  // both hands' joints -> this.right / this.left (25 x 16 floats, reference space = world) or null
  read() {
    this.right = this.left = null;
    const r = this.app.renderer, frame = r.xr.getFrame && r.xr.getFrame(), ref = r.xr.getReferenceSpace();
    if (!frame || !ref) return;
    const inp = this.inputs = { right: false, left: false, ctrls: 0 };   // what the Quest sends (for the help text)
    for (const s of frame.session.inputSources) {
      if (!s.hand && s.gamepad) inp.ctrls++;
      if (!s.hand || (s.handedness !== 'right' && s.handedness !== 'left')) continue;
      const k = s.handedness, buf = k === 'right' ? this.buf : this.bufL, H = this.hands[k] ||= {};
      if (H.hand !== s.hand) { H.hand = s.hand; H.spaces = XR_JOINTS.map((n) => s.hand.get(n)); }
      let ok = true;
      if (frame.fillPoses) ok = frame.fillPoses(H.spaces, ref, buf);
      else for (let i = 0; i < 25 && ok; i++) { const p = frame.getJointPose(H.spaces[i], ref); if (p) buf.set(p.transform.matrix, 16 * i); else ok = false; }
      if (ok) this[k] = buf;
      inp[k] = true;
    }
  }
  update(dt) {
    // a thrown error would stop the whole XR frame loop (frozen picture): catch it and show it on the label instead
    try {
      if (this.app.inXR()) this.read(); else this.right = this.left = null;
      this.frame(this.right, this.left, dt);
    } catch (e) {
      if (!this.crash) console.error(e);
      this.crash = (e && e.message || String(e)).slice(0, 120);
      try { this.drawLabel(); } catch (e2) { /* ignore */ }
    }
  }
  // everything after the XR read (tools/overlay_tests*.js call this with synthetic joints)
  frame(right, left, dt) {
    if (this.frozen) this.lost = 0;
    else if (right) { this.lost = 0; this.process(right, dt); }
    else {
      this.lost += dt;
      if (this.lost > LOST) { this.app.root.visible = false; this.state = 'lost'; this.track.reset(); }
    }
    this.tissueMs = this.app.root.visible ? this.spread.step(this.visible, this.frozen ? Infinity : BUDGET) : 0;
    const cam = this.app.renderer.xr.isPresenting ? this.app.renderer.xr.getCamera() : this.app.camera;
    this.palm.update(left, right, cam.getWorldPosition(this.eye), dt);
    const now = performance.now();
    if (now - this.lastDraw > 250) { this.lastDraw = now; this.drawLabel(); if (this.app.menus.tab === 'overlay' && !this.app.menus.menu.drag) this.app.menus.buildMenu(); }
  }
  // right-hand joints -> pose, placement, fade/cut planes, fit error
  process(buf, dt) {
    const T = this.track, mv = this.app.move, root = this.app.root;
    T.step(buf, dt);
    const c = T.calStep(dt);
    if (c && c.done) this.save();
    this.state = T.cal ? 'calibrating' : 'tracking';
    mv.pose = T.pose; mv.apply(false);                  // bones (+ bounding spheres); tissues: spread.js
    const W = mv.W, P = T.place;
    this.M.compose(P.t, P.q, this.S.setScalar(P.s)).multiply(W['Capitate bone'].clone().invert()).multiply(this.innerInv);
    this.M.decompose(root.position, root.quaternion, root.scale);
    root.visible = true; this.placedOnce = true;
    // forearm: keep only the last 8 cm (plane normal = distal direction of the radius)
    const n = T.distal.clone().applyQuaternion(P.q), w = T.toWorld(T.D[0].p);
    this.look.setFade(n.clone().negate(), w);
    this.app.anatomy.worldPlane.setFromNormalAndCoplanarPoint(n, w.addScaledVector(n, -FOREARM));
    this.err = T.error(W);
  }

  // ---- label above the hand + menu page ----------------------------------------------------------------------
  statusText() {
    const T = this.track, c = T.cal;
    if (this.crash) return 'Error: ' + this.crash;
    if (this.frozen) return 'Frozen: full detail. Press Freeze again to follow your hand.';
    if (this.state === 'lost' || this.state === 'waiting') {
      const I = this.inputs || {}, head = this.state === 'lost' ? 'Tracking lost. ' : '';
      if (I.ctrls) return head + 'The Quest is using the CONTROLLERS. Put both down and hold up your right hand. ' +
        'If nothing changes, turn on auto-switch to hands in Quest Settings (hand tracking).';
      if (I.left && !I.right) return head + 'Only your LEFT hand is seen. Hold your RIGHT hand up, palm down, 30-50 cm in front of you.';
      return head + 'Hold your RIGHT hand up, palm down, 30-50 cm in front of your eyes, in good light.';
    }
    if (c) return `Calibrating: right hand flat, palm down, fingers together ${c.t.toFixed(1)} / ${CAL.seconds} s (the model already follows your hand)`;
    return this.err ? `Joint fit: mean ${this.err.mean.toFixed(1)} mm, max ${this.err.max.toFixed(1)} mm` : '';
  }
  drawLabel() {
    const p = this.label, m = p.mesh, T = this.track;
    m.visible = this.on && this.app.inXR() && this.state !== 'off';
    if (!m.visible) return;
    p.clear();
    p.text(320, 40, LABEL, { size: 30, bold: true, align: 'center', color: '#ffd24a' });
    const bad = this.crash || this.state === 'lost' || this.state === 'waiting';
    p.text(320, 90, this.statusText(), { size: 24, align: 'center', color: bad ? '#ff7070' : '#dde', wrap: 600, maxLines: 4 });
    p.draw();
    const cam = this.app.renderer.xr.getCamera(), eye = new THREE.Vector3(); cam.getWorldPosition(eye);
    if (bad || !this.placedOnce) {                       // no hand yet / lost: put the message 45 cm in front of the eyes
      const q = cam.getWorldQuaternion(new THREE.Quaternion());
      m.position.copy(eye).add(new THREE.Vector3(0, -0.08, -0.45).applyQuaternion(q)); m.lookAt(eye); return;
    }
    const P = T.place, mid = T.toWorld(T.D[0].p.clone().add(T.D[11].p).multiplyScalar(0.5));
    m.position.copy(mid).addScaledVector(T.palmar.clone().applyQuaternion(P.q), -0.07); m.lookAt(eye);
  }
  ui(p) { overlayPage(this, p); }

  // ---- H2 controls (wrist-menu page and palm menu) -------------------------------------------------------------
  changed(tissue) { if (tissue) this.spread.refresh(); this.save(); this.palm.redraw(); this.app.menus.refresh(); }
  setLayer(k, on) { this.look.on[k] = on; this.look.apply(this.marks.extra); this.changed(true); }
  setSkin(m) { this.look.skin = m; this.look.apply(this.marks.extra); this.changed(false); }
  setGhost(v) { this.look.ghost = v; this.look.apply(this.marks.extra); this.save(); }
  nextLandmark() { this.marks.next(); this.look.apply(this.marks.extra); this.changed(true); }
  // Freeze: pose and placement stop (the model stays where it is), and every shown tissue is brought up to date
  setFreeze(on) {
    this.frozen = on; this.state = on ? 'frozen' : 'waiting';
    if (on) { this.app.root.visible = true; this.spread.refresh(); } else this.track.reset();
    this.palm.redraw(); this.app.menus.refresh();
  }
  // after the scene matrices are updated (main.js): labels and dots follow the posed skin
  late() {
    const cam = this.app.renderer.xr.isPresenting ? this.app.renderer.xr.getCamera() : this.app.camera;
    this.marks.late(cam);
  }
}
