// Hand overlay menus: the wrist-menu page (tab 'overlay': main page + 'Fit & calibration' page) and the buttons of
// the left-palm menu (js/palmmenu.js). State changes go through js/overlay.js.
import { CAL } from './handtrack.js';
import { OV_LAYERS, SKIN_MODES, GHOST_MAX } from './ovlook.js';
import { LABEL, BUILD } from './overlay.js';

const SKIN_LABEL = { ghost: 'Ghost', outline: 'Outline', off: 'Off' };

export function overlayPage(ov, p) {
  if (ov.page === 'fit') return fitPage(ov, p);
  const L = ov.look; let y = 84;
  p.text(20, y + 14, 'Hand overlay – right hand', { size: 24, bold: true });
  p.text(625, y + 14, ov.app.fps ? ov.app.fps + ' fps' : '', { size: 18, align: 'right', color: '#9aa' }); y += 34;
  p.text(20, y + 12, LABEL, { size: 20, bold: true, color: '#ffd24a' }); y += 28;
  p.text(20, y + 12, ov.statusText(), { size: 18, color: ov.state === 'lost' ? '#ff7070' : '#dde', wrap: 600, maxLines: 2 }); y += 52;
  p.button(15, y, 300, 60, ov.frozen ? '▶ Follow my hand' : '❚❚ Freeze', () => ov.setFreeze(!ov.frozen), { active: ov.frozen, color: '#c07a10' });
  p.button(325, y, 300, 60, 'Next landmark ▸', () => ov.nextLandmark()); y += 68;
  p.text(20, y + 12, 'Landmark: ' + ov.marks.name, { size: 21, bold: true, color: ov.marks.cur >= 0 ? '#7fe3ff' : '#9aa' }); y += 40;
  p.text(20, y + 10, 'Skin', { size: 22, bold: true }); y += 28;
  SKIN_MODES.forEach((m, i) => p.button(15 + i * 205, y, 200, 52, SKIN_LABEL[m], () => ov.setSkin(m), { active: L.skin === m })); y += 60;
  p.text(20, y + 24, `Ghost ${Math.round(L.ghost * 100)} %`, { size: 20 });
  const pct = p.items[p.items.length - 1];
  p.slider(190, y, 435, 48, L.ghost / GHOST_MAX, (v) => { ov.setGhost(v * GHOST_MAX); pct.label = `Ghost ${Math.round(v * GHOST_MAX * 100)} %`; }); y += 60;
  p.text(20, y + 10, 'Layers (solid)', { size: 22, bold: true }); y += 28;
  OV_LAYERS.forEach((l, i) => p.button(15 + (i % 3) * 205, y + Math.floor(i / 3) * 58, 200, 52, (L.on[l.k] ? '✓ ' : '') + l.label,
    () => ov.setLayer(l.k, !L.on[l.k]), { active: L.on[l.k] })); y += 124;
  p.button(15, y, 300, 56, 'Fit & calibration ▸', () => { ov.page = 'fit'; ov.app.menus.refresh(); });
  p.button(325, y, 300, 56, 'Stop overlay', () => ov.stop(), { active: true, color: '#b03030' }); y += 66;
  const S = ov.spread.stats;
  p.text(20, y + 8, `Tissue update: ${S.jobs} jobs, every ${S.framesPerCycle || '–'} frames (shown layers only)`, { size: 17, color: '#9aa' }); y += 24;
  p.text(20, y + 8, 'Left palm up = small menu; touch it with your right index tip.', { size: 17, color: '#9aa' }); y += 24;
  const I = ov.inputs || {}, yes = (b) => b ? 'seen' : 'NOT seen';
  p.text(20, y + 8, `Quest sends: right hand ${yes(I.right)}, left hand ${yes(I.left)}, controllers ${I.ctrls || 0}   ·   build ${BUILD}`,
    { size: 17, color: I.right ? '#9aa' : '#ffb070' });
}

function fitPage(ov, p) {
  const T = ov.track, A = T.adj, re = () => { ov.save(); ov.app.menus.refresh(); };
  let y = 88;
  p.text(20, y + 14, 'Fit & calibration', { size: 24, bold: true }); y += 38;
  p.text(20, y + 12, ov.statusText(), { size: 18, color: ov.state === 'lost' ? '#ff7070' : '#dde', wrap: 600, maxLines: 2 }); y += 52;
  p.button(15, y, 300, 56, 'Redo calibration', () => { T.startCal(); re(); }, { active: !!T.cal });
  p.button(325, y, 300, 56, '◂ Back', () => { ov.page = 'main'; ov.app.menus.refresh(); }); y += 72;
  p.text(20, y + 10, 'Nudge the model (saved)', { size: 22, bold: true }); y += 30;
  for (const [k, l, d] of [['along', 'Along (to fingers)', 0.01], ['across', 'Across (to thumb)', 0.01], ['scale', 'Size', 0]]) {
    const v = k === 'scale' ? ((A.scale - 1) * 100).toFixed(0) + ' %' : (A[k] * 1e3).toFixed(0) + ' mm';
    p.text(20, y + 26, `${l}: ${v}`, { size: 20 });
    p.button(330, y, 140, 52, k === 'scale' ? '−5 %' : '−10 mm', () => { if (d) A[k] -= d; else A.scale *= 0.95; re(); });
    p.button(485, y, 140, 52, k === 'scale' ? '+5 %' : '+10 mm', () => { if (d) A[k] += d; else A.scale *= 1.05; re(); });
    y += 60;
  }
  p.button(15, y, 300, 52, 'Reset nudges', () => { Object.assign(A, { along: 0, across: 0, scale: 1 }); re(); }); y += 66;
  const s = (T.scale || T.sLive || 1) * A.scale;
  p.text(20, y + 10, `Model size ×${s.toFixed(3)} ${T.scale ? '(calibrated)' : '(not calibrated yet: live estimate)'}`, { size: 18, color: '#9aa' }); y += 30;
  p.text(20, y + 10, `Calibration: right hand flat, palm down, fingers together, ${CAL.seconds} s.`, { size: 18, color: '#9aa' }); y += 30;
  p.text(20, y + 10, 'Wrist kept straight (Quest does not track the forearm).', { size: 18, color: '#9aa' }); y += 30;
  p.text(20, y + 10, 'Press buttons: controller trigger, point and pinch, or the palm menu.', { size: 18, color: '#9aa' });
}

// left-palm menu: 3 x 3 big buttons (600 x 400 px canvas, 15 x 10 cm)
export function palmButtons(ov, p) {
  const L = ov.look;
  p.text(300, 26, `${ov.frozen ? 'FROZEN · ' : ''}Landmark: ${ov.marks.name}`, { size: 26, bold: true, align: 'center', color: '#ffd24a' });
  const B = [
    [ov.frozen ? 'Follow' : 'Freeze', () => ov.setFreeze(!ov.frozen), ov.frozen],
    ['Next landmark', () => ov.nextLandmark(), false],
    ['Skin: ' + SKIN_LABEL[L.skin], () => ov.setSkin(SKIN_MODES[(SKIN_MODES.indexOf(L.skin) + 1) % SKIN_MODES.length]), false],
    ...OV_LAYERS.map((l) => [l.label, () => ov.setLayer(l.k, !L.on[l.k]), L.on[l.k]]),
    ['Recalibrate', () => { ov.track.startCal(); ov.app.menus.refresh(); }, !!ov.track.cal],
  ];
  B.forEach(([t, f, a], i) => p.button(10 + (i % 3) * 197, 56 + Math.floor(i / 3) * 115, 187, 105, t, f, { active: a, size: 30 }));
}
