// Clothes cut to the body. The character pack's own outfits are fantasy gear with winged shoulders and short sleeves, so
// the people on the Maple Ink sheets wear these instead: tunics, sleeves and hose made from the body's own surface let
// out by a centimetre or two (so they bend exactly as the body does), pleated skirts, and for the nobles a draped
// cloak edged with fur, a veil, a chain of office and a sheathed sword.
import * as THREE from '../../vendor/three.module.js';
import { trs, euler } from '../world/meshbuilder.js';
import { rigid } from './crowd.js';
import { piece, cached, skirt, C } from './garb.js';

const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, mixU = (a, b, t) => a + (b - a) * t, RAD = Math.PI / 180;

function geometry(pos, nrm, col, idx, wgt, index, sway) {
  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
  g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(nrm, 3)); g.setAttribute('color', f(col, 3)); if (sway) g.setAttribute('aSway', f(sway, 1));
  g.setAttribute('boneIndex', new THREE.BufferAttribute(new Uint8Array(idx), 4)); g.setAttribute('boneWeight', new THREE.BufferAttribute(new Uint8Array(wgt), 4, true)); g.setIndex(index);
  return g;
}

/** The surface of some body parts let out by `grow` metres. keep(x, y, z) says which of it; bend(p) may move a point. */
function shell(parts, names, grow, keep = null, bend = null) {
  const pos = [], nrm = [], col = [], idx = [], wgt = [], index = [];
  for (const name of names) {
    const a = parts[name].attributes, I = parts[name].index, base = pos.length / 3, P = a.position, N = a.normal, kept = [];
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), p = [x + N.getX(i) * grow, y + N.getY(i) * grow, z + N.getZ(i) * grow];
      kept.push(!keep || keep(x, y, z)); if (bend) bend(p);
      pos.push(...p); nrm.push(N.getX(i), N.getY(i), N.getZ(i));
      const ax = Math.abs(x), k = 1 - 0.07 * (ax > 0.24 ? 0.5 + 0.5 * Math.sin(ax * 95 + z * 30) : 0.5 + 0.5 * Math.sin(x * 60 + y * 9)); col.push(k, k, k);   // soft creases
      for (let j = 0; j < 4; j++) { idx.push(a.boneIndex.getComponent(i, j)); wgt.push(Math.round(a.boneWeight.getComponent(i, j) * 255)); }
    }
    for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (v.every(k => kept[k])) index.push(v[0] + base, v[1] + base, v[2] + base); }
  }
  return geometry(pos, nrm, col, idx, wgt, index);
}

// ---------- the cloak ----------
/** A cloak's shape: point(u, t) with u from one front edge round the back to the other (0..1) and t from neck to hem. */
function cloakShape(rig, o) {
  const N = rig.restWorldPos[rig.neck], prof = [[0, 0.092, 0.045], [0.05, 0.17, 0.005], [0.12, 0.262, -0.045], [0.2, 0.315, -0.14], [0.32, 0.325, -0.34], [1, o.wide, -o.len]];
  const at = t => { let i = 0; while (i < prof.length - 2 && t > prof[i + 1][0]) i++; const a = prof[i], b = prof[i + 1], k = (t - a[0]) / (b[0] - a[0]); return [mixU(a[1], b[1], k), mixU(a[2], b[2], k)]; };
  const point = (u, t, grow = 0) => {
    const w = mixU(20, o.open, smooth(t * 2.4)), a = (90 + w + (360 - 2 * w) * u) * RAD, [r, y] = at(t), fold = 1 + 0.055 * smooth((t - 0.15) * 1.6) * Math.cos(u * Math.PI * 2 * 8), R = (r + grow) * fold, sq = mixU(0.72, 0.86, smooth(t * 2));
    return [N.x + Math.cos(a) * R, N.y + y + (o.dip || 0) * t * Math.sin(u * Math.PI) * -0.06, N.z + 0.005 + Math.sin(a) * R * sq - 0.03 * smooth(t * 3)];
  };
  // the shoulders carry it; lower down it follows the hips
  const weight = t => { const h = Math.round(255 * 0.7 * smooth((t - 0.18) * 1.9)); return [[rig.spine3, rig.pelvis, 0, 0], [255 - h, h, 0, 0]]; };
  return { point, weight };
}
function cloak(rig, o, grow = 0) {
  const { point, weight } = cloakShape(rig, o), U = 48, T = 14, pos = [], nrm = [], col = [], idx = [], wgt = [], index = [], sway = [];
  for (let j = 0; j <= T; j++) for (let i = 0; i <= U; i++) {
    const u = i / U, t = j / T, p = point(u, t, grow), du = point(Math.min(1, u + 0.01), t, grow).map((v, k) => v - point(Math.max(0, u - 0.01), t, grow)[k]), dt = point(u, Math.min(1, t + 0.01), grow).map((v, k) => v - point(u, Math.max(0, t - 0.01), grow)[k]);
    const n = [du[1] * dt[2] - du[2] * dt[1], du[2] * dt[0] - du[0] * dt[2], du[0] * dt[1] - du[1] * dt[0]], l = (Math.hypot(...n) || 1) * (grow < 0 ? -1 : 1);
    pos.push(...p); nrm.push(n[0] / l, n[1] / l, n[2] / l);
    const k = 1 + 0.13 * smooth((t - 0.15) * 1.6) * Math.cos(u * Math.PI * 16) - 0.06 * t; col.push(k, k, k); sway.push(Math.pow(t, 1.8) * 0.8);
    const [b, w] = weight(t); idx.push(...b); wgt.push(...w);
    if (i < U && j < T) { const a = j * (U + 1) + i; index.push(a, a + U + 1, a + U + 2, a, a + U + 2, a + 1); }
  }
  return geometry(pos, nrm, col, idx, wgt, index, sway);
}
/** Fur round a cloak: a thick collar, a band down each front edge and, if asked, along the hem. */
function fur(rig, o) {
  const { point, weight } = cloakShape(rig, o), pos = [], nrm = [], col = [], idx = [], wgt = [], index = [], sway = [], S = 7;
  let seed = 5; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const tube = (path, r, flat = 1) => {
    const base = pos.length / 3;
    path.forEach(([u, t], i) => {
      const p = point(u, t), a = point(...path[Math.max(0, i - 1)]), b = point(...path[Math.min(path.length - 1, i + 1)]); let d = b.map((v, k) => v - a[k]); const L = Math.hypot(...d) || 1; d = d.map(v => v / L);
      const N = rig.restWorldPos[rig.neck]; let out = [p[0] - N.x, 0.25, p[2] - N.z]; const dp = out[0] * d[0] + out[1] * d[1] + out[2] * d[2]; out = out.map((v, k) => v - d[k] * dp); const ol = Math.hypot(...out) || 1; out = out.map(v => v / ol);
      const sd = [d[1] * out[2] - d[2] * out[1], d[2] * out[0] - d[0] * out[2], d[0] * out[1] - d[1] * out[0]], end = i === 0 || i === path.length - 1 ? 0.5 : 1, [bi, bw] = weight(t);
      for (let s = 0; s <= S; s++) {
        const q = (s % S) / S * Math.PI * 2, rr = r * end * (0.86 + rnd() * 0.28), c = Math.cos(q) * flat, e = Math.sin(q), n = [0, 1, 2].map(k => out[k] * c + sd[k] * e);
        pos.push(p[0] + n[0] * rr, p[1] + n[1] * rr, p[2] + n[2] * rr); nrm.push(...n); const k = rnd() < 0.09 ? 0.62 : 0.9 + rnd() * 0.14; col.push(k, k * 0.985, k * 0.96); idx.push(...bi); wgt.push(...bw); sway.push(Math.pow(t, 1.8) * 0.8);
        if (i < path.length - 1 && s < S) { const a0 = base + i * (S + 1) + s; index.push(a0, a0 + 1, a0 + S + 2, a0, a0 + S + 2, a0 + S + 1); }
      }
    });
  };
  const line = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  tube(line(34, k => [k, 0.07]), 0.06, 0.8); for (const u of [0, 1]) tube(line(22, k => [u, 0.05 + 0.95 * k]), o.band || 0.034, 0.7); if (o.hem) tube(line(46, k => [k, 1]), o.band || 0.034, 0.7);
  return geometry(pos, nrm, col, idx, wgt, index, sway);
}

// ---------- small things ----------
/** How far forward the chest stands at height y. */
function frontOf(parts, p, y) { let z = -1; for (const n of ['Skin_Chest', 'Skin_Torso']) { const P = parts[p + n].attributes.position; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i)) < 0.05 && Math.abs(P.getY(i) - y) < 0.025) z = Math.max(z, P.getZ(i)); } return z; }

function chain(rig, parts, p) {
  const b = rig.restWorldPos[rig.spine3], N = rig.restWorldPos[rig.neck], low = N.y - 0.2, F = y => frontOf(parts, p, y) + 0.03;
  return rigid(piece(m => {
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const k = i / 9, y = mixU(low + 0.03, N.y - 0.035, k); m.color = i % 2 ? [1, 1, 1] : [0.8, 0.78, 0.7]; m.blob([s * 0.1 * Math.pow(k, 0.8) + s * 0.006, y, mixU(F(low), F(N.y - 0.06), k) - 0.02 * k], [0.011, 0.013, 0.008], i, 0, 3, 6); }
    m.push(trs([0, low, F(low)], euler(90, 0, 0))); m.color = [1, 1, 1]; m.lathe([0, 0, 0], [[0.034, 0], [0.034, 0.008], [0.026, 0.01], [0.024, 0.006], [0, 0.006]], 12); m.color = [0.72, 0.66, 0.5]; m.lathe([0, 0.006, 0], [[0.014, 0], [0, 0.008]], 6); m.pop();
  }), rig.spine3);
}
function scabbard(rig) {
  const P = rig.restWorldPos[rig.pelvis], s = -(Math.sign(rig.restWorldPos[rig.thighL].x) || -1);   // the wearer's left hip
  return rigid(piece(m => {
    const a = [P.x + s * 0.15, P.y + 0.1, P.z + 0.13], b = [P.x + s * 0.285, P.y - 0.52, P.z - 0.12], at = k => a.map((v, i) => mixU(v, b[i], k));
    m.color = [0.36, 0.23, 0.15]; m.rod(at(0), at(1), 0.022, 7, 0.015); m.color = [0.78, 0.6, 0.26]; m.rod(at(0), at(0.12), 0.026, 7); m.rod(at(0.9), at(1.03), 0.021, 7, 0.01); m.rod(at(0.3), at(0.33), 0.025, 7);
    const g = at(-0.03); m.beam([g[0] - 0.075, g[1] - 0.01, g[2]], [g[0] + 0.075, g[1] + 0.02, g[2]], 0.02, 0.02); m.color = [0.3, 0.2, 0.14]; m.rod(at(-0.04), at(-0.2), 0.013, 6); m.color = [0.82, 0.64, 0.28]; m.blob(at(-0.22), [0.022, 0.022, 0.022], 1, 0, 4, 7);
  }), rig.pelvis);
}
/** A soft leather shoe with a pointed toe, closed round the ankle. */
function shoe(rig, left) {
  const F = rig.restWorldPos[left ? rig.footL : rig.footR], B = rig.restWorldPos[left ? rig.ballL : rig.ballR], dx = (B.x - F.x) / ((B.z - F.z) || 1);
  const ring = [[F.z - 0.075, 0.012, 0.03, 0.035], [F.z - 0.06, 0.036, 0.04, 0.075], [F.z - 0.01, 0.05, 0.05, 0.1], [F.z + 0.05, 0.047, 0.046, 0.075], [B.z, 0.051, 0.034, 0.052], [B.z + 0.045, 0.042, 0.026, 0.036], [B.z + 0.085, 0.02, 0.018, 0.022], [B.z + 0.108, 0.003, 0.014, 0.016]];
  return rigid(piece(m => {
    m.color = [1, 1, 1];
    const at = ([z, w, , top], k) => { const a = k / 10 * Math.PI * 2; return [F.x + (z - F.z) * dx + Math.cos(a) * w, Math.max(0.002, top * 0.5 + Math.sin(a) * top * 0.52), z]; };
    for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < 10; k++) m.quad(at(ring[i], k), at(ring[i], k + 1), at(ring[i + 1], k + 1), at(ring[i + 1], k));
    m.rod([F.x, 0.05, F.z - 0.012], [F.x, F.y + 0.06, F.z - 0.012], 0.054, 10, 0.052); m.color = [0.75, 0.75, 0.75]; m.rod([F.x, F.y + 0.045, F.z - 0.012], [F.x, F.y + 0.065, F.z - 0.012], 0.056, 10);
  }), left ? rig.footL : rig.footR);
}
/** A linen veil that frames the face and falls behind the shoulders. */
function veil(rig, hat) {
  const H = rig.restWorldPos[rig.head], c = [H.x, H.y + hat[0], H.z + hat[1]], rows = [[0, 0.139, 0], [0.062, 0.129, 0], [0.104, 0.1, 0], [0.123, 0.055, 40], [0.127, 0.01, 60], [0.13, -0.06, 64], [0.137, -0.13, 68], [0.165, -0.22, 72], [0.185, -0.32, 84], [0.195, -0.41, 92]], U = 30;
  const pos = [], nrm = [], col = [], idx = [], wgt = [], index = [], sway = [];
  rows.forEach(([r, y, open], j) => { for (let i = 0; i <= U; i++) {
    const a = (90 + open + (360 - 2 * open) * i / U) * RAD, k = Math.max(0, j - 4) / 5, f = 1 + 0.06 * k * Math.cos(i / U * Math.PI * 14); pos.push(c[0] + Math.cos(a) * r * f, c[1] + y, c[2] + Math.sin(a) * r * 1.13 * f - 0.02 * k); const ny = j < 3 ? 1.2 - j * 0.3 : 0.15, l = Math.hypot(1, ny); nrm.push(Math.cos(a) / l, ny / l, Math.sin(a) / l);
    const s = 1 + 0.09 * k * Math.cos(i / U * Math.PI * 14); col.push(s, s, s); sway.push(k * k * 0.35); const h = Math.round(255 * 0.55 * smooth(k)); idx.push(rig.head, rig.spine3, 0, 0); wgt.push(255 - h, h, 0, 0);
    if (i < U && j < rows.length - 1) { const q = j * (U + 1) + i; index.push(q, q + U + 1, q + U + 2, q, q + U + 2, q + 1); }
  } });
  return geometry(pos, nrm, col, idx, wgt, index, sway);
}
const circlet = (rig, hat) => { const H = rig.restWorldPos[rig.head]; return rigid(piece(m => { m.color = [1, 1, 1]; m.lathe([H.x, H.y + hat[0], H.z + hat[1]], [[0.127, 0.05], [0.13, 0.06], [0.126, 0.07]], 20, 1.14); m.blob([H.x, H.y + hat[0] + 0.062, H.z + hat[1] + 0.148], [0.014, 0.016, 0.008], 1, 0, 4, 6); }), rig.head); };

/**
 * Put the cut-to-the-body clothes on a person in place of the pack's: tunic or gown, sleeves, hose and shoes, and the
 * nobles' own things. `l.dye` has the colours; `hat` is where the skull's centre sits above and before the head joint.
 */
export function tailor(crowd, slot, rig, parts, p, l, lin, hat) {
  const add = (key, make, colour, k = 1) => crowd.addPart(slot, cached(`cut:${p}:${key}`, make), null, [0, 1, 1], lin(colour, k)), n = a => a.map(x => p + x), D = l.dye;
  const neckY = rig.restWorldPos[rig.neck].y, wrist = Math.abs(rig.restWorldPos[rig.handL].x) - 0.01, noble = l.role === 'lord' || l.role === 'lady';
  add('coat', () => shell(parts, n(['Skin_Torso', 'Skin_Chest', 'Skin_UpperArm']), 0.016, (x, y) => y < neckY - 0.005 || Math.abs(x) > 0.09), D.body);
  add('sleeve', () => shell(parts, n(['Skin_UpperArm', 'Skin_Forearm']), 0.017, x => Math.abs(x) < wrist), D.arms);
  if (l.male || l.age === 'child') add('hose', () => shell(parts, n(['Skin_Thigh', 'Skin_Calf']), 0.007), D.legs);
  const boots = (l.garb || []).some(g => g[0] === 'cuff'); if (!boots) for (const left of [true, false]) add('shoe' + left, () => shoe(rig, left), D.feet);
  if (!noble) return;
  add('cuffs', () => shell(parts, n(['Skin_Forearm']), 0.022, x => Math.abs(x) > wrist - 0.045 && Math.abs(x) < wrist + 0.004), C.gold);
  add('collar', () => shell(parts, n(['Skin_Chest']), 0.02, (x, y) => y > neckY - 0.045 && y < neckY + 0.012 && Math.abs(x) < 0.1), C.gold);
  const lord = l.role === 'lord', o = lord ? { len: 0.98, wide: 0.4, open: 104, hem: true, band: 0.036 } : { len: 1.27, wide: 0.47, open: 80, band: 0.036 };
  add('cloak', () => cloak(rig, o), lord ? C.royal : C.cape); add('lining', () => cloak(rig, o, -0.008), lord ? C.fur : C.dark, lord ? 0.75 : 0.8); add('fur', () => fur(rig, o), C.ermine);
  if (lord) {
    add('tunic', () => skirt(rig, { top: rig.restWorldPos[rig.pelvis].y + 0.1, bottom: 0.6, r0: 0.18, r1: 0.275, sides: 48, pleats: 12, depth: 0.05 }), D.body);
    add('chain', () => chain(rig, parts, p), C.gold); add('scabbard', () => scabbard(rig), C.one);
  } else {
    const gown = { top: rig.restWorldPos[rig.pelvis].y + 0.13, bottom: 0.04, r0: 0.158, r1: 0.37, sides: 64, pleats: 16, depth: 0.05 };
    add('gown', () => skirt(rig, gown), D.body); add('hemband', () => skirt(rig, { ...gown, grow: 0.012, from: 0.9 }), C.gold);
    add('veil', () => veil(rig, hat), C.veil); add('circlet', () => circlet(rig, hat), C.gold);
  }
}
