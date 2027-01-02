// The cutting table for the clan units' clothes. Tunics, sleeves, trousers and armour are made from the body's own
// surface let out by a few centimetres and cut along clean lines, so they bend as the body does; belts, sashes, straps
// and emblems are laid on the body by casting rays at it; hoods, skirts, furs and ragged cloaks are draped as grids.
// Everything a unit wears is gathered by material and merged, so a whole unit is a handful of draw calls.
//
// Model space at the rest pose (arms straight out): metres, y up, z ahead, +x towards the R bones. The renderer mirrors
// a clan unit (Crowd.mirror), so R is the unit's own right hand, as on the sheets.
import * as THREE from '../../town/vendor/three.module.js';
import { MeshBuilder, WorldBatches, trs } from '../../town/src/world/meshbuilder.js';
import { patterns, layer, density } from './patterns.js';

const lin1 = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const lin = (c, k = 1) => [lin1(c[0]) * k, lin1(c[1]) * k, lin1(c[2]) * k];
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export function dice(seed) { let s = seed * 7919 + 17; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** The sheets' washes are softer than a plain dye: a little grey in every colour, no pure white. */
const ink = c => { const g = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; return c.map(v => Math.min(0.95, mix(g, v, c[2] > c[0] ? 0.58 : 0.8) * 1.05)); };
/** Loose vertex lists for one piece of work. */
const blank = () => ({ pos: [], nrm: [], col: [], uv: [], sway: [], idx: [], wgt: [], index: [] });

/** A surface from rows of points. o: closed (each row is a ring), skin(j, i, p) => [[bones], [weights]], colour(j, i), sway(j, i), tile: texture repeats per metre, skip(j, i): leave that square out. */
export function grid(rows, o) {
  const g = blank(), J = rows.length, I = rows[0].length, W = o.closed ? I + 1 : I, at = (j, i) => rows[j][i % I], k = o.tile || 1;
  const N = rows.map(r => r.map(() => [0, 0, 0]));
  const squares = [];
  for (let j = 0; j + 1 < J; j++) for (let i = 0; i + 1 < W; i++) {
    if (o.skip && o.skip(j, i)) continue;
    squares.push([j, i]); const a = at(j, i), b = at(j + 1, i), c = at(j + 1, i + 1), d = at(j, i + 1), n = cross(sub(c, a), sub(d, b));
    for (const [q, w] of [[j, i], [j + 1, i], [j + 1, i + 1], [j, i + 1]]) { const t = N[q][w % I]; t[0] += n[0]; t[1] += n[1]; t[2] += n[2]; }
  }
  const across = rows.map(r => { const u = [0]; for (let i = 1; i < W; i++) u.push(u[i - 1] + Math.hypot(...sub(r[i % I], r[i - 1]))); return u; }), middle = across[J >> 1];
  let v = 0;
  for (let j = 0; j < J; j++) {
    if (j) v += Math.hypot(...sub(at(j, I >> 1), at(j - 1, I >> 1)));
    for (let i = 0; i < W; i++) {
      const p = at(j, i), n = unit(N[j][i % I]), c = o.colour ? o.colour(j, i % I) : 1, [b, w] = o.skin(j, i % I, p);
      g.pos.push(p[0], p[1], p[2]); g.nrm.push(n[0], n[1], n[2]); if (typeof c === 'number') g.col.push(c, c, c); else g.col.push(...c);
      if (o.turned) g.uv.push(v * k, middle[i] * k); else g.uv.push(middle[i] * k, -v * k); g.sway.push(o.sway ? o.sway(j, i % I) : 0);
      for (let q = 0; q < 4; q++) { g.idx.push(b[q] || 0); g.wgt.push(Math.round((w[q] || 0) * 255)); }
    }
  }
  for (const [j, i] of squares) { const a = j * W + i; g.index.push(a, a + W, a + W + 1, a, a + W + 1, a + 1); }
  return g;
}

/** The body of one sex, ready to be measured. */
class Body {
  constructor(assets, p) {
    this.p = p; this.parts = assets.parts; this.rig = assets.rigs[p[0]]; const P = this.P = this.rig.restWorldPos;
    this.neckY = P[this.rig.neck].y; this.shoulderY = P[this.rig.upArmR].y; this.headY = P[this.rig.head].y; this.headZ = P[this.rig.head].z;
    this.wrist = P[this.rig.handR].x - 0.012; this.elbow = P[this.rig.loArmR].x; this.zc = p === 'M_' ? -0.02 : -0.03;
    this.torso = this.soup(['Skin_Torso', 'Skin_Chest']); this.skull = this.soup(['Skin_Head', 'Hair']); this.bald = this.soup(['Skin_Head']);
  }
  /** Triangles of some parts, for casting rays at. */
  soup(names) { return names.map(n => { const a = this.parts[this.p + n]; return { P: a.attributes.position, I: a.index, B: a.attributes.boneIndex, W: a.attributes.boneWeight }; }); }
  /** Where a ray from o along d last leaves (or, if near, first meets) the body: { t, skin } or null. */
  cast(soup, o, d, near = false) {
    let best = null;
    for (const { P, I, B, W } of soup) {
      const X = P.array;
      for (let t = 0; t < I.count; t += 3) {
        const a = I.getX(t) * 3, b = I.getX(t + 1) * 3, c = I.getX(t + 2) * 3;
        const e1x = X[b] - X[a], e1y = X[b + 1] - X[a + 1], e1z = X[b + 2] - X[a + 2], e2x = X[c] - X[a], e2y = X[c + 1] - X[a + 1], e2z = X[c + 2] - X[a + 2];
        const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
        const sx = o[0] - X[a], sy = o[1] - X[a + 1], sz = o[2] - X[a + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < -1e-4 || u > 1.0001) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < -1e-4 || u + v > 1.0001) continue;
        const r = (e2x * qx + e2y * qy + e2z * qz) / det; if (r < 0 || (best && (near ? r > best.t : r < best.t))) continue;
        best = { t: r, v: (u > 0.5 ? b : v > 0.5 ? c : a) / 3, B, W };
      }
    }
    if (best) { const b = [], w = []; for (let k = 0; k < 4; k++) { b.push(best.B.getComponent(best.v, k)); w.push(best.W.getComponent(best.v, k)); } best.skin = [b, w]; }
    return best;
  }
  /** A ring round the body in the plane through c spanned by u and w: n points let out by `off`, drawn taut over hollows. */
  ring(soup, c, u, w, off, n = 36) {
    const hits = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, d = [0, 1, 2].map(k => u[k] * Math.cos(a) + w[k] * Math.sin(a)); return { d, h: this.cast(soup, c, d) }; });
    if (!hits.some(q => q.h)) throw new Error('no body at ' + c);
    let r = hits.map(q => (q.h ? q.h.t : 0)); for (let p = 0; p < n; p++) if (!r[p]) { let a = 1; while (a < n && !r[(p + a) % n]) a++; r[p] = r[(p + a) % n] || 0.15; hits[p].h ||= hits[(p + a) % n].h; }
    for (let p = 0; p < 6; p++) r = r.map((v, i) => Math.max(v, (r[(i + 1) % n] + r[(i + n - 1) % n]) / 2));
    return hits.map((q, i) => ({ p: [0, 1, 2].map(k => c[k] + q.d[k] * (r[i] + off)), d: q.d, skin: q.h.skin }));
  }
}
const bodies = new Map();
export function bodyOf(assets, p) { let b = bodies.get(p); if (!b) bodies.set(p, b = new Body(assets, p)); return b; }

/** Cloth pulled taut: every point moves to the middle of its neighbours, but never closer to the body than it was let out. */
function relax(sets, times) {
  const at = new Map(), pts = [], of = sets.map(s => s.verts.map(v => { const k = v.r.map(c => Math.round(c * 5000)).join(); let q = at.get(k); if (q === undefined) { at.set(k, q = pts.length); pts.push({ r: v.r, n: [0, 0, 0], d: v.d, p: v.p.slice(), near: new Set() }); } for (let c = 0; c < 3; c++) pts[q].n[c] += v.n[c]; return q; }));
  const edges = new Map(), tris = []; sets.forEach((s, m) => { const I = s.a.index; for (let t = 0; t < I.count; t += 3) { const q = [0, 1, 2].map(j => of[m][I.getX(t + j)]); tris.push(q); for (let j = 0; j < 3; j++) { const a = q[j], b = q[(j + 1) % 3], k = a < b ? a + '_' + b : b + '_' + a; edges.set(k, (edges.get(k) || 0) + 1); pts[a].near.add(b); pts[b].near.add(a); } } });
  for (const [k, n] of edges) if (n === 1) for (const q of k.split('_')) pts[q].rim = true;
  for (const q of pts) { q.n = unit(q.n); q.near = [...q.near]; }
  for (let i = 0; i < times; i++) { const next = pts.map(q => { if (q.rim || !q.near.length) return q.p; const m = [0, 0, 0]; for (const b of q.near) for (let c = 0; c < 3; c++) m[c] += pts[b].p[c] / q.near.length; const p = q.p.map((v, c) => mix(v, m[c], 0.7)), out = dot(sub(p, q.r), q.n); return out < q.d ? p.map((v, c) => v + q.n[c] * (q.d - out)) : p; }); next.forEach((p, k) => { pts[k].p = p; }); }
  for (const q of pts) q.m = [0, 0, 0]; for (const [a, b, c] of tris) { const n = cross(sub(pts[b].p, pts[a].p), sub(pts[c].p, pts[a].p)); for (const q of [a, b, c]) for (let k = 0; k < 3; k++) pts[q].m[k] += n[k]; }
  sets.forEach((s, m) => s.verts.forEach((v, i) => { const q = pts[of[m][i]], n = unit(q.m); v.p = q.p.slice(); v.n = dot(n, q.n) < 0 ? n.map(c => -c) : n; }));
}
/** A finished layer over the trunk, in the form rays are cast at; the arms are left out. */
function layerOf(g, reach = 0.2) {
  const index = []; for (let t = 0; t < g.index.length; t += 3) if ([0, 1, 2].every(k => Math.abs(g.pos[g.index[t + k] * 3]) < reach)) index.push(g.index[t], g.index[t + 1], g.index[t + 2]);
  return { P: { array: g.pos }, I: { count: index.length, getX: i => index[i] }, B: { getComponent: (v, k) => g.idx[v * 4 + k] }, W: { getComponent: (v, k) => g.wgt[v * 4 + k] / 255 } };
}
// how far each thing stands off the clothes under it
const LIE = 0.006;

/** Everything one unit wears, collected by material. */
export class Bench {
  constructor(body) { this.body = body; this.rig = body.rig; this.sets = new Map(); this.open = []; this.layers = []; this.under = 9; }
  /** The trunk as dressed so far. */
  get trunk() { return this.body.torso.concat(this.layers); }
  P(bone) { return this.body.P[bone]; }
  set(tex) { let s = this.sets.get(tex); if (!s) this.sets.set(tex, s = blank()); return s; }
  /** Add finished vertices, dyed. */
  add(tex, g, colour = [1, 1, 1]) {
    const s = this.set(tex), base = s.pos.length / 3, c = lin(ink(colour)), push = (a, b) => { for (let i = 0; i < b.length; i++) a.push(b[i]); };
    for (const k of ['pos', 'nrm', 'uv', 'sway', 'idx', 'wgt']) push(s[k], g[k]);
    for (let i = 0; i < g.col.length; i += 3) s.col.push(g.col[i] * c[0], g.col[i + 1] * c[1], g.col[i + 2] * c[2]);
    for (const i of g.index) s.index.push(i + base);
  }
  /** A builder for solid things that follow one bone; positions are relative to `at` (the bone's joint if left out). */
  on(tex, bone, at = null) {
    const w = new WorldBatches(), b = new MeshBuilder(w, 'piece', density(tex)), p = at || this.P(bone); b.washAmp = 0.05; w.place(trs([p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]]));
    this.open.push({ tex, bone, b }); return b;
  }
  solid({ tex, bone, b }) {
    const q = b.toGeometry(); if (!q) return; const n = q.attributes.position.count, g = blank();
    g.pos = q.attributes.position.array; g.nrm = q.attributes.normal.array; g.col = q.attributes.color.array; g.uv = q.attributes.uv.array; g.index = q.index.array;
    for (let i = 0; i < n; i++) { g.sway.push(0); g.idx.push(bone, 0, 0, 0); g.wgt.push(255, 0, 0, 0); } this.add(tex, g);
  }
  /** Merge and hand over: { tex, geometry }, one piece whose vertices each know their pattern. */
  finish() {
    for (const o of this.open) this.solid(o); this.open = [];
    const all = blank(), lay = [];
    for (const [tex, s] of this.sets) {
      // weights are bytes: make each four add up to exactly 255, or a body far from the middle of the map is pulled apart
      for (let i = 0; i < s.wgt.length; i += 4) { let k = i, sum = 0; for (let j = i; j < i + 4; j++) { sum += s.wgt[j]; if (s.wgt[j] > s.wgt[k]) k = j; } s.wgt[k] += 255 - sum; }
      const base = all.pos.length / 3, n = s.pos.length / 3, l = layer(tex);
      for (const k of ['pos', 'nrm', 'col', 'uv', 'sway', 'idx', 'wgt']) { const a = all[k], b = s[k]; for (let i = 0; i < b.length; i++) a.push(b[i]); }
      for (const i of s.index) all.index.push(i + base); for (let i = 0; i < n; i++) lay.push(l);
    }
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(Float32Array.from(a), n);
    g.setAttribute('position', f(all.pos, 3)); g.setAttribute('normal', f(all.nrm, 3)); g.setAttribute('color', f(all.col, 3)); g.setAttribute('uv', f(all.uv, 2)); g.setAttribute('aSway', f(all.sway, 1)); g.setAttribute('aLayer', f(lay, 1));
    g.setAttribute('boneIndex', new THREE.BufferAttribute(Uint8Array.from(all.idx), 4)); g.setAttribute('boneWeight', new THREE.BufferAttribute(Uint8Array.from(all.wgt), 4, true)); g.setIndex(all.index);
    return { tex: patterns(), geometry: g };
  }
  /** Add a plain piece made ready with rigid(): what follows a prop slot, such as a bow or an arrow. */
  loose(q, tint = [1, 1, 1]) {
    const A = q.attributes, n = A.position.count, g = blank();
    g.pos = A.position.array; g.nrm = A.normal.array; g.uv = A.uv.array; g.idx = A.boneIndex.array; g.wgt = A.boneWeight.array; g.index = q.index ? q.index.array : [...Array(n).keys()];
    for (let i = 0; i < n; i++) { g.sway.push(0); for (let k = 0; k < 3; k++) g.col.push((A.color ? A.color.array[i * A.color.itemSize + k] : 1) * tint[k]); }
    const s = this.set(''), base = s.pos.length / 3; for (const k of ['pos', 'nrm', 'col', 'uv', 'sway', 'idx', 'wgt']) for (let i = 0; i < g[k].length; i++) s[k].push(g[k][i]);
    for (const i of g.index) s.index.push(i + base);
  }

  // ---------- cut from the body ----------
  /** Body parts let out by `grow` (metres, or a function of the rest position), keeping the side of each plane [a, b, c, d] where ax + by + cz + d > 0 (`arms`: x counts from the middle outwards on both sides). */
  shell(tex, colour, names, grow, planes = [], o = {}) {
    const B = this.body, k = density(tex), g = blank(), zc = B.zc, sy = B.shoulderY, az = B.P[this.rig.upArmR].z, lx = B.P[this.rig.thighR].x;
    // gather, let out, and (taut) pull the cloth flat between the high points of the body, as real cloth hangs
    const sets = names.map(name => {
      const a = B.parts[B.p + name], P = a.attributes.position, N = a.attributes.normal, verts = [];
      for (let i = 0; i < P.count; i++) { const r = [P.getX(i), P.getY(i), P.getZ(i)], n = [N.getX(i), N.getY(i), N.getZ(i)], d = typeof grow === 'number' ? grow : grow(...r, n); verts.push({ r, n, d, p: r.map((v, k) => v + n[k] * d) }); }
      return { name, a, verts };
    });
    if (o.taut) relax(sets, o.taut);
    for (const { name, a, verts: raw } of sets) {
      const bi = a.attributes.boneIndex, bw = a.attributes.boneWeight, limb = /Arm|Forearm|Hand/.test(name), leg = /Thigh|Calf/.test(name);
      const verts = raw.map(({ n, p }, i) => {
        const [x, y, z] = p; if (o.bend) o.bend(p, n);
        const ax = Math.abs(x), turn = (a2, r) => Math.abs(a2) * r, sx = Math.sign(x) || 1;
        const uv = limb ? [turn(Math.atan2(y - sy, z - az), 0.055) * k, ax * k] : leg ? [turn(Math.atan2(x - sx * lx, z + 0.02), 0.085) * k + sx, y * k] : ax > 0.19 && y > sy - 0.12 ? [turn(Math.atan2(y - sy, z - az), 0.07) * k, ax * k] : [turn(Math.atan2(x, z - zc), 0.15) * k, y * k];
        const crease = 1 - 0.1 * (limb ? 0.5 + 0.5 * Math.sin(ax * 95 + z * 30) : 0.5 + 0.5 * Math.sin(x * 60 + y * 9));
        return { p, n, uv, c: crease, b: [0, 1, 2, 3].map(j => bi.getComponent(i, j)), w: [0, 1, 2, 3].map(j => Math.round(bw.getComponent(i, j) * 255)), side: planes.map(f => f[0] * (o.arms ? ax : x) + f[1] * y + f[2] * z + f[3]) };
      });
      const put = v => { if (v.at === undefined) { v.at = g.pos.length / 3; g.pos.push(...v.p); g.nrm.push(...v.n); g.col.push(v.c, v.c, v.c); g.uv.push(...v.uv); g.sway.push(0); g.idx.push(...v.b); g.wgt.push(...v.w); } return v.at; };
      const between = (u, v, t) => ({ p: u.p.map((q, i) => mix(q, v.p[i], t)), n: unit(u.n.map((q, i) => mix(q, v.n[i], t))), uv: u.uv.map((q, i) => mix(q, v.uv[i], t)), c: mix(u.c, v.c, t), b: (t < 0.5 ? u : v).b, w: (t < 0.5 ? u : v).w, side: u.side.map((q, i) => mix(q, v.side[i], t)) });
      for (let t = 0; t < a.index.count; t += 3) {
        let poly = [0, 1, 2].map(j => verts[a.index.getX(t + j)]);
        for (let f = 0; f < planes.length && poly.length; f++) { const out = []; for (let j = 0; j < poly.length; j++) { const u = poly[j], v = poly[(j + 1) % poly.length], su = u.side[f], sv = v.side[f]; if (su > 0) out.push(u); if ((su > 0) !== (sv > 0)) out.push(between(u, v, su / (su - sv))); } poly = out; }
        for (let j = 1; j + 1 < poly.length; j++) g.index.push(put(poly[0]), put(poly[j]), put(poly[j + 1]));
      }
    }
    if (names.includes('Skin_Torso') && !o.under) this.layers.push(layerOf(g));
    this.add(tex, g, colour); return g;
  }
  /** A coat or shirt body, shoulders included. */
  coat(tex, colour, o = {}) { this.shell(tex, colour, ['Skin_Torso', 'Skin_Chest', 'Skin_UpperArm'], o.grow ?? 0.018, [[0, -1, 0, this.body.neckY - (o.neck ?? -0.022)], [-1, 0, 0, 0.3]], { arms: true, taut: o.taut ?? 26 }); }
  /** Both sleeves. to: 0 the shoulder, 0.5 the elbow, 1 the wrist; loose: how much wider they get (metres) towards the end; puff: gathered at the end. */
  sleeves(tex, colour, o = {}) {
    const B = this.body, x0 = B.P[this.rig.upArmR].x, end = mix(x0, B.wrist, o.to ?? 1), loose = o.loose ?? 0.012, base = o.grow ?? 0.019;
    const wide = x => { const t = (Math.abs(x) - x0) / (end - x0); return base + loose * (o.puff ? Math.sin(Math.PI * Math.min(1, Math.max(0, t)) ** 1.5) : smooth(t)); };
    this.shell(tex, colour, ['Skin_UpperArm', 'Skin_Forearm'], wide, [[-1, 0, 0, end], ...(o.from ? [[1, 0, 0, -mix(x0, B.wrist, o.from)]] : [])], { arms: true, bend: o.droop ? p => { p[1] -= o.droop * smooth((Math.abs(p[0]) - x0) / (end - x0)); } : null });
    if (o.cuff) this.armBand(tex, o.cuff, end - 0.008, 0.022, wide(end) + 0.045);
  }
  /** A ring round both forearms at x. */
  armBand(tex, colour, x, width, r, r1 = r) { for (const [lo, s] of [[this.rig.loArmR, 1], [this.rig.loArmL, -1]]) { const m = this.on(tex, lo), a = this.P(lo), y = this.P(s > 0 ? this.rig.handR : this.rig.handL), t = (x - width / 2 - Math.abs(a.x)) / (Math.abs(y.x) - Math.abs(a.x)), z = (y.z - a.z) * t; m.color = colour; m.rod([s * (x - width / 2 - Math.abs(a.x)), 0, z], [s * (x + width / 2 - Math.abs(a.x)), 0, z], r, 12, r1); } }
  /** Trousers down to height `to`; bag: how full they are, gathered at the end. */
  trousers(tex, colour, o = {}) {
    const to = o.to ?? 0.1, bag = o.bag ?? 0.02, top = 0.9, full = y => 0.013 + bag * Math.pow(Math.sin(Math.PI * smooth(Math.max(0, Math.min(1, (top - y) / (top - to))) ** 1.5 * 0.94)), 0.8);
    this.shell(tex, colour, ['Skin_Thigh', 'Skin_Calf'], (x, y) => full(y), [[0, 1, 0, -to], [0, -1, 0, this.under]]);   // nothing is made where the skirt hides it, so nothing can come through
    if (this.under > 1) this.shell(tex, colour, ['Skin_Torso'], 0.013, [[0, -1, 0, 1.0]], { under: true });
    if (o.cuff !== false) for (const ca of [this.rig.calfR, this.rig.calfL]) { const c = this.P(ca), m = this.on(tex, to < c.y ? ca : ca === this.rig.calfR ? this.rig.thighR : this.rig.thighL, [c.x, 0, c.z]), r = this.legRadius(c.x, to) + full(to) + 0.006; m.color = shade(colour, 0.86); m.rod([0, to - 0.012, this.legZ], [0, to + 0.026, this.legZ], r, 14, r * 1.02); }
  }
  legRadius(x, y) { const B = this.body; B.legs ||= B.soup(['Skin_Thigh', 'Skin_Calf']); let lo = 1, hi = -1, r = 0; for (const s of [1, -1]) { const h = B.cast(B.legs, [x, y, -0.05], [0, 0, s]); if (h) { const z = -0.05 + s * h.t; lo = Math.min(lo, z); hi = Math.max(hi, z); } } this.legZ = (lo + hi) / 2 - B.P[this.rig.calfR].z; for (const s of [1, -1]) { const h = B.cast(B.legs, [x, y, (lo + hi) / 2], [s * Math.sign(x), 0, 0]); if (h && h.t < 0.11) r = Math.max(r, h.t); } return Math.max(r, (hi - lo) / 2); }
  /** Bandage or stockings on the shins. */
  wraps(colour, top = 0.43, low = 0.08, tex = 'bands') { this.shell(tex, colour, ['Skin_Calf'], 0.011, [[0, -1, 0, top], [0, 1, 0, -low]]); }
  shoes(colour, o = {}) { for (const R of [true, false]) this.shoe(R, colour, o); }
  shoe(right, colour, o) {
    const F = this.P(right ? this.rig.footR : this.rig.footL), T = this.P(right ? this.rig.ballR : this.rig.ballL), m = this.on('leather', right ? this.rig.footR : this.rig.footL, [0, 0, 0]), dx = (T.x - F.x) / ((T.z - F.z) || 1);
    const ring = [[F.z - 0.08, 0.014, 0.036], [F.z - 0.062, 0.042, 0.085], [F.z - 0.01, 0.055, 0.115], [F.z + 0.05, 0.053, 0.088], [T.z, 0.057, 0.064], [T.z + 0.045, 0.05, 0.05], [T.z + 0.085, 0.032, 0.036], [T.z + 0.105, 0.006, 0.02]];
    m.color = colour; const at = ([z, w, top], k) => { const a = k / 12 * TAU; return [F.x + (z - F.z) * dx + Math.cos(a) * w, Math.max(0.004, top * 0.5 + Math.sin(a) * top * 0.52), z]; };
    for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < 12; k++) m.quad(at(ring[i], k), at(ring[i], k + 1), at(ring[i + 1], k + 1), at(ring[i + 1], k));
    const h = o.high ?? 0.12; m.rod([F.x, 0.05, F.z - 0.012], [F.x, h, F.z - 0.012], 0.06, 12, 0.056); m.color = shade(colour, 0.72); m.rod([F.x, h - 0.018, F.z - 0.012], [F.x, h + 0.006, F.z - 0.012], 0.0605, 12);
  }
  /** Soft boots up the shin with a turned-down top. */
  boots(colour, top = 0.3, cuff = null) {
    this.shoes(colour); this.shell('leather', colour, ['Skin_Calf'], 0.014, [[0, -1, 0, top], [0, 1, 0, -0.08]]);
    for (const ca of [this.rig.calfR, this.rig.calfL]) { const c = this.P(ca), m = this.on('leather', ca, [c.x, 0, c.z]), r = this.legRadius(c.x, top) + 0.02; m.color = cuff || shade(colour, 1.12); m.rod([0, top - 0.05, this.legZ], [0, top + 0.012, this.legZ], r, 12, r + 0.008); m.color = shade(colour, 0.6); m.rod([0, 0.15, this.legZ * 0.5], [0, 0.165, this.legZ * 0.5], 0.064, 10); }
  }
  /** Straw or rope sandals on bare feet. */
  sandals(colour) {
    for (const R of [true, false]) {
      const f = R ? this.rig.footR : this.rig.footL, F = this.P(f), T = this.P(R ? this.rig.ballR : this.rig.ballL), m = this.on('straw', f, [0, 0, 0]), dx = (T.x - F.x) / ((T.z - F.z) || 1), X = z => F.x + (z - F.z) * dx; m.color = colour;
      const sole = [[F.z - 0.085, 0.02], [F.z - 0.06, 0.042], [F.z, 0.045], [T.z, 0.054], [T.z + 0.05, 0.048], [T.z + 0.09, 0.022]];
      for (let i = 0; i + 1 < sole.length; i++) { const [a, w] = sole[i], [b, u] = sole[i + 1]; m.quad([X(a) - w, 0.016, a], [X(b) - u, 0.016, b], [X(b) + u, 0.016, b], [X(a) + w, 0.016, a]); for (const s of [-1, 1]) m.quad([X(a) + s * w, 0.016, a], [X(b) + s * u, 0.016, b], [X(b) + s * u, 0, b], [X(a) + s * w, 0, a]); }
      m.color = shade(colour, 0.66); const arch = (z, w, h) => { let p = null; for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI, q = [X(z) + Math.cos(a) * w, 0.012 + Math.sin(a) * h, z + Math.sin(a) * -0.01]; if (p) m.rod(p, q, 0.0085, 5); p = q; } };
      arch(T.z + 0.005, 0.054, 0.05); arch(F.z + 0.045, 0.05, 0.082); m.rod([F.x, 0.098, F.z - 0.014], [F.x, 0.112, F.z - 0.014], 0.044, 12); for (const s of [-1, 1]) m.rod([X(F.z) + s * 0.047, 0.012, F.z], [F.x + s * 0.04, 0.105, F.z - 0.01], 0.007, 4);
    }
  }

  // ---------- laid on the body ----------
  /** A band round the body through c: dir is the way across the front (tilted for a strap), w its width. */
  band(tex, colour, c, dir, w, off = LIE, o = {}) {
    const d = unit(dir), n = unit(cross(d, [0, 0, 1])), R = this.body.ring(this.trunk, c, d, [0, 0, 1], off, 40), rows = [-1, -0.8, 0.8, 1].map((k, j) => R.map(q => q.p.map((v, i) => v + n[i] * k * w / 2 - (j % 3 === 0 ? q.d[i] * 0.01 : 0))));
    this.add(tex, grid(rows, { closed: true, turned: true, tile: density(tex), skin: (j, i) => this.bind(R[i]), colour: j => (j % 3 === 0 ? 0.72 : 1) }), colour); return R;
  }
  /** Straps and belts go with the trunk, never with an arm. */
  bind(q) { if (q.bound) return q.bound; const r = this.rig; if (q.p[1] < 1.13) return q.bound = [[r.pelvis, r.spine1], [0.65, 0.35]]; if (Math.abs(q.p[0]) < 0.19) return q.bound = q.skin;
    const trunk = new Set([r.pelvis, r.spine1, r.spine2, r.spine3, r.neck]); const [b, w] = q.skin; let s = 0; const nw = w.map((v, i) => { const k = trunk.has(b[i]) ? v : 0; s += k; return k; }); return q.bound = s > 0.05 ? [b, nw.map(v => v / s)] : [[q.p[1] < 1.02 ? r.pelvis : r.spine3], [1]]; }
  belt(colour, y = 1.03, w = 0.045, o = {}) {
    const R = this.band(o.tex || 'leather', colour, [0, y, this.body.zc], [1, 0, 0], w, o.lift ?? 0.009), f = R[10].p, m = this.on(o.tex || 'leather', this.rig.pelvis, [0, 0, 0]);
    if (o.buckle !== false) { const b = this.on('steel', this.rig.pelvis, [0, 0, 0]); b.color = o.metal || [0.62, 0.52, 0.32]; b.box([0.01, y, f[2] + 0.004], [0.05, w * 1.25, 0.012]); }
    if (o.tail !== 0) { m.color = shade(colour, 0.9); m.box([0.035, y - (o.tail ?? 0.2) / 2, f[2] + 0.008], [0.028, o.tail ?? 0.2, 0.01]); }
    return R;
  }
  /** A cloth sash knotted in front (or at a side: knot in metres, + towards the right hand) with hanging ends. */
  sash(colour, o = {}) {
    const y = o.y ?? 1.04, h = o.h ?? 0.085, R = this.band('cloth', colour, [0, y, this.body.zc], [1, 0.02, 0], h, o.lift ?? 0.012), x = o.knot ?? 0.03, q = R.reduce((a, b) => (b.d[2] > 0.1 && Math.abs(b.p[0] - x) < Math.abs(a.p[0] - x) ? b : a), R[10]), z = q.p[2], r = this.rig;
    this.band('cloth', shade(colour, 0.84), [0, y + 0.004, this.body.zc], [1, -0.05, 0], h * 0.3, (o.lift ?? 0.012) + 0.006);
    const m = this.on('cloth', r.pelvis, [0, 0, 0]); m.color = colour; m.blob([x, y - 0.005, z + 0.012], [0.042, 0.036, 0.026], 3, 0.18, 5, 8); m.color = shade(colour, 0.86); m.blob([x + 0.035, y + 0.016, z + 0.008], [0.035, 0.018, 0.018], 5, 0.2, 4, 7); m.blob([x - 0.035, y + 0.012, z + 0.008], [0.033, 0.018, 0.018], 6, 0.2, 4, 7);
    for (const [s, L, w] of o.ends || [[0.018, 0.36, 0.055], [-0.03, 0.28, 0.05]]) this.tail('cloth', shade(colour, s > 0 ? 1 : 0.88), [x + s, y - 0.02, z + 0.014], L, w, x + s * 2.2, 0.05);
  }
  /** A loose end of cloth hanging from p on the hips, going with the nearer leg. */
  tail(tex, colour, p, L, w, x1, z1 = 0.04) {
    const r = this.rig, B = this.body, on = this.layers, leg = x1 > 0 ? r.thighR : r.thighL, rows = [], over = (x, y, z) => { const h = B.cast(on, [x, y, B.zc], [0, 0, 1]); return Math.max(z, h ? B.zc + h.t + 0.012 : z); }; for (let j = 0; j <= 7; j++) { const t = j / 7; rows.push([-1, -0.35, 0.35, 1].map((k, i) => [mix(p[0], x1, t) + k * w / 2 * (1 + 0.25 * t) , p[1] - L * t, over(mix(p[0], x1, t) + k * w / 2, p[1] - L * t, p[2] + z1 * smooth(t)) + (i === 1 ? 0.01 : i === 2 ? -0.006 : 0) * Math.sin(t * 5 + 1)])); }
    this.add(tex, grid(rows, { tile: density(tex), skin: j => { const h = 0.75 * smooth(j / 5); return [[r.pelvis, leg], [1 - h, h]]; }, sway: j => (j / 7) ** 1.5 * 0.5, colour: j => 1 - 0.1 * j / 7 }), colour);
  }
  /** A strap over one shoulder (+1 the right) down to the other hip. */
  strap(tex, colour, over, w = 0.045, o = {}) { const top = [over * (o.x ?? 0.1), this.body.neckY - 0.01], low = [-over * 0.15, o.low ?? 1.04], c = [(top[0] + low[0]) / 2, (top[1] + low[1]) / 2, this.body.zc]; return this.band(tex, colour, c, [top[0] - low[0], top[1] - low[1], 0], w, o.lift ?? LIE); }
  /** A narrow piece laid down the chest through points [x, y]. side 1 front, -1 back. */
  strip(tex, colour, pts, w, off = LIE, side = 1) {
    const way = []; for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < 6; k++) way.push([mix(pts[i][0], pts[i + 1][0], k / 6), mix(pts[i][1], pts[i + 1][1], k / 6)]); way.push(pts[pts.length - 1]);
    const B = this.body, skins = [], rows = way.map((q, j) => { const a = way[Math.max(0, j - 1)], b = way[Math.min(way.length - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; const sk = []; skins.push(sk); return [-1, 0, 1].map(k => { const x = q[0] + n[0] * k * w / 2, y = q[1] + n[1] * k * w / 2, h = B.cast(this.trunk, [x, y, B.zc], [0, 0, side]); const p = [x, y, B.zc + side * ((h ? h.t : 0.05) + off)]; sk.push(this.bind({ skin: h ? h.skin : [[this.rig.spine3], [1]], p })); return p; }); });
    this.add(tex, grid(rows, { tile: density(tex), skin: (j, i) => skins[j][i] }), colour);
  }
  /** A clan emblem on the chest (or, with `on`, on any piece of work already made): centre x, y and size in metres. */
  emblem(kind, colour, x, y, size, o = {}) {
    const B = this.body, n = 8, side = o.side || 1, h = (o.tall || 1) * size, skins = [], rows = []; let last = null;
    for (let j = 0; j <= n; j++) { const row = [], sk = []; for (let i = 0; i <= n; i++) {
      const u = (i / n - 0.5) * size, v = (0.5 - j / n) * h, px = x + u, py = y + v; let p, s;
      if (o.on) { const hit = onto(o.on, px, py, side); if (hit) last = hit; p = [px, py, (last ? last.z : 0.1) + side * 0.015]; s = last ? last.skin : [[this.rig.pelvis], [1]]; }
      else { const hit = B.cast(this.trunk, [px, py, B.zc], [0, 0, side]); if (hit) last = hit; p = [px, py, B.zc + side * ((last ? last.t : 0.1) + 0.013 + (o.lift || 0))]; s = this.bind({ skin: last ? last.skin : [[this.rig.spine3], [1]], p }); }
      row.push(p); sk.push(s); } rows.push(row); skins.push(sk); }
    const g = grid(rows, { skin: (j, i) => skins[j][i] }); g.uv = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) g.uv.push(side > 0 ? 1 - i / n : i / n, 1 - j / n);   // the renderer turns it over: see the top of the file
    this.add('emblem:' + kind, g, colour);
  }
  /** Body armour or a jerkin: the trunk let out, with armholes at x. */
  vest(tex, colour, o = {}) {
    const B = this.body, x = o.x ?? 0.175, low = o.low ?? 0.99, grow = o.grow ?? 0.036, top = B.neckY - (o.neck ?? 0.014);
    this.shell(tex, colour, ['Skin_Torso', 'Skin_Chest', 'Skin_UpperArm'], grow, [[-1, 0, 0, x], [0, 1, 0, -low], [0, -1, 0, top], ...(o.front ? [[0, 0, 1, 0.03]] : [])], { arms: true, taut: 26 });
    if (o.trim) { const R = B.ring(B.torso, [0, low + 0.01, B.zc], [1, 0, 0], [0, 0, 1], grow + 0.002, 36); this.add('leather', grid([-0.013, 0.013].map(d => R.map(q => [q.p[0], q.p[1] + d, q.p[2]])), { closed: true, turned: true, tile: 3, skin: (j, i) => this.bind(R[i]) }), o.trim); }
  }

  // ---------- draped ----------
  /**
   * The skirt of a tunic, a robe or a loincloth, from the waist to height `low`, going with the legs.
   * o: { top, r (radius at the hem), pleats, ragged, slit: open at both sides below this share of its length, front: open in front, hem: colour of a band along the edge, only: [from, to] degrees (90 is the front), out: let out }
   */
  skirt(tex, colour, o = {}) {
    const B = this.body, r = this.rig, top = o.top ?? 1.06, low = o.low ?? 0.55, n = o.ragged ? 60 : 56, rows = [], J = o.ragged ? 12 : 9, rnd = dice(o.seed || 5), pleats = o.pleats ?? 11, depth = o.depth ?? 0.035, hem = o.r ?? 0.26;
    const R = B.ring(this.trunk, [0, top, B.zc], [1, 0, 0], [0, 0, 1], (o.lift ?? 0.004), n), tear = Array.from({ length: n }, () => rnd()), pel = this.P(r.pelvis), thigh = this.P(r.thighR).x, knee = this.P(r.calfR).y;
    B.hips ||= B.soup(['Skin_Torso', 'Skin_Thigh']); const clear = y => (y > 0.56 ? B.ring(B.hips, [0, y, B.zc], [1, 0, 0], [0, 0, 1], 0.055, n).map(q => { const h = B.cast(done, [0, y, B.zc], q.d); return Math.max(Math.hypot(q.p[0], q.p[2] - B.zc), h ? h.t + 0.014 : 0); }) : null), done = this.layers.slice();
    for (let j = 0; j <= J; j++) { const hip = j ? clear(mix(top, low, j / J)) : null, t = j / J, e = smooth(t * 1.15) * 0.55 + 0.45 * t; rows.push(R.map((q, i) => {
      const a = i / n * TAU, rag = o.ragged ? (tear[i] * (i % 2 ? 1 : 0.35)) * o.ragged * smooth((t - 0.4) / 0.6) : 0, fold = 1 + depth * smooth(t * 1.6) * Math.cos(a * pleats), x0 = q.p[0], z0 = q.p[2] - B.zc, h = Math.cos(a) * hem * fold, z = Math.sin(a) * hem * (o.squash ?? 0.8) * fold;
      let px = mix(x0, h, e), pz = mix(z0, z, e); if (hip) { const l = Math.hypot(px, pz), k = Math.max(1, hip[i] / l); px *= k; pz *= k; }
      return [px, mix(top, low, t) + rag * (top - low), pz + B.zc + 0.008 * t]; })); }
    const deg = i => (i + 0.5) / n * 360, gap = (j, i) => { const d = deg(i), t = (j + 0.5) / J; if (o.only && (d < o.only[0] || d > o.only[1])) return true; if (o.slit && t > o.slit && (Math.abs(d - 180) < 7 || d < 7 || d > 353)) return true; return !!(o.front && t > o.front && Math.abs(d - 90) < 9 + 16 * (t - o.front)); };
    const open = o.only ? top : o.slit || o.front ? mix(top, low, o.slit || o.front) + 0.03 : low + 0.12; if (!o.only) this.under = Math.min(this.under, open);
    const skin = (j, i, p) => { const below = Math.max(0, Math.min(1, (pel.y + 0.03 - p[1]) / (pel.y - low + 0.03))), leg = Math.min(0.97, below * 2.7), right = Math.max(0, Math.min(1, 0.5 + p[0] / Math.max(0.09, thigh) * 0.5)), calf = p[1] < knee ? Math.min(0.7, (knee - p[1]) / 0.25) : 0;
        if (right > 0.97 || right < 0.03) { const Q = right > 0.5; return [[r.pelvis, Q ? r.thighR : r.thighL, Q ? r.calfR : r.calfL], [1 - leg, leg * (1 - calf), leg * calf]]; } return [[r.pelvis, r.thighR, r.thighL], [1 - leg, leg * right, leg * (1 - right)]]; };
    const g = grid(rows, { closed: true, tile: density(tex), skip: gap, sway: j => (j / J) ** 1.6 * 0.9, colour: (j, i) => 1 - 0.14 * j / J + (o.ragged ? (tear[i] - 0.5) * 0.3 * j / J : 0.1 * smooth(j / J * 1.6) * Math.cos(i / n * TAU * pleats)), skin });
    if (o.hem) { const out = (p, k) => [p[0] * k, p[1], (p[2] - B.zc) * k + B.zc], edge = [0.35, 1.04].map(t => rows[J].map((p, i) => out(p.map((v, k) => mix(rows[J - 1][i][k], v, t)), 1.02))); this.add('cloth', grid(edge, { closed: true, tile: density('cloth'), skip: (j, i) => gap(J - 1, i), sway: () => 0.9, skin }), o.hem); }
    this.layers.push(layerOf(g, 9)); this.add(tex, g, colour); return g;
  }
  /**
   * Cloth hung from the head or the neck. rows: [radius, height, gap (degrees open each side of the front), back (moved back, metres), body (share that goes with the chest)] from `at`.
   * o: { bone, n, squash, folds, ragged, sway, tuft }
   */
  drape(tex, colour, at, rows, o = {}) {
    const r = this.rig, n = o.n || 32, rnd = dice(o.seed || 3), tear = Array.from({ length: n + 1 }, () => rnd()), J = rows.length, sq = o.squash ?? 1.12, pts = rows.map(([rad, y, gap = 0, back = 0], j) => Array.from({ length: n + 1 }, (_, i) => {
      const a = (90 + gap + (360 - 2 * gap) * i / n) * RAD, t = j / (J - 1), f = 1 + (o.folds ? 0.055 * t * Math.cos(i / n * TAU * o.folds) : 0) + (o.tuft ? (rnd() - 0.5) * o.tuft : 0), rag = o.ragged && j > J - 4 ? tear[i] * (i % 2 ? 1 : 0.3) * o.ragged * (j - J + 4) / 3 : 0;
      return [at[0] + Math.cos(a) * rad * f, at[1] + y + rag, at[2] + Math.sin(a) * rad * sq * f - back]; }));
    const g = grid(pts, { tile: density(tex), sway: j => (o.sway || 0) * (j / (J - 1)) ** 2, colour: (j, i) => 1 - 0.1 * j / J + (o.folds ? 0.09 * j / J * Math.cos(i / n * TAU * o.folds) : 0) + (o.ragged ? (tear[i] - 0.5) * 0.26 : 0), skin: j => { const k = rows[j][4] || 0, h = rows[j][5] || 0; return h ? [[r.spine3, r.pelvis], [1 - h, h]] : [[o.bone ?? r.head, r.spine3], [1 - k, k]]; } });
    this.add(tex, g, colour); return g;
  }
  /** A shoulder cape or a fur mantle round the neck. */
  mantle(tex, colour, o = {}) {
    const w = o.w ?? 1, B = this.body, N = this.P(this.rig.neck), d = o.drop ?? 0.2, rows = o.fur ? [[0.085, 0.03], [0.13, 0.045], [0.2, 0.045], [0.28 * w, 0.015], [0.345 * w, -0.06], [0.365 * w, -d * 0.8], [0.34 * w, -d - 0.02]] : [[0.085, 0.045], [0.13, 0.035], [0.2, 0.0], [0.285 * w, -0.05], [0.325 * w, -0.12], [0.34 * w, -d]];
    return this.drape(tex, colour, [0, N.y, B.zc - 0.015], rows.map(q => [q[0], q[1], o.gap ? o.gap * smooth((0.06 - q[1]) * 8 + 0.4) : 0, 0, 1]), { n: 40, squash: o.squash ?? 0.66, tuft: o.fur ? 0.05 : 0, folds: o.fur ? 0 : 9, ragged: o.fur ? -0.07 : o.ragged || 0, bone: this.rig.spine3, seed: o.seed });
  }
}

/** The height of a made surface over (x, y), looking along z from the front (side 1) or back. */
function onto(g, x, y, side) {
  let best = null; const X = g.pos;
  for (let t = 0; t < g.index.length; t += 3) {
    const a = g.index[t] * 3, b = g.index[t + 1] * 3, c = g.index[t + 2] * 3, d = (X[b + 1] - X[c + 1]) * (X[a] - X[c]) + (X[c] - X[b]) * (X[a + 1] - X[c + 1]); if (Math.abs(d) < 1e-10) continue;
    const u = ((X[b + 1] - X[c + 1]) * (x - X[c]) + (X[c] - X[b]) * (y - X[c + 1])) / d, v = ((X[c + 1] - X[a + 1]) * (x - X[c]) + (X[a] - X[c]) * (y - X[c + 1])) / d; if (u < -0.001 || v < -0.001 || u + v > 1.001) continue;
    const z = u * X[a + 2] + v * X[b + 2] + (1 - u - v) * X[c + 2]; if (!best || (z - best.z) * side > 0) { const k = (u > 0.5 ? a : v > 0.5 ? b : c) / 3 * 4; best = { z, skin: [g.idx.slice(k, k + 4), g.wgt.slice(k, k + 4).map(w => w / 255)] }; }
  }
  return best;
}
