// Landmarks (Phase H2, docs/OVERLAY.md "LANDMARKS (v1)"): coloured, with a label; "Next landmark" goes through them.
// Only existing meshes are coloured (no new anatomy). A part of a structure (hook of hamate, scaphoid tubercle,
// trapezial ridge, radial styloid, the extensor retinaculum over APL + EPB) is coloured inside a capsule 'spot'
// (looks.js uSpot, model space). The A1 dots sit on the palm-skin vertex straight over each pulley centre (ray from
// the MCP joint centre through the pulley centre), so they move with the skin.
import * as THREE from 'three';

const BONE = '#ff6a00', SHEET = '#33d6ff', NERVE = '#ff5ce1', WHOLE = 100;   // WHOLE: spot radius (m) = whole mesh
const FINGERS = [['index finger', 6], ['middle finger', 11], ['ring finger', 16], ['little finger', 21], ['thumb', 2]];
// near: where the label points: centroid | volar (most palmar vertex) | tunnel (FR centre) | c1 (1st compartment) |
// styloid (rig.json landmark) | over (retinaculum vertices within OVER m of the listed tendon cables)
export const GROUPS = [
  { name: 'Carpal tunnel', items: [
    { s: 'Flexor retinaculum of wrist', label: 'Flexor retinaculum', c: SHEET, near: 'centroid' },
    { s: 'Pisiform bone', label: 'Pisiform', c: BONE, near: 'volar' },
    { s: 'Hamate bone', label: 'Hook of hamate', c: BONE, near: 'volar', r: 0.007 },
    { s: 'Scaphoid bone', label: 'Scaphoid tubercle', c: BONE, near: 'volar', r: 0.005 },
    { s: 'Trapezium bone', label: 'Trapezial ridge', c: BONE, near: 'volar', r: 0.005 },
    { s: 'Median nerve', label: 'Median nerve', c: NERVE, near: 'tunnel' },
    { s: 'Palmar branch of median nerve', label: 'Palmar branch (median n.)', c: '#ffa6ef', near: 'centroid' },
    { s: 'Recurrent motor branch of median nerve', label: 'Recurrent motor branch', c: '#c98bff', near: 'centroid' }] },
  { name: 'A1 pulleys', items: FINGERS.map(([f, j]) => ({ s: 'A1 pulley of ' + f, label: 'A1 ' + f.replace(' finger', ''), c: SHEET, near: 'centroid', dot: j })) },
  { name: 'First dorsal compartment', items: [
    { s: 'Extensor retinaculum of wrist', label: '1st compartment (retinaculum over APL + EPB)', c: SHEET, near: 'over', cables: ['APL', 'EPB1'] },
    { s: 'Abductor pollicis longus', label: 'APL', c: '#5dff8f', near: 'c1' },
    { s: 'Extensor pollicis brevis', label: 'EPB', c: '#c8ff5d', near: 'c1' },
    { s: 'Radius', label: 'Radial styloid', c: BONE, near: 'styloid', r: 0.007 },
    { s: 'Superficial branch of radial nerve', label: 'Superficial branch (radial n.)', c: NERVE, near: 'c1' }] },
];
const OVER = 0.006, DOT_R = 0.0025, LABEL_H = 0.009, LEAD = 0.03;
const _v = new THREE.Vector3();

// all vertices of a structure in model space (looks.js uNoiseMat: the space of the uSpot uniform)
function verts(s) {
  const out = [];
  for (const m of s.meshes) {
    const P = m.geometry.attributes.position, N = m.userData.mats.present.userData.u.uNoiseMat.value;
    for (let i = 0; i < P.count; i++) out.push({ m, i, p: new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(N) });
  }
  return out;
}
const nearest = (V, x) => V.reduce((b, v) => (v.p.distanceToSquared(x) < b.p.distanceToSquared(x) ? v : b));
const mean = (V) => V.reduce((a, v) => a.add(v.p), new THREE.Vector3()).divideScalar(V.length);
function axis(D) {                       // main direction of centred points (power iteration on the covariance)
  let a = new THREE.Vector3(1, 0.3, 0.2).normalize();
  for (let k = 0; k < 40; k++) a = D.reduce((s, d) => s.addScaledVector(d, d.dot(a)), new THREE.Vector3()).normalize();
  return a;
}

export class Landmarks {
  constructor(app) {
    this.app = app; this.cur = -1; this.extra = new Set(); this.built = null; this.marked = [];
    this.root = new THREE.Group(); this.root.visible = false; app.scene.add(this.root);
    this.line = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 16), 3)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false }));
    this.line.renderOrder = 20; this.line.frustumCulled = false; this.root.add(this.line);
    this.dotGeo = new THREE.SphereGeometry(DOT_R, 12, 8);
  }
  get name() { return this.cur < 0 ? 'none' : GROUPS[this.cur].name; }

  // find every structure and its anchor once (model space); returns what was found / missing + checks for the test
  build() {
    if (this.built) return this.built;
    const A = this.app.anatomy, mv = this.app.move, R = mv.rig.rig, T = this.app.overlay.track;
    const G = new THREE.Matrix4().multiplyMatrices(A.center.matrix, A.center.children[0].matrix);   // glTF -> model
    const Gr = new THREE.Matrix3().setFromMatrix4(G), palmar = T.palmar.clone().applyMatrix3(Gr).normalize();
    const get = (n) => A.byName.get(n), V = new Map(), vs = (s) => V.get(s) || V.set(s, verts(s)).get(s);
    const pts = {}, out = { missing: [], groups: [], checks: {} };
    const fr = get('Flexor retinaculum of wrist'), er = get('Extensor retinaculum of wrist');
    if (fr) pts.tunnel = mean(vs(fr));
    pts.styloid = new THREE.Vector3(...R.landmarks.styloid).applyMatrix4(G);
    if (er) {                                    // retinaculum vertices over APL + EPB (1st dorsal compartment)
      const cab = mv.cables.list.filter((c) => ['APL', 'EPB1'].includes(c.name)), S = [];
      for (const c of cab) for (let i = 0; i < c.n; i++) S.push(new THREE.Vector3(c.P[3 * i], c.P[3 * i + 1], c.P[3 * i + 2]).applyMatrix4(G));
      const reg = vs(er).filter((v) => S.some((q) => q.distanceTo(v.p) < OVER));
      if (reg.length) {                          // capsule along the strip: main axis of the region, radius = its half-width
        const c = pts.c1 = mean(reg), t = axis(reg.map((v) => v.p.clone().sub(c))), h = reg.map((v) => v.p.clone().sub(c).dot(t));
        const A0 = c.clone().addScaledVector(t, Math.min(...h)), B0 = c.clone().addScaledVector(t, Math.max(...h));
        const r = Math.max(...reg.map((v) => { const d = v.p.clone().sub(c), k = d.dot(t); return d.addScaledVector(t, -k).length(); })) + 0.001;
        pts.c1cap = [A0, B0, r];
        out.checks.compartment = { vertices: reg.length, of: vs(er).length, length_mm: A0.distanceTo(B0) * 1e3, radius_mm: r * 1e3, cables: cab.map((q) => q.name) };
      } else out.checks.compartment = { vertices: 0, of: vs(er).length, cables: cab.map((q) => q.name) };
    }
    const skin = A.structs.filter((s) => s.layer === 'skin' && !/nail|perionyx/i.test(s.name)).flatMap(vs);
    this.built = GROUPS.map((g) => {
      const items = [];
      for (const it of g.items) {
        const s = get(it.s); if (!s) { out.missing.push(it.s); continue; }
        const W = vs(s);
        const ref = pts[it.near === 'over' ? 'c1' : it.near];
        const a = it.near === 'volar' ? W.reduce((b, v) => (v.p.dot(palmar) > b.p.dot(palmar) ? v : b)) : nearest(W, ref || mean(W));
        const cap = it.near === 'over' && pts.c1cap;
        const spot = cap ? new THREE.Vector4(cap[0].x, cap[0].y, cap[0].z, cap[2])
          : it.r ? new THREE.Vector4(a.p.x, a.p.y, a.p.z, it.r) : new THREE.Vector4(0, 0, 0, WHOLE);
        const x = { ...it, struct: s, a, spot, spotB: cap ? cap[1] : new THREE.Vector3(spot.x, spot.y, spot.z) };
        if (fr && it.near === 'volar') x.toFR = Math.sqrt(Math.min(...vs(fr).map((v) => v.p.distanceToSquared(a.p)))) * 1e3;
        if (it.dot !== undefined) {               // skin vertex straight over the pulley centre
          const c = mean(W), m = T.D[it.dot].p.clone().applyMatrix4(G), d = c.clone().sub(m).normalize();
          let best = null;
          for (const lim of [0.003, 0.005, 0.01]) {
            for (const v of skin) {
              const t = _v.copy(v.p).sub(c).dot(d); if (t <= 0) continue;
              if (_v.addScaledVector(d, -t).length() < lim && (!best || t < best.t)) best = { ...v, t };
            }
            if (best) break;
          }
          x.dot = best; x.depth = best ? best.t * 1e3 : null;
        }
        items.push(x);
      }
      out.groups.push({ name: g.name, items: items.map((x) => ({ s: x.s, label: x.label, part: x.spot.w < WHOLE, toFR_mm: x.toFR, dotDepth_mm: x.depth })) });
      return { name: g.name, items };
    });
    this.report = out;
    return this.built;
  }

  // ---- choose a group: colour its structures, make the labels and dots --------------------------------------
  set(i) {
    this.build();
    for (const mat of this.marked) mat.userData.u.uSpot.value.w = 0;
    this.marked = []; this.extra = new Set(); this.cur = i;
    this.root.children.filter((o) => o !== this.line).forEach((o) => { this.root.remove(o); o.material.map?.dispose(); o.material.dispose(); });
    this.labels = []; this.dots = [];
    if (i < 0) { this.root.visible = false; return; }
    for (const x of this.built[i].items) {
      this.extra.add(x.struct);
      for (const m of x.struct.meshes) {
        const u = m.userData.mats.present.userData.u; u.uSpot.value.copy(x.spot); u.uSpotB.value.copy(x.spotB); u.uSpotC.value.set(x.c);
        this.marked.push(m.userData.mats.present);
      }
      const sp = label(x.label, x.c); sp.userData.x = x; this.root.add(sp); this.labels.push(sp);
      if (x.dot) {
        const d = new THREE.Mesh(this.dotGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })); d.userData.v = x.dot;
        this.root.add(d); this.dots.push(d);
      }
    }
  }
  next() { this.set(this.cur + 1 >= GROUPS.length ? -1 : this.cur + 1); }

  // ---- per frame, after the scene matrices are updated: labels with leader lines, dots on the skin ------------
  late(cam) {
    const R = this.root;
    R.visible = this.cur >= 0 && this.app.root.visible;
    if (!R.visible) return;
    const s = this.app.root.scale.x, eye = cam.getWorldPosition(new THREE.Vector3()), q = cam.getWorldQuaternion(new THREE.Quaternion());
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const world = (v, out) => v.m.getVertexPosition(v.i, out).applyMatrix4(v.m.matrixWorld);
    const L = this.labels, P = L.map((sp) => world(sp.userData.x.a, new THREE.Vector3()));
    const g = P.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(P.length);
    for (const d of this.dots) { world(d.userData.v, d.position); d.scale.setScalar(s); }
    // start: each label pushed outwards from the group centre (in the view plane), then pushed apart vertically
    const xy = P.map((p, k) => {
      const d = p.clone().sub(g); let x = d.dot(right), y = d.dot(up), l = Math.hypot(x, y);
      if (l < 0.004) { x = Math.cos(k * 2.4); y = Math.sin(k * 2.4); l = 1; }
      return [p.dot(right) + LEAD * x / l, p.dot(up) + LEAD * y / l];
    });
    const hw = L.map((sp) => sp.scale.x / 2), hh = LABEL_H * 0.6;
    for (let it = 0; it < 12; it++) for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
      const dx = xy[b][0] - xy[a][0], dy = xy[b][1] - xy[a][1];
      if (Math.abs(dx) < hw[a] + hw[b] && Math.abs(dy) < 2 * hh) { const m = (2 * hh - Math.abs(dy)) / 2 + 1e-4, sg = dy >= 0 ? 1 : -1; xy[a][1] -= sg * m; xy[b][1] += sg * m; }
    }
    const pos = this.line.geometry.attributes.position;
    L.forEach((sp, k) => {
      const p = P[k], dx = xy[k][0] - p.dot(right), dy = xy[k][1] - p.dot(up);
      sp.position.copy(p).addScaledVector(right, dx).addScaledVector(up, dy);
      sp.position.addScaledVector(sp.position.clone().sub(eye).normalize(), -0.01);   // a little towards the eye
      pos.setXYZ(2 * k, p.x, p.y, p.z); pos.setXYZ(2 * k + 1, sp.position.x, sp.position.y, sp.position.z);
    });
    pos.needsUpdate = true; this.line.geometry.setDrawRange(0, 2 * L.length);
  }
}

// text sprite: always faces the eye, drawn on top
function label(text, color) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), F = '600 44px system-ui, sans-serif';
  x.font = F; const w = Math.ceil(x.measureText(text).width) + 28;
  c.width = w; c.height = 64;
  x.font = F; x.fillStyle = 'rgba(15,18,24,0.8)'; x.beginPath(); x.roundRect(0, 0, w, 64, 14); x.fill();
  x.fillStyle = color; x.fillRect(0, 0, 8, 64);
  x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(text, 18, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false }));
  sp.scale.set(LABEL_H * w / 64, LABEL_H, 1); sp.renderOrder = 21;
  return sp;
}
