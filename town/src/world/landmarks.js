// The town's landmarks, after the Maple Ink turnaround sheets: chapel, market hall, guardhouse, merchant's house,
// the south gate with its wall and wall towers, the watermill, the windmill, the dock, a covered wagon, a hand cart,
// fences and haystacks. Each finds free ground near the place it wants, so the houses keep the lots they always had.
import { Rng } from '../core/rng.js';
import { TOWN } from '../render/palette.js';
import { add, sub, mul, lerp3, cmul, IDENT, mmul, mpoint, trs, euler, DEG } from './meshbuilder.js';
import { CANAL_HALF, WATER_LEVEL, BRIDGE_Z, BRIDGE_HALF, BRIDGE_REACH } from './plan.js';
import * as Props from './props.js';
import { buildHouse, lantern } from './houses.js';
import { banner } from './keep.js';

const STONE = [0.93, 0.9, 0.86], SLATE = TOWN.keepRoof, OAK = cmul(TOWN.oak, 0.82), PLANK = [0.8, 0.64, 0.47], DARK = [0.42, 0.32, 0.24];
const IRON = [0.25, 0.24, 0.24], WINDOW = [0.55, 0.5, 0.42], CANVAS = [0.93, 0.88, 0.76];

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
/** A tall narrow window of warm glass in a stone wall. yaw turns it to face out of the wall. */
function lancet(w, c, yaw, wid, h) {
  const g = w.B('glow'), st = w.B('stone');
  g.pushAt(c, yaw); st.pushAt(c, yaw);
  g.color = WINDOW; g.box([0, 0, 0.02], [wid, h, 0.06]); g.box([0, h * 0.5 + wid * 0.25, 0.02], [wid, wid * 0.5, 0.06], 0.1, 1);
  st.color = cmul(STONE, 0.86); st.box([0, -h * 0.5 - 0.07, 0.06], [wid + 0.25, 0.14, 0.2]);
  g.pop(); st.pop();
}
function slit(w, c, yaw) { const p = w.B('plain'); p.pushAt(c, yaw); p.color = [0.1, 0.09, 0.09]; p.box([0, 0, 0.02], [0.14, 0.95, 0.06]); p.pop(); }
function plankDoor(w, c, yaw, wid, h) {
  const pk = w.B('planks'), mt = w.B('metal'), st = w.B('stone');
  pk.pushAt(c, yaw); mt.pushAt(c, yaw); st.pushAt(c, yaw);
  pk.color = [0.62, 0.45, 0.3]; pk.box([0, h * 0.5, 0.04], [wid, h, 0.1]); pk.box([0, h + wid * 0.2, 0.04], [wid, wid * 0.4, 0.1], 0.25, 1);
  mt.color = IRON; mt.box([0, h * 0.3, 0.1], [wid * 0.92, 0.07, 0.03]); mt.box([0, h * 0.75, 0.1], [wid * 0.92, 0.07, 0.03]);
  st.color = cmul(STONE, 0.84); st.box([-wid * 0.5 - 0.14, h * 0.5, 0.05], [0.26, h, 0.22]); st.box([wid * 0.5 + 0.14, h * 0.5, 0.05], [0.26, h, 0.22]); st.box([0, 0.08, 0.35], [wid + 0.7, 0.16, 0.6]);
  pk.pop(); mt.pop(); st.pop();
}
/** wattle: posts and a woven band. rail: posts and two rails. */
function fence(w, a, b, kind = 'rail') {
  const pk = w.B('planks'), L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / (kind === 'wattle' ? 0.9 : 1.8)));
  for (let i = 0; i <= n; i++) { const p = lerp3(a, b, i / n); pk.color = DARK; pk.rod(p, add(p, [0, kind === 'wattle' ? 1.15 : 1.25, 0]), 0.06, 5, 0.045); }
  if (kind === 'wattle') {
    const th = w.B('thatch'); th.color = [0.78, 0.66, 0.5];
    for (let k = 0; k < 5; k++) for (let i = 0; i < n; i++) {
      const p = lerp3(a, b, i / n), q = lerp3(a, b, (i + 1) / n), y = 0.22 + k * 0.19, s = ((i + k) % 2 ? 0.05 : -0.05), side = [-(b[2] - a[2]) / L * s, 0, (b[0] - a[0]) / L * s];
      th.beam(add(add(p, [0, y, 0]), side), sub(add(q, [0, y, 0]), side), 0.045, 0.17);
    }
  } else { pk.color = cmul(PLANK, 0.85); for (const y of [0.55, 1.05]) pk.beam(add(a, [0, y, 0]), add(b, [0, y + 0.03, 0]), 0.05, 0.13); }
}
function pen(w, c, yaw, hx, hz, kind) {
  const m = trs(c, euler(0, yaw, 0)), P = (x, z) => mpoint(m, [x, 0, z]);
  fence(w, P(-hx, -hz), P(hx, -hz), kind); fence(w, P(hx, -hz), P(hx, hz), kind); fence(w, P(-hx, hz), P(-hx, -hz), kind);
  fence(w, P(-hx, hz), P(-hx * 0.2, hz), kind); fence(w, P(hx * 0.45, hz), P(hx, hz), kind);   // a gap for the gate
}
function poleStack(w, p, s, seed) {
  Props.haystack(w, p, s, seed);
  const pk = w.B('planks'), th = w.B('thatch'); pk.color = DARK; pk.rod(p, add(p, [0, 2.3 * s, 0]), 0.05, 5);
  th.color = [1.0, 0.93, 0.7]; th.lathe(add(p, [0, 0.95 * s, 0]), [[0.75 * s, 0], [0.05, 0.9 * s]], 9);
}

// ---------- carts ----------
/** Four-wheeled farm wagon under a canvas tilt, built along +z. */
function wagon(w, p, yaw, rng) {
  const keep = w.pending; w.place(mmul(keep, trs(p, euler(0, yaw, 0))));
  const pk = w.B('planks'), cl = w.B('clothsway');
  pk.color = cmul(PLANK, 0.9); pk.box([0, 0.92, 0], [1.45, 0.09, 3.5], 1, 1, true);
  pk.color = cmul(PLANK, 0.78);
  pk.box([-0.74, 1.2, 0], [0.06, 0.5, 3.5]); pk.box([0.74, 1.2, 0], [0.06, 0.5, 3.5]); pk.box([0, 1.2, -1.75], [1.45, 0.5, 0.06]); pk.box([0, 1.12, 1.75], [1.45, 0.34, 0.06]);
  pk.color = DARK; pk.rod([-0.95, 0.68, -1.1], [0.95, 0.68, -1.1], 0.05, 6); pk.rod([-0.95, 0.58, 1.15], [0.95, 0.58, 1.15], 0.05, 6);
  pk.beam([0, 0.66, 1.2], [0, 0.72, 4.3], 0.08, 0.08); pk.beam([-0.5, 0.7, 4.1], [0.5, 0.7, 4.1], 0.06, 0.06);
  pk.box([0, 1.5, 1.45], [1.3, 0.06, 0.4]);   // the driver's board
  Props.wheel(w, [-0.9, 0.68, -1.1], [1, 0, 0], 0.68); Props.wheel(w, [0.9, 0.68, -1.1], [1, 0, 0], 0.68);
  Props.wheel(w, [-0.9, 0.58, 1.15], [1, 0, 0], 0.58); Props.wheel(w, [0.9, 0.58, 1.15], [1, 0, 0], 0.58);
  // hoops and the canvas over them
  const P = (t, z) => [Math.cos(t) * 0.78, 1.42 + Math.sin(t) * 0.95, z], N = 8;
  pk.color = cmul(PLANK, 0.7);
  for (const z of [-1.7, -0.6, 0.5, 1.25]) for (let i = 0; i < N; i++) pk.beam(P((i / N) * Math.PI, z), P(((i + 1) / N) * Math.PI, z), 0.05, 0.05);
  cl.sway = [0, 0];
  for (let i = 0; i < N; i++) {
    const t0 = (i / N) * Math.PI, t1 = ((i + 1) / N) * Math.PI, k = 0.9 + 0.1 * Math.sin((t0 + t1) * 0.5);
    cl.color = cmul(rng.jitter(CANVAS, 0.02), k);
    const q = (t, z) => add(P(t, z), [Math.cos(t) * 0.03, Math.sin(t) * 0.03, 0]);
    cl.quad(q(t0, -1.74), q(t1, -1.74), q(t1, 1.29), q(t0, 1.29));
  }
  cl.color = cmul(CANVAS, 0.8); for (let i = 1; i < N - 1; i++) cl.tri(P(0.2, -1.74), P((i / N) * Math.PI, -1.74), P(((i + 1) / N) * Math.PI, -1.74));   // the closed back
  for (let i = 0; i < 4; i++) Props.sack(w, [rng.range(-0.35, 0.35), 0.97, 0.9 - i * 0.55], rng.range(0.8, 1), i);
  Props.barrel(w, [0.25, 0.97, -1.2], 0.8);
  w.place(keep);
}
/** Two-wheeled hand cart resting on its legs, handles toward +z. */
function handCart(w, p, yaw, rng) {
  const keep = w.pending; w.place(mmul(keep, trs(p, euler(0, yaw, 0))));
  const pk = w.B('planks');
  pk.color = cmul(PLANK, 0.92); pk.box([0, 0.62, 0], [0.95, 0.07, 1.4], 1, 1, true);
  pk.color = cmul(PLANK, 0.78); pk.box([-0.48, 0.8, 0], [0.05, 0.3, 1.4]); pk.box([0.48, 0.8, 0], [0.05, 0.3, 1.4]); pk.box([0, 0.8, -0.7], [0.95, 0.3, 0.05]);
  pk.color = DARK; pk.rod([-0.62, 0.45, -0.1], [0.62, 0.45, -0.1], 0.04, 6);
  pk.beam([-0.42, 0.62, 0.6], [-0.46, 0.78, 1.7], 0.05, 0.06); pk.beam([0.42, 0.62, 0.6], [0.46, 0.78, 1.7], 0.05, 0.06);
  pk.beam([-0.4, 0.6, 0.6], [-0.4, 0, 0.72], 0.05, 0.05); pk.beam([0.4, 0.6, 0.6], [0.4, 0, 0.72], 0.05, 0.05);
  Props.wheel(w, [-0.58, 0.45, -0.1], [1, 0, 0], 0.45); Props.wheel(w, [0.58, 0.45, -0.1], [1, 0, 0], 0.45);
  Props.barrel(w, [-0.18, 0.66, -0.35], 0.62); Props.barrel(w, [0.2, 0.66, 0.2], 0.55);
  Props.sack(w, [-0.2, 0.66, 0.35], 0.7, rng.int(0, 9)); Props.sack(w, [0.22, 0.66, -0.42], 0.6, rng.int(0, 9));
  w.place(keep);
}

// ---------- buildings ----------
function chapel(w, lot, feat, rng) {
  const m = frame(lot); w.place(m);
  const st = w.B('stone'), sl = w.B('slate'), mt = w.B('metal'), pl = w.B('plain');
  const hw = 3.1, z0 = -5.2, z1 = 3.4, H = 4.4, rise = 3.9;
  st.color = STONE; st.baseShade = 0.75; st.box([0, H * 0.5, (z0 + z1) * 0.5], [hw * 2, H, z1 - z0]); st.baseShade = 1;
  st.color = cmul(STONE, 0.9); st.box([0, 0.25, (z0 + z1) * 0.5], [hw * 2 + 0.3, 0.5, z1 - z0 + 0.3]);
  // nave roof, ridge front to back, and its stone gables
  sl.color = SLATE; sl.pushAt([0, H, (z0 + z1) * 0.5], 90); sl.gable([0, 0, 0], z1 - z0, hw * 2, rise, 0.35, 0.05); sl.pop();
  st.color = STONE; st.tri([-hw, H, z1], [hw, H, z1], [0, H + rise, z1]); st.tri([hw, H, z0], [-hw, H, z0], [0, H + rise, z0]);
  // the apse behind the altar
  st.pushAt([0, 0, z0], 180); sl.pushAt([0, 0, z0], 180);
  st.baseShade = 0.75; st.lathe([0, 0, 0], [[2.5, 0], [2.45, 3.5]], 8, 1, 180); st.baseShade = 1;
  sl.lathe([0, 0, 0], [[2.75, 3.4], [0, 5.5]], 8, 1, 180);
  st.pop(); sl.pop();
  for (const a of [-60, 0, 60]) { const r = a * DEG; lancet(w, [Math.sin(r) * 2.48, 2.1, z0 - Math.cos(r) * 2.48], 180 + a * -1, 0.42, 1.4); }
  // side walls: lancets between buttresses
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) lancet(w, [s * hw, 2.5, z0 + 1.7 + i * 2.5], s * 90, 0.5, 1.7);
    st.color = cmul(STONE, 0.92);
    for (let i = 0; i < 4; i++) { const z = z0 + 0.45 + i * 2.5; st.box([s * (hw + 0.3), 1.5, z], [0.6, 3.0, 0.7]); st.box([s * (hw + 0.18), 3.35, z], [0.36, 0.7, 0.6], 0.3, 1); }
  }
  // the bell tower over the west door
  const tz = z1 + 1.35, th = 1.5, TH = 10.2;
  st.color = STONE; st.baseShade = 0.75; st.box([0, TH * 0.5, tz], [th * 2, TH, th * 2]); st.baseShade = 1;
  st.color = cmul(STONE, 0.88); st.box([0, 0.3, tz], [th * 2 + 0.3, 0.6, th * 2 + 0.3]); st.box([0, 7.0, tz], [th * 2 + 0.2, 0.22, th * 2 + 0.2]); st.box([0, TH, tz], [th * 2 + 0.3, 0.26, th * 2 + 0.3]);
  pl.color = [0.1, 0.09, 0.09];
  for (let i = 0; i < 4; i++) { pl.pushAt([0, 8.5, tz], i * 90); pl.box([-0.36, 0, th + 0.01], [0.42, 1.5, 0.05]); pl.box([0.36, 0, th + 0.01], [0.42, 1.5, 0.05]); pl.pop(); }
  mt.color = [0.5, 0.42, 0.25]; mt.lathe([0, 8.1, tz], [[0.36, 0], [0.3, 0.3], [0.16, 0.55], [0, 0.6]], 8);   // the bell, glimpsed through the louvres
  sl.color = SLATE; pyramid(sl, [0, TH + 0.12, tz], th + 0.28, 4.6);
  mt.color = IRON; mt.box([0, TH + 5.15, tz], [0.07, 1.0, 0.07]); mt.box([0, TH + 5.3, tz], [0.5, 0.07, 0.07]);
  plankDoor(w, [0, 0.5, tz + th], 0, 1.3, 2.3);
  lancet(w, [0, 5.2, tz + th], 0, 0.5, 1.5);
  slit(w, [th, 4.2, tz], 90); slit(w, [-th, 4.2, tz], -90);
  // a few leaning headstones in the yard
  st.color = cmul(STONE, 0.8);
  for (let i = 0; i < 5; i++) { const x = (i % 2 ? 1 : -1) * rng.range(4.1, 4.5), z = rng.range(z0 + 1, z1); st.pushRot([x, 0, z], euler(rng.range(-8, 8), rng.range(-20, 20), rng.range(-7, 7))); st.box([0, 0.4, 0], [0.5, 0.8, 0.14], 0.8, 1); st.pop(); }
  lantern(w, [1.1, 2.9, tz + th + 0.3]); feat.lamp(mpoint(m, [1.1, 2.6, tz + th + 0.9]), 7.5, false, 'door');
  feat.poi(mpoint(m, [0, 9, tz]), 'chapel');
  lot.eaves = H; lot.ridge = H + rise; w.place(IDENT);
}

function marketHall(w, lot, feat, rng) {
  const m = frame(lot); w.place(m);
  const st = w.B('stone'), tb = w.B('timber'), rt = w.B('rooftile'), sl = w.B('slate'), pk = w.B('planks'), pl = w.B('plain');
  const hx = 6, hz = 3.5, E = 3.8, rise = 3.0;
  st.color = STONE; st.baseShade = 0.8; st.box([0, 0.2, 0], [hx * 2 + 0.8, 0.4, hz * 2 + 0.8]); st.baseShade = 1;
  tb.color = OAK;
  for (let i = 0; i < 5; i++) {
    const x = -hx + 0.3 + i * (hx * 2 - 0.6) / 4;
    for (const s of [-1, 1]) {
      const z = s * (hz - 0.3);
      st.color = cmul(STONE, 0.9); st.box([x, 0.65, z], [0.55, 0.5, 0.55], 0.8, 0.8);
      tb.box([x, (E + 0.9) * 0.5, z], [0.28, E - 0.9, 0.28]);
      tb.beam([x - 0.95, E - 0.1, z], [x, E - 1.05, z], 0.14, 0.16); tb.beam([x + 0.95, E - 0.1, z], [x, E - 1.05, z], 0.14, 0.16);
      tb.beam([x, E - 0.1, z - s * 0.95], [x, E - 1.05, z], 0.16, 0.14);
    }
    tb.beam([x, E - 0.05, -hz + 0.2], [x, E - 0.05, hz - 0.2], 0.24, 0.24);                  // tie beam
    tb.beam([x, E, 0], [x, E + rise - 0.15, 0], 0.18, 0.18);                                 // king post
    tb.beam([x, E + 0.05, -hz + 0.5], [x, E + rise - 0.25, 0], 0.16, 0.18); tb.beam([x, E + 0.05, hz - 0.5], [x, E + rise - 0.25, 0], 0.16, 0.18);
  }
  for (const s of [-1, 1]) tb.beam([-hx, E + 0.06, s * (hz - 0.3)], [hx, E + 0.06, s * (hz - 0.3)], 0.26, 0.26);
  rt.color = TOWN.clay; rt.gable([0, E + 0.2, 0], hx * 2, hz * 2, rise, 0.7, 0.1);
  pk.color = cmul(PLANK, 0.85);
  for (const e of [-1, 1]) { const a = [e * hx, E + 0.2, -hz], b = [e * hx, E + 0.2, hz], c = [e * hx, E + 0.2 + rise, 0]; if (e > 0) pk.tri(a, c, b); else pk.tri(b, c, a); }
  // the clock turret astride the ridge
  const ty = E + rise - 0.5;
  pk.color = cmul(PLANK, 0.95); pk.box([0, ty + 1.0, 0], [1.3, 2.0, 1.3]);
  sl.color = SLATE; pyramid(sl, [0, ty + 2.0, 0], 0.95, 1.7);
  for (const s of [-1, 1]) { pl.color = [0.95, 0.9, 0.78]; pl.box([0, ty + 1.3, s * 0.66], [0.8, 0.8, 0.04]); pl.color = [0.15, 0.12, 0.1]; pl.box([0, ty + 1.42, s * 0.69], [0.05, 0.3, 0.02]); pl.box([0.1, ty + 1.3, s * 0.69], [0.22, 0.05, 0.02]); }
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

function guardhouse(w, lot, feat, rng, plan) {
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
  // a round shield on the wall, and the town's colours
  mt.pushRot([-hw + 1.2, 2.0, hd + 0.1], euler(90, 0, 0)); mt.color = TOWN.burgundy; mt.lathe([0, 0, 0], [[0.5, 0], [0.46, 0.06], [0.12, 0.12], [0, 0.16]], 12); mt.pop();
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
function townGate(w, plan, feat, rng) {
  const road = plan._streets.find(s => s.name === 'South Road').smooth;
  let i0 = 0; road.forEach((p, i) => { if (Math.abs(p[1] + 146) < Math.abs(road[i0][1] + 146)) i0 = i; });
  const p0 = road[i0], pa = road[Math.max(0, i0 - 1)], pb = road[Math.min(road.length - 1, i0 + 1)];
  const yaw = Math.atan2(pb[0] - pa[0], pb[1] - pa[1]) / DEG, m = trs([p0[0], 0, p0[1]], euler(0, yaw, 0)); w.place(m);
  plan._gate = [p0[0], p0[1]];
  const st = w.B('stone'), sl = w.B('slate'), mt = w.B('metal'), pl = w.B('plain'), cl = w.B('clothsway'), pk = w.B('planks');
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
    slit(w, [ex, 3.0, 2.0], 0); slit(w, [ex, 5.8, 2.0], 0); plankDoor(w, [ex, 0, -2.0], 180, 0.9, 1.9);
    block(ex, 0, 2.7);
  }
  // the gate itself: arch, chamber over it, wall walk
  const A = 3.7, top = 5.4, D = 3.2, GT = 8.6, N = 10;
  st.color = TOWN.keepStone;
  for (let i = 0; i < N; i++) {
    const xa = -g + (2 * g * i) / N, xb = -g + (2 * g * (i + 1)) / N, xm = (xa + xb) * 0.5, ya = A + (top - A) * Math.sqrt(Math.max(0, 1 - (xm / g) ** 2));
    st.box([xm, (ya + top + 0.3) * 0.5, 0], [xb - xa + 0.01, top + 0.3 - ya, D], 1, 1, true);
  }
  st.box([0, (top + 0.3 + GT) * 0.5, 0], [2 * g + 0.6, GT - top - 0.3, D]); st.box([0, GT + 0.12, 0], [2 * g + 0.6, 0.24, D + 0.3]);
  for (const e of [-1, 1]) merlonsLine(st, [-g, GT + 0.24, e * (D * 0.5)], [g, GT + 0.24, e * (D * 0.5)], 1.2);
  slit(w, [-1.8, 7.0, D * 0.5], 0); slit(w, [1.8, 7.0, D * 0.5], 0);
  lancet(w, [0, 7.0, -D * 0.5], 180, 0.5, 1.0);
  // the portcullis, drawn half up
  mt.color = IRON;
  for (let x = -g + 0.45; x < g; x += 0.62) { const yb = Math.max(3.55, A + (top - A) * Math.sqrt(Math.max(0, 1 - (x / g) ** 2)) - 1.7); mt.box([x, (yb + top) * 0.5, 0.95], [0.09, top - yb, 0.09]); mt.lathe([x, yb, 0.95], [[0, -0.22], [0.07, 0]], 4); }
  mt.box([0, 4.55, 0.95], [2 * g - 1.6, 0.09, 0.07]); mt.box([0, 5.05, 0.95], [2 * g - 0.5, 0.09, 0.07]);
  pl.color = [0.16, 0.14, 0.13]; pl.quad([-g, top + 0.02, -D * 0.5], [-g, top + 0.02, D * 0.5], [g, top + 0.02, D * 0.5], [g, top + 0.02, -D * 0.5]);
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
function watermill(w, plan, feat, rng) {
  let lot = null;
  for (const dz of [0, -2, 2, -4, 4, -6, 6, -9, 9, -12, 12]) {
    const z = -42 + dz, Lot = plan._houses[0].constructor;
    const c = new Lot({ pos: [plan.canalX(z) + CANAL_HALF + 2.3 + 4.4, z], yawDeg: 0, w: 8, d: 7, storeys: 2, kind: 'mill', seed: 77, stone: true, roof: 'clay' });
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
    cl.color = cmul(CANVAS, k % 2 ? 0.96 : 1); cl.quad([0.08, 1.25, -0.04], [1.1, 1.25, -0.04], [1.1, 5.65, -0.04], [0.08, 5.65, -0.04]);
    pk.pop(); cl.pop();
  }
}
function windmill(w, lot, feat, rng) {
  const m = frame(lot); w.place(m);
  const st = w.B('stone'), pk = w.B('planks'), sl = w.B('slate'), pl = w.B('plain');
  st.color = STONE; st.baseShade = 0.74; st.lathe([0, 0, 0], [[3.0, 0], [2.75, 2.4], [2.9, 2.5], [2.9, 2.75]], 14, 1, 360, true); st.baseShade = 1;
  plankDoor(w, [0, 0, 2.9], 0, 0.9, 1.8);
  // the boarded body on its post
  const by = 2.75, BH = 5.0, bw = 1.85, bd = 2.2, rise = 2.1;
  pk.color = DARK; pk.box([0, by + 0.25, 0], [1.0, 0.5, 1.0]);
  pk.color = PLANK; pk.baseShade = 0.8; pk.box([0, by + 0.5 + BH * 0.5, 0], [bw * 2, BH, bd * 2], 1, 1, true); pk.baseShade = 1;
  pk.color = cmul(PLANK, 0.8);
  for (let x = -bw + 0.3; x < bw; x += 0.46) { pk.box([x, by + 0.5 + BH * 0.5, bd + 0.01], [0.04, BH, 0.03]); pk.box([x, by + 0.5 + BH * 0.5, -bd - 0.01], [0.04, BH, 0.03]); }
  for (let z = -bd + 0.3; z < bd; z += 0.46) { pk.box([bw + 0.01, by + 0.5 + BH * 0.5, z], [0.03, BH, 0.04]); pk.box([-bw - 0.01, by + 0.5 + BH * 0.5, z], [0.03, BH, 0.04]); }
  const ey = by + 0.5 + BH;
  sl.color = SLATE; sl.pushAt([0, ey, 0], 90); sl.gable([0, 0, 0], bd * 2, bw * 2, rise, 0.35, 0.04); sl.pop();
  pk.color = cmul(PLANK, 0.9); pk.tri([-bw, ey, bd], [bw, ey, bd], [0, ey + rise, bd]); pk.tri([bw, ey, -bd], [-bw, ey, -bd], [0, ey + rise, -bd]);
  pl.color = [0.12, 0.1, 0.1]; pl.box([0.9, by + 2.2, bd + 0.02], [0.55, 0.7, 0.04]); pl.box([-bw - 0.02, by + 3.4, 0.3], [0.04, 0.7, 0.55]);
  // steps up the back, and the tail pole that turns the mill into the wind
  Props.ladder(w, [0, 0, -5.6], [0, by + 0.9, -bd - 0.1]);
  pk.color = DARK; pk.beam([0.9, by + 1.2, -bd], [1.6, 0.5, -6.6], 0.16, 0.16); pk.beam([1.6, 0, -6.6], [1.6, 0.9, -6.6], 0.14, 0.14);
  pk.box([0, by + 0.95, -bd - 0.55], [1.5, 0.08, 1.1]);
  Props.sack(w, [2.2, 0, 2.6], 1, 3); Props.sack(w, [2.7, 0, 2.2], 0.9, 6); Props.barrel(w, [-2.4, 0, 2.5], 0.9);
  feat.spinner(mpoint(m, [0, by + 0.5 + BH - 0.9, bd + 0.55]), lot.yawDeg, 0.42, sails);
  feat.poi(mpoint(m, [0, 7, 0]), 'windmill');
  lot.eaves = ey; lot.ridge = ey + rise; w.place(IDENT);
}

/** A timber landing stage on the far bank, opposite the quay. */
function dock(w, plan, feat, rng) {
  const z = 34, m = trs([plan.canalX(z) + CANAL_HALF, 0, z], euler(0, 270, 0)); w.place(m);   // local +z reaches out over the water
  const pk = w.B('planks'), pl = w.B('plain'), zl = -3.6, zw = 1.5, hx = 3.6, Y = 0.24;
  for (let i = 0; i < 16; i++) { const x = -hx + 0.225 + i * 0.45; pk.color = rng.jitter(cmul(PLANK, 0.9), 0.05); pk.box([x, Y, (zl + zw) * 0.5], [0.42, 0.09, zw - zl + rng.range(-0.12, 0.12)], 1, 1, true); }
  pk.color = DARK;
  for (const x of [-hx + 0.2, 0, hx - 0.2]) {
    pk.rod([x, WATER_LEVEL - 1.3, zw - 0.15], [x, 1.15, zw - 0.15], 0.15, 7, 0.13); pk.rod([x, WATER_LEVEL - 1.3, 0.2], [x, Y, 0.2], 0.13, 7);
    pk.beam([x, Y - 0.12, zl], [x, Y - 0.12, zw], 0.16, 0.16);
    pk.beam([x, WATER_LEVEL + 0.15, 0.2], [x, Y - 0.2, zw - 0.15], 0.09, 0.09);
  }
  pk.beam([-hx, Y - 0.28, zw - 0.15], [hx, Y - 0.28, zw - 0.15], 0.14, 0.14);
  pk.beam([-hx + 0.2, WATER_LEVEL + 0.2, zw - 0.15], [0, Y - 0.35, zw - 0.15], 0.08, 0.08); pk.beam([hx - 0.2, WATER_LEVEL + 0.2, zw - 0.15], [0, Y - 0.35, zw - 0.15], 0.08, 0.08);
  Props.ladder(w, [2.3, WATER_LEVEL - 0.3, zw + 0.42], [2.3, Y + 0.5, zw + 0.06]);
  for (const x of [-2.6, 1.2]) { pk.color = DARK; pk.cylinder([x, Y, zw - 0.55], 0.14, 0.55, 7, 0.17); pl.color = [0.66, 0.58, 0.42]; pl.lathe([x, Y + 0.12, zw - 0.55], [[0.2, 0], [0.24, 0.07], [0.2, 0.14]], 8); }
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
    const p = [bx + e * (BRIDGE_REACH + 0.25), 0, BRIDGE_Z + s * (BRIDGE_HALF - 0.2)];
    mt.color = IRON; mt.cylinder(p, 0.12, 0.3, 6, 0.07); mt.rod(add(p, [0, 0.3, 0]), add(p, [0, 2.75, 0]), 0.045, 6);
    w.place(trs(add(p, [0, 2.75, 0]), euler(0, s > 0 ? 180 : 0, 0))); lantern(w, [0, 0, 0.3]); w.place(IDENT);
    feat.lamp([p[0], 2.3, p[2] - s * 0.5], 8, false, 'street');
  }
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
  if ((lot = site(plan, [-56, -30], 62, 8.6, 15.5))) chapel(w, lot, feat, rng);
  if ((lot = site(plan, [32, -62], 270, 13.4, 8.4))) marketHall(w, lot, feat, rng);
  if ((lot = site(plan, [16, 60], 270, 8, 6.5, { storeys: 2, kind: 'guard', seed: 31, stone: true, roof: 'slate' }))) guardhouse(w, lot, feat, rng, plan);
  if ((lot = site(plan, [38, -12], 0, 9, 7.5, { storeys: 3, kind: 'shop', seed: 53, stone: true, roof: 'slate' }))) { buildHouse(w, lot, feat); w.place(IDENT); }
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
