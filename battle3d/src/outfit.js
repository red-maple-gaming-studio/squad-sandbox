// Dresses one clan unit: tinted clothes from the character pack, the skin an outfit leaves bare, and gear modelled
// here in code (head gear, armour, skirts and robes, weapons, shields, things carried). Everything is registered
// with the town's crowd renderer, so a unit is drawn exactly like a townsman.
import * as THREE from '../../town/vendor/three.module.js';
import { V3 } from '../../town/src/core/umath.js';
import { trs, euler } from '../../town/src/world/meshbuilder.js';
import { rigid, RIG_BONES } from '../../town/src/people/crowd.js';
import { piece } from '../../town/src/people/wardrobe.js';
import { GRIP_R, GRIP_L } from '../../town/src/scenes/puppet.js';

const lin1 = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const lin = (c, k = 1) => [lin1(c[0]) * k, lin1(c[1]) * k, lin1(c[2]) * k];
const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

export const COL = {
  steel: [0.58, 0.6, 0.64], iron: [0.38, 0.38, 0.42], rust: [0.34, 0.25, 0.2], wood: [0.5, 0.38, 0.27], darkwood: [0.3, 0.22, 0.17],
  bamboo: [0.76, 0.64, 0.4], straw: [0.76, 0.66, 0.46], linen: [0.9, 0.86, 0.76], leather: [0.46, 0.31, 0.2], bone: [0.86, 0.82, 0.68],
  black: [0.13, 0.13, 0.14], brass: [0.75, 0.6, 0.3], fur: [0.55, 0.47, 0.38],
};

const HEAD = [0, 0.085, 0.012];   // the middle of the skull, from the head joint

// ---------- head gear: drawn round the head joint ----------
function headGear(m, kind, col, col2) {
  const c = HEAD;
  switch (kind) {
    case 'conical': m.color = col || COL.straw; m.lathe([0, 0.1, 0.012], [[0.32, 0.0], [0.16, 0.1], [0, 0.2]], 14); m.lathe([0, 0.1, 0.012], [[0.16, 0.098], [0.32, -0.002]], 14);
      m.color = mulc(col || COL.straw, 0.75); m.lathe([0, 0.1, 0.012], [[0.322, -0.004], [0.322, 0.006]], 14); break;
    case 'kettle': m.color = col || COL.steel; m.lathe(c, [[0.22, 0.01], [0.13, 0.05], [0.115, 0.11], [0.06, 0.148], [0, 0.158]], 12, 1.1); m.lathe(c, [[0.13, 0.048], [0.22, 0.008]], 12, 1.1); break;
    case 'skull': m.color = col || COL.steel; m.lathe(c, [[0.13, -0.02], [0.133, 0.04], [0.118, 0.1], [0.065, 0.148], [0, 0.162]], 12, 1.12);
      m.color = mulc(col || COL.steel, 0.8); m.box([0, c[1] - 0.02, c[2] + 0.145], [0.03, 0.14, 0.018]); m.lathe(c, [[0.135, 0.02], [0.136, 0.045]], 12, 1.12); break;
    case 'spangen': m.color = col || COL.steel; m.lathe(c, [[0.13, -0.02], [0.13, 0.05], [0.095, 0.13], [0.035, 0.195], [0, 0.21]], 12, 1.12);
      m.color = mulc(col || COL.steel, 0.78); m.box([0, c[1] - 0.02, c[2] + 0.145], [0.03, 0.15, 0.018]); m.lathe(c, [[0.134, 0.02], [0.135, 0.05]], 12, 1.12);
      for (let i = 0; i < 4; i++) { m.pushAt(c, i * 90 + 45); m.box([0.09, 0.1, 0], [0.012, 0.17, 0.02]); m.pop(); } break;
    case 'great': m.color = col || COL.iron; m.lathe(c, [[0.142, -0.15], [0.148, 0.09], [0.11, 0.15], [0, 0.165]], 12, 1.08);
      m.color = [0.03, 0.03, 0.03]; m.box([0, c[1] + 0.02, c[2] + 0.152], [0.2, 0.02, 0.02]); m.color = mulc(col || COL.iron, 1.3); m.box([0, c[1] - 0.03, c[2] + 0.155], [0.02, 0.2, 0.02]); break;
    case 'wrap': m.color = col || COL.linen; m.lathe([c[0], c[1], c[2] - 0.012], [[0.118, 0.0], [0.134, 0.05], [0.124, 0.1], [0.07, 0.136], [0, 0.146]], 10, 1.12);
      m.blob([0.05, c[1] + 0.12, c[2] - 0.08], [0.05, 0.04, 0.05], 3, 0.3, 3, 6); m.box([0.07, c[1] + 0.0, c[2] - 0.15], [0.05, 0.2, 0.014]); break;
    case 'band': m.color = col || [0.7, 0.16, 0.13]; m.lathe([c[0], c[1], c[2] - 0.01], [[0.121, 0.03], [0.124, 0.05], [0.121, 0.075]], 12, 1.13);
      m.box([0.06, c[1] - 0.03, c[2] - 0.15], [0.04, 0.18, 0.012]); m.box([0.02, c[1] - 0.05, c[2] - 0.155], [0.035, 0.22, 0.012]);
      m.color = col2 || [0.1, 0.09, 0.09]; m.blob([0, c[1] + 0.15, c[2] - 0.05], [0.045, 0.05, 0.045], 2, 0.2, 3, 6); break;
    case 'kerchief': m.color = col || COL.linen; m.lathe([c[0], c[1], c[2] - 0.014], [[0.117, -0.03], [0.122, 0.04], [0.104, 0.095], [0.06, 0.124], [0, 0.132]], 10, 1.16);
      m.blob([0, c[1] + 0.07, c[2] - 0.14], [0.06, 0.07, 0.05], 4, 0.3, 3, 6); break;
    case 'knit': m.color = col || [0.5, 0.48, 0.45]; m.lathe(c, [[0.123, -0.005], [0.128, 0.06], [0.112, 0.13], [0.06, 0.172], [0, 0.182]], 10, 1.12);
      m.color = mulc(col || [0.5, 0.48, 0.45], 0.8); m.lathe(c, [[0.13, -0.008], [0.132, 0.03]], 10, 1.12); break;
    case 'cowl': case 'void': m.color = col || COL.black; m.pushAt([c[0], c[1], c[2] - 0.01], -122);
      m.lathe([0, 0, 0], [[0.2, -0.2], [0.17, -0.05], [0.165, 0.08], [0.11, 0.17], [0, 0.2]], 12, 1, 296); m.pop();
      m.lathe([c[0], c[1] - 0.2, c[2] - 0.02], [[0.24, -0.06], [0.2, 0.0]], 12, 0.8);
      if (kind === 'void') { m.color = [0.015, 0.015, 0.02]; m.blob([c[0], c[1] - 0.005, c[2] - 0.005], [0.128, 0.15, 0.13], 1, 0, 5, 9); }
      break;
    case 'longhair': m.color = col || [0.08, 0.08, 0.09]; m.pushAt([c[0], c[1], c[2] - 0.01], -125);
      m.lathe([0, 0, 0], [[0.15, -0.5], [0.135, -0.2], [0.128, 0.0], [0.12, 0.08]], 10, 1, 290); m.pop(); break;
    case 'topknot': m.color = col || [0.1, 0.09, 0.09]; m.blob([0, c[1] + 0.15, c[2] - 0.05], [0.045, 0.05, 0.045], 2, 0.2, 3, 6); break;
  }
}

// ---------- weapons: gripped in the right fist, the shaft runs along z ----------
function weapon(m, kind, o = {}) {
  const wood = o.wood || COL.wood, steel = o.steel || COL.steel;
  switch (kind) {
    case 'sword': m.color = steel; m.box([0, 0, 0.5], [0.012, 0.05, 0.78], 0.5, 1); m.box([0, 0, 0.9], [0.008, 0.03, 0.08], 0.2, 1);
      m.color = o.guard || COL.brass; m.box([0, 0, 0.09], [0.03, 0.2, 0.028]); m.blob([0, 0, -0.1], [0.028, 0.028, 0.028], 1, 0, 3, 6);
      m.color = COL.darkwood; m.rod([0, 0, -0.08], [0, 0, 0.08], 0.018, 6); break;
    case 'dao': m.color = steel; m.box([0, -0.005, 0.42], [0.012, 0.05, 0.62], 0.5, 1); m.box([0, -0.012, 0.76], [0.011, 0.066, 0.2], 0.5, 1); m.box([0, 0.0, 0.89], [0.008, 0.04, 0.08], 0.2, 1);
      m.color = COL.brass; m.lathe([0, 0, 0.1], [[0.04, -0.008], [0.04, 0.008]], 8); m.color = COL.darkwood; m.rod([0, 0, -0.1], [0, 0, 0.1], 0.018, 6);
      m.color = o.tassel || [0.7, 0.16, 0.13]; m.box([0, -0.05, -0.11], [0.02, 0.1, 0.02]); break;
    case 'pike': case 'spear': case 'halberd': {
      const top = kind === 'spear' ? 1.35 : 1.6, butt = kind === 'spear' ? -0.95 : -1.0;
      m.color = wood; m.rod([0, 0, butt], [0, 0, top], 0.017, 6);
      m.color = steel; m.push(trs([0, 0, top], euler(90, 0, 0))); m.lathe([0, 0, 0], [[0.02, 0], [0.032, 0.06], [0, 0.26]], 4, 0.35); m.pop();
      if (o.tassel) { m.color = o.tassel; m.blob([0, 0, top - 0.06], [0.04, 0.04, 0.07], 5, 0.35, 3, 6); }
      if (kind === 'halberd') { m.color = steel; m.box([0, -0.09, top - 0.16], [0.012, 0.15, 0.2], 1, 0.55); m.box([0, 0.07, top - 0.14], [0.012, 0.1, 0.05], 1, 0.3); }
      break;
    }
    case 'axe': m.color = wood; m.rod([0, 0, -0.16], [0, 0, 0.46], 0.017, 6); m.color = steel; m.box([0, -0.075, 0.42], [0.022, 0.16, 0.13], 1, 0.45); break;
    case 'bigaxe': m.color = wood; m.rod([0, 0, -0.2], [0, 0, 0.62], 0.021, 6); m.color = steel; m.box([0, -0.12, 0.54], [0.026, 0.26, 0.24], 1, 0.4); m.color = COL.rust; m.box([0, -0.235, 0.54], [0.028, 0.03, 0.25]); break;
    case 'staff': {
      const top = o.top ?? 0.62;
      m.color = wood; m.rod([0, 0, -1.04], [0, 0, top], 0.017, 6, 0.02);
      if (o.rings) { m.color = mulc(wood, 0.7); for (let z = -0.8; z < top; z += 0.3) m.rod([0, 0, z], [0, 0, z + 0.02], 0.021, 6); }
      if (o.orb) {
        m.color = mulc(wood, 0.8); m.rod([0, 0, top], [0, 0, top + 0.06], 0.03, 6, 0.036);
        m.color = o.orb; m.blob([0, 0, top + 0.13], [0.055, 0.055, 0.085], 7, 0.12, 4, 7);
      } else { m.color = mulc(wood, 0.85); m.blob([0, 0, top + 0.02], [0.026, 0.026, 0.03], 2, 0.1, 3, 6); }
      if (o.tassel) { m.color = o.tassel; m.box([0, -0.07, top - 0.1], [0.022, 0.14, 0.022]); }
      break;
    }
  }
}

// ---------- shields: on the left hand, face along y, long axis along z ----------
function shield(m, kind, o = {}) {
  const y = 0.075, face = o.face || [0.6, 0.45, 0.3], rim = o.rim || COL.iron, back = COL.darkwood;
  if (kind === 'heater') {
    const r = [[-0.24, y, 0.28], [0, y + 0.02, 0.31], [0.24, y, 0.28], [0.23, y, 0.02], [0.13, y, -0.26], [0, y, -0.44], [-0.13, y, -0.26], [-0.23, y, 0.02]];
    const mid = [0, y + 0.045, -0.03], dn = (v, d) => [v[0], v[1] - d, v[2]];
    for (let i = 0; i < r.length; i++) {
      const p0 = r[i], p1 = r[(i + 1) % r.length];
      m.color = i % 2 ? face : mulc(face, 0.9); m.tri(mid, p0, p1); m.color = back; m.tri(dn(mid, 0.045), dn(p1, 0.02), dn(p0, 0.02)); m.color = rim; m.rod(p0, p1, 0.011, 4);
    }
    if (o.mark) { m.color = o.mark; m.blob([0, y + 0.045, -0.02], [0.07, 0.012, 0.12], 3, 0.5, 3, 7); m.blob([0.04, y + 0.04, 0.1], [0.05, 0.01, 0.04], 5, 0.4, 3, 6); }
  } else {
    const R = o.r || 0.34, c = [0, y, 0];
    m.color = face; m.lathe(c, [[R, 0], [R * 0.55, 0.035], [R * 0.22, 0.05], [0, 0.05]], 16);
    m.color = back; m.lathe(c, [[0, -0.01], [R, -0.005]], 16);
    m.color = rim; m.lathe(c, [[R + 0.005, -0.008], [R + 0.005, 0.012], [R - 0.025, 0.014]], 16);
    if (kind === 'wicker') { m.color = mulc(face, 0.72); for (const k of [0.3, 0.5, 0.7, 0.88]) m.lathe(c, [[R * k, 0.052 - k * 0.045], [R * k + 0.012, 0.05 - k * 0.045]], 16); }
    m.color = o.boss || COL.steel; m.lathe(c, [[R * 0.24, 0.045], [R * 0.16, 0.085], [0, 0.1]], 10);
    if (o.mark) { m.color = o.mark; m.pushAt([0, y + 0.03, 0], 20); m.box([0, 0.012, R * 0.55], [0.035, 0.012, R * 0.42]); m.box([0.05, 0.012, R * 0.42], [0.1, 0.012, 0.03]); m.pop(); }
  }
}

/**
 * A skirt, robe or loincloth that swings with the legs: it hangs from the pelvis and each side follows its own thigh
 * (and below the knee, its calf). The colour comes from the instance tint.
 * o: { top, bottom (heights in metres at the rest pose), r0, r1 (radius at the top and at the hem), ragged, open }
 */
// everyone is drawn a little taller and slimmer than the base body, with a smaller head: longer, more elegant figures
const TALL = 1.07, SLIM = 0.93;
function skirt(rig, o) {
  const P = rig.restWorldPos, pel = P[rig.pelvis], leftSign = Math.sign(P[rig.thighL].x) || -1, knee = P[rig.calfL].y;
  const sides = 16, rings = 8, squash = 0.76, n = (rings + 1) * (sides + 1);
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3), sway = new Float32Array(n), idx = new Uint8Array(n * 4), wgt = new Uint8Array(n * 4), index = [];
  let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const hem = []; for (let s = 0; s < sides; s++) hem.push(o.ragged ? rnd() : 0.5); hem.push(hem[0]);
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2, cx = Math.cos(a), sz = Math.sin(a), i = r * (sides + 1) + s;
      const drop = o.ragged ? (hem[s] - 0.5) * o.ragged * t : 0, y = o.top + (o.bottom - o.top) * t + drop * (o.top - o.bottom);
      const rad = (o.r0 + (o.r1 - o.r0) * Math.pow(t, 0.8)) * (1 + (o.ragged ? (hem[s] - 0.5) * 0.08 * t : 0));
      pos[i * 3] = pel.x + cx * rad; pos[i * 3 + 1] = y; pos[i * 3 + 2] = pel.z + 0.01 + sz * rad * squash;
      nrm[i * 3] = cx; nrm[i * 3 + 1] = 0.25; nrm[i * 3 + 2] = sz; sway[i] = Math.pow(t, 1.6);   // the hem swings, the waist does not
      const shade = 1 - 0.2 * t + (s % 2 ? 0.05 : -0.03) * t; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = shade;
      // weights: pelvis at the waist; lower down, each side goes with its leg
      const below = Math.max(0, Math.min(1, (pel.y - y) / (pel.y - o.bottom + 1e-4))), leg = Math.min(0.94, below * 1.15);
      const lw = Math.max(0, Math.min(1, 0.5 + cx * leftSign * 1.3)), rw = 1 - lw;
      const calf = y < knee ? Math.min(0.7, (knee - y) / 0.25) : 0;
      let w;
      if (lw > 0.98 || rw > 0.98) { const L = lw > 0.5; w = [[rig.pelvis, 1 - leg], [L ? rig.thighL : rig.thighR, leg * (1 - calf)], [L ? rig.calfL : rig.calfR, leg * calf]]; }
      else w = [[rig.pelvis, 1 - leg], [rig.thighL, leg * lw], [rig.thighR, leg * rw]];
      let sum = 0; w.forEach((x, k) => { idx[i * 4 + k] = x[0]; const v = Math.round(x[1] * 255); wgt[i * 4 + k] = v; sum += v; });
      wgt[i * 4] += 255 - sum;
      if (r < rings && s < sides && !(o.open && (s === 3 || s === 4) && r > 1)) { index.push(i, i + sides + 2, i + sides + 1, i, i + 1, i + sides + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
  g.setAttribute('boneIndex', new THREE.BufferAttribute(idx, 4)); g.setAttribute('boneWeight', new THREE.BufferAttribute(wgt, 4, true));
  g.setIndex(index);
  return g;
}

const cache = new Map();
const cached = (key, make) => { let g = cache.get(key); if (g === undefined) cache.set(key, g = make()); return g; };

/** The bow and its loose pieces live in the unit's own prop slots, so the scene can aim the bow and draw the string. */
export const BOW = { stave: 0, stringA: 1, stringB: 2, arrow: 3, tip: 0.62, belly: 0.14 };
function bowPieces(col) {
  return {
    stave: cached('bow:' + col, () => rigid(piece(m => {
      m.color = col; const pts = []; for (let i = 0; i <= 8; i++) { const u = i / 8 * 2 - 1; pts.push([0, u * BOW.tip, -BOW.belly * u * u]); }
      for (let i = 0; i < 8; i++) m.rod(pts[i], pts[i + 1], 0.016 - Math.abs(i - 3.5) * 0.002, 5);
      m.color = COL.leather; m.rod([0, -0.07, 0], [0, 0.07, 0], 0.02, 6);
    }), RIG_BONES + BOW.stave)),
    stringA: cached('bow:sa', () => rigid(piece(m => { m.color = [0.9, 0.88, 0.8]; m.rod([0, 0, 0], [0, 0, 1], 0.004, 3); }), RIG_BONES + BOW.stringA)),
    stringB: cached('bow:sb', () => rigid(piece(m => { m.color = [0.9, 0.88, 0.8]; m.rod([0, 0, 0], [0, 0, 1], 0.004, 3); }), RIG_BONES + BOW.stringB)),
    arrow: cached('bow:arrow', () => rigid(piece(m => {
      m.color = COL.bamboo; m.rod([0, 0, 0], [0, 0, 0.74], 0.007, 4); m.color = COL.steel; m.push(trs([0, 0, 0.74], euler(90, 0, 0))); m.lathe([0, 0, 0], [[0.016, 0], [0, 0.06]], 4); m.pop();
      m.color = [0.8, 0.3, 0.3]; m.box([0, 0, 0.06], [0.004, 0.05, 0.1]); m.box([0, 0, 0.06], [0.05, 0.004, 0.1]);
    }), RIG_BONES + BOW.arrow)),
  };
}
/** Something a caster sends: a small bright ball in prop slot 0. */
const orbPiece = () => cached('orb', () => rigid(piece(m => { m.blob([0, 0, 0], [0.07, 0.07, 0.07], 3, 0.15, 4, 7); }), RIG_BONES));
const pouchPiece = () => cached('pouch', () => rigid(piece(m => { m.color = COL.linen; m.blob([0, 0, 0], [0.06, 0.07, 0.06], 5, 0.25, 4, 6); m.color = COL.leather; m.blob([0, 0.07, 0], [0.025, 0.02, 0.025], 5, 0.2, 2, 5); }), RIG_BONES));

/**
 * Dress a unit. `d` is one entry of the roster (see roster.js).
 * @returns what the unit holds, for the animation: { right, left, reachLen }
 */
export function dressUnit(assets, crowd, actor, d) {
  const p = d.female ? 'F_' : 'M_', s = actor.slot, rig = actor.rig, parts = assets.parts, tex = assets.tex, P = b => rig.restWorldPos[b];
  const one = [0, 1, 1], B = d.build || {};
  actor.scale = (B.scale ?? 1) * TALL; actor.stoop = B.stoop ?? 0;

  // clothes: the pack's textures are drained of colour and tinted, so every clan gets exactly its own colours
  const cloth = (part, t, col, k = 2.3, sat = 0.12) => { if (parts[p + part]) crowd.addPart(s, parts[p + part], tex[t], [0, sat, 1], lin(col, k)); };
  const c = d.cloth;
  if (c.body) cloth(c.ranger ? 'Ranger_Body' : 'Peasant_Body', c.ranger ? 'ranger' : 'peasant', c.body);
  if (c.arms) cloth(c.ranger ? 'Ranger_Arms' : 'Peasant_Arms', c.ranger ? 'ranger' : 'peasant', c.arms, 2.3, c.ranger ? 0.5 : 0.12);
  if (c.legs) cloth(c.rangerLegs ? 'Ranger_Legs' : 'Peasant_Legs', c.rangerLegs ? 'ranger' : 'peasant', c.legs);
  if (c.boots) cloth('Ranger_Feet_Boots', 'ranger', c.boots, 2.0, 0.3); else if (c.shoes) cloth('Peasant_Feet', 'peasant', c.shoes, 2.0, 0.3);
  if (c.hood) cloth('Ranger_Head_Hood', 'ranger', c.hood, 2.2);
  if (c.bracer) cloth('Ranger_Arms_Bracer', 'ranger', c.bracer, 2.0, 0.3);
  if (c.belts) cloth('Ranger_Body_Belts', 'ranger', c.belts, 2.0, 0.3);
  if (c.pauldron) cloth(d.female ? 'Ranger_Acc_Pauldrons' : 'Ranger_Acc_Pauldron', 'ranger', c.pauldron, 2.0, 0.2);

  // skin: only what the outfit leaves bare is drawn at all
  const skin = lin(d.skin || [1, 0.95, 0.9]), skinTex = tex[d.female ? 'human_female' : 'human_male'], skinHsv = d.skinHsv || one;
  const bare = name => crowd.addPart(s, parts[p + 'Skin_' + name], skinTex, skinHsv, skin);
  bare('Head'); bare('Chest');
  if (!c.body) bare('Torso');
  if (!c.arms) bare('UpperArm');
  if (!c.arms || (!c.ranger && !d.female)) { bare('Forearm'); bare('Hand'); }
  if (!c.legs) { bare('Thigh'); bare('Calf'); }
  if (!c.boots && !c.shoes) bare('Foot');
  if (!d.noEyes) crowd.addPart(s, parts[p + 'Eyes'], tex.eye_brown, one, d.eyes || [1, 1, 1]);
  const hairTex = tex.hair_1, hair = lin(d.hair || [0.45, 0.4, 0.36]);
  if (!d.noBrows) crowd.addPart(s, parts[p + 'Brows'], hairTex, one, mulc(hair, 0.8));
  const covering = new Set(['kettle', 'skull', 'spangen', 'great', 'wrap', 'kerchief', 'knit', 'cowl', 'void', 'longhair']);
  const covered = !!c.hood || (d.gear || []).some(g => g[0] === 'hat' && covering.has(g[1].kind));
  if (d.hairOn ?? (!covered && !d.bald)) crowd.addPart(s, parts[p + 'Hair'], hairTex, one, hair);

  // build: thicken or slim each bone across its length
  const girth = []; for (let i = 0; i < rig.count; i++) girth.push([1, 1, 1]);
  const G = (bone, f) => { girth[bone] = [f, 1, f]; }, torso = (B.torso ?? 1) * SLIM, belly = B.belly ?? 1, limbs = (B.limbs ?? 1) * SLIM, head = (B.head ?? 1) * 0.93;
  G(rig.pelvis, torso * (1 + (belly - 1) * 0.6)); G(rig.spine1, torso * belly); G(rig.spine2, torso * (1 + (belly - 1) * 0.7)); G(rig.spine3, torso); G(rig.neck, 1 + (torso - 1) * 0.5);
  for (const b of [rig.upArmL, rig.upArmR, rig.loArmL, rig.loArmR, rig.calfL, rig.calfR]) G(b, limbs);
  G(rig.thighL, limbs * (1 + (belly - 1) * 0.3)); G(rig.thighR, limbs * (1 + (belly - 1) * 0.3));
  for (let i = rig.head; i < rig.subtreeEnd[rig.head]; i++) girth[i] = [head, head, head];
  actor.girth = girth;

  const wear = (bone, build, at = P(bone), tint = [1, 1, 1], key = null) => {
    const make = () => rigid(piece(build, trs([at.x, at.y, at.z])), bone);
    crowd.addPart(s, key ? cached(p + key, make) : make(), null, one, tint);
  };
  const to = (from, bone, k) => { const v = P(bone).sub(P(from)); return [v.x * k, v.y * k, v.z * k]; };
  const held = { right: null, left: null, props: {} };

  for (const g of d.gear || []) {
    const [kind, o = {}] = g;
    switch (kind) {
      case 'hat': wear(rig.head, m => headGear(m, o.kind, o.col, o.col2)); break;
      case 'skirt': crowd.addPart(s, cached(`${p}skirt:${JSON.stringify(o)}`, () => skirt(rig, { top: P(rig.pelvis).y + (o.up ?? 0.1), bottom: o.bottom ?? 0.5, r0: o.r0 ?? 0.2, r1: o.r1 ?? 0.3, ragged: o.ragged || 0, open: o.open })), null, one, lin(o.col)); break;
      case 'shorts': for (const L of [true, false]) { const th = L ? rig.thighL : rig.thighR, ca = L ? rig.calfL : rig.calfR; wear(th, m => { m.color = o.col; m.rod(to(th, ca, -0.08), to(th, ca, o.len ?? 0.78), 0.108, 9, 0.098); m.color = mulc(o.col, 0.8); m.rod(to(th, ca, (o.len ?? 0.78) - 0.06), to(th, ca, o.len ?? 0.78), 0.104, 9, 0.104); }); } break;
      case 'wraps': for (const L of [true, false]) { const ca = L ? rig.calfL : rig.calfR, ft = L ? rig.footL : rig.footR; wear(ca, m => { m.color = o.col || COL.linen; m.rod(to(ca, ft, 0.3), to(ca, ft, 0.97), 0.07, 8, 0.055); m.color = mulc(o.col || COL.linen, 0.82); for (const k of [0.45, 0.62, 0.8]) m.rod(to(ca, ft, k), to(ca, ft, k + 0.025), 0.07 - (k - 0.3) * 0.02, 8); }); } break;
      case 'sandals': for (const L of [true, false]) { const ft = L ? rig.footL : rig.footR, bl = L ? rig.ballL : rig.ballR; wear(ft, m => { const t = to(ft, bl, 1); m.color = COL.straw; m.box([t[0] * 0.55, -P(ft).y + 0.012, t[2] * 0.55], [0.1, 0.022, 0.27]); m.color = mulc(COL.straw, 0.75); m.box([t[0] * 0.8, -P(ft).y + 0.06, t[2] * 0.8], [0.105, 0.02, 0.02]); m.rod([0, -0.02, 0.0], [t[0] * 0.8, -P(ft).y + 0.06, t[2] * 0.8], 0.008, 4); }); } break;
      case 'footwraps': for (const L of [true, false]) { const ft = L ? rig.footL : rig.footR, ca = L ? rig.calfL : rig.calfR, bl = L ? rig.ballL : rig.ballR; wear(ca, m => { m.color = o.col || COL.leather; m.rod(to(ca, ft, 0.45), to(ca, ft, 1.0), 0.085, 8, 0.07); }); wear(ft, m => { const t = to(ft, bl, 1); m.color = o.col || COL.leather; m.blob([t[0] * 0.5, -P(ft).y * 0.45, t[2] * 0.5], [0.07, 0.06, 0.15], 3, 0.15, 4, 7); }); } break;
      case 'vest': wear(rig.spine2, m => {
        const a = P(rig.spine2), n = P(rig.neck), ch = [(a.x + n.x) * 0.5 - a.x, (a.y + n.y) * 0.5 - a.y - 0.03, (a.z + n.z) * 0.5 - a.z + 0.01], w = d.female ? 0.92 : 1;
        m.color = o.col; m.blob(ch, [0.185 * w, 0.2, 0.152], 3, 0.03, 6, 12);
        m.color = mulc(o.col, 0.72); for (const k of [-0.11, -0.04, 0.03, 0.1]) m.blob([ch[0], ch[1] + k, ch[2]], [0.188 * w * (1 - Math.abs(k) * 1.4), 0.012, 0.155 * (1 - Math.abs(k) * 1.4)], 3, 0, 2, 12);
        if (o.straps) { m.color = o.straps; m.box([-0.1 * w, ch[1] + 0.17, ch[2]], [0.05, 0.1, 0.24]); m.box([0.1 * w, ch[1] + 0.17, ch[2]], [0.05, 0.1, 0.24]); }
      }); break;
      case 'fur': wear(rig.spine3, m => { const n = to(rig.spine3, rig.neck, 1); m.color = o.col || COL.fur; m.blob([n[0], n[1] - 0.02, n[2] - 0.01], [o.wide ? 0.3 : 0.25, o.wide ? 0.12 : 0.085, 0.19], 11, 0.3, 4, 12); }); break;
      case 'sash': wear(rig.pelvis, m => {
        m.color = o.col; m.lathe([0, 0.06, 0.005], [[0.2, 0.0], [0.205, 0.045], [0.198, 0.09]], 12, 0.78);
        if (!o.plain) { m.blob([-0.1, 0.1, 0.15], [0.05, 0.04, 0.035], 3, 0.25, 3, 6); m.box([-0.12, -0.08, 0.16], [0.05, 0.3, 0.02]); m.box([-0.07, -0.05, 0.165], [0.045, 0.24, 0.02]); }
      }); break;
      case 'quiver': wear(rig.pelvis, m => {
        m.push(trs([0.2, 0.02, -0.08], euler(-28, 0, -6))); m.color = o.col || COL.leather; m.lathe([0, -0.42, 0], [[0.05, 0], [0.06, 0.45]], 8);
        for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.018, z = (i % 2) * 0.02 - 0.01; m.color = COL.bamboo; m.rod([x, 0, z], [x, 0.2, z], 0.006, 3); m.color = o.fletch || [0.75, 0.3, 0.3]; m.box([x, 0.17, z], [0.03, 0.08, 0.004]); }
        m.pop();
      }); break;
      case 'bag': wear(rig.pelvis, m => { const x = o.right ? 0.22 : -0.22; m.color = o.col || COL.leather; m.blob([x, -0.05, 0.02], [0.09, 0.12, 0.13], 5, 0.2, 4, 7); m.color = mulc(o.col || COL.leather, 0.8); m.box([x * 1.05, 0.02, 0.02], [0.1, 0.03, 0.2]);
        if (o.herbs) { m.color = o.herbs; m.blob([x, 0.1, 0.06], [0.06, 0.07, 0.07], 8, 0.4, 3, 6); } }); break;
      case 'basket': wear(rig.spine2, m => {
        m.color = COL.straw; m.lathe([0, -0.12, -0.3], [[0.13, 0], [0.19, 0.42], [0.175, 0.42], [0.12, 0.03], [0, 0.03]], 10, 0.85);
        m.color = [0.36, 0.5, 0.3]; m.blob([-0.05, 0.36, -0.3], [0.13, 0.12, 0.11], 3, 0.45, 4, 7); m.color = [0.58, 0.42, 0.6]; m.blob([0.08, 0.4, -0.3], [0.09, 0.13, 0.09], 6, 0.5, 4, 7);
        m.color = COL.leather; m.box([-0.12, 0.2, -0.05], [0.03, 0.34, 0.3]); m.box([0.12, 0.2, -0.05], [0.03, 0.34, 0.3]);
      }); break;
      case 'coffin': wear(rig.spine3, m => {
        m.push(trs([0.02, 0.2, -0.3], euler(16, 0, 4)));
        m.color = [0.2, 0.18, 0.17]; m.box([0, 0.36, 0], [0.54, 0.42, 0.3], 0.78, 1, true); m.box([0, -0.36, 0], [0.36, 1.02, 0.3], 1.5, 1, true);
        m.color = [0.12, 0.11, 0.11]; m.box([0, 0.0, -0.16], [0.42, 1.3, 0.02]); m.color = COL.iron; m.box([0, 0.15, 0.0], [0.58, 0.05, 0.34]); m.box([0, -0.44, 0.0], [0.48, 0.05, 0.34]);
        m.pop();
        m.color = COL.iron; m.rod([-0.26, 0.2, -0.16], [0.2, -0.22, 0.17], 0.018, 5); m.rod([0.26, 0.2, -0.16], [-0.2, -0.22, 0.17], 0.018, 5);
      }); break;
      case 'weapon': wear(rig.handR, m => weapon(m, o.kind, o), P(rig.handR).add(GRIP_R)); held.right = o.kind; break;
      case 'shield': wear(rig.handL, m => shield(m, o.kind, o), P(rig.handL).add(GRIP_L).add(new V3(0.05, 0, 0))); held.left = 'shield'; break;
      case 'lantern': wear(rig.handL, m => {
        m.color = COL.darkwood; m.rod([0, 0, 0], [0, -0.14, 0], 0.005, 3); m.color = [1.5, 1.25, 0.8]; m.lathe([0, -0.42, 0], [[0.05, 0], [0.085, 0.07], [0.085, 0.21], [0.05, 0.28]], 8);
        m.color = COL.darkwood; m.lathe([0, -0.44, 0], [[0.055, 0], [0.055, 0.03]], 8); m.lathe([0, -0.15, 0], [[0.055, 0], [0.03, 0.02]], 8);
      }, P(rig.handL).add(GRIP_L)); held.left = 'carry'; break;
      case 'box': wear(rig.handL, m => { m.color = COL.darkwood; m.rod([0, 0, 0], [0, -0.08, 0], 0.008, 4); m.color = o.col || COL.wood; m.box([0, -0.2, 0], [0.2, 0.22, 0.3], 1, 1, true); m.color = COL.brass; m.box([0, -0.2, 0.152], [0.05, 0.05, 0.01]); }, P(rig.handL).add(GRIP_L)); held.left = 'carry'; break;
      case 'bow': { const b = bowPieces(o.col || COL.wood); for (const k of ['stave', 'stringA', 'stringB', 'arrow']) crowd.addPart(s, b[k], null); held.left = 'bow'; break; }
      case 'orb': crowd.addPart(s, orbPiece(), null, one, o.col); held.props.orb = o.col; break;
      case 'pouch': crowd.addPart(s, pouchPiece(), null); held.props.pouch = true; break;
    }
  }
  return held;
}
