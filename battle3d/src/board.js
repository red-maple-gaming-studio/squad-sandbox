// The field: a walled drill yard. Two 3x3 squads' tiles face each other across a strip of raked sand; round them are
// paving, plaster walls with tiled caps, a gate, houses behind the walls, weapon racks, drums, braziers, crates and
// trees. Behind it all is the parade ground where the whole roster lines up. Built in code with the town's mesh
// builder, houses, props, textures and painted materials.
import * as THREE from '../../town/vendor/three.module.js';
import { surface } from '../../town/src/render/materials.js';
import { WorldBatches, trs, euler, IDENT } from '../../town/src/world/meshbuilder.js';
import { buildHouse } from '../../town/src/world/houses.js';
import * as Props from '../../town/src/world/props.js';
import { getTexture, UV_SCALE } from '../../town/src/world/textures.js';
import { Rng } from '../../town/src/core/rng.js';

export const CELL = 2.4, FRONT = 2.9, ROSTER_Z = 70, ROSTER_DX = 3.2, ROSTER_DZ = 5;
/** The middle of a tile. side 0 stands at +x and faces -x; col 0 is the front; row 0..2 runs along z. */
export const cellAt = (side, col, row) => ({ x: (side === 0 ? 1 : -1) * (FRONT + CELL * col), z: (row - 1) * CELL });

const GLOW = new THREE.Color(1.25, 0.8, 0.38), FIRE = new THREE.Color(1.6, 0.6, 0.16);
const LOOK = {
  grass: { tex: 'grass', ground: 9 }, road: { tex: 'dirt', ground: 7 }, paving: { tex: 'cobble', ground: 5 }, dirt: { tex: 'dirt', ground: 4 },
  edge: { tex: 'stone', ground: 3 }, tile: { tex: 'stone', ground: 2 }, line: { tex: 'plain', ground: 1 },
  stone: { tex: 'stone' }, brick: { tex: 'brick' }, plaster: { tex: 'plaster' }, timber: { tex: 'timber' }, planks: { tex: 'planks' },
  slate: { tex: 'slate' }, rooftile: { tex: 'tile' }, thatch: { tex: 'thatch' }, cloth: { tex: 'cloth' }, metal: { tex: 'metal' }, foliage: { tex: 'foliage' }, plain: { tex: 'plain' },
  clothsway: { tex: 'cloth', side: THREE.DoubleSide }, pane: { tex: 'leaded', glow: GLOW }, panedark: { tex: 'leaded' }, board: { tex: 'board' }, glow: { tex: 'plain', glow: GLOW }, fire: { tex: 'plain', glow: FIRE, glowDay: 0.6 },
  banner: { tex: 'cloth', side: THREE.DoubleSide },
};
function looks() {
  const cache = new Map();
  return (name, swaying) => {
    const key = name + (swaying ? '~' : ''); let l = cache.get(key);
    if (!l) {
      const d = LOOK[name]; if (!d) throw new Error('No look for batch ' + name);
      const material = surface({ map: getTexture(d.tex), side: d.side ?? (d.ground ? THREE.DoubleSide : THREE.FrontSide), glow: d.glow, glowDay: d.glowDay, sway: swaying ? 0.16 : 0 });
      if (d.ground) { material.polygonOffset = true; material.polygonOffsetFactor = d.ground * 0.5; material.polygonOffsetUnits = d.ground * 2; }
      cache.set(key, l = { material, cast: !d.ground, receive: true });
    }
    return l;
  };
}
const uvOf = name => UV_SCALE[(LOOK[name] || {}).tex] ?? 0.5;
const rect = (b, x0, z0, x1, z1, y) => b.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]);
const VERMILION = [0.86, 0.25, 0.13], PARCHMENT = [0.95, 0.88, 0.72], SLATE_BLUE = [1.0, 0.9, 0.8];
// the yard: side walls at +-YARD_X, the back wall (top of the view) at YARD_BACK, the low front wall at YARD_FRONT
export const YARD_X = 14.4, YARD_BACK = 8.8, YARD_FRONT = -8.4, GATE = 2.1;

/** A plaster wall on a stone foot with a tiled cap, along x (or along z when `alongZ`). */
function wall(w, a, b, at, h, alongZ) {
  const len = Math.abs(b - a), mid = (a + b) / 2, st = w.B('stone'), pl = w.B('plaster'), sl = w.B('slate');
  for (const m of [st, pl, sl]) m.pushAt(alongZ ? [at, 0, mid] : [mid, 0, at], alongZ ? 90 : 0);
  st.color = [0.8, 0.76, 0.68]; st.baseShade = 0.75; st.box([0, 0.2, 0], [len, 0.4, 0.5]); st.baseShade = 1;
  pl.color = PARCHMENT; pl.box([0, 0.4 + (h - 0.4) / 2, 0], [len, h - 0.4, 0.36]);
  sl.color = SLATE_BLUE; sl.gable([0, h, 0], len, 0.5, 0.22, 0.16);
  for (const m of [st, pl, sl]) m.pop();
}
function post(w, x, z, h, r = 0.16) { const t = w.B('plain'); t.color = VERMILION; t.baseShade = 0.8; t.cylinder([x, 0.3, z], r, h - 0.3, 8); t.baseShade = 1; const s = w.B('stone'); s.color = [0.8, 0.76, 0.68]; s.box([x, 0.15, z], [r * 3, 0.3, r * 3]); }
/** The gate in the back wall: vermilion posts, a beam, a small tiled roof, open doors and two lanterns. */
function gate(w, z, lamps) {
  const tb = w.B('timber'), sl = w.B('slate'), pk = w.B('planks'), gl = w.B('glow'), mt = w.B('metal'), pn = w.B('plain');
  for (const sx of [-1, 1]) { post(w, sx * GATE, z, 3.5, 0.2); post(w, sx * (GATE + 1.5), z, 2.6, 0.15); }
  tb.color = [0.5, 0.36, 0.26]; tb.box([0, 3.3, z], [GATE * 2 + 4.2, 0.26, 0.3]); tb.box([0, 2.75, z], [GATE * 2 + 0.3, 0.2, 0.22]);
  pn.color = VERMILION; pn.box([0, 3.02, z - 0.02], [1.7, 0.34, 0.08]); pn.color = [0.95, 0.8, 0.4]; pn.box([0, 3.02, z - 0.07], [1.3, 0.16, 0.02]);
  sl.color = SLATE_BLUE; sl.gable([0, 3.62, z], GATE * 2 + 4.0, 1.5, 0.75, 0.42, 0.1);
  tb.color = [0.42, 0.3, 0.22]; tb.rod([-GATE - 2.4, 4.37, z], [GATE + 2.4, 4.37, z], 0.09, 6);
  // the doors stand open, swung back into the lane behind
  for (const sx of [-1, 1]) {
    pk.pushAt([sx * (GATE - 0.15), 0, z + 0.1], sx * 72); pk.color = [0.55, 0.3, 0.2]; pk.box([0, 1.35, 0.95], [0.1, 2.5, 1.9]);
    pk.color = [0.4, 0.22, 0.15]; for (const y of [0.5, 1.4, 2.3]) pk.box([sx * -0.07, y, 0.95], [0.04, 0.14, 1.9]); pk.pop();
    const lx = sx * (GATE + 0.75), ly = 2.55, lz = z - 0.35;
    mt.color = [0.25, 0.22, 0.2]; mt.rod([lx, 3.2, z], [lx, 3.2, lz], 0.025, 5); mt.rod([lx, 3.2, lz], [lx, ly + 0.3, lz], 0.012, 4);
    pn.color = VERMILION; pn.lathe([lx, ly + 0.26, lz], [[0.05, 0], [0.11, -0.03], [0.05, -0.05]], 8); pn.lathe([lx, ly - 0.24, lz], [[0.05, 0], [0.1, 0.03], [0.05, 0.05]], 8);
    gl.color = [1, 0.62, 0.3]; gl.lathe([lx, ly - 0.2, lz], [[0.07, 0], [0.15, 0.12], [0.17, 0.22], [0.15, 0.32], [0.07, 0.44]], 9);
    lamps.push({ x: lx, y: ly, z: lz - 0.3, color: 0xffb060, range: 9, kind: 'lantern', power: 1.1 });
  }
}
function brazier(w, x, z, lamps) {
  const mt = w.B('metal'), fire = w.B('fire'), tb = w.B('timber');
  mt.color = [0.24, 0.22, 0.22]; for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; mt.rod([x + Math.sin(a) * 0.34, 0, z + Math.cos(a) * 0.34], [x - Math.sin(a) * 0.08, 0.95, z - Math.cos(a) * 0.08], 0.03, 5); }
  mt.lathe([x, 0.86, z], [[0.1, 0], [0.3, 0.12], [0.36, 0.26], [0.33, 0.28]], 10);
  tb.color = [0.22, 0.16, 0.13]; tb.blob([x, 1.1, z], [0.26, 0.08, 0.26], 5, 0.4, 3, 7);
  fire.color = [1, 0.72, 0.36]; fire.blob([x, 1.28, z], [0.17, 0.24, 0.17], 3, 0.35, 4, 7); fire.color = [1, 0.9, 0.6]; fire.blob([x + 0.03, 1.24, z], [0.09, 0.15, 0.09], 8, 0.3, 3, 6);
  lamps.push({ x, y: 1.7, z, color: 0xff8a32, range: 11, hearth: true, kind: 'brazier', power: 1.5 });
}
function torch(w, x, z, lamps) {
  const timber = w.B('timber'), fire = w.B('fire'), mt = w.B('metal');
  timber.color = [0.5, 0.4, 0.32]; timber.rod([x, 0, z], [x, 1.5, z], 0.05, 6); mt.color = [0.3, 0.28, 0.28]; mt.lathe([x, 1.5, z], [[0.06, 0], [0.15, 0.12], [0.13, 0.14]], 8);
  fire.color = [1, 0.75, 0.4]; fire.blob([x, 1.72, z], [0.09, 0.14, 0.09], 3, 0.3, 4, 6);
  lamps.push({ x, y: 1.9, z, color: 0xff9038, range: 9, hearth: true, kind: 'torch' });
}
/** Spears and halberds leaning in a timber rack, with vermilion tassels. */
function rack(w, x, z, rng, n = 6) {
  const tb = w.B('timber'), mt = w.B('metal'), pn = w.B('plain'), half = n * 0.17;
  tb.color = [0.46, 0.34, 0.25]; for (const sx of [-1, 1]) { tb.box([x + sx * half, 0.75, z], [0.09, 1.5, 0.09]); tb.box([x + sx * half, 0.05, z - 0.2], [0.12, 0.1, 0.7]); }
  tb.box([x, 1.42, z - 0.05], [half * 2 + 0.2, 0.08, 0.08]); tb.box([x, 0.5, z - 0.22], [half * 2 + 0.2, 0.08, 0.08]);
  for (let i = 0; i < n; i++) {
    const px = x - half + 0.17 + i * 0.34 + rng.signed * 0.03, h = rng.range(2.3, 2.9), a = [px, 0.06, z - 0.5], b = [px + rng.signed * 0.04, h, z - 0.02];
    tb.color = [0.62, 0.5, 0.36]; tb.rod(a, b, 0.022, 5);
    mt.color = [0.7, 0.72, 0.76]; if (i % 3 === 1) { mt.box([b[0] + 0.07, h - 0.16, b[2]], [0.16, 0.2, 0.015], 0.5, 1); mt.rod(b, [b[0], h + 0.22, b[2]], 0.014, 4, 0.002); } else mt.rod(b, [b[0], h + 0.3, b[2] + 0.005], 0.03, 4, 0.002);
    pn.color = VERMILION; pn.blob([b[0], h - 0.08, b[2] - 0.01], [0.045, 0.09, 0.045], i, 0.3, 3, 5);
  }
}
/** A war drum on a timber stand, its skin toward the yard. */
function drum(w, x, z, yaw) {
  const tb = w.B('timber'), pn = w.B('plain'), cl = w.B('cloth'), mt = w.B('metal');
  for (const m of [tb, pn, cl, mt]) m.pushAt([x, 0, z], yaw);
  tb.color = [0.44, 0.32, 0.24]; for (const sx of [-1, 1]) { tb.beam([sx * 0.5, 0, -0.45], [sx * 0.5, 1.25, 0.12], 0.08, 0.08); tb.beam([sx * 0.5, 0, 0.45], [sx * 0.5, 1.25, -0.12], 0.08, 0.08); } tb.box([0, 0.25, 0], [1.0, 0.07, 0.07]);
  pn.pushRot([0, 1.3, -0.42], euler(90, 0, 0)); pn.color = VERMILION; pn.baseShade = 0.8; pn.lathe([0, 0, 0], [[0.5, 0], [0.6, 0.25], [0.62, 0.42], [0.6, 0.59], [0.5, 0.84]], 14); pn.baseShade = 1; pn.pop();
  cl.pushRot([0, 1.3, -0.42], euler(90, 0, 0)); cl.color = [0.93, 0.86, 0.68]; cl.lathe([0, 0, 0], [[0.001, 0.845], [0.5, 0.84]], 14); cl.lathe([0, 0, 0], [[0.5, 0], [0.001, -0.005]], 14); cl.pop();
  mt.pushRot([0, 1.3, -0.42], euler(90, 0, 0)); mt.color = [0.75, 0.6, 0.3]; for (const y of [0.06, 0.78]) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; mt.blob([Math.sin(a) * 0.53, y, Math.cos(a) * 0.53], [0.025, 0.025, 0.025], i, 0, 2, 4); } mt.pop();
  for (const m of [tb, pn, cl, mt]) m.pop();
}
/** A straw man on a post, for sword practice. */
function dummy(w, x, z, yaw, seed) {
  const tb = w.B('timber'), th = w.B('thatch'), cl = w.B('cloth');
  for (const m of [tb, th, cl]) m.pushAt([x, 0, z], yaw);
  tb.color = [0.5, 0.38, 0.28]; tb.cylinder([0, 0, 0], 0.07, 1.75, 6); tb.rod([-0.62, 1.38, 0], [0.62, 1.38, 0], 0.04, 5); tb.box([0, 0.05, 0], [0.7, 0.1, 0.12]); tb.box([0, 0.05, 0], [0.12, 0.1, 0.7]);
  th.color = [1.05, 0.95, 0.7]; th.blob([0, 1.1, 0], [0.24, 0.42, 0.2], seed, 0.16, 5, 8); th.blob([0, 1.72, 0], [0.16, 0.18, 0.16], seed + 3, 0.14, 4, 7);
  for (const sx of [-1, 1]) th.blob([sx * 0.42, 1.38, 0], [0.24, 0.09, 0.09], seed + sx, 0.2, 3, 6);
  cl.color = VERMILION; cl.lathe([0, 1.5, 0], [[0.12, 0], [0.13, 0.06]], 8); cl.color = [0.6, 0.5, 0.36]; cl.lathe([0, 0.86, 0], [[0.23, 0], [0.24, 0.08]], 8);
  for (const m of [tb, th, cl]) m.pop();
}

export function buildBoard() {
  const group = new THREE.Group(); group.name = 'field';
  const w = new WorldBatches(uvOf), rng = new Rng(4181), lamps = [];
  // dry grass far out, and trodden earth round the walls
  const grass = w.B('grass'); grass.color = [1.12, 0.98, 0.66]; grass.washAmp = 0.22; grass.washFreq = 0.07;
  for (let x = -100; x < 100; x += 10) for (let z = -70; z < 130; z += 10) rect(grass, x, z, x + 10, z + 10, 0);
  const road = w.B('road'); road.color = [1.0, 0.9, 0.74]; road.washAmp = 0.22; road.washFreq = 0.12;
  for (let x = -36; x < 36; x += 6) for (let z = -24; z < 30; z += 6) rect(road, x, z, x + 6, z + 6, 0.01);
  // the yard's paving: big flags, each a slightly different wash of ochre and grey
  const pave = w.B('paving'); pave.washAmp = 0.18; pave.washFreq = 0.35;
  for (let x = -YARD_X; x < YARD_X - 0.01; x += 2.4) for (let z = YARD_FRONT; z < YARD_BACK - 0.01; z += 2.15) {
    const k = 0.9 + rng.value * 0.2, warm = rng.value; pave.color = [1.3 * k, (1.1 + warm * 0.05) * k, (0.76 + (1 - warm) * 0.1) * k];
    rect(pave, x + 0.03, z + 0.03, Math.min(YARD_X, x + 2.4) - 0.03, Math.min(YARD_BACK, z + 2.15) - 0.03, 0.02);
  }
  // raked sand between and under the squads, and the parade ground
  const dirt = w.B('dirt'); dirt.color = [1.16, 1.06, 0.84]; dirt.washAmp = 0.16; dirt.washFreq = 0.3;
  const patch = (cx, cz, rx, rz, seed, n = 28) => { for (let i = 0; i < n; i++) { const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832, k0 = 0.9 + 0.16 * ((Math.sin(i * 12.9898 + seed) * 43758.5453) % 1 + 1) % 1, k1 = 0.9 + 0.16 * ((Math.sin(((i + 1) % n) * 12.9898 + seed) * 43758.5453) % 1 + 1) % 1;
    dirt.tri([cx, 0.03, cz], [cx + Math.sin(a0) * rx * k0, 0.03, cz + Math.cos(a0) * rz * k0], [cx + Math.sin(a1) * rx * k1, 0.03, cz + Math.cos(a1) * rz * k1]); } };
  patch(0, 0, 11.6, 5.6, 1); patch(0, ROSTER_Z, 19, 19, 5, 36);
  // the tiles, and a painted vermilion line round each squad's nine
  const tile = w.B('tile'), edge = w.B('edge'), line = w.B('line'); tile.washAmp = 0.16; tile.washFreq = 0.6;
  for (let side = 0; side < 2; side++) {
    for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) {
      const c = cellAt(side, col, row), h = CELL / 2 - 0.07, shade = 0.92 + ((col + row) % 2) * 0.1;
      edge.color = [0.5, 0.46, 0.4]; rect(edge, c.x - h - 0.05, c.z - h - 0.05, c.x + h + 0.05, c.z + h + 0.05, 0.045);
      tile.color = [1.16 * shade, 1.06 * shade, 0.84 * shade]; rect(tile, c.x - h, c.z - h, c.x + h, c.z + h, 0.06);
    }
    const sx = side === 0 ? 1 : -1, x0 = sx * (FRONT - CELL / 2 - 0.16), x1 = sx * (FRONT + CELL * 2.5 + 0.16), z0 = -CELL * 1.5 - 0.16, z1 = CELL * 1.5 + 0.16, t = 0.09;
    line.color = VERMILION;
    rect(line, Math.min(x0, x1) - t, z0 - t, Math.max(x0, x1) + t, z0, 0.04); rect(line, Math.min(x0, x1) - t, z1, Math.max(x0, x1) + t, z1 + t, 0.04);
    rect(line, x0 - t / 2, z0, x0 + t / 2, z1, 0.04); rect(line, x1 - t / 2, z0, x1 + t / 2, z1, 0.04);
  }

  // walls: high at the back and sides, low at the front so nothing hides the boards
  wall(w, -YARD_X, -GATE - 1.5, YARD_BACK, 1.9); wall(w, GATE + 1.5, YARD_X, YARD_BACK, 1.9);
  wall(w, YARD_FRONT, YARD_BACK, YARD_X, 1.9, true); wall(w, YARD_FRONT, YARD_BACK, -YARD_X, 1.9, true);
  wall(w, -YARD_X, -3.2, YARD_FRONT, 0.95); wall(w, 3.2, YARD_X, YARD_FRONT, 0.95);
  for (const sx of [-1, 1]) { post(w, sx * YARD_X, YARD_BACK, 2.3, 0.2); post(w, sx * YARD_X, YARD_FRONT, 1.5, 0.2); post(w, sx * 3.2, YARD_FRONT, 1.35, 0.16); }
  gate(w, YARD_BACK, lamps);

  // houses behind the walls, cut off by the edges of the view
  const feat = { chimneys: [], steam: [], hearths: [], lamp(p, range = 7) { lamps.push({ x: p[0], y: p[1], z: p[2], color: 0xffc061, range, kind: 'door', far: true }); }, poi() {} };
  const houses = [
    { seed: 11, pos: [-10.6, 15.2], yawDeg: 180, w: 10.5, d: 7.5, storeys: 2, kind: 'house' }, { seed: 23, pos: [10.2, 15.6], yawDeg: 180, w: 11.5, d: 8, storeys: 2, kind: 'inn' },
    { seed: 31, pos: [21.2, 2.6], yawDeg: 270, w: 10, d: 8, storeys: 2, kind: 'house' }, { seed: 47, pos: [20.8, -9.5], yawDeg: 270, w: 8, d: 7, storeys: 1, kind: 'stable' },
    { seed: 53, pos: [-21.2, 1.2], yawDeg: 90, w: 11, d: 8, storeys: 2, kind: 'shop' }, { seed: 61, pos: [-20.6, -10.8], yawDeg: 90, w: 7.5, d: 7, storeys: 1, kind: 'house' },
    { seed: 71, pos: [-23, 14.5], yawDeg: 135, w: 8, d: 7, storeys: 2, kind: 'house' }, { seed: 83, pos: [23.5, 15], yawDeg: 225, w: 8, d: 7, storeys: 1, kind: 'house' },
    { seed: 97, pos: [0.5, 27], yawDeg: 180, w: 12, d: 8, storeys: 2, kind: 'house' },
  ];
  for (const h of houses) buildHouse(w, h, feat);
  w.place(IDENT);

  // light: braziers at the corners of the sand, torches at the middle, lanterns on the gate
  for (const [x, z] of [[-10.4, -5.0], [10.4, -5.0], [-10.4, 5.0], [10.4, 5.0]]) brazier(w, x, z, lamps);
  torch(w, 0, -5.9, lamps); torch(w, 0, 5.9, lamps);
  // the yard's furniture
  rack(w, 7.6, YARD_BACK - 0.3, rng, 7); rack(w, -7.2, YARD_BACK - 0.3, rng, 6); rack(w, -11.4, YARD_BACK - 0.3, rng, 4);
  drum(w, 12.9, 0, 90); drum(w, -12.9, 0, -90);
  dummy(w, 11.2, 7.2, 200, 3); dummy(w, 12.6, 5.4, 235, 9); dummy(w, -12.7, -6.2, 40, 14);
  Props.crate(w, [-12.9, 0, 7.4], 0.8, 8); Props.crate(w, [-13.1, 0, 6.2], 0.65, -14); Props.crate(w, [-12.9, 0.8, 7.5], 0.55, 30); Props.barrel(w, [-11.9, 0, 6.4], 1); Props.barrel(w, [-13.3, 0, 5.2], 0.9);
  Props.sack(w, [-12.0, 0, 7.6], 1, 4); Props.sack(w, [-11.3, 0, 7.5], 0.9, 6);
  Props.barrel(w, [13.2, 0, -7.2], 1); Props.barrel(w, [12.4, 0, -7.5], 0.9); Props.crate(w, [13.1, 0, -5.9], 0.7, 12); Props.sack(w, [11.6, 0, -7.6], 1, 2, [0.7, 0.6, 0.42]);
  Props.bench(w, [6.4, 0, YARD_FRONT + 0.75], 0, 2.4); Props.bench(w, [-6.8, 0, YARD_FRONT + 0.75], 0, 2.4); Props.bench(w, [3.9, 0, YARD_BACK - 0.7], 0, 1.8);
  Props.firewood(w, [-4.4, 0, YARD_BACK - 0.55], 0, rng, 3, 1.6);
  // the lane outside the front wall
  Props.cart(w, [8.6, 0, -11.6], 78, rng, 3); Props.cart(w, [-17.5, 0, -4.5], 168, rng, 4, false); Props.barrel(w, [-5.2, 0, -10.2], 1, true, 40); Props.well(w, [-9.5, 0, -13]);
  // trees: one inside the sun-side corner, so its leaves dapple the paving, and more round the outside
  Props.tree(w, [12.4, 0, 7.0], rng, 1.05, 0); Props.tree(w, [-13.2, 0, -12.5], rng, 1.2, 1); Props.tree(w, [16.5, 0, -13.5], rng, 1.15, 0); Props.tree(w, [-16.6, 0, 9.4], rng, 1.1, 2);
  Props.tree(w, [16.8, 0, 9.8], rng, 1.0, 0); Props.tree(w, [-1.5, 0, -19.5], rng, 1.1, 0); Props.tree(w, [-4.5, 0, 19], rng, 1.1, 1); Props.tree(w, [5, 0, 21], rng, 1.0, 0);
  for (let i = 0; i < 26; i++) { const a = rng.range(0, 6.2832), r = rng.range(28, 44); Props.tree(w, [Math.sin(a) * r * 1.2, 0, Math.cos(a) * r * 0.85 + 2], rng, rng.range(0.9, 1.3), rng.int(0, 3)); }
  for (const [x, z] of [[-14.9, -6], [15, 4.5], [-3, -9.3], [12, -9.4], [-15.2, 5], [4.5, 10.2], [-6, 10.4]]) Props.bush(w, [x, 0, z], rng, rng.range(0.7, 1));
  // small leaf clumps high in the corner tree: the light through them falls in spots
  const fol = w.B('foliage'); fol.baseShade = 0.62;
  for (let i = 0; i < 26; i++) { fol.color = rng.jitter([0.95, 1.0, 0.78], 0.08); fol.sway = [0, rng.value]; fol.blob([12.4 + rng.signed * 2.6, rng.range(3.6, 6.2), 7.0 + rng.signed * 2.6], [rng.range(0.25, 0.5), rng.range(0.2, 0.35), rng.range(0.25, 0.5)], i, 0.3, 3, 6, 0.5); }
  fol.sway = [0, 0]; fol.baseShade = 1;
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
    const material = surface({ map: getTexture('cloth'), side: THREE.DoubleSide, sway: 0.3 });
    b.commit(g, (name, sw) => (name === 'banner' ? { material, cast: true, receive: true } : look(name, sw)));
    group.add(g);
    return { setColor(col) { material.color.setRGB(col[0], col[1], col[2], THREE.SRGBColorSpace); } };
  });
  return { group, lamps, banners };
}
export { trs, euler };
