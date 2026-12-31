// The field: a meadow with two 3x3 squads' tiles facing each other across a strip of trodden earth, a banner for
// each side, torches for dusk, and a parade ground behind it where the whole roster lines up. Built in code with
// the town's mesh builder, textures and painted materials.
import * as THREE from '../../town/vendor/three.module.js';
import { surface } from '../../town/src/render/materials.js';
import { WorldBatches, trs, euler } from '../../town/src/world/meshbuilder.js';
import { getTexture, UV_SCALE } from '../../town/src/world/textures.js';
import { Rng } from '../../town/src/core/rng.js';

export const CELL = 2.4, FRONT = 2.9, ROSTER_Z = 70, ROSTER_DX = 3.2, ROSTER_DZ = 5;
/** The middle of a tile. side 0 stands at +x and faces -x; col 0 is the front; row 0..2 runs along z. */
export const cellAt = (side, col, row) => ({ x: (side === 0 ? 1 : -1) * (FRONT + CELL * col), z: (row - 1) * CELL });

const LOOK = {
  grass: { tex: 'grass', ground: 8 }, dirt: { tex: 'dirt', ground: 5 }, tile: { tex: 'stone', ground: 2 }, edge: { tex: 'stone', ground: 1 },
  stone: { tex: 'stone' }, timber: { tex: 'timber' }, foliage: { tex: 'foliage' }, plain: { tex: 'plain' }, fire: { tex: 'plain', glow: new THREE.Color(1.5, 0.55, 0.15), glowDay: 0.6 },
  banner: { tex: 'cloth', side: THREE.DoubleSide },
};
function looks() {
  const cache = new Map();
  return (name, swaying) => {
    const key = name + (swaying ? '~' : ''); let l = cache.get(key);
    if (!l) {
      const d = LOOK[name], material = surface({ map: getTexture(d.tex), side: d.side ?? (d.ground ? THREE.DoubleSide : THREE.FrontSide), glow: d.glow, glowDay: d.glowDay, sway: swaying ? 0.14 : 0 });
      if (d.ground) { material.polygonOffset = true; material.polygonOffsetFactor = d.ground * 0.5; material.polygonOffsetUnits = d.ground * 2; }
      cache.set(key, l = { material, cast: !d.ground, receive: true });
    }
    return l;
  };
}
const uvOf = name => UV_SCALE[(LOOK[name] || {}).tex] ?? 0.5;
const rect = (b, x0, z0, x1, z1, y) => b.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]);

export function buildBoard() {
  const group = new THREE.Group(); group.name = 'field';
  const w = new WorldBatches(uvOf), rng = new Rng(4181), lamps = [];
  // meadow, cut fine enough for the painted mottling to show
  const grass = w.B('grass'); grass.color = [0.96, 1, 0.9]; grass.washAmp = 0.22; grass.washFreq = 0.07;
  for (let x = -90; x < 90; x += 10) for (let z = -70; z < 130; z += 10) rect(grass, x, z, x + 10, z + 10, 0);
  // trodden earth between and under the squads, and the parade ground
  const dirt = w.B('dirt'); dirt.color = [1.02, 0.98, 0.9]; dirt.washAmp = 0.2; dirt.washFreq = 0.3;
  const patch = (cx, cz, rx, rz, seed, n = 28) => { for (let i = 0; i < n; i++) { const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832, k0 = 0.86 + 0.28 * ((Math.sin(i * 12.9898 + seed) * 43758.5453) % 1 + 1) % 1, k1 = 0.86 + 0.28 * ((Math.sin(((i + 1) % n) * 12.9898 + seed) * 43758.5453) % 1 + 1) % 1;
    dirt.tri([cx, 0.02, cz], [cx + Math.sin(a0) * rx * k0, 0.02, cz + Math.cos(a0) * rz * k0], [cx + Math.sin(a1) * rx * k1, 0.02, cz + Math.cos(a1) * rz * k1]); } };
  patch(0, 0, 12.5, 6.4, 1); patch(0, ROSTER_Z, 19, 19, 5, 36);
  // the tiles
  const tile = w.B('tile'), edge = w.B('edge'); tile.washAmp = 0.16; tile.washFreq = 0.6;
  for (let side = 0; side < 2; side++) for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) {
    const c = cellAt(side, col, row), h = CELL / 2 - 0.07, shade = 0.9 + ((col + row) % 2) * 0.12;
    edge.color = [0.42, 0.4, 0.37]; rect(edge, c.x - h - 0.05, c.z - h - 0.05, c.x + h + 0.05, c.z + h + 0.05, 0.035);
    tile.color = [0.86 * shade, 0.82 * shade, 0.72 * shade]; rect(tile, c.x - h, c.z - h, c.x + h, c.z + h, 0.05);
  }
  // torches at the corners
  const timber = w.B('timber'), fire = w.B('fire'), stone = w.B('stone');
  for (const [x, z] of [[-9.6, -4.6], [9.6, -4.6], [-9.6, 4.6], [9.6, 4.6], [0, -5.6], [0, 5.6]]) {
    timber.color = [0.5, 0.4, 0.32]; timber.rod([x, 0, z], [x, 1.5, z], 0.05, 6); stone.color = [0.4, 0.4, 0.42]; stone.lathe([x, 1.5, z], [[0.06, 0], [0.15, 0.12], [0.13, 0.14]], 8);
    fire.color = [1, 0.75, 0.4]; fire.blob([x, 1.72, z], [0.09, 0.14, 0.09], 3, 0.3, 4, 6);
    lamps.push({ x, y: 1.9, z, color: 0xff9038, range: 9, hearth: true, kind: 'torch' });
  }
  // rocks, bushes and trees round the edge, to give the meadow a rim
  const foliage = w.B('foliage');
  for (let i = 0; i < 46; i++) {
    const a = rng.range(0, 6.2832), r = rng.range(17, 40), x = Math.sin(a) * r * 1.25, z = Math.cos(a) * r * 0.8 - 2;
    if (z > 14 && Math.abs(x) < 24) continue;
    const kind = rng.int(0, 5);
    if (kind === 0) { stone.color = [0.6, 0.58, 0.54]; stone.blob([x, 0.15, z], [rng.range(0.4, 0.9), rng.range(0.25, 0.5), rng.range(0.4, 0.8)], i, 0.25, 4, 7); }
    else if (kind < 3) { foliage.color = [0.8 + rng.value * 0.3, 1, 0.75]; foliage.blob([x, 0.45, z], [rng.range(0.7, 1.2), rng.range(0.5, 0.8), rng.range(0.7, 1.1)], i, 0.3, 4, 8, 0.6); }
    else {
      const h = rng.range(2.6, 4.2);
      timber.color = [0.46, 0.36, 0.28]; timber.rod([x, 0, z], [x + rng.signed * 0.2, h, z + rng.signed * 0.2], 0.2, 7, 0.1);
      foliage.color = [0.75 + rng.value * 0.35, 1, 0.7];
      for (let k = 0; k < 4; k++) foliage.blob([x + rng.signed * 0.9, h + rng.range(-0.2, 1.0), z + rng.signed * 0.9], [rng.range(1.1, 1.7), rng.range(0.9, 1.3), rng.range(1.1, 1.7)], i * 7 + k, 0.3, 5, 8, 1);
    }
  }
  // tufts and flowers in the grass
  for (let i = 0; i < 160; i++) {
    const x = rng.range(-34, 34), z = rng.range(-24, 30);
    if (Math.abs(x) < 13 && Math.abs(z) < 7) continue;
    foliage.color = rng.chance(0.2) ? [1.5, 1.4, 0.8] : [0.9, 1.05, 0.7]; foliage.blob([x, 0.08, z], [rng.range(0.12, 0.3), 0.1, rng.range(0.12, 0.3)], i, 0.4, 3, 5, 0.4);
  }
  const look = looks(); w.commit(group, look);

  // a banner behind each squad, in its clan's colour
  const banners = [0, 1].map(side => {
    const g = new THREE.Group(), b = new WorldBatches(uvOf), sx = side === 0 ? 1 : -1, x = sx * 11.6;
    const t = b.B('timber'), c = b.B('banner');
    for (const z of [-2.6, 2.6]) {
      t.color = [0.42, 0.33, 0.26]; t.rod([x, 0, z], [x, 4.4, z], 0.055, 6); t.rod([x - sx * 0.05, 4.25, z - 0.62], [x - sx * 0.05, 4.25, z + 0.62], 0.03, 5);
      c.color = [1, 1, 1]; c.cloth([x - sx * 0.06, 4.22, z - 0.56], [x - sx * 0.06, 4.22, z + 0.56], 2.3, 1, 5);
      c.color = [1.35, 1.25, 1.0]; c.cloth([x - sx * 0.08, 3.5, z - 0.3], [x - sx * 0.08, 3.5, z + 0.3], 0.62, 1, 3);
    }
    const material = surface({ map: getTexture('cloth'), side: THREE.DoubleSide, sway: 0.14 });
    b.commit(g, (name, sw) => (name === 'banner' ? { material, cast: true, receive: true } : look(name, sw)));
    group.add(g);
    return { setColor(col) { material.color.setRGB(col[0], col[1], col[2], THREE.SRGBColorSpace); } };
  });
  return { group, lamps, banners };
}
export { trs, euler };
