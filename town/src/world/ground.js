// The lie of the land: grass, the cobbled square and streets, the canal with its quay, the bridge and the boats.
import * as THREE from '../../vendor/three.module.js';
import { TOWN } from '../render/palette.js';
import { hash01 } from '../core/rng.js';
import { IDENT, euler } from './meshbuilder.js';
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
  for (const q of plan.quarters || []) for (const b of q.bands) band(b.a, b.b, b.half, b.cobbled);
  // round every house the grass is worn to earth, most before the door
  for (const h of [...plan._houses, ...(plan.quarters || []).flatMap(q => q.lots)]) {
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

/** The stone bridge over the canal at `bz`. */
export function buildBridge(w, plan, bz) {
  const st = w.B('stone'), WL = WATER_LEVEL;
  // bridge: a humped deck on one round arch, with a ring of pale stones, a string course, capped parapets ending in
  // square piers, and pointed cutwaters at the springing
  const bx = plan.canalX(bz), seg = 24, R = BRIDGE_REACH, BH = BRIDGE_HALF, cob = w.B('cobble'), PH = 0.72;
  const deckY = u => Math.sin(u * Math.PI) * BRIDGE_RISE + 0.04;
  const AW = 4.1, AY = -1.3, AH = BRIDGE_RISE - 0.42 - AY;   // the arch: half its width, where it springs, how high it stands
  const archY = x => Math.abs(x) >= AW ? WL - 0.6 : AY + AH * Math.sqrt(1 - (x / AW) ** 2);
  const xs = [-R, -5.5, -AW - 0.001]; for (let i = 0; i <= seg; i++) xs.push(-AW * Math.cos((i / seg) * Math.PI)); xs.push(AW + 0.001, 5.5, R);
  cob.color = TOWN.street;
  for (let i = 0; i + 1 < xs.length; i++) {
    const u0 = (xs[i] + R) / (2 * R), u1 = (xs[i + 1] + R) / (2 * R), x0 = bx + xs[i], x1 = bx + xs[i + 1], y0 = deckY(u0), y1 = deckY(u1), a0 = archY(xs[i]), a1 = archY(xs[i + 1]);
    cob.quad([x0, y0, bz - BH], [x0, y0, bz + BH], [x1, y1, bz + BH], [x1, y1, bz - BH]);
    for (let s = -1; s <= 1; s += 2) {
      // a strip along the deck: z from `za` out to `zb`, from `lo` to `hi` above it
      const strip = (za, zb, lo, hi) => {
        const q = (x, y, h, z) => [x, y + h, bz + s * z];
        const f = (a, b, c, d) => s < 0 ? st.quad(a, b, c, d) : st.quad(d, c, b, a);
        f(q(x0, y0, lo, zb), q(x0, y0, hi, zb), q(x1, y1, hi, zb), q(x1, y1, lo, zb));
        f(q(x1, y1, lo, za), q(x1, y1, hi, za), q(x0, y0, hi, za), q(x0, y0, lo, za));
        f(q(x0, y0, hi, zb), q(x0, y0, hi, za), q(x1, y1, hi, za), q(x1, y1, hi, zb));
        f(q(x0, y0, lo, za), q(x0, y0, lo, zb), q(x1, y1, lo, zb), q(x1, y1, lo, za));
      };
      const z = bz + s * BH, A = [x0, a0, z], B = [x0, y0, z], C = [x1, y1, z], D = [x1, a1, z];
      st.color = [0.86, 0.84, 0.8]; if (s < 0) st.quad(A, B, C, D, 0.72, 1); else st.quad(D, C, B, A, 1, 0.72);
      strip(BH - 0.36, BH, 0, PH);
      st.color = [1.02, 1, 0.95]; strip(BH - 0.44, BH + 0.08, PH, PH + 0.16); st.color = [0.96, 0.94, 0.89]; strip(BH - 0.02, BH + 0.09, -0.12, 0.06);
    }
    st.color = [0.72, 0.71, 0.69]; st.quad([x0, a0, bz + BH], [x0, a0, bz - BH], [x1, a1, bz - BH], [x1, a1, bz + BH], 0.7, 0.7);
  }
  for (const s of [-1, 1]) {
    const zf = bz + s * BH, N = 17;
    for (let i = 0; i < N; i++) {
      const t = ((i + 0.5) / N) * Math.PI, x = Math.cos(t) * (AW + 0.2), y = Math.sin(t) * (AH + 0.2), nx = Math.cos(t) / AW, ny = Math.sin(t) / AH;
      const len = Math.hypot(Math.sin(t) * (AW + 0.2), Math.cos(t) * (AH + 0.2)) * Math.PI / N;
      const g = 0.94 + hash01(i * 7 + s, 3) * 0.1; st.color = [1.16 * g, 1.08 * g, 0.92 * g];
      st.pushRot([bx + x, AY + y, zf], euler(0, 0, (Math.atan2(ny, nx) * 180) / Math.PI - 90)); st.box([0, 0, 0], [len * 0.97, 0.42, 0.16], 1, 1, true); st.pop();
    }
    for (const e of [-1, 1]) {
      // the pier that ends the parapet, and the cutwater against the foot of the arch
      const px = bx + e * (R - 0.1), pz = bz + s * (BH - 0.18);
      st.color = [0.9, 0.88, 0.84]; st.box([px, 0.5, pz], [0.72, 1.0, 0.62]); st.color = [1.02, 1, 0.95]; st.box([px, 1.08, pz], [0.84, 0.17, 0.74], 1, 1, true);
      const cx = bx + e * (AW + 0.28), lo = WL - 0.6, hi = -0.42, a = [cx - 0.55, zf], b = [cx, zf + s * 0.75], c = [cx + 0.55, zf], tip = [cx, 0.05, zf], at = (q, y) => [q[0], y, q[1]];
      st.color = [0.82, 0.8, 0.76];
      for (const [m, n] of [[a, b], [b, c]]) if (s > 0) { st.quad(at(n, lo), at(n, hi), at(m, hi), at(m, lo)); st.quad(at(m, lo), at(m, hi), at(n, hi), at(n, lo)); st.tri(at(m, hi), at(n, hi), tip); st.tri(at(n, hi), at(m, hi), tip); }
      else { st.quad(at(m, lo), at(m, hi), at(n, hi), at(n, lo)); st.quad(at(n, lo), at(n, hi), at(m, hi), at(m, lo)); st.tri(at(m, hi), at(n, hi), tip); st.tri(at(n, hi), at(m, hi), tip); }
    }
    plan.addBox(bx, bz + s * (BH - 0.2), 90, 0.2, R, 'parapet');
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


  buildBridge(w, plan, BRIDGE_Z);
  feat.poi([plan.canalX(BRIDGE_Z), BRIDGE_RISE + 0.8, BRIDGE_Z], 'bridge');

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
