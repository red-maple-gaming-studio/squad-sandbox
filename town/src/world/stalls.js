// Market stalls. Each trade has its own shelter, canopy colours and hand-placed wares, so no two look alike.
import { add, sub, mul, lerp3, up, down, cmul, WHITE, euler, trs, mpoint } from './meshbuilder.js';
import { TRADES } from './plan.js';
import * as Props from './props.js';

// Maple Ink canopies: one muted colour striped with cream, as on the market stall sheet (burgundy first).
const CREAM = [0.93, 0.88, 0.74];
const Canopies = [
  [[0.55, 0.22, 0.2], CREAM], [[0.38, 0.45, 0.53], CREAM],
  [[0.74, 0.6, 0.36], CREAM], [[0.5, 0.38, 0.28], [0.88, 0.81, 0.66]],
  [[0.44, 0.49, 0.34], CREAM], [[0.52, 0.42, 0.32], [0.84, 0.76, 0.6]],
  [[0.88, 0.8, 0.58], [0.88, 0.8, 0.58]], [[0.84, 0.76, 0.58], [0.84, 0.76, 0.58]],
  [[0.56, 0.3, 0.25], CREAM], [[0.34, 0.37, 0.44], [0.84, 0.76, 0.58]],
  [[0.66, 0.43, 0.27], CREAM], [[0.44, 0.49, 0.34], [0.82, 0.74, 0.56]],
  [[0.52, 0.34, 0.24], [0.86, 0.78, 0.6]], [[0.55, 0.22, 0.2], [0.84, 0.76, 0.58]],
];
const Wood = [0.76, 0.62, 0.45], Dark = [0.48, 0.37, 0.27];

/** Build one stall. `spot` is the plan's internal stall record: { pos: [x, z], yawDeg, trade }. */
export function buildStall(w, spot, feat, rng) {
  const m = trs([spot.pos[0], 0.04, spot.pos[1]], euler(rng.range(-1, 1), spot.yawDeg, rng.range(-1, 1)));
  w.place(m);
  const pk = w.B('planks'), cl = w.B('clothsway'), pl = w.B('plain');
  const can = Canopies[spot.trade % Canopies.length];
  const type = spot.trade % 5, cw = 2.7 + (spot.trade % 3) * 0.25, top = 0.92;

  // counter
  if (type === 2) {
    // a hand cart pulled up as a stall
    pk.color = Wood; pk.box([0, top - 0.04, 0.2], [cw, 0.08, 1.0], 1, 1, true);
    pk.color = Dark; pk.box([0, top + 0.1, -0.3], [cw, 0.2, 0.04]); pk.box([-cw * 0.5, top + 0.1, 0.2], [0.04, 0.2, 1]); pk.box([cw * 0.5, top + 0.1, 0.2], [0.04, 0.2, 1]);
    Props.wheel(w, [-cw * 0.5 - 0.1, 0.5, 0.2], [1, 0, 0], 0.5); Props.wheel(w, [cw * 0.5 + 0.1, 0.5, 0.2], [1, 0, 0], 0.5);
    pk.color = Dark; pk.beam([-0.5, top - 0.1, -0.3], [-0.6, 0.02, -1.9], 0.05, 0.05); pk.beam([0.5, top - 0.1, -0.3], [0.6, 0.02, -1.9], 0.05, 0.05);
  } else if (type === 0 || type === 3) {
    // the market stall sheet: a plank counter with a back shelf, crates and a sack stowed under it
    pk.color = [0.66, 0.5, 0.36]; pk.box([0, top - 0.04, 0.2], [cw + 0.2, 0.08, 1.15], 1, 1, true); pk.box([0, 0.5, -0.2], [cw, 0.05, 0.4]); pk.box([0, 0.5, 0.02], [cw, 0.8, 0.04]);
    for (let i = 0; i < 2; i++) Props.crate(w, [-cw * 0.22 + i * 0.68, 0, 0.38], 0.6, 0, [0.7, 0.53, 0.38]); Props.sack(w, [cw * 0.36, 0, 0.42], 0.95, spot.trade);
  } else {
    Props.table(w, [0, 0, 0.25], 0, cw, 0.95, top);
    { cl.color = cmul(can[1], 0.9); cl.sway = [0, rng.value]; cl.cloth([cw * 0.5, top - 0.02, 0.74], [-cw * 0.5, top - 0.02, 0.74], 0.55, 0.12, 5); }
  }

  // shelter
  const ph = 2.35, hx = cw * 0.5 + 0.15;
  const post = (x, z, h) => { pk.color = Dark; pk.beam([x, 0, z], [x, h, z], 0.08, 0.08); };
  // stripes ending in a scalloped edge
  const scallops = (a, b, n) => { for (let i = 0; i < n; i++) { const p = lerp3(a, b, i / n), q = lerp3(a, b, (i + 1) / n), d = sub(q, p); cl.color = can[i % 2];
    cl.quadUV(p, q, add(q, down(0.13)), add(p, down(0.13)), [0, 0], [1, 0], [1, 1], [0, 1], 0.18, 0.4); cl.quadUV(add(p, down(0.13)), add(q, down(0.13)), add(add(p, mul(d, 0.76)), down(0.23)), add(add(p, mul(d, 0.24)), down(0.23)), [0, 0], [1, 0], [1, 1], [0, 1], 0.4, 0.6); } };
  const stripe = (a, b, c, d, n, swayEdge) => {
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n; cl.color = cmul(can[i % 2], rng.range(0.92, 1.04));
      cl.quadUV(lerp3(a, b, u0), lerp3(a, b, u1), lerp3(d, c, u1), lerp3(d, c, u0), [u0, 0], [u1, 0], [u1, 1], [u0, 1], 0.03, swayEdge);
    }
  };
  cl.sway = [0, rng.value];
  switch (type) {
    case 0: case 3: { // pitched canopy on a braced oak frame, after the market stall sheet
      const zf = 0.95, zb = -0.75, zm = (zf + zb) * 0.5, e = ph - 0.1, r = ph + 0.75, n = 13;
      pk.color = [0.66, 0.5, 0.36];
      for (const s of [-1, 1]) {
        const x = s * hx, B = (a, b, t = 0.1) => pk.beam(a, b, t, t);
        B([x, 0, zf], [x, e, zf], 0.11); B([x, 0, zb], [x, e, zb], 0.11); B([x, 0.06, zb], [x, 0.06, zf]); B([x, e, zb - 0.1], [x, e, zf + 0.1]);
        B([x, 0.95, zf], [x, e - 0.1, zb], 0.08); B([x, e, zm], [x, r - 0.06, zm], 0.09);
        B([x, e - 0.12, zf + 0.3], [x, r - 0.06, zm], 0.08); B([x, e - 0.12, zb - 0.3], [x, r - 0.06, zm], 0.08);
        B([x, e - 0.5, zf], [x - s * 0.5, e, zf], 0.07); B([x, e - 0.5, zb], [x - s * 0.5, e, zb], 0.07);
      }
      pk.beam([-hx - 0.25, r - 0.05, zm], [hx + 0.25, r - 0.05, zm], 0.09, 0.09); pk.beam([-hx, e, zf], [hx, e, zf], 0.09, 0.09); pk.beam([-hx, e, zb], [hx, e, zb], 0.09, 0.09);
      const X = hx + 0.25, F = [e - 0.1, zf + 0.4], K = [e - 0.1, zb - 0.4];
      stripe([-X, r, zm], [X, r, zm], [X, F[0], F[1]], [-X, F[0], F[1]], n, 0.18); stripe([X, r, zm], [-X, r, zm], [-X, K[0], K[1]], [X, K[0], K[1]], n, 0.18);
      scallops([-X, F[0], F[1]], [X, F[0], F[1]], n); scallops([X, K[0], K[1]], [-X, K[0], K[1]], n);
      break;
    }
    case 1: // lean-to with a boarded back
      post(-hx, -0.8, ph + 0.5); post(hx, -0.8, ph + 0.5); post(-hx, 1.0, ph - 0.3); post(hx, 1.0, ph - 0.3);
      pk.color = cmul(Wood, 0.85); pk.box([0, 1.5, -0.82], [cw + 0.3, 1.7, 0.05]);
      stripe([-hx - 0.2, ph + 0.55, -0.95], [hx + 0.2, ph + 0.55, -0.95], [hx + 0.2, ph - 0.3, 1.3], [-hx - 0.2, ph - 0.3, 1.3], 6, 0.2);
      stripe([-hx - 0.2, ph - 0.3, 1.3], [hx + 0.2, ph - 0.3, 1.3], [hx + 0.2, ph - 0.62, 1.32], [-hx - 0.2, ph - 0.62, 1.32], 6, 0.7);
      break;
    case 2: { // parasol over the cart
      const foot = [-0.2, 0, -0.55], uh = 2.7, ur = 1.7;
      pk.color = Dark; pk.rod(foot, add(foot, up(uh)), 0.045, 6);
      const tip = add(add(foot, up(uh)), [0, 0, 0.5]), seg = 10;
      for (let i = 0; i < seg; i++) {
        const a0 = (i * Math.PI * 2) / seg, a1 = ((i + 1) * Math.PI * 2) / seg; cl.color = can[i % 2];
        const e0 = add(tip, [Math.cos(a0) * ur, -0.62, Math.sin(a0) * ur]), e1 = add(tip, [Math.cos(a1) * ur, -0.62, Math.sin(a1) * ur]);
        cl.quadUV(tip, tip, e1, e0, [0, 0], [0, 0], [1, 1], [0, 1], 0.02, 0.16);
        cl.quadUV(e0, e1, add(e1, down(0.2)), add(e0, down(0.2)), [0, 0], [1, 0], [1, 1], [0, 1], 0.16, 0.5);
        pk.rod(add(tip, down(0.02)), add(e0, down(0.02)), 0.012, 3);
      }
      break;
    }
    default: { // peaked tent
      post(-hx, -0.75, ph - 0.1); post(hx, -0.75, ph - 0.1); post(-hx, 1.0, ph - 0.1); post(hx, 1.0, ph - 0.1);
      const apex = [0, ph + 0.95, 0.12], c = [[-hx - 0.2, ph - 0.1, -0.95], [hx + 0.2, ph - 0.1, -0.95], [hx + 0.2, ph - 0.1, 1.2], [-hx - 0.2, ph - 0.1, 1.2]];
      for (let i = 0; i < 4; i++) {
        const a = c[i], b = c[(i + 1) % 4]; cl.color = can[i % 2];
        cl.quadUV(apex, apex, a, b, [0, 0], [0, 0], [1, 1], [0, 1], 0.02, 0.14);
        stripe(b, a, add(a, down(0.3)), add(b, down(0.3)), 5, 0.6);
      }
      cl.color = can[0]; const ks = cl.sway; cl.sway = [0.5, rng.value];
      cl.quadUV(add(apex, up(0.5)), add(apex, up(0.26)), add(apex, [0.45, 0.38, 0]), add(apex, [0.45, 0.38, 0]), [0, 1], [0, 0], [1, 0.5], [1, 0.5], 0, 0.7); cl.sway = ks;
      pk.rod(add(apex, down(0.1)), add(apex, up(0.52)), 0.015, 4);
      break;
    }
  }
  cl.sway = [0, 0];

  goods(w, spot.trade, rng, cw, top, feat, m);
  // a lantern for the evening trade
  const lp = [hx - 0.1, 2.0, 0.95], glow = w.B('glow'), mt = w.B('metal');
  glow.color = [0.62, 0.46, 0.26]; glow.box(lp, [0.13, 0.2, 0.13]);
  mt.color = [0.25, 0.25, 0.26]; mt.box(add(lp, up(0.13)), [0.16, 0.05, 0.16], 0.3, 0.3); mt.rod(add(lp, up(0.15)), add(lp, up(0.34)), 0.01, 4);
  if (type === 2) { pk.color = Dark; pk.rod([hx - 0.1, 0, 0.95], add(lp, up(0.36)), 0.03, 5); }
  feat.lamp(mpoint(m, add(lp, [-0.5, -0.2, 0.3])), 5.5, false, 'stall');
  feat.poi(mpoint(m, [0, 1.05, 0.3]), 'stall');
}

function goods(w, trade, rng, cw, top, feat, m) {
  const pl = w.B('plain'), pk = w.B('planks'), mt = w.B('metal'), cl = w.B('clothsway'), fol = w.B('foliage'), glow = w.B('glow'), fire = w.B('fire'), cloth = w.B('cloth');
  const hx = cw * 0.5 - 0.25, wicker = [0.7, 0.56, 0.34];
  const basket = (p, r, h, c) => { const wk = w.B('wicker'); wk.sway = pl.sway; wk.color = cmul(c, 1.2); wk.lathe(p, [[r * 0.7, 0], [r, h], [r * 0.86, h], [r * 0.6, 0.03], [0, 0.03]], 10); };
  switch (TRADES[trade]) {
    case 'bread': {
      for (let i = 0; i < 3; i++) {
        const b = [-hx + 0.3 + i * 0.75, top, 0.3 + (i % 2) * 0.12]; basket(b, 0.3, 0.14, wicker);
        for (let k = 0; k < 6; k++) { pl.color = rng.jitter([0.82, 0.56, 0.26], 0.07); const x = rng.range(-0.15, 0.15), z = rng.range(-0.15, 0.15); pl.blob(add(b, [x, 0.12 + k * 0.012, z]), i === 1 ? [0.07, 0.06, 0.2] : [0.12, 0.08, 0.12], k + i * 7, 0.15, 3, 6); }
      }
      for (let k = 0; k < 5; k++) { pl.color = rng.jitter([0.76, 0.5, 0.24], 0.06); pl.pushRot([hx - 0.1, top + 0.05 + k * 0.01, 0.05 + k * 0.11], euler(0, 80 + rng.range(-8, 8), 0)); pl.blob([0, 0, 0], [0.06, 0.05, 0.34], k, 0.1, 3, 6); pl.pop(); }
      pl.color = [0.88, 0.68, 0.38]; for (let k = 0; k < 3; k++) pl.lathe([-hx + 0.1 + k * 0.2, top, -0.05], [[0.07, 0], [0.11, 0.03], [0.07, 0.06]], 8);
      break;
    }
    case 'pottery': {
      for (let i = 0; i < 9; i++) { pl.color = rng.jitter(rng.pick([0.72, 0.42, 0.28], [0.84, 0.72, 0.52], [0.32, 0.44, 0.5], [0.56, 0.6, 0.4]), 0.05); const z = 0.1 + rng.range(0, 0.5), r = rng.range(0.09, 0.15), h = rng.range(0.16, 0.34); Props.pot(pl, [-hx + i * ((2 * hx) / 8), top, z], r, h, i % 4); }
      for (let i = 0; i < 4; i++) { pl.color = rng.jitter([0.68, 0.4, 0.28], 0.05); const r = rng.range(0.2, 0.28), h = rng.range(0.45, 0.7); Props.pot(pl, [-hx - 0.2 + i * 0.55, -0.02, 1.0 + (i % 2) * 0.2], r, h, i % 2 === 0 ? 0 : 3); }
      break;
    }
    case 'toys': {
      for (let i = 0; i < 4; i++) {   // wooden horses on wheels
        const p = [-hx + 0.2 + i * 0.42, top, 0.5]; pl.color = rng.pick([0.8, 0.3, 0.25], [0.3, 0.5, 0.7], [0.9, 0.8, 0.4], [0.4, 0.6, 0.4]);
        pl.box(add(p, [0, 0.14, 0]), [0.07, 0.09, 0.2]); pl.boxRot(add(p, [0, 0.23, 0.09]), [0.05, 0.14, 0.06], euler(25, 0, 0)); pl.box(add(p, [0, 0.06, 0]), [0.09, 0.03, 0.24]);
        pl.color = [0.3, 0.22, 0.16]; for (const dz of [-0.08, 0.08]) { pl.pushRot(add(p, [0, 0.035, dz]), euler(0, 0, 90)); pl.cylinder([0, -0.06, 0], 0.035, 0.12, 6); pl.pop(); }
      }
      for (let i = 0; i < 5; i++) {   // spinning tops lying about
        pl.color = rng.pick([0.85, 0.3, 0.3], [0.95, 0.8, 0.3], [0.3, 0.6, 0.7]);
        pl.pushRot([hx - 0.7 + i * 0.17, top + 0.02, 0.15], euler(rng.range(-30, 30), 0, rng.range(40, 80))); pl.lathe([0, 0, 0], [[0, 0], [0.06, 0.08], [0.03, 0.11], [0.008, 0.17]], 7); pl.pop();
      }
      for (let i = 0; i < 4; i++) {   // pinwheels on sticks, trembling in the wind
        const p = [-hx + 0.5 + i * 0.6, top, -0.05], hub = add(p, [0, 0.55, 0.02]); pk.color = Dark; pk.rod(p, add(p, up(0.55)), 0.008, 3);
        cl.sway = [0.15, rng.value];
        for (let b = 0; b < 4; b++) {
          cl.color = b % 2 === 0 ? [0.9, 0.3, 0.3] : [0.95, 0.85, 0.4]; const a = (b * Math.PI) / 2;
          const d = add(hub, [Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0]), e = add(hub, [Math.cos(a + 1) * 0.08, Math.sin(a + 1) * 0.08, 0.02]);
          cl.quadUV(hub, d, e, e, [0, 0], [1, 0], [1, 1], [1, 1]);
        }
        cl.sway = [0, 0];
      }
      for (let i = 0; i < 3; i++) { pl.color = [0.9, 0.85, 0.7]; const p = [hx - 0.2 - i * 0.2, top, 0.55]; pl.cylinder(p, 0.035, 0.13, 6, 0.045); pl.color = [0.85, 0.65, 0.5]; pl.blob(add(p, up(0.17)), [0.04, 0.04, 0.04], i, 0.05, 3, 6); }
      break;
    }
    case 'cloth': {
      const bolts = [[0.65, 0.2, 0.2], [0.2, 0.32, 0.6], [0.85, 0.7, 0.25], [0.3, 0.5, 0.35], [0.9, 0.87, 0.8], [0.5, 0.28, 0.5], [0.82, 0.45, 0.2]];
      for (let i = 0; i < 7; i++) { cloth.color = bolts[i]; cloth.pushRot([-hx + 0.1 + i * 0.2 + (i > 3 ? 0.5 : 0), top + 0.07 + (i % 2) * 0.13, 0.3], euler(90, rng.range(-8, 8), 0)); cloth.cylinder([0, -0.4, 0], 0.075, 0.8, 8); cloth.pop(); }
      for (let i = 0; i < 4; i++) { cloth.color = cmul(bolts[(i + 2) % 7], 1.05); cloth.box([hx - 0.25, top + 0.03 + i * 0.055, 0.15 + i * 0.02], [0.42, 0.05, 0.5]); }
      pk.color = Dark; pk.rod([-hx - 0.2, 2.05, -0.6], [hx + 0.2, 2.05, -0.6], 0.02, 4);
      for (let i = 0; i < 4; i++) { cl.color = bolts[(i * 2 + 1) % 7]; cl.sway = [0, rng.value]; const x = -hx + i * ((2 * hx) / 4); cl.cloth([x + 0.55, 2.05, -0.6], [x, 2.05, -0.6], rng.range(0.9, 1.3), 0.5, 3); }
      cl.sway = [0, 0];
      break;
    }
    case 'fruit': {
      const fruit = [[0.8, 0.2, 0.16], [0.55, 0.7, 0.25], [0.92, 0.72, 0.2], [0.45, 0.2, 0.4]];
      for (let i = 0; i < 4; i++) {
        const c = [-hx + 0.25 + (i * (2 * hx - 0.5)) / 3, top, 0.3]; pk.color = cmul(Wood, 0.9);
        pk.pushRot(add(c, [0, 0.1, 0]), euler(-14, 0, 0)); pk.box([0, 0, 0], [0.52, 0.14, 0.5]); pk.pop();
        for (let k = 0; k < 16; k++) { pl.color = rng.jitter(fruit[i], 0.08); const x = rng.range(-0.2, 0.2), y = 0.2 + rng.range(0, 0.07), z = rng.range(-0.2, 0.18), s = i === 3 ? 0.04 : 0.055; pl.blob(add(c, [x, y, z]), [s, s, s], k, 0.1, 3, 6); }
      }
      Props.crate(w, [-hx, 0, 1.05], 0.4, 12);
      for (let k = 0; k < 9; k++) { pl.color = rng.jitter(fruit[1], 0.08); const x = -hx + rng.range(-0.14, 0.14), z = 1.05 + rng.range(-0.18, 0.18); pl.blob([x, 0.44, z], [0.055, 0.055, 0.055], k, 0.1, 3, 6); }
      break;
    }
    case 'tools': {
      pk.color = cmul(Wood, 0.8); pk.box([0, 1.55, -0.72], [cw, 1.0, 0.04]);
      for (let i = 0; i < 6; i++) {
        const x = -hx + i * ((2 * hx) / 5); pk.color = Wood; pk.beam([x, 1.2, -0.67], [x, 1.95, -0.67], 0.03, 0.03); mt.color = [0.33, 0.33, 0.36];
        if (i % 3 === 0) mt.box([x, 1.93, -0.67], [0.2, 0.09, 0.07]); else if (i % 3 === 1) mt.box([x + 0.06, 1.9, -0.67], [0.16, 0.2, 0.02]); else mt.box([x, 1.75, -0.66], [0.12, 0.5, 0.012]);
      }
      for (let i = 0; i < 5; i++) { mt.color = [0.3, 0.3, 0.32]; mt.pushRot([-hx + 0.2 + i * 0.14, top + 0.01 + i * 0.012, 0.45], euler(0, rng.int(0, 90), 0)); mt.lathe([0, 0, 0], [[0.07, 0], [0.095, 0.015], [0.07, 0.03]], 8, 1, 290); mt.pop(); }
      pk.color = Wood; pk.box([0.2, top + 0.05, 0.3], [0.4, 0.1, 0.3]); mt.color = [0.4, 0.4, 0.42]; mt.box([0.2, top + 0.1, 0.3], [0.34, 0.02, 0.24]);
      for (let i = 0; i < 3; i++) { pk.color = Wood; const a = [hx - 0.6 + i * 0.25, top + 0.03, 0.1], b = add(a, [0.05, 0, 0.5]); pk.rod(a, b, 0.018, 5); mt.color = [0.33, 0.33, 0.36]; mt.box(b, [0.12, 0.05, 0.05]); }
      pk.color = Wood; pk.rod([hx + 0.2, 0, 0.9], [hx + 0.25, 1.8, 0.4], 0.02, 5); mt.color = [0.35, 0.35, 0.38]; mt.boxRot([hx + 0.05, 1.75, 0.42], [0.5, 0.06, 0.02], euler(0, 0, 20));
      break;
    }
    case 'cheese': {
      for (let i = 0; i < 5; i++) {
        pl.color = rng.jitter([0.92, 0.76, 0.34], 0.06); const r = rng.range(0.13, 0.2); pl.cylinder([-hx + 0.2 + i * 0.42, top, 0.42], r, 0.1, 12);
        if (i % 2 === 0) { pl.color = rng.jitter([0.8, 0.5, 0.2], 0.05); pl.cylinder([-hx + 0.2 + i * 0.42, top + 0.1, 0.42], r * 0.8, 0.09, 12); }
      }
      pl.color = [0.96, 0.86, 0.5];
      for (let i = 0; i < 3; i++) { pl.pushRot([hx - 0.5 + i * 0.2, top, 0.1], euler(0, rng.int(0, 180), 0)); pl.tri([0, 0.08, 0], [0.16, 0.08, 0.05], [0.16, 0.08, -0.05]); pl.box([0.1, 0.04, 0], [0.12, 0.08, 0.07], 1, 1); pl.pop(); }
      {
        const b = [hx - 0.15, top, 0.5]; basket(b, 0.22, 0.12, wicker);
        for (let k = 0; k < 12; k++) { pl.color = rng.jitter([0.95, 0.9, 0.8], 0.03); const x = rng.range(-0.13, 0.13), y = 0.11 + rng.range(0, 0.03), z = rng.range(-0.13, 0.13); pl.blob(add(b, [x, y, z]), [0.03, 0.038, 0.03], k, 0.02, 3, 6); }
      }
      pl.color = [0.9, 0.88, 0.82]; pl.cylinder([-hx + 0.2, top, 0.0], 0.09, 0.2, 8, 0.07);
      break;
    }
    case 'fish': {
      pl.color = [0.7, 0.72, 0.72]; pl.pushRot([0, top + 0.03, 0.3], euler(-9, 0, 0)); pl.box([0, 0, 0], [cw - 0.3, 0.05, 0.7]); pl.pop();
      for (let i = 0; i < 12; i++) {
        pl.color = rng.jitter([0.62, 0.68, 0.72], 0.05); const row = Math.floor(i / 6), p = [-hx + 0.15 + ((i % 6) * (2 * hx - 0.3)) / 5, top + 0.09 - row * 0.04, 0.14 + row * 0.32];
        pl.pushRot(p, euler(0, 70 + rng.range(-14, 14), 0)); pl.blob([0, 0, 0], [0.045, 0.025, 0.16], i, 0.08, 3, 6);
        pl.tri([0, 0, -0.15], [0, 0.05, -0.23], [0, -0.05, -0.23]); pl.tri([0, 0, -0.15], [0, -0.05, -0.23], [0, 0.05, -0.23]); pl.pop();
      }
      Props.barrel(w, [hx + 0.25, 0, 1.0], 0.85); pl.color = [0.25, 0.36, 0.4]; pl.cylinder([hx + 0.25, 0.72, 1.0], 0.26, 0.02, 10);
      pk.color = Dark; pk.rod([-hx, 2.0, -0.6], [hx, 2.0, -0.6], 0.015, 4);
      for (let i = 0; i < 7; i++) { pl.color = rng.jitter([0.66, 0.56, 0.4], 0.05); pl.sway = [0.08, rng.value]; pl.blob([-hx + 0.2 + (i * (2 * hx - 0.4)) / 6, 1.82, -0.6], [0.035, 0.16, 0.02], i, 0.1, 3, 5); }
      pl.sway = [0, 0];
      break;
    }
    case 'flowers': {
      const petals = [[0.9, 0.3, 0.3], [0.96, 0.82, 0.3], [0.8, 0.5, 0.82], [0.96, 0.95, 0.9], [0.95, 0.6, 0.3], [0.5, 0.55, 0.9]];
      for (let i = 0; i < 7; i++) {
        const p = i < 5 ? [-hx + 0.15 + (i * (2 * hx - 0.3)) / 4, top, 0.3 + (i % 2) * 0.2] : [-hx + (i - 5) * 0.7, 0, 1.1];
        pl.sway = [0, 0]; pl.color = [0.7, 0.42, 0.3]; pl.cylinder(p, 0.1, 0.2, 8, 0.14);
        fol.color = WHITE; fol.sway = [0, rng.value]; fol.blob(add(p, up(0.34)), [0.2, 0.16, 0.2], i, 0.3, 3, 6, 0.25);
        const pc = petals[i % petals.length];
        for (let k = 0; k < 9; k++) { pl.color = rng.jitter(pc, 0.06); pl.sway = [0.1, 0]; const x = rng.range(-0.16, 0.16), y = 0.42 + rng.range(0, 0.12), z = rng.range(-0.16, 0.16); pl.blob(add(p, [x, y, z]), [0.045, 0.045, 0.045], k, 0.2, 2, 5); }
      }
      pl.sway = [0, 0]; fol.sway = [0, 0];
      pk.color = Dark; pk.rod([-hx, 2.0, -0.6], [hx, 2.0, -0.6], 0.015, 4);
      for (let i = 0; i < 6; i++) { fol.color = rng.jitter([0.8, 0.85, 0.6], 0.08); fol.sway = [0.1, rng.value]; fol.blob([-hx + 0.2 + (i * (2 * hx - 0.4)) / 5, 1.8, -0.6], [0.07, 0.2, 0.07], i, 0.3, 3, 5); }
      fol.sway = [0, 0];
      break;
    }
    case 'candles': {
      for (let i = 0; i < 16; i++) { pl.color = rng.jitter([0.93, 0.88, 0.7], 0.03); const p = [-hx + 0.1 + (i % 8) * 0.13, top, 0.2 + Math.floor(i / 8) * 0.16]; pl.cylinder(p, 0.017, rng.range(0.14, 0.28), 6); }
      for (let i = 0; i < 3; i++) { pl.color = [0.9, 0.84, 0.66]; pl.pushRot([-hx + 0.3 + i * 0.4, top + 0.05, 0.62], euler(0, rng.int(-20, 20), 90)); pl.cylinder([0, -0.15, 0], 0.045, 0.3, 7); pl.pop(); }
      for (let i = 0; i < 4; i++) {
        const p = [hx - 0.1 - i * 0.36, top, 0.3 + (i % 2) * 0.22]; mt.color = [0.3, 0.28, 0.24];
        mt.box(add(p, up(0.015)), [0.14, 0.03, 0.14]); mt.box(add(p, up(0.26)), [0.15, 0.04, 0.15], 0.3, 0.3);
        glow.color = [0.66, 0.5, 0.28]; glow.box(add(p, up(0.135)), [0.11, 0.21, 0.11]);
      }
      feat.lamp(mpoint(m, [hx - 0.6, top + 0.5, 0.6]), 4.5, false, 'stall');
      break;
    }
    case 'spices': {
      const sp = [[0.85, 0.6, 0.12], [0.7, 0.2, 0.12], [0.45, 0.3, 0.18], [0.82, 0.76, 0.56], [0.5, 0.56, 0.25], [0.9, 0.82, 0.3]];
      const sc = (pts, s) => pts.map(q => [q[0] * s, q[1] * s]);
      for (let i = 0; i < 6; i++) {
        const p = i < 4 ? [-hx + 0.2 + (i * (2 * hx - 0.4)) / 3, top, 0.35] : [-0.5 + (i - 4) * 1.0, 0, 1.05], s = i < 4 ? 0.62 : 1;
        cloth.color = [0.8, 0.72, 0.55]; cloth.lathe(p, sc([[0.2, 0], [0.27, 0.2], [0.24, 0.36], [0.27, 0.4]], s), 9);
        pl.color = sp[i]; pl.lathe(p, sc([[0.24, 0.35], [0.12, 0.43], [0, 0.46]], s), 9);
      }
      mt.color = [0.6, 0.5, 0.25]; mt.rod([hx - 0.2, top, 0], [hx - 0.2, top + 0.4, 0], 0.012, 4); mt.rod([hx - 0.42, top + 0.4, 0], [hx + 0.02, top + 0.4, 0], 0.01, 4);
      for (const dx of [-0.22, 0.22]) { mt.lathe([hx - 0.2 + dx, top + 0.2, 0], [[0, 0], [0.08, 0.02]], 8); mt.rod([hx - 0.2 + dx, top + 0.4, 0], [hx - 0.2 + dx, top + 0.22, 0], 0.004, 3); }
      break;
    }
    case 'baskets': {
      for (let i = 0; i < 5; i++) { const p = [-hx + 0.2 + i * 0.5, top, 0.35]; for (let k = 0; k < 1 + (i % 3); k++) basket(add(p, up(k * 0.07)), 0.2 - (i % 2) * 0.04, 0.16, rng.jitter(wicker, 0.07)); }
      for (let i = 0; i < 3; i++) basket([-hx + i * 0.75, 0, 1.1], 0.32, 0.3 + i * 0.1, rng.jitter(wicker, 0.06));
      for (let i = 0; i < 3; i++) { pl.color = [0.72, 0.62, 0.42]; for (let k = 0; k < 4; k++) pl.lathe([hx - 0.2 - i * 0.36, top + k * 0.045, 0.0], [[0.11, 0], [0.15, 0.025], [0.11, 0.05]], 9); }
      pk.color = Dark; pk.rod([-hx, 2.0, -0.6], [hx, 2.0, -0.6], 0.015, 4);
      for (let i = 0; i < 4; i++) { pl.sway = [0.06, rng.value]; basket([-hx + 0.3 + i * 0.65, 1.7, -0.6], 0.15, 0.2, rng.jitter(wicker, 0.06)); pl.rod([-hx + 0.3 + i * 0.65, 1.9, -0.6], [-hx + 0.3 + i * 0.65, 2.0, -0.6], 0.006, 3); }
      pl.sway = [0, 0];
      break;
    }
    case 'leather': {
      for (let i = 0; i < 5; i++) {   // pairs of boots
        const p = [-hx + 0.15 + i * 0.33, top, 0.45]; pl.color = rng.jitter([0.42, 0.28, 0.18], 0.06);
        for (const dx of [-0.06, 0.06]) { pl.cylinder(add(p, [dx, 0, 0]), 0.045, 0.24, 7, 0.055); pl.blob(add(p, [dx, 0.04, 0.07]), [0.045, 0.04, 0.09], i, 0.05, 3, 6); }
      }
      pk.color = Dark; pk.rod([-hx, 2.0, -0.6], [hx, 2.0, -0.6], 0.015, 4);
      for (let i = 0; i < 7; i++) { cl.color = rng.jitter([0.45, 0.3, 0.2], 0.08); cl.sway = [0, rng.value]; const x = -hx + 0.1 + (i * (2 * hx - 0.2)) / 6; cl.cloth([x + 0.06, 2.0, -0.6], [x, 2.0, -0.6], rng.range(0.7, 1.0), 0.25, 1); }
      cl.sway = [0, 0];
      cloth.color = [0.62, 0.46, 0.3]; cloth.blob([hx - 0.35, top + 0.05, 0.3], [0.36, 0.05, 0.3], 4, 0.3, 3, 8); cloth.color = [0.5, 0.34, 0.22]; cloth.blob([hx - 0.3, top + 0.1, 0.25], [0.3, 0.04, 0.26], 6, 0.3, 3, 8);
      for (let i = 0; i < 3; i++) { pl.color = rng.jitter([0.5, 0.34, 0.2], 0.05); pl.blob([0.1 + i * 0.2, top + 0.06, 0.1], [0.08, 0.06, 0.06], i, 0.2, 3, 6); }
      break;
    }
    case 'pies': {
      {   // cauldron over a brazier, pies cooling on the counter
        const b = [hx + 0.75, 0, 0.1]; mt.color = [0.22, 0.22, 0.24];
        for (let i = 0; i < 3; i++) { const a = i * 2.094; mt.rod(add(b, [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35]), add(b, [0, 1.5, 0]), 0.018, 4); }
        mt.lathe(b, [[0, 0.35], [0.2, 0.38], [0.3, 0.55], [0.27, 0.72], [0.3, 0.75]], 10);
        pl.color = [0.55, 0.34, 0.16]; pl.cylinder(add(b, up(0.7)), 0.26, 0.02, 10);
        fire.color = [1, 0.4, 0.1]; fire.blob(add(b, up(0.12)), [0.2, 0.1, 0.2], 3, 0.3, 3, 6);
        feat.lamp(mpoint(m, add(b, [0, 0.5, 0.5])), 5.5, true, 'brazier'); feat.steam.push(mpoint(m, add(b, up(0.8)))); feat.hearths.push(mpoint(m, add(b, up(0.15))));
      }
      for (let i = 0; i < 7; i++) { const p = [-hx + 0.15 + (i % 4) * 0.36, top, 0.2 + Math.floor(i / 4) * 0.36]; pl.color = rng.jitter([0.84, 0.62, 0.3], 0.05); pl.lathe(p, [[0.1, 0], [0.13, 0.05], [0.09, 0.075], [0, 0.085]], 9); }
      pl.color = [0.85, 0.8, 0.68]; for (let i = 0; i < 4; i++) pl.lathe([hx - 0.3, top + i * 0.018, 0.5], [[0.05, 0], [0.09, 0.045]], 8);
      break;
    }
  }
}
