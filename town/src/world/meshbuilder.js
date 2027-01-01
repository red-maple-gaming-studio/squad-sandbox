// Painted geometry for the town, gathered into one mesh per material.
//
// Vectors are plain arrays [x, y, z]; colours are [r, g, b] in sRGB (values above 1 brighten the texture).
// Rotations and placements are 3x4 matrices stored as 12 numbers, row by row.
// Triangles a-b-c face the side that cross(b - a, c - a) points to.
import * as THREE from '../../vendor/three.module.js';
import { hash01 } from '../core/rng.js';

// ---------- vectors ----------
export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };
export const up = (h = 1) => [0, h, 0];
export const down = (h = 1) => [0, -h, 0];
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const DEG = Math.PI / 180;

// ---------- colours ----------
export const cmul = (c, s) => [c[0] * s, c[1] * s, c[2] * s];
export const clerp = lerp3;
export const WHITE = [1, 1, 1];
const toLinear = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

// ---------- matrices ----------
export const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export function mmul(a, b) {
  const o = new Array(12);
  for (let r = 0; r < 3; r++) {
    const a0 = a[r * 4], a1 = a[r * 4 + 1], a2 = a[r * 4 + 2];
    o[r * 4] = a0 * b[0] + a1 * b[4] + a2 * b[8];
    o[r * 4 + 1] = a0 * b[1] + a1 * b[5] + a2 * b[9];
    o[r * 4 + 2] = a0 * b[2] + a1 * b[6] + a2 * b[10];
    o[r * 4 + 3] = a0 * b[3] + a1 * b[7] + a2 * b[11] + a[r * 4 + 3];
  }
  return o;
}
export const mpoint = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
export const mvec = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]];
export const translate = p => [1, 0, 0, p[0], 0, 1, 0, p[1], 0, 0, 1, p[2]];
/** Rotation from Euler angles in degrees: about Z, then X, then Y. A yaw turns +Z toward +X. */
export function euler(xd, yd, zd) {
  const x = xd * DEG, y = yd * DEG, z = zd * DEG;
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  const ry = [cy, 0, sy, 0, 0, 1, 0, 0, -sy, 0, cy, 0], rx = [1, 0, 0, 0, 0, cx, -sx, 0, 0, sx, cx, 0], rz = [cz, -sz, 0, 0, sz, cz, 0, 0, 0, 0, 1, 0];
  return mmul(ry, mmul(rx, rz));
}
/** Placement: rotate by `rot`, then move to `pos`. */
export function trs(pos, rot = IDENT) { const o = rot.slice(); o[3] = pos[0]; o[7] = pos[1]; o[11] = pos[2]; return o; }
/** Rotation that turns +Z to `fwd`, keeping +Y as near to `upv` as it can. */
export function lookRotation(fwd, upv = [0, 1, 0]) {
  const f = norm(fwd); let r = cross(upv, f);
  if (len(r) < 1e-6) r = cross([0, 0, 1], f);
  if (len(r) < 1e-6) r = [1, 0, 0];
  r = norm(r); const u = cross(f, r);
  return [r[0], u[0], f[0], 0, r[1], u[1], f[1], 0, r[2], u[2], f[2], 0];
}
/** Shortest rotation that turns unit vector `a` to unit vector `b`. */
export function fromTo(a, b) {
  const c = dot(a, b);
  if (c < -0.99999) { const ax = Math.abs(a[0]) < 0.9 ? norm(cross(a, [1, 0, 0])) : norm(cross(a, [0, 1, 0])); return axisAngle(ax, Math.PI); }
  const v = cross(a, b), k = 1 / (1 + c), [x, y, z] = v;
  return [c + k * x * x, k * x * y - z, k * x * z + y, 0, k * x * y + z, c + k * y * y, k * y * z - x, 0, k * x * z - y, k * y * z + x, c + k * z * z, 0];
}
export function axisAngle(ax, ang) {
  const [x, y, z] = ax, c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0, t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0, t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0];
}

// Smooth 3D value noise, 0..1, two octaves: the slow wash that keeps flat areas from looking flat.
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const h = (a, b, c) => hash01(a + c * 57, b + c * 131, 977);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), fx), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), fx), fy),
           l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), fx), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), fx), fy), fz);
}
export const wash3 = (x, y, z) => vnoise(x, y, z) * 0.65 + vnoise(x * 2.7 + 9.1, y * 2.7 + 3.3, z * 2.7 + 5.7) * 0.35;

/**
 * Collects painted geometry for one material. Vertex colour carries the tint and `swayWeight` carries how far
 * a vertex moves in the wind. UVs are box-projected in the object's own space unless given.
 */
export class MeshBuilder {
  constructor(owner, name, uvScale = 0.5) {
    this.owner = owner; this.name = name;
    this.xf = IDENT;              // part transform inside the object being built
    this.stack = [];
    this.color = WHITE;
    this.sway = [0, 0];           // [weight, phase]; only the weight is used
    this.uvScale = uvScale;
    this.baseShade = 1;           // darken the bottom of boxes and lathes (contact shading)
    this.washAmp = 0.1;           // strength of the slow painted mottling carried in the vertex colours
    this.washFreq = 0.11;         // and how many blotches per metre
    this.grain = false;           // wood: the texture's u runs along each box, beam or pole instead of along the world
    this._axis = -1;
    this.n = 0; this.cap = 1024;
    this.pos = new Float32Array(this.cap * 3); this.nrm = new Float32Array(this.cap * 3); this.col = new Float32Array(this.cap * 3);
    this.uv = new Float32Array(this.cap * 2); this.sw = new Float32Array(this.cap);
    this.idx = new Uint32Array(4096); this.ni = 0;
    this.anySway = false;
    this._co = null; this._cx = null; this._m = IDENT; this._cc = null; this._lin = WHITE;
  }
  /** Placement of the object being built (shared by every batch of the same owner). */
  get obj() { return this.owner.pending; }
  get vertexCount() { return this.n; }

  push(m) { this.stack.push(this.xf); this.xf = mmul(this.xf, m); }
  pushAt(pos, yawDeg = 0) { this.push(trs(pos, euler(0, yawDeg, 0))); }
  pushRot(pos, rot) { this.push(trs(pos, rot)); }
  pop() { this.xf = this.stack.pop(); }

  _grow() {
    const cap = this.cap * 2, g = (a, k) => { const b = new Float32Array(cap * k); b.set(a); return b; };
    this.pos = g(this.pos, 3); this.nrm = g(this.nrm, 3); this.col = g(this.col, 3); this.uv = g(this.uv, 2); this.sw = g(this.sw, 1); this.cap = cap;
  }
  _tri(a, b, c) {
    if (this.ni + 3 > this.idx.length) { const b2 = new Uint32Array(this.idx.length * 2); b2.set(this.idx); this.idx = b2; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  _V(p, n, u, v, shade = 1, swayW = -1) {
    const obj = this.owner.pending;
    if (this._co !== obj || this._cx !== this.xf) { this._co = obj; this._cx = this.xf; this._m = mmul(obj, this.xf); }
    if (this._cc !== this.color) { this._cc = this.color; this._lin = [toLinear(this.color[0]), toLinear(this.color[1]), toLinear(this.color[2])]; }
    if (this.n >= this.cap) this._grow();
    const m = this._m, i = this.n, i3 = i * 3;
    this.pos[i3] = m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3];
    this.pos[i3 + 1] = m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7];
    this.pos[i3 + 2] = m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11];
    const nx = m[0] * n[0] + m[1] * n[1] + m[2] * n[2], ny = m[4] * n[0] + m[5] * n[1] + m[6] * n[2], nz = m[8] * n[0] + m[9] * n[1] + m[10] * n[2];
    const l = Math.hypot(nx, ny, nz) || 1;
    this.nrm[i3] = nx / l; this.nrm[i3 + 1] = ny / l; this.nrm[i3 + 2] = nz / l;
    const c = this._lin;
    if (this.washAmp) shade *= 1 + this.washAmp * (wash3(this.pos[i3] * this.washFreq, this.pos[i3 + 1] * this.washFreq * 1.7, this.pos[i3 + 2] * this.washFreq) - 0.5) * 2;
    this.col[i3] = c[0] * shade; this.col[i3 + 1] = c[1] * shade; this.col[i3 + 2] = c[2] * shade;
    if (this._turn) { this.uv[i * 2] = v; this.uv[i * 2 + 1] = u; } else { this.uv[i * 2] = u; this.uv[i * 2 + 1] = v; }
    const s = swayW < 0 ? this.sway[0] : swayW;
    this.sw[i] = s; if (s > 0) this.anySway = true;
    return this.n++;
  }
  _boxUV(p, n) {
    if (this._axis >= 0) { const a = this._axis, g = this.uvScale; return [p[a] * g + this._off, (p[(a + 1) % 3] + p[(a + 2) % 3]) * g + this._off * 3.7]; }
    const x = this.xf;
    const lx = x[0] * p[0] + x[1] * p[1] + x[2] * p[2] + x[3], ly = x[4] * p[0] + x[5] * p[1] + x[6] * p[2] + x[7], lz = x[8] * p[0] + x[9] * p[1] + x[10] * p[2] + x[11];
    const ax = Math.abs(x[0] * n[0] + x[1] * n[1] + x[2] * n[2]), ay = Math.abs(x[4] * n[0] + x[5] * n[1] + x[6] * n[2]), az = Math.abs(x[8] * n[0] + x[9] * n[1] + x[10] * n[2]);
    const s = this.uvScale;
    return ay >= ax && ay >= az ? [lx * s, lz * s] : ax >= az ? [lz * s, ly * s] : [lx * s, ly * s];
  }
  _Vb(p, n, shade) { const t = this._boxUV(p, n); return this._V(p, n, t[0], t[1], shade); }

  tri(a, b, c) {
    const n = norm(cross(sub(b, a), sub(c, a)));
    const i = this._Vb(a, n, 1); this._Vb(b, n, 1); this._Vb(c, n, 1);
    this._tri(i, i + 1, i + 2);
  }

  /** Quad a-b-c-d. `shadeAB` darkens the first two corners, `shadeCD` the last two. */
  quad(a, b, c, d, shadeAB = 1, shadeCD = 1) { this._quad4(a, b, c, d, shadeAB, shadeAB, shadeCD, shadeCD); }
  _quad4(a, b, c, d, sa, sb, sc, sd) {
    let n = norm(cross(sub(b, a), sub(d, a)));
    if (n[0] === 0 && n[1] === 0 && n[2] === 0) n = norm(cross(sub(c, b), sub(a, b)));
    const i = this._Vb(a, n, sa); this._Vb(b, n, sb); this._Vb(c, n, sc); this._Vb(d, n, sd);
    this._tri(i, i + 1, i + 2); this._tri(i, i + 2, i + 3);
  }

  /** Quad with explicit UVs ([u, v] each) and sway weights for the first and last pair of corners. */
  quadUV(a, b, c, d, ua, ub, uc, ud, swayAB = -1, swayCD = -1) {
    let n = cross(sub(b, a), sub(d, a));
    if (dot(n, n) < 1e-10) n = cross(sub(c, a), sub(d, a));
    if (dot(n, n) < 1e-10) n = [0, 1, 0];
    n = norm(n);
    const i = this._V(a, n, ua[0], ua[1], 1, swayAB); this._V(b, n, ub[0], ub[1], 1, swayAB); this._V(c, n, uc[0], uc[1], 1, swayCD); this._V(d, n, ud[0], ud[1], 1, swayCD);
    this._tri(i, i + 1, i + 2); this._tri(i, i + 2, i + 3);
  }

  /** Box from its centre. The tapers scale the top face in x and z. */
  box(c, size, taperX = 1, taperZ = 1, bottom = false) {
    const hx = size[0] * 0.5, hy = size[1] * 0.5, hz = size[2] * 0.5, tx = hx * taperX, tz = hz * taperZ, s = this.baseShade;
    const a = [c[0] - hx, c[1] - hy, c[2] - hz], b = [c[0] + hx, c[1] - hy, c[2] - hz], cc = [c[0] + hx, c[1] - hy, c[2] + hz], d = [c[0] - hx, c[1] - hy, c[2] + hz];
    if (this.grain) {
      this._axis = size[0] >= size[1] && size[0] >= size[2] ? 0 : size[1] >= size[2] ? 1 : 2;
      const x = this.xf; this._off = hash01(Math.round((x[3] + c[0]) * 50), Math.round((x[11] + c[2]) * 50), Math.round((x[7] + c[1]) * 50));
    }
    const e = [c[0] - tx, c[1] + hy, c[2] - tz], f = [c[0] + tx, c[1] + hy, c[2] - tz], g = [c[0] + tx, c[1] + hy, c[2] + tz], h = [c[0] - tx, c[1] + hy, c[2] + tz];
    this._quad4(a, e, f, b, s, 1, 1, s);
    this._quad4(b, f, g, cc, s, 1, 1, s);
    this._quad4(cc, g, h, d, s, 1, 1, s);
    this._quad4(d, h, e, a, s, 1, 1, s);
    this.quad(e, h, g, f);
    if (bottom) this.quad(a, b, cc, d, s, s);
    this._axis = -1;
  }
  boxRot(c, size, rot) { this.pushRot(c, rot); this.box([0, 0, 0], size); this.pop(); }

  /** A squared beam between two points. */
  beam(from, to, width, depth) {
    const d = sub(to, from), l = len(d); if (l < 1e-4) return;
    const dn = mul(d, 1 / l), rot = lookRotation(dn, Math.abs(dn[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
    this.pushRot(mul(add(from, to), 0.5), rot); this.box([0, 0, 0], [width, depth, l], 1, 1, true); this.pop();
  }

  /** Surface of revolution about Y. `profile` is a list of [radius, height]. */
  lathe(origin, profile, sides, squashZ = 1, arc = 360, capTop = false) {
    const step = (arc / sides) * DEG, us = this.uvScale;
    // small things wrap the texture four times round; big ones (towers, wells, vats) by their girth
    let rmax = 0; for (const q of profile) rmax = Math.max(rmax, q[0]);
    const wraps = rmax < 0.7 ? 4 : Math.max(1, Math.round(2 * Math.PI * rmax * us * (arc / 360)));
    this._turn = this.grain;
    for (let s = 0; s < sides; s++) {
      const a0 = s * step, a1 = (s + 1) * step;
      const d0 = [Math.cos(a0), 0, Math.sin(a0) * squashZ], d1 = [Math.cos(a1), 0, Math.sin(a1) * squashZ];
      const u0 = (s / sides) * wraps, u1 = ((s + 1) / sides) * wraps;
      for (let p = 0; p + 1 < profile.length; p++) {
        const p0 = profile[p], p1 = profile[p + 1];
        const a = [origin[0] + d0[0] * p0[0], origin[1] + p0[1], origin[2] + d0[2] * p0[0]], b = [origin[0] + d0[0] * p1[0], origin[1] + p1[1], origin[2] + d0[2] * p1[0]];
        const c = [origin[0] + d1[0] * p1[0], origin[1] + p1[1], origin[2] + d1[2] * p1[0]], d = [origin[0] + d1[0] * p0[0], origin[1] + p0[1], origin[2] + d1[2] * p0[0]];
        const sl = norm([p1[1] - p0[1], -(p1[0] - p0[0]), 0]);
        const n0 = norm([d0[0] * sl[0], sl[1], d0[2] * sl[0]]), n1 = norm([d1[0] * sl[0], sl[1], d1[2] * sl[0]]);
        const sh0 = p === 0 ? this.baseShade : 1;
        if (p0[0] < 1e-4) { const i = this._V(a, n0, u0, p0[1] * us); this._V(b, n0, u0, p1[1] * us); this._V(c, n1, u1, p1[1] * us); this._tri(i, i + 1, i + 2); }
        else if (p1[0] < 1e-4) { const i = this._V(a, n0, u0, p0[1] * us); this._V(b, n0, u0, p1[1] * us); this._V(d, n1, u1, p0[1] * us); this._tri(i, i + 1, i + 2); }
        else {
          const i = this._V(a, n0, u0, p0[1] * us, sh0); this._V(b, n0, u0, p1[1] * us); this._V(c, n1, u1, p1[1] * us); this._V(d, n1, u1, p0[1] * us, sh0);
          this._tri(i, i + 1, i + 2); this._tri(i, i + 2, i + 3);
        }
      }
    }
    this._turn = false;
    if (capTop) {
      const top = profile[profile.length - 1];
      for (let s = 0; s < sides; s++) {
        const a0 = s * step, a1 = (s + 1) * step;
        this.tri([origin[0], origin[1] + top[1], origin[2]], [origin[0] + Math.cos(a1) * top[0], origin[1] + top[1], origin[2] + Math.sin(a1) * squashZ * top[0]], [origin[0] + Math.cos(a0) * top[0], origin[1] + top[1], origin[2] + Math.sin(a0) * squashZ * top[0]]);
      }
    }
  }

  cylinder(base, radius, height, sides = 10, topRadius = -1, cap = true) {
    this.lathe(base, [[radius, 0], [topRadius < 0 ? radius : topRadius, height]], sides, 1, 360, cap);
  }

  /** Cylinder between two points (poles, ropes, handles). */
  rod(from, to, radius, sides = 6, endRadius = -1) {
    const d = sub(to, from), l = len(d); if (l < 1e-4) return;
    this.pushRot(from, fromTo([0, 1, 0], mul(d, 1 / l))); this.cylinder([0, 0, 0], radius, l, sides, endRadius); this.pop();
  }

  /** Lumpy ellipsoid: loaves, sacks, foliage clumps, stones. `swayTop` lets the top move in the wind. */
  blob(centre, radii, seed, lump = 0.15, rings = 5, sides = 8, swayTop = -1) {
    const start = this.n, bs = Math.min(1, this.baseShade);
    for (let r = 0; r <= rings; r++) {
      const v = r / rings, phi = (v - 0.5) * Math.PI, cp = Math.cos(phi), sp = Math.sin(phi);
      for (let s = 0; s <= sides; s++) {
        const u = s / sides, th = u * Math.PI * 2;
        const dx = cp * Math.cos(th), dy = sp, dz = cp * Math.sin(th);
        const k = 1 + (hash01(s % sides, r, seed) - 0.5) * 2 * lump * cp;
        const p = [centre[0] + dx * radii[0] * k, centre[1] + dy * radii[1] * k, centre[2] + dz * radii[2] * k];
        const n = norm([dx / radii[0], dy / radii[1], dz / radii[2]]);
        this._V(p, n, u * 2, v, bs + (1 - bs) * v, swayTop < 0 ? -1 : swayTop * v);
      }
    }
    for (let r = 0; r < rings; r++)
      for (let s = 0; s < sides; s++) {
        const i = start + r * (sides + 1) + s;
        this._tri(i, i + sides + 1, i + sides + 2); this._tri(i, i + sides + 2, i + 1);
      }
  }

  /** Pitched roof centred at `c` (eaves height) with the ridge along X. Gable ends are left open. */
  gable(c, length, span, rise, overhang, sag = 0) {
    const hl = length * 0.5 + overhang, hs = span * 0.5 + overhang, drop = (rise * overhang) / (span * 0.5), seg = 4, us = this.uvScale;
    for (let i = 0; i < seg; i++) {
      const u0 = i / seg, u1 = (i + 1) / seg, x0 = lerp(-hl, hl, u0), x1 = lerp(-hl, hl, u1);
      const s0 = -sag * Math.sin(u0 * Math.PI), s1 = -sag * Math.sin(u1 * Math.PI);
      const r0 = [c[0] + x0, c[1] + rise + s0, c[2]], r1 = [c[0] + x1, c[1] + rise + s1, c[2]];
      const f0 = [c[0] + x0, c[1] - drop + s0 * 0.3, c[2] - hs], f1 = [c[0] + x1, c[1] - drop + s1 * 0.3, c[2] - hs];
      const b0 = [c[0] + x0, c[1] - drop + s0 * 0.3, c[2] + hs], b1 = [c[0] + x1, c[1] - drop + s1 * 0.3, c[2] + hs];
      const slope = Math.sqrt(hs * hs + (rise + drop) * (rise + drop));
      const ua = [x0 * us, 0], ub = [x0 * us, slope * us], uc = [x1 * us, slope * us], ud = [x1 * us, 0];
      this.quadUV(f0, r0, r1, f1, ua, ub, uc, ud);
      this.quadUV(b1, r1, r0, b0, ud, uc, ub, ua);
    }
  }

  /** Hanging sheet from p0 to p1, pinned along the top edge. */
  cloth(p0, p1, drop, swayAmount, cols = 4, taper = 0) {
    const right = sub(p1, p0);
    for (let i = 0; i < cols; i++) {
      const u0 = i / cols, u1 = (i + 1) / cols;
      const a = add(p0, mul(right, u0)), b = add(p0, mul(right, u1));
      const da = [0, -drop * (1 - taper * u0), 0], db = [0, -drop * (1 - taper * u1), 0];
      const w0 = swayAmount * (0.6 + 0.4 * u0), w1 = swayAmount * (0.6 + 0.4 * u1);
      const n = norm(cross(sub(b, a), da));
      const k = this._V(a, n, u0, 1, 1, 0); this._V(b, n, u1, 1, 1, 0); this._V(add(b, db), n, u1, 0, 0.9, w1); this._V(add(a, da), n, u0, 0, 0.9, w0);
      this._tri(k, k + 1, k + 2); this._tri(k, k + 2, k + 3);
    }
  }

  /** The finished geometry, or null when nothing was added. */
  toGeometry() {
    if (this.n === 0) return null;
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(0, n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    if (this.anySway) g.setAttribute('swayWeight', new THREE.BufferAttribute(this.sw.slice(0, n), 1));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? this.idx.slice(0, this.ni) : Uint16Array.from(this.idx.subarray(0, this.ni)), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/**
 * Named batches: one growing mesh per material. `place(m)` sets where the next object goes; every batch
 * shares it, so a house or stall can be built in its own local coordinates.
 */
export class WorldBatches {
  /** @param {(name: string) => number} [uvScaleOf] texture repeats per metre for a batch name */
  constructor(uvScaleOf = () => 0.5) { this.builders = new Map(); this.pending = IDENT; this.uvScaleOf = uvScaleOf; }
  place(m) { this.pending = m; }
  B(name) {
    let b = this.builders.get(name);
    if (!b) { b = new MeshBuilder(this, name, this.uvScaleOf(name)); b.grain = !!this.uvScaleOf.grain?.(name); this.builders.set(name, b); }
    return b;
  }
  /**
   * Turn every batch into a mesh and add it to `group`.
   * @param {THREE.Group} group
   * @param {(name: string, swaying: boolean) => {material: THREE.Material, cast: boolean, receive: boolean}} look
   */
  commit(group, look) {
    for (const [name, b] of this.builders) {
      const g = b.toGeometry(); if (!g) continue;
      const l = look(name, b.anySway), mesh = new THREE.Mesh(g, l.material);
      mesh.name = 'town_' + name; mesh.castShadow = l.cast; mesh.receiveShadow = l.receive; mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
  }
}
