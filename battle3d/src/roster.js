// The 35 Tier 1 units: seven for each of the five clans, described from the clan paintings in assets/clans.
// Each entry says how the body is built and dressed (outfit.js reads it), which kit it fights with (attacks.js) and,
// for a Rider, what it rides (horse.js).
import { COL } from './outfit.js';

export const CLANS = [
  { id: 'ly', name: 'Ly Dragon', banner: [0.25, 0.4, 0.62] },
  { id: 'red', name: 'Red Dragon', banner: [0.7, 0.17, 0.14] },
  { id: 'frost', name: 'Frost Dragon', banner: [0.55, 0.7, 0.82] },
  { id: 'jade', name: 'Jade Dragon', banner: [0.36, 0.6, 0.46] },
  { id: 'black', name: 'Black Dragon', banner: [0.16, 0.15, 0.17] },
];
export const ROLES = ['fighter', 'pikeman', 'axeman', 'bowman', 'rider', 'novice', 'medic'];

const hat = (kind, col, col2) => ['hat', { kind, col, col2 }];
const W = (kind, o = {}) => ['weapon', { kind, ...o }];
const S = (kind, o = {}) => ['shield', { kind, ...o }];
const skirt = (col, bottom, o = {}) => ['skirt', { col, bottom, ...o }];
const young = { scale: 0.96, head: 1.05, torso: 0.97, limbs: 0.96 };

// ---------- Ly Dragon: Vietnamese villagers; undyed linen, indigo, wicker and bamboo ----------
const LY = { linen: [0.9, 0.87, 0.78], indigo: [0.27, 0.4, 0.6], brown: [0.55, 0.42, 0.32], skin: [1.0, 0.84, 0.68], hair: [0.12, 0.1, 0.1], red: [0.72, 0.17, 0.14] };
const lyBase = (o) => ({ skin: LY.skin, hair: LY.hair, build: young, walk: 'walk_b', ...o });
const ly = {
  fighter: lyBase({ kit: 'sword', cloth: { body: LY.linen, arms: LY.linen },
    gear: [hat('band', [0.92, 0.9, 0.84]), ['vest', { col: COL.straw, straps: COL.leather }], skirt(LY.linen, 0.62, { r1: 0.27 }), ['shorts', { col: LY.indigo }], ['sash', { col: LY.indigo }], ['sandals'],
      W('dao', { tassel: LY.red }), S('wicker', { face: COL.straw, rim: COL.wood, boss: COL.brass })] }),
  pikeman: lyBase({ kit: 'pike', build: { ...young, scale: 0.92 }, cloth: { body: LY.linen, arms: LY.linen },
    gear: [hat('conical'), skirt(LY.linen, 0.64, { r1: 0.26 }), ['shorts', { col: LY.indigo }], ['sash', { col: LY.brown, plain: true }], ['sandals'], W('pike', { wood: COL.bamboo, tassel: LY.red })] }),
  axeman: lyBase({ kit: 'axe', cloth: { body: LY.brown, arms: LY.brown },
    gear: [hat('wrap', [0.62, 0.62, 0.6]), skirt(LY.brown, 0.66, { r1: 0.26 }), ['shorts', { col: [0.42, 0.33, 0.27] }], ['sash', { col: LY.indigo }], W('axe'), S('round', { r: 0.2, face: COL.brass, rim: COL.rust, boss: COL.brass })] }),
  bowman: lyBase({ kit: 'bow', cloth: { body: LY.linen, arms: LY.linen },
    gear: [hat('band', LY.red), skirt(LY.linen, 0.7, { r1: 0.25 }), ['shorts', { col: LY.indigo, len: 0.98 }], ['sash', { col: LY.brown, plain: true }], ['sandals'], ['quiver', { col: COL.straw, fletch: [0.5, 0.42, 0.35] }], ['bow', { col: COL.bamboo }]] }),
  rider: lyBase({ kit: 'rider', build: { ...young, scale: 0.9 }, cloth: { body: LY.linen, arms: LY.linen, legs: LY.indigo },
    gear: [hat('conical'), ['sash', { col: LY.brown, plain: true }], ['sandals'], W('spear', { wood: COL.bamboo, tassel: LY.red }), S('wicker', { r: 0.26, face: COL.straw, rim: COL.wood, boss: COL.brass })],
    mount: { size: 0.8, coat: [0.52, 0.36, 0.25], mane: [0.2, 0.14, 0.12], cloth: LY.indigo } }),
  novice: lyBase({ kit: 'staff', cloth: { body: LY.brown, arms: LY.brown, legs: [0.86, 0.83, 0.76] },
    gear: [hat('band', LY.red), skirt(LY.brown, 0.3, { r1: 0.3 }), ['sash', { col: [0.42, 0.33, 0.27], plain: true }], ['sandals'], W('staff', { wood: COL.bamboo, rings: true, tassel: LY.red, top: 0.72 }), ['lantern'], ['orb', { col: [3.2, 2.2, 0.9] }]] }),
  medic: lyBase({ kit: 'throw', cloth: { body: LY.linen, arms: LY.linen },
    gear: [hat('conical'), ['vest', { col: COL.straw, straps: COL.leather }], skirt(LY.linen, 0.66, { r1: 0.26 }), ['shorts', { col: LY.indigo, len: 0.98 }], ['sash', { col: LY.indigo }], ['sandals'], ['basket'], ['bag', { right: true, col: COL.straw, herbs: [0.56, 0.42, 0.6] }], ['pouch']] }),
};

// ---------- Red Dragon: western men-at-arms; red wool, mail, brown leather ----------
const RD = { red: [0.7, 0.2, 0.16], cream: [0.86, 0.8, 0.66], tan: [0.6, 0.52, 0.42], brown: [0.5, 0.36, 0.26], dark: [0.34, 0.3, 0.27], mail: [0.56, 0.56, 0.6], skin: [1.02, 0.9, 0.8], hair: [0.3, 0.2, 0.15], boots: [0.45, 0.32, 0.22] };
const rdBase = (o) => ({ skin: RD.skin, hair: RD.hair, build: young, walk: 'walk_d', ...o });
const red = {
  fighter: rdBase({ kit: 'sword', cloth: { body: RD.red, arms: RD.mail, legs: RD.tan, boots: RD.boots, ranger: false },
    gear: [hat('skull'), skirt(RD.red, 0.56, { r1: 0.27 }), ['sash', { col: RD.brown, plain: true }], W('sword'), S('heater', { face: [0.62, 0.5, 0.36], rim: COL.iron, mark: RD.red })] }),
  pikeman: rdBase({ kit: 'pike', build: { ...young, scale: 0.92 }, cloth: { body: RD.cream, arms: RD.red, legs: RD.dark, boots: RD.boots },
    gear: [hat('kettle'), skirt(RD.cream, 0.6, { r1: 0.26 }), ['sash', { col: RD.brown, plain: true }], ['wraps', {}], W('pike')] }),
  axeman: rdBase({ kit: 'axe', cloth: { body: RD.brown, arms: RD.brown, legs: RD.dark, boots: RD.boots },
    gear: [hat('kerchief', [0.7, 0.64, 0.54]), skirt(RD.brown, 0.66, { r1: 0.25 }), ['sash', { col: RD.red }], ['wraps', {}], W('axe'), S('round', { r: 0.2, face: [0.66, 0.67, 0.7], rim: COL.iron })] }),
  bowman: rdBase({ kit: 'bow', cloth: { body: RD.brown, arms: RD.cream, legs: RD.tan, boots: RD.boots, hood: RD.red },
    gear: [['sash', { col: RD.dark, plain: true }], ['quiver', { col: RD.tan, fletch: RD.red }], ['bow', { col: [0.55, 0.36, 0.26] }]] }),
  rider: rdBase({ kit: 'rider', build: { ...young, scale: 0.92 }, cloth: { body: RD.mail, arms: RD.mail, legs: RD.tan, boots: RD.boots },
    gear: [hat('skull'), skirt(RD.red, 0.72, { r1: 0.25 }), ['sash', { col: RD.brown, plain: true }], W('spear'), S('heater', { face: [0.62, 0.5, 0.36], rim: COL.iron, mark: RD.red })],
    mount: { size: 0.95, coat: [0.62, 0.34, 0.2], mane: [0.42, 0.2, 0.12], cloth: RD.red } }),
  novice: rdBase({ kit: 'staff', female: true, build: { scale: 0.95, head: 1.05 }, cloth: { body: RD.cream, arms: RD.cream, legs: RD.tan, boots: RD.boots, hood: RD.red },
    gear: [skirt(RD.cream, 0.26, { r1: 0.31 }), ['sash', { col: RD.brown, plain: true }], ['bag', { col: RD.brown }], W('staff', { orb: [3.4, 1.3, 0.4], top: 0.66 }), ['orb', { col: [3.6, 1.4, 0.4] }]] }),
  medic: rdBase({ kit: 'staff', female: true, hairOn: true, hair: [0.36, 0.22, 0.16], build: { scale: 0.97, head: 1.04 }, cloth: { body: RD.cream, arms: RD.cream, legs: RD.tan, boots: RD.boots },
    gear: [skirt(RD.cream, 0.24, { r1: 0.31 }), ['sash', { col: RD.brown, plain: true }], ['bag', { col: RD.cream, herbs: [0.45, 0.58, 0.4] }], W('staff', { top: 0.7 }), ['orb', { col: [1.4, 3.0, 1.2] }]] }),
};

// ---------- Frost Dragon: northerners; grey-blue wool, fur, pale trim ----------
const FR = { blue: [0.46, 0.58, 0.7], grey: [0.56, 0.56, 0.56], pale: [0.72, 0.84, 0.9], cream: [0.82, 0.78, 0.68], tan: [0.68, 0.62, 0.5], mail: [0.56, 0.58, 0.62], skin: [1.04, 0.92, 0.84], hair: [0.5, 0.36, 0.24], blond: [1.4, 1.1, 0.6], boots: [0.44, 0.34, 0.26] };
const frBase = (o) => ({ skin: FR.skin, hair: FR.hair, build: young, walk: 'walk_a', ...o });
const frost = {
  fighter: frBase({ kit: 'sword', cloth: { body: FR.blue, arms: FR.mail, legs: FR.blue, boots: FR.boots },
    gear: [hat('spangen'), ['vest', { col: [0.5, 0.4, 0.3] }], ['fur', {}], skirt(FR.blue, 0.54, { r1: 0.27 }), ['sash', { col: COL.leather, plain: true }], ['wraps', { col: FR.cream }], W('sword'), S('round', { r: 0.31, face: [0.58, 0.47, 0.36], rim: COL.iron, mark: FR.pale })] }),
  pikeman: frBase({ kit: 'pike', build: { ...young, scale: 0.92 }, cloth: { body: FR.tan, arms: FR.blue, legs: FR.blue, boots: FR.boots },
    gear: [hat('spangen'), ['fur', {}], skirt(FR.tan, 0.42, { r1: 0.28, open: true }), ['sash', { col: COL.leather, plain: true }], ['wraps', { col: FR.cream }], W('pike')] }),
  axeman: frBase({ kit: 'axe', hair: FR.blond, cloth: { body: FR.cream, arms: FR.cream, legs: FR.blue, boots: FR.boots },
    gear: [hat('knit', [0.56, 0.54, 0.52]), skirt(FR.cream, 0.66, { r1: 0.25 }), ['sash', { col: FR.blue }], ['wraps', { col: FR.cream }], W('axe'), S('round', { r: 0.2, face: [0.5, 0.42, 0.34], rim: COL.iron })] }),
  bowman: frBase({ kit: 'bow', hair: [0.2, 0.16, 0.14], cloth: { body: FR.grey, arms: FR.grey, legs: FR.grey, boots: FR.boots, hood: FR.grey },
    gear: [['fur', { wide: true }], skirt(FR.grey, 0.4, { r1: 0.29, open: true }), ['sash', { col: COL.leather, plain: true }], ['quiver', { col: [0.4, 0.3, 0.24], fletch: [0.7, 0.5, 0.6] }], ['bow', { col: [0.5, 0.36, 0.26] }]] }),
  rider: frBase({ kit: 'rider', build: { ...young, scale: 0.9 }, cloth: { body: FR.grey, arms: FR.grey, legs: [0.38, 0.38, 0.4], boots: FR.boots },
    gear: [hat('spangen'), ['fur', { wide: true }], ['sash', { col: COL.leather, plain: true }], W('spear'), S('round', { r: 0.3, face: [0.58, 0.47, 0.36], rim: COL.iron, mark: FR.pale })],
    mount: { size: 0.8, coat: [0.52, 0.5, 0.48], mane: [0.36, 0.34, 0.33], cloth: FR.blue, shaggy: true } }),
  novice: frBase({ kit: 'staff', hair: [0.55, 0.32, 0.2], cloth: { body: FR.blue, arms: FR.blue, legs: FR.grey, boots: FR.boots },
    gear: [hat('band', [0.9, 0.9, 0.88], [0.55, 0.32, 0.2]), skirt(FR.blue, 0.3, { r1: 0.31 }), ['sash', { col: COL.leather, plain: true }], ['wraps', { col: FR.cream }], W('staff', { orb: [1.2, 2.4, 3.4], top: 0.66 }), ['orb', { col: [1.4, 2.6, 3.6] }]] }),
  medic: frBase({ kit: 'throw', female: true, hair: [0.1, 0.09, 0.1], build: { scale: 0.96, head: 1.04 }, cloth: { body: FR.blue, arms: FR.blue, legs: FR.grey, boots: FR.boots },
    gear: [hat('kerchief', [0.7, 0.68, 0.66]), ['fur', { wide: true, col: [0.62, 0.56, 0.5] }], skirt(FR.blue, 0.3, { r1: 0.32 }), ['sash', { col: COL.leather, plain: true }], ['bag', { right: true, col: [0.5, 0.42, 0.32], herbs: [0.5, 0.56, 0.42] }], ['pouch']] }),
};

// ---------- Jade Dragon: white robes, jade green, indigo trousers, wrapped heads ----------
const JD = { white: [0.92, 0.9, 0.82], jade: [0.42, 0.62, 0.5], indigo: [0.28, 0.4, 0.6], lam: [0.42, 0.34, 0.27], skin: [1.02, 0.9, 0.76], hair: [0.1, 0.09, 0.09], shoes: [0.62, 0.52, 0.4] };
const jdBase = (o) => ({ skin: JD.skin, hair: JD.hair, build: young, walk: 'walk_j', ...o });
const wrap = hat('wrap', [0.94, 0.92, 0.86]);
const jade = {
  fighter: jdBase({ kit: 'sword', cloth: { body: JD.white, arms: JD.white, legs: JD.indigo, shoes: JD.shoes },
    gear: [wrap, ['vest', { col: JD.lam }], skirt(JD.white, 0.5, { r1: 0.28, open: true }), ['sash', { col: [0.4, 0.33, 0.28] }], ['wraps', {}], W('dao', { tassel: [0.72, 0.17, 0.14] }), S('round', { r: 0.31, face: [0.55, 0.47, 0.38], rim: COL.wood, boss: COL.iron, mark: JD.jade })] }),
  pikeman: jdBase({ kit: 'pike', build: { ...young, scale: 0.92 }, cloth: { body: JD.white, arms: JD.white, legs: JD.indigo, shoes: JD.shoes },
    gear: [wrap, ['vest', { col: JD.jade }], skirt(JD.white, 0.46, { r1: 0.28, open: true }), ['sash', { col: [0.4, 0.33, 0.28], plain: true }], ['wraps', {}], W('halberd', { tassel: [0.72, 0.17, 0.14] })] }),
  axeman: jdBase({ kit: 'axe', cloth: { body: JD.white, arms: JD.white, legs: JD.indigo },
    gear: [wrap, skirt(JD.white, 0.5, { r1: 0.28, open: true }), ['sash', { col: JD.jade }], ['wraps', {}], ['sandals'], W('axe'), S('round', { r: 0.2, face: [0.36, 0.38, 0.42], rim: COL.iron })] }),
  bowman: jdBase({ kit: 'bow', cloth: { body: JD.white, arms: JD.white, legs: JD.indigo, shoes: JD.shoes },
    gear: [wrap, skirt(JD.white, 0.5, { r1: 0.28, open: true }), ['sash', { col: JD.indigo }], ['wraps', {}], ['quiver', { col: JD.jade, fletch: [0.75, 0.45, 0.5] }], ['bow', { col: [0.52, 0.38, 0.28] }]] }),
  rider: jdBase({ kit: 'rider', build: { ...young, scale: 0.92 }, cloth: { body: JD.white, arms: JD.white, legs: JD.indigo, shoes: JD.shoes },
    gear: [wrap, ['vest', { col: JD.lam }], ['sash', { col: [0.4, 0.33, 0.28], plain: true }], ['wraps', {}], W('spear')],
    mount: { size: 0.95, coat: [0.5, 0.3, 0.2], mane: [0.14, 0.1, 0.1], cloth: JD.jade } }),
  novice: jdBase({ kit: 'staff', cloth: { body: JD.jade, arms: JD.jade, legs: [0.86, 0.83, 0.76], shoes: JD.shoes },
    gear: [wrap, skirt(JD.jade, 0.3, { r1: 0.31 }), ['sash', { col: [0.4, 0.33, 0.28], plain: true }], ['bag', { col: [0.5, 0.46, 0.34] }], W('staff', { orb: [0.7, 2.2, 1.3], top: 0.7 }), ['orb', { col: [0.8, 2.6, 1.5] }]] }),
  medic: jdBase({ kit: 'throw', cloth: { body: JD.white, arms: JD.white, legs: JD.indigo, shoes: JD.shoes },
    gear: [wrap, skirt(JD.white, 0.36, { r1: 0.3, open: true }), ['sash', { col: JD.indigo }], ['bag', { right: true, col: JD.jade, herbs: [0.6, 0.45, 0.55] }], ['box', { col: [0.42, 0.32, 0.24] }], ['pouch']] }),
};

// ---------- Black Dragon: the risen dead. Eerie, not gory; every unit is its own kind of dead ----------
const BK = { skin: [0.66, 0.74, 0.62], bone: [1.25, 1.18, 0.95], rag: [0.24, 0.23, 0.24], robe: [0.14, 0.14, 0.16], blood: [0.34, 0.13, 0.12], hair: [0.1, 0.1, 0.11], mail: [0.36, 0.37, 0.4], boots: [0.34, 0.27, 0.22] };
const bkBase = (o) => ({ skin: BK.skin, skinHsv: [0, 0.25, 1], hair: BK.hair, eyes: [0.5, 0.5, 0.45], walk: 'walk_hobble', ...o });
const black = {
  // a dead man-at-arms, still in his colours
  fighter: bkBase({ kit: 'sword', build: { scale: 1.0, stoop: 8 }, cloth: { body: BK.blood, arms: BK.mail, legs: [0.4, 0.38, 0.34], boots: BK.boots },
    gear: [hat('kettle', COL.rust), skirt(BK.blood, 0.56, { r1: 0.27, ragged: 0.25 }), ['sash', { col: BK.boots, plain: true }], W('sword', { steel: [0.5, 0.42, 0.4], guard: COL.rust }), S('heater', { face: [0.16, 0.16, 0.18], rim: COL.rust, mark: [0.3, 0.3, 0.32] })] }),
  // a gaunt drowned thing under a rusted hat
  pikeman: bkBase({ kit: 'pike', build: { scale: 0.96, torso: 0.82, belly: 0.8, limbs: 0.78, stoop: 12 }, cloth: { body: BK.rag, arms: BK.rag, legs: BK.rag },
    gear: [hat('longhair'), hat('kettle', COL.rust), skirt(BK.rag, 0.3, { r1: 0.27, ragged: 0.5 }), W('pike', { wood: COL.darkwood, steel: COL.rust })] }),
  // a bloated butcher
  axeman: bkBase({ kit: 'axe', bald: true, walk: 'walk_heavy', build: { scale: 1.1, torso: 1.28, belly: 1.5, limbs: 1.22, head: 0.96, stoop: 10 }, cloth: { body: [0.36, 0.25, 0.19], arms: [0.36, 0.34, 0.28], legs: [0.3, 0.29, 0.25], boots: BK.boots },
    gear: [skirt([0.34, 0.23, 0.17], 0.6, { r0: 0.22, r1: 0.26, ragged: 0.2, open: true }), W('bigaxe', { steel: [0.5, 0.48, 0.46] }), S('round', { r: 0.3, face: [0.36, 0.26, 0.2], rim: COL.rust, boss: COL.rust })] }),
  // a skeleton in a rotted cloak
  bowman: bkBase({ kit: 'bow', bald: true, skin: BK.bone, skinHsv: [0, 0, 1], noEyes: true, noBrows: true, build: { scale: 1.0, torso: 0.6, belly: 0.5, limbs: 0.5, head: 0.94 }, cloth: {},
    gear: [hat('cowl', [0.24, 0.2, 0.18]), skirt([0.22, 0.19, 0.17], 0.32, { up: 0.42, r0: 0.2, r1: 0.3, ragged: 0.55, open: true }), ['quiver', { col: [0.2, 0.17, 0.15], fletch: [0.4, 0.14, 0.12] }], ['bow', { col: [0.24, 0.18, 0.15] }]] }),
  // a faceless knight on a dead horse
  rider: bkBase({ kit: 'rider', noEyes: true, build: { scale: 0.98, torso: 1.05 }, cloth: { body: BK.robe, arms: BK.mail, legs: BK.robe, boots: [0.16, 0.16, 0.17] },
    gear: [hat('great', [0.2, 0.2, 0.23]), ['fur', { col: BK.robe, wide: true }], skirt(BK.robe, 0.5, { r1: 0.3, ragged: 0.5 }), W('spear', { wood: COL.darkwood, steel: COL.rust }), S('heater', { face: [0.14, 0.14, 0.16], rim: COL.iron, mark: [0.3, 0.3, 0.33] })],
    mount: { size: 0.95, coat: [1.1, 1.04, 0.86], mane: [0.3, 0.1, 0.1], cloth: BK.robe, skeletal: true } }),
  // nothing under the hood
  novice: bkBase({ kit: 'staff', name: 'Dark Mage', noEyes: true, noBrows: true, build: { scale: 1.04, torso: 0.9, limbs: 0.85, stoop: 6 }, cloth: { body: BK.robe, arms: BK.robe },
    gear: [hat('void', BK.robe), skirt(BK.robe, 0.12, { r1: 0.34, ragged: 0.3 }), ['sash', { col: [0.2, 0.17, 0.15], plain: true }], W('staff', { wood: [0.2, 0.16, 0.14], orb: [0.5, 3.0, 1.6], rings: true, top: 0.7 }), ['orb', { col: [0.6, 3.4, 1.8] }]] }),
  // a hulking thing that carries its own grave
  medic: bkBase({ kit: 'smash', role: 'coffinbearer', name: 'Coffin Bearer', walk: 'walk_heavy', bald: true, noBrows: true, build: { scale: 1.2, torso: 1.38, belly: 1.15, limbs: 1.34, head: 0.9, stoop: 30 }, cloth: {},
    gear: [skirt([0.36, 0.29, 0.23], 0.56, { r0: 0.165, r1: 0.2, ragged: 0.4 }), ['footwraps', { col: [0.4, 0.3, 0.24] }], ['coffin']] }),
};

const ALL = { ly, red, frost, jade, black };
const TITLE = { fighter: 'Fighter', pikeman: 'Pikeman', axeman: 'Axeman', bowman: 'Bowman', rider: 'Rider', novice: 'Novice', medic: 'Medic' };

/** Every unit: { id, clan, role, name, kit, ... }. Seven per clan, in the order of ROLES. */
export const UNITS = CLANS.flatMap(c => ROLES.map(role => {
  const d = ALL[c.id][role];
  return { ...d, clan: c.id, slotRole: role, role: d.role || role, id: `${c.id}-${d.role || role}`, name: `${c.name} ${d.name || TITLE[role]}` };
}));
