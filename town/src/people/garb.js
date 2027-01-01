// Period clothing after the Maple Ink character sheets: the pieces worn over the character pack's two outfits
// (dresses, aprons, tunic skirts, hooded capes, cloaks, gambesons, mail collars, things slung on the back) and the
// sheet each kind of townsman or soldier is dressed from. Pieces are left white and take their colour from the
// instance tint, so one shape serves everybody who wears it.
import * as THREE from '../../vendor/three.module.js';
import { MeshBuilder, WorldBatches, trs, euler } from '../world/meshbuilder.js';
import { rigid } from './crowd.js';

/** Builds a painted, untextured piece with the town's mesh builder. `fn(b)` draws into one builder. */
export function piece(fn, at = null) {
  const w = new WorldBatches(), b = new MeshBuilder(w, 'piece', 0.5);
  b.baseShade = 1;
  if (at) w.place(at);
  fn(b);
  return b.toGeometry();
}

const cache = new Map();
export const cached = (key, make) => { let g = cache.get(key); if (g === undefined) cache.set(key, g = make()); return g; };

/**
 * A skirt, robe or loincloth that swings with the legs: it hangs from the pelvis and each side follows its own thigh
 * (and below the knee, its calf). The colour comes from the instance tint.
 * o: { top, bottom (heights in metres at the rest pose), r0, r1 (radius at the top and at the hem), ragged, open,
 *      sides, pleats, depth: more panels, gathered into that many folds; from: only the part below this share of its length,
 *      only: [from, to] keeps just those of the 16 panels (4 is the front), grow: a little wider, to lie over another }
 */
export function skirt(rig, o) {
  const P = rig.restWorldPos, pel = P[rig.pelvis], leftSign = Math.sign(P[rig.thighL].x) || -1, knee = P[rig.calfL].y;
  const sides = o.sides || 16, rings = o.pleats ? 14 : 8, squash = 0.76, n = (rings + 1) * (sides + 1), grow = 1 + (o.grow || 0);
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3), sway = new Float32Array(n), idx = new Uint8Array(n * 4), wgt = new Uint8Array(n * 4), index = [];
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const hem = []; for (let s = 0; s < sides; s++) hem.push(o.ragged ? rnd() : 0.5); hem.push(hem[0]);
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2, cx = Math.cos(a), sz = Math.sin(a), i = r * (sides + 1) + s;
      const drop = o.ragged ? (hem[s] - 0.5) * o.ragged * t : 0, y = o.top + (o.bottom - o.top) * t + drop * (o.top - o.bottom);
      let rad = (o.r0 + (o.r1 - o.r0) * Math.pow(t, 0.8)) * (1 + (o.ragged ? (hem[s] - 0.5) * 0.08 * t : 0)) * grow;
      const fold = o.pleats ? Math.cos(a * o.pleats) * Math.min(1, t * 2.2) : 0, turn = o.pleats ? Math.sin(a * o.pleats) * Math.min(1, t * 2.2) * 0.55 : 0; rad *= 1 + fold * (o.depth || 0);
      pos[i * 3] = pel.x + cx * rad; pos[i * 3 + 1] = y; pos[i * 3 + 2] = pel.z + 0.01 + sz * rad * squash;
      nrm[i * 3] = cx - sz * turn; nrm[i * 3 + 1] = 0.25; nrm[i * 3 + 2] = sz + cx * turn; sway[i] = Math.pow(t, 1.6);   // the hem swings, the waist does not
      const shade = 1 - 0.2 * t + (o.pleats ? fold * 0.14 : (s % 2 ? 0.05 : -0.03) * t); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = shade;
      // weights: pelvis at the waist; lower down, each side goes with its leg
      const below = Math.max(0, Math.min(1, (pel.y - y) / (pel.y - o.bottom + 1e-4))), leg = Math.min(0.94, below * 1.15);
      const lw = Math.max(0, Math.min(1, 0.5 + cx * leftSign * 1.3)), rw = 1 - lw;
      const calf = y < knee ? Math.min(0.7, (knee - y) / 0.25) : 0;
      let w;
      if (lw > 0.98 || rw > 0.98) { const L = lw > 0.5; w = [[rig.pelvis, 1 - leg], [L ? rig.thighL : rig.thighR, leg * (1 - calf)], [L ? rig.calfL : rig.calfR, leg * calf]]; }
      else w = [[rig.pelvis, 1 - leg], [rig.thighL, leg * lw], [rig.thighR, leg * rw]];
      let sum = 0; w.forEach((x, k) => { idx[i * 4 + k] = x[0]; const v = Math.round(x[1] * 255); wgt[i * 4 + k] = v; sum += v; });
      wgt[i * 4] += 255 - sum;
      const kept = (!o.from || t >= o.from - 0.001) && (!o.only || (s >= o.only[0] && s < o.only[1]));
      if (r < rings && s < sides && kept && !(o.open && (s === 3 || s === 4) && r > 1)) { index.push(i, i + sides + 2, i + sides + 1, i, i + 1, i + sides + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
  g.setAttribute('boneIndex', new THREE.BufferAttribute(idx, 4)); g.setAttribute('boneWeight', new THREE.BufferAttribute(wgt, 4, true));
  g.setIndex(index);
  return g;
}

/** Part of a surface of revolution, drawn on both faces: capes and cloaks are seen from inside too. Angles in degrees, 90 is the front. */
function sweep(m, origin, profile, a0, a1, sides, squash = 1) {
  for (let s = 0; s < sides; s++) {
    const b0 = (a0 + ((a1 - a0) * s) / sides) * Math.PI / 180, b1 = (a0 + ((a1 - a0) * (s + 1)) / sides) * Math.PI / 180;
    for (let p = 0; p + 1 < profile.length; p++) {
      const q = (b, k) => [origin[0] + Math.cos(b) * profile[k][0], origin[1] + profile[k][1], origin[2] + Math.sin(b) * profile[k][0] * squash];
      const A = q(b0, p), B = q(b0, p + 1), C = q(b1, p + 1), D = q(b1, p);
      m.quad(A, B, C, D); m.quad(D, C, B, A);
    }
  }
}

const GREY = k => [k, k, k];
const toLin = c => c.map(v => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
/** Two-coloured cloth: one dye on the wearer's right, the other on the left, with a clean seam down the middle. */
function halved(g, right, left, leftSign) {
  const n = g.index ? g.toNonIndexed() : g, P = n.attributes.position, c = n.attributes.color, R = toLin(right), L = toLin(left);
  for (let t = 0; t < P.count; t += 3) { const k = (P.getX(t) + P.getX(t + 1) + P.getX(t + 2)) * leftSign > 0 ? L : R; for (let i = t; i < t + 3; i++) c.setXYZ(i, c.getX(i) * k[0], c.getY(i) * k[1], c.getZ(i) * k[2]); }
  return n;
}
/** The triangles of a skinned part that do (or do not) follow one of `bones`, or pass `test`, sharing the part's vertices. */
export function splitPart(part, bones, inside, test = null) {
  const g = new THREE.BufferGeometry(), I = part.index, bi = part.attributes.boneIndex, bw = part.attributes.boneWeight, set = new Set(bones || []), out = [];
  for (const k in part.attributes) g.setAttribute(k, part.attributes[k]);
  const own = test || (v => { let s = 0, t = 0; for (let k = 0; k < 4; k++) { const w = bw.getComponent(v, k); t += w; if (set.has(bi.getComponent(v, k))) s += w; } return s > t * 0.5; });
  const count = I ? I.count : bi.count;
  for (let t = 0; t < count; t += 3) { const v = [0, 1, 2].map(k => (I ? I.getX(t + k) : t + k)), m = v.filter(own).length >= 2; if (m === inside) out.push(...v); }
  g.setIndex(out); return g;
}
/** One garb piece as geometry. `P(bone)` is the bone's rest position; `to(a, b, k)` the way from a toward b. */
function shape(kind, o, rig, P, to) {
  const wear = (bone, build) => { const at = P(bone); return rigid(piece(build, trs([at.x, at.y, at.z])), bone); };
  const neck = to(rig.spine3, rig.neck, 1);
  switch (kind) {
    case 'skirt': { const sk = skirt(rig, { top: P(rig.pelvis).y + (o.up ?? 0.1), bottom: o.bottom ?? 0.5, r0: o.r0 ?? 0.186, r1: o.r1 ?? 0.3, ragged: o.ragged || 0, open: o.open, ...(o.halves || o.ragged || o.open ? {} : { sides: 40, pleats: 10, depth: 0.04 }) }); return o.halves ? halved(sk, ...o.halves, Math.sign(P(rig.thighL).x) || -1) : sk; }
    case 'apron': return skirt(rig, { top: P(rig.pelvis).y + 0.07, bottom: o.bottom ?? 0.3, r0: o.r0 ?? 0.19, r1: o.r1 ?? 0.3, only: [2, 6], grow: 0.09 });
    case 'bib': return wear(rig.spine2, m => {                      // the top of a smith's apron, and its straps
      const a = P(rig.spine2), n = P(rig.neck), c = [0, (n.y - a.y) * 0.5 - 0.06, (n.z - a.z) * 0.5 + 0.02];
      m.color = GREY(1); sweep(m, c, [[0.19, -0.2], [0.2, 0], [0.185, 0.14]], 40, 140, 6, 0.8);
      m.color = GREY(0.8); m.box([-0.1, c[1] + 0.2, c[2] + 0.0], [0.035, 0.1, 0.3]); m.box([0.1, c[1] + 0.2, c[2] + 0.0], [0.035, 0.1, 0.3]);
    });
    case 'vest': { const v = wear(rig.spine2, m => {                 // gambeson, breastplate or the body of a surcoat
      const a = P(rig.spine2), n = P(rig.neck), ch = [(a.x + n.x) * 0.5 - a.x, (a.y + n.y) * 0.5 - a.y - 0.03, (a.z + n.z) * 0.5 - a.z + 0.01];
      m.color = GREY(1); m.blob(ch, [0.222, 0.25, 0.18], 3, 0.02, 8, 16);
      if (o.quilt) { m.color = GREY(0.74); for (const x of [-0.12, -0.06, 0, 0.06, 0.12]) m.box([x, ch[1], ch[2]], [0.008, 0.4 * (1 - Math.abs(x) * 1.9), 0.362 * (1 - Math.abs(x) * 1.25)]); }
    }); return o.halves ? halved(v, ...o.halves, Math.sign(P(rig.thighL).x) || -1) : v; }
    case 'beard': return wear(rig.head, m => { m.color = GREY(1); m.blob([0, -0.014, 0.076], [0.058, 0.056, 0.042], 4, 0.14, 5, 9); for (const s of [-1, 1]) m.blob([s * 0.05, 0.018, 0.05], [0.022, 0.05, 0.036], 6 + s, 0.1, 4, 7); m.color = GREY(0.9); m.blob([0, 0.045, 0.115], [0.034, 0.012, 0.014], 2, 0.1, 3, 6); });
    case 'pauldron': return wear(o.left ? rig.upArmL : rig.upArmR, m => { const s = Math.sign(P(o.left ? rig.upArmL : rig.upArmR).x) || 1; m.color = GREY(1); m.blob([s * 0.05, 0.02, 0], [0.1, 0.085, 0.095], 3, 0, 5, 10); m.color = GREY(0.85); m.blob([s * 0.1, 0.01, 0], [0.075, 0.078, 0.084], 3, 0, 5, 10); });
    case 'pendant': return wear(rig.spine2, m => { const a = P(rig.spine2), n = P(rig.neck), y = (n.y - a.y) * 0.5 - 0.08, z = (n.z - a.z) * 0.5 + 0.155; m.color = [0.5, 0.36, 0.22]; m.box([0, y, z], [0.018, 0.12, 0.012]); m.box([0, y + 0.02, z], [0.07, 0.018, 0.012]); for (const s of [-1, 1]) m.rod([0, y + 0.06, z], [s * 0.07, y + 0.22, z - 0.06], 0.005, 3); });
    case 'hipquiver': return wear(rig.pelvis, m => { const s = -(Math.sign(P(rig.thighL).x) || -1); m.push(trs([s * 0.22, -0.1, -0.03], euler(14, 0, s * -10))); m.color = [0.42, 0.28, 0.18]; m.lathe([0, -0.22, 0], [[0.045, 0], [0.06, 0.4]], 8, 1, 360, true); for (let i = 0; i < 6; i++) { const x = (i % 3 - 1) * 0.025, z = (i % 2) * 0.03 - 0.015; m.color = [0.78, 0.72, 0.6]; m.box([x, 0.22, z], [0.022, 0.09, 0.005]); } m.pop(); });
    case 'armshield': return wear(o.left === false ? rig.loArmR : rig.loArmL, m => {   // strapped to the forearm: an oval quartered in the town's colours
      const s = Math.sign(P(rig.loArmL).x) || -1; m.push(trs([s * 0.12, 0.085, 0], euler(0, 90, 0))); const R = 0.25, k = 1.45;
      m.color = C.cream; m.lathe([0, 0, 0], [[R, 0], [R * 0.6, 0.035], [0, 0.05]], 16, k); m.color = [0.4, 0.28, 0.19]; m.lathe([0, 0, 0], [[0, -0.012], [R, -0.006]], 16, k);
      m.color = [0.6, 0.17, 0.15]; for (const q of [[1, 1], [-1, -1]]) m.box([q[0] * R * 0.36, 0.03, q[1] * R * k * 0.36], [R * 0.66, 0.022, R * k * 0.66]);
      m.color = [0.45, 0.33, 0.22]; m.lathe([0, 0, 0], [[R + 0.006, -0.01], [R + 0.006, 0.014], [R - 0.022, 0.016]], 16, k); m.color = [0.5, 0.51, 0.55]; m.lathe([0, 0, 0], [[0.07, 0.045], [0.05, 0.085], [0, 0.1]], 9); m.pop(); });
    case 'cross': return wear(rig.spine2, m => {
      const a = P(rig.spine2), n = P(rig.neck), y = (n.y - a.y) * 0.5 - 0.03, z = (n.z - a.z) * 0.5 + 0.01;
      m.color = GREY(1);
      for (const s of [1, -1]) { m.box([0, y, z + s * 0.184], [0.035, 0.17, 0.01]); m.box([0, y + 0.02, z + s * 0.184], [0.12, 0.035, 0.01]); }
    });
    case 'cape': return wear(rig.spine3, m => {                      // the shoulder cape of a hood
      const L = o.len || 0;
      m.color = GREY(1); sweep(m, [neck[0], neck[1], neck[2] - 0.005], [[0.325 + L * 0.2, -0.25 - L], [0.305, -0.11], [0.2, 0.0], [0.09, 0.055]], 0, 360, 12, 0.78);
      m.color = GREY(0.8); sweep(m, [neck[0], neck[1], neck[2] - 0.005], [[0.33 + L * 0.2, -0.27 - L], [0.327 + L * 0.2, -0.245 - L]], 0, 360, 12, 0.78);
    });
    case 'cloak': return wear(rig.spine3, m => {                     // hangs from the shoulders to the calf
      m.color = GREY(1); sweep(m, [neck[0], neck[1], neck[2] - 0.02], [[0.4, -1.22], [0.37, -0.8], [0.31, -0.32], [0.24, -0.06], [0.11, 0.03]], 185, 355, 10, 0.8);
    });
    case 'trim': return wear(rig.spine3, m => {                      // the fur edge of a cloak
      m.color = GREY(1); m.blob([neck[0], neck[1] - 0.03, neck[2] - 0.01], [0.25, 0.075, 0.19], 11, 0.3, 4, 12);
      for (const s of [-1, 1]) m.blob([s * 0.2, neck[1] - 0.4, neck[2] + 0.04], [0.045, 0.36, 0.05], 5 + s, 0.25, 5, 6);
    });
    case 'belt': return wear(rig.pelvis, m => { m.color = GREY(1); m.lathe([0, 0.075, 0.005], [[0.196, 0], [0.202, 0.03], [0.196, 0.06]], 16, 0.78); m.color = GREY(1.5); m.box([0, 0.105, 0.162], [0.05, 0.05, 0.015]); });
    case 'cuff': return wear(o.left ? rig.calfL : rig.calfR, m => { m.color = GREY(1); sweep(m, [0, -0.06, -0.005], [[0.078, -0.115], [0.092, 0]], 0, 360, 10, 1.05); });   // the turned-down top of a boot
    case 'mailsleeve': { const A = o.left ? rig.loArmL : rig.loArmR, v = to(A, o.left ? rig.handL : rig.handR, 1); return wear(A, m => { m.color = GREY(1); m.rod([v[0] * -0.12, v[1] * -0.12, v[2] * -0.12], [v[0] * 0.98, v[1] * 0.98, v[2] * 0.98], 0.06, 9, 0.046); m.color = GREY(0.8); m.rod([v[0] * 0.9, v[1] * 0.9, v[2] * 0.9], v, 0.05, 9, 0.05); }); }   // mail over the forearm
    case 'rope': return wear(rig.pelvis, m => { m.color = GREY(1); m.lathe([0, 0.085, 0.005], [[0.212, 0], [0.22, 0.02], [0.212, 0.04]], 12, 0.78); m.rod([0.06, 0.1, 0.165], [0.07, -0.25, 0.18], 0.012, 4); m.rod([0.04, 0.1, 0.165], [0.03, -0.18, 0.18], 0.012, 4); });
    case 'pouch': return wear(rig.pelvis, m => { m.color = GREY(1); m.blob([-0.2, -0.03, 0.05], [0.06, 0.08, 0.07], 5, 0.2, 4, 7); m.color = GREY(0.75); m.box([-0.2, 0.03, 0.05], [0.07, 0.03, 0.12]); });
    case 'aventail': return wear(rig.spine3, m => { m.color = GREY(1); sweep(m, [neck[0], neck[1], neck[2]], [[0.215, -0.13], [0.16, -0.03], [0.095, 0.07], [0.1, 0.14]], 0, 360, 12, 0.85); });
    case 'chain': return wear(rig.spine3, m => { m.color = GREY(1); sweep(m, [neck[0], neck[1] - 0.02, neck[2] + 0.02], [[0.2, -0.2], [0.21, -0.185]], 20, 160, 8, 0.8); m.blob([neck[0], neck[1] - 0.22, neck[2] + 0.17], [0.03, 0.03, 0.012], 2, 0, 3, 6); });
    case 'quiver': return wear(rig.spine3, m => {
      m.push(trs([0.06, -0.12, -0.19], euler(0, 0, -24)));
      m.color = [0.46, 0.31, 0.2]; m.lathe([0, -0.3, 0], [[0.045, 0], [0.058, 0.5]], 8, 1, 360, true);
      for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.018, z = (i % 2) * 0.02 - 0.01; m.color = [0.76, 0.64, 0.4]; m.rod([x, 0.18, z], [x, 0.36, z], 0.006, 3); m.color = [0.85, 0.82, 0.74]; m.box([x, 0.33, z], [0.03, 0.08, 0.004]); }
      m.pop();
      m.color = [0.4, 0.27, 0.18]; sweep(m, [neck[0], neck[1] - 0.16, neck[2]], [[0.2, -0.02], [0.2, 0.02]], 0, 360, 10, 0.82);
    });
    case 'roundshield': return wear(rig.spine3, m => {               // slung on the back, face outward
      const R = 0.3, face = o.quartered ? [0.58, 0.2, 0.17] : [0.5, 0.38, 0.27];
      m.push(trs([0, -0.2, -0.2], euler(-90, 0, 0)));
      m.color = face; m.lathe([0, 0, 0], [[R, 0], [R * 0.55, 0.03], [R * 0.22, 0.045], [0, 0.045]], 14);
      m.color = [0.3, 0.22, 0.17]; m.lathe([0, 0, 0], [[0, -0.012], [R, -0.006]], 14);
      m.color = [0.4, 0.4, 0.44]; m.lathe([0, 0, 0], [[R + 0.005, -0.008], [R + 0.005, 0.012], [R - 0.025, 0.014]], 14);
      m.color = [0.6, 0.62, 0.66]; m.lathe([0, 0, 0], [[R * 0.24, 0.04], [R * 0.16, 0.08], [0, 0.095]], 8);
      if (o.quartered) { m.color = [0.9, 0.86, 0.74]; m.box([R * 0.42, 0.034, R * 0.42], [R * 0.7, 0.012, R * 0.7]); m.box([-R * 0.42, 0.034, -R * 0.42], [R * 0.7, 0.012, R * 0.7]); }
      m.pop();
    });
    case 'pavise': return wear(rig.spine3, m => {                    // the crossbowman's tall shield
      m.push(trs([0, -0.3, -0.21], euler(-90, 0, 0)));
      m.color = [0.56, 0.18, 0.16]; m.lathe([0, 0, 0], [[0.27, 0], [0.16, 0.04], [0, 0.05]], 12, 1.75);
      m.color = [0.3, 0.22, 0.17]; m.lathe([0, 0, 0], [[0, -0.012], [0.27, -0.006]], 12, 1.75);
      m.color = [0.9, 0.86, 0.74]; m.pushRot([0, 0.046, 0], euler(0, 35, 0)); m.box([0, 0, 0], [0.09, 0.012, 0.62]); m.pop();
      m.pop();
    });
    case 'heater': return wear(rig.loArmL, m => {                    // the knight's shield on his arm: blue, a white cross
      const s = Math.sign(P(rig.loArmL).x) || -1; m.push(trs([s * 0.1, 0.09, 0], euler(0, s * -90 + (o.spin || 0), 0)));
      const y = 0.02, r = [[-0.22, y, 0.26], [0, y + 0.02, 0.29], [0.22, y, 0.26], [0.21, y, 0.02], [0.12, y, -0.24], [0, y, -0.4], [-0.12, y, -0.24], [-0.21, y, 0.02]], mid = [0, y + 0.04, -0.03];
      for (let i = 0; i < r.length; i++) { const p0 = r[i], p1 = r[(i + 1) % r.length]; m.color = o.col || [0.15, 0.33, 0.52]; m.tri(mid, p0, p1); m.color = [0.3, 0.22, 0.17]; m.tri([mid[0], 0, mid[2]], [p1[0], 0, p1[2]], [p0[0], 0, p0[2]]); m.color = [0.4, 0.4, 0.44]; m.rod(p0, p1, 0.01, 4); }
      m.color = [0.92, 0.9, 0.84]; m.box([0, y + 0.045, 0.0], [0.05, 0.012, 0.36]); m.box([0, y + 0.045, 0.08], [0.24, 0.012, 0.05]);
      m.pop();
    });
  }
  return null;
}

/** Put one garb piece on a person. g = [kind, colour, options]. */
export function wearGarb(crowd, slot, rig, sexKey, g, lin) {
  const [kind, col = [1, 1, 1], o = {}] = g, P = b => rig.restWorldPos[b];
  const to = (from, bone, k) => { const v = P(bone).sub(P(from)); return [v.x * k, v.y * k, v.z * k]; };
  const geo = cached(`garb:${sexKey}:${kind}:${JSON.stringify(o)}`, () => shape(kind, o, rig, P, to));
  if (geo) crowd.addPart(slot, geo, null, [0, 1, 1], lin(col));
}

// ---------- who wears what ----------
export const C = {
  cream: [0.9, 0.86, 0.74], linen: [0.82, 0.78, 0.68], red: [0.56, 0.2, 0.17], green: [0.43, 0.52, 0.32], moss: [0.36, 0.42, 0.26], brown: [0.45, 0.33, 0.22], dark: [0.33, 0.24, 0.17],
  plum: [0.4, 0.28, 0.38], teal: [0.25, 0.4, 0.42], azure: [0.14, 0.42, 0.5], royal: [0.13, 0.33, 0.45], jade: [0.27, 0.49, 0.39], madder: [0.58, 0.24, 0.17], hose: [0.66, 0.64, 0.58], blue: [0.2, 0.32, 0.55], navy: [0.16, 0.19, 0.3], leather: [0.46, 0.31, 0.2], steel: [0.6, 0.62, 0.66], mail: [0.46, 0.48, 0.52], ochre: [0.7, 0.55, 0.3], slate: [0.4, 0.46, 0.55],
  cape: [0.36, 0.25, 0.185], ermine: [0.9, 0.83, 0.74], veil: [0.9, 0.86, 0.78], one: [1, 1, 1], rope: [0.78, 0.68, 0.48], fur: [0.88, 0.8, 0.7], white: [0.84, 0.81, 0.74], gold: [0.8, 0.62, 0.25], wine: [0.5, 0.16, 0.18], rust: [0.6, 0.34, 0.2],
};
const TUNICS = [C.green, C.green, C.moss, C.ochre, C.rust, C.slate, C.brown, C.linen, C.plum, C.teal], DRESSES = [C.red, C.wine, C.rust, C.slate, C.moss, C.ochre, C.plum, C.teal, C.green];
const HOODS = [C.brown, C.brown, C.dark, C.moss, C.rust];

/** Which sheet a newcomer is dressed from. */
export function pickRole(rng, male, age) {
  if (age === 'child') return 'child';
  const r = rng.value;
  if (male) return r < 0.34 ? 'villager' : r < 0.56 ? 'farmer' : r < 0.78 ? 'tunic' : r < 0.85 ? 'merchant' : r < 0.9 ? 'archer' : r < (age === 'elder' ? 1 : 0.95) ? 'priest' : 'lord';
  return r < 0.5 ? 'goodwife' : r < 0.68 ? 'baker' : r < 0.93 ? 'maid' : 'lady';
}

/**
 * Dress a look from one of the sheets. Sets the dyes of the pack's clothes, the garb pieces, hat and build.
 * Roles: villager, tunic, farmer, merchant, archer, priest, lord, smith, child, goodwife, baker, maid, lady,
 *        townguard, swordsman, crossbowman, pikeman, knight, plain (the pack's own clothes, nothing added).
 */
export function applyRole(l, role, rng) {
  l.role = role; l.garb = []; l.cut = false; l.dye = null; l.hoodCol = null;
  if (role === 'plain') { if (l.hat === 'conical') l.hat = 'none'; return l; }
  const male = l.male, G = (...g) => l.garb.push(g), peasant = () => { l.body = l.arms = l.legs = l.feet = 'Peasant'; l.bracer = l.belts = l.knee = l.pauldron = false; };
  const hem = (col, bottom = 0.64) => G('skirt', col, { bottom, r1: 0.275 });
  const beard = (c = [0.34, 0.24, 0.17]) => G('beard', l.age === 'elder' ? [0.72, 0.7, 0.66] : c), cuffs = () => { G('cuff', C.leather, { left: true }); G('cuff', C.leather); };
  peasant(); l.cut = true;   // clothes cut to the body (tailor.js) in place of the pack's
  switch (role) {
    case 'villager': { const t = rng.pickFrom(TUNICS), h = rng.pickFrom(HOODS); l.dye = { body: t, arms: t, legs: C.brown, feet: C.leather }; hem(t, 0.6); G('belt', C.leather); G('pouch', C.leather); G('cape', h); cuffs(); l.hat = 'hood'; l.hoodCol = h; break; }
    case 'tunic': { const t = rng.pickFrom(TUNICS); l.dye = { body: t, arms: t, legs: rng.pick(C.brown, C.dark, C.linen), feet: C.dark }; hem(t); G('belt', C.leather); if (rng.chance(0.5)) G('pouch', C.leather);
      l.hat = rng.pick('none', 'none', 'coif', 'flatcap', 'felt', 'cap'); break; }
    case 'farmer': if (rng.chance(0.7)) beard(); l.dye = { body: C.cream, arms: C.cream, legs: C.hose, feet: C.brown }; hem(C.cream, 0.6); G('rope', C.rope); G('pouch', C.leather); l.hat = 'straw'; break;
    case 'merchant': beard(); l.dye = { body: C.jade, arms: C.jade, legs: C.brown, feet: C.dark }; hem(C.jade, 0.6); G('belt', C.leather); G('pouch', C.leather); G('cape', C.brown, { len: 0.14 });
      l.hat = 'flatcap'; l.hatColor = C.brown; l.torso = 1.14; l.belly = 1.36; l.limbs = 1.08; break;
    case 'archer': l.dye = { body: C.brown, arms: C.cream, legs: C.brown, feet: C.leather }; hem(C.brown); G('belt', C.leather); G('cape', C.green); G('quiver'); cuffs(); l.hat = 'hood'; l.hoodCol = C.green; l.bracer = true; break;
    case 'priest': l.dye = { body: C.brown, arms: C.brown, legs: C.brown, feet: C.leather }; G('skirt', C.brown, { bottom: 0.11, r1: 0.31 }); G('rope', C.rope); G('pendant'); l.hat = 'tonsure'; l.bald = true; break;
    case 'lord': beard(); l.dye = { body: C.royal, arms: C.royal, legs: C.navy, feet: C.leather }; G('belt', C.leather); l.hat = 'none'; l.skin = [1, 1, 1]; l.torso = 1.0; l.belly = 1.02; l.limbs = 0.96; l.headLift = 30; break;
    case 'smith': beard([0.2, 0.15, 0.12]); l.dye = { body: C.cream, arms: C.cream, legs: C.brown, feet: C.dark }; G('apron', C.leather, { bottom: 0.42, r1: 0.26 }); G('bib', C.leather); G('belt', C.dark); l.hat = 'none'; break;
    case 'child': l.dye = { body: C.cream, arms: C.cream, legs: C.brown, feet: C.dark }; hem(C.cream, 0.6); G('rope', C.rope); G('pouch', C.leather); l.hat = rng.pick('cap', 'cap', 'none', 'coif'); l.hatColor = C.brown; break;
    case 'goodwife': case 'baker': case 'maid': {
      const d = role === 'maid' || rng.chance(0.6) ? rng.pickFrom(DRESSES) : role === 'baker' ? C.madder : C.wine;
      l.dye = { body: d, arms: d, legs: d, feet: C.leather }; G('skirt', d, { bottom: 0.1, r1: 0.33 });
      if (role !== 'maid' || rng.chance(0.4)) G('apron', C.cream, { bottom: 0.2, r1: 0.33 });
      l.hat = role === 'baker' ? 'coif' : role === 'goodwife' ? 'kerchief' : rng.pick('kerchief', 'coif', 'none', 'kerchief'); l.hatColor = role === 'baker' ? C.white : rng.pick(C.cream, C.white, C.linen);
      break; }
    case 'lady': l.dye = { body: C.wine, arms: C.wine, legs: C.wine, feet: C.leather }; l.hat = 'veil'; l.skin = [1.06, 1, 0.95]; l.torso = l.belly = l.limbs = 1; l.headLift = 30; break;
    // soldiers
    case 'townguard': { beard(); const h = [C.cream, [0.62, 0.18, 0.16]]; l.dye = { body: C.cream, arms: C.cream, armL: h[1], legs: C.brown, feet: C.leather }; G('vest', C.one, { quilt: true, halves: h }); G('skirt', C.one, { bottom: 0.56, r1: 0.29, halves: h });
      G('belt', C.leather); G('aventail', C.mail); G('armshield'); l.hat = 'kettle'; l.torso = 1.06; break; }
    case 'swordsman': beard(); cuffs(); l.dye = { body: C.green, arms: C.green, legs: C.brown, feet: C.leather }; G('vest', C.green, { quilt: true }); G('skirt', C.green, { bottom: 0.56, r1: 0.29 }); G('belt', C.leather); G('aventail', C.mail); G('roundshield'); l.hat = 'kettle'; l.torso = 1.08; break;
    case 'crossbowman': l.dye = { body: C.rust, arms: C.rust, legs: C.brown, feet: C.leather }; cuffs(); G('vest', C.rust, { quilt: true }); G('skirt', C.rust, { bottom: 0.6, r1: 0.29 }); G('belt', C.leather); G('pavise'); G('hipquiver'); l.hat = 'kettle'; break;
    case 'pikeman': l.dye = { body: C.green, arms: C.green, legs: C.brown, feet: C.leather }; cuffs(); G('vest', C.steel); G('pauldron', C.steel, { left: true }); G('pauldron', C.steel); hem(C.green, 0.62); G('belt', C.leather); l.hat = 'sallet'; break;
    case 'knight': l.dye = { body: C.mail, arms: C.mail, legs: C.mail, feet: C.leather }; G('vest', C.azure); G('aventail', C.mail); G('skirt', C.azure, { bottom: 0.42, r1: 0.3 }); G('cross', C.white); G('belt', C.leather); G('mailsleeve', C.mail); G('mailsleeve', C.mail, { left: true }); G('heater'); l.hat = 'great'; l.torso = 1.1; l.limbs = 1.08; break;
  }
  return l;
}
