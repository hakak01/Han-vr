// Phases H1-H2 overlay test (headless): node tools/check_overlay.mjs
// Serves the repo, opens the real viewer in headless Chromium (Playwright), runs tools/overlay_tests.js (H1: synthetic
// WebXR joints from the posed rig -> js/overlay.js + js/handtrack.js) and tools/overlay_tests2.js (H2: speed per layer,
// spread tissue update, Freeze, landmarks, palm menu, shaders) inside the page and writes docs/OVERLAY_CHECK.md.
// three.js 0.170.0 is served from a local copy (CDN may be blocked): THREE_DIR, ./node_modules/three or
// data/raw/*/node_modules/three (npm i --prefix data/raw/npm three@0.170.0).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { chromium } = createRequire(import.meta.url)('playwright');
const THREE_DIR = [process.env.THREE_DIR, 'node_modules/three', 'data/raw/npm/node_modules/three', 'data/raw/enc/node_modules/three']
  .filter(Boolean).map((p) => path.resolve(ROOT, p)).find((p) => fs.existsSync(path.join(p, 'build/three.module.js')));
if (!THREE_DIR) { console.error('three@0.170.0 not found: npm i --prefix data/raw/npm three@0.170.0'); process.exit(1); }
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2', '.png': 'image/png', '.jpg': 'image/jpeg', '.hdr': 'application/octet-stream', '.css': 'text/css', '.wasm': 'application/wasm' };

const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  const p = fs.existsSync(f) && fs.statSync(f).isDirectory() ? path.join(f, 'index.html') : f;
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Content-Length': fs.statSync(p).size });
  fs.createReadStream(p).pipe(r);
});
await new Promise((res) => server.listen(0, res));
const URL0 = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => {
  const u = new URL(r.request().url()); r.fulfill({ path: path.join(THREE_DIR, u.pathname.split('three@0.170.0/')[1]), contentType: 'text/javascript' });
});
page.on('console', (m) => console.log('  [page]', m.text().slice(0, 200)));
page.on('pageerror', (e) => console.log('  [page error]', e.message.slice(0, 300)));
const t0 = Date.now();
await page.goto(URL0, { waitUntil: 'load' });
await page.waitForFunction(() => window.app && window.app.overlay && window.app.menus, null, { timeout: 180000 });
console.log('viewer loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's');
await page.waitForFunction(() => app.realism && !app.realism.busy && (app.realism.ready || /failed/.test(app.realism.status)), null, { timeout: 90000 })
  .catch(() => console.log('realistic view not ready: testing without it'));
const R = await page.evaluate(async () => (await import('/tools/overlay_tests.js')).run(window.app, (s) => console.log(s)));
const R2 = await page.evaluate(async () => (await import('/tools/overlay_tests2.js')).run(window.app, (s) => console.log(s)));
await browser.close(); server.close();

// ---- report --------------------------------------------------------------------------------------------------
const L = [], fails = [], f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);
L.push('# OVERLAY CHECK (Phases H1-H2)\n');
L.push('## H1: tracking to rig\n');
L.push(`Run ${new Date().toISOString().slice(0, 10)} with \`node tools/check_overlay.mjs\` (headless Chromium, live viewer code). ` +
  'For each preset key pose the rig is posed, 25 WebXR joint poses are made from the posed bones (random rotation and position, ' +
  'hand 7 % larger than the model), and fed through js/overlay.js (process) and js/handtrack.js. Angles compared: MCP2-5 flexion and ' +
  'abduction, PIP2-5, DIP2-5, thumb CMC FE/AA, thumb MCP, thumb IP (20). Noise = Gaussian, 2 mm RMS per joint per frame, ' +
  'new each frame, 36 frames (0.5 s at 72 Hz) through the one-euro filter. Joint distance = 21 joint centres (all but CMC2-5), model vs tracked.\n');
L.push('PASS (docs/OVERLAY.md): every angle within 3° (no noise) and 10° (2 mm noise); mean joint distance ≤ 3 mm; overlay JS ≤ 3 ms mean.\n');
const c = R.cal;
const calOk = c.ok && Math.abs(c.scale / c.truth - 1) < 0.02;
L.push(`Calibration (flat hand, palm down, 2 mm noise): scale ${c.scale ? f2(c.scale) : '-'} (truth ${c.truth}), ` +
  `finished after ${f1(c.seconds)} s: ${calOk ? 'PASS' : 'FAIL'} (pass = within 2 %).\n`);
if (!calOk) fails.push('calibration');
L.push('| pose | worst angle, no noise (°) | worst angle, 2 mm noise, filtered (°) | single frame, 2 mm noise (°) | joint distance, no noise: mean / max (mm) | 2 mm noise vs true joints: mean / max (mm) | pass |');
L.push('|---|---|---|---|---|---|---|');
let cmc = 0;
for (const p of R.poses) {
  const ok = p.clean.e <= 3 && p.noisy.e <= 10 && p.dist.mean <= 3; if (!ok) fails.push(p.name);
  cmc = Math.max(cmc, p.cmc);
  L.push(`| ${p.name} | ${f1(p.clean.e)} ${p.clean.d} | ${f1(p.noisy.e)} ${p.noisy.d} | ${f1(p.single)} | ${f1(p.dist.mean)} / ${f1(p.dist.max)} | ` +
    `${f1(p.distTrue.mean)} / ${f1(p.distTrue.max)} | ${ok ? 'PASS' : 'FAIL'} |`);
}
L.push(`\nRing / little CMC cupping (estimated in the fit, not in the pass rule): worst error ${f1(cmc)}° (no noise).\n`);
L.push('Filter lag (MCP2-5 flexion ramps, no noise; one-euro min cutoff 1 Hz, beta 0.05): ' +
  R.lag.map((l) => `${l.speed}°/s -> ${f1(l.ms)} ms`).join('; ') + '.\n');
const P = R.perf, pOk = P.mean <= 3; if (!pOk) fails.push('JS time');
L.push(`Overlay JS per frame (process: angles, fit, filters, rig solve, bone matrices, error; + scene matrices), neutral <-> full fist ` +
  `with 2 mm noise, ${P.n} frames, desktop CPU of this run: mean ${f2(P.mean)} ms, 95th pct ${f2(P.p95)} ms, max ${f1(P.max)} ms: ${pOk ? 'PASS' : 'FAIL'}.\n`);
L.push('H1 failed: ' + (fails.length ? fails.join('; ') : 'none') + '\n');
const h1 = fails.length; h2(R2, L, fails);
L.push('\nH2 failed: ' + (fails.length > h1 ? fails.slice(h1).join('; ') : 'none'));
fs.writeFileSync(path.join(ROOT, 'docs/OVERLAY_CHECK.md'), L.join('\n') + '\n');
console.log(L.slice(4).join('\n'));

// ---- H2 section --------------------------------------------------------------------------------------------------
function h2(R, L, fails) {
  const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2), ok = (b, what) => { if (!b) fails.push(what); return b ? 'PASS' : 'FAIL'; };
  L.push('## H2: look, landmarks and speed\n');
  L.push('Speed: the H1 hand sequence (neutral <-> full fist, 2 mm noise, 216 timed frames). JS per frame = overlay.frame (tracking, pose, ' +
    'bones, tissue jobs of the shown layers within the 3 ms budget) + scene matrices + landmark labels. Desktop CPU of this run; ' +
    'Quest 3 is slower, but the budget is in ms, so it only takes more frames per tissue update. Ghost skin on, no landmark unless named.\n');
  L.push('PASS (docs/OVERLAY.md): mean ≤ 5 ms and 95th percentile ≤ 11 ms with one layer shown.\n');
  L.push('| shown | structures | tissue jobs | frames per full tissue update | mean (ms) | 95th pct (ms) | max (ms) | pass |');
  L.push('|---|---|---|---|---|---|---|---|');
  for (const r of R.speed) L.push(`| ${r.name} | ${r.shown} | ${r.jobs} | ${f1(r.framesPerCycle)} | ${f2(r.mean)} | ${f2(r.p95)} | ${f1(r.max)} | ` +
    (r.pass ? ok(r.mean <= 5 && r.p95 <= 11, 'speed ' + r.name) : 'info') + ' |');
  const F = R.fullEveryFrame;
  L.push(`\nFor comparison, the normal full soft-tissue update of every layer (move.js), every frame: mean ${f2(F.mean)} ms, 95th pct ${f2(F.p95)} ms.\n`);
  const S = R.spreadVsFull;
  L.push(`Spread update = normal update: tendons shown, after Freeze, ${S.items} tissue meshes, largest vertex difference ${S.maxDiffMm.toExponential(1)} mm: ${ok(S.maxDiffMm < 1e-3, 'spread vs full')}.`);
  L.push(`Freeze: pose kept, all shown tissue updated in the same frame (${f1(R.freezeMs)} ms): ${ok(R.frozenPoseKept, 'freeze pose')}; ` +
    `stays visible with no hand: ${ok(R.frozenVisible, 'freeze visible')}; after Follow, no hand for 0.4 s -> hidden, "Tracking lost": ${ok(R.lostHides, 'lost')}.`);
  const P = R.palm;
  L.push(`Left-palm menu: shown palm up ${ok(P.shownPalmUp, 'palm up')}; no press at 6 cm ${ok(P.noPressAt6cm, 'palm hover')}; ` +
    `fingertip touch presses Freeze ${ok(P.pressToggles, 'palm press')}; holding does not repeat ${ok(P.holdDoesNotRepeat, 'palm repeat')}; ` +
    `hidden palm down ${ok(P.hiddenPalmDown, 'palm down')}; hidden without a left hand ${ok(P.hiddenNoHand, 'no left hand')}.`);
  L.push(`Shaders (outline skin, ghost skin, 3 landmarks, forearm fade), rendered: WebGL errors ${R.glErrors.length}: ${ok(!R.glErrors.length, 'shaders')}` +
    (R.glErrors.length ? ' – ' + R.glErrors[0] : '') + `. Stop restores layers, clip and materials: ${ok(R.restored, 'restore')}.\n`);
  const M = R.landmarks;
  L.push(`Landmarks: missing structures: ${M.missing.length ? M.missing.join(', ') : 'none'} (${ok(!M.missing.length, 'landmarks missing')}).\n`);
  for (const g of M.groups) L.push(`- ${g.name}: ` + g.items.map((x) => x.label + (x.part ? ' (part)' : '') +
    (x.toFR_mm !== undefined ? `, ${f1(x.toFR_mm)} mm from the flexor retinaculum` : '') +
    (x.dotDepth_mm !== undefined && x.dotDepth_mm !== null ? `, palm dot ${f1(x.dotDepth_mm)} mm above the pulley centre` : '')).join('; '));
  const C = M.checks.compartment;
  if (C) L.push(`- Retinaculum over APL + EPB (${C.cables.join(', ')}): ${C.vertices} of ${C.of} vertices within 6 mm of the tendons` +
    (C.vertices ? `, coloured capsule ${f1(C.length_mm)} mm long, radius ${f1(C.radius_mm)} mm.` : ': none, whole retinaculum coloured.'));
}
