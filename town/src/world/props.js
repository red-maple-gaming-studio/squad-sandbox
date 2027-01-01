// Everyday objects: barrels, crates, firewood, laundry, carts, trees, boats, and the workshops' furniture.
import { TOWN } from '../render/palette.js';
import { v3, add, sub, mul, lerp3, cross, norm, len, up, down, cmul, WHITE, euler, trs, mmul, mpoint, translate, fromTo } from './meshbuilder.js';

export const Wood = [0.78, 0.64, 0.46], DarkWood = [0.5, 0.38, 0.27], Iron = [0.28, 0.28, 0.3];
const scale2 = (pts, s) => pts.map(p => [p[0] * s, p[1] * s]);

export function barrel(w, p, s = 1, lying = false, yaw = 0) {
  const pk = w.B('planks'), mt = w.B('metal');
  const r = lying ? euler(0, yaw, 90) : euler(0, yaw, 0), o = lying ? add(p, up(0.36 * s)) : p;
  pk.pushRot(o, r); mt.pushRot(o, r);
  pk.color = [0.94, 0.68, 0.44]; pk.baseShade = 0.85;
  pk.lathe([0, 0, 0], scale2([[0.27, 0], [0.35, 0.3], [0.36, 0.5], [0.33, 0.75], [0.27, 0.92]], s), 10, 1, 360, true); pk.baseShade = 1;
  mt.color = Iron;
  for (const y of [0.12, 0.8]) mt.lathe([0, 0, 0], scale2([[0.305 + (y < 0.5 ? 0.01 : 0), y], [0.31, y + 0.05]], s), 10);
  pk.pop(); mt.pop();
}

export function crate(w, p, s, yaw, tint = null) {
  const pk = w.B('planks'); pk.color = tint || Wood; pk.baseShade = 0.8;
  pk.pushAt(p, yaw); pk.box([0, s * 0.5, 0], [s, s, s * 1.2]); pk.baseShade = 1;
  pk.color = cmul(tint || Wood, 0.75);
  for (const z of [0.61, -0.61]) { pk.box([0, s * 0.92, s * z], [s * 1.04, s * 0.12, 0.03]); pk.box([0, s * 0.08, s * z], [s * 1.04, s * 0.12, 0.03]); }
  pk.pop();
}

export function sack(w, p, s, seed, c = null) {
  const cl = w.B('cloth'); cl.color = c || [0.78, 0.68, 0.5]; cl.baseShade = 0.75;
  cl.blob(add(p, up(0.26 * s)), mul([0.3, 0.3, 0.26], s), seed, 0.18, 4, 7); cl.baseShade = 1;
  cl.blob(add(p, up(0.56 * s)), mul([0.1, 0.07, 0.1], s), seed + 1, 0.3, 2, 5);
}

export function firewood(w, p, yaw, rng, rows = 4, length = 2.2) {
  const tb = w.B('timber'), pk = w.B('planks');
  tb.pushAt(p, yaw); pk.pushAt(p, yaw);
  for (let r = 0; r < rows; r++)
    for (let x = -length * 0.5 + r * 0.08; x < length * 0.5 - r * 0.08; x += 0.21) {
      tb.color = rng.jitter([0.75, 0.6, 0.45], 0.1);
      const a = [x + rng.range(-0.02, 0.02), 0.1 + r * 0.19, -0.3];
      tb.rod(a, [x, 0.1 + r * 0.19, 0.3 + rng.range(-0.05, 0.05)], 0.1, 6);
    }
  pk.color = DarkWood;
  for (const s of [-1, 1]) pk.beam([s * (length * 0.5 + 0.08), 0, 0], [s * (length * 0.5 + 0.08), rows * 0.2 + 0.1, 0], 0.08, 0.08);
  // chopping block with an axe left in it
  tb.color = [0.7, 0.58, 0.44]; tb.cylinder([length * 0.5 + 0.8, 0, 0.3], 0.28, 0.45, 9);
  pk.beam([length * 0.5 + 0.8, 0.5, 0.3], [length * 0.5 + 1.25, 0.95, 0.3], 0.035, 0.035);
  const mt = w.B('metal'); mt.pushAt(p, yaw); mt.color = Iron; mt.box([length * 0.5 + 0.82, 0.52, 0.3], [0.05, 0.16, 0.2]); mt.pop();
  tb.pop(); pk.pop();
}

const Linen = [[0.93, 0.9, 0.82], [0.75, 0.3, 0.26], [0.4, 0.5, 0.66], [0.86, 0.74, 0.42], [0.55, 0.62, 0.45], [0.9, 0.86, 0.9]];
export function laundry(w, a, b, rng, posts = true) {
  const pk = w.B('planks'), cl = w.B('clothsway'), pl = w.B('plain');
  if (posts) { pk.color = DarkWood; pk.rod([a[0], 0, a[2]], add(a, up(0.1)), 0.05); pk.rod([b[0], 0, b[2]], add(b, up(0.1)), 0.05); }
  const d = sub(b, a), l = len(d), n = 8; let prev = a;
  const at = u => add(add(a, mul(d, u)), down(Math.sin(u * Math.PI) * 0.22));
  pl.color = [0.5, 0.42, 0.3];
  for (let i = 1; i <= n; i++) { const p = at(i / n); pl.rod(prev, p, 0.012, 4); prev = p; }
  let t = 0.5;
  while (t < l - 0.9) {
    const ww = rng.range(0.5, 1.0), drop = rng.range(0.6, 1.25);
    cl.color = rng.jitter(rng.pickFrom(Linen), 0.05); cl.sway = [0, rng.value];
    cl.cloth(at(t / l), at((t + ww) / l), drop, 0.9, 3, rng.chance(0.3) ? 0.3 : 0);
    t += ww + rng.range(0.1, 0.5);
  }
  cl.sway = [0, 0];
}

export function table(w, p, yaw, length, wid, h) {
  const pk = w.B('planks'); pk.pushAt(p, yaw); pk.color = Wood;
  pk.box([0, h - 0.035, 0], [length, 0.07, wid], 1, 1, true);
  pk.color = DarkWood;
  for (const x of [-length * 0.5 + 0.25, length * 0.5 - 0.25]) {
    pk.beam([x, 0, -wid * 0.42], [x, h - 0.07, wid * 0.2], 0.07, 0.09); pk.beam([x, 0, wid * 0.42], [x, h - 0.07, -wid * 0.2], 0.07, 0.09);
  }
  pk.beam([-length * 0.5 + 0.25, h * 0.45, 0], [length * 0.5 - 0.25, h * 0.45, 0], 0.06, 0.06);
  pk.pop();
}

export function bench(w, p, yaw, length, h = 0.46) {
  const pk = w.B('planks'); pk.pushAt(p, yaw); pk.color = cmul(Wood, 0.9);
  pk.box([0, h - 0.03, 0], [length, 0.06, 0.3], 1, 1, true);
  pk.color = DarkWood;
  for (const s of [-1, 1]) pk.box([s * length * 0.38, (h - 0.06) * 0.5, 0], [0.07, h - 0.06, 0.26]);
  pk.pop();
}

export function stool(w, p, h = 0.46) {
  const pk = w.B('planks'); pk.color = cmul(Wood, 0.85); pk.cylinder(add(p, up(h - 0.05)), 0.19, 0.05, 9);
  pk.color = DarkWood;
  for (let i = 0; i < 3; i++) { const a = i * 2.094; pk.rod(add(p, [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2]), add(p, [Math.cos(a) * 0.1, h - 0.05, Math.sin(a) * 0.1]), 0.025, 5); }
}

/** A mug or tankard built round the builder's origin with its base at y = 0. */
export function mug(b, c, s = 1) {
  b.color = c;
  b.lathe([0, 0, 0], scale2([[0.042, 0], [0.046, 0.11], [0.04, 0.11], [0.038, 0.02], [0, 0.02]], s), 10);
  b.beam(mul([0.045, 0.09, 0], s), mul([0.078, 0.085, 0], s), 0.012 * s, 0.012 * s); b.beam(mul([0.078, 0.09, 0], s), mul([0.078, 0.03, 0], s), 0.012 * s, 0.012 * s); b.beam(mul([0.078, 0.03, 0], s), mul([0.044, 0.03, 0], s), 0.012 * s, 0.012 * s);
}

/** After the tree sheets. kind 0: a broad olive oak, 1: the same turning gold, 2: a dark pine on a red trunk. */
export function tree(w, p, rng, size = 1, kind = 0) {
  const tb = w.B('timber'), fol = w.B('foliage'), h = rng.range(3.2, 4.4) * size, turn = rng.range(0, 6.283);
  const around = (a, r, y) => add(p, [Math.cos(a) * r * size, y, Math.sin(a) * r * size]);
  const roots = (r, n) => { for (let i = 0; i < n; i++) { const a = turn + (i / n) * 6.283 + rng.range(-0.3, 0.3); tb.rod(around(a, r * 0.7, 0.42 * size), around(a, r * rng.range(1.9, 2.5), -0.03), 0.17 * size, 5, 0.05 * size); } };
  if (kind === 2) {
    const leaf = rng.jitter(TOWN.pineLeaf, 0.04), H = h * 1.95, y0 = h * 0.5, tiers = 9;
    tb.color = rng.jitter([1.25, 0.78, 0.56], 0.04); tb.baseShade = 0.8;
    tb.lathe(p, [[0.5 * size, 0], [0.34 * size, 0.35 * size], [0.27 * size, 1.0 * size], [0.2 * size, H * 0.5], [0.03, H * 0.95]], 9); tb.baseShade = 1; roots(0.34, 5);
    tb.rod(around(turn, 0.2, y0 * 0.75), around(turn, 1.0, y0 * 0.85), 0.05 * size, 4, 0.03 * size); tb.rod(around(turn, 0.8, y0 * 0.83), around(turn + 0.2, 1.3, y0 * 1.05), 0.03 * size, 4, 0.01);
    // drooping tiers, each a ring of pointed boughs; the lower ones are the darker
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, r = 1.95 * Math.pow(1 - t, 0.85) + 0.16, y = y0 + (H - y0) * t, th = (H - y0) / tiers, n = Math.max(7, Math.round(15 - t * 8)), off = rng.range(0, 6.283);
      const top = add(p, [0, y + th * 1.75, 0]), under = add(p, [0, y + th * 0.25, 0]);
      fol.sway = [0, rng.value];
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * 6.283, d = Math.PI / n, R = r * rng.range(0.88, 1.1), tip = around(a, R, y - 0.16 * size), l = around(a - d, r * 0.66, y + th * 0.3), q = around(a + d, r * 0.66, y + th * 0.3);
        fol.color = cmul(leaf, (0.8 + t * 0.4) * rng.range(0.88, 1.12)); fol.tri(top, tip, l); fol.tri(top, q, tip);
        fol.color = cmul(leaf, 0.45); fol.tri(under, l, tip); fol.tri(under, tip, q);
      }
    }
    fol.sway = [0, 0]; return;
  }
  const leaf = kind === 1 ? rng.jitter(TOWN.autumnLeaf, 0.05) : rng.jitter(TOWN.oakLeaf, 0.05), fork = h * 0.5, cy = h * 1.12;
  // a short heavy trunk, flaring into roots, that forks into spreading limbs
  tb.color = rng.jitter([1.12, 1.24, 1.34], 0.04); tb.baseShade = 0.8;
  tb.lathe(p, [[0.72 * size, 0], [0.5 * size, 0.28 * size], [0.38 * size, 0.8 * size], [0.36 * size, fork], [0.2 * size, fork + 0.3 * size], [0, fork + 0.35 * size]], 9); tb.baseShade = 1; roots(0.5, 6);
  const puff = (c, r, k, blue = 0) => {
    fol.color = [leaf[0] * k * (1 - blue * 0.35), leaf[1] * k * (1 - blue * 0.08), leaf[2] * k * (1 + blue * 0.45)]; fol.baseShade = 0.55; fol.sway = [0, rng.value];
    fol.blob(c, [r, r * 0.72, r], rng.int(0, 999), 0.13, 6, 9, 0.4);
  };
  for (let i = 0; i < 5; i++) { const a = turn + i * 1.2566, e = around(a, 1.25, cy - 0.25 * size); tb.rod(around(a, 0.14, fork - 0.1), e, 0.2 * size, 6, 0.08 * size); }
  // the crown: cool shaded foliage inside, a ring of round clumps, a second ring above it and a cap
  puff(add(p, up(cy + 0.1 * size)), 1.75 * size, 0.62, 1);
  for (let i = 0; i < 7; i++) puff(around(turn + 0.4 + i * 0.8976, rng.range(1.6, 1.95), cy + rng.range(-0.15, 0.2) * size), rng.range(0.82, 1.02) * size, rng.range(0.86, 0.98));
  for (let i = 0; i < 5; i++) puff(around(turn + i * 1.2566, rng.range(0.9, 1.1), cy + rng.range(0.75, 0.95) * size), rng.range(0.85, 1.0) * size, rng.range(1.0, 1.1));
  puff(add(p, up(cy + 1.35 * size)), 0.95 * size, 1.14);
  // one low bough to the side
  const a = turn + 0.5, e = around(a, 2.1, fork + 0.35 * size); tb.rod(around(a, 0.2, fork * 0.8), e, 0.13 * size, 5, 0.05 * size); puff(add(e, [0, 0.1, 0]), 0.62 * size, 0.92);
  fol.sway = [0, 0]; fol.baseShade = 1;
}

export function bush(w, p, rng, s = 1) {
  const fol = w.B('foliage'); fol.baseShade = 0.6;
  for (let i = 0; i < 3; i++) {
    fol.color = rng.jitter(TOWN.oakLeaf, 0.08); fol.sway = [0, rng.value];
    const c = add(p, mul([rng.range(-0.5, 0.5), 0.4, rng.range(-0.5, 0.5)], s));
    fol.blob(c, mul([0.7, 0.55, 0.7], s * rng.range(0.7, 1.1)), rng.int(0, 999), 0.16, 5, 9, 0.25);
  }
  fol.sway = [0, 0]; fol.baseShade = 1;
}

export function haystack(w, p, s, seed) {
  const th = w.B('thatch'); th.color = [1.06, 0.98, 0.78]; th.baseShade = 0.8;
  // a tall rounded rick built round a pole
  const k = 1 + ((seed * 37) % 11 - 5) * 0.012; th.lathe(p, scale2([[1.12, 0], [1.16, 0.25], [1.06, 0.8], [0.84, 1.35], [0.52, 1.78], [0.2, 2.0], [0, 2.03]], s * k), 13); th.baseShade = 1;
  const pk = w.B('planks'); pk.color = DarkWood; pk.rod(add(p, up(1.9 * s)), add(p, up(2.75 * s)), 0.045, 5, 0.03);
}

export function ladder(w, foot, top) {
  const pk = w.B('planks'); pk.color = cmul(Wood, 0.8); const side = mul(norm(cross(sub(top, foot), [0, 1, 0])), 0.22);
  pk.beam(sub(foot, side), sub(top, side), 0.05, 0.05); pk.beam(add(foot, side), add(top, side), 0.05, 0.05);
  for (let u = 0.1; u < 0.95; u += 0.12) { const m = lerp3(foot, top, u); pk.beam(sub(m, side), add(m, side), 0.035, 0.035); }
}

export function wheel(w, c, axis, r) {
  const pk = w.B('planks'); pk.pushRot(c, fromTo([0, 1, 0], norm(axis))); pk.color = DarkWood;
  pk.lathe([0, 0, 0], [[r - 0.09, -0.04], [r, -0.04], [r, 0.04], [r - 0.09, 0.04], [r - 0.09, -0.04]], 18);
  pk.color = Wood; pk.cylinder([0, -0.09, 0], 0.1, 0.18, 8); const mt = w.B('metal'); mt.pushRot(c, fromTo([0, 1, 0], norm(axis))); mt.color = Iron; mt.lathe([0, 0, 0], [[r, -0.045], [r + 0.025, -0.045], [r + 0.025, 0.045], [r, 0.045]], 18); mt.pop();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5; pk.rod([0, 0, 0], [Math.cos(a) * (r - 0.05), 0, Math.sin(a) * (r - 0.05)], 0.025, 4); }
  pk.pop();
}

/** Two-wheeled cart built along +Z from the axle. load: 0 empty, 1 sacks, 2 barrels, 3 crates, 4 hay. */
export function cart(w, p, yaw, rng, load, shafts = true) {
  const pk = w.B('planks'); pk.pushAt(p, yaw); pk.color = cmul(Wood, 0.88);
  pk.box([0, 0.78, 0], [1.3, 0.08, 2.5], 1, 1, true);
  pk.color = cmul(Wood, 0.78);
  pk.box([-0.66, 1.05, 0], [0.05, 0.46, 2.5]); pk.box([0.66, 1.05, 0], [0.05, 0.46, 2.5]); pk.box([0, 1.05, -1.25], [1.3, 0.46, 0.05]);
  pk.color = DarkWood; pk.rod([-0.85, 0.6, 0], [0.85, 0.6, 0], 0.05, 6);
  if (shafts) { pk.beam([-0.5, 0.78, 1.2], [-0.45, 0.95, 3.6], 0.06, 0.07); pk.beam([0.5, 0.78, 1.2], [0.45, 0.95, 3.6], 0.06, 0.07); }
  pk.pop();
  const keep = w.pending; w.place(mmul(keep, trs(p, euler(0, yaw, 0))));
  wheel(w, [-0.8, 0.6, 0], [1, 0, 0], 0.6); wheel(w, [0.8, 0.6, 0], [1, 0, 0], 0.6);
  switch (load) {
    case 1: for (let i = 0; i < 5; i++) { const x = rng.range(-0.35, 0.35); sack(w, [x, 0.82 + (i > 2 ? 0.4 : 0), -0.9 + (i % 3) * 0.8], rng.range(0.8, 1), i); } break;
    case 2: barrel(w, [-0.3, 0.82, -0.7], 0.85); barrel(w, [0.3, 0.82, -0.1], 0.85); barrel(w, [-0.25, 0.82, 0.6], 0.85); break;
    case 3: crate(w, [-0.25, 0.82, -0.7], 0.55, 10); crate(w, [0.3, 0.82, 0.1], 0.5, -8); crate(w, [-0.1, 1.37, -0.5], 0.45, 30); sack(w, [0.1, 0.82, 0.85], 0.9, 4); break;
    case 4: haystack(w, [0, 0.6, 0], 0.95, 5); break;
  }
  w.place(keep);
}

export function well(w, p) {
  const st = w.B('stone'), tb = w.B('planks'), sh = w.B('slate'), pl = w.B('plain'), mt = w.B('metal'), OAK = [0.86, 0.66, 0.45];
  const at = (x, y, z) => add(p, [x, y, z]);
  st.color = [1.06, 1.06, 1.06]; st.baseShade = 0.82; st.lathe(p, [[1.06, 0], [1.02, 0.8]], 16); st.baseShade = 1;
  st.color = [1.28, 1.27, 1.25]; st.lathe(p, [[1.12, 0.78], [1.12, 0.96], [0.78, 0.96], [0.76, 0.3]], 16);
  pl.color = [0.16, 0.26, 0.34]; pl.cylinder(at(0, 0.66, 0), 0.78, 0.02, 16);
  tb.color = OAK;
  for (const s of [-1, 1]) {
    tb.box(at(s * 1.16, 0.1, 0), [0.34, 0.2, 0.34]); tb.box(at(s * 1.16, 1.35, 0), [0.19, 2.5, 0.19]);
    // open gable: tie beam, king post, rafters and brackets
    tb.beam(at(s * 1.16, 2.42, -0.7), at(s * 1.16, 2.42, 0.7), 0.12, 0.13); tb.beam(at(s * 1.16, 2.5, 0), at(s * 1.16, 3.2, 0), 0.12, 0.12);
    for (const e of [-1, 1]) { tb.beam(at(s * 1.16, 2.0, 0), at(s * 1.16, 2.42, e * 0.42), 0.09, 0.09); tb.beam(at(s * 1.34, 2.24, e * 0.86), at(s * 1.34, 3.1, 0), 0.08, 0.1); }
    tb.beam(at(s * 1.16, 2.1, 0), at(s * 0.72, 2.5, 0), 0.09, 0.09);
  }
  sh.color = [1.75, 1.36, 0.98]; sh.pushAt(at(0, 2.5, 0), 0); sh.gable([0, 0.04, 0], 2.34, 1.5, 0.78, 0.22); sh.box([0, 0.86, 0], [2.8, 0.1, 0.2], 1, 0.6); sh.pop();   // wooden shingles
  // windlass, rope, crank and bucket
  tb.color = cmul(OAK, 0.8); tb.rod(at(-0.62, 1.95, 0), at(0.62, 1.95, 0), 0.11, 9);
  mt.color = Iron; mt.rod(at(-1.3, 1.95, 0), at(1.42, 1.95, 0), 0.03, 6); mt.rod(at(1.42, 1.95, 0), at(1.42, 1.68, 0.12), 0.025, 5); tb.rod(at(1.42, 1.68, 0.12), at(1.66, 1.68, 0.12), 0.035, 6);
  pl.color = [0.74, 0.6, 0.38]; for (let i = 0; i < 6; i++) pl.rod(at(-0.2 + i * 0.065, 1.95, 0), at(-0.145 + i * 0.065, 1.95, 0), 0.135, 9);
  pl.rod(at(0.38, 1.9, 0.08), at(0.38, 1.28, 0.08), 0.014, 4);
  tb.color = OAK; tb.cylinder(at(0.38, 0.94, 0.08), 0.15, 0.27, 9, 0.18); mt.cylinder(at(0.38, 1.0, 0.08), 0.165, 0.035, 9, 0.17); mt.cylinder(at(0.38, 1.13, 0.08), 0.178, 0.035, 9, 0.183);
}

export function boat(w, p, yaw, rng, length = 4.6, cargo = true) {
  const pk = w.B('planks'); pk.pushAt(p, yaw); pk.color = rng.jitter([0.7, 0.56, 0.4], 0.06);
  const n = 7, half = length * 0.5;
  const wid = u => Math.sin(Math.pow(u, 0.75) * Math.PI) * 0.72 + 0.05, rail = u => 0.5 + Math.pow(Math.abs(u - 0.45) * 2, 2.5) * 0.35;
  for (let i = 0; i < n; i++) {
    const u0 = i / n, u1 = (i + 1) / n, z0 = -half + length * u0, z1 = -half + length * u1, w0 = wid(u0), w1 = wid(u1), r0 = rail(u0), r1 = rail(u1);
    for (const s of [-1, 1]) {
      const a = [s * w0 * 0.5, -0.1, z0], b = [s * w0, r0, z0], c = [s * w1, r1, z1], d = [s * w1 * 0.5, -0.1, z1];
      pk.quad(a, b, c, d); pk.quad(d, c, b, a);
    }
    pk.quad([-w0 * 0.5, -0.1, z0], [-w1 * 0.5, -0.1, z1], [w1 * 0.5, -0.1, z1], [w0 * 0.5, -0.1, z0]);
    if (i === 2 || i === 4) { const keepC = pk.color; pk.color = cmul(keepC, 0.8); pk.box([0, 0.36, (z0 + z1) * 0.5], [w0 * 2, 0.05, 0.24]); pk.color = keepC; }
  }
  pk.pop();
  if (!cargo) return;
  const keep = w.pending; w.place(mmul(keep, trs(p, euler(0, yaw, 0))));
  const kind = rng.int(0, 3);
  if (kind === 0) { sack(w, [0.1, 0.05, -0.4], 0.9, 2); sack(w, [-0.2, 0.05, 0.25], 0.8, 5); }
  else if (kind === 1) { barrel(w, [0, 0, -0.5], 0.75); crate(w, [0, 0, 0.5], 0.45, 15); }
  else { const cl = w.B('cloth'); cl.color = [0.5, 0.56, 0.5]; cl.blob([0, 0.2, 0], [0.5, 0.22, 0.9], 9, 0.3, 4, 7); }   // a heap of nets
  w.B('planks').rod([0.3, 0.5, -1.6], [0.75, 0.62, 1.2], 0.025, 5);   // the pole
  w.place(keep);
}

export function flowerPot(w, p, rng) {
  const pl = w.B('plain'), fol = w.B('foliage');
  pl.color = [0.72, 0.42, 0.3]; pl.cylinder(p, 0.13, 0.24, 8, 0.18);
  fol.color = WHITE; fol.sway = [0, rng.value]; fol.blob(add(p, up(0.38)), [0.22, 0.2, 0.22], rng.int(0, 99), 0.3, 3, 6, 0.3); fol.sway = [0, 0];
  pl.color = rng.pick([0.9, 0.3, 0.3], [0.95, 0.8, 0.3], [0.8, 0.5, 0.8], [0.95, 0.95, 0.9]);
  for (let i = 0; i < 4; i++) { const x = rng.range(-0.15, 0.15), y = 0.5 + rng.range(-0.05, 0.08), z = rng.range(-0.15, 0.15); pl.blob(add(p, [x, y, z]), [0.05, 0.05, 0.05], i, 0.2, 2, 5); }
}

export function trough(w, p, yaw) {
  const pk = w.B('planks'), pl = w.B('plain'); pk.pushAt(p, yaw); pl.pushAt(p, yaw); pk.color = cmul(DarkWood, 1.1); pk.baseShade = 0.8;
  pk.box([0, 0.3, 0], [1.8, 0.5, 0.6], 1.08, 1.15); pk.baseShade = 1;
  pl.color = [0.2, 0.3, 0.32]; pl.box([0, 0.5, 0], [1.75, 0.12, 0.55]);
  pk.pop(); pl.pop();
}

/** Pottery in a few silhouettes: 0 jar, 1 jug, 2 bowl, 3 vase. */
export function pot(b, p, r, h, shape) {
  let prof;
  switch (shape) {
    case 0: prof = [[r * 0.6, 0], [r, h * 0.45], [r * 0.75, h * 0.85], [r * 0.55, h * 0.92], [r * 0.7, h]]; break;
    case 1: prof = [[r * 0.55, 0], [r * 0.95, h * 0.35], [r * 0.4, h * 0.8], [r * 0.5, h]]; break;
    case 2: prof = [[r * 0.5, 0], [r * 1.25, h * 0.45], [r * 1.3, h * 0.5]]; h *= 0.5; break;
    default: prof = [[r * 0.5, 0], [r * 0.8, h * 0.6], [r * 0.45, h * 0.9], [r * 0.65, h]]; break;
  }
  b.lathe(p, prof, 9);
  const c = b.color; b.color = cmul(c, 0.35); b.cylinder(add(p, up(h * 0.93)), prof[prof.length - 1][0] * 0.9, 0.004, 9); b.color = c;
}

/**
 * Furniture for an open-fronted workshop, in the house's own frame (x0..x1 across, z0 back wall, z1 open front).
 * @param {'smith'|'carpenter'|'potter'|'dyer'|'stable'} kind
 */
export function workshop(w, kind, rng, x0, x1, z0, z1, feat, m) {
  const st = w.B('stone'), mt = w.B('metal'), pk = w.B('planks'), fire = w.B('fire'), pl = w.B('plain'), cl = w.B('clothsway');
  const cx = (x0 + x1) * 0.5, keep0 = w.pending;
  w.place(mmul(keep0, translate([0, 0.2, 0])));
  switch (kind) {
    case 'smith': {
      // forge with glowing coals, hood, bellows, anvil on a stump, quench trough, racks of tools
      st.color = [0.8, 0.76, 0.72]; st.box([x0 + 1.5, 0.5, z0 + 1.1], [2.2, 1.0, 1.6]);
      st.box([x0 + 1.5, 2.3, z0 + 0.9], [2.0, 1.6, 1.2], 0.5, 0.6);
      fire.color = [1.0, 0.42, 0.12]; fire.box([x0 + 1.5, 1.04, z0 + 1.2], [1.3, 0.1, 0.9]);
      feat.lamp(mpoint(m, [x0 + 1.8, 1.5, z0 + 2.0]), 8.5, true, 'forge'); feat.hearths.push(mpoint(m, [x0 + 1.5, 1.2, z0 + 1.2]));
      pk.color = DarkWood; pk.box([x0 + 3.2, 0.9, z0 + 1.0], [1.0, 0.5, 0.7], 0.4, 1);
      pk.color = cmul(Wood, 0.7); pk.cylinder([cx + 0.6, 0, z1 - 1.6], 0.33, 0.55, 9);
      mt.color = [0.3, 0.3, 0.33]; mt.box([cx + 0.6, 0.68, z1 - 1.6], [0.22, 0.26, 0.26], 1.6, 1); mt.box([cx + 0.6, 0.86, z1 - 1.6], [0.62, 0.12, 0.22]); mt.box([cx + 1.0, 0.86, z1 - 1.6], [0.26, 0.09, 0.12], 0.2, 0.4);
      trough(w, [x1 - 1.2, 0, z1 - 0.9], 80); barrel(w, [x1 - 0.8, 0, z0 + 0.9]);
      pk.color = DarkWood; pk.box([x1 - 0.25, 1.6, cx], [0.06, 0.9, 2.4]);
      mt.color = Iron; for (let i = 0; i < 6; i++) mt.beam([x1 - 0.32, 1.95, cx - 1 + i * 0.4], [x1 - 0.32, 1.3 + rng.range(0, 0.25), cx - 1 + i * 0.4], 0.035, 0.035);
      for (let i = 0; i < 4; i++) { mt.pushRot([cx - 1.5 + i * 0.3, 0.07 + i * 0.02, z1 - 0.5], euler(rng.int(-20, 20), 0, 90)); mt.lathe([0, 0, 0], [[0.09, 0], [0.12, 0.02], [0.09, 0.04]], 8, 1, 300); mt.pop(); }
      break;
    }
    case 'carpenter': {
      table(w, [cx - 0.8, 0, z0 + 1.4], 4, 2.6, 0.9, 0.9);
      pk.color = cmul(Wood, 1.1); for (let i = 0; i < 6; i++) pk.beam([x1 - 0.5 - i * 0.06, 0, z0 + 0.5 + i * 0.22], [x1 - 0.3, 2.6, z0 + 0.4 + i * 0.22], 0.04, 0.22);
      for (let i = 0; i < 2; i++) {
        const z = z1 - 1.0, x = cx - 0.4 + i * 1.6; pk.color = DarkWood;
        for (const [dx, dz] of [[-0.3, -0.3], [0.3, 0.3], [0.3, -0.3], [-0.3, 0.3]]) pk.beam([x + dx, 0, z + dz], [x, 0.7, z], 0.06, 0.06);
      }
      pk.color = cmul(Wood, 1.15); pk.box([cx + 0.4, 0.74, z1 - 1.0], [2.6, 0.07, 0.3]); pk.box([cx + 0.4, 0.81, z1 - 0.95], [2.2, 0.07, 0.28]);
      pk.color = [0.95, 0.85, 0.65]; for (let i = 0; i < 14; i++) { const x = cx + rng.range(-1.5, 1.8), z = z1 - rng.range(0.3, 1.8); pk.blob([x, 0.08, z], [0.1, 0.03, 0.07], i, 0.4, 2, 5); }
      wheel(w, [x0 + 0.5, 0.62, z1 - 0.8], [1, 0.25, 0], 0.6); barrel(w, [x0 + 0.8, 0, z0 + 0.8], 0.9);
      mt.color = Iron; mt.boxRot([cx - 0.8, 0.95, z0 + 1.4], [0.5, 0.05, 0.1], euler(0, 30, 0));
      break;
    }
    case 'potter': {
      pk.color = DarkWood; pk.cylinder([cx, 0, z1 - 1.5], 0.45, 0.5, 10); pl.color = [0.55, 0.5, 0.45]; pl.cylinder([cx, 0.5, z1 - 1.5], 0.32, 0.05, 12);
      pl.color = [0.62, 0.5, 0.42]; pot(pl, [cx, 0.55, z1 - 1.5], 0.16, 0.3, 2);
      stool(w, [cx - 0.75, 0, z1 - 1.5]);
      for (let r = 0; r < 3; r++) {
        pk.color = Wood; pk.box([x0 + 0.35, 0.6 + r * 0.6, cx - 0.2], [0.45, 0.05, 3.2]); pk.box([cx + 0.5, 0.6 + r * 0.6, z0 + 0.35], [3.0, 0.05, 0.45]);
        for (let i = 0; i < 6; i++) {
          pl.color = rng.jitter(rng.pick([0.72, 0.42, 0.28], [0.82, 0.7, 0.5], [0.35, 0.45, 0.5], [0.5, 0.3, 0.22]), 0.06);
          { const pr = rng.range(0.1, 0.17), ph = rng.range(0.18, 0.36), sh = rng.int(0, 4); pot(pl, [x0 + 0.35, 0.63 + r * 0.6, cx - 1.6 + i * 0.52], pr, ph, sh); }
          { const pr = rng.range(0.1, 0.17), ph = rng.range(0.18, 0.36), sh = rng.int(0, 4); pot(pl, [cx - 0.8 + i * 0.5, 0.63 + r * 0.6, z0 + 0.35], pr, ph, sh); }
        }
      }
      st.color = [0.85, 0.7, 0.6]; st.lathe([x1 - 1.2, 0, z0 + 1.2], [[0.9, 0], [0.95, 0.9], [0.6, 1.6], [0.25, 1.9]], 10);
      fire.color = [1, 0.45, 0.15]; fire.box([x1 - 1.2, 0.45, z0 + 2.12], [0.5, 0.45, 0.06]);
      feat.lamp(mpoint(m, [x1 - 1.2, 0.8, z0 + 2.8]), 6, true, 'kiln');
      break;
    }
    case 'dyer': {
      for (let i = 0; i < 3; i++) {
        const p = [cx - 2.2 + i * 2.1, 0, z1 - 1.3 - (i % 2) * 0.8];
        pk.color = DarkWood; pk.cylinder(p, 0.7, 0.8, 12, 0.78, false);
        pl.color = i === 0 ? [0.2, 0.28, 0.6] : i === 1 ? [0.65, 0.16, 0.14] : [0.75, 0.6, 0.15]; pl.cylinder(add(p, up(0.7)), 0.7, 0.02, 12);
      }
      pk.color = DarkWood; pk.rod([x0 + 0.4, 2.4, z0 + 1.2], [x1 - 0.4, 2.4, z0 + 1.2], 0.04, 5); pk.rod([x0 + 0.4, 2.3, z1 + 0.5], [x1 - 0.4, 2.3, z1 + 0.5], 0.04, 5);
      const dyes = [[0.2, 0.3, 0.62], [0.7, 0.2, 0.18], [0.82, 0.66, 0.2], [0.3, 0.5, 0.35], [0.5, 0.25, 0.5]];
      for (let i = 0; i < 5; i++) {
        const x = x0 + 0.8 + (i * (x1 - x0 - 1.6)) / 5; cl.color = dyes[i]; cl.sway = [0, rng.value];
        cl.cloth([x, 2.4, z0 + 1.2], [x + 0.9, 2.4, z0 + 1.2], rng.range(1.1, 1.6), 0.5, 3);
        cl.color = dyes[(i + 2) % 5]; cl.cloth([x, 2.3, z1 + 0.5], [x + 0.95, 2.3, z1 + 0.5], rng.range(1.0, 1.5), 1.0, 3);
      }
      cl.sway = [0, 0];
      break;
    }
    case 'stable': {
      haystack(w, [x0 + 1.3, 0, z0 + 1.3], 1.1, 3); haystack(w, [x0 + 2.8, 0, z0 + 1.0], 0.8, 4);
      trough(w, [cx + 1.2, 0, z1 - 0.6], 0);
      pk.color = DarkWood; pk.beam([cx, 0, z0], [cx, 1.3, z0 + 0.1], 0.1, 0.1); pk.beam([cx, 1.2, z0 + 0.1], [cx, 1.2, z1 - 0.2], 0.08, 0.08); pk.beam([cx, 0.7, z0 + 0.1], [cx, 0.7, z1 - 0.2], 0.08, 0.08);
      pk.beam([x1 - 0.4, 0, z1 - 0.5], [x1 - 0.15, 2.0, z1 - 0.6], 0.03, 0.03);
      break;
    }
  }
  w.place(keep0);
}
