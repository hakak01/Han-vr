// Overlay look (Phase H2, docs/OVERLAY.md item 6): skin as a faint ghost (opacity 0-60 %) or outline only; bones and
// the chosen layers solid; the forearm stub fades out (dithered) 4.5-8 cm proximal to the wrist. While the overlay is
// on it owns what is shown: all layers on, Anatomy.isolated = the shown structures (restored by overlay.stop).
import * as THREE from 'three';
import { FADE } from './looks.js';

export const OV_LAYERS = [
  { k: 'bones', label: 'Bones', layers: ['bone'] },
  { k: 'tendons', label: 'Tendons', layers: ['muscle'] },                  // "Muscles & tendons" layer
  { k: 'nerves', label: 'Nerves', layers: ['nerve'] },
  { k: 'vessels', label: 'Vessels', layers: ['artery', 'vein'] },
  { k: 'pulleys', label: 'Pulleys', layers: ['fascia_retinacula'], only: /pulley|retinaculum|fibrous sheath/i },
];
export const SKIN_MODES = ['ghost', 'outline', 'off'];
export const GHOST_MAX = 0.6, FADE_FROM = 0.045, FADE_TO = 0.08;   // m (world: my real forearm)

export class OverlayLook {
  constructor(app) {
    this.app = app; this.skin = 'ghost'; this.ghost = 0.25;
    this.on = { bones: true, tendons: false, nerves: false, vessels: false, pulleys: false };
    this.outline = outlineMaterial(app.anatomy.clipPlanes);
    this.skinMeshes = app.anatomy.structs.filter((s) => s.layer === 'skin').flatMap((s) => s.meshes);
    this.sides = new Map();                // skin drawn single-sided in the overlay, so 25 % looks like 25 %
  }
  prefs() { return { skin: this.skin, ghost: this.ghost, on: { ...this.on } }; }
  setPrefs(p) {
    if (!p) return;
    if (SKIN_MODES.includes(p.skin)) this.skin = p.skin;
    if (p.ghost >= 0 && p.ghost <= GHOST_MAX) this.ghost = p.ghost;
    for (const k in this.on) if (p.on && typeof p.on[k] === 'boolean') this.on[k] = p.on[k];
  }
  shows(s) {
    if (s.layer === 'skin') return this.skin !== 'off';
    return OV_LAYERS.some((L) => this.on[L.k] && L.layers.includes(s.layer) && (!L.only || L.only.test(s.name)));
  }
  // extra: structures that must show (the current landmark)
  apply(extra = new Set()) {
    const A = this.app.anatomy;
    for (const k in A.layers) { A.layers[k].on = true; A.layers[k].opacity = 1; }
    A.layers.skin.opacity = this.skin === 'ghost' ? this.ghost : 1;
    A.showOrigins = A.showInsertions = false;
    A.isolated = new Set(A.structs.filter((s) => s.kind === null && (extra.has(s) || this.shows(s))));
    for (const m of this.skinMeshes) {
      const p = m.userData.mats.present;
      if (!this.sides.has(p)) this.sides.set(p, p.side);
      if (p.side !== THREE.FrontSide) { p.side = THREE.FrontSide; p.needsUpdate = true; }
      m.material = this.skin === 'outline' ? this.outline : p;
    }
    A.apply();
  }
  restore() {
    for (const m of this.skinMeshes) m.material = m.userData.mats.present;
    for (const [p, side] of this.sides) { p.side = side; p.needsUpdate = true; }
    this.sides.clear(); this.clearFade();
  }
  // fade: n = world direction towards the elbow, w = the wrist point (world)
  setFade(n, w) { FADE.uFade.value.set(n.x, n.y, n.z, n.dot(w)); FADE.uFadeW.value.set(FADE_FROM, FADE_TO); }
  clearFade() { FADE.uFadeW.value.set(0, 0); }
}

// Outline only: the skin's silhouette (rim where the surface turns away from the eye), skinned like the skin itself
function outlineMaterial(clip) {
  const m = new THREE.MeshBasicMaterial({ color: 0xc8ecff, transparent: true, depthWrite: false, clippingPlanes: clip, toneMapped: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, FADE);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRimN, vRimV, vFadeP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
vRimV = -mvPosition.xyz; vFadeP = (modelMatrix * vec4(transformed, 1.0)).xyz;
#if defined( USE_ENVMAP ) || defined( USE_SKINNING )
vRimN = transformedNormal;
#else
vRimN = normalMatrix * normal;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uFade; uniform vec2 uFadeW; varying vec3 vRimN, vRimV, vFadeP;')
      .replace('#include <opaque_fragment>', `float rim = 1.0 - abs(dot(normalize(vRimN), normalize(vRimV)));
diffuseColor.a *= 0.95 * smoothstep(0.55, 0.9, rim);
if (uFadeW.y > 0.0) diffuseColor.a *= 1.0 - smoothstep(uFadeW.x, uFadeW.y, dot(uFade.xyz, vFadeP) - uFade.w);
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ovOutline';
  return m;
}
