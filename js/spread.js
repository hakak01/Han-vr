// Overlay mode (Phase H2, docs/OVERLAY.md item 7): soft-tissue updates for the SHOWN layers only, spread over frames.
// A cycle takes a snapshot of the pose (bone matrices), then runs small jobs (one cable, the nerve trees, the muscle
// sums, one tissue mesh) until the frame's time budget is used. Bones move every frame (GPU skinning carries the
// tissue with them); the tissue offsets are at most one cycle old. A still pose (Freeze) -> the cycle ends and stops.
// Normal (non-overlay) mode does not use this file: move.js runs Cables.update + TissueMove.update as before.
export const BUDGET = 3;                 // ms of tissue work per frame (desktop and Quest alike: Quest just needs more frames)

export class Spread {
  constructor(move) {
    this.mv = move; this.C = move.cables; this.TM = move.tissue;
    this.jobs = []; this.i = 0; this.ver = -1; this.force = false; this.frames = 0;
    this.stats = { cycles: 0, framesPerCycle: 0, jobs: 0 };
  }
  // tissue meshes of the shown structures + every cable they ride on (members of common sheets, whole nerve trees)
  plan(visible) {
    const C = this.C, items = this.TM.items.filter((it) => visible(it.s)), need = new Set();
    for (const it of items) for (const c of it.cabs) need.add(c);
    for (const c of [...need]) if (c.common) for (const m of c.members) need.add(C.byId.get(m));
    const trees = C.trees.trees.filter((T) => T.mem.some((c) => need.has(c)));
    for (const T of trees) for (const c of T.mem) need.add(c);
    return { items, cables: C.order.filter((c) => need.has(c)), trees };
  }
  start(visible) {
    const mv = this.mv, C = this.C, TM = this.TM, list = mv.mats.map((m) => m.clone()), pose = { ...mv.pose }, P = this.plan(visible);
    const jobs = [() => C.begin(list, pose)];
    for (const c of P.cables) jobs.push(() => { C.cable(c); c.fresh = true; });
    if (P.trees.length) jobs.push(() => C.solveTrees(P.trees));
    jobs.push(() => C.sumMuscles());
    for (const it of P.items) jobs.push(() => TM.update(list, pose, [it]));
    this.jobs = jobs; this.i = 0; this.frames = 0; this.ver = mv.version; this.force = false;
    this.stats.cycles++; this.stats.jobs = jobs.length;
  }
  get busy() { return this.i < this.jobs.length; }
  // run jobs until 'budget' ms are used (Infinity: finish the cycle now). Returns the ms spent.
  step(visible, budget = BUDGET) {
    const t0 = performance.now();
    if (!this.busy) { if (this.mv.version === this.ver && !this.force) return 0; this.start(visible); }
    this.frames++;
    while (this.busy) { this.jobs[this.i++](); if (performance.now() - t0 >= budget) break; }
    if (!this.busy) this.stats.framesPerCycle = this.frames;
    return performance.now() - t0;
  }
  refresh() { this.force = true; this.i = this.jobs.length; }   // shown layers changed: new plan at the next step
}
