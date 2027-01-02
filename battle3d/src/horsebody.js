// What a horse is made of: a body lofted from rings (barrel, neck, head, legs), mane and tail in locks, tack and a horse
// cloth laid over its back; or, for the dead, a whole skeleton. Each part lives in the space of the joint it turns with
// (SLOT); horse.js moves the joints. Metres at size 1, y up, z ahead.
import { Bench, grid, mix, smooth, dice, shade } from './cut.js';
import { density } from './patterns.js';

export const SLOT = { BODY: 0, NECK: 1, HEAD: 2, UPPER: 3, LOWER: 7, TAIL: 11 };
export const SADDLE = 1.43;   // height of the seat
export const UP = [0.52, 0.52, 0.56, 0.56], LO = [0.52, 0.52, 0.54, 0.54], NECK_LEN = 0.74;
const TAU = Math.PI * 2, { BODY, NECK, HEAD, UPPER, LOWER, TAIL } = SLOT;
const pw = (v, k) => Math.sign(v) * Math.abs(v) ** k;

// rings of the trunk: z, top, bottom, half width
const TRUNK = [[-0.96, 1.15, 1.11, 0.004], [-0.95, 1.2, 1.06, 0.05], [-0.91, 1.3, 0.94, 0.15], [-0.8, 1.395, 0.86, 0.235], [-0.64, 1.435, 0.82, 0.285], [-0.44, 1.43, 0.8, 0.3], [-0.22, 1.385, 0.765, 0.305], [0, 1.36, 0.735, 0.315], [0.2, 1.365, 0.74, 0.31], [0.38, 1.415, 0.76, 0.29], [0.54, 1.425, 0.78, 0.275], [0.68, 1.37, 0.84, 0.245], [0.79, 1.28, 0.92, 0.18], [0.84, 1.18, 1.0, 0.09], [0.86, 1.11, 1.07, 0.004]];
/** Catmull-Rom between the rings of a table, at place t of its first column. */
function between(T, t) { let i = 0; while (i < T.length - 2 && T[i + 1][0] < t) i++; const a = T[Math.max(0, i - 1)], b = T[i], c = T[i + 1], d = T[Math.min(T.length - 1, i + 2)], u = Math.max(0, Math.min(1, (t - b[0]) / (c[0] - b[0]))); return b.map((v, k) => Math.max(Math.min(v, c[k]) - 0.006 * (i > 0 && i < T.length - 2), Math.min(Math.max(v, c[k]) + 0.006 * (i > 0 && i < T.length - 2), 0.5 * (2 * v + (c[k] - a[k]) * u + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * u * u + (3 * v - a[k] - 3 * c[k] + d[k]) * u ** 3)))); }
const finer = (T, n) => { const o = []; for (let i = 0; i + 1 < T.length; i++) for (let k = 0; k < n; k++) o.push(between(T, mix(T[i][0], T[i + 1][0], k / n))); o.push(T[T.length - 1]); return o; };
/** A point on the trunk let out by `off`; a: 0 the horse's +x side, a quarter turn the back. */
function onTrunk(z, a, off = 0) { const [, top, low, w] = between(TRUNK, z), h = (top - low) / 2, mid = low + h * 1.06, s = Math.sin(a); return [pw(Math.cos(a), 0.86) * (w + off), mid + pw(s, 0.9) * ((s > 0 ? top - mid : mid - low) + off), z]; }

/** A limb or neck along y from rings [y, middle z, half width, reach ahead, reach behind]. */
function limb(b, tex, slot, T, colour, o = {}) {
  const n = o.n || 14, rows = finer(T, 2).map(([y, zc, w, f, k]) => Array.from({ length: n }, (_, i) => { const a = -i / n * TAU, s = Math.sin(a); return [Math.cos(a) * w, y, zc + (s > 0 ? f : k) * s]; }));
  if (T[0][0] > T[1][0]) for (const r of rows) r.reverse();
  b.add(tex, grid(rows, { closed: true, tile: density(tex), skin: () => [[slot], [1]], colour: o.colour }), colour);
}
function head(b, tex, colour) {
  const T = [[-0.12, -0.01, 0.05, 0.05, 0.06], [-0.07, 0, 0.088, 0.1, 0.13], [0.03, 0.0, 0.104, 0.112, 0.165], [0.14, -0.018, 0.094, 0.1, 0.145], [0.26, -0.045, 0.073, 0.078, 0.098], [0.37, -0.068, 0.06, 0.062, 0.072], [0.46, -0.083, 0.062, 0.06, 0.064], [0.525, -0.092, 0.055, 0.046, 0.052], [0.555, -0.1, 0.03, 0.02, 0.026]];
  const n = 16, rows = finer(T, 2).map(([z, yc, w, u, d]) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU, s = Math.sin(a); return [pw(Math.cos(a), 0.9) * w, yc + (s > 0 ? u : d) * s, z]; }));
  b.add(tex, grid(rows, { closed: true, turned: true, tile: density(tex), skin: () => [[HEAD], [1]], colour: j => 1 - 0.35 * smooth((rows[j][0][2] - 0.34) / 0.2) }), colour);
}
/** One lock of hair through points, flat and tapering. */
function lock(b, slot, pts, w, colour, across = [0, 0, 1]) { b.add('hair', grid(pts.map((p, j) => { const k = w * (1 - (j / (pts.length - 1)) ** 2 * 0.85); return [-1, 0, 1].map(s => p.map((v, i) => v + across[i] * s * k / 2)); }), { tile: density('hair'), skin: () => [[slot], [1]], colour: j => 1 - 0.18 * j / pts.length }), colour); }

/** Cloth over the back from z0 to z1 down to height hem; on(z, s) gives a point on it, s from -1 to 1 across. */
function horsecloth(b, d) {
  const z0 = d.from ?? (d.drape ? -0.9 : -0.66), z1 = -0.14, hem = d.drape ?? 1.0, rnd = dice(7), M = 14, K = 30, tear = Array.from({ length: M + 1 }, () => rnd());
  const on = (z, s, off = 0) => { const sg = Math.sign(s) || 1, t = Math.abs(s), q = between(TRUNK, Math.max(-0.86, z)), side = onTrunk(Math.max(-0.86, z), 0.25, 0.034), top = 0.42; if (t < top) { const p = onTrunk(Math.max(-0.86, z), Math.PI / 2 - (Math.PI / 2 - 0.25) * (t / top), 0.018 + off); return [p[0] * sg, p[1], z]; } const u = (t - top) / (1 - top); return [sg * (side[0] + off + 0.075 * u + 0.014 * Math.sin(z * 26) * u), mix(side[1], hem - (z - z1) * -0.06, u), z - 0.03 * u * (z < q[0] + 9 ? 1 : 0)]; };
  const rows = Array.from({ length: M + 1 }, (_, j) => Array.from({ length: K + 1 }, (_, i) => { const s = i / K * 2 - 1, p = on(mix(z0, z1, j / M), s); if (d.ragged && Math.abs(s) > 0.8) p[1] += tear[j] * 0.1 * (Math.abs(s) - 0.8) / 0.2; return p; }));
  const g = grid(rows, { tile: density('cloth'), skin: () => [[BODY], [1]], colour: (j, i) => 1 - 0.13 * (0.5 + 0.5 * Math.sin(j * 1.9)) * Math.abs(i / K * 2 - 1) }); b.add('cloth', g, d.cloth);
  if (d.trim) for (const [a0, a1] of [[0.9, 0.97]]) for (const sg of [-1, 1]) b.add('cloth', grid(Array.from({ length: M + 1 }, (_, j) => [a0, a1].map(s => on(mix(z0, z1, j / M), s * sg, 0.006))), { tile: 5, skin: () => [[BODY], [1]] }), d.trim);
  if (d.trim) for (const z of [z0 + 0.03, z1 - 0.03]) b.add('cloth', grid(Array.from({ length: 25 }, (_, i) => [-0.012, 0.012].map(e => on(z + e, i / 12 - 1, 0.006))), { tile: 5, skin: () => [[BODY], [1]] }), d.trim);
  if (d.emblem) { const S = d.drape ? 0.36 : 0.26, zc = (z0 + z1) / 2 - 0.02, n = 6; for (const sg of [-1, 1]) { const rowsE = Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => { const v = (j / n - 0.5) * S, z = zc + (i / n - 0.5) * S * 0.9, q = on(z, sg, 0), y0 = on(z, sg * 0.42)[1], y = (y0 + hem) / 2 - v, s = 0.42 + 0.58 * Math.max(0, Math.min(1, (y0 - y) / Math.max(0.05, y0 - q[1]))); return on(z, sg * s, 0.012); }));
    const e = grid(rowsE, { skin: () => [[BODY], [1]] }); e.uv = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) e.uv.push(sg > 0 ? i / n : 1 - i / n, 1 - j / n); b.add('emblem:' + d.emblem, e, d.emblemCol); } }
}
function tack(b, d) {
  const hide = d.tack || [0.36, 0.23, 0.15], m = b.on('leather', BODY, [0, 0, 0]), strap = (f, n, w, closed) => b.add('leather', grid(Array.from({ length: n + 1 }, (_, i) => [-w, w].map(e => f(i / n, e))), { tile: 4, skin: () => [[BODY], [1]] }), hide);
  m.color = shade(hide, 1.25); m.blob([0, SADDLE - 0.035, -0.02], [0.185, 0.05, 0.29], 3, 0.03, 6, 14); m.color = hide; m.blob([0, SADDLE + 0.045, -0.3], [0.16, 0.075, 0.035], 3, 0.02, 6, 12); m.blob([0, SADDLE + 0.05, 0.25], [0.085, 0.08, 0.04], 3, 0.02, 6, 10);
  for (const s of [-1, 1]) b.add('leather', grid(Array.from({ length: 7 }, (_, j) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 2 - s * (0.35 + j / 6 * 1.15), z = mix(-0.2, 0.2, i / 5) * (1 - 0.35 * (j / 6) ** 2); return onTrunk(z + 0.02, a, 0.024); })), { tile: 3, skin: () => [[BODY], [1]] }), shade(hide, 1.12));
  if (!d.skeletal) strap((t, e) => onTrunk(0.14 + e, t * TAU, 0.012), 40, 0.028);                                    // the girth
  if (!d.skeletal) strap((t, e) => { const a = (t - 0.5) * Math.PI, z = 0.18 + Math.cos(a) * 0.66, p = onTrunk(Math.min(0.8, z), 0.1, 0.014); return [Math.sin(a) * (p[0] + 0.012), 1.17 + 0.03 * Math.abs(Math.sin(a)) + e, z + 0.012]; }, 30, 0.018);   // the breast strap
  const h = b.on('leather', HEAD, [0, 0, 0]), ring = (z, y, w, u, dn, tilt = 0) => { let p = null; for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU, s = Math.sin(a), q = [Math.cos(a) * w, y + (s > 0 ? u : dn) * s, z - s * tilt]; if (p) h.rod(p, q, 0.0085, 5); p = q; } }; h.color = shade(hide, 0.8);
  ring(0.34, -0.063, 0.071, 0.073, 0.085); ring(-0.01, 0, 0.107, 0.117, 0.165, 0.05); for (const s of [-1, 1]) { h.rod([s * 0.105, 0.01, 0.01], [s * 0.071, -0.075, 0.34], 0.0085, 5); h.rod([s * 0.071, -0.075, 0.34], [s * 0.064, -0.11, 0.43], 0.0075, 5); }
  const st = b.on('steel', HEAD, [0, 0, 0]); st.color = [0.6, 0.56, 0.5]; for (const s of [-1, 1]) st.blob([s * 0.069, -0.11, 0.43], [0.01, 0.022, 0.022], 1, 0, 4, 8);
  const n = b.on('leather', NECK, [0, 0, 0]); n.color = shade(hide, 0.8); for (const s of [-1, 1]) { n.rod([s * 0.1, 0.62, 0.2], [s * 0.155, 0.3, 0.1], 0.0075, 5); n.rod([s * 0.155, 0.3, 0.1], [s * 0.2, 0.06, -0.14], 0.0075, 5); m.rod([s * 0.19, 1.43, 0.5], [s * 0.05, 1.5, 0.28], 0.0075, 5); }
}
function living(b, d) {
  const tex = d.shaggy ? 'shag' : 'hide', c = d.coat, f = d.shaggy ? 1.06 : 1, n = 26, mane = d.mane, rnd = dice(3), R = finer(TRUNK, 2);
  const rows = R.map(q => Array.from({ length: n }, (_, i) => onTrunk(q[0], i / n * TAU, (f - 1) * 0.3))); b.add(tex, grid(rows, { closed: true, turned: true, tile: density(tex), skin: () => [[BODY], [1]], colour: (j, i) => 0.94 + 0.08 * Math.sin(i / n * TAU) }), c);
  limb(b, tex, NECK, [[-0.34, -0.06, 0.004, 0.004, 0.004], [-0.3, -0.06, 0.1, 0.06, 0.14], [-0.2, -0.03, 0.17, 0.15, 0.22], [-0.04, 0, 0.185, 0.215, 0.25], [0.15, 0, 0.155, 0.2, 0.21], [0.35, 0, 0.125, 0.155, 0.17], [0.55, 0, 0.105, 0.12, 0.145], [0.7, 0, 0.1, 0.11, 0.13], [0.82, 0.01, 0.085, 0.09, 0.1], [0.87, 0.01, 0.02, 0.02, 0.02]].map(r => [r[0], r[1], r[2] * f, r[3] * f, r[4] * f]), c, { n: 18 });
  head(b, tex, c);
  const m = b.on(tex, HEAD, [0, 0, 0]), e = b.on('plain', HEAD, [0, 0, 0]); for (const s of [-1, 1]) { m.color = c; m.rod([s * 0.052, 0.085, -0.05], [s * 0.066, 0.165, -0.055], 0.03, 8, 0.034); m.rod([s * 0.066, 0.165, -0.055], [s * 0.07, 0.245, -0.04], 0.034, 8, 0.004); m.color = shade(c, 0.5); m.blob([s * 0.067, 0.165, -0.03], [0.017, 0.045, 0.014], 2, 0, 4, 7); m.color = shade(c, 0.86); m.blob([s * 0.083, 0.045, 0.115], [0.02, 0.022, 0.036], 2, 0.02, 5, 8); e.color = [0.05, 0.04, 0.035]; e.blob([s * 0.09, 0.03, 0.12], [0.014, 0.02, 0.025], 2, 0, 5, 9); e.color = [0.8, 0.8, 0.78]; e.blob([s * 0.103, 0.038, 0.126], [0.003, 0.004, 0.004], 1, 0, 3, 5); e.color = [0.1, 0.07, 0.06]; e.blob([s * 0.036, -0.078, 0.53], [0.012, 0.016, 0.01], 2, 0, 4, 6); }
  e.color = [0.12, 0.08, 0.07]; e.box([0, -0.118, 0.5], [0.075, 0.005, 0.09]);
  for (let i = 0; i < 4; i++) {
    const fore = i < 2, H = LO[i], g = (T, s) => T.map(r => [r[0], r[1], r[2] * s * 1.12, r[3] * s * 1.1, r[4] * s * 1.1]), dark = d.stockings ?? 0.72;
    limb(b, tex, UPPER + i, g(fore ? [[0.2, 0, 0.06, 0.08, 0.09], [0.12, 0, 0.105, 0.14, 0.15], [-0.04, 0, 0.115, 0.135, 0.145], [-0.2, 0, 0.088, 0.098, 0.1], [-0.36, 0, 0.064, 0.066, 0.068], [-0.49, 0.004, 0.058, 0.064, 0.056], [-0.56, 0.004, 0.05, 0.056, 0.048], [-0.585, 0, 0.02, 0.02, 0.02]] : [[0.24, 0, 0.04, 0.1, 0.12], [0.13, 0, 0.092, 0.19, 0.21], [-0.04, 0, 0.108, 0.195, 0.21], [-0.2, 0, 0.108, 0.14, 0.165], [-0.36, 0, 0.074, 0.088, 0.108], [-0.5, -0.006, 0.056, 0.06, 0.082], [-0.59, -0.006, 0.05, 0.05, 0.066], [-0.62, 0, 0.02, 0.02, 0.02]], f), c);
    limb(b, tex, LOWER + i, g([[0.06, 0, 0.03, 0.03, 0.03], [0.03, 0, 0.052, 0.054, fore ? 0.05 : 0.07], [-0.07, 0, 0.045, 0.045, fore ? 0.046 : 0.056], [-0.2, 0, 0.037, 0.038, 0.043], [-H + 0.19, 0, 0.037, 0.038, 0.042], [-H + 0.13, 0, 0.049, 0.05, 0.058], [-H + 0.085, 0.006, 0.042, 0.045, 0.045], [-H + 0.06, 0.008, 0.05, 0.056, 0.05]], f), c, { colour: j => 1 - (1 - dark) * smooth((j - 3) / 8) });
    const q = b.on('plain', LOWER + i, [0, 0, 0]); q.color = [0.23, 0.18, 0.15]; q.rod([0, -H + 0.075, 0.008], [0, -H, 0.018], 0.052, 12, 0.07);
    if (d.shaggy) for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; lock(b, LOWER + i, [[Math.cos(a) * 0.045, -H + 0.17, Math.sin(a) * 0.05], [Math.cos(a) * 0.07, -H + 0.09, Math.sin(a) * 0.075], [Math.cos(a) * 0.082, -H + 0.02, Math.sin(a) * 0.088]], 0.05, shade(c, 0.82), [-Math.sin(a), 0, Math.cos(a)]); }
  }
  if (d.shaggy) for (let k = 0; k < 26; k++) for (const s of [-1, 1]) { const z = -0.5 + k * 0.045, p = onTrunk(z, s > 0 ? -0.9 : Math.PI + 0.9, 0.0); lock(b, BODY, [p, [p[0] * 0.98, p[1] - 0.06, z], [p[0] * 0.9, p[1] - 0.1 - rnd() * 0.05, z - 0.02]], 0.06, shade(c, 0.85 + rnd() * 0.2)); }
  // mane: locks fallen to both sides of the crest, and a forelock
  for (let k = 0; k < 21; k++) for (const s of [-1, 1]) { const y = 0.03 + k * 0.041, back = mix(0.24, 0.12, k / 20) * f, w = mix(0.17, 0.092, k / 20) * f, L = (d.shaggy ? 0.3 : 0.2) * (0.8 + rnd() * 0.45) * (s > 0 ? 1 : 0.6); lock(b, NECK, [[0, y + 0.02, -back - 0.02], [s * w * 0.55, y, -back * 0.93 - 0.004], [s * (w + 0.008), y - L * 0.3, -back * 0.4], [s * (w + 0.016), y - L * 0.55, -back * 0.4 + L * 0.5]], 0.15, shade(mane, 0.8 + rnd() * 0.45), [0, 1, 0]); }
  for (let k = 0; k < 7; k++) { const x = (k - 3) * 0.013; lock(b, HEAD, [[x * 0.5, 0.125, -0.07], [x, 0.14, 0.0], [x * 1.8, 0.108, 0.1], [x * 2.4, 0.07, 0.17 + rnd() * 0.06]], 0.035, shade(mane, 0.85 + rnd() * 0.35), [1, 0, 0]); }
  for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, r = 0.6 + 0.4 * rnd(), L = 0.72 + rnd() * 0.2, X = Math.cos(a) * r, Z = Math.sin(a) * r; lock(b, TAIL, [[X * 0.025, 0.03, Z * 0.02 + 0.02], [X * 0.05, -0.05, -0.07 + Z * 0.03], [X * 0.085, -L * 0.4, -0.12 + Z * 0.06], [X * 0.09, -L * 0.75, -0.13 + Z * 0.075], [X * 0.05, -L, -0.11 + Z * 0.05]], 0.065, shade(mane, 0.75 + rnd() * 0.5), [-Math.sin(a), 0, Math.cos(a)]); }
}
function skeletal(b, d) {
  const c = d.coat, on = s => { const m = b.on('bone', s, [0, 0, 0]); m.color = c; return m; }, path = (m, P, r0, r1 = r0) => { for (let i = 0; i + 1 < P.length; i++) { const k = i / (P.length - 1), q = (i + 1) / (P.length - 1); m.rod(P[i], P[i + 1], mix(r0, r1, k), 6, mix(r0, r1, q)); } };
  const m = on(BODY); for (let z = -0.84; z < 0.66; z += 0.052) { const y = between(TRUNK, z)[1] - 0.07; m.blob([0, y, z], [0.034, 0.03, 0.03], Math.round(z * 40) + 90, 0.1, 5, 8); m.rod([0, y + 0.01, z], [0, y + (z > 0.2 && z < 0.55 ? 0.11 : 0.06), z - 0.02], 0.012, 5, 0.007); for (const s of [-1, 1]) if (z < -0.12) m.rod([0, y, z], [s * 0.085, y - 0.01, z], 0.01, 5, 0.006); }
  for (let i = 0; i < 13; i++) { const z = -0.2 + i * 0.062, T = between(TRUNK, z), w = T[3] * 0.84, top = T[1] - 0.08, low = T[2] + 0.06 + Math.max(0, 5 - i) * 0.045; for (const s of [-1, 1]) path(m, Array.from({ length: 10 }, (_, j) => { const a = j / 9 * Math.PI * 0.93; return [s * Math.sin(a) * w, mix(top, low, (1 - Math.cos(a)) / 2), z - 0.13 * Math.sin(a * 0.6) + (j / 9) * 0.1]; }), 0.0125, 0.01); }
  m.rod([0, 0.85, 0.12], [0, 0.92, 0.66], 0.022, 7, 0.028);
  for (const s of [-1, 1]) { m.blob([s * 0.15, 1.2, 0.46], [0.016, 0.17, 0.075], 4, 0.06, 6, 9); path(m, [[s * 0.13, 1.36, 0.42], [s * 0.17, 1.15, 0.54], [s * 0.16, 1.03, 0.5]], 0.018, 0.026); m.blob([s * 0.13, 1.33, -0.5], [0.075, 0.035, 0.09], 5, 0.1, 5, 9); path(m, [[s * 0.17, 1.34, -0.46], [s * 0.15, 1.17, -0.56], [s * 0.1, 1.12, -0.8]], 0.03, 0.022); m.blob([s * 0.17, 1.1, -0.53], [0.04, 0.045, 0.045], 6, 0.08, 5, 8); }
  const n = on(NECK); for (let i = 0; i < 9; i++) { const y = -0.02 + i * 0.1; n.blob([0, y, -0.02 - 0.05 * Math.sin(i / 8 * Math.PI)], [0.045 - i * 0.001, 0.046, 0.05], i + 2, 0.12, 5, 8); n.rod([0, y, -0.05], [0, y - 0.01, -0.125 + i * 0.003], 0.014, 5, 0.007); for (const s of [-1, 1]) n.rod([0, y, 0], [s * 0.075, y - 0.03, 0.01], 0.014, 5, 0.007); }
  // the skull: a long bare face, a loose jaw, lights in the sockets
  const hb = (T, yo) => { const N = 14, rows = finer(T, 2).map(([z, yc, w, u, k]) => Array.from({ length: N }, (_, i) => { const a = i / N * TAU, s = Math.sin(a); return [Math.cos(a) * w, yc + yo + (s > 0 ? u : k) * s, z]; })); b.add('bone', grid(rows, { closed: true, turned: true, tile: density('bone'), skin: () => [[HEAD], [1]] }), c); };
  hb([[-0.13, 0, 0.02, 0.02, 0.02], [-0.09, 0, 0.07, 0.08, 0.06], [0.02, 0.005, 0.088, 0.1, 0.07], [0.12, 0, 0.08, 0.085, 0.06], [0.22, -0.02, 0.052, 0.06, 0.05], [0.36, -0.045, 0.038, 0.045, 0.04], [0.48, -0.065, 0.04, 0.035, 0.03], [0.55, -0.08, 0.02, 0.015, 0.015]], 0);
  const h = on(HEAD), k = b.on('plain', HEAD, [0, 0, 0]); for (const s of [-1, 1]) { path(h, [[s * 0.072, -0.02, -0.03], [s * 0.066, -0.15, 0.01], [s * 0.045, -0.15, 0.2], [s * 0.026, -0.13, 0.5]], 0.024, 0.014); h.blob([s * 0.083, -0.012, 0.12], [0.018, 0.013, 0.085], 3, 0.05, 4, 8); h.blob([s * 0.075, 0.062, 0.11], [0.022, 0.012, 0.04], 3, 0.05, 4, 7); k.color = [0.04, 0.05, 0.04]; k.blob([s * 0.076, 0.024, 0.115], [0.02, 0.031, 0.036], 2, 0, 6, 10); k.color = [0.45, 3.2, 0.8]; k.blob([s * 0.095, 0.024, 0.118], [0.007, 0.014, 0.015], 2, 0, 5, 8); k.color = [0.07, 0.06, 0.05]; k.blob([s * 0.022, -0.035, 0.49], [0.012, 0.012, 0.045], 2, 0, 4, 7); h.color = shade(c, 1.05); for (let i = 0; i < 7; i++) { h.box([s * 0.035, -0.098 - i * 0.002, 0.26 + i * 0.036], [0.01, 0.026, 0.02]); h.box([s * 0.033, -0.126, 0.25 + i * 0.036], [0.01, 0.024, 0.02]); } h.color = c; }
  for (let i = 0; i < 4; i++) { const u = on(UPPER + i), l = on(LOWER + i), fore = i < 2, H = LO[i], bone = (q, y0, y1, r, z = 0, x = 0) => { q.rod([x, y0, z], [x, mix(y0, y1, 0.3), z], r * 1.35, 7, r * 0.8); q.rod([x, mix(y0, y1, 0.3), z], [x, mix(y0, y1, 0.72), z], r * 0.8, 7, r * 0.8); q.rod([x, mix(y0, y1, 0.72), z], [x, y1, z], r * 0.8, 7, r * 1.45); };
    u.blob([0, 0, 0], [0.042, 0.045, 0.05], 3, 0.1, 5, 8); bone(u, 0, -UP[i] + 0.02, fore ? 0.029 : 0.033); u.blob([0, -UP[i], 0], [0.045, 0.042, 0.048], 5, 0.12, 5, 8); bone(u, -0.06, -UP[i] + 0.06, 0.014, -0.045, 0.01); bone(l, -0.02, -H + 0.16, 0.024); bone(l, -0.05, -H + 0.2, 0.01, -0.032); l.blob([0, -H + 0.14, 0], [0.037, 0.034, 0.04], 6, 0.1, 5, 8); l.rod([0, -H + 0.13, 0], [0, -H + 0.06, 0.018], 0.026, 7, 0.032); l.color = [0.42, 0.35, 0.27]; l.rod([0, -H + 0.07, 0.012], [0, -H, 0.022], 0.045, 10, 0.064); }
  const t = on(TAIL); for (let i = 0; i < 15; i++) { const k2 = i / 14; t.blob([0, 0.02 - 0.74 * smooth(k2), -0.16 * Math.sin(k2 * 2.2)], [0.026 - 0.015 * k2, 0.028 - 0.008 * k2, 0.026 - 0.015 * k2], i, 0.12, 4, 7); } for (let i = 0; i < 9; i++) lock(b, TAIL, [[0, -0.1 - i * 0.06, -0.12], [0.02 * (i % 3 - 1), -0.3 - i * 0.05, -0.17], [0.05 * (i % 3 - 1), -0.52 - i * 0.05, -0.16]], 0.03, d.mane);
}
/** Everything of one horse: [{ tex, geometry }]. def: { coat, mane, cloth, trim, drape, emblem, emblemCol, shaggy, skeletal, trapper } */
export function horseBody(def) {
  const b = new Bench({ P: {}, rig: {} }); (def.skeletal ? skeletal : living)(b, def); tack(b, def); if (!def.trapper && !def.skeletal) horsecloth(b, def); return b.finish();
}
