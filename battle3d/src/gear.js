// What the clan units carry and wear on their heads, after the Maple Ink v3 sheets: hats and helmets, hair, swords,
// pikes, axes, staves, shields, quivers, bags, baskets, bones and a coffin. Each function adds to a unit's Bench (cut.js).
import { trs, euler } from '../../town/src/world/meshbuilder.js';
import { GRIP_R, GRIP_L } from '../../town/src/scenes/puppet.js';
import { grid, shade, dice, smooth, mix } from './cut.js';
import { density } from './patterns.js';

export const COL = {
  steel: [0.66, 0.67, 0.7], iron: [0.44, 0.44, 0.47], rust: [0.52, 0.36, 0.26], wood: [0.58, 0.42, 0.27], dark: [0.36, 0.26, 0.18], bamboo: [0.8, 0.64, 0.38], straw: [0.85, 0.68, 0.42],
  leather: [0.47, 0.32, 0.2], darkleather: [0.33, 0.23, 0.16], brass: [0.72, 0.56, 0.3], bone: [0.86, 0.78, 0.58], red: [0.72, 0.14, 0.12], linen: [0.93, 0.89, 0.78], black: [0.13, 0.13, 0.14],
};
const C = [0, 0.085, 0.012];      // the middle of the skull, from the head joint
const TAU = Math.PI * 2;
const head = (b, tex) => b.on(tex, b.rig.head);
const middle = b => { const h = b.P(b.rig.head); return [0, h.y + C[1], h.z + C[2]]; };

// ---------- heads ----------
/** A band that hugs the head and hair, lower behind, with a knot and two ends at the back. */
export function headband(b, col, o = {}) {
  const B = b.body, c = middle(b), y = c[1] + (o.y ?? 0.042), w = o.w ?? 0.036, soup = o.bald ? B.bald : B.skull;
  const R = B.ring(soup, [0, y, c[2] - 0.01], [1, 0, 0], [0, 0.16, 1], 0.006, 30);
  for (const [k, dy, f, off] of [[1, 0, 1, 0], [0.5, w * 0.24, 0.86, 0.004]]) b.add('cloth', grid([-1, -0.7, 0.7, 1].map((q, j) => R.map(p => [p.p[0] * (1 + off * 8), p.p[1] + q * w / 2 * k + dy, p.p[2] + Math.sign(p.d[2]) * off + (j % 3 ? 0 : -p.d[2] * 0.004)])), { closed: true, tile: density('cloth'), skin: () => [[b.rig.head], [1]] }), shade(col, f));
  const z = R.reduce((a, p) => Math.min(a, p.p[2]), 9), yb = y - 0.018, m = b.on('cloth', b.rig.head, [0, 0, 0]); m.color = shade(col, 0.92); m.blob([0.012, yb, z - 0.01], [0.026, 0.022, 0.02], 4, 0.2, 4, 7);
  for (const s of [-1, 1]) { const L = o.ends ?? 0.17, rows = Array.from({ length: 6 }, (_, j) => { const t = j / 5; return [-1, 0, 1].map(k => [0.012 + s * (0.012 + 0.05 * t) + k * 0.016, yb - 0.01 - L * t * (s > 0 ? 1 : 0.8), z - 0.018 - 0.03 * Math.sin(t * 2.4) + k * k * 0.005]); }); b.add('cloth', grid(rows, { tile: 3, skin: () => [[b.rig.head], [1]], sway: j => j * 0.05 }), shade(col, 0.95)); }
}
export function topknot(b, col, o = {}) { const c = middle(b), m = head(b, 'hair'); m.color = col; m.blob([0, C[1] + 0.132, C[2] - 0.045], [0.042, 0.04, 0.042], 2, 0.12, 6, 9); m.blob([0, C[1] + 0.1, C[2] - 0.035], [0.062, 0.03, 0.062], 3, 0.06, 4, 9); if (o.tie) { const t = head(b, 'cloth'); t.color = o.tie; t.lathe([0, C[1] + 0.108, C[2] - 0.042], [[0.034, 0], [0.036, 0.014]], 9); } if (o.wisps !== false) locks(b, col, { len: o.len ?? 0.07, open: 74, top: 0.0 }); return c; }
/** Hair below a hat or band: a ragged curtain round the back and sides. */
export function locks(b, col, o = {}) {
  const L = o.len ?? 0.14, g = o.open ?? 62, t = o.top ?? 0.03;
  b.drape('hair', col, middle(b), [[0.092, t + 0.03, g + 8], [0.103, t, g], [0.108, t - L * 0.45, g - 3], [0.112 + (o.flare || 0), t - L * 0.8, g - 2], [0.106 + (o.flare || 0), t - L, g]], { n: 34, ragged: (o.ragged ?? 0.045), tuft: 0.07, seed: o.seed || 4, squash: 1.14 });
}
/** The pack's own hair, in our brushwork. */
export function crop(b, col) { const a = b.body.parts[b.body.p + 'Hair']; b.shell('hair', col, ['Hair'], 0.003); return a; }

export function hat(b, kind, col, o = {}) {
  const r = b.rig.head, c = C;
  switch (kind) {
    case 'conical': {   // non la: palm leaf on rings, with a chin band
      const h = middle(b), at = [0, h[1] + 0.03, h[2]], rows = []; for (let j = 0; j <= 9; j++) { const t = j / 9; rows.push(Array.from({ length: 36 }, (_, i) => { const a = i / 36 * TAU, R = 0.012 + 0.285 * t; return [at[0] + Math.cos(a) * R, at[1] + 0.185 * (1 - t) ** 1.06 - 0.02, at[2] + Math.sin(a) * R]; })); }
      b.add('straw', grid(rows, { closed: true, tile: density('straw'), skin: () => [[r], [1]], colour: j => (j % 2 ? 0.9 : 1.04) }), col || COL.straw);
      b.add('straw', grid(rows.slice().reverse().map(q => q.map(p => [p[0] * 0.99, p[1] - 0.006, h[2] + (p[2] - h[2]) * 0.99])), { closed: true, tile: 4, skin: () => [[r], [1]] }), shade(col || COL.straw, 0.5));
      const m = b.on('straw', r, [0, 0, 0]); m.color = shade(col || COL.straw, 0.72); m.lathe([0, at[1] - 0.024, at[2]], [[0.298, 0], [0.3, 0.008], [0.293, 0.011]], 36); m.blob([0, at[1] + 0.168, at[2]], [0.014, 0.014, 0.014], 1, 0, 3, 6);
      if (o.chin) for (const s of [-1, 1]) { const q = b.on('cloth', r, [0, 0, 0]); q.color = o.chin; q.rod([s * 0.105, h[1] + 0.05, h[2] + 0.01], [s * 0.05, h[1] - 0.125, h[2] + 0.055], 0.006, 5); }
      break; }
    case 'kettle': { const t = o.rusty ? 'rust' : 'steel', m = head(b, t), k = col || COL.steel; m.color = k; m.lathe([c[0], c[1], c[2]], [[0.196, -0.012], [0.182, 0.008], [0.132, 0.042], [0.124, 0.07], [0.116, 0.115], [0.086, 0.158], [0.04, 0.182], [0, 0.188]], 20, 1.12);
      m.color = shade(k, 0.55); m.lathe(c, [[0.128, 0.036], [0.194, -0.016]], 20, 1.12); m.color = shade(k, 0.8); m.lathe(c, [[0.198, -0.02], [0.2, -0.008]], 20, 1.12); m.lathe(c, [[0.135, 0.04], [0.136, 0.054]], 20, 1.12);
      { let p = null; for (const [R, y] of [[-0.128, 0.07], [-0.12, 0.115], [-0.088, 0.16], [-0.042, 0.185], [0, 0.192], [0.042, 0.185], [0.088, 0.16], [0.12, 0.115], [0.128, 0.07]]) { const q = [0, c[1] + y, c[2] + R * 1.12]; if (p) m.rod(p, q, 0.0085, 6); p = q; } } for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; m.color = shade(k, 1.15); m.blob([Math.cos(a) * 0.16, c[1] + 0.025, c[2] + Math.sin(a) * 0.18], [0.007, 0.007, 0.007], 1, 0, 3, 5); } break; }
    case 'spangen': { const m = head(b, 'steel'), k = col || COL.steel; m.color = k; m.lathe(c, [[0.122, -0.01], [0.124, 0.04], [0.112, 0.1], [0.078, 0.16], [0.03, 0.205], [0, 0.218]], 20, 1.14); m.color = shade(k, 0.76); m.lathe(c, [[0.127, -0.014], [0.129, 0.026], [0.126, 0.03]], 20, 1.14);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 2, P = [[0.125, 0.03], [0.116, 0.1], [0.082, 0.161], [0.034, 0.206], [0, 0.222]]; for (let j = 0; j < 4; j++) { const q = ([R, y]) => [c[0] + Math.cos(a) * (R + 0.003), c[1] + y, c[2] + Math.sin(a) * (R * 1.14 + 0.003)]; m.beam(q(P[j]), q(P[j + 1]), 0.022, 0.012); } }
      m.color = shade(k, 0.84); m.box([0, c[1] - 0.022, c[2] + 0.142], [0.026, 0.085, 0.012], 1.15, 1); break; }
    case 'turban': { const h = middle(b), m = head(b, 'bands'); m.color = col; m.lathe([c[0], c[1] - 0.002, c[2] - 0.012], [[0.113, 0.02], [0.126, 0.045], [0.127, 0.075], [0.117, 0.105], [0.09, 0.132], [0.045, 0.148], [0, 0.152]], 18, 1.13); for (let k = 0; k < 3; k++) { m.pushRot([c[0], c[1] + 0.062 + k * 0.017, c[2] - 0.012], euler(8 - k * 9, 0, (k - 1) * 8)); m.color = shade(col, 0.96 - k * 0.04); m.lathe([0, 0, 0], [[0.122 - k * 0.006, -0.012], [0.133 - k * 0.008, 0], [0.122 - k * 0.006, 0.013]], 18, 1.13); m.pop(); }
      if (o.knot !== false) { m.color = shade(col, 0.94); m.blob([0.008, c[1] + 0.158, c[2] - 0.02], [0.034, 0.026, 0.034], 5, 0.22, 5, 8); } if (o.tails) { const q = b.on('cloth', r, [0, 0, 0]); q.color = shade(col, 0.95); for (const s of [-1, 1]) q.beam([s * 0.015, h[1] + 0.02, h[2] - 0.148], [s * 0.035, h[1] - 0.13, h[2] - 0.165], 0.034, 0.008); } break; }
    case 'knit': { const m = head(b, 'cloth'), c = [C[0], C[1] + 0.012, C[2]]; m.color = col; m.lathe(c, [[0.116, 0.0], [0.124, 0.03], [0.124, 0.07], [0.112, 0.118], [0.076, 0.16], [0.03, 0.18], [0, 0.184]], 18, 1.13); m.color = shade(col, 0.84); m.lathe(c, [[0.122, -0.006], [0.131, 0.0], [0.132, 0.034], [0.123, 0.04]], 18, 1.13); for (const k of [0.066, 0.094, 0.12]) { m.color = shade(col, 0.9); m.lathe(c, [[0.126 - (k - 0.06) * 0.25, k], [0.128 - (k - 0.06) * 0.3, k + 0.007]], 18, 1.13); } break; }
    case 'kerchief': { const m = head(b, 'cloth'); m.color = col; m.lathe([c[0], c[1] + 0.012, c[2] - 0.014], [[0.112, -0.006], [0.119, 0.02], [0.119, 0.055], [0.1, 0.103], [0.055, 0.132], [0, 0.14]], 18, 1.16); m.color = shade(col, 0.82); m.pushRot([c[0], c[1] + 0.036, c[2] - 0.014], euler(-14, 0, 0)); m.lathe([0, 0, 0], [[0.122, -0.01], [0.126, 0.002], [0.122, 0.014]], 18, 1.16); m.pop(); m.color = shade(col, 0.9); m.blob([0, c[1] - 0.03, c[2] - 0.145], [0.038, 0.034, 0.03], 4, 0.2, 5, 8);
      for (const s of [-1, 1]) b.add('cloth', grid(Array.from({ length: 6 }, (_, j) => [-1, 0, 1].map(k => [s * (0.012 + 0.006 * j) + k * (0.022 + 0.002 * j), middle(b)[1] - 0.04 - j * (o.tail ?? 0.03), middle(b)[2] - 0.15 - 0.012 * Math.sin(j)])), { tile: 3, skin: j => [[r, b.rig.spine3], [1 - j * 0.08, j * 0.08]] }), shade(col, 0.93)); break; }
    case 'hood': {   // a cloth hood over the shoulders, fallen into folds
      b.drape('cloth', col, middle(b), [[0.004, 0.168, 0, o.point ? 0.11 : 0.055], [0.055, 0.156, 0, o.point ? 0.07 : 0.04], [0.104, 0.12, 0, o.point ? 0.032 : 0.022], [0.126, 0.072, 30, 0.012], [0.131, 0.02, 47, 0.01], [0.13, -0.04, 52, 0.01], [0.124, -0.09, 46, 0.008, 0.3], [0.13, -0.13, 26, 0.004, 0.7], [0.17, -0.165, 0, 0, 1]], { n: 34, squash: 1.16, folds: 6 });
      b.mantle('cloth', shade(col, 0.96), { w: o.w ?? 0.88, drop: o.drop ?? 0.15 });
      if (o.trim) { const h = middle(b), m = b.on('fur', r, [0, 0, 0]); m.color = o.trim; for (let i = 0; i <= 16; i++) { const t = i / 16, a = (-0.18 + 1.36 * t) * Math.PI, x = Math.cos(a) * 0.1, y = h[1] + 0.02 + Math.sin(a) * 0.115; m.blob([x, y, h[2] + 0.105 - Math.abs(Math.cos(a)) * 0.02 - (Math.sin(a) > 0.9 ? 0.015 : 0)], [0.024, 0.024, 0.026], i, 0.3, 4, 6); } } break; }
    case 'cowl': {   // the dead: a deep hood with a peak, nothing (or a skull) inside
      const p = o.peak ?? 0.06; b.drape('rag', col, middle(b), [[0.004, 0.17 + p, 0, 0.075 + p * 0.4], [0.045, 0.145 + p * 0.55, 0, 0.055 + p * 0.25], [0.1, 0.12, 0, 0.025], [0.136, 0.06, 26, 0.006], [0.146, 0, 38, -0.004], [0.146, -0.07, 41, 0], [0.142, -0.13, 32, 0.002, 0.4], [0.16, -0.17, 8, 0, 0.8], [0.2, -0.2, 0, 0, 1]], { n: 38, squash: 1.14, folds: 7 });
      b.mantle('rag', shade(col, 0.95), { w: o.w ?? 0.95, drop: o.drop ?? 0.24, ragged: o.ragged ?? 0.1 }); if (o.empty) { const m = head(b, 'plain'); m.color = [0.02, 0.022, 0.026]; m.blob([0, c[1] - 0.012, c[2] - 0.012], [0.12, 0.155, 0.13], 1, 0, 8, 12); m.blob([0, c[1] - 0.16, c[2] - 0.02], [0.11, 0.07, 0.1], 1, 0, 5, 10); } break; }
  }
}

// ---------- weapons ----------
function blade(m, z0, z1, w, t, tip) { const s = [[z0, w, t], [mix(z0, z1, 0.6), w * 0.86, t], [z1 - tip, w * 0.72, t * 0.8], [z1, 0.002, 0.001]], q = ([z, a, b], k) => [[b, 0, z], [0, a, z], [-b, 0, z], [0, -a, z]][k % 4]; for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) m.quad(q(s[i], k), q(s[i], k + 1), q(s[i + 1], k + 1), q(s[i + 1], k)); }
/** A sword along z: the fist at 0. o: { steel, guard, grip, tassel, round: a disc guard, rusty, len } */
function swordAt(b, bone, at, M, o = {}) {
  const on = t => { const m = b.on(t, bone, at); m.push(M); return m; }, g = o.guard || COL.iron, L = o.len ?? 0.9;
  if (!o.sheathed) { const m = on(o.rusty ? 'rust' : 'steel'); m.color = o.steel || [0.78, 0.79, 0.8]; blade(m, 0.08, L, 0.026, 0.006, 0.09); m.color = shade(m.color, 0.7); for (const s of [-1, 1]) m.box([s * 0.0055, 0, 0.36], [0.002, 0.008, 0.5]); }
  const s = on(o.rusty ? 'rust' : 'steel'); s.color = g;
  if (o.round) { s.pushRot([0, 0, 0.082], euler(90, 0, 0)); s.lathe([0, 0, 0], [[0, -0.006], [0.04, -0.006], [0.042, 0.004], [0, 0.006]], 12); s.pop(); } else { s.rod([0, -0.085, 0.08], [0, 0.085, 0.08], 0.0095, 6); for (const k of [-1, 1]) s.blob([0, k * 0.088, 0.08], [0.012, 0.014, 0.012], 1, 0, 3, 6); }
  s.blob([0, 0, -0.1], [0.02, 0.022, 0.02], 1, 0, 4, 7); const h = on('leather'); h.color = o.grip || COL.dark; h.rod([0, 0, -0.088], [0, 0, 0.078], 0.0145, 8); h.color = shade(h.color, 0.7); for (let i = 0; i < 5; i++) h.rod([0, 0, -0.07 + i * 0.03], [0, 0, -0.064 + i * 0.03], 0.0158, 8);
  if (o.tassel) { const t = on('hair'); t.color = o.tassel; const d = o.hang || [0, 0, -1]; const p = [0, 0, -0.115], q = k => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k]; t.rod(p, q(0.04), 0.004, 4); t.rod(q(0.04), q(0.13), 0.012, 7, 0.02); }
}
const fist = (b, left) => { const p = b.P(left ? b.rig.handL : b.rig.handR), g = left ? GRIP_L : GRIP_R; return [p.x + g.x, p.y + g.y, p.z + g.z]; };
export const sword = (b, o) => swordAt(b, b.rig.handR, fist(b), trs([0, 0, 0]), o);
/** From one point to another: a frame with z along the way. */
function along(a, c, roll = 0) { const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], L = Math.hypot(...d), yaw = Math.atan2(d[0], d[2]) * 57.29578, pitch = -Math.asin(d[1] / L) * 57.29578; const e = euler(pitch, yaw, roll); e[3] = a[0]; e[7] = a[1]; e[11] = a[2]; return [e, L]; }
/** A sheathed sword between two points, hilt at a. */
function sheathed(b, bone, a, c, o = {}) {
  const [M, L] = along(a, c, o.roll || 0); swordAt(b, bone, [0, 0, 0], M, { ...o, sheathed: true }); const m = b.on('leather', bone, [0, 0, 0]); m.push(M); m.color = o.sheath || [0.5, 0.34, 0.2];
  const N = 7; for (let i = 0; i < N; i++) { const z = k => 0.095 + (L - 0.095) * k / N, w = k => 0.033 - 0.009 * k / N; for (const s of [-1, 1]) { const q = (k, e) => [[0.015 * s, 0, z(k)], [0, w(k) * e, z(k)]]; for (const e of [-1, 1]) { const [p0, p1] = q(i, e), [p2, p3] = q(i + 1, e); m.quad(p0, p1, p3, p2); } } }
  const s = b.on(o.rusty ? 'rust' : 'steel', bone, [0, 0, 0]); s.push(M); s.color = o.guard || COL.iron; s.rod([0, 0, 0.1], [0, 0, 0.135], 0.03, 8, 0.03); s.rod([0, 0, L - 0.05], [0, 0, L + 0.012], 0.024, 8, 0.008); m.color = shade(m.color, 0.6); for (const k of [0.3, 0.55]) m.rod([0, 0, L * k], [0, 0, L * k + 0.02], 0.032, 8);
}
/** The second sword, across the back with its hilt over the right shoulder, on a strap. */
export function backSword(b, o = {}) { const B = b.body, k = B.neckY - 1.52, z = -0.212; sheathed(b, b.rig.spine3, [0.265, 1.73 + k, z - 0.012], [-0.215, 0.99 + k, z + 0.01], { roll: 90, hang: [0, 0, -1], ...o }); b.strap('leather', o.strap || [0.5, 0.34, 0.2], 1, 0.042, { off: o.off ?? 0.044, x: 0.13, low: 1.06 }); }
/** A sword at the left hip, its point behind. */
export const hipSword = (b, o = {}) => sheathed(b, b.rig.pelvis, [-0.17, 1.1, 0.17], [-0.31, 0.53, -0.29], { roll: 20, ...o });

/** Pikes, spears and the jade halberd. top, butt: metres from the fist. */
export function polearm(b, o = {}) {
  const at = fist(b), r = b.rig.handR, top = o.butt ? o.top : (o.top ?? 0.72) - 0.1, butt = o.butt ?? -1.2, w = b.on('shaft', r, at), s = b.on(o.rusty ? 'rust' : 'steel', r, at), k = o.steel || COL.steel; w.color = o.wood || COL.wood; w.rod([0, 0, butt], [0, 0, top], 0.0165, 9, 0.0145);
  s.color = shade(k, 0.8); s.rod([0, 0, top - 0.09], [0, 0, top + 0.03], 0.019, 8, 0.013); s.rod([0, 0, butt - 0.02], [0, 0, butt + 0.05], 0.014, 7, 0.0185); s.color = k; const q = (z, a, t, i) => [[t, 0, z], [0, a, z], [-t, 0, z], [0, -a, z]][i % 4], P = [[top + 0.02, 0.012, 0.012], [top + 0.085, 0.036, 0.011], [top + 0.27, 0.001, 0.001]];
  for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) s.quad(q(...P[i], j), q(...P[i], j + 1), q(...P[i + 1], j + 1), q(...P[i + 1], j));
  if (o.tassel) { const t = b.on('hair', r, at); t.color = o.tassel; const n = o.small ? 5 : 11, R = o.small ? 0.022 : 0.04, L = o.small ? 0.13 : 0.19; for (let i = 0; i < n; i++) { const a = i / n * TAU; t.rod([Math.cos(a) * 0.012, Math.sin(a) * 0.012, top - 0.06], [Math.cos(a) * R, Math.sin(a) * R, top - 0.06 - L * (0.75 + 0.25 * ((i * 7) % 5) / 4)], 0.014, 5, 0.006); } t.rod([0, 0, top - 0.075], [0, 0, top - 0.045], 0.025, 8); }
  if (o.axe) {   // a crescent blade one side, a hook the other
    const z = top - 0.02, arc = (r0, a) => [Math.cos(a) * r0, Math.sin(a) * r0]; s.color = k;
    for (let i = 0; i < 10; i++) { const a0 = -1.25 + i * 0.25, a1 = a0 + 0.25, O = a => { const [y, h] = arc(0.165, a); return [0, y + 0.02, z + h]; }, I = a => { const [y, h] = arc(0.1, a * 0.8); return [0, Math.max(0.01, y * 0.75), z + h * 0.62]; }; for (const e of [0.006, -0.006]) { const f = p => [e, p[1], p[2]]; s.quad(O(a0), O(a1), f(I(a1)), f(I(a0))); } } s.beam([0, 0, z], [0, 0.09, z], 0.012, 0.06); s.beam([0, 0, z], [0, -0.07, z + 0.01], 0.011, 0.045); s.beam([0, -0.065, z + 0.012], [0, -0.11, z - 0.05], 0.01, 0.022);
  }
}
export function axe(b, o = {}) {
  const at = fist(b), r = b.rig.handR, L = o.len ?? 0.4, big = o.size ?? 1, w = b.on('shaft', r, at), s = b.on(o.rusty ? 'rust' : 'steel', r, at); w.color = o.wood || COL.wood; w.rod([0, 0, -0.17], [0, 0, L + 0.03], 0.0165, 8, 0.019); w.color = shade(w.color, 0.8); w.blob([0, 0, -0.17], [0.023, 0.023, 0.018], 1, 0, 4, 7);
  s.color = shade(o.steel || COL.iron, 0.9); s.box([0, 0.006, L - 0.02], [0.046 * big, 0.06 * big, 0.062 * big]); s.color = o.steel || COL.steel; const e = 0.013 * big, P = [[0.02, 0.026, 0.02], [0.075, 0.034, 0.012], [0.14, 0.085, 0.001]].map(([y, h, t]) => [y * big, h * big, t * big]);
  for (let i = 0; i < 2; i++) for (const q of [1, -1]) { const [y0, h0, t0] = P[i], [y1, h1, t1] = P[i + 1], z = L - 0.02, d = i ? 0.02 * big : 0; s.quad([q * t0, -y0, z - h0], [q * t0, -y0, z + h0], [q * t1, -y1, z + h1 - d], [q * t1, -y1, z - h1 - d]); } for (const q of [1, -1]) s.quad([e, -0.02 * big, L - 0.02 + q * 0.026 * big], [-e, -0.02 * big, L - 0.02 + q * 0.026 * big], [0, -0.14 * big, L - 0.04 + q * 0.08 * big], [0, -0.14 * big, L - 0.04 + q * 0.08 * big]);
}
/** A staff. head: 'bamboo', 'ember', 'crystal', 'jade', 'flame', 'plain'. */
export function staff(b, o = {}) {
  const at = fist(b), r = b.rig.handR, top = o.top ?? 0.72, butt = -1.1, wood = o.wood || COL.wood, w = b.on('shaft', r, at); w.color = wood;
  if (o.head === 'bamboo') { w.rod([0, 0, butt], [0, 0, top + 0.12], 0.019, 9); w.color = shade(wood, 0.72); for (let z = butt + 0.12; z < top; z += 0.24) w.rod([0, 0, z], [0, 0, z + 0.014], 0.0225, 9); }
  else { const N = 12, tw = o.head === 'flame' ? 0.02 : 0.007, p = i => { const z = mix(butt, top, i / N), e = Math.abs(z) < 0.12 ? 0 : 1; return [Math.sin(i * 2.1) * tw * e, Math.cos(i * 1.7) * tw * e, z]; }; for (let i = 0; i < N; i++) { w.rod(p(i), p(i + 1), 0.017 + (i > 8 ? 0.003 : 0), 8, 0.017 + (i > 7 ? 0.003 : 0)); if (i % 3 === 1) { w.color = shade(wood, 0.85); w.blob(p(i), [0.023, 0.023, 0.028], i, 0.1, 4, 7); w.color = wood; } } }
  const m = b.on('plain', r, at), claws = (n, R, L) => { for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); w.rod([c * 0.012, s * 0.012, top - 0.03], [c * R, s * R, top + L * 0.45], 0.011, 5, 0.009); w.rod([c * R, s * R, top + L * 0.45], [c * R * 0.5, s * R * 0.5, top + L], 0.009, 5, 0.004); } };
  const gem = (z, R, H, n, col) => { m.color = col; const q = (i, k) => { const a = (i + (k % 2) * 0.5) / n * TAU, f = [0.35, 1, 0.8, 0.02][k] * R; return [Math.cos(a) * f, Math.sin(a) * f, z + [0, 0.3, 0.62, 1][k] * H]; }; for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { m.color = shade(col, 0.8 + ((i * 5 + k * 3) % 4) * 0.13); m.quad(q(i, k), q(i + 1, k), q(i + 1, k + 1), q(i, k + 1)); } };
  if (o.head === 'ember') { gem(top + 0.01, 0.036, 0.14, 6, [2.1, 0.85, 0.16]); claws(4, 0.052, 0.18); }
  else if (o.head === 'crystal') { gem(top, 0.034, 0.18, 5, [0.84, 1.14, 1.35]); gem(top - 0.01, 0.02, 0.1, 5, [0.7, 0.98, 1.2]); claws(3, 0.042, 0.07); }
  else if (o.head === 'jade') { const s = b.on('bone', r, at); s.color = [0.36, 0.52, 0.45]; s.blob([0, 0, top + 0.05], [0.036, 0.036, 0.055], 7, 0.18, 6, 9); s.blob([0, 0, top + 0.115], [0.02, 0.02, 0.035], 9, 0.12, 5, 8); s.rod([0, 0, top - 0.02], [0, 0, top + 0.01], 0.026, 8); }
  else if (o.head === 'flame') { claws(5, 0.045, 0.07); for (let i = 0; i < 9; i++) { const a = i * 2.4, R = 0.03 * (i % 3) / 2, h = 0.13 + 0.16 * ((i * 5) % 7) / 7 * (1 - R * 10); m.color = i % 3 ? [0.3, 1.3, 0.98] : [0.75, 1.75, 1.45]; m.rod([Math.cos(a) * R, Math.sin(a) * R, top + 0.01], [Math.cos(a) * R * 1.5, Math.sin(a) * R * 1.5, top + 0.09], 0.02, 5, 0.026); m.rod([Math.cos(a) * R * 1.5, Math.sin(a) * R * 1.5, top + 0.09], [Math.cos(a + 1) * R * 0.8, Math.sin(a + 1) * R * 0.8, top + 0.09 + h], 0.026, 5, 0.001); } }
  else if (o.head === 'plain') w.blob([0, 0, top + 0.02], [0.027, 0.027, 0.045], 2, 0.1, 5, 8);
  if (o.tassel) { const t = b.on('hair', r, at), y = -0.035; t.color = o.tassel; t.rod([0, -0.01, top - 0.05], [0, y, top - 0.08], 0.004, 4); t.rod([0, y, top - 0.08], [0, y - 0.005, top - 0.2], 0.01, 6, 0.019); }
}
/** The bow's shape is in outfit.js: it moves by itself. */

// ---------- shields: in the left fist, face along y, long axis along z ----------
function plate(b, tex, col, rows, flat = true) { const g = grid(rows, { closed: true, tile: density(tex), skin: () => [[b.rig.handL], [1]] }); if (flat) { const at = fist(b, true), k = density(tex); g.uv = []; for (let i = 0; i < g.pos.length; i += 3) g.uv.push((g.pos[i] - at[0]) * k, (g.pos[i + 2] - at[2]) * k); } b.add(tex, g, col); return g; }
function badge(b, kind, col, size, at, tall = 1, roll = 0) {
  const o = fist(b, true), n = 6, rows = [], uv = [], c = Math.cos(roll), s = Math.sin(roll); for (let j = 0; j <= n; j++) rows.push(Array.from({ length: n + 1 }, (_, i) => { const u = (i / n - 0.5) * size, v = (0.5 - j / n) * size * tall, x = u * c - v * s + at[0], z = u * s + v * c + at[1]; uv.push(i / n, 1 - j / n); return [o[0] + x, o[1] + at[2](x, z) + 0.006, o[2] + z]; }));
  const g = grid(rows, { skin: () => [[b.rig.handL], [1]] }); g.uv = uv; b.add('emblem:' + kind, g, col);
}
export function roundShield(b, o = {}) {
  const at = fist(b, true), R = o.r ?? 0.3, y0 = 0.06, dome = o.dome ?? 0.05, H = r => y0 + dome * (1 - (r / R) ** 2), ring = (r, y, n = 32) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [at[0] + Math.cos(a) * r, at[1] + y, at[2] + Math.sin(a) * r]; }), face = [0.001, 0.25, 0.5, 0.75, 1].map(k => ring(R * k, H(R * k)));
  plate(b, o.tex || 'wood', o.face || COL.wood, face, (o.tex || 'wood') !== 'straw'); plate(b, 'wood', o.back || [0.44, 0.31, 0.2], [0.001, 0.5, 1].map(k => ring(R * k, H(R * k) - 0.014)));
  const m = b.on(o.rimTex || 'leather', b.rig.handL, at); m.color = o.rim || COL.dark; let p = null; for (let i = 0; i <= 32; i++) { const a = i / 32 * TAU, q = [Math.cos(a) * R, y0 - 0.006, Math.sin(a) * R]; if (p) m.rod(p, q, 0.0115, 6); p = q; }
  if (o.boss !== null) { const s = b.on(o.rusty ? 'rust' : 'steel', b.rig.handL, at); s.color = o.boss || COL.steel; s.lathe([0, H(0) - 0.008, 0], [[R * 0.27, 0], [R * 0.25, 0.012], [R * 0.19, 0.016], [R * 0.16, 0.038], [R * 0.08, 0.056], [0, 0.06]], 16); }
  const w = b.on('leather', b.rig.handL, at); w.color = COL.darkleather; w.beam([0, y0 - 0.02, -R * 0.55], [0, y0 - 0.02, R * 0.55], 0.03, 0.012); w.beam([-R * 0.5, y0 - 0.02, 0.06], [R * 0.5, y0 - 0.02, 0.06], 0.028, 0.012);
  if (o.mark) badge(b, o.mark, o.markCol, R * (o.markSize ?? 1.5), [0, o.markUp ?? 0, (x, z) => H(Math.hypot(x, z))], o.markTall || 1);
}
export function heater(b, o = {}) {
  const at = fist(b, true), W = (o.w ?? 0.5) / 2, T = o.top ?? 0.36, B = o.low ?? -0.62, y0 = 0.05, N = 36;
  const outline = Array.from({ length: N }, (_, i) => { const a = i / N * TAU, c = Math.cos(a), s = Math.sin(a); return s >= 0 ? [W * Math.sign(c) * Math.abs(c) ** 0.55, T * (o.flat ? 0.8 + 0.2 * s ** 0.5 * (s > 0.02 ? 1 : 0) : s ** 0.8) + (o.flat ? 0 : 0)] : [W * Math.sign(c) * Math.abs(c) ** 0.72, B * (-s) ** 1.05]; }), H = (x, z) => y0 + 0.055 * (1 - (x / W) ** 2) - 0.02 * (z / 0.5) ** 2;
  const rows = [0.001, 0.3, 0.6, 0.85, 1].map(k => outline.map(([x, z]) => [at[0] + x * k, at[1] + H(x * k, z * k), at[2] + z * k])); plate(b, o.tex || 'wood', o.face, rows); plate(b, 'wood', shade(o.face, 0.62), rows.map(r => r.map(p => [p[0], p[1] - 0.014, p[2]])));
  const m = b.on(o.rimTex || 'leather', b.rig.handL, at); m.color = o.rim || COL.dark; for (let i = 0; i < N; i++) { const p = outline[i], q = outline[(i + 1) % N]; m.rod([p[0], H(...p) - 0.007, p[1]], [q[0], H(...q) - 0.007, q[1]], 0.0115, 6); }
  const w = b.on('leather', b.rig.handL, at); w.color = COL.darkleather; for (const z of [0.1, -0.12]) w.beam([-W * 0.8, y0 - 0.005, z], [W * 0.8, y0 - 0.005, z], 0.035, 0.012);
  if (o.mark) badge(b, o.mark, o.markCol, o.markSize ?? 0.4, [0, o.markUp ?? 0, H], o.markTall || 1, o.roll || 0);
}

// ---------- things carried ----------
function arrows(m, f, fletch, n, R, y, L) { for (let i = 0; i < n; i++) { const a = i * 2.4, r = R * Math.sqrt((i + 0.5) / n), x = Math.cos(a) * r, z = Math.sin(a) * r, h = L * (0.85 + ((i * 7) % 5) * 0.05); m.color = [0.78, 0.64, 0.42]; m.rod([x, y, z], [x, y + h, z], 0.0055, 4); f.color = fletch; for (let k = 0; k < 3; k++) { const t = k * 2.09 + i, c = Math.cos(t) * 0.017, s = Math.sin(t) * 0.017; f.quad([x, y + h - 0.085, z], [x + c, y + h - 0.095, z + s], [x + c, y + h - 0.02, z + s], [x, y + h, z]); } } }
/** back: over the right shoulder; otherwise at the right hip with the arrows leaning back. */
export function quiver(b, o = {}) {
  const bone = o.back ? b.rig.spine3 : b.rig.pelvis, k = b.body.neckY - 1.52, M = o.back ? trs([0.03, 1.27 + k, -0.235], euler(0, 0, -30)) : trs([0.245, 0.93, -0.03], euler(-34, 0, -9)), on = t => { const m = b.on(t, bone, [0, 0, 0]); m.push(M); return m; }, tex = o.tex || 'leather', m = on(tex), L = o.len ?? 0.46, R = o.r ?? 0.05;
  m.color = o.col || COL.leather; m.lathe([0, 0, 0], [[0, -L / 2], [R * 0.82, -L / 2], [R, L / 2], [R * 0.85, L / 2], [R * 0.8, L / 2 - 0.03], [0, L / 2 - 0.03]], 12); const s = on('leather'); s.color = o.trim || shade(m.color, 0.6); for (const y of [-L / 2 + 0.02, L / 2 - 0.025]) s.lathe([0, y, 0], [[R * (y < 0 ? 0.87 : 1.01) + 0.004, -0.014], [R * (y < 0 ? 0.88 : 1.02) + 0.005, 0.014]], 12);
  arrows(on('shaft'), on('plain'), o.fletch || [0.5, 0.42, 0.34], 9, R * 0.75, L / 2 - 0.05, 0.25); if (o.back) b.strap(o.strapTex || 'leather', o.strap || COL.leather, 1, 0.04, { x: 0.12 });
}
/** A satchel on a strap, at the left hip. */
export function satchel(b, o = {}) {
  const m = b.on(o.tex || 'leather', b.rig.pelvis, [0, 0, 0]), x = -0.265, y = o.y ?? 0.92, c = o.col || COL.leather, f = o.size ?? 1; m.color = c; m.blob([x, y, 0.03], [0.062 * f, 0.1 * f, 0.118 * f], 5, 0.1, 7, 12);
  const l = b.on('leather', b.rig.pelvis, [0, 0, 0]); l.color = o.flap || shade(c, 0.82); l.blob([x - 0.008, y + 0.045 * f, 0.03], [0.066 * f, 0.062 * f, 0.124 * f], 6, 0.06, 5, 12); l.color = shade(l.color, 0.6); for (const z of [-0.03, 0.09]) l.box([x - 0.068 * f, y + 0.005, z], [0.012, 0.1 * f, 0.02]);
  b.strap('leather', o.strap || shade(COL.leather, 1.05), 1, o.w ?? 0.034, { x: o.sx ?? 0.1, off: o.off ?? 0.034, low: 1.03 }); if (o.herbs) herbs(b, b.rig.pelvis, [x, y + 0.1 * f, 0.05], 0.1 * f, o.herbs, null, 14); if (o.tassel) { const t = b.on('hair', b.rig.pelvis, [0, 0, 0]); t.color = o.tassel; t.rod([x, y - 0.09, 0.1], [x, y - 0.2, 0.1], 0.007, 5, 0.013); }
}
/** A bunch of leaves (and blossom) round a point. */
function herbs(b, bone, c, R, leaf, flower, n = 26, down = false) {
  const m = b.on('leaf', bone, [0, 0, 0]), rnd = dice(n + Math.round(R * 100)); for (let i = 0; i < n; i++) { const a = rnd() * TAU, e = (rnd() - (down ? 0.72 : 0.25)) * 2.4, q = R * (0.45 + rnd() * 0.6), d = [Math.cos(a) * Math.cos(e) * q, Math.sin(e) * q * 1.05, Math.sin(a) * Math.cos(e) * q], p = [c[0] + d[0], c[1] + d[1], c[2] + d[2]]; m.color = shade(leaf, 0.75 + rnd() * 0.5); m.blob(p, [R * 0.3, R * 0.24, R * 0.3], i, 0.45, 3, 6); m.rod(c, p, 0.004, 3); }
  if (flower) { const f = b.on('leaf', bone, [0, 0, 0]); for (let i = 0; i < n * 0.5; i++) { const a = rnd() * TAU, q = R * (0.3 + rnd() * 0.8), x = c[0] + Math.cos(a) * q, z = c[2] + Math.sin(a) * q, h = R * (0.9 + rnd() * 0.5); f.color = shade(flower, 0.85 + rnd() * 0.4); f.rod([x, c[1] + h * 0.55, z], [x * 1.0, c[1] + h * 1.25, z], 0.013, 5, 0.004); } }
}
/** A bunch of herbs carried head down in the left hand (at the rest pose the fingers point along -x). */
export function bunch(b, o = {}) {
  const at = fist(b, true), m = b.on('shaft', b.rig.handL, at); m.color = [0.42, 0.46, 0.24]; for (let i = 0; i < 7; i++) { const a = i * 0.9; m.rod([0.07, Math.cos(a) * 0.012, Math.sin(a) * 0.012], [-0.16, Math.cos(a) * 0.05, Math.sin(a) * 0.05], 0.005, 4); }
  const l = b.on('leaf', b.rig.handL, at), rnd = dice(11), L = o.len ?? 0.3; for (let i = 0; i < 46; i++) { const t = rnd(), a = rnd() * TAU, R = 0.115 * Math.sin(Math.PI * (0.18 + t * 0.72)) * (0.5 + rnd() * 0.6); l.color = shade(o.leaf || [0.45, 0.56, 0.27], 0.72 + rnd() * 0.55); l.blob([-0.09 - t * L, Math.cos(a) * R, Math.sin(a) * R], [0.036, 0.03, 0.036], i, 0.45, 3, 6); }
  if (o.flower) for (let i = 0; i < 16; i++) { const a = i * 2.4, R = 0.05 + 0.07 * rnd(); l.color = shade(o.flower, 0.9 + rnd() * 0.3); l.blob([-0.14 - rnd() * L, Math.cos(a) * R, Math.sin(a) * R], [0.02, 0.011, 0.011], i, 0.3, 3, 5); }
  if (o.tassel) { const t = b.on('hair', b.rig.handL, at); t.color = o.tassel; t.rod([-0.03, 0.03, 0.05], [-0.33, 0.05, 0.07], 0.004, 4); t.rod([-0.33, 0.05, 0.07], [-0.43, 0.05, 0.07], 0.012, 6, 0.019); }
}
/** The Ly healer's back basket, heaped with herbs. */
export function basket(b) {
  const B = b.body, bone = b.rig.spine2, z = -0.315, y0 = 0.98, H = 0.47, rows = Array.from({ length: 9 }, (_, j) => Array.from({ length: 28 }, (_, i) => { const a = i / 28 * TAU, t = j / 8, r = mix(0.12, 0.185, t ** 0.8); return [Math.cos(a) * r, y0 + H * t, z + Math.sin(a) * r * 0.86]; }));
  b.add('rattan', grid(rows, { closed: true, tile: density('rattan'), skin: () => [[bone], [1]] }), [0.78, 0.56, 0.34]); const m = b.on('straw', bone, [0, 0, 0]); m.color = [0.6, 0.42, 0.25]; for (const [y, r] of [[0, 0.125], [H * 0.33, 0.162], [H, 0.19]]) m.lathe([0, y0 + y, z], [[r, -0.012], [r + 0.008, 0], [r, 0.012]], 24, 0.86); m.lathe([0, y0 + 0.01, z], [[0, 0], [0.12, 0]], 20, 0.86);
  herbs(b, bone, [0, y0 + H + 0.01, z], 0.19, [0.42, 0.54, 0.26], [0.6, 0.47, 0.68], 54); for (const s of [-1, 1]) b.strap('leather', [0.56, 0.4, 0.25], s, 0.03, { x: 0.11, off: 0.046 }); return B;
}
/** A round paper lantern in the left hand. */
export function lantern(b) {
  const at = fist(b, true), m = b.on('shaft', b.rig.handL, at), p = b.on('plain', b.rig.handL, at), x0 = -0.08; m.color = COL.dark; for (const s of [-1, 1]) m.rod([0, 0, 0], [x0 - 0.05, 0, s * 0.045], 0.005, 4); p.pushRot([x0 - 0.06, 0, 0], euler(0, 0, 90)); m.pushRot([x0 - 0.06, 0, 0], euler(0, 0, 90));
  const R = [0.05, 0.088, 0.103, 0.106, 0.1, 0.086, 0.05], H = 0.27; for (let j = 0; j < 6; j++) { p.color = [1.25, 1.06 - 0.02 * Math.abs(j - 2.5), 0.72]; p.lathe([0, 0, 0], [[R[j + 1], -(-(j + 1) / 6 * H)], [R[j], -(-j / 6 * H)]], 16); m.color = [0.72, 0.56, 0.34]; if (j) m.lathe([0, j / 6 * H, 0], [[R[j] + 0.001, -0.003], [R[j] + 0.004, 0], [R[j] + 0.001, 0.003]], 16); } m.color = COL.dark; for (const y of [0, H]) m.lathe([0, y, 0], [[0.03, -0.01], [0.055, -0.01], [0.055, 0.012], [0.03, 0.012]], 14); p.pop(); m.pop();
}
/** The Jade healer's medicine box in the right hand (fingers point along +x at the rest pose). */
export function box(b) {
  const at = fist(b), r = b.rig.handR, w = b.on('wood', r, at), s = b.on('steel', r, at); w.color = [0.58, 0.41, 0.25]; w.box([0.2, 0, 0], [0.22, 0.17, 0.35]); s.color = [0.42, 0.33, 0.22]; for (const z of [-0.1, 0.1]) s.rod([0.1, 0, z], [0.012, 0, z * 0.45], 0.007, 5); s.rod([0.012, 0, -0.045], [0.012, 0, 0.045], 0.011, 6);
  for (const y of [-1, 1]) for (const z of [-1, 1]) { s.box([0.2, y * 0.085, z * 0.17], [0.226, 0.014, 0.022]); } w.color = [0.42, 0.29, 0.18]; for (const y of [-1, 1]) w.box([0.155, y * 0.087, 0], [0.008, 0.004, 0.33]); s.color = COL.brass; for (const y of [-1, 1]) s.box([0.17, y * 0.09, 0], [0.05, 0.008, 0.045]);
}
/** A huge coffin slung low across the back, in chains. */
export function coffin(b) {
  const bone = b.rig.spine3, M = trs([0.0, 1.2, -0.33], euler(-4, 0, 0)), on = t => { const m = b.on(t, bone, [0, 0, 0]); m.push(M); return m; }, w = on('wood'), i = on('rust'), P = [[-0.14, 0.48], [0.14, 0.48], [0.235, 0.2], [0.15, -0.6], [-0.15, -0.6], [-0.235, 0.2]], D = 0.15;
  const q = (k, z) => [P[k % 6][0], P[k % 6][1], z]; w.color = [0.34, 0.27, 0.22]; for (let k = 0; k < 6; k++) w.quad(q(k, -D), q(k + 1, -D), q(k + 1, D), q(k, D)); for (const z of [-D, D]) { w.color = z < 0 ? [0.38, 0.3, 0.24] : [0.24, 0.19, 0.16]; w.quad(q(0, z), q(1, z), q(2, z), q(5, z)); w.quad(q(5, z), q(2, z), q(3, z), q(4, z)); }
  w.color = [0.26, 0.2, 0.17]; for (let k = 0; k < 6; k++) for (const z of [-D, D]) w.beam(q(k, z), q(k + 1, z), 0.035, 0.035); i.color = [0.36, 0.32, 0.3]; for (const [y, x] of [[0.3, 0.205], [-0.38, 0.182]]) { for (const z of [-D - 0.008, D + 0.008]) i.box([0, y, z], [x * 2 + 0.02, 0.045, 0.014]); for (const s of [-1, 1]) i.box([s * (x + 0.008), y, 0], [0.016, 0.045, D * 2 + 0.03]); for (let k = -3; k <= 3; k++) i.blob([k * x * 0.28, y, -D - 0.018], [0.01, 0.01, 0.008], 1, 0, 3, 5); }
  chain(b, [[0.15, 1.52, -0.14], [0.13, 1.5, 0.08], [0.02, 1.33, 0.165], [-0.1, 1.2, 0.17], [-0.2, 1.1, 0.06], [-0.19, 1.08, -0.16]], bone, 0.021); 
}
/** A chain through points, as alternating links. */
export function chain(b, pts, bone, size = 0.014, col = [0.34, 0.31, 0.3]) {
  const m = b.on('rust', bone, [0, 0, 0]), way = []; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], c = pts[i + 1], L = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = Math.max(1, Math.round(L / (size * 1.9))); for (let k = 0; k < n; k++) way.push(a.map((v, j) => mix(v, c[j], k / n))); } way.push(pts[pts.length - 1]);
  for (let i = 0; i + 1 < way.length; i++) { const [M, L] = along(way[i], way[i + 1], i % 2 ? 90 : 0); m.push(M); m.color = shade(col, i % 2 ? 0.85 : 1.1); const w = size * 0.55, r = size * 0.28; for (const s of [-1, 1]) m.rod([s * w, 0, -L * 0.15], [s * w, 0, L * 1.15], r, 5); m.rod([-w, 0, -L * 0.15], [w, 0, -L * 0.15], r, 5); m.rod([-w, 0, L * 1.15], [w, 0, L * 1.15], r, 5); m.pop(); }
}
/** Broken shackles round both wrists. */
export function shackles(b, r = 0.055) { for (const s of [1, -1]) { const bone = s > 0 ? b.rig.loArmR : b.rig.loArmL, h = b.P(s > 0 ? b.rig.handR : b.rig.handL), m = b.on('rust', bone, [0, 0, 0]); m.color = [0.34, 0.31, 0.3]; for (const k of [0.05, 0.095]) { const n = 11; for (let i = 0; i < n; i++) { const a = i / n * TAU; m.blob([h.x - s * k, h.y + Math.cos(a) * r, h.z - 0.012 + Math.sin(a) * r], [0.016, 0.02, 0.02], i, 0, 3, 5); } } chain(b, [[h.x - s * 0.05, h.y - r, h.z], [h.x - s * 0.03, h.y - r - 0.09, h.z + 0.02]], bone, 0.018); } }

// ---------- the dead ----------
/** A whole skeleton in place of a body. */
export function skeleton(b, col = COL.bone, glow = [0.5, 2.6, 0.7]) {
  const r = b.rig, P = k => b.P(k), on = k => { const m = b.on('bone', k, [0, 0, 0]); m.color = col; return m; }, p3 = k => { const v = P(k); return [v.x, v.y, v.z]; }, lerp = (a, c, t) => a.map((v, i) => mix(v, c[i], t));
  const long = (k, a, c, w) => { const m = on(k); m.rod(lerp(a, c, 0.03), lerp(a, c, 0.3), w * 1.25, 7, w * 0.72); m.rod(lerp(a, c, 0.3), lerp(a, c, 0.72), w * 0.72, 7, w * 0.72); m.rod(lerp(a, c, 0.72), lerp(a, c, 0.97), w * 0.72, 7, w * 1.3); for (const t of [0.02, 0.98]) m.blob(lerp(a, c, t), [w * 1.6, w * 1.5, w * 1.6], 3, 0.1, 5, 8); };
  for (const R of [true, false]) { const g = (a, c) => p3(r[a + (R ? 'R' : 'L')]), q = a => r[a + (R ? 'R' : 'L')], s = R ? 1 : -1; long(q('upArm'), g('upArm'), g('loArm'), 0.017); for (const d of [-0.014, 0.014]) { const a = g('loArm'), c = g('hand'); long(q('loArm'), [a[0], a[1] + d, a[2]], [c[0], c[1] + d, c[2]], 0.0105); } long(q('thigh'), g('thigh'), g('calf'), 0.023); long(q('calf'), g('calf'), g('foot'), 0.019); { const a = g('calf'), c = g('foot'); long(q('calf'), [a[0] + s * 0.03, a[1] - 0.03, a[2] - 0.01], [c[0] + s * 0.025, c[1], c[2] - 0.01], 0.009); on(q('calf')).blob([a[0], a[1], a[2] + 0.035], [0.024, 0.028, 0.016], 2, 0.05, 4, 7); }
    const f = g('foot'), t = g('ball'), m = on(q('foot')); m.blob([f[0], 0.032, f[2] - 0.03], [0.026, 0.028, 0.036], 4, 0.1, 5, 7); for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.018; m.rod([f[0] + x * 0.5, 0.055 - Math.abs(i - 2) * 0.004, f[2] + 0.01], [t[0] + x * 1.15, 0.02, t[2] + 0.01], 0.008, 5); m.rod([t[0] + x * 1.15, 0.02, t[2] + 0.01], [t[0] + x * 1.4, 0.011, t[2] + 0.085 - Math.abs(i - 1) * 0.01], 0.0085, 5, 0.006); } }
  const up = on(r.spine3), c = [0, P(r.spine3).y, 0], zb = -0.1, top = P(r.neck).y - 0.05;
  for (let y = 0.98; y < P(r.neck).y + 0.06; y += 0.036) { const k = y < 1.1 ? r.spine1 : y < 1.25 ? r.spine2 : y < P(r.neck).y ? r.spine3 : r.neck, m = on(k); m.blob([0, y, zb + (y > 1.45 ? (y - 1.45) * 0.5 : 0)], [0.023, 0.0155, 0.022], Math.round(y * 50), 0.1, 4, 7); m.box([0, y, zb - 0.025], [0.008, 0.02, 0.025]); }
  const ribs = on(r.spine3); for (let i = 0; i < 8; i++) { const y = top - i * 0.034, w = [0.085, 0.108, 0.122, 0.13, 0.134, 0.132, 0.126, 0.114][i], d = [0.13, 0.155, 0.17, 0.178, 0.178, 0.165, 0.13, 0.09][i]; for (const s of [-1, 1]) { let p = null; const N = 9; for (let j = 0; j <= N; j++) { const a = j / N * Math.PI * 0.94, q = [s * Math.sin(a) * w, y + 0.012 - j / N * 0.055 * (1 + i * 0.12), zb + (1 - Math.cos(a)) * d * 0.5]; if (p) ribs.rod(p, q, 0.0075, 5); p = q; } } }
  ribs.box([0, top - 0.08, zb + 0.166], [0.026, 0.17, 0.012]); for (const s of [-1, 1]) { ribs.rod([0, top + 0.016, zb + 0.13], [s * 0.165, P(r.upArmR).y + 0.015, P(r.upArmR).z + 0.01], 0.009, 6); ribs.blob([s * 0.1, top - 0.07, zb - 0.012], [0.05, 0.07, 0.01], 5, 0.1, 5, 8); }
  const hip = on(r.pelvis); for (const s of [-1, 1]) { let p = null; for (let j = 0; j <= 8; j++) { const a = -0.5 + j / 8 * 3.3, q = [s * (0.07 + Math.sin(a) * 0.058), 0.985 + Math.cos(a) * 0.06, -0.03 + Math.cos(a * 0.8) * -0.05]; if (p) hip.rod(p, q, 0.017, 6); p = q; } hip.blob([s * 0.1, 1.01, -0.045], [0.038, 0.05, 0.015], 4, 0.1, 5, 8); hip.blob([s * 0.05, 0.9, 0.0], [0.03, 0.018, 0.018], 4, 0.1, 4, 7); } hip.blob([0, 0.965, -0.085], [0.032, 0.05, 0.018], 3, 0.1, 5, 7); skull(b, col, glow); return c && up;
}
/** The pack's head drawn in to the bone: cranium, cheekbones, teeth, and lights in the sockets. */
export function skull(b, col, glow) {
  const c = middle(b), m = b.on('bone', b.rig.head, c), d = b.on('plain', b.rig.head, c); m.color = col; m.blob([0, 0.03, -0.02], [0.08, 0.083, 0.1], 2, 0.02, 9, 14); m.blob([0, -0.025, 0.04], [0.058, 0.05, 0.05], 3, 0.03, 7, 10); for (const s of [-1, 1]) { m.blob([s * 0.046, -0.028, 0.055], [0.022, 0.015, 0.028], 4, 0.05, 4, 7); m.blob([s * 0.032, 0.027, 0.073], [0.027, 0.011, 0.016], 4, 0.05, 4, 7); m.rod([s * 0.052, -0.04, 0.005], [s * 0.046, -0.095, 0.015], 0.012, 6); m.rod([s * 0.046, -0.095, 0.015], [0, -0.108, 0.072], 0.013, 6); d.color = [0.05, 0.05, 0.04]; d.blob([s * 0.031, 0.002, 0.074], [0.021, 0.019, 0.017], 2, 0, 6, 9); if (glow) { d.color = glow; d.blob([s * 0.031, 0.002, 0.088], [0.0085, 0.0085, 0.006], 2, 0, 4, 7); } }
  d.color = [0.07, 0.06, 0.05]; d.blob([0, -0.03, 0.089], [0.0095, 0.013, 0.006], 2, 0, 4, 6); d.box([0, -0.071, 0.068], [0.06, 0.007, 0.03]); m.color = shade(col, 1.08); for (let i = -3; i <= 3; i++) { const z = 0.084 - i * i * 0.0023; m.box([i * 0.0085, -0.059, z], [0.007, 0.017, 0.008]); m.box([i * 0.008, -0.083, z - 0.002], [0.0066, 0.015, 0.008]); }
}
export const neckline = (b, col, o = {}) => { const y = b.body.neckY; b.strip('cloth', col, [[0.085, y - 0.005], [0.055, y - 0.07], [-0.035, y - 0.2], ...(o.long ? [[-0.1, o.long]] : [])], o.w ?? 0.034, 0.026); b.strip('cloth', shade(col, 0.95), [[-0.085, y - 0.005], [-0.055, y - 0.07], [-0.012, y - 0.15]], o.w ?? 0.034, 0.023); };
/** The red fletched collar or hem of a seam: a thin ring at the neck. */
export function collar(b, col, h = 0.035) { const B = b.body, N = b.P(b.rig.neck), R = B.ring(B.bald.concat(B.torso), [0, N.y + 0.004, N.z + 0.02], [1, 0, 0], [0, 0.12, 1], 0.014, 24).map(q => { const l = Math.hypot(q.p[0], q.p[2] - N.z - 0.02), k = Math.min(1, 0.088 / l); return [q.p[0] * k, q.p[1], N.z + 0.02 + (q.p[2] - N.z - 0.02) * k]; }); b.add('cloth', grid([h / 2, -h / 2].map(d => R.map(p => [p[0] * (d < 0 ? 1.1 : 1), p[1] + d, p[2] * 1]))  , { closed: true, tile: 3, skin: () => [[b.rig.neck, b.rig.spine3], [0.3, 0.7]] }), col); }
export { smooth };
