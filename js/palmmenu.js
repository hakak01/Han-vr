// Hands-only controls (docs/OVERLAY.md item 5): a small menu above my LEFT palm, shown while the left palm faces up.
// I press its buttons by touching them with my RIGHT index fingertip (WebXR joint 'index-finger-tip').
// Joint layout: XRFrame.fillPoses (16 floats per joint, XR_JOINTS order); -Y of a joint = out of the palm.
import * as THREE from 'three';
import { Panel } from './panel.js';

export const PALM = { show: 0.6, hide: 0.4, above: 0.07, touch: 0.012, behind: 0.04, hover: 0.04, cool: 0.45 };   // cos, m, s
const TIP = 9, MID_MCP = 11;

export class PalmMenu {
  // build(panel): fills the buttons (js/overlaymenu.js)
  constructor(app, build) {
    this.app = app; this.build = build;
    this.panel = new Panel(600, 400, 0.15); this.mesh = this.panel.mesh;
    this.mesh.visible = false; this.mesh.renderOrder = 30; app.scene.add(this.mesh);
    this.shown = false; this.was = false; this.cool = 0; this.presses = 0; this.t = 0;
    this.c = new THREE.Vector3(); this.up = new THREE.Vector3(); this.tip = new THREE.Vector3(); this.loc = new THREE.Vector3();
  }
  redraw() { this.panel.clear(); this.build(this.panel); this.panel.draw(); }
  hide() { if (this.shown) { this.shown = false; this.mesh.visible = false; this.wrist(true); } }
  wrist(v) { const w = this.app.xr && this.app.xr.wrist; if (w) w.visible = v; }   // the big wrist menu steps aside

  // L, R: 25-joint buffers of the left / right hand (or null); eye: world position of the head
  update(L, R, eye, dt) {
    this.cool -= dt;
    if (!L) { this.hide(); return; }
    const palmUp = -L[5];                                            // -(wrist joint Y axis) . world up
    if (!this.shown && palmUp > PALM.show) { this.shown = true; this.mesh.visible = true; this.wrist(false); this.redraw(); }
    else if (this.shown && palmUp < PALM.hide) this.hide();
    if (!this.shown) return;
    const m = this.mesh;
    this.c.set((L[12] + L[16 * MID_MCP + 12]) / 2, (L[13] + L[16 * MID_MCP + 13]) / 2, (L[14] + L[16 * MID_MCP + 14]) / 2);
    this.up.set(-L[4], -L[5], -L[6]).normalize();
    const target = this.c.addScaledVector(this.up, PALM.above);
    if (!this.placed) m.position.copy(target); else m.position.lerp(target, Math.min(1, dt * 12));
    this.placed = true;
    m.lookAt(eye); m.updateMatrixWorld();
    this.t += dt; if (this.t > 0.25) { this.t = 0; this.redraw(); }
    if (!R) { this.was = false; return; }
    const p = this.loc.copy(this.tip.set(R[16 * TIP + 12], R[16 * TIP + 13], R[16 * TIP + 14]));
    m.worldToLocal(p);
    const w = 0.15, h = 0.1, inside = Math.abs(p.x) < w / 2 && Math.abs(p.y) < h / 2;
    const px = (p.x / w + 0.5) * this.panel.W, py = (0.5 - p.y / h) * this.panel.H;
    if (inside && p.z < PALM.hover && p.z > -PALM.behind) this.panel.move(px, py); else this.panel.leave();
    const press = inside && p.z < PALM.touch && p.z > -PALM.behind;
    if (press && !this.was && this.cool <= 0 && this.panel.down(px, py)) { this.panel.up(); this.cool = PALM.cool; this.presses++; this.redraw(); }
    this.was = press;
  }
}
