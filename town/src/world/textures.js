// Hand-painted style textures made in code at start-up: layered washes, dry-brush streaks and drawn structure
// (planks, cobbles, slates). Every one tiles. Each is made once and cached.
import * as THREE from '../../vendor/three.module.js';
import { fbm, hash01 } from '../core/rng.js';

const SIZE = 512;
const cache = new Map();

/** Texture repeats per metre for each kind of surface. */
export const UV_SCALE = {
  cobble: 0.4, stone: 0.3, brick: 0.45, plaster: 0.3, timber: 0.6, planks: 0.55, slate: 0.33, tile: 0.33, thatch: 0.4,
  dirt: 0.16, grass: 0.14, cloth: 0.9, metal: 0.8, foliage: 0.5, plain: 0.5,
};

/**
 * A procedural texture by name: plain, plaster, timber, planks, slate, thatch, cobble, stone, brick, dirt,
 * grass, cloth, metal, foliage.
 * @param {string} name
 * @returns {THREE.DataTexture}
 */
export function getTexture(name) {
  let t = cache.get(name);
  if (!t) { t = build(name); cache.set(name, t); }
  return t;
}

function make(name, size, f) {
  const px = new Uint8Array(size * size * 4), c = [0, 0, 0];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      f((x + 0.5) / size, (y + 0.5) / size, c);
      const i = (y * size + x) * 4;
      px[i] = to8(c[0]); px[i + 1] = to8(c[1]); px[i + 2] = to8(c[2]); px[i + 3] = 255;
    }
  const tex = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
  tex.name = name; tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
  return tex;
}
const to8 = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));

// a soft wash plus dry-brush streaks, 0..1 around 0.5
function wash(u, v, seed, streak = 1) {
  return fbm(u, v, 3, 4, seed) * 0.5 + fbm(u, v, 6, 3, seed + 7, 6 * streak) * 0.3 + fbm(u, v, 48, 2, seed + 13) * 0.2;
}
function mix(o, a, b, t) { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; }
function scale(o, s) { o[0] *= s; o[1] *= s; o[2] *= s; }
const sstep = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const line = (d, w) => sstep(0, 1, d / w);
const frac = x => x - Math.floor(x);

function build(name) {
  switch (name) {
    case 'plain':     // neutral painted surface for vertex-coloured props
      return make(name, 256, (u, v, c) => { const k = 0.82 + wash(u, v, 5) * 0.36; c[0] = k; c[1] = k; c[2] = k * 0.98; });
    case 'plaster':
      return make(name, SIZE, (u, v, c) => {
        const w = wash(u, v, 31, 0.3);
        const stain = Math.pow(fbm(u, v, 4, 4, 77, 3), 2.2);        // vertical rain streaks
        const crack = Math.abs(fbm(u, v, 7, 4, 91) - 0.5);
        mix(c, [0.80, 0.74, 0.62], [1.02, 0.98, 0.88], w);
        mix(c, c, [0.56, 0.50, 0.40], stain * 0.55);
        scale(c, 0.9 + 0.1 * line(crack, 0.012));
      });
    case 'timber':
      return make(name, SIZE, (u, v, c) => {
        const grain = fbm(u, v, 3, 4, 5, 14), fine = fbm(u, v, 4, 3, 9, 40);
        mix(c, [0.30, 0.20, 0.13], [0.60, 0.43, 0.28], grain * 0.7 + fine * 0.3);
        const split = Math.abs(fbm(u, v, 2, 3, 15, 10) - 0.5);
        scale(c, 0.75 + 0.25 * line(split, 0.02));
      });
    case 'planks':
      return make(name, SIZE, (u, v, c) => {
        const n = 6, fv = v * n, row = Math.floor(fv), f = fv - row;
        const uu = frac(u + hash01(row, 3, 1));
        const grain = fbm(uu, v, 3, 4, 21 + row, 12), tone = 0.8 + hash01(row, 7, 2) * 0.4;
        mix(c, [0.42, 0.30, 0.19], [0.74, 0.58, 0.39], grain); scale(c, tone);
        const gap = Math.min(f, 1 - f), butt = Math.abs(frac(uu * 2) - 0.5);
        scale(c, 0.45 + 0.55 * line(gap, 0.06)); scale(c, 0.7 + 0.3 * line(0.5 - butt, 0.012));
      });
    case 'slate':
      return make(name, SIZE, (u, v, c) => {
        const rows = 12, cols = 8, fv = v * rows, row = Math.floor(fv), f = fv - row;   // small blue-grey shingles
        const fu = u * cols + (row % 2) * 0.5 + hash01(row, 0, 5) * 0.2, col = Math.floor(fu), g = fu - col;
        const tone = hash01(col % cols, row, 9), w = wash(u, v, 41, 0.2);
        mix(c, [0.30, 0.34, 0.40], [0.50, 0.54, 0.60], tone * 0.5 + w * 0.5);
        if (hash01(col % cols, row, 4) > 0.95) mix(c, c, [0.42, 0.46, 0.34], 0.4);      // moss
        if (hash01(col % cols, row, 6) > 0.97) mix(c, c, [0.50, 0.42, 0.38], 0.4);      // a weathered slate
        scale(c, 0.5 + 0.5 * line(f, 0.16));                                           // shadow under the course above
        scale(c, 0.72 + 0.28 * line(Math.min(g, 1 - g), 0.05));
        scale(c, 1 + 0.12 * (1 - f));
      });
    case 'tile':   // fired roof tiles: round cover tiles in ribs down the slope (u across, v down), pan tiles between
      return make(name, SIZE, (u, v, c) => {
        const cols = 4, rows = 4, fu = u * cols, col = Math.floor(fu), g = fu - col, fv = v * rows, row = Math.floor(fv), f = fv - row;
        const rib = Math.max(0, 1 - Math.abs(g - 0.5) / 0.24), round = Math.sqrt(Math.max(0, 1 - (1 - rib) * (1 - rib)));
        const tone = hash01(col, row, 9), w = wash(u, v, 43, 0.25);
        mix(c, [0.40, 0.41, 0.42], [0.60, 0.59, 0.56], tone * 0.45 + w * 0.55);
        if (hash01(col, row, 4) > 0.86) mix(c, c, [0.46, 0.5, 0.36], 0.4);              // moss
        if (rib > 0) scale(c, 0.8 + 0.42 * round); else scale(c, 0.74 + 0.1 * Math.abs(g - 0.5));   // lit rib, shaded pan
        scale(c, 0.78 + 0.22 * line(f, 0.1));                                          // the lip of each course
      });
    case 'thatch':
      return make(name, SIZE, (u, v, c) => {
        const s = fbm(u, v, 40, 2, 3, 0.08), w = wash(u, v, 55);
        mix(c, [0.50, 0.40, 0.22], [0.86, 0.74, 0.44], s * 0.6 + w * 0.4);
      });
    case 'cobble': return cells(name, 9, 61, [0.50, 0.46, 0.41], [0.74, 0.69, 0.60], [0.34, 0.31, 0.26], 0.6, 0.085);
    case 'stone': return blocks(name, 5, [0.52, 0.50, 0.46], [0.78, 0.74, 0.66], [0.38, 0.36, 0.33]);
    case 'brick': return blocks(name, 10, [0.52, 0.28, 0.20], [0.74, 0.46, 0.33], [0.46, 0.42, 0.36]);
    case 'dirt':
      return make(name, SIZE, (u, v, c) => {
        const w = wash(u, v, 71), p = fbm(u, v, 30, 3, 5);
        mix(c, [0.40, 0.31, 0.21], [0.66, 0.55, 0.39], w); scale(c, 0.88 + 0.24 * p);
      });
    case 'grass':
      return make(name, SIZE, (u, v, c) => {
        const w = wash(u, v, 81), blades = fbm(u, v, 50, 2, 5, 0.25), patch = fbm(u, v, 5, 3, 33);
        mix(c, [0.27, 0.33, 0.17], [0.52, 0.55, 0.29], w * 0.6 + blades * 0.4);
        mix(c, c, [0.58, 0.55, 0.30], sstep(0.5, 0.85, patch) * 0.3);
      });
    case 'cloth':
      return make(name, 256, (u, v, c) => {
        const weave = 0.5 + 0.25 * Math.sin(u * 6.2832 * 48) * Math.sin(v * 6.2832 * 48);
        const k = 0.72 + wash(u, v, 91, 0.5) * 0.3 + weave * 0.08 + fbm(u, v, 3, 3, 12, 0.3) * 0.12;
        c[0] = k; c[1] = k; c[2] = k;
      });
    case 'metal':
      return make(name, 256, (u, v, c) => {
        const k = 0.6 + wash(u, v, 101, 2) * 0.5, pit = fbm(u, v, 40, 2, 7);
        c[0] = k; c[1] = k; c[2] = k * 1.03;
        mix(c, c, [0.45, 0.30, 0.20], sstep(0.62, 0.8, pit) * 0.35);
      });
    case 'foliage':
      return make(name, 256, (u, v, c) => {
        const w = wash(u, v, 111), dab = fbm(u, v, 14, 3, 5);
        mix(c, [0.20, 0.30, 0.13], [0.62, 0.66, 0.26], sstep(0.3, 0.75, dab) * 0.7 + w * 0.3);
      });
  }
  throw new Error('Unknown texture ' + name);
}

// rounded irregular stones (cobbles), with moss in the joints
function cells(name, n, seed, lo, hi, mortar, moss, gapWidth) {
  const mort = [0, 0, 0];
  return make(name, SIZE, (u, v, c) => {
    const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y);
    let d1 = 9, d2 = 9, cx = 0, cy = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = xi + i, gy = yi + j, wx = ((gx % n) + n) % n, wy = ((gy % n) + n) % n;
      const px = gx + 0.15 + 0.7 * hash01(wx, wy, seed), py = gy + 0.15 + 0.7 * hash01(wx, wy, seed + 1);
      const d = (px - x) * (px - x) + (py - y) * (py - y);
      if (d < d1) { d2 = d1; d1 = d; cx = wx; cy = wy; } else if (d < d2) d2 = d;
    }
    const edge = Math.sqrt(d2) - Math.sqrt(d1);
    const tone = hash01(cx, cy, seed + 2), w = wash(u, v, seed + 3);
    mix(c, lo, hi, tone * 0.65 + w * 0.35);
    const dome = Math.min(1, Math.max(0, edge * 2.2));
    scale(c, 0.78 + 0.3 * dome);
    const m = fbm(u, v, 5, 3, seed + 9);
    mix(mort, mortar, [0.30, 0.34, 0.18], sstep(0.45, 0.7, m) * moss);
    mix(c, mort, c, line(edge, gapWidth));
  });
}

// coursed masonry with mossy patches and chipped joints
function blocks(name, rows, lo, hi, mortar) {
  return make(name, SIZE, (u, v, c) => {
    const fv = v * rows, row = Math.floor(fv), f = fv - row;
    const cols = Math.floor(rows / 2) + 1, fu = u * cols + hash01(row, 1, 3), col = Math.floor(fu) % cols, g = fu - Math.floor(fu);
    const tone = hash01(col, row, 7), w = wash(u, v, 131, 0.4);
    mix(c, lo, hi, tone * 0.55 + w * 0.45);
    const moss = fbm(u, v, 4, 4, 55);
    mix(c, c, [0.36, 0.42, 0.24], sstep(0.58, 0.78, moss) * 0.6);
    const gap = Math.min(Math.min(f, 1 - f), Math.min(g, 1 - g) * (rows / cols) * 0.5);
    const chip = fbm(u, v, 24, 2, 77) * 0.05;
    mix(c, mortar, c, line(gap - chip, 0.055));
  });
}
