// Three quarters outside the old town, each laid out after one of the Maple Ink v3 paintovers: a market square round a
// well, a market street with a horse and cart, and a festival by night. They stand on open ground the town never used:
// the square beside the canal south of the bridge, the street to the north-east, the festival before a chapel and a
// gate to the south-west. Each is its own set of meshes, so it costs nothing while nobody is looking at it.
//
// Places are written in the paintover's own pixels (1400 x 787, `px`): that is the way to compare the two. `at` turns a
// pixel into metres on the ground, seen by the camera the quarter is meant for.
import { Rng } from '../core/rng.js';
import { TOWN } from '../render/palette.js';
import { add, cmul, lerp3, mpoint, trs, euler, mmul, IDENT, DEG } from './meshbuilder.js';
import { CANAL_HALF } from './plan.js';
import * as Props from './props.js';
import { buildHouse, lantern } from './houses.js';
import { buildStall } from './stalls.js';
import { buildBridge } from './ground.js';
import { keepTower } from './keep.js';
import { chapel, marketHall, guardhouse, windmill, townGate, watermill, dock, wagon, handCart, fence, pen, lampPost } from './landmarks.js';

const S = 0.0262, SZ = S / 0.68;      // metres a pixel across, and up the picture (the camera looks down about 43 degrees)
const CREAM = [0.86, 0.78, 0.62], BURGUNDY = [0.56, 0.25, 0.24], RUST = [0.72, 0.36, 0.27], BLUE = [0.42, 0.53, 0.58], GREEN = [0.55, 0.6, 0.36], LINEN = [0.85, 0.77, 0.62], TEAL = [0.34, 0.48, 0.48], OLIVE = [0.52, 0.53, 0.42];
const WOOD = [0.72, 0.55, 0.39], DARK = [0.46, 0.35, 0.26], IRON = [0.2, 0.19, 0.19];
/** How each quarter is looked at: the camera's distance; `turn` is the quarter's own heading. */
export const VIEW_DIST = 58;

// ---------- goods ----------
function basket(w, p, s, kind, rng) {
  const th = w.B('wicker'), pl = w.B('plain'); th.color = [0.86, 0.66, 0.42]; th.lathe(p, [[0.24 * s, 0], [0.33 * s, 0.3 * s], [0.35 * s, 0.34 * s], [0.28 * s, 0.3 * s]], 10);
  const C = { apples: [[0.75, 0.2, 0.12], [0.84, 0.42, 0.16]], cabbage: [[0.5, 0.62, 0.3], [0.62, 0.7, 0.4]], onions: [[0.82, 0.6, 0.34], [0.72, 0.46, 0.28]], bread: [[0.8, 0.55, 0.3], [0.72, 0.46, 0.24]] }[kind], r = kind === 'cabbage' ? 0.13 : 0.075;
  for (let i = 0; i < (kind === 'cabbage' ? 4 : 9); i++) { const a = i * 2.4, q = Math.sqrt(i / 9) * 0.24; pl.color = rng.jitter(C[i % 2], 0.05); pl.blob(add(p, [Math.cos(a) * q * s, 0.34 * s + (i < 3 ? 0.06 : 0), Math.sin(a) * q * s]), [r * s, r * s, r * s], i, 0.12, 4, 7); }
}
function heap(w, kind, x0, x1, y, z, rng) {
  const pl = w.B('plain'), n = Math.max(1, Math.round((x1 - x0) / 0.27));
  for (let i = 0; i < n; i++) for (const k of [0, 1]) {
    const x = x0 + (i + 0.5) * (x1 - x0) / n, p = [x + rng.range(-0.03, 0.03), y, z + k * 0.3 - 0.1];
    if (kind === 'bread') { pl.color = rng.jitter([0.82, 0.54, 0.28], 0.05); pl.blob(add(p, [0, 0.05, 0]), [0.13, 0.075, 0.1], i + k, 0.06, 4, 8); }
    else if (kind === 'cheese') { pl.color = rng.jitter([0.93, 0.74, 0.34], 0.03); pl.cylinder(p, 0.125, 0.11, 10); if (i % 2) pl.cylinder(add(p, [0, 0.115, 0]), 0.115, 0.1, 10); }
    else if (kind === 'jugs') { pl.color = rng.jitter([0.62, 0.36, 0.24], 0.06); Props.pot(pl, p, 0.1, 0.28, (i + k) % 3); }
    else if (kind === 'fruit') { for (let j = 0; j < 4; j++) { pl.color = rng.jitter(j % 2 ? [0.78, 0.24, 0.14] : [0.86, 0.5, 0.18], 0.05); pl.blob(add(p, [(j % 2) * 0.12 - 0.06, 0.05, (j >> 1) * 0.12 - 0.06]), [0.065, 0.065, 0.065], j, 0.05, 3, 6); } }
    else if (kind === 'greens') { pl.color = rng.jitter([0.5, 0.62, 0.3], 0.06); pl.blob(add(p, [0, 0.07, 0]), [0.13, 0.11, 0.13], i + k, 0.2, 4, 7); }
    else if (kind === 'cloth') { const cl = w.B('cloth'); cl.color = rng.jitter(rng.pick([0.55, 0.2, 0.22], [0.3, 0.46, 0.46], [0.8, 0.7, 0.5], [0.36, 0.4, 0.28]), 0.04); cl.box(add(p, [0, 0.06, 0]), [0.24, 0.13, 0.26]); }
    else if (kind === 'meat') { pl.color = rng.jitter([0.62, 0.26, 0.2], 0.05); pl.blob(add(p, [0, 0.05, 0]), [0.12, 0.06, 0.08], i + k, 0.1, 4, 7); }
  }
}
/** A lean-to awning on poles over an open counter, as in the paintovers. Front is +z; the keeper stands at z = -0.2. */
function awning(w, rng, o) {
  const cw = o.w || 3.2, hw = cw * 0.5, pk = w.B('planks'), cl = w.B('clothsway'), top = 0.92, n = o.plain ? 6 : Math.round(cw / 0.3);
  pk.color = WOOD; pk.box([0, top - 0.04, 0.78], [cw, 0.08, 0.98], 1, 1, true); pk.color = cmul(WOOD, 0.82); pk.box([0, 0.5, 1.2], [cw - 0.1, 0.76, 0.05]);
  pk.color = DARK; for (let x = -hw + 0.2; x < hw; x += 0.5) pk.box([x, 0.5, 1.235], [0.05, 0.78, 0.03]); for (const s of [-1, 1]) pk.box([s * (hw - 0.05), 0.46, 0.78], [0.08, 0.9, 0.9]);
  const F = [2.2, 0.12], K = [3.05, -1.85], X = hw + 0.15;
  for (const s of [-1, 1]) { pk.rod([s * X, 0, F[1] - 0.05], [s * X, F[0] + 0.1, F[1] - 0.05], 0.05, 6); pk.rod([s * X, 0, K[1] + 0.05], [s * X, K[0] + 0.1, K[1] + 0.05], 0.055, 6); pk.beam([s * X, F[0], F[1]], [s * X, K[0], K[1]], 0.06, 0.06); }
  // the cloth sags a little between its edges, and its front hem hangs loose
  cl.sway = [0, rng.value];
  const P = (u, v) => [X * (1 - 2 * u), K[0] + (F[0] - K[0]) * v - Math.sin(v * Math.PI) * 0.14 - Math.sin(u * Math.PI) * 0.05, K[1] + (F[1] - K[1]) * v];
  for (let i = 0; i < n; i++) for (let j = 0, tone = 1; j < 3; j++) {
    const a = i / n, b = (i + 1) / n, c = j / 3, d = (j + 1) / 3; { const t = rng.range(0.95, 1.03); if (!j) tone = t; } cl.color = cmul(o.plain ? o.cloth : i % 2 ? CREAM : o.cloth, tone);
    cl.quadUV(P(a, c), P(b, c), P(b, d), P(a, d), [a, c], [b, c], [b, d], [a, d], 0.04 + c * 0.1, 0.04 + d * 0.1);
  }
  for (let i = 0; i < n; i++) { const a = P(i / n, 1), b = P((i + 1) / n, 1); cl.color = cmul(o.plain ? o.cloth : i % 2 ? CREAM : o.cloth, 0.9); cl.quadUV(a, b, add(b, [0, -0.2, 0]), add(a, [0, -0.2, 0]), [0, 0], [1, 0], [1, 1], [0, 1], 0.14, 0.5); }
  cl.sway = [0, 0];
  const g = o.goods, part = (cw - 0.2) / g.length; g.forEach((k, i) => heap(w, k, -hw + 0.1 + i * part, -hw + 0.05 + (i + 1) * part, top, 0.78, rng));
  // what stands round it on the ground
  const side = [[-hw - 0.55, 1.15], [hw + 0.55, 1.1], [-hw - 0.5, 0.35], [hw + 0.5, 0.3], [-hw * 0.45, 1.75], [hw * 0.55, 1.72], [-hw - 1.15, 0.9], [hw + 1.1, 0.8], [-hw - 1.0, 1.75], [hw + 0.95, 1.7]];
  (o.around || ['apples', 'barrel', 'cabbage', 'crate']).forEach((k, i) => { const q = side[i], p = [q[0], 0, q[1]]; if (k === 'barrel') Props.barrel(w, p, 0.85); else if (k === 'crate') { Props.crate(w, p, 0.55, rng.range(-15, 15)); basket(w, add(p, [0, 0.55, 0]), 0.7, 'cabbage', rng); } else if (k === 'sack') { Props.sack(w, p, 0.95, i); Props.sack(w, add(p, [0.35, 0, 0.3]), 0.85, i + 3); } else if (k) basket(w, p, 1, k, rng); });
}
/** By night: two lanterns under the front beam, and a rail of sausages, herbs and ladles between them. */
function stallLights(w, cw, rng) {
  const mt = w.B('metal'), gl = w.B('glow'), pl = w.B('plain'), y = 2.18;
  mt.color = IRON; mt.rod([-cw * 0.5, y, 0.02], [cw * 0.5, y, 0.02], 0.02, 4);
  for (const s of [-1, 1]) { const x = s * cw * 0.34; mt.color = IRON; mt.rod([x, y, 0.02], [x, y - 0.16, 0.02], 0.012, 3); mt.box([x, y - 0.17, 0.02], [0.17, 0.03, 0.17]); mt.box([x, y - 0.43, 0.02], [0.17, 0.03, 0.17]); gl.color = [1, 0.66, 0.34]; gl.box([x, y - 0.3, 0.02], [0.12, 0.22, 0.12]); }
  for (let i = 0; i < 7; i++) { const x = (i - 3) * cw * 0.085, l = rng.range(0.18, 0.34); pl.color = rng.jitter(rng.pick([0.5, 0.2, 0.15], [0.42, 0.44, 0.24], [0.62, 0.42, 0.26]), 0.04); pl.blob([x, y - 0.05 - l * 0.5, 0.02], [0.045, l * 0.5, 0.045], i, 0.1, 4, 6); }
}
/** A straw mat with a few things for sale on it. */
function mat(w, kinds, rng) { const th = w.B('cloth'); th.color = [0.74, 0.64, 0.47]; th.box([0, 0.02, 0], [1.9, 0.03, 1.2]); kinds.forEach((k, i) => (k === 'jugs' || k === 'cloth' || k === 'bread' ? heap(w, k, -0.8 + i * 0.85, -0.1 + i * 0.85, 0.035, 0, rng) : basket(w, [-0.5 + i * 0.85, 0.03, 0], 0.8, k, rng))); }

/** A string of small lanterns from a to b, hanging by `sag`. */
function lightString(w, a, b, sag, feat = null) {
  const pl = w.B('plain'), gl = w.B('glow'), L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(L / 0.85), P = u => add(lerp3(a, b, u), [0, -4 * sag * u * (1 - u), 0]);
  pl.color = [0.2, 0.16, 0.13];
  for (let i = 0; i < n * 2; i++) pl.rod(P(i / (n * 2)), P((i + 1) / (n * 2)), 0.014, 3);
  for (let i = 1; i < n; i++) { const p = P(i / n); pl.rod(p, add(p, [0, -0.1, 0]), 0.03, 4); gl.color = [1, 0.6, 0.3]; gl.blob(add(p, [0, -0.19, 0]), [0.085, 0.11, 0.085], i, 0, 5, 7); }
  if (feat) feat.lamp(mpoint(w.pending, add(P(0.5), [0, -0.4, 0])), 8, false, 'string');
}
/** The festival stage: a plank platform with steps, a canopy on four poles hung with lights, and a red rug. Front is +z. */
function stage(w, rng, feat) {
  const pk = w.B('planks'), cl = w.B('clothsway'), rug = w.B('cloth'), HX = 3.3, HZ = 2.3, H = 0.75;
  for (let i = 0; i < 16; i++) { pk.color = rng.jitter([0.74, 0.55, 0.38], 0.04); pk.box([-HX + (i + 0.5) * HX / 8, H - 0.04, 0], [HX / 8 - 0.02, 0.08, HZ * 2], 1, 1, true); }
  pk.color = cmul(WOOD, 0.75); for (const s of [-1, 1]) { pk.box([0, H * 0.5 - 0.05, s * (HZ - 0.06)], [HX * 2 - 0.1, H - 0.1, 0.06]); pk.box([s * (HX - 0.06), H * 0.5 - 0.05, 0], [0.06, H - 0.1, HZ * 2 - 0.1]); }
  pk.color = DARK; for (let x = -HX + 0.1; x <= HX; x += 0.8) pk.box([x, H * 0.5 - 0.02, HZ], [0.1, H, 0.07]);
  pk.color = WOOD; for (let i = 0; i < 3; i++) pk.box([-1.3, H * (0.75 - i * 0.25) - 0.03, HZ + 0.18 + i * 0.3], [1.5, 0.07, 0.34], 1, 1, true); pk.color = DARK; for (const s of [-1, 1]) pk.beam([-1.3 + s * 0.76, H - 0.05, HZ], [-1.3 + s * 0.76, 0, HZ + 1.05], 0.07, 0.16);
  rug.color = [0.6, 0.17, 0.15]; rug.box([0.1, H + 0.012, 0.1], [4.2, 0.02, 2.8]); rug.color = [0.82, 0.62, 0.38]; for (const s of [-1, 1]) { rug.box([0.1, H + 0.016, 0.1 + s * 1.22], [3.9, 0.02, 0.09]); rug.box([0.1 + s * 1.92, H + 0.016, 0.1], [0.09, 0.02, 2.5]); } rug.color = [0.36, 0.14, 0.14]; rug.pushAt([0.1, H + 0.018, 0.1], 45); rug.box([0, 0, 0], [1.1, 0.02, 1.1]); rug.pop();
  // canopy: high behind, low in front of the players so they are seen under it
  const F = [3.7, 0.1], K = [4.5, -2.6], X = HX + 0.1, P = (u, v) => [X * (1 - 2 * u), K[0] + (F[0] - K[0]) * v - Math.sin(v * Math.PI) * 0.22 - Math.sin(u * Math.PI) * 0.16, K[1] + (F[1] - K[1]) * v];
  pk.color = DARK; for (const s of [-1, 1]) { pk.rod([s * X, 0, F[1]], [s * X, F[0] + 0.25, F[1]], 0.065, 6); pk.rod([s * X, 0, K[1]], [s * X, K[0] + 0.2, K[1]], 0.065, 6); }
  cl.sway = [0, rng.value];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { const a = i / 8, b = (i + 1) / 8, c = j / 4, d = (j + 1) / 4; cl.color = cmul([0.6, 0.15, 0.15], rng.range(0.95, 1.04)); cl.quadUV(P(a, c), P(b, c), P(b, d), P(a, d), [a, c], [b, c], [b, d], [a, d], 0.04 + c * 0.1, 0.04 + d * 0.1); }
  for (let i = 0; i < 12; i++) { const a = P(i / 12, 1), b = P((i + 1) / 12, 1); cl.color = i % 2 ? [0.82, 0.64, 0.36] : [0.52, 0.12, 0.13]; cl.quadUV(a, b, add(b, [0, -0.28, 0]), add(a, [0, -0.28, 0]), [0, 0], [1, 0], [1, 1], [0, 1], 0.14, 0.5); }
  cl.sway = [0, 0];
  lightString(w, [-X, F[0] + 0.1, F[1] + 0.06], [X, F[0] + 0.1, F[1] + 0.06], 0.3, feat); for (const s of [-1, 1]) lightString(w, [s * X, F[0] + 0.1, F[1]], [s * X, K[0] + 0.1, K[1]], 0.2);
  Props.stool(w, [1.5, H, -1.0], 0.46); Props.stool(w, [2.3, H, -0.3], 0.46);
  const pl = w.B('plain'); pl.color = [0.6, 0.38, 0.24]; pl.cylinder([2.25, H, 0.55], 0.24, 0.42, 12); pl.color = [0.9, 0.84, 0.7]; pl.cylinder([2.25, H + 0.42, 0.55], 0.25, 0.03, 12);   // a drum
  const m = w.pending; feat.lamp(mpoint(m, [0, 3.2, 0.9]), 11, true, 'stage'); feat.lamp(mpoint(m, [1.8, 2.6, -1.2]), 7, true, 'stage');
}

// ---------- laying out ----------
/** Helper that builds in one quarter's frame. `turn`: degrees the quarter is turned; the camera looks along turn + 180. */
class Site {
  constructor(w, plan, feat, Lot, o) {
    Object.assign(this, { w, plan, feat, Lot }, o); this.m = trs([o.x, 0, o.z], euler(0, o.turn, 0)); this.rng = new Rng(o.seed); this.lots = []; this.bands = []; this.seed0 = o.seed * 100;
    /** Stand-in for the plan handed to landmark builders, so their guards and horses come to this quarter. */
    this.guards = []; this.horses = []; this.local = { keep: { guardPosts: this.guards }, horseSpots: this.horses, addCircle: (...a) => plan.addCircle(...a), addBox: (...a) => plan.addBox(...a), canalX: z => plan.canalX(z) };
  }
  at(px, py) { return [(px - 700) * S, (py - 400) * SZ]; }
  world(l) { const q = mpoint(this.m, [l[0], 0, l[1]]); return [q[0], q[2]]; }
  /** Draw at a pixel, turned `yaw` in the picture's frame (0 faces the viewer, 45 down to the right, -45 down to the left). */
  put(px, py, yaw, fn, r = 0) { const l = this.at(px, py); this.w.place(mmul(this.m, trs([l[0], 0, l[1]], euler(0, yaw, 0)))); fn(this.w); this.w.place(IDENT); if (r) { const q = this.world(l); this.plan.addCircle(q[0], q[1], r, 'prop'); } }
  lot(px, py, yaw, w, d, o) { const lot = new this.Lot({ pos: this.world(this.at(px, py)), yawDeg: yaw + this.turn, w, d, storeys: 2, kind: 'home', seed: this.seed0 + this.lots.length * 7 + 3, ...o }); this.lots.push(lot); this.plan.addBox(lot.pos[0], lot.pos[1], lot.yawDeg, w * 0.5 + 0.1, d * 0.5 + 0.1, 'house'); return lot; }
  house(px, py, yaw, w, d, o = {}) { const l = this.lot(px, py, yaw, w, d, o); buildHouse(this.w, l, this.feat); this.w.place(IDENT); return l; }
  stall(px, py, yaw, o) { this.put(px, py, yaw, w => { awning(w, this.rng, o); if (o.lamp) { stallLights(w, o.w || 3.2, this.rng); this.feat.lamp(mpoint(w.pending, [0, 1.9, 0.9]), 8, true, 'stall'); } }); const q = this.world(this.at(px, py)), yw = (yaw + this.turn) * DEG; this.plan.addBox(q[0] + Math.sin(yw) * 0.75, q[1] + Math.cos(yw) * 0.75, yaw + this.turn, (o.w || 3.2) * 0.5 + 0.2, 0.55, 'stall'); }
  /** The stall from Muse's own sheet, with its gabled, scalloped canopy. */
  gabled(px, py, yaw, trade) { buildStall(this.w, { pos: this.world(this.at(px, py)), yawDeg: yaw + this.turn, trade }, this.feat, new Rng(trade * 91 + 5)); this.w.place(IDENT); const q = this.world(this.at(px, py)); this.plan.addBox(q[0], q[1], yaw + this.turn, 1.6, 0.8, 'stall'); }
  tree(px, py, size, kind = 0) { this.put(px, py, 0, w => Props.tree(w, [0, 0, 0], this.rng, size, kind), 0.45); }
  bush(px, py, s) { this.put(px, py, 0, w => Props.bush(w, [0, 0, 0], this.rng, s)); }
  /** Trodden ground between pixels, `half` metres to each side; cobbled 0..1. */
  path(half, cobbled, ...p) { for (let i = 0; i + 3 < p.length; i += 2) this.bands.push({ a: this.world(this.at(p[i], p[i + 1])), b: this.world(this.at(p[i + 2], p[i + 3])), half, cobbled }); }
  strings(list) { for (const [ax, ay, ah, bx, by, bh, sag] of list) { const a = this.at(ax, ay), b = this.at(bx, by); this.w.place(this.m); lightString(this.w, [a[0], ah, a[1]], [b[0], bh, b[1]], sag, this.feat); this.w.place(IDENT); } }
  iron(px, py, h) { this.put(px, py, 0, w => lampPost(w, h, this.feat), 0.2); }
}

// A. The market square: a well, awnings, hand carts, and a road away over a stone bridge to a keep tower.
function square(s) {
  const { w, rng, plan, feat } = s;
  s.path(5.6, 0.45, 340, 590, 960, 600); s.path(4.6, 0.4, 470, 470, 760, 400, 930, 380); s.path(3.4, 0.6, 840, 400, 1030, 260, 1420, 20); s.path(3.2, 0.5, 760, 330, 560, -60); s.path(3.4, 0.5, 900, 560, 1150, 620, 1560, 900); s.path(3, 0.2, 330, 560, 250, 360); s.path(3, 0.4, 560, 700, 560, 1100);
  s.house(95, 175, 45, 9, 7, { kind: 'shop', roof: 'slate', paint: BURGUNDY }); s.house(20, 520, 45, 10, 7, { roof: 'slate' });
  s.house(470, 905, 45, 8, 7, { roof: 'slate' }); s.house(1130, 800, 225, 10, 7.5, { roof: 'slate' });
  s.house(735, 45, -45, 7.5, 6, { roof: 'clay', storeys: 1 }); s.house(1290, 445, -45, 7.5, 6, { roof: 'clay' });
  s.stall(215, 590, 40, { cloth: BURGUNDY, goods: ['bread', 'cheese', 'jugs'], around: ['cabbage', 'apples', 'barrel', 'crate', 'barrel', 'apples'] });
  s.stall(495, 625, 40, { cloth: BURGUNDY, goods: ['bread', 'cheese', 'jugs'], around: ['barrel', 'apples', 'crate', 'barrel', 'cabbage'] });
  s.stall(660, 505, 30, { cloth: BLUE, goods: ['fruit', 'greens', 'fruit'], around: ['apples', 'onions', 'barrel', 'apples', 'cabbage'] });
  s.stall(690, 335, 30, { cloth: RUST, goods: ['greens', 'fruit', 'jugs'], around: ['cabbage', 'barrel', 'apples', 'crate'] });
  s.stall(500, 270, 15, { cloth: GREEN, plain: true, goods: ['greens', 'fruit'], around: ['cabbage', 'barrel', 'sack', 'onions'] });
  s.gabled(985, 255, -30, 0);
  s.put(430, 430, 20, x => Props.well(x, [0, 0, 0]), 1.25);
  s.put(850, 415, 70, x => handCart(x, [0, 0, 0], 0, rng), 1.2); s.put(615, 655, 130, x => handCart(x, [0, 0, 0], 0, rng), 1.2);
  s.put(965, 515, 20, x => Props.bench(x, [0, 0, 0], 0, 1.8), 0.7); s.put(725, 575, 25, x => mat(x, ['jugs', 'cloth'], rng)); s.put(870, 505, 20, x => mat(x, ['cabbage', 'bread'], rng)); s.put(618, 385, 10, x => mat(x, ['cabbage', 'onions'], rng));
  s.put(790, 305, 0, x => Props.barrel(x, [0, 0, 0], 1), 0.5); s.put(225, 760, 20, x => { Props.table(x, [0, 0, 0], 0, 1.7, 0.9, 0.75); basket(x, [0.3, 0.75, 0], 0.6, 'cabbage', rng); }, 0.9);
  for (const [x, y, z] of [[130, 745, 0.9], [300, 740, 0.7], [610, 225, 0.8], [575, 205, 0.9], [380, 205, 0.8], [1090, 330, 0.5]]) s.bush(x, y, z);
  s.tree(470, 95, 1.25); s.tree(380, 160, 0.75); s.tree(1010, 60, 1.1); s.tree(300, 20, 1.2, 2);
  s.w.place(s.m); { const q = (x, y) => { const l = s.at(x, y); return [l[0], 0, l[1]]; }; fence(w, q(560, 175), q(660, 215), 'wattle'); fence(w, q(170, 800), q(330, 760), 'wattle'); } s.w.place(IDENT);
  // on the canal: the bridge the road crosses, a mill upstream, a landing stage downstream, and a tower of the old keep
  const bz = s.z - 3; plan._bridges.push(bz); buildBridge(w, plan, bz); feat.poi([plan.canalX(bz), 1.8, bz], 'bridge');
  watermill(w, plan, feat, rng, s.z + 20, true); dock(w, plan, feat, rng, s.z - 23);
  keepTower(w, [plan.canalX(bz) - CANAL_HALF - 9, 0, bz + 9], 90, rng); plan.addCircle(plan.canalX(bz) - CANAL_HALF - 9, bz + 9, 4.9, 'tower');
  s.cast = [
    ['baker', 1, 'adult', 215, 585, 40, 'keeper'], ['baker', 0, 'adult', 495, 620, 40, 'keeper'], ['goodwife', 0, 'adult', 655, 500, 30, 'keeper'], ['merchant', 1, 'adult', 690, 330, 30, 'keeper'], ['farmer', 1, 'adult', 500, 265, 15, 'keeper'], ['maid', 0, 'youth', 988, 223, -30, 'keeper'],
    ['goodwife', 0, 'adult', 350, 465, 90, 'wait', 'basket'], ['goodwife', 0, 'elder', 522, 405, 200, 'wait', 'staff'], ['villager', 1, 'adult', 563, 485, 210, 'browse'], ['goodwife', 0, 'adult', 772, 540, -110, 'browse', 'basket'], ['farmer', 1, 'adult', 890, 440, -60, 'chat'], ['merchant', 1, 'adult', 920, 425, 70, 'chat'], ['villager', 1, 'elder', 958, 420, -80, 'chat'],
    ['lady', 0, 'adult', 1040, 415, 20, 'chat', 'book'], ['lord', 1, 'adult', 1075, 395, -70, 'chat'], ['townguard', 1, 'adult', 1035, 300, 40, 'guard', 'spear'], ['child', 1, 'child', 300, 300, 60, 'chat', 'toyhorse'], ['child', 1, 'child', 298, 365, 130, 'chat'], ['maid', 0, 'adult', 338, 345, -80, 'chat'], ['villager', 1, 'adult', 885, 495, 30, 'keeper'], ['priest', 1, 'elder', 1130, 555, -60, 'chat', 'staff'], ['tunic', 1, 'adult', 1095, 530, 90, 'chat'], ['archer', 1, 'adult', 1175, 250, -45, 'guard', 'bow'],
    ['goodwife', 0, 'adult', 820, 690, 60, 'chat', 'basket'], ['farmer', 1, 'adult', 765, 672, 60, 'chat'], ['maid', 0, 'adult', 905, 245, 30, 'browse', 'basket'], ['tunic', 1, 'adult', 775, 205, 90, 'chat'], ['goodwife', 0, 'youth', 812, 188, 0, 'chat'], ['villager', 1, 'adult', 590, 590, 210, 'browse'], ['baker', 0, 'adult', 640, 455, 60, 'wait', 'basket'], ['child', 0, 'child', 795, 712, 0, 'chat'],
  ];
  s.walks = [
    ['goodwife', 0, 'adult', [805, 665, 620, 560, 560, 560, 420, 520, 560, 560, 900, 620], 'basket'], ['tunic', 1, 'adult', [745, 655, 930, 580, 1160, 620, 930, 580]], ['child', 1, 'child', [712, 670, 900, 600, 1120, 630, 900, 600]],
    ['maid', 0, 'adult', [830, 260, 900, 380, 1010, 470, 900, 380], 'basket'], ['tunic', 1, 'youth', [910, 335, 830, 250, 740, 200, 830, 250], 'bucket'], ['villager', 1, 'adult', [1000, 560, 1050, 360, 1160, 200, 1050, 360], 'bundle'], ['lady', 0, 'adult', [1195, 632, 980, 590, 800, 600, 980, 590]], ['farmer', 1, 'adult', [600, 430, 790, 430, 820, 360, 790, 430], 'pitchfork'],
  ];
}

// B. The market street: awnings along a garden wall, a horse and cart coming down the middle.
function street(s) {
  const { w, rng, plan, feat } = s;
  s.path(4, 0.1, 600, 590, 560, 760, 590, 980, 700, 1180, 1050, 1230, 1560, 1130, 1660, 700, 1560, 300, 1290, 120); s.path(5.2, 0.2, 420, 700, 780, 430, 1060, 220, 1420, -40); s.path(4, 0.15, 780, 430, 1010, 520, 1250, 700); s.path(3, 0.2, 1060, 220, 1300, 330);
  s.house(85, 360, 45, 9.5, 7.5, { kind: 'shop', roof: 'slate', paint: BURGUNDY }); s.house(895, 30, 45, 6.8, 6, { storeys: 1, roof: 'clay' });
  s.house(1415, 335, -45, 9, 7.5, { kind: 'shop', stone: true, roof: 'slate', storeys: 3, paint: TOWN.burgundy });
  s.house(150, 985, 135, 12, 7.5, { roof: 'slate' }); s.house(1180, 905, 200, 11, 7.5, { kind: 'stable', roof: 'slate' });
  s.stall(325, 470, 45, { cloth: BURGUNDY, goods: ['bread', 'cheese', 'jugs'], around: ['cabbage', 'apples', 'crate', 'sack', 'barrel', 'apples'] });
  s.stall(480, 375, 45, { cloth: LINEN, plain: true, goods: ['cloth', 'cloth'], around: ['sack', 'onions', 'barrel'] });
  s.stall(635, 280, 45, { cloth: BURGUNDY, goods: ['bread', 'cheese', 'fruit'], around: ['cabbage', 'sack', 'barrel', 'apples'] });
  s.stall(785, 185, 45, { cloth: LINEN, plain: true, goods: ['fruit', 'jugs'], around: ['onions', 'apples', 'sack', 'barrel'] });
  s.gabled(1085, 60, 20, 5); s.stall(1165, 440, -45, { cloth: TEAL, plain: true, goods: ['greens', 'fruit'], around: ['apples', 'sack', 'barrel', 'cabbage'] }); s.stall(1400, 610, -45, { cloth: LINEN, plain: true, goods: ['greens', 'jugs'], around: ['apples', 'crate', 'barrel'] });
  s.put(530, 490, 30, x => mat(x, ['jugs', 'bread'], rng)); s.put(425, 565, 35, x => mat(x, ['bread'], rng)); s.put(815, 310, 35, x => mat(x, ['jugs', 'onions'], rng)); s.put(375, 535, 45, x => Props.stool(x, [0, 0, 0]));
  s.w.place(s.m); { const st = w.B('stone'), q = (x, y) => { const l = s.at(x, y); return [l[0], 0, l[1]]; }; for (const [a, b] of [[q(390, 262), q(790, 20)], [q(400, 190), q(660, -20)]]) { const d = [b[0] - a[0], 0, b[2] - a[2]], L = Math.hypot(d[0], d[2]), yaw = Math.atan2(d[0], d[2]) / DEG; st.pushAt(lerp3(a, b, 0.5), yaw); st.color = cmul(TOWN.stone, 0.96); st.box([0, 0.6, 0], [0.5, 1.2, L]); st.color = TOWN.quoin; st.box([0, 1.25, 0], [0.62, 0.14, L + 0.1]); st.pop(); const c = lerp3(a, b, 0.5), g = s.world([c[0], c[2]]); plan.addBox(g[0], g[1], yaw + s.turn, 0.3, L * 0.5, 'wall'); } } s.w.place(IDENT);
  for (const [x, y, z] of [[540, 130, 0.9], [590, 100, 0.8], [700, 60, 0.9], [420, 300, 0.7], [760, 130, 0.7]]) s.bush(x, y, z);
  s.tree(340, 225, 1.1); s.tree(660, -10, 1.1); s.tree(60, 40, 1.2); s.tree(1255, 125, 0.95); s.tree(895, 700, 0.8); s.tree(200, -40, 1.1, 2); s.tree(470, -60, 1.2, 2);
  // behind: the smithy, the market hall, a windmill; the miller's paddock, and a covered wagon waiting by the stable
  s.house(1480, -60, 225, 9.5, 8, { kind: 'smith' });
  marketHall(w, s.lot(1010, -330, 0, 13.4, 8.4, { kind: 'landmark' }), feat, rng); windmill(w, s.lot(240, -420, 20, 9, 13, { kind: 'landmark' }), feat, rng);
  s.put(560, -330, 10, x => { pen(x, [0, 0, 0], 0, 4.5, 3.4, 'rail'); Props.haystack(x, [-2, 0, -1], 1.2, 3); Props.haystack(x, [1.8, 0, 0.4], 1, 8); Props.trough(x, [0, 0, 2.2], 0); });
  s.put(1420, 850, 30, x => wagon(x, [0, 0, 0], 0, rng), 2.3); s.put(1010, 130, 60, x => handCart(x, [0, 0, 0], 0, rng), 1.2);
  // the cart's round: down the street, past the stable and back behind the houses
  s.cartRoute = [[1060, 235], [900, 350], [745, 455], [600, 590], [560, 760], [590, 980], [700, 1180], [1050, 1230], [1560, 1130], [1690, 700], [1710, 330], [1600, 155], [1350, 155], [1265, 195]].map(p => s.world(s.at(...p)));
  s.cast = [
    ['baker', 1, 'adult', 325, 465, 45, 'keeper'], ['goodwife', 0, 'adult', 480, 370, 45, 'keeper'], ['baker', 0, 'adult', 635, 275, 45, 'keeper'], ['merchant', 1, 'adult', 785, 180, 45, 'keeper'], ['farmer', 1, 'adult', 1165, 435, -45, 'keeper'], ['maid', 0, 'adult', 1400, 605, -45, 'keeper'], ['tunic', 1, 'elder', 1090, 22, 20, 'keeper'],
    ['goodwife', 0, 'adult', 540, 440, 225, 'browse'], ['maid', 0, 'adult', 690, 360, 225, 'browse'], ['lady', 0, 'adult', 835, 265, 225, 'browse'], ['villager', 1, 'adult', 890, 240, 240, 'browse'], ['priest', 1, 'elder', 1125, 600, 20, 'wait', 'staff'], ['goodwife', 0, 'adult', 1120, 470, 130, 'browse', 'basket'], ['maid', 0, 'adult', 1220, 555, 60, 'chat'], ['goodwife', 0, 'youth', 1255, 580, -110, 'chat'], ['archer', 1, 'adult', 1295, 560, -90, 'chat', 'bow'],
    ['lord', 1, 'adult', 1020, 235, 200, 'chat'], ['lady', 0, 'adult', 960, 290, 60, 'chat'], ['pikeman', 1, 'adult', 1205, 345, -45, 'guard', 'pike'], ['crossbowman', 1, 'adult', 1300, 420, -45, 'guard', 'crossbow'], ['swordsman', 1, 'adult', 1180, 110, -30, 'guard', 'sword'], ['child', 1, 'child', 1180, 205, 200, 'chat', 'toyhorse'], ['smith', 1, 'adult', 1368, 56, 225, 'smith', 'hammer'], ['farmer', 1, 'adult', 1010, 800, 200, 'wait', 'pitchfork'],
  ];
  s.walks = [['goodwife', 0, 'adult', [985, 490, 1060, 400, 1130, 270, 1060, 400], 'basket'], ['villager', 1, 'adult', [880, 420, 1000, 320, 1170, 190, 1000, 320], 'staff'], ['tunic', 1, 'adult', [1060, 320, 960, 430, 860, 520, 960, 430]], ['maid', 0, 'adult', [1110, 210, 1230, 90, 1300, 20, 1230, 90], 'basket'], ['child', 1, 'child', [690, 560, 830, 540, 960, 560, 830, 540]], ['merchant', 1, 'adult', [1160, 240, 1060, 350, 1000, 560, 1060, 350], 'book']];
}

// C. The festival by night: strings of lanterns, tall iron lamps, and a crowd before a stage under a red canopy.
function festival(s) {
  const { w, rng, feat } = s;
  s.path(8.5, 0.75, 500, 520, 950, 600); s.path(7, 0.7, 640, 380, 900, 380); s.path(6, 0.7, 760, 760, 900, 760); s.path(3.2, 0.7, 760, 300, 745, -60, 760, -420); s.path(3.4, 0.6, 1100, 640, 1420, 420, 1700, 320); s.path(3.4, 0.6, 620, 700, 560, 1150);
  s.house(95, 310, 45, 10, 7.5, { kind: 'shop', roof: 'slate', paint: BURGUNDY }); s.house(520, 45, 45, 6.8, 6.5, { storeys: 1, roof: 'clay' }); s.house(1225, 95, -45, 15, 9, { kind: 'inn', storeys: 2, roof: 'slate' });
  s.house(150, 830, 90, 9.5, 8, { roof: 'slate' }); s.house(1310, 900, 200, 10, 7.5, { roof: 'slate' });
  s.stall(345, 365, 45, { cloth: BURGUNDY, goods: ['bread', 'cheese', 'jugs'], around: ['cabbage', 'apples', 'crate', 'barrel', 'barrel', 'apples', 'sack', 'crate', 'barrel', 'cabbage'], lamp: true });
  s.stall(610, 265, 30, { cloth: TEAL, plain: true, goods: ['bread', 'jugs', 'fruit'], around: ['cabbage', 'barrel', 'sack', 'crate', 'apples', 'onions', 'barrel', 'crate'], lamp: true }); s.stall(895, 195, -10, { cloth: OLIVE, plain: true, goods: ['bread', 'fruit'], around: ['barrel', 'apples', 'sack', 'crate', 'onions', 'cabbage', 'crate', 'barrel'], lamp: true });
  s.stall(1260, 385, -35, { cloth: [0.52, 0.13, 0.15], plain: true, goods: ['meat', 'bread', 'meat'], around: ['barrel', 'sack', 'barrel', 'apples', 'crate', 'onions'], lamp: true }); s.gabled(1440, 500, -45, 3);
  s.put(1000, 500, -28, x => stage(x, rng, feat)); { const q = s.world(s.at(1000, 500)); s.plan.addBox(q[0], q[1], -28 + s.turn, 3.4, 2.4, 'stage'); }
  s.put(810, 405, 60, x => handCart(x, [0, 0, 0], 0, rng), 1.2);
  for (const [x, y] of [[862, 528], [885, 545], [1100, 625]]) s.put(x, y, 0, k => Props.barrel(k, [0, 0, 0], 0.85), 0.5);
  s.iron(700, 560, 5.6); s.iron(1118, 690, 5.0); s.iron(430, 660, 4.6);
  s.strings([[250, 250, 4.6, 700, 560, 5.3, 1.1], [700, 560, 5.3, 870, 470, 4.0, 0.5], [700, 560, 5.3, 1190, 330, 4.6, 1.2], [392, 333, 2.35, 552, 287, 2.35, 0.3], [1118, 690, 4.9, 1315, 411, 2.35, 0.5], [700, 560, 5.3, 430, 660, 4.3, 0.8]]);
  s.tree(1010, 290, 0.8); s.tree(1290, 690, 0.85); s.tree(760, 40, 1.0); s.tree(350, 60, 1.1); s.tree(1560, 120, 1.1, 2); s.tree(-60, 560, 1.1, 2); for (const [x, y, z] of [[470, 235, 0.8], [680, 130, 0.9], [1080, 265, 0.6]]) s.bush(x, y, z);
  chapel(w, s.lot(1010, -210, -8, 10.4, 15.5, { kind: 'landmark' }), feat, rng); guardhouse(w, s.lot(1690, 130, -60, 8, 6.5, { kind: 'guard', stone: true, roof: 'slate' }), feat, rng, s.local);
  { const g = s.world(s.at(690, -560)); townGate(w, s.local, feat, rng, trs([g[0], 0, g[1]], euler(0, s.turn + 180, 0)), s.turn + 180); }
  { const q = s.world(s.at(1345, 545)); s.horses.push({ x: q[0], z: q[1], yaw: (s.turn - 60) * DEG, ridden: true }); s.plan.addCircle(q[0], q[1], 1.3, 'horse'); }
  s.cast = [
    ['baker', 1, 'adult', 345, 360, 45, 'keeper'], ['goodwife', 0, 'adult', 610, 260, 30, 'keeper'], ['merchant', 1, 'adult', 895, 190, -10, 'keeper'], ['smith', 1, 'adult', 1260, 380, -35, 'keeper'], ['maid', 0, 'adult', 1470, 480, -45, 'keeper'],
    ['knight', 1, 'adult', 1160, 420, -60, 'guard', 'sword'], ['townguard', 1, 'adult', 1165, 620, -90, 'guard', 'spear'], ['lord', 1, 'adult', 850, 640, 0, 'crowd'], ['lady', 0, 'adult', 885, 665, 0, 'crowd'], ['priest', 1, 'elder', 790, 230, 20, 'chat', 'staff'], ['maid', 0, 'adult', 825, 245, -100, 'chat'],
    ['goodwife', 0, 'adult', 655, 335, 200, 'browse', 'basket'], ['villager', 1, 'adult', 725, 330, 190, 'browse'], ['tunic', 1, 'adult', 1215, 455, 150, 'browse'], ['child', 1, 'child', 905, 690, 0, 'crowd'], ['child', 0, 'child', 945, 655, 0, 'crowd', 'toyhorse'],
  ];
  // the crowd: loose rows turned to the stage, thinning out toward the stalls
  const ROLES = [['goodwife', 0], ['villager', 1], ['maid', 0], ['tunic', 1], ['baker', 0], ['farmer', 1], ['tunic', 1], ['goodwife', 0], ['merchant', 1], ['villager', 1]];
  const P = [[420, 440], [475, 415], [515, 475], [548, 500], [590, 440], [630, 415], [425, 545], [468, 530], [300, 490], [568, 590], [620, 545], [655, 530], [720, 505], [762, 560], [788, 515], [685, 590], [725, 600], [495, 640], [532, 660], [648, 650], [692, 680], [602, 700], [800, 620], [835, 595], [550, 750], [790, 705], [760, 760], [838, 730], [882, 745], [925, 620], [960, 620], [925, 735], [975, 700], [1005, 690], [945, 775], [855, 790], [700, 790], [875, 590],
    [645, 610], [612, 625], [668, 635], [708, 640], [745, 640], [770, 665], [735, 690], [660, 715], [625, 745], [580, 660], [555, 690], [515, 690], [735, 735], [810, 760], [855, 700], [895, 705], [905, 660], [960, 655], [985, 640], [1030, 655], [1045, 700], [1015, 735], [985, 755], [915, 775], [790, 600], [815, 565], [560, 545], [505, 545], [450, 600], [410, 500], [640, 360], [690, 375], [930, 300], [965, 290], [880, 300], [845, 325]];
  const clear = (x, y) => s.clans.every(([id, a, b]) => Math.hypot(x - a, (y - b) * 1.4) > (/rider|coffin/.test(id) ? 78 : 42));   // the clan units get a little room
  P.forEach(([x, y], i) => { if (!clear(x, y)) return; const [r, m] = ROLES[(i * 7) % 10]; s.cast.push([r, m, ['adult', 'adult', 'youth', 'adult', 'elder'][i % 5], x, y, 0, x < 600 ? 'chat' : 'crowd']); });
  s.focus = s.at(1000, 500);
  // on the stage: a singer, a dancer, a lute and a drum
  s.players = [['lord', 1, 'adult', -0.9, 0.5, 'sing'], ['tunic', 1, 'youth', 0.5, 0.9, 'dance'], ['tunic', 1, 'adult', 1.5, -0.95, 'lute'], ['villager', 1, 'elder', 2.3, -0.25, 'drum']];
  s.stageAt = { l: s.at(1000, 500), yaw: -28, h: 0.75 };
  s.walks = [['goodwife', 0, 'adult', [560, 400, 680, 440, 790, 350, 680, 440], 'basket'], ['tunic', 1, 'adult', [380, 560, 440, 610, 560, 620, 440, 610], 'jug'], ['farmer', 1, 'adult', [1180, 560, 1290, 500, 1400, 440, 1290, 500]]];
}

// Where the clan units stand: [unit, px, py, turn (0 faces the camera)]. All 35 are in one quarter or another.
const CLANS = {
  square: [['ly-pikeman', 400, 530, -20], ['ly-fighter', 345, 560, 15], ['ly-axeman', 290, 530, 40], ['ly-medic', 265, 430, 50], ['ly-novice', 480, 490, -30], ['ly-bowman', 300, 440, 20], ['ly-rider', 850, 610, -40], ['red-fighter', 850, 335, 10], ['red-pikeman', 960, 345, -15], ['red-axeman', 905, 385, 30], ['red-bowman', 1000, 660, -45], ['red-novice', 940, 590, -30]],
  street: [['red-rider', 1060, 650, -40], ['red-medic', 400, 600, 20], ['frost-fighter', 640, 660, -30], ['frost-pikeman', 740, 620, -10], ['frost-axeman', 480, 560, 10], ['frost-bowman', 880, 620, -20], ['frost-novice', 860, 480, 40], ['frost-medic', 920, 520, -30], ['frost-rider', 820, 540, -35], ['jade-rider', 290, 590, 35], ['jade-fighter', 1130, 480, -20], ['jade-pikeman', 1160, 560, -40]],
  festival: [['jade-axeman', 760, 300, 10], ['jade-bowman', 735, 400, 25], ['jade-novice', 800, 360, -20], ['jade-medic', 480, 440, 15], ['black-rider', 306, 483, 35], ['black-coffinbearer', 336, 588, 25], ['black-fighter', 446, 620, 20], ['black-pikeman', 281, 564, 40], ['black-axeman', 475, 610, 10], ['black-bowman', 1107, 540, -30], ['black-novice', 1166, 483, -25]],
};
const LAYOUT = [
  { id: 'square', name: 'Market square', x: 78, z: -98, turn: 135, seed: 61, build: square },
  { id: 'street', name: 'Market street', x: 122, z: 84, turn: 0, seed: 67, build: street },
  { id: 'festival', name: 'Night festival', x: -116, z: -84, turn: 0, seed: 71, build: festival, night: true, view: 52, tilt: -6 },
];
/** True on ground a quarter has taken (the town's own trees and fields keep off it). */
export const inQuarter = (x, z, grow = 0) => LAYOUT.some(q => Math.hypot(x - q.x, z - q.z) < 30 + grow);

/** Build the three. `batches()` makes a fresh WorldBatches; returns the sites with their batches in `w`. */
export function buildQuarters(plan, feat, batches) {
  const Lot = plan._houses[0].constructor;
  return plan.quarters = LAYOUT.map(o => { const s = new Site(batches(), plan, feat, Lot, o); s.clans = CLANS[o.id]; s.build(s); s.w.place(IDENT); return s; });
}
