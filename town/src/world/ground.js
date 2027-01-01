// The lie of the land: grass, the cobbled square and streets, the canal with its quay, the bridge and the boats.
import { TOWN } from '../render/palette.js';
import { hash01 } from '../core/rng.js';
import { IDENT } from './meshbuilder.js';
import { CANAL_HALF, WATER_LEVEL, BRIDGE_Z, BRIDGE_HALF, BRIDGE_RISE, BRIDGE_REACH } from './plan.js';
import * as Props from './props.js';

const dir2 = (p, i) => { const a = p[Math.min(i + 1, p.length - 1)], b = p[Math.max(i - 1, 0)], x = a[0] - b[0], y = a[1] - b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

/** Grass, the square, the sawdust ring and the streets. */
export function buildGround(w, plan) {
  // grass in a grid fine enough for broad washes of colour to run through it
  const grass = w.B('grass'); grass.color = TOWN.grass; grass.washAmp = 0.3; grass.washFreq = 0.028;
  const G = 8, edgeOf = z => plan.canalX(z);
  for (let z = -260; z < 260; z += 4) {
    const c0 = edgeOf(z), c1 = edgeOf(z + 4), e = CANAL_HALF + 0.45, wEnd = Math.floor((Math.min(c0, c1) - e - 0.5) / G) * G, eStart = Math.ceil((Math.max(c0, c1) + e + 0.5) / G) * G;
    for (let x = -304; x < wEnd; x += G) grass.quad([x, 0, z], [x, 0, z + 4], [x + G, 0, z + 4], [x + G, 0, z]);
    grass.quad([wEnd, 0, z], [wEnd, 0, z + 4], [c1 - e, 0, z + 4], [c0 - e, 0, z]);
    grass.quad([c0 + e, 0, z], [c1 + e, 0, z + 4], [eStart, 0, z + 4], [eStart, 0, z]);
    for (let x = eStart; x < 304; x += G) grass.quad([x, 0, z], [x, 0, z + 4], [x + G, 0, z + 4], [x + G, 0, z]);
  }
  // the square, cut fine so that wear and damp can darken it in patches
  const cob = w.B('square'); cob.color = TOWN.square; cob.washAmp = 0.26; cob.washFreq = 0.09;
  const sq = plan._square, N = 6, fan = (a, b, i, j) => { const u = i / N, v = j / N; return [(a[0] * u + b[0] * v) * 1.06, 0.05, (a[1] * u + b[1] * v) * 1.06]; };
  for (let k = 0; k < sq.length; k++) {
    const a = sq[k], b = sq[(k + 1) % sq.length];
    for (let i = 0; i < N; i++) for (let j = 0; i + j < N; j++) {
      cob.tri(fan(a, b, i, j), fan(a, b, i + 1, j), fan(a, b, i, j + 1));
      if (i + j < N - 1) cob.tri(fan(a, b, i + 1, j), fan(a, b, i + 1, j + 1), fan(a, b, i, j + 1));
    }
  }
  // sawdust where the duellists fight: a ragged ring with scuffed patches kicked out round it
  const saw = w.B('sawdust'); saw.color = [1.04, 1.0, 0.86]; saw.washAmp = 0.22; saw.washFreq = 0.5;
  const patch = (cx, cz, r, seed, n) => {
    for (let i = 0; i < n; i++) {
      const a0 = (i * Math.PI * 2) / n, a1 = ((i + 1) * Math.PI * 2) / n, r0 = r * (0.78 + hash01(i, seed, 5) * 0.4), r1 = r * (0.78 + hash01((i + 1) % n, seed, 5) * 0.4), m0 = r0 * 0.55, m1 = r1 * 0.55;
      const p = (a, q) => [cx + Math.sin(a) * q, 0.07, cz + Math.cos(a) * q];
      saw.tri([cx, 0.07, cz], p(a0, m0), p(a1, m1)); saw.quad(p(a0, m0), p(a0, r0), p(a1, r1), p(a1, m1));
    }
  };
  patch(0, 0, 4.7, 0, 36);
  for (let i = 0; i < 26; i++) { const a = hash01(i, 1, 9) * 6.283, r = 4.6 + hash01(i, 2, 9) * 1.6; patch(Math.sin(a) * r, Math.cos(a) * r, 0.25 + hash01(i, 3, 9) * 0.5, i + 1, 7); }
  // streets: cobbled in town, beaten earth further out; never spilling over the canal bank
  const bank = (p, centre) => {
    const cx = plan.canalX(p[1]), lim = CANAL_HALF + 0.45;
    return centre[0] < plan.canalX(centre[1]) ? [Math.min(p[0], cx - lim), p[1]] : [Math.max(p[0], cx + lim), p[1]];
  };
  for (const s of plan._streets) {
    const pts = s.smooth;
    for (let i = 0; i + 1 < pts.length; i++) {
      const d0 = dir2(pts, i), d1 = dir2(pts, i + 1), n0 = [-d0[1], d0[0]], n1 = [-d1[1], d1[0]];
      const w0 = s.width * 0.5 + 0.5 + hash01(i, s.pts.length, 3) * 0.6, w1 = s.width * 0.5 + 0.5 + hash01(i + 1, s.pts.length, 3) * 0.6;
      const town = Math.hypot((pts[i][0] + pts[i + 1][0]) * 0.5, (pts[i][1] + pts[i + 1][1]) * 0.5) < 82 || s.name === 'Castle Street';
      const b = w.B(town ? 'cobble' : 'dirtroad'); b.color = town ? TOWN.street : TOWN.earth; const y = town ? 0.035 : 0.025;
      const A = bank([pts[i][0] - n0[0] * w0, pts[i][1] - n0[1] * w0], pts[i]), B = bank([pts[i][0] + n0[0] * w0, pts[i][1] + n0[1] * w0], pts[i]);
      const C = bank([pts[i + 1][0] + n1[0] * w1, pts[i + 1][1] + n1[1] * w1], pts[i + 1]), D = bank([pts[i + 1][0] - n1[0] * w1, pts[i + 1][1] - n1[1] * w1], pts[i + 1]);
      b.quad([A[0], y, A[1]], [B[0], y, B[1]], [C[0], y, C[1]], [D[0], y, D[1]]);
    }
  }
}

/** Canal walls and water, the quay, the bridge, moored boats, cargo and the crane. */
export function buildCanal(w, plan, feat, rng) {
  const st = w.B('stone'), water = w.B('water'), h = CANAL_HALF, WL = WATER_LEVEL;
  for (let z = -260; z < 260; z += 4) {
    const c0 = plan.canalX(z), c1 = plan.canalX(z + 4), yb = WL - 0.6;
    st.color = [0.82, 0.8, 0.76];
    st.quad([c0 - h, yb, z], [c0 - h, 0.02, z], [c1 - h, 0.02, z + 4], [c1 - h, yb, z + 4], 0.55, 1);
    st.quad([c1 + h, yb, z + 4], [c1 + h, 0.02, z + 4], [c0 + h, 0.02, z], [c0 + h, yb, z], 0.55, 1);
    st.color = [0.3, 0.33, 0.3];        // the bed, so nothing shows through the water
    st.quad([c0 - h, yb, z], [c1 - h, yb, z + 4], [c1 + h, yb, z + 4], [c0 + h, yb, z]);
    // coping stones
    st.color = [1, 0.98, 0.94];
    st.quad([c0 - h - 0.5, 0.12, z], [c1 - h - 0.5, 0.12, z + 4], [c1 - h + 0.06, 0.12, z + 4], [c0 - h + 0.06, 0.12, z]);
    st.quad([c0 + h - 0.06, 0.12, z], [c1 + h - 0.06, 0.12, z + 4], [c1 + h + 0.5, 0.12, z + 4], [c0 + h + 0.5, 0.12, z]);
    st.quad([c0 - h + 0.06, 0.0, z], [c0 - h + 0.06, 0.12, z], [c1 - h + 0.06, 0.12, z + 4], [c1 - h + 0.06, 0.0, z + 4]);
    st.quad([c1 + h - 0.06, 0.0, z + 4], [c1 + h - 0.06, 0.12, z + 4], [c0 + h - 0.06, 0.12, z], [c0 + h - 0.06, 0.0, z]);
    st.quad([c1 - h - 0.5, 0.0, z + 4], [c1 - h - 0.5, 0.12, z + 4], [c0 - h - 0.5, 0.12, z], [c0 - h - 0.5, 0.0, z]);
    st.quad([c0 + h + 0.5, 0.0, z], [c0 + h + 0.5, 0.12, z], [c1 + h + 0.5, 0.12, z + 4], [c1 + h + 0.5, 0.0, z + 4]);
    water.quadUV([c0 - h, WL, z], [c1 - h, WL, z + 4], [c1 + h, WL, z + 4], [c0 + h, WL, z], [0, z], [0, z + 4], [1, z + 4], [1, z]);
  }

  // quay paving on the west bank
  const q = plan._streets.find(s => s.name === 'Quayside').smooth, pv = w.B('paving'); pv.color = [0.95, 0.93, 0.88];
  for (let i = 0; i + 1 < q.length; i++) {
    const e0 = plan.canalX(q[i][1]) - h - 0.4, e1 = plan.canalX(q[i + 1][1]) - h - 0.4;
    pv.quad([q[i][0] - 3.2, 0.045, q[i][1]], [q[i + 1][0] - 3.2, 0.045, q[i + 1][1]], [e1, 0.045, q[i + 1][1]], [e0, 0.045, q[i][1]]);
  }

  // bridge: a low stone hump with parapets
  const bx = plan.canalX(BRIDGE_Z), seg = 10, R = BRIDGE_REACH, BH = BRIDGE_HALF, cob = w.B('cobble');
  const deckY = u => Math.sin(u * Math.PI) * BRIDGE_RISE + 0.04;
  const archY = u => Math.min(deckY(u) - 0.3, -1.5 + 1.5 * Math.sqrt(Math.sin(Math.min(1, Math.max(0, (u - 0.17) / 0.66)) * Math.PI)));
  cob.color = [0.95, 0.92, 0.88]; st.color = [0.93, 0.9, 0.86];
  for (let i = 0; i < seg; i++) {
    const u0 = i / seg, u1 = (i + 1) / seg, x0 = bx - R + 2 * R * u0, x1 = bx - R + 2 * R * u1, y0 = deckY(u0), y1 = deckY(u1), a0 = archY(u0), a1 = archY(u1);
    cob.quad([x0, y0, BRIDGE_Z - BH], [x0, y0, BRIDGE_Z + BH], [x1, y1, BRIDGE_Z + BH], [x1, y1, BRIDGE_Z - BH]);
    for (let s = -1; s <= 1; s += 2) {
      const z = BRIDGE_Z + s * BH, A = [x0, a0, z], B = [x0, y0 + 0.95, z], C = [x1, y1 + 0.95, z], D = [x1, a1, z];
      if (s < 0) st.quad(A, B, C, D, 0.7, 1); else st.quad(D, C, B, A, 0.7, 1);
      const zi = z - s * 0.4, Bi = [x0, y0 + 0.95, zi], Ci = [x1, y1 + 0.95, zi], Ai = [x0, y0, zi], Di = [x1, y1, zi];
      if (s < 0) { st.quad(Di, Ci, Bi, Ai); st.quad(B, Bi, Ci, C); } else { st.quad(Ai, Bi, Ci, Di); st.quad(C, Ci, Bi, B); }
    }
    st.quad([x0, a0, BRIDGE_Z + BH], [x0, a0, BRIDGE_Z - BH], [x1, a1, BRIDGE_Z - BH], [x1, a1, BRIDGE_Z + BH], 0.5, 0.5);
  }
  for (const s of [-1, 1]) {
    // the parapets' end faces, and what people must not walk through
    for (const e of [-1, 1]) { const x = bx + e * R, z0 = BRIDGE_Z + s * BH, z1 = z0 - s * 0.4, a = [x, 0, z0], b = [x, 0.99, z0], c = [x, 0.99, z1], d = [x, 0, z1]; if (s * e < 0) st.quad(a, b, c, d); else st.quad(d, c, b, a); }
    plan.addBox(bx, BRIDGE_Z + s * (BH - 0.2), 90, 0.2, R, 'parapet');
  }
  feat.poi([bx, 1.2, BRIDGE_Z], 'bridge');

  // moored boats, mooring posts
  const pk = w.B('planks'), bz = [-34, -22, -9, 13, 24, 37, -52];
  for (let i = 0; i < bz.length; i++) {
    const cx = plan.canalX(bz[i]), west = i !== 3 && i !== 6, bxp = cx + (west ? -h + 1.25 : h - 1.25);
    w.place(IDENT);
    const yaw = rng.range(-8, 8) + (i % 2) * 180, bl = rng.range(4.2, 5.6);
    Props.boat(w, [bxp, WL + 0.05, bz[i]], yaw, rng, bl);
    pk.color = [0.4, 0.32, 0.25]; pk.cylinder([cx + (west ? -h - 0.6 : h + 0.6), 0.1, bz[i] + 1.6], 0.13, 0.7, 7);
    // a mooring line from the post to the boat
    const pl = w.B('plain'); pl.color = [0.5, 0.42, 0.3]; pl.rod([cx + (west ? -h - 0.6 : h + 0.6), 0.6, bz[i] + 1.6], [bxp + (west ? -0.5 : 0.5), WL + 0.6, bz[i] + 1.2], 0.015, 4);
    if (i % 2 === 0) feat.poi([bxp, WL + 0.5, bz[i]], 'boat');
  }
  w.place(IDENT);
  // cargo waiting on the quay, close to the water so the way along the quay stays open
  for (let i = 0; i < 9; i++) {
    const z = -40 + i * 8.5 + rng.range(-2, 2); if (Math.abs(z - BRIDGE_Z) < 5) continue;
    const x = plan.canalX(z) - h - rng.range(1.3, 1.9), k = rng.int(0, 4);
    if (k === 0) { Props.barrel(w, [x, 0.05, z]); Props.barrel(w, [x + 0.7, 0.05, z + 0.3], 0.9); Props.barrel(w, [x + 0.2, 0.05, z + 0.95], 1, true, 40); }
    else if (k === 1) { Props.crate(w, [x, 0.05, z], 0.8, rng.int(0, 40)); Props.crate(w, [x + 0.1, 0.85, z], 0.6, rng.int(0, 40)); Props.crate(w, [x - 0.9, 0.05, z + 0.4], 0.65, rng.int(0, 40)); }
    else if (k === 2) { for (let j = 0; j < 4; j++) { const sx = x + rng.range(-0.5, 0.5), sz = z + rng.range(-0.5, 0.5); Props.sack(w, [sx, 0.05 + (j === 3 ? 0.4 : 0), sz], 1, j); } }
    else {
      // nets drying on a frame
      const cl = w.B('cloth'); cl.color = [0.5, 0.55, 0.5]; cl.blob([x, 0.25, z], [0.9, 0.25, 0.7], i, 0.3, 4, 8);
      pk.color = [0.5, 0.4, 0.3]; pk.rod([x - 1.2, 0.1, z - 0.8], [x - 1.0, 2.2, z - 0.8], 0.03, 5); pk.rod([x + 1.2, 0.1, z - 0.8], [x + 1.0, 2.2, z - 0.8], 0.03, 5); pk.rod([x - 1.0, 2.1, z - 0.8], [x + 1.0, 2.1, z - 0.8], 0.02, 4);
      const cs = w.B('clothsway'); cs.color = [0.55, 0.58, 0.5]; cs.sway = [0, rng.value]; cs.cloth([x + 0.95, 2.1, z - 0.8], [x - 0.95, 2.1, z - 0.8], 1.5, 0.4, 4); cs.sway = [0, 0];
    }
    plan.addCircle(x, z + 0.2, 1.0, 'prop');
  }
  // a wooden crane on the quay
  {
    const z = 11, x = plan.canalX(z) - h - 1.4; pk.color = [0.55, 0.43, 0.32];
    pk.beam([x, 0, z], [x, 4.4, z], 0.24, 0.24); pk.beam([x - 1.3, 0, z], [x, 2.2, z], 0.14, 0.14); pk.beam([x, 0, z - 1.3], [x, 2.2, z], 0.14, 0.14); pk.beam([x, 0, z + 1.3], [x, 2.2, z], 0.14, 0.14);
    pk.beam([x - 1.0, 3.6, z], [x + 3.6, 5.3, z], 0.16, 0.2);
    const pl = w.B('plain'); pl.color = [0.55, 0.48, 0.36]; pl.rod([x + 3.5, 5.2, z], [x + 3.5, 1.5, z], 0.02, 4);
    Props.crate(w, [x + 3.5, 0.75, z], 0.7, 20); plan.addCircle(x - 0.2, z, 1.3, 'prop');
    feat.poi([x + 1.5, 4.5, z], 'crane');
  }
}

/** The barge that drifts down the canal. Built into its own batches; returns nothing, the caller commits them. */
export function buildBarge(w, rng) { Props.boat(w, [0, 0, 0], 0, rng, 6.2, true); }
