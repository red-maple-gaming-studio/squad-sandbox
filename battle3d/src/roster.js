// The 35 Tier 1 units: seven for each of the five clans, each made after its Maple Ink v3 sheet (eight views).
// Each entry says how the body is built, which skin is bare, what it wears (wear: a list of cuts and pieces, see cut.js
// and gear.js), which kit it fights with (attacks.js) and, for a Rider, what it rides (horse.js).
// In `wear`, +x is the unit's own right hand side and heights are metres at the rest pose: waist 1.05, knee 0.5.
import { COL } from './outfit.js';
import { shade } from './cut.js';
import * as G from './gear.js';

export const CLANS = [
  { id: 'ly', name: 'Ly Dragon', banner: [0.25, 0.4, 0.62] },
  { id: 'red', name: 'Red Dragon', banner: [0.7, 0.17, 0.14] },
  { id: 'frost', name: 'Frost Dragon', banner: [0.55, 0.7, 0.82] },
  { id: 'jade', name: 'Jade Dragon', banner: [0.36, 0.6, 0.46] },
  { id: 'black', name: 'Black Dragon', banner: [0.16, 0.15, 0.17] },
];
export const ROLES = ['fighter', 'pikeman', 'axeman', 'bowman', 'rider', 'novice', 'medic'];

const young = { scale: 0.96, head: 1.1, torso: 0.95, limbs: 0.95 };
const H = 'Head', CH = 'Chest', FA = 'Forearm', HA = 'Hand', CA = 'Calf', FO = 'Foot';
const bracers = (b, tex, col, from = 0.64, grow = 0.012) => b.shell(tex, col, ['Skin_Forearm'], grow, [[-1, 0, 0, b.body.wrist - 0.004], [1, 0, 0, -(b.body.wrist * from + b.body.elbow * (1 - from))]], { arms: true });

// ---------- Ly Dragon: Vietnamese villagers; undyed linen, indigo, rattan and bamboo ----------
const LY = { linen: [0.95, 0.9, 0.78], indigo: [0.25, 0.32, 0.6], slate: [0.42, 0.47, 0.58], brown: [0.56, 0.41, 0.31], earth: [0.38, 0.29, 0.23], skin: [1.02, 0.97, 0.92], hair: [0.17, 0.14, 0.13], red: [0.76, 0.17, 0.13], rattan: [0.74, 0.53, 0.3], mark: [0.38, 0.46, 0.66] };
const lyBase = o => ({ skin: LY.skin, hair: LY.hair, build: young, walk: 'walk_b', ...o });
const lyShirt = (b, col, o = {}) => { b.coat('cloth', col); b.sleeves('cloth', col, { to: o.to ?? 0.52, loose: o.loose ?? 0.03 }); b.skirt('cloth', col, { low: o.low ?? 0.55, r: o.r ?? 0.235, slit: o.slit ?? 0.5, pleats: 8, depth: 0.03 }); };
const ly = {
  fighter: lyBase({ kit: 'sword', left: 'shield', bare: [H, CH, FA, HA, CA, FO], wear: b => {
    G.crop(b, LY.hair); G.headband(b, LY.linen, { ends: 0.2 }); G.topknot(b, LY.hair);
    lyShirt(b, LY.linen, { to: 0.58, loose: 0.036, low: 0.53 }); b.trousers('cloth', LY.indigo, { to: 0.33, bag: 0.038 }); bracers(b, 'bands', [0.8, 0.74, 0.64]); b.sandals([0.6, 0.45, 0.28]); G.neckline(b, LY.linen, { w: 0.03 });
    b.vest('rattan', LY.rattan, { x: 0.165, low: 1.06, grow: 0.034 }); b.emblem('coil', [0.24, 0.36, 0.78], -0.035, 1.28, 0.095);
    b.sash(LY.indigo, { knot: 0.085, ends: [[0.02, 0.34, 0.06], [-0.02, 0.26, 0.05]] }); G.backSword(b, { tassel: LY.red, guard: COL.brass });
    G.sword(b, { tassel: LY.red, guard: COL.brass }); G.roundShield(b, { r: 0.315, tex: 'straw', face: [0.74, 0.55, 0.32], rim: [0.56, 0.4, 0.24], boss: null, dome: 0.07 }); } }),
  pikeman: lyBase({ kit: 'pike', bare: [H, CH, FA, HA, CA, FO], wear: b => {
    G.crop(b, LY.hair); G.hat(b, 'conical'); G.locks(b, LY.hair, { len: 0.08 }); lyShirt(b, LY.linen, { low: 0.55 }); G.neckline(b, shade(LY.linen, 0.94), { w: 0.024 }); b.emblem('coil', LY.mark, -0.075, 1.35, 0.066);
    b.trousers('cloth', LY.slate, { to: 0.29, bag: 0.032 }); b.sash(shade(LY.slate, 0.86), { knot: 0.07, ends: [[0.02, 0.26, 0.06], [-0.02, 0.2, 0.05]] }); b.sandals([0.6, 0.45, 0.28]); G.polearm(b, { wood: [0.58, 0.4, 0.25], tassel: LY.red, top: 0.78 }); } }),
  axeman: lyBase({ kit: 'axe', left: 'shield', bare: [H, CH, FA, HA, 'Thigh', CA, FO], wear: b => {
    G.hat(b, 'turban', [0.66, 0.62, 0.56]); G.locks(b, LY.hair, { len: 0.06, top: 0.02 }); lyShirt(b, LY.brown, { to: 0.6, loose: 0.042, low: 0.64, slit: 0.5 }); G.neckline(b, shade(LY.brown, 0.8)); b.trousers('cloth', LY.earth, { to: 0.53, bag: 0.03 });
    b.strap('cloth', LY.indigo, -1, 0.07, { off: 0.03 }); b.sash(LY.indigo, { knot: 0.03 }); b.emblem('coil', LY.mark, 0.03, 1.29, 0.07, { off: 0.04 });
    G.axe(b, {}); G.roundShield(b, { r: 0.265, tex: 'straw', face: [0.7, 0.5, 0.28], rim: [0.52, 0.37, 0.22], boss: null, dome: 0.075 }); } }),
  bowman: lyBase({ kit: 'bow', bow: { col: [0.56, 0.4, 0.25], tip: 0.6, fletch: [0.5, 0.42, 0.34] }, bare: [H, CH, FA, HA, CA, FO], wear: b => {
    G.crop(b, LY.hair); G.headband(b, LY.red, { ends: 0.12 }); G.topknot(b, LY.hair); lyShirt(b, LY.linen, { low: 0.72, slit: 0.5 }); G.neckline(b, shade(LY.linen, 0.94), { w: 0.024 }); b.emblem('coil', LY.mark, -0.07, 1.34, 0.066);
    b.trousers('cloth', LY.slate, { to: 0.27, bag: 0.036 }); b.belt([0.48, 0.33, 0.2], 1.035, 0.05, { tail: 0.24, buckle: false }); b.belt([0.56, 0.4, 0.25], 1.0, 0.02, { tail: 0, buckle: false, off: 0.04 }); bracers(b, 'leather', [0.4, 0.28, 0.2]); b.sandals([0.6, 0.45, 0.28]);
    G.quiver(b, { tex: 'rattan', col: [0.76, 0.55, 0.3], trim: [0.5, 0.35, 0.2], fletch: [0.42, 0.34, 0.27], r: 0.062 }); } }),
  rider: lyBase({ kit: 'rider', left: 'shield', bare: [H, CH, FA, HA, CA, FO], wear: b => {
    G.crop(b, LY.hair); G.hat(b, 'conical'); G.locks(b, LY.hair, { len: 0.15, flare: 0.01 }); lyShirt(b, LY.linen, { to: 0.72, loose: 0.036, low: 0.84, slit: 0.2 }); G.neckline(b, shade(LY.linen, 0.94)); b.emblem('coil', LY.mark, -0.06, 1.28, 0.07); b.strap('leather', [0.5, 0.35, 0.22], 1, 0.026);
    b.trousers('cloth', LY.indigo, { to: 0.34, bag: 0.034 }); b.sash(LY.indigo, { knot: 0.02, ends: [[0.02, 0.16, 0.05]] }); b.sandals([0.5, 0.36, 0.22]); G.polearm(b, { top: 1.16, butt: -1.3, tassel: LY.red, small: true, wood: [0.56, 0.38, 0.24] }); G.roundShield(b, { r: 0.3, tex: 'straw', face: [0.74, 0.55, 0.32], rim: [0.52, 0.37, 0.22], boss: null, dome: 0.07 }); },
    mount: { size: 0.9, coat: [0.79, 0.51, 0.27], mane: [0.42, 0.18, 0.11], cloth: [0.38, 0.45, 0.56], trim: [0.55, 0.6, 0.66] } }),
  novice: lyBase({ kit: 'staff', left: 'hang', orb: [3.2, 2.2, 0.9], bare: [H, CH, HA, CA, FO], wear: b => {
    G.crop(b, LY.hair); G.headband(b, LY.red, { ends: 0.17 }); G.topknot(b, LY.hair); b.coat('cloth', LY.brown); b.sleeves('cloth', LY.brown, { to: 0.9, loose: 0.05, droop: 0.02 }); b.skirt('cloth', LY.brown, { low: 0.3, r: 0.25, slit: 0.35, pleats: 9 }); G.collar(b, shade(LY.brown, 0.9)); b.emblem('coil', LY.mark, -0.01, 1.3, 0.08);
    b.trousers('cloth', LY.linen, { to: 0.13, bag: 0.03, cuff: false }); b.belt([0.5, 0.36, 0.22], 1.04, 0.026, { tail: 0.34, buckle: false }); b.belt([0.44, 0.31, 0.19], 1.01, 0.018, { tail: 0, buckle: false }); b.sandals([0.6, 0.45, 0.28]); G.staff(b, { head: 'bamboo', wood: [0.76, 0.6, 0.36], tassel: LY.red, top: 0.74 }); G.lantern(b); } }),
  medic: lyBase({ kit: 'throw', left: 'hang', pouch: true, bare: [H, CH, FA, HA, CA, FO], wear: b => {
    G.crop(b, LY.hair); G.hat(b, 'conical', null, { chin: LY.linen }); G.locks(b, LY.hair, { len: 0.07 }); lyShirt(b, LY.linen, { to: 0.56, low: 0.66 }); G.neckline(b, LY.linen); b.vest('rattan', LY.rattan, { x: 0.125, low: 1.13, grow: 0.034 }); b.emblem('coil', [0.24, 0.36, 0.78], 0, 1.27, 0.09);
    b.trousers('cloth', LY.slate, { to: 0.27, bag: 0.036 }); b.sash(LY.slate, { knot: -0.02, ends: [[0.02, 0.34, 0.06], [-0.03, 0.28, 0.05]] }); bracers(b, 'bands', [0.86, 0.8, 0.7]); b.sandals([0.6, 0.45, 0.28]); G.basket(b); G.bunch(b, { flower: [0.6, 0.47, 0.68] }); } }),
};

// ---------- Red Dragon: western men-at-arms; red wool, mail, oak and brown leather ----------
const RD = { red: [0.66, 0.2, 0.15], scarlet: [0.74, 0.22, 0.17], cream: [0.9, 0.84, 0.7], grey: [0.76, 0.71, 0.63], brown: [0.55, 0.36, 0.23], dark: [0.34, 0.27, 0.23], mail: [0.62, 0.62, 0.66], hide: [0.48, 0.32, 0.2], oak: [0.76, 0.58, 0.37], mark: [0.52, 0.08, 0.07], skin: [1.04, 1.0, 0.96], hair: [0.32, 0.22, 0.16] };
const rdBase = o => ({ skin: RD.skin, hair: RD.hair, build: young, walk: 'walk_d', ...o });
const red = {
  fighter: rdBase({ kit: 'sword', left: 'shield', wear: b => {
    G.hat(b, 'kettle'); G.locks(b, RD.hair, { len: 0.16, flare: 0.012 }); b.coat('mail', RD.mail, { neck: -0.012 }); b.sleeves('mail', RD.mail, { to: 0.66, loose: 0.012, grow: 0.021 }); b.sleeves('cloth', shade(RD.mail, 0.7), { from: 0.6, to: 0.95, grow: 0.012, loose: 0 }); bracers(b, 'leather', RD.hide, 0.7, 0.018);
    b.vest('cloth', RD.red, { x: 0.19, low: 1.0, grow: 0.029, neck: 0.03 }); b.skirt('cloth', RD.red, { low: 0.63, r: 0.235, lift: 0.014 }); b.emblem('dragon', RD.mark, 0.0, 1.29, 0.2, { off: 0.035, tall: 1.1 }); b.belt(RD.hide, 1.04, 0.045, { off: 0.042, tail: 0.24 });
    b.trousers('cloth', RD.cream, { to: 0.3, bag: 0.034 }); b.boots(RD.hide, 0.29); G.backSword(b, {}); G.sword(b, {}); G.heater(b, { w: 0.48, top: 0.4, low: -0.62, face: RD.oak, rim: shade(RD.oak, 0.66), mark: 'dragon', markCol: RD.mark, markSize: 0.4, markTall: 1.2, markUp: 0.02 }); } }),
  pikeman: rdBase({ kit: 'pike', wear: b => {
    G.hat(b, 'kettle'); G.locks(b, RD.hair, { len: 0.12 }); b.sleeves('cloth', RD.scarlet, { to: 0.96, loose: 0.014, puff: true }); b.coat('cloth', RD.scarlet, { neck: -0.01 }); b.vest('quilt', RD.cream, { x: 0.185, low: 1.0, grow: 0.033, neck: 0.02 }); b.skirt('quilt', RD.cream, { low: 0.63, r: 0.235, pleats: 0, depth: 0, lift: 0.014, hem: RD.scarlet }); G.collar(b, RD.scarlet, 0.045);
    b.emblem('dragon', RD.mark, 0.0, 1.32, 0.17, { off: 0.039, tall: 1.1 }); b.belt(RD.hide, 1.035, 0.042, { off: 0.044, tail: 0.2 }); G.hipSword(b, {}); b.trousers('cloth', RD.dark, { to: 0.34, bag: 0.034 }); b.wraps([0.84, 0.78, 0.66], 0.36); b.shoes(RD.hide); G.polearm(b, { top: 0.84 }); } }),
  axeman: rdBase({ kit: 'axe', left: 'shield', wear: b => {
    G.hat(b, 'kerchief', [0.56, 0.49, 0.41]); G.locks(b, RD.hair, { len: 0.1, top: 0.01, open: 50, ragged: 0.07 }); b.coat('cloth', RD.brown); b.sleeves('cloth', RD.brown, { to: 0.97, loose: 0.03 }); b.skirt('cloth', RD.brown, { low: 0.64, r: 0.24 }); b.emblem('dragon', RD.mark, -0.06, 1.3, 0.15, { tall: 1.1 }); b.strap('cloth', RD.scarlet, -1, 0.07, { off: 0.032 });
    b.belt(RD.hide, 1.02, 0.038, { off: 0.036, tail: 0 }); b.sash(RD.scarlet, { y: 1.05, h: 0.03, knot: 0.1, off: 0.034, ends: [[0.01, 0.26, 0.06], [-0.02, 0.2, 0.05]] }); b.trousers('cloth', RD.dark, { to: 0.34, bag: 0.032 }); b.wraps([0.84, 0.78, 0.66], 0.36); b.shoes(RD.hide); G.axe(b, {}); G.roundShield(b, { r: 0.245, tex: 'steel', rimTex: 'steel', face: [0.6, 0.6, 0.63], rim: [0.42, 0.42, 0.45], boss: [0.74, 0.74, 0.76], dome: 0.055 }); } }),
  bowman: rdBase({ kit: 'bow', bow: { col: [0.6, 0.38, 0.24], tip: 0.76, curl: 0.3, string: [0.66, 0.14, 0.12], fletch: [0.66, 0.18, 0.15] }, bare: [H, CH, FA, HA], wear: b => {
    G.hat(b, 'hood', RD.scarlet, { w: 0.72, drop: 0.11, point: true }); G.locks(b, RD.hair, { open: 34, len: 0.07, top: 0.07 }); b.coat('cloth', RD.cream); b.sleeves('cloth', RD.cream, { to: 0.56, loose: 0.036, puff: true, cuff: shade(RD.cream, 0.9) }); b.vest('leather', RD.brown, { x: 0.18, low: 1.0, grow: 0.032 }); b.skirt('leather', RD.brown, { low: 0.83, r: 0.215, lift: 0.014, pleats: 7 }); b.emblem('dragon', RD.mark, 0.0, 1.3, 0.13, { off: 0.038, tall: 1.1 });
    b.belt(RD.hide, 1.03, 0.045, { off: 0.044, tail: 0.14 }); b.trousers('cloth', RD.grey, { to: 0.27, bag: 0.045 }); b.boots(RD.hide, 0.26); G.quiver(b, { col: [0.36, 0.28, 0.22], fletch: [0.66, 0.18, 0.15] }); } }),
  rider: rdBase({ kit: 'rider', left: 'shield', wear: b => {
    G.hat(b, 'kettle'); G.locks(b, RD.hair, { len: 0.16, flare: 0.012 }); b.coat('mail', shade(RD.mail, 0.86), { neck: -0.012, grow: 0.022 }); b.sleeves('mail', shade(RD.mail, 0.86), { to: 0.95, loose: 0.01, grow: 0.022 }); b.skirt('cloth', RD.scarlet, { low: 0.84, r: 0.235 }); b.belt(RD.hide, 1.04, 0.045, { tail: 0 });
    b.trousers('cloth', RD.grey, { to: 0.34, bag: 0.024 }); b.boots(RD.hide, 0.36); G.polearm(b, { top: 1.16, butt: -1.3 }); G.heater(b, { w: 0.46, top: 0.36, low: -0.54, face: RD.oak, rim: shade(RD.oak, 0.66), mark: 'dragon', markCol: RD.mark, markSize: 0.34, markTall: 1.2, markUp: 0.02 }); },
    mount: { size: 1.0, coat: [0.79, 0.51, 0.27], mane: [0.36, 0.2, 0.12], cloth: RD.scarlet, drape: 0.74, ragged: true, emblem: 'dragon', emblemCol: RD.mark } }),
  novice: rdBase({ kit: 'staff', female: true, build: { scale: 0.97, head: 1.0 }, orb: [3.6, 1.4, 0.4], wear: b => {
    G.hat(b, 'hood', RD.scarlet, { w: 0.86, drop: 0.15, point: true }); G.locks(b, [0.22, 0.15, 0.12], { open: 30, len: 0.16, top: 0.05 }); b.coat('cloth', RD.grey); b.sleeves('cloth', RD.grey, { to: 0.94, loose: 0.05, droop: 0.02 }); const s = b.skirt('cloth', RD.grey, { low: 0.19, r: 0.29 }); b.emblem('dragon', RD.mark, -0.13, 0.42, 0.14, { on: s, tall: 1.2 });
    b.belt(RD.hide, 1.02, 0.034, { off: 0.032, tail: 0.3 }); b.trousers('cloth', RD.grey, { to: 0.16, bag: 0.02 }); b.boots(RD.hide, 0.2); G.satchel(b, { col: RD.hide, tassel: RD.scarlet }); G.staff(b, { head: 'ember', wood: [0.5, 0.35, 0.22], top: 0.66 }); } }),
  medic: rdBase({ kit: 'staff', female: true, hair: [0.26, 0.17, 0.13], build: { scale: 0.97, head: 1.0 }, orb: [1.4, 3.0, 1.2], wear: b => {
    G.crop(b, [0.26, 0.17, 0.13]); G.locks(b, [0.26, 0.17, 0.13], { open: 118, len: 0.36, top: 0.0, flare: -0.02, ragged: 0.09 }); b.coat('cloth', RD.cream, { neck: 0.02 }); b.sleeves('cloth', RD.cream, { to: 0.94, loose: 0.034, puff: true, cuff: shade(RD.cream, 0.88) }); const s = b.skirt('cloth', RD.cream, { low: 0.17, r: 0.3, pleats: 12 }); G.collar(b, RD.scarlet, 0.02); b.emblem('dragon', RD.mark, -0.12, 0.42, 0.14, { on: s, tall: 1.2 });
    b.belt(RD.hide, 1.02, 0.034, { off: 0.032, tail: 0.18 }); b.boots(RD.hide, 0.2); G.satchel(b, { tex: 'cloth', col: [0.84, 0.77, 0.63], flap: RD.hide, size: 1.12, herbs: [0.42, 0.5, 0.26] }); G.staff(b, { head: 'plain', wood: [0.62, 0.44, 0.27], top: 0.52 }); } }),
};

// ---------- Frost Dragon: northerners; blue wool, brown fur, iron ----------
const FR = { blue: [0.33, 0.4, 0.6], deep: [0.3, 0.35, 0.55], grey: [0.5, 0.57, 0.67], pale: [0.66, 0.82, 0.93], cream: [0.86, 0.81, 0.7], hide: [0.42, 0.28, 0.19], fur: [0.62, 0.48, 0.36], greyfur: [0.6, 0.54, 0.48], oak: [0.62, 0.41, 0.24], wrap: [0.66, 0.6, 0.5], skin: [1.05, 1.02, 0.99], blond: [0.86, 0.64, 0.32], dark: [0.2, 0.16, 0.14], brown: [0.5, 0.32, 0.2] };
const frBase = o => ({ skin: FR.skin, hair: FR.blond, build: young, walk: 'walk_a', ...o });
const frost = {
  fighter: frBase({ kit: 'sword', left: 'shield', bare: [H, CH, FA, HA], wear: b => {
    G.hat(b, 'spangen'); G.locks(b, FR.blond, { len: 0.17, flare: 0.012 }); b.coat('cloth', FR.blue); b.sleeves('cloth', FR.blue, { to: 0.64, loose: 0.03, cuff: FR.cream }); b.skirt('cloth', FR.cream, { low: 0.6, r: 0.22, only: [60, 120] }); b.skirt('cloth', FR.blue, { low: 0.57, r: 0.25, front: 0.25, lift: 0.014 }); b.emblem('flake', FR.pale, 0, 1.3, 0.15);
    b.mantle('fur', FR.fur, { fur: true, w: 0.96, gap: 15, drop: 0.2 }); b.belt(FR.hide, 1.035, 0.045, { tail: 0.2 }); b.trousers('cloth', FR.deep, { to: 0.3, bag: 0.036 }); b.boots(FR.hide, 0.3); bracers(b, 'leather', FR.hide, 0.72);
    G.backSword(b, { off: 0.05, sheath: [0.44, 0.29, 0.18] }); G.sword(b, {}); G.roundShield(b, { r: 0.315, face: FR.oak, rim: [0.44, 0.28, 0.17], mark: 'antler', markCol: FR.pale, markSize: 1.5 }); } }),
  pikeman: frBase({ kit: 'pike', wear: b => {
    G.hat(b, 'spangen'); G.locks(b, FR.blond, { len: 0.16, flare: 0.01 }); b.coat('cloth', FR.blue); b.sleeves('cloth', FR.blue, { to: 0.95, loose: 0.03 }); b.skirt('cloth', FR.deep, { low: 0.55, r: 0.215, only: [40, 140] }); b.skirt('cloth', FR.blue, { low: 0.42, r: 0.265, front: 0.06, lift: 0.014 }); b.emblem('flake', FR.pale, 0, 1.3, 0.135);
    b.mantle('fur', FR.fur, { fur: true, w: 0.98, gap: 14, drop: 0.2 }); b.belt(FR.hide, 1.035, 0.045, { tail: 0.16 }); G.hipSword(b, { sheath: [0.42, 0.28, 0.18] }); b.trousers('cloth', FR.deep, { to: 0.33, bag: 0.038 }); b.wraps(FR.wrap, 0.36); b.boots(FR.hide, 0.17); G.polearm(b, { top: 0.84, wood: [0.54, 0.34, 0.22] }); } }),
  axeman: frBase({ kit: 'axe', left: 'shield', wear: b => {
    G.hat(b, 'knit', [0.44, 0.45, 0.5]); G.locks(b, FR.blond, { len: 0.17, top: 0.02, open: 54, flare: 0.012 }); b.coat('cloth', FR.grey); b.sleeves('cloth', FR.grey, { to: 0.94, loose: 0.046, droop: 0.015 }); b.skirt('cloth', FR.grey, { low: 0.66, r: 0.245 }); b.emblem('knot', FR.pale, 0.02, 1.38, 0.07); b.strap('cloth', [0.24, 0.33, 0.62], -1, 0.075, { off: 0.03 });
    b.belt(FR.hide, 1.03, 0.04, { off: 0.034, tail: 0 }); b.sash([0.24, 0.33, 0.62], { y: 1.06, h: 0.03, knot: 0.09, off: 0.034, ends: [[0.01, 0.3, 0.06], [-0.02, 0.22, 0.05]] }); b.trousers('cloth', FR.blue, { to: 0.33, bag: 0.045 }); b.wraps(FR.wrap, 0.35); b.shoes(FR.hide); G.axe(b, {}); G.roundShield(b, { r: 0.25, face: [0.54, 0.38, 0.25], rim: [0.36, 0.25, 0.17] }); } }),
  bowman: frBase({ kit: 'bow', hair: FR.dark, bow: { col: [0.5, 0.35, 0.24], tip: 0.76, curl: 0.3, fletch: [0.6, 0.48, 0.66] }, wear: b => {
    G.hat(b, 'hood', FR.deep, { trim: FR.greyfur, w: 0.7, drop: 0.1 }); G.locks(b, FR.dark, { open: 30, len: 0.08, top: 0.08, ragged: 0.06 }); b.coat('cloth', FR.blue); b.sleeves('cloth', FR.blue, { to: 0.95, loose: 0.032, puff: true }); b.skirt('cloth', FR.blue, { low: 0.48, r: 0.265 }); b.emblem('knot', FR.pale, -0.07, 1.3, 0.08); b.mantle('fur', FR.greyfur, { fur: true, w: 1.0, gap: 14, drop: 0.2 });
    b.strap('leather', FR.hide, 1, 0.032, { off: 0.034 }); b.strap('leather', FR.hide, -1, 0.032, { off: 0.036 }); b.belt(FR.hide, 1.03, 0.05, { tail: 0.16 }); b.trousers('cloth', FR.deep, { to: 0.3, bag: 0.042 }); b.wraps(FR.wrap, 0.32); b.boots(FR.hide, 0.17); G.quiver(b, { col: [0.42, 0.29, 0.2], fletch: [0.62, 0.5, 0.7], r: 0.056 }); } }),
  rider: frBase({ kit: 'rider', left: 'shield', hair: FR.brown, wear: b => {
    G.hat(b, 'spangen'); G.locks(b, FR.brown, { len: 0.18, flare: 0.014 }); b.coat('cloth', [0.3, 0.44, 0.6]); b.sleeves('cloth', [0.3, 0.44, 0.6], { to: 0.9, loose: 0.03 }); b.skirt('cloth', [0.3, 0.44, 0.6], { low: 0.64, r: 0.25, front: 0.2 }); b.emblem('knot', FR.pale, 0, 1.25, 0.1); b.mantle('fur', FR.fur, { fur: true, w: 1.02, drop: 0.2 }); bracers(b, 'leather', FR.hide, 0.6, 0.016);
    b.strap('leather', FR.hide, 1, 0.03, { off: 0.036 }); b.belt(FR.hide, 1.04, 0.05, { tail: 0.1 }); b.trousers('cloth', [0.3, 0.42, 0.57], { to: 0.34, bag: 0.034 }); b.boots([0.46, 0.29, 0.18], 0.34); G.polearm(b, { top: 1.16, butt: -1.3, wood: [0.5, 0.31, 0.2] }); G.roundShield(b, { r: 0.3, face: FR.oak, rim: [0.4, 0.27, 0.17], mark: 'antler', markCol: FR.pale }); },
    mount: { size: 0.95, coat: [0.68, 0.62, 0.57], mane: [0.34, 0.29, 0.27], cloth: [0.34, 0.47, 0.62], trim: [0.6, 0.74, 0.84], emblem: 'knot', emblemCol: [0.62, 0.76, 0.86], shaggy: true } }),
  novice: frBase({ kit: 'staff', hair: FR.brown, orb: [1.4, 2.6, 3.6], wear: b => {
    G.crop(b, FR.brown); G.locks(b, FR.brown, { len: 0.1, top: 0.02, ragged: 0.06 }); G.headband(b, [0.32, 0.4, 0.62], { w: 0.066, y: 0.05, ends: 0.1 }); b.coat('cloth', FR.deep); b.sleeves('cloth', FR.deep, { to: 0.9, loose: 0.062, droop: 0.03, cuff: FR.blue }); const s = b.skirt('cloth', FR.deep, { low: 0.37, r: 0.275, slit: 0.4, pleats: 9 }); G.neckline(b, FR.blue, { w: 0.036 }); b.emblem('knot', FR.pale, -0.08, 1.33, 0.08); b.emblem('flake', shade(FR.pale, 0.85), -0.09, 0.55, 0.11, { on: s });
    b.belt(FR.hide, 1.02, 0.038, { tail: 0.28, buckle: false }); b.trousers('cloth', FR.blue, { to: 0.24, bag: 0.036 }); b.wraps([0.5, 0.52, 0.56], 0.28); b.shoes(FR.hide); G.staff(b, { head: 'crystal', wood: [0.5, 0.35, 0.24], tassel: [0.6, 0.2, 0.15], top: 0.7 }); } }),
  medic: frBase({ kit: 'throw', female: true, pouch: true, hair: [0.17, 0.14, 0.14], build: { scale: 0.99, head: 0.98 }, wear: b => {
    G.hat(b, 'kerchief', [0.38, 0.47, 0.65], { tail: 0.036 }); G.locks(b, [0.17, 0.14, 0.14], { open: 48, len: 0.13, top: 0.05 }); b.coat('cloth', FR.blue); b.sleeves('cloth', FR.blue, { to: 0.95, loose: 0.03, puff: true }); b.sleeves('bands', shade(FR.blue, 0.92), { from: 0.66, to: 0.97, grow: 0.024, loose: 0 }); const s = b.skirt('cloth', FR.blue, { low: 0.21, r: 0.3, pleats: 13 }); b.emblem('flake', shade(FR.pale, 0.8), 0.0, 0.42, 0.13, { on: s }); b.mantle('fur', FR.greyfur, { fur: true, w: 0.92, drop: 0.19 });
    b.belt(FR.hide, 1.02, 0.036, { tail: 0.24, buckle: false }); b.boots([0.38, 0.27, 0.2], 0.2); G.satchel(b, { col: [0.45, 0.32, 0.23], size: 1.15, herbs: [0.44, 0.54, 0.3], off: 0.05 }); } }),
};

// ---------- Jade Dragon: white robes, jade green, slate trousers, wrapped heads ----------
const JD = { white: [0.95, 0.91, 0.82], jade: [0.42, 0.63, 0.53], robe: [0.5, 0.67, 0.56], slate: [0.37, 0.41, 0.57], sash: [0.3, 0.37, 0.56], lam: [0.5, 0.31, 0.21], iron: [0.5, 0.52, 0.56], hide: [0.44, 0.3, 0.2], wrap: [0.84, 0.78, 0.66], teal: [0.27, 0.52, 0.52], mark: [0.5, 0.7, 0.6], skin: [1.04, 1.0, 0.95], hair: [0.18, 0.14, 0.13], red: [0.72, 0.15, 0.12] };
const jdBase = o => ({ skin: JD.skin, hair: JD.hair, build: young, walk: 'walk_j', ...o });
const jdHead = (b, o = {}) => { G.crop(b, JD.hair); G.headband(b, JD.white, { w: o.w ?? 0.048, ends: o.ends ?? 0.17 }); G.topknot(b, JD.hair, { tie: o.tie ? JD.white : null }); };
const jdLegs = b => { b.trousers('cloth', JD.slate, { to: 0.31, bag: 0.05 }); b.wraps(JD.wrap, 0.33); b.shoes(JD.hide); };
const jdRobe = (b, o = {}) => { b.coat('cloth', JD.white); b.sleeves('cloth', JD.white, { to: o.to ?? 0.9, loose: o.loose ?? 0.044, droop: 0.016, puff: o.puff, cuff: o.cuff }); b.skirt('cloth', JD.white, { low: o.low ?? 0.43, r: 0.245, slit: 0.45, pleats: 8, depth: 0.03 }); G.neckline(b, o.collar || shade(JD.white, 0.93)); };
const jade = {
  fighter: jdBase({ kit: 'sword', left: 'shield', bare: [H, CH, FA, HA], wear: b => {
    G.hat(b, 'turban', JD.white, { tails: true }); G.locks(b, JD.hair, { len: 0.06, top: 0.02 }); jdRobe(b, { to: 0.7, puff: true, loose: 0.036 }); b.vest('lamellar', JD.lam, { x: 0.165, low: 1.06, grow: 0.035 }); b.emblem('coil', [0.56, 0.82, 0.68], -0.035, 1.28, 0.095); b.sash(JD.sash, { knot: -0.05, ends: [[0.02, 0.24, 0.055], [-0.03, 0.34, 0.06]] }); bracers(b, 'bands', JD.wrap, 0.74);
    jdLegs(b); G.backSword(b, { guard: COL.iron, sheath: [0.48, 0.3, 0.18] }); G.sword(b, {}); G.roundShield(b, { r: 0.315, tex: 'straw', face: [0.56, 0.38, 0.23], rim: [0.42, 0.28, 0.17], boss: null, dome: 0.075 }); } }),
  pikeman: jdBase({ kit: 'pike', wear: b => {
    jdHead(b, { ends: 0.24 }); jdRobe(b, { to: 0.92, loose: 0.055, low: 0.4 }); b.vest('lamellar', JD.iron, { x: 0.215, low: 1.0, grow: 0.037 }); b.skirt('lamellar', JD.iron, { top: 1.05, low: 0.82, r: 0.222, lift: 0.014, pleats: 0, depth: 0, slit: 0.1 }); b.belt(JD.hide, 1.035, 0.042, { off: 0.048, tail: 0 }); G.hipSword(b, { sheath: [0.42, 0.28, 0.18], round: true }); jdLegs(b); G.polearm(b, { axe: true, tassel: JD.red, small: true, top: 0.76, steel: [0.58, 0.58, 0.61] }); } }),
  axeman: jdBase({ kit: 'axe', left: 'shield', wear: b => {
    jdHead(b); jdRobe(b, { to: 0.86 }); b.strap('cloth', JD.jade, -1, 0.06, { off: 0.03 }); b.sash(JD.sash, { h: 0.06, knot: 0.3, ends: [] }); b.sash(JD.jade, { y: 1.05, h: 0.02, knot: 0.075, off: 0.042, ends: [[0.01, 0.34, 0.055], [-0.02, 0.26, 0.045]] }); b.emblem('coil', JD.mark, -0.085, 1.34, 0.066); jdLegs(b); G.axe(b, {}); G.roundShield(b, { r: 0.24, tex: 'steel', rimTex: 'steel', face: [0.34, 0.34, 0.38], rim: [0.26, 0.26, 0.29], boss: [0.46, 0.46, 0.5], dome: 0.07 }); } }),
  bowman: jdBase({ kit: 'bow', bow: { col: [0.46, 0.3, 0.2], tip: 0.6, curl: 0.75, fletch: [0.36, 0.3, 0.28] }, bare: [H, CH, FA, HA], wear: b => {
    jdHead(b); jdRobe(b, { to: 0.62, loose: 0.04, cuff: shade(JD.white, 0.9), collar: JD.sash }); b.strap('cloth', JD.sash, -1, 0.042, { off: 0.03 }); b.sash(JD.sash, { h: 0.06, knot: 0.06, ends: [[0.01, 0.36, 0.055], [-0.03, 0.26, 0.045]] }); b.emblem('coil', JD.mark, -0.085, 1.33, 0.066); bracers(b, 'bands', [0.45, 0.4, 0.38], 0.55); jdLegs(b); G.quiver(b, { back: true, tex: 'cloth', col: [0.28, 0.38, 0.55], trim: [0.2, 0.27, 0.4], fletch: [0.34, 0.28, 0.26], strapTex: 'cloth', strap: JD.sash, r: 0.056 }); } }),
  rider: jdBase({ kit: 'rider', wear: b => {
    jdHead(b, { ends: 0.2 }); b.coat('cloth', JD.white); b.sleeves('cloth', JD.white, { to: 0.9, loose: 0.04 }); G.neckline(b, shade(JD.white, 0.93)); b.vest('lamellar', [0.46, 0.33, 0.27], { x: 0.3, low: 1.0, grow: 0.036 }); b.skirt('lamellar', [0.46, 0.33, 0.27], { top: 1.05, low: 0.76, r: 0.24, lift: 0.014, pleats: 0, depth: 0, slit: 0.1 }); b.emblem('coil', JD.teal, 0, 1.31, 0.1, { off: 0.044 }); b.belt(JD.hide, 1.04, 0.045, { off: 0.046, tail: 0 }); b.trousers('cloth', JD.slate, { to: 0.34, bag: 0.036 }); b.boots(JD.hide, 0.35); G.polearm(b, { top: 1.16, butt: -1.3, tassel: JD.red, small: true }); },
    mount: { size: 1.0, coat: [0.79, 0.51, 0.27], mane: [0.34, 0.16, 0.1], cloth: [0.27, 0.45, 0.43], trim: [0.55, 0.55, 0.4], drape: 0.72 } }),
  novice: jdBase({ kit: 'staff', orb: [0.8, 2.6, 1.5], wear: b => {
    jdHead(b, { w: 0.056, tie: true }); b.coat('cloth', JD.robe); b.sleeves('cloth', JD.white, { to: 0.96, loose: 0.026 }); b.sleeves('cloth', JD.robe, { to: 0.9, loose: 0.075, droop: 0.045, grow: 0.022 }); b.skirt('cloth', JD.robe, { low: 0.24, r: 0.275, slit: 0.35, pleats: 9 }); G.neckline(b, shade(JD.robe, 0.84)); b.trousers('cloth', JD.white, { to: 0.1, bag: 0.032, cuff: false }); b.shoes([0.48, 0.34, 0.23]);
    b.belt([0.48, 0.29, 0.18], 1.04, 0.046, { buckle: false, tail: 0 }); G.satchel(b, { col: [0.5, 0.33, 0.2], strap: [0.5, 0.33, 0.21] }); G.staff(b, { head: 'jade', wood: [0.5, 0.34, 0.21], tassel: [0.45, 0.52, 0.4], top: 0.68 }); } }),
  medic: jdBase({ kit: 'throwL', right: 'hang', left: 'hang', pouch: true, wear: b => {
    jdHead(b, { tie: true }); jdRobe(b, { to: 0.9, loose: 0.055 }); b.strap('cloth', JD.teal, 1, 0.046, { off: 0.03 }); b.strap('cloth', JD.teal, -1, 0.046, { off: 0.032 }); b.sash(JD.sash, { h: 0.07, knot: -0.09, ends: [[0.01, 0.2, 0.05], [-0.03, 0.28, 0.06]] }); jdLegs(b); G.box(b); G.bunch(b, { tassel: [0.32, 0.22, 0.16], leaf: [0.45, 0.53, 0.28] }); } }),
};

// ---------- Black Dragon: the risen dead. Eerie, not gory; every unit is its own kind of dead ----------
const BK = { skin: [0.6, 0.68, 0.53], rag: [0.27, 0.27, 0.28], robe: [0.32, 0.33, 0.37], night: [0.2, 0.2, 0.22], red: [0.5, 0.15, 0.13], mail: [0.46, 0.46, 0.49], hide: [0.4, 0.28, 0.19], grey: [0.5, 0.46, 0.4], rust: [0.52, 0.41, 0.33], mark: [0.42, 0.09, 0.08], hair: [0.16, 0.17, 0.17] };
const bkBase = o => ({ skin: BK.skin, skinHsv: [0, 0.22, 1], hair: BK.hair, eyes: [0.75, 1.2, 0.6], noBrows: true, walk: 'walk_hobble', ...o });
const black = {
  // a dead man-at-arms, still in his colours
  fighter: bkBase({ kit: 'sword', left: 'shield', build: { scale: 0.98, stoop: 6 }, wear: b => {
    G.hat(b, 'kettle', BK.rust, { rusty: true }); b.coat('mail', BK.mail, { neck: -0.014 }); b.sleeves('mail', BK.mail, { to: 0.66, loose: 0.012, grow: 0.021 }); b.sleeves('rag', [0.34, 0.3, 0.27], { from: 0.6, to: 0.94, grow: 0.012, loose: 0 }); bracers(b, 'leather', BK.hide, 0.76, 0.016); b.vest('rag', shade(BK.red, 1.12), { x: 0.19, low: 1.0, grow: 0.029, neck: 0.03 }); b.skirt('rag', shade(BK.red, 1.12), { low: 0.62, r: 0.235, lift: 0.014, ragged: 0.08 }); b.belt(BK.hide, 1.04, 0.045, { off: 0.042, tail: 0.22 });
    b.trousers('rag', BK.grey, { to: 0.3, bag: 0.034 }); b.boots(BK.hide, 0.28); G.backSword(b, { rusty: true, guard: BK.rust, sheath: [0.44, 0.28, 0.17] }); G.sword(b, { rusty: true, steel: [0.72, 0.52, 0.44], guard: BK.rust }); G.heater(b, { w: 0.48, top: 0.34, low: -0.46, flat: true, tex: 'steel', face: [0.27, 0.27, 0.28], rim: [0.42, 0.31, 0.23], rimTex: 'rust', mark: 'arch', markCol: BK.mark, markSize: 0.28, markUp: 0.03 }); } }),
  // a gaunt drowned thing under a rusted hat
  pikeman: bkBase({ kit: 'pike', build: { scale: 0.97, torso: 0.86, belly: 0.86, limbs: 0.74, stoop: 10 }, bare: [H, CH, FA, HA, CA, FO], wear: b => {
    G.hat(b, 'kettle', BK.rust, { rusty: true }); const k = [0.2, 0.22, 0.21]; G.locks(b, k, { open: 24, len: 0.5, top: 0.03, flare: 0.018, ragged: 0.16 }); G.locks(b, shade(k, 0.8), { open: 40, len: 0.36, top: 0.02, flare: 0.0, ragged: 0.12, seed: 9 }); const c = [0.25, 0.27, 0.28]; b.coat('rag', c); b.sleeves('rag', c, { to: 0.72, loose: 0.06, droop: 0.04 }); b.skirt('rag', c, { low: 0.2, r: 0.3, ragged: 0.3 }); b.emblem('thorn', BK.mark, 0, 1.28, 0.16, { tall: 1.3 });
    b.belt([0.38, 0.28, 0.19], 1.03, 0.024, { tail: 0.16, buckle: false }); G.hipSword(b, { rusty: true, guard: BK.rust, sheath: [0.44, 0.3, 0.2] }); G.polearm(b, { rusty: true, steel: [0.5, 0.46, 0.42], wood: [0.34, 0.27, 0.21], top: 0.8 }); } }),
  // a bloated butcher
  axeman: bkBase({ kit: 'axe', left: 'shield', walk: 'walk_heavy', build: { scale: 1.07, torso: 1.3, belly: 1.28, limbs: 1.2, arms: 1.25, head: 1.0, stoop: 16, hands: 1.2 }, bare: [H, CH, 'UpperArm', FA, HA], wear: b => {
    const c = [0.38, 0.35, 0.37], ap = [0.62, 0.38, 0.22]; b.coat('rag', c); b.sleeves('rag', c, { to: 0.46, loose: 0.03 }); b.skirt('rag', c, { low: 0.6, r: 0.235, ragged: 0.22 }); const s = b.skirt('leather', ap, { low: 0.5, r: 0.25, lift: 0.014, only: [28, 152], pleats: 0, depth: 0 }); b.vest('leather', ap, { x: 0.13, low: 1.02, grow: 0.034, neck: 0.1, front: true }); b.emblem('arch', BK.mark, 0, 1.26, 0.15, { off: 0.041 });
    b.strap('leather', BK.hide, 1, 0.03, { off: 0.03 }); b.strap('leather', BK.hide, -1, 0.03, { off: 0.03 }); b.belt(BK.hide, 1.04, 0.05, { off: 0.046, tail: 0 }); b.trousers('rag', [0.34, 0.32, 0.31], { to: 0.27, bag: 0.034 }); b.boots(BK.hide, 0.25); G.shackles(b, 0.062); G.axe(b, { size: 1.75, rusty: true, steel: [0.66, 0.6, 0.56], len: 0.4 }); G.roundShield(b, { r: 0.33, face: [0.56, 0.36, 0.22], rim: [0.46, 0.32, 0.22], rimTex: 'rust', rusty: true, mark: 'arch', markCol: BK.mark, markSize: 0.9, markUp: 0.17, boss: [0.66, 0.6, 0.55] }); return s; } }),
  // a skeleton in a rotted cloak
  bowman: bkBase({ kit: 'bow', faceless: true, bare: [], bow: { col: [0.4, 0.29, 0.2], tip: 0.76, curl: 0.3, fletch: [0.4, 0.18, 0.22] }, build: { scale: 0.99, torso: 1, limbs: 1, arms: 1, stoop: 4 }, wear: b => {
    const c = [0.36, 0.33, 0.33]; G.skeleton(b); G.hat(b, 'cowl', c, { peak: 0.02, w: 0.9, drop: 0.3, ragged: 0.12 }); b.drape('rag', c, [0, 1.52, -0.035], [[0.13, 0.0, 30, 0, 1], [0.25, -0.1, 34, 0, 1], [0.285, -0.3, 44, 0.01, 1], [0.29, -0.55, 54, 0.02, 1, 0.5], [0.3, -0.8, 60, 0.03, 1, 0.8], [0.325, -1.02, 64, 0.04, 1, 0.9], [0.345, -1.2, 66, 0.05, 1, 0.9], [0.35, -1.32, 68, 0.05, 1, 0.9]], { bone: b.rig.spine3, n: 46, squash: 0.74, folds: 9, ragged: 0.3, sway: 0.7 }); b.emblem('thorn', BK.mark, -0.16, 1.32, 0.15, { tall: 1.3, off: 0.1 });
    G.quiver(b, { back: true, col: [0.48, 0.31, 0.2], fletch: [0.36, 0.2, 0.26] }); for (const f of [b.rig.calfR, b.rig.calfL]) { const p = b.P(f), m = b.on('bands', f, [p.x, 0, 0]); m.color = [0.36, 0.25, 0.18]; m.rod([0, 0.09, -0.05], [0, 0.16, -0.048], 0.034, 9, 0.04); } } }),
  // a hooded shade on a dead horse
  rider: bkBase({ kit: 'rider', left: 'shield', faceless: true, bare: [], build: { scale: 0.98, torso: 1.04 }, wear: b => {
    const c = [0.23, 0.22, 0.24]; G.hat(b, 'cowl', c, { peak: 0.0, w: 1.0, drop: 0.28, empty: true }); b.coat('mail', [0.3, 0.3, 0.32]); b.sleeves('mail', [0.3, 0.3, 0.32], { to: 0.95, loose: 0.012, grow: 0.022 }); b.shell('leather', [0.2, 0.19, 0.2], ['Skin_Hand'], 0.004); b.skirt('rag', c, { low: 0.55, r: 0.27, ragged: 0.3 }); b.belt(BK.hide, 1.04, 0.04, { tail: 0 }); b.trousers('rag', [0.25, 0.24, 0.26], { to: 0.3, bag: 0.02 }); b.boots([0.26, 0.23, 0.22], 0.42);
    G.polearm(b, { top: 1.16, butt: -1.3, rusty: true, steel: [0.5, 0.46, 0.44], wood: [0.42, 0.3, 0.21] }); G.heater(b, { w: 0.44, top: 0.32, low: -0.44, flat: true, tex: 'steel', face: [0.3, 0.28, 0.28], rim: [0.3, 0.24, 0.2], mark: 'arch', markCol: BK.mark, markSize: 0.26, markUp: 0.03 });
    b.drape('rag', c, [0, 1.52, -0.035], [[0.14, 0, 40, 0, 1], [0.27, -0.1, 62, 0.01, 1], [0.31, -0.3, 84, 0.04, 1], [0.35, -0.52, 92, 0.1, 1, 0.5], [0.44, -0.72, 96, 0.2, 1, 0.9], [0.53, -0.92, 100, 0.32, 1, 1], [0.58, -1.1, 102, 0.42, 1, 1], [0.6, -1.26, 104, 0.5, 1, 1]], { bone: b.rig.spine3, n: 50, squash: 0.9, folds: 10, ragged: 0.4, sway: 0.8 }); },
    mount: { size: 1.0, coat: [0.86, 0.76, 0.54], mane: [0.42, 0.2, 0.14], cloth: [0.23, 0.22, 0.24], skeletal: true } }),
  // nothing under the hood
  novice: bkBase({ kit: 'staff', name: 'Dark Mage', faceless: true, orb: [0.6, 3.4, 1.8], bare: [HA, FO], build: { scale: 1.0, torso: 0.98, limbs: 0.9, stoop: 4 }, wear: b => {
    const c = BK.robe; G.hat(b, 'cowl', c, { peak: 0.13, empty: true, w: 0.9, drop: 0.16, ragged: 0 }); b.coat('rag', c); b.sleeves('rag', c, { to: 0.96, loose: 0.095, droop: 0.06 }); b.skirt('rag', c, { low: 0.09, r: 0.295, ragged: 0.2 }); b.skirt('rag', shade(c, 0.85), { low: 0.05, r: 0.27, ragged: 0.24, seed: 8 }); b.emblem('arch', BK.mark, 0, 1.3, 0.17); b.belt([0.5, 0.38, 0.22], 1.03, 0.026, { tail: 0.28, buckle: false }); const m = b.on('rust', b.rig.pelvis, [0, 0, 0]); m.color = [0.62, 0.48, 0.28]; for (const [x, y] of [[0.08, 0.86], [-0.05, 0.8], [-0.1, 0.87], [0.15, 0.9]]) { m.rod([x, 1.02, 0.17], [x, y, 0.2], 0.004, 4); m.blob([x, y - 0.015, 0.2], [0.017, 0.022, 0.014], 3, 0.1, 4, 7); }
    G.staff(b, { head: 'flame', wood: [0.42, 0.3, 0.2], top: 0.6 }); } }),
  // a hulking thing that carries its own grave
  medic: bkBase({ kit: 'smash', role: 'coffinbearer', name: 'Coffin Bearer', walk: 'walk_heavy', build: { scale: 1.1, torso: 1.5, belly: 1.05, limbs: 1.5, arms: 1.42, head: 1.02, stoop: 30, hands: 1.4, lift: 0 }, bare: [H, CH, 'Torso', 'UpperArm', FA, HA, 'Thigh', CA, FO], wear: b => {
    const c = [0.5, 0.34, 0.23]; b.skirt('rag', c, { low: 0.6, r: 0.2, ragged: 0.4, off: 0.012 }); b.skirt('rag', shade(c, 0.8), { low: 0.52, r: 0.19, ragged: 0.45, off: 0.008, seed: 9 }); b.sash(shade(c, 0.9), { y: 1.05, h: 0.08, off: 0.018, knot: 0.05, ends: [[0.0, 0.2, 0.06]] }); b.emblem('thorn', BK.mark, 0, 1.17, 0.1, { off: 0.008 }); b.strap('leather', BK.hide, 1, 0.035, { off: 0.012 });
    b.wraps([0.44, 0.31, 0.21], 0.3, 0.06); G.shackles(b, 0.05); G.coffin(b); } }),
};

const ALL = { ly, red, frost, jade, black };
const TITLE = { fighter: 'Fighter', pikeman: 'Pikeman', axeman: 'Axeman', bowman: 'Bowman', rider: 'Rider', novice: 'Novice', medic: 'Medic' };

/** Every unit: { id, clan, role, name, kit, ... }. Seven per clan, in the order of ROLES. */
export const UNITS = CLANS.flatMap(c => ROLES.map(role => {
  const d = ALL[c.id][role];
  return { ...d, clan: c.id, slotRole: role, role: d.role || role, id: `${c.id}-${d.role || role}`, name: `${c.name} ${d.name || TITLE[role]}` };
}));
