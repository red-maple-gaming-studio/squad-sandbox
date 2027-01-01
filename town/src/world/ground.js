// The lie of the land: grass, the cobbled square and streets, the canal with its quay, the bridge and the boats.
import * as THREE from '../../vendor/three.module.js';
import { TOWN } from '../render/palette.js';
import { hash01 } from '../core/rng.js';
import { IDENT } from './meshbuilder.js';
import { CANAL_HALF, WATER_LEVEL, BRIDGE_Z, BRIDGE_HALF, BRIDGE_RISE, BRIDGE_REACH } from './plan.js';
import * as Props from './props.js';

const dir2 = (p, i) => { const a = p[Math.min(i + 1, p.length - 1)], b = p[Math.max(i - 1, 0)], x = a[0] - b[0], y = a[1] - b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

/** The open ground in a grid. Its paint (grass, sand, earth, cobbles) comes from `groundSplat`. */
export function buildGround(w, plan) {
  // grass in a grid fine enough for broad washes of colour to run through it
  const grass = w.B('grass'); grass.color = [1, 1, 1]; grass.washAmp = 0.08; grass.washFreq = 0.028;
  const G = 8, edgeOf = z => plan.canalX(z);
  for (let z = -260; z < 260; z += 4) {
    const c0 = edgeOf(z), c1 = edgeOf(z + 4), e = CANAL_HALF + 0.45, wEnd = Math.floor((Math.min(c0, c1) - e - 0.5) / G) * G, eStart = Math.ceil((Math.max(c0, c1) + e + 0.5) / G) * G;
    for (let x = -304; x < wEnd; x += G) grass.quad([x, 0, z], [x, 0, z + 4], [x + G, 0, z + 4], [x + G, 0, z]);
    grass.quad([wEnd, 0, z], [wEnd, 0, z + 4], [c1 - e, 0, z + 4], [c0 - e, 0, z]);
    grass.quad([c0 + e, 0, z], [c1 + e, 0, z + 4], [eStart, 0, z + 4], [eStart, 0, z]);
    for (let x = eStart; x < 304; x += G) grass.quad([x, 0, z], [x, 0, z + 4], [x + G, 0, z + 4], [x + G, 0, z]);
  }
}

/** The splat covers this far from the origin each way; beyond it everything is grass. */
export const SPLAT_HALF = 190;
/**
 * Where the ground is trodden, cobbled, worn and scuffed, as one small texture the ground material reads
 * (groundSurface in render/materials.js). Call once every building has its lot.
 */
export function groundSplat(plan) {
  const N = 1024, H = SPLAT_HALF, px = (2 * H) / N, d = new Uint8Array(N * N * 4);
  const into = new Float32Array(N * N).fill(-9), cob = new Float32Array(N * N), worn = new Float32Array(N * N), scuff = new Float32Array(N * N);
  const ix = x => Math.max(0, Math.min(N - 1, Math.round((x + H) / px - 0.5)));
  const each = (x0, x1, z0, z1, f) => { for (let j = ix(z0); j <= ix(z1); j++) for (let i = ix(x0); i <= ix(x1); i++) f(j * N + i, (i + 0.5) * px - H, (j + 0.5) * px - H); };
  const seg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  const band = (a, b, half, cobbled) => each(Math.min(a[0], b[0]) - half - 5, Math.max(a[0], b[0]) + half + 5, Math.min(a[1], b[1]) - half - 5, Math.max(a[1], b[1]) + half + 5, (k, x, z) => {
    const v = half - seg(x, z, a, b); if (v > into[k]) into[k] = v; if (v > -1) cob[k] = Math.max(cob[k], cobbled * Math.min(1, 0.5 + v * 0.4));
  });
  for (const s of plan._streets) for (let i = 0; i + 1 < s.smooth.length; i++) {
    const a = s.smooth[i], b = s.smooth[i + 1], far = Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    band(a, b, s.width * 0.5 + 0.7, s.name === 'Quayside' ? 1 : Math.max(0, 1 - Math.max(0, far - 62) / 25) * 0.85);
  }
  // the quay runs to the water
  const quay = plan._streets.find(s => s.name === 'Quayside').smooth;
  for (let i = 0; i + 1 < quay.length; i++) { const e = q => [plan.canalX(q[1]) - CANAL_HALF - 2.2, q[1]]; band(e(quay[i]), e(quay[i + 1]), 2.4, 1); }
  // the square: bare sand in the middle, cobbles left toward its rim
  const sq = plan._square.map(q => [q[0] * 1.06, q[1] * 1.06]);
  each(-36, 36, -36, 36, (k, x, z) => {
    let inside = false, near = 1e9;
    for (let i = 0, j = sq.length - 1; i < sq.length; j = i++) { const a = sq[i], b = sq[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside; near = Math.min(near, seg(x, z, a, b)); }
    const v = inside ? near : -near; if (v > into[k]) into[k] = v;
    if (inside) { const r = Math.hypot(x, z); cob[k] = r < 8 ? 0 : Math.min(0.42, (r - 8) / 40); scuff[k] = Math.max(0, Math.min(1, (6.5 - r) / 3)); }
  });
  // round every house the grass is worn to earth, most before the door
  for (const h of plan._houses) {
    const R = Math.hypot(h.w, h.d) * 0.5 + 5, rt = h.right, f = h.forward;
    each(h.pos[0] - R, h.pos[0] + R, h.pos[1] - R, h.pos[1] + R, (k, x, z) => {
      const dx = x - h.pos[0], dz = z - h.pos[1], u = Math.abs(dx * rt[0] + dz * rt[1]) - h.w * 0.5, v0 = dx * f[0] + dz * f[1], v = Math.abs(v0) - h.d * 0.5;
      const out = Math.hypot(Math.max(0, u), Math.max(0, v)), reach = v0 > 0 && v > u ? 3.6 : 1.5;
      worn[k] = Math.max(worn[k], 1 - out / reach);
    });
  }
  for (let k = 0; k < N * N; k++) {
    d[k * 4] = 255 * Math.max(0, Math.min(1, into[k] / 8 + 0.5)); d[k * 4 + 1] = 255 * Math.min(1, cob[k]); d[k * 4 + 2] = 255 * Math.max(0, worn[k]); d[k * 4 + 3] = 255 * scuff[k];
  }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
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


  // bridge: a low stone hump with parapets
  const bx = plan.canalX(BRIDGE_Z), seg = 10, R = BRIDGE_REACH, BH = BRIDGE_HALF, cob = w.B('cobble');
  const deckY = u => Math.sin(u * Math.PI) * BRIDGE_RISE + 0.04;
  const archY = u => Math.min(deckY(u) - 0.3, -1.5 + 1.5 * Math.sqrt(Math.sin(Math.min(1, Math.max(0, (u - 0.17) / 0.66)) * Math.PI)));
  cob.color = TOWN.street; st.color = [0.93, 0.9, 0.86];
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
