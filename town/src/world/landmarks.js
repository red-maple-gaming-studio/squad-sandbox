// The town's landmarks, after the Maple Ink turnaround sheets: chapel, market hall, guardhouse, merchant's house,
// the south gate with its wall and wall towers, the watermill, the windmill, the dock, a covered wagon, a hand cart,
// fences and haystacks. Each finds free ground near the place it wants, so the houses keep the lots they always had.
import { Rng } from '../core/rng.js';
import { TOWN } from '../render/palette.js';
import { add, sub, mul, lerp3, cmul, IDENT, mmul, mpoint, trs, euler, DEG } from './meshbuilder.js';
import { CANAL_HALF, WATER_LEVEL, BRIDGE_Z, BRIDGE_HALF, BRIDGE_REACH } from './plan.js';
import * as Props from './props.js';
import { buildHouse, lantern, archFill, archRing, archDoor, archWindow } from './houses.js';
import { banner } from './keep.js';

const STONE = TOWN.stone, SLATE = TOWN.keepRoof, OAK = cmul(TOWN.oak, 0.82), PLANK = [0.8, 0.64, 0.47], DARK = [0.42, 0.32, 0.24];
const IRON = [0.25, 0.24, 0.24], CANVAS = [0.93, 0.88, 0.76];

// ---------- finding ground ----------
/** A free lot of the given size as near `want` as the town allows, or null. It joins the plan so nothing else builds there. */
function site(plan, want, yawDeg, w, d, o = {}, reach = 44) {
  const Lot = plan._houses[0].constructor;
  for (let r = 0; r <= reach; r += 2)
    for (let a = 0, n = r ? 14 : 1; a < n; a++) {
      const ang = (a / n) * 6.2832 + r * 0.37, pos = [want[0] + Math.cos(ang) * r, want[1] + Math.sin(ang) * r];
      const lot = new Lot({ pos, yawDeg, w, d, storeys: 1, kind: 'landmark', seed: 1, ...o });
      if (!plan._fits(lot)) continue;
      const R = Math.hypot(w, d) * 0.5;
      if (plan._circles.some(c => Math.hypot(c.x - pos[0], c.z - pos[1]) < R + c.r)) continue;
      plan._houses.push(lot); return lot;
    }
  return null;
}
/** The same for a small thing that only needs a round patch: returns [x, z] and blocks it. */
function spot(plan, want, r, reach = 30) {
  const Lot = plan._houses[0].constructor;
  for (let q = 0; q <= reach; q += 1.5)
    for (let a = 0, n = q ? 10 : 1; a < n; a++) {
      const ang = (a / n) * 6.2832 + q * 0.5, pos = [want[0] + Math.cos(ang) * q, want[1] + Math.sin(ang) * q];
      if (!plan._fits(new Lot({ pos, yawDeg: 0, w: r * 2, d: r * 2, storeys: 1, kind: 'prop', seed: 1 }))) continue;
      if (plan._circles.some(c => Math.hypot(c.x - pos[0], c.z - pos[1]) < r + c.r + 0.3)) continue;
      plan.addCircle(pos[0], pos[1], r, 'prop'); return pos;
    }
  return null;
}
const frame = lot => trs([lot.pos[0], 0, lot.pos[1]], euler(0, lot.yawDeg, 0));

/** A place for a soldier to stand guard: x, z in the landmark's own frame, facing `turn` degrees from its front. */
function post(plan, m, yawDeg, at, turn, kind) { const q = mpoint(m, [at[0], 0, at[1]]); plan.keep.guardPosts.push({ x: q[0], z: q[2], yaw: (yawDeg + turn) * DEG, kind }); }

// ---------- small parts ----------
function pyramid(b, c, half, h) { b.pushAt(c, 45); b.lathe([0, 0, 0], [[half * 1.4142, 0], [0, h]], 4); b.pop(); }
function merlonsRound(st, c, r, n) {
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; st.pushAt(add(c, [Math.cos(a) * r, 0.32, Math.sin(a) * r]), -a / DEG + 90); st.box([0, 0, 0], [0.62, 0.64, 0.42]); st.pop(); }
}
function merlonsLine(st, a, b, step = 1.25) {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / step)), alongX = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]);
  for (let i = 0; i < n; i++) st.box(add(lerp3(a, b, (i + 0.5) / n), [0, 0.32, 0]), alongX ? [0.62, 0.64, 0.42] : [0.42, 0.64, 0.62]);
}
/** A short burgundy flag on a rod, hanging down from `top` and facing +z. */
function flag(w, top, wid, length, rng) {
  const cl = w.B('clothsway'), pk = w.B('planks'), h = wid * 0.5;
  pk.color = DARK; pk.rod(add(top, [-h - 0.1, 0, 0]), add(top, [h + 0.1, 0, 0]), 0.035, 5);
  cl.sway = [0, rng.value];
  cl.color = TOWN.burgundy; cl.quadUV(add(top, [h, 0, 0]), add(top, [-h, 0, 0]), add(top, [-h, -length, 0]), add(top, [h, -length, 0]), [0, 0], [1, 0], [1, 1], [0, 1], 0, 0.5);
  cl.color = TOWN.bannerTrim; cl.quadUV(add(top, [h, -length, 0]), add(top, [-h, -length, 0]), add(top, [0, -length - wid * 0.45, 0]), add(top, [0, -length - wid * 0.45, 0]), [0, 0], [1, 0], [1, 1], [0, 1], 0.5, 0.6);
  cl.sway = [0, 0];
}
/** Cut corner stones up one edge of a stone building. */
function quoins(st, x, z, y0, y1) {
  st.color = TOWN.quoin;
  for (let i = 0, n = Math.round((y1 - y0) / 0.5); i < n; i++) st.box([x, y0 + (i + 0.5) * (y1 - y0) / n, z], i % 2 ? [0.68, (y1 - y0) / n - 0.04, 0.44] : [0.44, (y1 - y0) / n - 0.04, 0.68]);
}
function slit(w, c, yaw) { const p = w.B('plain'); p.pushAt(c, yaw); p.color = [0.1, 0.09, 0.09]; p.box([0, 0, 0.02], [0.14, 0.95, 0.06]); p.pop(); const st = w.B('stone'); st.pushAt(c, yaw); st.color = TOWN.quoin; for (const s of [-1, 1]) st.box([s * 0.14, 0, 0.02], [0.14, 1.05, 0.08]); st.box([0, 0.56, 0.02], [0.42, 0.14, 0.08]); st.pop(); }
/** wattle: pointed stakes and a woven brown band. rail: stout square posts and three split rails. */
export function fence(w, a, b, kind = 'rail') {
  const pk = w.B('planks'), L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / (kind === 'wattle' ? 0.45 : 1.9))), dir = [(b[0] - a[0]) / L, 0, (b[2] - a[2]) / L], yaw = Math.atan2(dir[0], dir[2]) / DEG;
  const BARK = [0.66, 0.47, 0.32];
  for (let i = 0; i <= n; i++) {
    const p = lerp3(a, b, i / n); pk.color = BARK;
    if (kind === 'wattle') { pk.rod(p, add(p, [0, 1.16, 0]), 0.045, 5, 0.04); pk.lathe(add(p, [0, 1.15, 0]), [[0.045, 0], [0, 0.14]], 5); }
    else { pk.pushAt(p, yaw); pk.box([0, 0.65, 0], [0.17, 1.3, 0.17], 0.94, 0.94); pk.pop(); }
  }
  if (kind === 'wattle') {
    for (let k = 0; k < 9; k++) for (let i = 0; i < n; i++) {
      const p = lerp3(a, b, i / n), q = lerp3(a, b, (i + 1) / n), y = 0.1 + k * 0.115, s = (i + k) % 2 ? 0.045 : -0.045, side = [-dir[2] * s, 0, dir[0] * s];
      pk.color = cmul([0.74, 0.5, 0.33], 0.88 + ((i * 7 + k * 5) % 5) * 0.06); pk.beam(add(add(p, [0, y, 0]), side), sub(add(q, [0, y + 0.01, 0]), side), 0.04, 0.09);
    }
  } else { pk.color = cmul(BARK, 1.12); for (const y of [0.32, 0.7, 1.08]) pk.beam(add(sub(a, mul(dir, 0.16)), [0, y, 0]), add(add(b, mul(dir, 0.16)), [0, y + 0.03, 0]), 0.07, 0.14); }
}
export function pen(w, c, yaw, hx, hz, kind) {
  const m = trs(c, euler(0, yaw, 0)), P = (x, z) => mpoint(m, [x, 0, z]);
  fence(w, P(-hx, -hz), P(hx, -hz), kind); fence(w, P(hx, -hz), P(hx, hz), kind); fence(w, P(-hx, hz), P(-hx, -hz), kind);
  fence(w, P(-hx, hz), P(-hx * 0.2, hz), kind); fence(w, P(hx * 0.45, hz), P(hx, hz), kind);   // a gap for the gate
}
function poleStack(w, p, s, seed) { Props.haystack(w, p, s, seed); }

// ---------- carts ----------
/** Four-wheeled farm wagon under a canvas tilt, built along +z. */
export function wagon(w, p, yaw, rng) {
  const keep = w.pending; w.place(mmul(keep, trs(p, euler(0, yaw, 0))));
  const pk = w.B('planks'), cl = w.B('clothsway');
  pk.color = cmul(PLANK, 0.9); pk.box([0, 0.92, 0], [1.45, 0.09, 3.5], 1, 1, true);
  pk.color = cmul(PLANK, 0.78);
  pk.box([-0.74, 1.2, 0], [0.06, 0.5, 3.5]); pk.box([0.74, 1.2, 0], [0.06, 0.5, 3.5]); pk.box([0, 1.2, -1.75], [1.45, 0.5, 0.06]); pk.box([0, 1.12, 1.75], [1.45, 0.34, 0.06]);
  pk.color = DARK; pk.rod([-0.95, 0.68, -1.1], [0.95, 0.68, -1.1], 0.05, 6); pk.rod([-0.95, 0.58, 1.15], [0.95, 0.58, 1.15], 0.05, 6);
  pk.beam([0, 0.62, 1.2], [0, 0.34, 4.3], 0.08, 0.08);
  pk.color = cmul(PLANK, 0.95); pk.box([0, 1.6, 1.3], [1.3, 0.06, 0.36], 1, 1, true); for (const s of [-1, 1]) pk.box([s * 0.6, 1.5, 1.3], [0.06, 0.24, 0.34]);   // the driver's bench
  Props.wheel(w, [-0.9, 0.68, -1.1], [1, 0, 0], 0.68); Props.wheel(w, [0.9, 0.68, -1.1], [1, 0, 0], 0.68);
  Props.wheel(w, [-0.9, 0.58, 1.15], [1, 0, 0], 0.58); Props.wheel(w, [0.9, 0.58, 1.15], [1, 0, 0], 0.58);
  // hoops and the canvas over them
  const P = (t, z) => [Math.cos(t) * 0.78, 1.42 + Math.sin(t) * 0.95, z], N = 8;
  pk.color = cmul(PLANK, 0.7);
  for (const z of [-1.7, -0.8, 0.1, 0.9]) for (let i = 0; i < N; i++) pk.beam(P((i / N) * Math.PI, z), P(((i + 1) / N) * Math.PI, z), 0.05, 0.05);
  cl.sway = [0, 0];
  for (let i = 0; i < N; i++) {
    const t0 = (i / N) * Math.PI, t1 = ((i + 1) / N) * Math.PI, k = 0.9 + 0.1 * Math.sin((t0 + t1) * 0.5);
    cl.color = cmul(rng.jitter(CANVAS, 0.02), k);
    const q = (t, z) => add(P(t, z), [Math.cos(t) * 0.03, Math.sin(t) * 0.03, 0]);
    cl.quad(q(t0, -1.74), q(t1, -1.74), q(t1, 0.94), q(t0, 0.94));
  }
  // the cloth hangs down over the sides, and the bed's ribs show below it
  for (const s of [-1, 1]) { cl.color = cmul(CANVAS, 0.93); const zb = s > 0 ? -0.95 : -1.74; cl.quad([s * 0.81, 1.43, -1.74], [s * 0.83, 1.18, zb], [s * 0.83, 1.18, 0.94], [s * 0.81, 1.43, 0.94]); pk.color = cmul(PLANK, 0.66); for (let z = -1.6; z < 1.75; z += 0.55) pk.box([s * 0.785, 1.03, z], [0.05, 0.34, 0.07]); }
  pk.color = cmul(PLANK, 0.8); pk.box([0, 1.76, 1.1], [1.35, 0.26, 0.05]); pk.pushRot([0, 1.25, 1.85], euler(18, 0, 0)); pk.box([0, 0, 0], [1.5, 0.36, 0.06]); pk.pop();
  for (let i = 0; i < 4; i++) Props.sack(w, [rng.range(-0.35, 0.35), 0.97, 0.6 - i * 0.5], rng.range(0.8, 1), i);
  Props.barrel(w, [0.3, 0.97, -1.35], 0.85);
  w.place(keep);
}
/** Two-wheeled hand cart resting on its legs, handles toward +z: slatted sides, open toward the handles. */
export function handCart(w, p, yaw, rng) {
  const keep = w.pending; w.place(mmul(keep, trs(p, euler(0, yaw, 0))));
  const pk = w.B('planks'), OK = [0.9, 0.68, 0.46];
  pk.color = OK; pk.box([0, 0.72, 0.1], [1.05, 0.08, 1.9], 1, 1, true);
  for (const s of [-1, 1]) {
    pk.color = cmul(OK, 0.92); for (const y of [0.9, 1.1]) pk.box([s * 0.54, y, 0], [0.04, 0.11, 1.65]);
    pk.color = cmul(OK, 0.78); for (const z of [-0.8, -0.3, 0.25, 0.78]) pk.box([s * 0.58, 0.97, z], [0.05, 0.5, 0.07]);
    pk.color = OK; pk.beam([s * 0.42, 0.66, 0.7], [s * 0.46, 0.8, 2.05], 0.07, 0.07); pk.beam([s * 0.4, 0.68, 0.85], [s * 0.42, 0, 0.92], 0.09, 0.09);
    Props.wheel(w, [s * 0.7, 0.58, -0.35], [1, 0, 0], 0.55);
  }
  pk.color = cmul(OK, 0.92); for (const y of [0.9, 1.1]) pk.box([0, y, -0.84], [1.1, 0.11, 0.04]);
  pk.color = cmul(OK, 0.78); for (const x of [-0.5, 0, 0.5]) pk.box([x, 0.97, -0.87], [0.07, 0.5, 0.05]);
  pk.color = DARK; pk.rod([-0.74, 0.58, -0.35], [0.74, 0.58, -0.35], 0.045, 6);
  Props.barrel(w, [-0.27, 0.76, -0.5], 0.72); Props.barrel(w, [0.27, 0.76, -0.45], 0.7);
  Props.sack(w, [-0.2, 0.76, 0.25], 0.75, rng.int(0, 9)); Props.sack(w, [0.24, 0.76, 0.4], 0.7, rng.int(0, 9));
  w.place(keep);
}

// ---------- buildings ----------
export function chapel(w, lot, feat, rng) {
  const m = frame(lot); w.place(m);
  const st = w.B('stone'), sl = w.B('slate'), mt = w.B('metal'), pl = w.B('plain'), pn = w.B('pane');
  const cx = -1.5, hw = 3.1, z0 = -4.4, z1 = 5.6, H = 4.4, rise = 3.9, zc = (z0 + z1) * 0.5;
  st.color = STONE; st.baseShade = 0.82; st.box([cx, H * 0.5, zc], [hw * 2, H, z1 - z0]); st.baseShade = 1;
  st.color = cmul(STONE, 0.94); st.box([cx, 0.25, zc], [hw * 2 + 0.3, 0.5, z1 - z0 + 0.3]);
  // nave roof, ridge front to back, and its stone gables
  sl.color = SLATE; sl.pushAt([cx, H + 0.05, zc], 90); sl.gable([0, 0, 0], z1 - z0, hw * 2, rise, 0.2, 0.03); sl.box([0, rise + 0.02, 0], [z1 - z0 + 0.4, 0.13, 0.3], 1, 0.5); sl.pop();
  st.color = STONE; st.tri([cx - hw, H, z1], [cx + hw, H, z1], [cx, H + rise, z1]); st.tri([cx + hw, H, z0], [cx - hw, H, z0], [cx, H + rise, z0]);
  st.color = TOWN.quoin; for (const e of [z0 - 0.08, z1 + 0.08]) for (const s of [-1, 1]) st.beam([cx + s * (hw + 0.15), H - 0.05, e], [cx, H + rise + 0.16, e], 0.3, 0.26);   // coping up the gables
  for (const s of [-1, 1]) for (const z of [z0, z1]) quoins(st, cx + s * (hw - 0.1), z + (z > 0 ? -0.1 : 0.1), 0.5, H);
  // the west front: an arched door, a round window over it, a cross on the gable
  archDoor(w, [cx, 0.3, z1], 0, 1.5, 1.9);
  pn.pushAt([cx, H + 0.55, z1], 0); st.pushAt([cx, H + 0.55, z1], 0); pn.color = TOWN.glass; st.color = TOWN.quoin;
  archFill(pn, 0.72, 0, 0, 0.06); pn.pushRot([0, 0, 0], euler(0, 0, 180)); archFill(pn, 0.72, 0, 0, 0.06); pn.pop();
  archRing(st, 0.72, 0, 0.06, 0.24, 0.2); st.pushRot([0, 0, 0], euler(0, 0, 180)); archRing(st, 0.72, 0, 0.06, 0.24, 0.2); st.pop();
  for (let i = 0; i < 3; i++) { st.pushRot([0, 0, 0.1], euler(0, 0, i * 60)); st.box([0, 0, 0], [0.07, 1.44, 0.07]); st.pop(); }
  pn.pop(); st.pop();
  st.color = TOWN.quoin; st.box([cx, H + rise + 0.75, z1], [0.14, 1.1, 0.14]); st.box([cx, H + rise + 0.9, z1], [0.6, 0.14, 0.14]);
  // the apse behind the altar
  st.pushAt([cx, 0, z0], 180); sl.pushAt([cx, 0, z0], 180);
  st.color = STONE; st.baseShade = 0.82; st.lathe([0, 0, 0], [[2.5, 0], [2.45, 3.5]], 10, 1, 180); st.baseShade = 1;
  sl.lathe([0, 0, 0], [[2.75, 3.4], [0, 5.5]], 10, 1, 180);
  st.pop(); sl.pop();
  for (const a of [-55, 0, 55]) { const r = a * DEG; archWindow(w, [cx + Math.sin(r) * 2.42, 1.3, z0 - Math.cos(r) * 2.42], 180 - a, 0.55, 1.7); }
  // side walls: round-headed windows between buttresses
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const z = z0 + 1.35 + i * 2.45;
    if (s > 0 && z > z1 - 4) continue;             // the tower stands there
    archWindow(w, [cx + s * hw, 1.5, z], s * 90, 0.7, 2.0);
    st.color = cmul(STONE, 0.96); st.box([cx + s * (hw + 0.25), 1.5, z + 1.22], [0.5, 3.0, 0.6]); st.box([cx + s * (hw + 0.14), 3.3, z + 1.22], [0.3, 0.6, 0.55], 0.3, 1);
  }
  // the bell tower beside the front
  const tx = cx + hw + 1.45, tz = z1 - 1.7, th = 1.5, BY = 7.0, TH = 9.6;
  st.color = STONE; st.baseShade = 0.82; st.box([tx, BY * 0.5, tz], [th * 2, BY, th * 2]); st.baseShade = 1;
  st.color = cmul(STONE, 0.94); st.box([tx, 0.3, tz], [th * 2 + 0.3, 0.6, th * 2 + 0.3]);
  st.color = TOWN.quoin; st.box([tx, BY, tz], [th * 2 + 0.24, 0.2, th * 2 + 0.24]); st.box([tx, TH, tz], [th * 2 + 0.3, 0.24, th * 2 + 0.3]);
  for (const ex of [-1, 1]) for (const ez of [-1, 1]) { st.color = STONE; st.box([tx + ex * (th - 0.4), (BY + TH) * 0.5, tz + ez * (th - 0.4)], [0.8, TH - BY, 0.8]); quoins(st, tx + ex * (th - 0.1), tz + ez * (th - 0.1), 0.6, BY); }
  // open bell arches on every side: the wall above each arch, then its ring
  for (let i = 0; i < 4; i++) {
    st.pushAt([tx, BY + 1.45, tz], i * 90); st.color = STONE;
    for (let k = 0; k < 8; k++) { const t0 = (k / 8) * Math.PI, t1 = ((k + 1) / 8) * Math.PI, x0 = Math.cos(t0) * 0.7, x1 = Math.cos(t1) * 0.7; st.quad([x0, Math.sin(t0) * 0.7, th - 0.05], [x0, TH - BY - 1.45, th - 0.05], [x1, TH - BY - 1.45, th - 0.05], [x1, Math.sin(t1) * 0.7, th - 0.05]); }
    st.color = TOWN.quoin; archRing(st, 0.7, 0, th, 0.2, 0.2, 1, 7); st.pop();
  }
  pl.color = [0.2, 0.17, 0.15]; pl.box([tx, TH - 0.14, tz], [2.6, 0.04, 2.6]); pl.rod([tx - 1.1, BY + 1.95, tz], [tx + 1.1, BY + 1.95, tz], 0.07, 5);
  mt.color = [0.62, 0.47, 0.24]; mt.lathe([tx, BY + 0.85, tz], [[0.52, 0], [0.42, 0.2], [0.33, 0.65], [0.18, 0.95], [0, 1.0]], 10);
  sl.color = SLATE; sl.pushAt([tx, TH + 0.12, tz], 45); sl.lathe([0, 0, 0], [[(th + 0.38) * 1.4142, 0], [th * 1.05, 0.75], [0, 5.4]], 4); sl.pop();   // the spire, flared at its foot
  mt.color = IRON; mt.box([tx, TH + 5.9, tz], [0.07, 1.0, 0.07]); mt.box([tx, TH + 6.05, tz], [0.5, 0.07, 0.07]);
  slit(w, [tx, 4.4, tz + th], 0); slit(w, [tx + th, 3.2, tz], 90); slit(w, [tx + th, 5.4, tz], 90); slit(w, [tx, 4.4, tz - th], 180);
  // a few leaning headstones in the yard
  st.color = cmul(STONE, 0.9);
  for (let i = 0; i < 5; i++) { const z = rng.range(z0 - 2, z0 + 3); st.pushRot([3.0 + rng.range(-0.7, 1.2), 0, z], euler(rng.range(-8, 8), rng.range(-20, 20), rng.range(-7, 7))); st.box([0, 0.4, 0], [0.5, 0.8, 0.14], 0.8, 1); st.pop(); }
  lantern(w, [cx + 1.5, 2.9, z1 + 0.3]); feat.lamp(mpoint(m, [cx + 1.5, 2.6, z1 + 0.9]), 7.5, false, 'door');
  feat.poi(mpoint(m, [tx, 9, tz]), 'chapel');
  lot.eaves = H; lot.ridge = H + rise; w.place(IDENT);
}

export function marketHall(w, lot, feat, rng) {
  const m = frame(lot); w.place(m);
  const st = w.B('stone'), tb = w.B('timber'), rt = w.B('rooftile'), sl = w.B('slate'), pl = w.B('plain');
  const hx = 6, hz = 3.5, E = 3.8, rise = 3.0;
  st.color = STONE; st.baseShade = 0.8; st.box([0, 0.2, 0], [hx * 2 + 0.8, 0.4, hz * 2 + 0.8]); st.baseShade = 1;
  tb.color = OAK;
  for (let i = 0; i < 5; i++) {
    const x = -hx + 0.3 + i * (hx * 2 - 0.6) / 4;
    for (const s of [-1, 1]) {
      const z = s * (hz - 0.3);
      st.color = STONE; st.box([x, 0.6, z], [0.78, 0.4, 0.78]); st.box([x, 1.65, z], [0.58, 1.8, 0.58], 0.92, 0.92); st.color = TOWN.quoin; st.box([x, 2.6, z], [0.72, 0.18, 0.72]);
      tb.box([x, (E + 2.65) * 0.5, z], [0.28, E - 2.65, 0.28]);
      tb.beam([x - 0.95, E - 0.1, z], [x, E - 1.05, z], 0.14, 0.16); tb.beam([x + 0.95, E - 0.1, z], [x, E - 1.05, z], 0.14, 0.16);
      tb.beam([x, E - 0.1, z - s * 0.95], [x, E - 1.05, z], 0.16, 0.14);
    }
    tb.beam([x, E - 0.05, -hz + 0.2], [x, E - 0.05, hz - 0.2], 0.24, 0.24);                  // tie beam
    tb.beam([x, E, 0], [x, E + rise - 0.15, 0], 0.18, 0.18);                                 // king post
    tb.beam([x, E + 0.05, -hz + 0.5], [x, E + rise - 0.25, 0], 0.16, 0.18); tb.beam([x, E + 0.05, hz - 0.5], [x, E + rise - 0.25, 0], 0.16, 0.18);
  }
  for (const s of [-1, 1]) tb.beam([-hx, E + 0.06, s * (hz - 0.3)], [hx, E + 0.06, s * (hz - 0.3)], 0.26, 0.26);
  rt.color = TOWN.clay; rt.gable([0, E + 0.2, 0], hx * 2, hz * 2, rise, 0.7, 0.1);
  rt.box([0, E + 0.2 + rise, 0], [hx * 2 + 1.4, 0.14, 0.32], 1, 0.55);
  for (const e of [-1, 1]) for (const s of [-1, 1]) { tb.beam([e * hx, E - 0.08, s * hz], [e * hx, E - 0.1 + rise, 0], 0.16, 0.2); tb.beam([e * hx, E + 0.05, 0], [e * hx, E + rise * 0.5, s * hz * 0.5], 0.13, 0.13); }   // open truss gables
  // the clock turret stands on the ridge at one end: plaster in an oak frame under a slate cap
  const ty = E + rise - 0.9, ux = hx - 1.3, pw = w.B('plaster');
  pw.color = TOWN.plasters[0]; pw.box([ux, ty + 1.35, 0], [1.7, 2.7, 1.7]);
  tb.color = OAK;
  for (const ex of [-1, 1]) for (const ez of [-1, 1]) tb.box([ux + ex * 0.82, ty + 1.35, ez * 0.82], [0.17, 2.7, 0.17]);
  for (const y of [1.15, 2.65]) { tb.box([ux, ty + y, 0], [1.82, 0.15, 1.82]); }
  sl.color = SLATE; pyramid(sl, [ux, ty + 2.72, 0], 1.2, 2.0);
  w.B('metal').color = IRON; w.B('metal').rod([ux, ty + 4.6, 0], [ux, ty + 5.4, 0], 0.03, 4);
  for (let i = 0; i < 4; i++) {
    pl.pushAt([ux, ty + 1.9, 0], i * 90); pl.color = [0.95, 0.9, 0.78]; pl.pushRot([0, 0, 0.86], euler(90, 0, 0)); pl.cylinder([0, 0, 0], 0.5, 0.05, 14); pl.pop();
    pl.color = [0.2, 0.15, 0.12]; pl.box([0, 0.14, 0.93], [0.05, 0.3, 0.02]); pl.box([0.11, 0, 0.93], [0.24, 0.05, 0.02]); pl.pop();
  }
  // trestle tables and what is sold from them
  for (let i = 0; i < 3; i++) {
    const x = -3.8 + i * 3.8; Props.table(w, [x, 0.4, i === 1 ? -0.9 : 0.8], 0, 2.4, 0.95, 0.82);
    Props.crate(w, [x - 0.6, 1.24, i === 1 ? -0.9 : 0.8], 0.42, rng.range(-15, 15)); Props.sack(w, [x + 0.5, 1.24, i === 1 ? -0.9 : 0.8], 0.6, i + 3);
  }
  Props.barrel(w, [-5.0, 0.4, -2.3], 0.95); Props.barrel(w, [5.0, 0.4, 2.2], 0.9); Props.crate(w, [4.6, 0.4, -2.3], 0.7, 12); Props.sack(w, [-4.8, 0.4, 2.3], 1, 2);
  lantern(w, [0, E - 0.5, hz - 0.2]); feat.lamp(mpoint(m, [0, E - 0.9, 0]), 9, false, 'street');
  feat.poi(mpoint(m, [0, 1.5, 0]), 'market');
  lot.eaves = E; lot.ridge = E + rise; w.place(IDENT);
}

export function guardhouse(w, lot, feat, rng, plan) {
  buildHouse(w, lot, feat);
  const m = frame(lot); w.place(m);
  const pk = w.B('planks'), mt = w.B('metal'), hd = lot.d * 0.5, hw = lot.w * 0.5;
  // spear rack by the door
  const rx = hw - 1.3, rz = hd + 0.5;
  pk.color = DARK; pk.beam([rx - 0.7, 0, rz], [rx - 0.7, 1.3, rz], 0.08, 0.08); pk.beam([rx + 0.7, 0, rz], [rx + 0.7, 1.3, rz], 0.08, 0.08);
  pk.beam([rx - 0.75, 1.2, rz], [rx + 0.75, 1.2, rz], 0.07, 0.07); pk.beam([rx - 0.75, 0.25, rz + 0.1], [rx + 0.75, 0.25, rz + 0.1], 0.07, 0.07);
  for (let i = 0; i < 4; i++) {
    const x = rx - 0.5 + i * 0.33; pk.color = PLANK; pk.rod([x, 0.1, rz + 0.22], [x, 2.35, rz - 0.12], 0.025, 5);
    mt.color = [0.6, 0.6, 0.62]; mt.lathe([x, 2.35, rz - 0.12], [[0.045, 0], [0.05, 0.08], [0, 0.34]], 4);
  }
  // a shield on the wall, a lantern at the corner, and the town's colours
  const ps = w.B('plain');   // quartered burgundy and cream, pointed below
  for (const [a, b] of [[-1, 0], [0, 1]]) { const X = v => -hw + 1.2 + v * 0.42, z = hd + 0.12; ps.color = a ? TOWN.burgundy : TOWN.bannerTrim; ps.quad([X(b), 2.1, z], [X(b), 2.55, z], [X(a), 2.55, z], [X(a), 2.1, z]); ps.color = a ? TOWN.bannerTrim : TOWN.burgundy; ps.quad([X(b), b ? 1.75 : 1.45, z], [X(b), 2.1, z], [X(a), 2.1, z], [X(a), a ? 1.75 : 1.45, z]); }
  lantern(w, [hw - 0.15, 2.75, hd + 0.35]); feat.lamp(mpoint(m, [hw - 0.15, 2.4, hd + 1]), 7.5, false, 'door');
  flag(w, [0, 5.3, hd + 0.75], 0.9, 1.7, rng);
  pk.color = DARK; pk.beam([0, 5.3, hd + 0.3], [0, 5.3, hd + 0.8], 0.06, 0.06);
  Props.barrel(w, [-hw + 0.6, 0, hd + 0.6], 0.9); Props.crate(w, [-hw + 1.5, 0, hd + 0.7], 0.6, 8);
  // a hitching rail beside the house, and the horse tied to it (the horse itself is scenes/mounted.js)
  const hx = -hw - 2.0;
  pk.color = DARK; pk.beam([hx - 1.1, 0, 2.1], [hx - 1.1, 1.1, 2.1], 0.1, 0.1); pk.beam([hx + 1.1, 0, 2.1], [hx + 1.1, 1.1, 2.1], 0.1, 0.1); pk.beam([hx - 1.3, 1.05, 2.1], [hx + 1.3, 1.05, 2.1], 0.09, 0.09);
  Props.trough(w, [hx + 1.9, 0, 1.2], 90); Props.haystack(w, [hx - 1.6, 0, 1.0], 0.55, 4);
  const hq = mpoint(m, [hx, 0, 0.2]); plan.addCircle(hq[0], hq[2], 1.2, 'horse'); plan.horseSpots.push({ x: hq[0], z: hq[2], yaw: lot.yawDeg * DEG, ridden: false });
  feat.poi(mpoint(m, [0, 1.5, hd + 1]), 'guardhouse');
  post(plan, m, lot.yawDeg, [2.0, hd + 1.7], 0, 'townguard'); post(plan, m, lot.yawDeg, [-2.2, hd + 1.9], 0, 'knight'); post(plan, m, lot.yawDeg, [hw + 1.6, 0.5], 60, 'archer');
  w.place(IDENT);
}

/** The south gate: two round towers, the gate between them, a length of wall either side ending in a square wall tower. */
export function townGate(w, plan, feat, rng, at = null, atYaw = 0) {
  let m = at, yaw = atYaw;
  if (!at) {
  const road = plan._streets.find(s => s.name === 'South Road').smooth;
  let i0 = 0; road.forEach((p, i) => { if (Math.abs(p[1] + 146) < Math.abs(road[i0][1] + 146)) i0 = i; });
  const p0 = road[i0], pa = road[Math.max(0, i0 - 1)], pb = road[Math.min(road.length - 1, i0 + 1)];
  yaw = Math.atan2(pb[0] - pa[0], pb[1] - pa[1]) / DEG; m = trs([p0[0], 0, p0[1]], euler(0, yaw, 0));
  plan._gate = [p0[0], p0[1]];
  }
  w.place(m);
  const st = w.B('stone'), sl = w.B('slate'), mt = w.B('metal'), cl = w.B('clothsway'), pk = w.B('planks');
  const g = 4.25, R = 2.7, tx = g + R - 0.1, TH = 9.6, WL = 13, WH = 6.2;
  const block = (x, z, r) => { const q = mpoint(m, [x, 0, z]); plan.addCircle(q[0], q[2], r, 'wall'); };
  for (const s of [-1, 1]) {
    const c = [s * tx, 0, 0];
    st.color = TOWN.keepStone; st.baseShade = 0.72; st.lathe(c, [[R + 0.2, 0], [R, 1.0], [R, TH], [R + 0.3, TH + 0.25], [R + 0.3, TH + 0.9], [R - 0.15, TH + 0.9], [R - 0.15, TH + 0.3]], 14); st.baseShade = 1;
    merlonsRound(st, [c[0], TH + 0.9, 0], R + 0.08, 9);
    sl.color = SLATE; sl.lathe([c[0], TH + 0.35, 0], [[R - 0.1, 0], [0, 3.9]], 14);
    mt.color = IRON; mt.rod([c[0], TH + 4.2, 0], [c[0], TH + 5.1, 0], 0.03, 4);
    slit(w, [c[0], 3.2, R], 0); slit(w, [c[0], 6.6, R], 0); slit(w, [c[0], 5.2, -R], 180);
    banner(cl, pk, [c[0], TH - 0.5, R + 0.12], TOWN.burgundy, TOWN.bannerTrim, rng);
    block(c[0], 0, R + 0.1);
    // curtain wall out to the wall tower
    const wx0 = s * (tx + R - 0.3), wx1 = s * (tx + R + WL), wm = (wx0 + wx1) * 0.5;
    st.color = TOWN.keepStone; st.baseShade = 0.72; st.box([wm, WH * 0.5, 0], [WL + 0.3, WH, 1.7]); st.baseShade = 1;
    st.box([wm, WH + 0.12, 0], [WL + 0.3, 0.24, 2.0]);
    merlonsLine(st, [wx0, WH + 0.24, 0.8], [wx1, WH + 0.24, 0.8]);
    for (let x = 1.5; x < WL; x += 3) block(s * (tx + R + x), 0, 1.1);
    const ex = s * (tx + R + WL + 1.8), EH = 8.2;
    st.baseShade = 0.72; st.box([ex, EH * 0.5, 0], [4.2, EH, 4.2], 0.94, 0.94); st.baseShade = 1;
    st.box([ex, EH + 0.15, 0], [4.5, 0.3, 4.5]);
    for (const e of [-1, 1]) { merlonsLine(st, [ex - 2.05, EH + 0.3, e * 2.05], [ex + 2.05, EH + 0.3, e * 2.05], 1.05); merlonsLine(st, [ex + e * 2.05, EH + 0.3, -1.4], [ex + e * 2.05, EH + 0.3, 1.4], 1.05); }
    sl.color = SLATE; pyramid(sl, [ex, EH + 0.32, 0], 1.75, 3.1);
    slit(w, [ex, 3.0, 2.0], 0); slit(w, [ex, 5.8, 2.0], 0); archDoor(w, [ex, 0.25, -2.1], 180, 1.1, 1.6);
    block(ex, 0, 2.7);
  }
  // the gate itself: a round arch of cut stone, the chamber over it, a wall walk
  const A = 2.7, top = 5.5, D = 3.2, GT = 8.6, N = 18, K = (top - A) / g, arc = t => [Math.cos(t) * g, A + Math.sin(t) * (top - A)];
  for (const e of [0, 180]) {
    st.pushAt([0, 0, 0], e); st.color = TOWN.keepStone;
    for (let i = 0; i < N; i++) { const [xa, ya] = arc((i / N) * Math.PI), [xb, yb] = arc(((i + 1) / N) * Math.PI); st.quad([xa, ya, D * 0.5], [xa, top + 0.31, D * 0.5], [xb, top + 0.31, D * 0.5], [xb, yb, D * 0.5]); }
    st.color = TOWN.quoin; archRing(st, g - 0.1, A, D * 0.5 + 0.06, 0.55, 0.3, K, 17); st.pop();
  }
  st.color = cmul(TOWN.keepStone, 0.75);
  for (let i = 0; i < N; i++) { const [xa, ya] = arc((i / N) * Math.PI), [xb, yb] = arc(((i + 1) / N) * Math.PI); st.quad([xa, ya, -D * 0.5], [xa, ya, D * 0.5], [xb, yb, D * 0.5], [xb, yb, -D * 0.5]); }
  for (const s of [-1, 1]) { st.color = TOWN.keepStone; st.box([s * (g + 0.25), A * 0.5, 0], [0.6, A, D]); }
  // the leaves stand open against the inside
  for (const s of [-1, 1]) { const bd = w.B('board'); bd.color = TOWN.door; bd.box([s * (g - 0.25), 2.1, -D * 0.5 - 1.75], [0.16, 4.1, 3.4]); mt.color = IRON; for (const y of [0.8, 2.1, 3.4]) mt.box([s * (g - 0.35), y, -D * 0.5 - 1.75], [0.05, 0.12, 3.3]); }
  st.color = TOWN.keepStone;
  st.box([0, (top + 0.3 + GT) * 0.5, 0], [2 * g + 0.6, GT - top - 0.3, D]); st.box([0, GT + 0.12, 0], [2 * g + 0.6, 0.24, D + 0.3]);
  for (const e of [-1, 1]) merlonsLine(st, [-g, GT + 0.24, e * (D * 0.5)], [g, GT + 0.24, e * (D * 0.5)], 1.2);
  slit(w, [-1.8, 7.0, D * 0.5], 0); slit(w, [1.8, 7.0, D * 0.5], 0);
  archWindow(w, [0, 6.5, -D * 0.5], 180, 0.6, 1.2);
  // the portcullis, drawn half up
  mt.color = IRON;
  for (let x = -g + 0.45; x < g; x += 0.62) { const yb = Math.max(3.3, A + (top - A) * Math.sqrt(Math.max(0, 1 - (x / g) ** 2)) - 1.7); mt.box([x, (yb + top) * 0.5, 0.95], [0.09, top - yb, 0.09]); mt.lathe([x, yb, 0.95], [[0, -0.22], [0.07, 0]], 4); }
  mt.box([0, 4.0, 0.95], [2 * g - 1.4, 0.09, 0.07]); mt.box([0, 4.7, 0.95], [2 * g - 2.9, 0.09, 0.07]);
  lantern(w, [g - 0.5, 3.3, -D * 0.5 - 0.1]); feat.lamp(mpoint(m, [0, 3.2, -D * 0.5 - 1.2]), 9, false, 'street');
  feat.poi(mpoint(m, [0, 6, 0]), 'gate');
  post(plan, m, yaw, [-3.3, -2.9], 180, 'swordsman'); post(plan, m, yaw, [3.3, -2.9], 180, 'crossbowman');
  w.place(IDENT);
}

function waterWheel(sw) {
  const pk = sw.B('planks'), R = 2.35, W = 0.5, N = 16, P = (i, r, z) => [Math.cos((i / N) * 6.2832) * r, Math.sin((i / N) * 6.2832) * r, z];
  for (const z of [-W, W]) {
    pk.color = DARK;
    for (let i = 0; i < N; i++) { pk.beam(P(i, R - 0.15, z), P(i + 1, R - 0.15, z), 0.07, 0.3); if (i % 2 === 0) pk.beam(P(i + 0.5, 0.15, z), P(i + 0.5, R - 0.25, z), 0.07, 0.1); }
  }
  pk.color = cmul(PLANK, 0.8);
  for (let i = 0; i < N; i++) pk.beam(P(i + 0.5, R - 0.5, 0), P(i + 0.5, R + 0.05, 0), W * 2 + 0.1, 0.05);
  pk.color = DARK; pk.rod([0, 0, -W - 0.9], [0, 0, W + 3.6], 0.14, 8);
}
export function watermill(w, plan, feat, rng, z0 = -42, always = false) {
  let lot = null;
  for (const dz of [0, -2, 2, -4, 4, -6, 6, -9, 9, -12, 12]) {
    const z = z0 + dz, Lot = plan._houses[0].constructor;
    const c = new Lot({ pos: [plan.canalX(z) + CANAL_HALF + 2.3 + 4.4, z], yawDeg: 0, w: 8, d: 7, storeys: 2, kind: 'mill', seed: 77, stone: true, roof: 'clay' });
    if (always) { lot = c; plan.addBox(c.pos[0], c.pos[1], 0, 4.1, 3.6, 'house'); break; }
    if (plan._fits(c)) { lot = c; plan._houses.push(c); break; }
  }
  if (!lot) return;
  buildHouse(w, lot, feat);
  const m = frame(lot); w.place(m);
  const pk = w.B('planks'), st = w.B('stone'), wx = -(4.4 + 2.3 + 1.45), ay = 0.45;
  // the wheel stands in the canal on its own frame; its shaft runs through the mill wall
  pk.color = DARK;
  for (const z of [-1.5, 1.5]) { pk.beam([wx - 1.1, WATER_LEVEL - 1.2, z], [wx - 1.1, ay + 0.25, z], 0.22, 0.22); pk.beam([wx - 1.1, ay - 0.9, z], [wx - 1.1 + 0.01, ay, z * 0.1], 0.14, 0.14); }
  pk.beam([wx - 1.1, ay - 0.16, -1.6], [wx - 1.1, ay - 0.16, 1.6], 0.24, 0.2);
  st.color = cmul(STONE, 0.9); st.box([-4.6, 0.4, 0], [1.4, 1.6, 2.2]);
  // the launder that feeds it
  pk.color = cmul(PLANK, 0.85); pk.box([wx, ay + 2.55, 2.9], [1.3, 0.08, 4.2]); pk.box([wx - 0.62, ay + 2.72, 2.9], [0.06, 0.34, 4.2]); pk.box([wx + 0.62, ay + 2.72, 2.9], [0.06, 0.34, 4.2]);
  pk.color = DARK; for (const z of [2.2, 4.8]) { pk.beam([wx + 0.7, -0.2, z], [wx + 0.7, ay + 2.5, z], 0.14, 0.14); pk.beam([wx + 0.7, ay + 2.4, z], [wx - 0.6, ay + 2.4, z], 0.12, 0.12); }
  for (let i = 0; i < 3; i++) Props.sack(w, [rng.range(-1.5, 1.5), 0, 4.2 + i * 0.3], rng.range(0.9, 1.1), i);
  Props.barrel(w, [3.2, 0, 4.2], 0.95);
  feat.spinner(mpoint(m, [wx, ay, 0]), lot.yawDeg + 90, -0.55, waterWheel);
  const q = mpoint(m, [wx, 0, 0]); feat.poi([q[0], 1, q[2]], 'mill');
  w.place(IDENT);
}

function sails(sw) {
  const pk = sw.B('planks'), cl = sw.B('clothsway'); cl.sway = [0, 0];
  pk.color = DARK; pk.rod([0, 0, -1.6], [0, 0, 0.35], 0.16, 8); pk.box([0, 0, 0.2], [0.5, 0.5, 0.3]);
  for (let k = 0; k < 4; k++) {
    const rot = euler(0, 0, k * 90 + 12); pk.pushRot([0, 0, 0.2], rot); cl.pushRot([0, 0, 0.2], rot);
    pk.color = DARK; pk.box([0, 2.9, 0], [0.13, 5.8, 0.11]);
    pk.color = cmul(PLANK, 0.8); pk.box([1.12, 3.45, 0], [0.06, 4.5, 0.06]); pk.box([0.56, 3.45, 0], [0.05, 4.5, 0.05]);
    for (let y = 1.2; y <= 5.71; y += 0.5) pk.box([0.56, y, 0], [1.16, 0.05, 0.05]);
    cl.color = cmul(CANVAS, k % 2 ? 0.96 : 1); cl.quad([0.08, 2.9, -0.04], [1.1, 2.9, -0.04], [1.1, 5.65, -0.04], [0.08, 5.65, -0.04]);   // the cloth is half reefed
    pk.pop(); cl.pop();
  }
}
export function windmill(w, lot, feat, rng) {
  const m = frame(lot); w.place(m);
  const st = w.B('stone'), pk = w.B('planks'), sl = w.B('slate'), pl = w.B('plain'), tb = w.B('timber'), bd = w.B('plaster');
  st.color = STONE; st.baseShade = 0.82; st.lathe([0, 0, 0], [[3.0, 0], [2.9, 0.8], [0, 0.8]], 16); st.baseShade = 1;
  // a post mill: the body turns on one great post, held up by crossed sills and slanting quarter bars
  const by = 3.3, BH = 5.0, bw = 1.85, bz = 2.2, rise = 2.1;
  tb.color = OAK; tb.rod([0, 0.8, 0], [0, by + 0.5, 0], 0.36, 10);
  for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785, x = Math.cos(a), z = Math.sin(a); tb.beam([0, 0.98, 0], [x * 2.7, 0.98, z * 2.7], 0.34, 0.34); tb.beam([x * 2.5, 1.1, z * 2.5], [x * 0.3, by, z * 0.3], 0.26, 0.26); }
  tb.box([0, by + 0.3, 0], [bw * 2 + 0.2, 0.36, bz * 2 + 0.2], 1, 1, true);
  bd.color = TOWN.plasters[0]; bd.box([0, by + 0.5 + BH * 0.5, 0], [bw * 2, BH, bz * 2], 1, 1, true);
  // upright boards in an oak frame
  pk.color = [0.86, 0.72, 0.55];
  for (let x = -bw + 0.3; x < bw; x += 0.46) for (const e of [-1, 1]) pk.box([x, by + 0.5 + BH * 0.5, e * (bz + 0.01)], [0.035, BH, 0.03]);
  for (let z = -bz + 0.3; z < bz; z += 0.46) for (const e of [-1, 1]) pk.box([e * (bw + 0.01), by + 0.5 + BH * 0.5, z], [0.03, BH, 0.035]);
  for (const ex of [-1, 1]) for (const ez of [-1, 1]) tb.box([ex * bw, by + 0.5 + BH * 0.5, ez * bz], [0.24, BH, 0.24]);
  for (const y of [0.55, 0.5 + BH * 0.5, 0.45 + BH]) tb.box([0, by + y, 0], [bw * 2 + 0.14, 0.18, bz * 2 + 0.14]);
  const ey = by + 0.5 + BH;
  sl.color = SLATE; sl.pushAt([0, ey, 0], 90); sl.gable([0, 0.08, 0], bz * 2, bw * 2, rise, 0.35, 0.02); sl.box([0, rise + 0.1, 0], [bz * 2 + 0.7, 0.13, 0.28], 1, 0.5); sl.pop();
  for (const e of [-1, 1]) { tb.lathe([0, ey + rise + 0.1, e * (bz + 0.25)], [[0.1, 0], [0.16, 0.25], [0.06, 0.4], [0.13, 0.55], [0, 0.8]], 6); for (const s of [-1, 1]) tb.beam([s * bw, ey, e * (bz + 0.03)], [0, ey + rise, e * (bz + 0.03)], 0.14, 0.14); }
  bd.tri([-bw, ey, bz], [bw, ey, bz], [0, ey + rise, bz]); bd.tri([bw, ey, -bz], [-bw, ey, -bz], [0, ey + rise, -bz]);
  pl.color = [0.2, 0.16, 0.14]; pl.box([0.9, by + 2.0, bz + 0.03], [0.5, 0.6, 0.04]); for (const e of [-1, 1]) pl.box([e * (bw + 0.03), by + 3.9, 0.3], [0.04, 0.6, 0.5]);
  archDoor(w, [0, by + 0.95, -bz - 0.02], 180, 0.95, 1.5, false);
  // steps up the back, and the tail pole that turns the mill into the wind
  Props.ladder(w, [0, 0, -6.2], [0, by + 0.95, -bz - 1.05]);
  pk.color = DARK; pk.beam([0.9, by + 0.6, -bz], [1.6, 0.5, -6.6], 0.16, 0.16); pk.beam([1.6, 0, -6.6], [1.6, 0.9, -6.6], 0.14, 0.14);
  pk.box([0, by + 0.9, -bz - 0.55], [1.5, 0.08, 1.1]);
  Props.sack(w, [2.2, 0, 2.6], 1, 3); Props.sack(w, [2.7, 0, 2.2], 0.9, 6); Props.barrel(w, [-2.4, 0, 2.5], 0.9);
  feat.spinner(mpoint(m, [0, by + 0.5 + BH - 0.9, bz + 0.55]), lot.yawDeg, 0.42, sails);
  feat.poi(mpoint(m, [0, 7, 0]), 'windmill');
  lot.eaves = ey; lot.ridge = ey + rise; w.place(IDENT);
}

/** A timber landing stage on the far bank, opposite the quay. */
export function dock(w, plan, feat, rng, z = 34) {
  const m = trs([plan.canalX(z) + CANAL_HALF, 0, z], euler(0, 270, 0)); w.place(m);   // local +z reaches out over the water
  const pk = w.B('planks'), pl = w.B('plain'), zl = -3.6, zw = 1.5, hx = 3.6, Y = 0.24;
  for (let i = 0; i < 16; i++) { const x = -hx + 0.225 + i * 0.45; pk.color = rng.jitter([0.82, 0.58, 0.4], 0.04); pk.box([x, Y, (zl + zw) * 0.5], [0.42, 0.09, zw - zl + rng.range(-0.12, 0.12)], 1, 1, true); }
  pk.color = DARK;
  for (const x of [-hx + 0.2, 0, hx - 0.2]) {
    pk.rod([x, WATER_LEVEL - 1.3, zw - 0.15], [x, 1.15, zw - 0.15], 0.15, 7, 0.13); pk.rod([x, WATER_LEVEL - 1.3, 0.2], [x, Y, 0.2], 0.13, 7);
    pk.beam([x, Y - 0.12, zl], [x, Y - 0.12, zw], 0.16, 0.16);
    pk.beam([x, WATER_LEVEL + 0.15, 0.2], [x, Y - 0.2, zw - 0.15], 0.09, 0.09);
  }
  pk.beam([-hx, Y - 0.28, zw - 0.15], [hx, Y - 0.28, zw - 0.15], 0.14, 0.14);
  pk.beam([-hx + 0.2, WATER_LEVEL + 0.2, zw - 0.15], [0, Y - 0.35, zw - 0.15], 0.08, 0.08); pk.beam([hx - 0.2, WATER_LEVEL + 0.2, zw - 0.15], [0, Y - 0.35, zw - 0.15], 0.08, 0.08);
  // crossed braces between the piles, and an edge board round the deck
  for (const [xa, xb] of [[-hx + 0.2, 0], [0, hx - 0.2]]) { pk.beam([xa, WATER_LEVEL + 0.1, zw - 0.05], [xb, Y - 0.3, zw - 0.05], 0.08, 0.1); pk.beam([xb, WATER_LEVEL + 0.1, zw - 0.05], [xa, Y - 0.3, zw - 0.05], 0.08, 0.1); }
  pk.color = [0.74, 0.52, 0.36]; pk.box([0, Y - 0.04, zw + 0.03], [hx * 2 + 0.1, 0.2, 0.07]); for (const s of [-1, 1]) pk.box([s * (hx + 0.03), Y - 0.04, (zl + zw) * 0.5], [0.07, 0.2, zw - zl]);
  Props.ladder(w, [2.3, WATER_LEVEL - 0.3, zw + 0.42], [2.3, Y + 0.5, zw + 0.06]);
  for (const x of [-2.6, 1.2]) { const mt = w.B('metal'); mt.color = [0.36, 0.33, 0.33]; mt.lathe([x, Y, zw - 0.55], [[0.2, 0], [0.12, 0.08], [0.11, 0.36], [0.19, 0.42], [0.19, 0.5], [0, 0.52]], 10); pl.color = [0.66, 0.58, 0.42]; pl.lathe([x, Y + 0.12, zw - 0.55], [[0.2, 0], [0.24, 0.07], [0.2, 0.14]], 8); }
  Props.barrel(w, [-2.9, Y, -2.6], 0.95); Props.barrel(w, [-2.2, Y, -2.9], 0.9); Props.barrel(w, [-2.5, Y, -1.8], 0.85, true, 30);
  Props.crate(w, [2.5, Y, -2.6], 0.75, 10); Props.crate(w, [2.6, Y + 0.75, -2.55], 0.5, -14); Props.crate(w, [1.5, Y, -2.9], 0.6, 4);
  Props.sack(w, [0.3, Y, -3.0], 1, 1); Props.sack(w, [-0.4, Y, -2.8], 0.9, 5);
  Props.boat(w, [-5.6, WATER_LEVEL + 0.05, 0.85], 90, rng, 3.4, false);
  pl.color = [0.66, 0.58, 0.42]; pl.rod([-3.9, WATER_LEVEL + 0.5, 0.85], [-hx + 0.2, 0.9, zw - 0.15], 0.015, 4);
  const c = mpoint(m, [0, 0, -1.4]); plan.addCircle(c[0], c[2], 0.9, 'prop'); feat.poi([c[0], 1, c[2]], 'dock');
  lantern(w, [hx - 0.2, 1.5, zw - 0.3]); feat.lamp(mpoint(m, [hx - 0.2, 1.3, zw]), 7, false, 'street');
  w.place(IDENT);
}

/** Two iron lamp posts at the bridge ends, as on the bridge sheet. */
function bridgeLamps(w, plan, feat) {
  const bx = plan.canalX(BRIDGE_Z), mt = w.B('metal');
  for (const [e, s] of [[-1, 1], [1, -1]]) {
    const p = [bx + e * (BRIDGE_REACH - 0.1), 1.14, BRIDGE_Z + s * (BRIDGE_HALF - 0.18)];
    mt.color = IRON; mt.cylinder(p, 0.12, 0.3, 6, 0.07); mt.rod(add(p, [0, 0.3, 0]), add(p, [0, 2.1, 0]), 0.045, 6);
    w.place(trs(add(p, [0, 2.1, 0]), euler(0, s > 0 ? 180 : 0, 0))); lantern(w, [0, 0, 0.3]); w.place(IDENT);
    feat.lamp([p[0], 2.8, p[2] - s * 0.5], 8, false, 'street');
  }
}

/** A tall iron street lamp with a caged lantern on its head, drawn where the batches are placed. */
export function lampPost(w, h, feat) {
  const mt = w.B('metal'), gl = w.B('glow'); mt.color = [0.2, 0.19, 0.19];
  mt.cylinder([0, 0, 0], 0.17, 0.35, 8, 0.11); mt.rod([0, 0.35, 0], [0, h, 0], 0.06, 7, 0.045); mt.cylinder([0, h, 0], 0.17, 0.05, 8); mt.cylinder([0, h + 0.62, 0], 0.24, 0.05, 8); mt.lathe([0, h + 0.67, 0], [[0.24, 0], [0.1, 0.16], [0.03, 0.2], [0, 0.34]], 8);
  for (let i = 0; i < 6; i++) { const a = i * 1.0472, x = Math.cos(a), z = Math.sin(a); mt.rod([x * 0.15, h + 0.05, z * 0.15], [x * 0.22, h + 0.62, z * 0.22], 0.014, 3); }
  gl.color = [0.95, 0.72, 0.4]; gl.blob([0, h + 0.33, 0], [0.13, 0.2, 0.13], 3, 0, 6, 8);
  feat.lamp(mpoint(w.pending, [0, h - 0.3, 0.35]), 12, false, 'street');
}
// ---------- the lot of them ----------
export function buildLandmarks(w, plan, feat) {
  const rng = new Rng(4177);
  /** Where horses stand: {x, z, yaw (radians), ridden}. The mounted knight waits before the keep gate. */
  plan.horseSpots = [];
  const gate = plan.keep.gate, mk = spot(plan, [gate.x + 9.5, gate.z - 8], 1.3, 12);
  if (mk) plan.horseSpots.push({ x: mk[0], z: mk[1], yaw: 180 * DEG, ridden: true });
  w.place(IDENT);
  let lot;
  if ((lot = site(plan, [-56, -30], 62, 10.4, 15.5))) chapel(w, lot, feat, rng);
  if ((lot = site(plan, [32, -62], 270, 13.4, 8.4))) marketHall(w, lot, feat, rng);
  if ((lot = site(plan, [16, 60], 270, 8, 6.5, { storeys: 2, kind: 'guard', seed: 31, stone: true, roof: 'slate' }))) guardhouse(w, lot, feat, rng, plan);
  if ((lot = site(plan, [38, -12], 0, 9, 7.5, { storeys: 3, kind: 'shop', seed: 53, stone: true, roof: 'slate', paint: TOWN.burgundy }))) { buildHouse(w, lot, feat); w.place(IDENT); }
  townGate(w, plan, feat, rng);
  watermill(w, plan, feat, rng);
  if ((lot = site(plan, [-92, 52], 140, 9, 13))) {
    windmill(w, lot, feat, rng);
    // the miller's paddock and ricks beside it
    const c = site(plan, [lot.pos[0] - 12, lot.pos[1] - 8], 20, 11, 9, {}, 24);
    if (c) {
      pen(w, [c.pos[0], 0, c.pos[1]], 20, 5, 4, 'rail');
      w.place(trs([c.pos[0], 0, c.pos[1]], euler(0, 20, 0)));
      poleStack(w, [-2.4, 0, -1.2], 1.25, 3); poleStack(w, [1.6, 0, 0.8], 1.05, 8); Props.haystack(w, [3.3, 0, -2.2], 0.8, 5);
      Props.trough(w, [-3.2, 0, 2.6], 0); w.place(IDENT);
    }
  }
  dock(w, plan, feat, rng);
  bridgeLamps(w, plan, feat);
  // a wattle-fenced kitchen plot by the chapel road, a covered wagon on the East Road verge, a hand cart by the market
  let p = site(plan, [-70, -16], 8, 7, 6, {}, 24);
  if (p) { pen(w, [p.pos[0], 0, p.pos[1]], 8, 3.1, 2.6, 'wattle'); w.place(trs([p.pos[0], 0, p.pos[1]], euler(0, 8, 0))); for (let i = 0; i < 6; i++) Props.bush(w, [-2 + (i % 3) * 2, 0, i < 3 ? -1 : 1], rng, 0.45); w.place(IDENT); }
  if ((p = spot(plan, [76, 5], 2.4))) { wagon(w, [p[0], 0, p[1]], 100, rng); feat.poi([p[0], 1.2, p[1]], 'wagon'); }
  if ((p = spot(plan, [31, -24], 1.2))) { handCart(w, [p[0], 0, p[1]], rng.range(0, 360), rng); feat.poi([p[0], 0.8, p[1]], 'handcart'); }
  if ((p = spot(plan, [-40, -22], 1.2))) { handCart(w, [p[0], 0, p[1]], rng.range(0, 360), rng); feat.poi([p[0], 0.8, p[1]], 'handcart'); }
  w.place(IDENT);
}
