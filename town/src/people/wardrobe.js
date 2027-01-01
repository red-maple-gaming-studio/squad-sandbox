// Chooses clothes, colours, builds, hats and carried things for one person and registers them with the crowd
// renderer. The free character pack has two outfits and one face per sex, so the variety comes from here.
// Port of Wardrobe.cs.
import { V3, Q, lerp } from '../core/umath.js';
import { trs, euler } from '../world/meshbuilder.js';
import { rigid, RIG_BONES } from './crowd.js';
import { tailor } from './tailor.js';
import { piece, wearGarb, pickRole, applyRole, splitPart } from './garb.js';

export { piece, applyRole };

export const AGES = ['child', 'youth', 'adult', 'elder'];

const SKINS = [[1, 1, 1], [1.05, 0.98, 0.94], [0.95, 0.88, 0.82], [0.86, 0.74, 0.64], [0.74, 0.6, 0.5], [1.06, 0.94, 0.88]];
const HAIRS = [[0.45, 0.4, 0.36], [1, 0.9, 0.8], [1.5, 1.25, 0.8], [1.35, 0.75, 0.45], [0.7, 0.6, 0.5], [1.15, 1.0, 0.85]];
const FELTS = [[0.42, 0.3, 0.22], [0.3, 0.34, 0.3], [0.5, 0.2, 0.18], [0.25, 0.28, 0.4], [0.55, 0.48, 0.36], [0.2, 0.2, 0.22]];
const LINENS = [[0.93, 0.9, 0.82], [0.8, 0.74, 0.62], [0.7, 0.3, 0.28], [0.4, 0.5, 0.62], [0.85, 0.75, 0.45]];
const lin1 = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const lin = (c, k = 1) => [lin1(c[0]) * k, lin1(c[1]) * k, lin1(c[2]) * k];

/** Everything that makes one person look like themselves. */
export function randomLook(rng, male, age) {
  const l = {
    male, age, arms: 'Peasant', body: 'Peasant', legs: 'Peasant', feet: 'Peasant', texPeasant: 0, texRanger: 0,
    hsvBody: [0, 1, 1], hsvLegs: [0, 1, 1], hsvArms: [0, 1, 1], skin: [1, 1, 1], hair: [1, 1, 1], hairTex: 0, bald: false,
    bracer: false, pauldron: false, belts: false, knee: false, hat: 'none', hatColor: [1, 1, 1], carry: 'none',
    scale: 1, torso: 1, belly: 1, limbs: 1, head: 1, stoop: 0,
    role: 'plain', garb: [], dye: null, hoodCol: null,   // the sheet this person is dressed from (garb.js)
  };
  const P = () => (rng.chance(0.8) ? 'Peasant' : 'Ranger');
  l.body = P(); l.legs = P(); l.feet = rng.chance(0.6) ? l.legs : P(); l.arms = l.body === 'Ranger' ? 'Ranger' : P();
  l.texPeasant = rng.int(0, 3); l.texRanger = rng.int(0, 3);
  const hsv = wide => [rng.chance(wide * 0.5) ? rng.range(-0.22, 0.3) : rng.range(-0.07, 0.07), rng.range(0.45, 0.8), rng.range(1.0, 1.3)];
  l.hsvBody = hsv(0.5); l.hsvLegs = hsv(0.15); l.hsvArms = rng.chance(0.6) ? l.hsvBody.slice() : hsv(0.3);
  l.skin = rng.pickFrom(SKINS); l.hair = rng.pickFrom(HAIRS); l.hairTex = rng.int(0, 2);
  l.bracer = l.arms === 'Ranger' && rng.chance(0.3); l.belts = l.body === 'Ranger' && rng.chance(0.5); l.knee = l.feet === 'Ranger' && rng.chance(0.2);
  l.scale = male ? rng.range(0.94, 1.05) : rng.range(0.93, 1.02);
  const build = rng.int(0, 5);   // slight, lean, average, stout, burly
  l.torso = [0.9, 0.96, 1.0, 1.12, 1.14][build]; l.belly = [0.9, 0.95, 1.0, 1.3, 1.1][build]; l.limbs = [0.9, 0.95, 1.0, 1.08, 1.14][build];
  if (age === 'child') { l.scale = rng.range(0.6, 0.72); l.head = 1.2; l.limbs = 1.05; l.torso = 1.02; l.belly = 1.05; l.body = l.arms = l.legs = l.feet = 'Peasant'; l.bracer = l.belts = l.knee = false; }
  else if (age === 'youth') { l.scale *= 0.92; l.head = 1.06; l.limbs *= 0.95; l.torso *= 0.94; }
  else if (age === 'elder') { l.scale *= 0.95; l.stoop = rng.range(10, 20); l.hair = [1.5, 1.5, 1.5]; l.hsvBody[1] *= 0.7; l.bald = male && rng.chance(0.35); }
  const hats = male ? ['none', 'none', 'straw', 'coif', 'flatcap', 'felt', 'hood', 'cap'] : ['none', 'none', 'kerchief', 'kerchief', 'straw', 'coif', 'hood'];
  l.hat = age === 'child' ? rng.pick('none', 'none', 'coif', 'straw') : rng.pickFrom(hats);
  l.hatColor = l.hat === 'kerchief' || l.hat === 'coif' ? rng.pickFrom(LINENS) : rng.pickFrom(FELTS);
  applyRole(l, pickRole(rng, male, age), rng);      // dressed from one of the Maple Ink sheets
  if (l.role === 'tunic') l.hatColor = l.hat === 'coif' ? rng.pickFrom(LINENS) : rng.pickFrom(FELTS);
  return l;
}

const TEX = { Peasant: ['peasant', 'peasant_2', 'peasant_3'], Ranger: ['ranger', 'ranger_2', 'ranger_3'] };

const cache = new Map();
const cached = (key, make) => { let g = cache.get(key); if (g === undefined) cache.set(key, g = make()); return g; };

// Hats are modelled round the head joint: y up, z forward, skull centre about 9 cm above the joint. Colours that vary
// from person to person are left white here and come from the instance tint.
function hatGeometry(rig, sex, hat) {
  if (hat === 'none' || hat === 'hood' || hat === 'veil') return null;   // the veil is draped in tailor.js
  return cached(`hat:${sex}:${hat}`, () => {
    const h = rig.restWorldPos[rig.head];
    const g = piece(cl => {
      cl.push(trs([0, 0.085, 0.012], euler(-6, 0, 0)));
      switch (hat) {
        case 'straw': cl.color = [0.88, 0.76, 0.48]; cl.lathe([0, 0, 0], [[0.27, 0.035], [0.115, 0.06], [0.105, 0.13], [0.07, 0.155], [0, 0.16]], 12, 1.08);
          cl.lathe([0, 0, 0], [[0.115, 0.058], [0.27, 0.033]], 12, 1.08); break;
        case 'conical': cl.color = [0.84, 0.72, 0.46]; cl.lathe([0, 0, 0], [[0.3, 0.02], [0.15, 0.1], [0, 0.2]], 14); cl.lathe([0, 0, 0], [[0.15, 0.098], [0.3, 0.018]], 14); break;
        case 'coif': cl.lathe([0, 0, -0.012], [[0.112, -0.02], [0.116, 0.04], [0.1, 0.09], [0.06, 0.118], [0, 0.126]], 10, 1.14); break;
        case 'flatcap': cl.lathe([0, 0, 0.01], [[0.11, 0.03], [0.15, 0.07], [0.13, 0.11], [0, 0.125]], 10, 1.15); cl.box([0, 0.045, 0.15], [0.17, 0.012, 0.1]); break;
        case 'kerchief': cl.lathe([0, 0, -0.014], [[0.116, -0.03], [0.12, 0.04], [0.1, 0.095], [0.06, 0.122], [0, 0.13]], 10, 1.16);
          cl.tri([-0.1, 0, -0.12], [0, -0.2, -0.13], [0.1, 0, -0.12]); cl.tri([0.1, 0, -0.12], [0, -0.2, -0.13], [-0.1, 0, -0.12]); break;
        case 'felt': cl.lathe([0, 0, 0], [[0.2, 0.05], [0.115, 0.045], [0.105, 0.14], [0.05, 0.17], [0, 0.172]], 12, 1.1); cl.lathe([0, 0, 0], [[0.115, 0.043], [0.2, 0.048]], 12, 1.1); break;
        case 'cap': cl.lathe([0, 0, -0.01], [[0.118, 0.0], [0.13, 0.05], [0.118, 0.105], [0.06, 0.14], [0, 0.148]], 10, 1.14); cl.lathe([0, 0, -0.01], [[0.122, -0.012], [0.126, 0.02]], 10, 1.14); break;
        case 'tonsure': cl.color = [0.62, 0.6, 0.58]; cl.lathe([0, 0, -0.012], [[0.113, -0.035], [0.12, 0.01], [0.112, 0.055], [0.098, 0.07]], 12, 1.14); break;
        case 'sallet': cl.color = [0.42, 0.43, 0.46]; cl.lathe([0, 0, -0.005], [[0.15, -0.035], [0.14, 0.03], [0.122, 0.1], [0.06, 0.15], [0, 0.16]], 12, 1.16);
          cl.color = [0.34, 0.35, 0.38]; cl.box([0, -0.02, -0.19], [0.16, 0.02, 0.12], 1, 0.4); cl.box([0, 0.075, 0.0], [0.012, 0.19, 0.33], 0.5, 0.7); break;
        case 'great': cl.color = [0.33, 0.34, 0.37]; cl.lathe([0, 0, 0], [[0.142, -0.15], [0.15, 0.08], [0.125, 0.18], [0.05, 0.215], [0, 0.22]], 12, 1.08);
          cl.color = [0.03, 0.03, 0.03]; cl.box([0, 0.02, 0.152], [0.2, 0.02, 0.02]); cl.color = [0.46, 0.47, 0.5]; cl.box([0, -0.03, 0.155], [0.02, 0.2, 0.02]); cl.box([0, 0.02, 0.158], [0.22, 0.012, 0.012]); break;
        case 'veil': cl.color = [0.8, 0.78, 0.72]; cl.lathe([0, 0, -0.014], [[0.116, -0.03], [0.122, 0.04], [0.102, 0.097], [0.06, 0.124], [0, 0.132]], 10, 1.16);
          for (let i = 0; i < 6; i++) { const a0 = (200 + i * 23.3) * Math.PI / 180, a1 = (200 + (i + 1) * 23.3) * Math.PI / 180, q = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r * 1.1 - 0.014];
            const A = q(a0, 0.122, 0.04), B = q(a1, 0.122, 0.04), C = q(a1, 0.15, -0.2), D = q(a0, 0.15, -0.2), E = q(a1, 0.165, -0.43), F = q(a0, 0.165, -0.43);
            cl.quad(D, A, B, C); cl.quad(C, B, A, D); cl.quad(F, D, C, E); cl.quad(E, C, D, F); }
          cl.color = [0.8, 0.62, 0.25]; cl.lathe([0, 0, -0.012], [[0.124, 0.05], [0.126, 0.062], [0.122, 0.074]], 12, 1.15); break;
        case 'kettle': cl.color = [0.4, 0.41, 0.44]; cl.lathe([0, 0, 0], [[0.205, -0.015], [0.13, 0.045], [0.112, 0.115], [0.06, 0.17], [0, 0.195]], 12, 1.1); cl.box([0, 0.12, 0], [0.012, 0.16, 0.24], 0.5, 0.35); cl.lathe([0, 0, 0], [[0.13, 0.043], [0.205, -0.017]], 12, 1.1); break;
      }
      cl.pop();
    }, trs([h.x, h.y, h.z]));
    return rigid(g, rig.head);
  });
}

export const HANGING = new Set(['basket', 'bucket', 'jug', 'bundle']), LEFT_HAND = new Set(['basket', 'bundle']);

// Hand props are modelled round the grip: a held shaft runs along z (thumb side forward) at the rest pose.
function carryShape(carry) {
  const wood = [0.66, 0.52, 0.38], iron = [0.32, 0.32, 0.35];
  return b => {
    const arc = (r, y0, rr, col) => { b.color = col; for (let i = 0; i < 6; i++) { const a0 = i * Math.PI / 6, a1 = (i + 1) * Math.PI / 6; b.rod([Math.cos(a0) * r, y0 + Math.sin(a0) * -y0, 0], [Math.cos(a1) * r, y0 + Math.sin(a1) * -y0, 0], rr, 4); } };
    switch (carry) {
      case 'basket': b.color = [0.72, 0.58, 0.36]; b.lathe([0, 0, 0], [[0.13, -0.42], [0.19, -0.24], [0.17, -0.24], [0.11, -0.4], [0, -0.4]], 10, 0.8); arc(0.17, -0.24, 0.01, [0.72, 0.58, 0.36]);
        b.color = [0.9, 0.86, 0.76]; b.blob([0, -0.27, 0], [0.14, 0.05, 0.11], 3, 0.3, 3, 7); break;
      case 'bucket': b.color = wood; b.lathe([0, 0, 0], [[0.11, -0.5], [0.14, -0.26], [0.125, -0.26], [0.1, -0.48], [0, -0.48]], 10); arc(0.13, -0.26, 0.007, iron); break;
      case 'jug': b.color = [0.66, 0.42, 0.3]; b.lathe([0, -0.36, 0], [[0.055, 0], [0.1, 0.08], [0.095, 0.17], [0.045, 0.25], [0.05, 0.3], [0.035, 0.3], [0, 0.26]], 9); b.rod([0, -0.06, 0], [0, 0, 0], 0.008, 4); break;
      case 'bundle': b.color = [0.78, 0.7, 0.56]; b.blob([0, -0.24, 0], [0.17, 0.2, 0.15], 5, 0.25, 4, 7); b.blob([0, -0.03, 0], [0.04, 0.04, 0.04], 6, 0.3, 2, 5); break;
      case 'staff': b.color = wood; b.rod([0, 0, -0.95], [0, 0, 0.55], 0.017, 5); break;
      case 'hammer': b.color = wood; b.rod([0, 0, -0.1], [0, 0, 0.3], 0.016, 5); b.color = iron; b.box([0, 0, 0.3], [0.06, 0.15, 0.07]); break;
      case 'axe': b.color = wood; b.rod([0, 0, -0.25], [0, 0, 0.5], 0.017, 5); b.color = iron; b.box([0, -0.08, 0.47], [0.025, 0.2, 0.11], 1, 0.4); break;
      case 'spade': b.color = wood; b.rod([0, 0, -0.9], [0, 0, 0.35], 0.018, 5); b.color = iron; b.box([0, 0, -1.02], [0.2, 0.015, 0.26]); break;
      case 'spear': case 'pike': { const L = carry === 'pike' ? 1.6 : 1.05; b.color = wood; b.rod([0, 0, -0.95], [0, 0, L], 0.016, 5); b.color = [0.5, 0.51, 0.55]; b.push(trs([0, 0, L], euler(90, 0, 0))); b.lathe([0, 0, 0], [[0.02, 0], [0.032, 0.06], [0, 0.3]], 4); b.pop(); break; }
      case 'pitchfork': b.color = wood; b.rod([0, 0, -0.95], [0, 0, 0.55], 0.016, 5); b.color = iron; b.box([0, 0, 0.56], [0.19, 0.016, 0.02]); for (const x of [-0.09, 0, 0.09]) b.rod([x, 0, 0.56], [x, 0.015, 0.86], 0.008, 4, 0.003); break;
      case 'sword': b.color = [0.5, 0.51, 0.55]; b.box([0, 0, 0.5], [0.012, 0.05, 0.78], 0.5, 1); b.box([0, 0, 0.91], [0.008, 0.03, 0.06], 0.2, 1);
        b.color = [0.72, 0.58, 0.3]; b.box([0, 0, 0.1], [0.02, 0.18, 0.025]); b.blob([0, 0, -0.1], [0.024, 0.024, 0.024], 2, 0, 3, 6); b.color = wood; b.rod([0, 0, -0.09], [0, 0, 0.1], 0.014, 5); break;
      case 'crossbow': b.color = wood; b.box([0, 0.03, 0.18], [0.045, 0.05, 0.62]); b.color = iron;
        for (const s of [-1, 1]) { b.beam([0, 0.035, 0.45], [s * 0.2, 0.035, 0.4], 0.02, 0.03); b.beam([s * 0.2, 0.035, 0.4], [s * 0.32, 0.035, 0.28], 0.016, 0.026); }
        b.color = [0.8, 0.76, 0.66]; b.rod([-0.32, 0.04, 0.28], [0.32, 0.04, 0.28], 0.004, 3); break;
      case 'bow': b.color = wood; for (let i = 0; i < 8; i++) { const t0 = (i / 8 - 0.5) * 2.2, t1 = ((i + 1) / 8 - 0.5) * 2.2, q = t => [0, Math.sin(t) * 0.72, Math.cos(t) * 0.26 - 0.12]; b.rod(q(t0), q(t1), 0.012, 4); }
        b.color = [0.85, 0.82, 0.74]; b.rod([0, -0.64, 0], [0, 0.64, 0], 0.003, 3); break;
      case 'book': b.color = [0.5, 0.17, 0.16]; b.box([0, -0.1, 0.02], [0.05, 0.24, 0.18]); b.color = [0.9, 0.86, 0.74]; b.box([0, -0.1, 0.025], [0.038, 0.225, 0.18]); break;
      case 'toyhorse': b.color = [0.62, 0.45, 0.3]; b.box([0, -0.12, 0.02], [0.05, 0.07, 0.17]); for (const z of [-0.05, 0.09]) b.box([0, -0.2, z], [0.04, 0.1, 0.025]);
        b.box([0, -0.05, 0.11], [0.04, 0.12, 0.04]); b.box([0, -0.005, 0.15], [0.038, 0.045, 0.09]); b.color = [0.35, 0.26, 0.2]; b.box([0, -0.1, -0.075], [0.02, 0.09, 0.02]); break;
      case 'broom': b.color = wood; b.rod([0, 0, -1.0], [0, 0, 0.4], 0.015, 5);
        b.color = [0.9, 0.8, 0.55]; b.push(trs([0, 0, -1.0], euler(-90, 0, 0))); b.lathe([0, 0, 0], [[0.03, 0], [0.11, 0.3]], 7, 0.5); b.pop(); break;
    }
  };
}

/** The pack's brows slant down in a scowl: lay them nearly level. */
function calmBrows(part) {
  const g = part.clone(), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) - (Math.abs(P.getX(i)) - 0.033) * 0.3);
  return g;
}

/** Where a fist grips, relative to the hand joint, in model space at the rest pose. */
export const gripOffset = left => new V3(left ? -0.085 : 0.085, -0.03, 0.01);

/**
 * Dress a person: clothes, skin, hair, build, hat and carried thing.
 * @returns {{hang: null | {bone:number, local:V3, swing:number}}} what the simulation must move each frame
 */
export function dress(assets, crowd, actor, l, rng) {
  const p = l.male ? 'M_' : 'F_', s = actor.slot, rig = actor.rig, parts = assets.parts, tex = assets.tex;
  actor.scale = l.scale; actor.stoop = l.stoop;
  const texOf = outfit => TEX[outfit][outfit === 'Peasant' ? l.texPeasant : l.texRanger];
  // a dyed piece is drained of the texture's own colour and tinted, so it comes out exactly the colour on the sheet
  const D = l.dye || {};
  const cloth = (id, outfit, hsv, dye = null, k = 2.3) => {
    const part = parts[`${p}${outfit}_${id}`];
    if (dye) { crowd.addPart(s, part, tex[outfit === 'Peasant' ? 'peasant' : 'ranger'], [0, 0.12, 1], lin(dye, k)); return; }
    const name = texOf(outfit), lift = name.endsWith('_2') ? 1.9 : 1.3; crowd.addPart(s, part, tex[name], hsv, [lift, lift, lift]);
  };
  const cut = l.cut && !D.armL;
  if (cut) tailor(crowd, s, rig, parts, p, l, lin, [0.09, 0.01]);
  else if (D.armL) {          // a two-coloured coat: the wearer's right half and left half
    const part = parts[p + l.body + '_Body'], sg = Math.sign(rig.restWorldPos[rig.thighL].x) || -1, px = part.attributes.position;
    for (const left of [false, true]) crowd.addPart(s, cached(`half:${p}:${l.body}:${left}`, () => splitPart(part, null, left, v => px.getX(v) * sg > 0)), tex.peasant, [0, 0.12, 1], lin(left ? D.armL : D.body, 2.3));
  } else cloth('Body', l.body, l.hsvBody, D.body);
  if (!cut) cloth('Legs', l.legs, l.hsvLegs, D.legs);
  if (!cut || l.garb.some(g => g[0] === 'cuff')) cloth(l.feet === 'Ranger' ? 'Feet_Boots' : 'Feet', l.feet, [l.hsvLegs[0] * 0.3, 0.8, l.hsvLegs[2]], D.feet, 2.0);
  // the Ranger sleeves leave the upper arm bare in the texture itself, so their hue stays put or the skin would turn with it
  const under = b => Array.from({ length: rig.subtreeEnd[b] - b }, (_, i) => b + i);
  if (cut) { /* sleeves are part of the cut */ }
  else if (D.armL) {          // a two-coloured coat has a sleeve of each
    const part = parts[p + l.arms + '_Arms'], side = under(rig.upArmL);
    for (const left of [false, true]) crowd.addPart(s, cached(`sleeve:${p}:${l.arms}:${left}`, () => splitPart(part, side, left)), tex.peasant, [0, 0.12, 1], lin(left ? D.armL : D.arms, 2.3));
  } else if (!l.male && l.arms === 'Peasant') {   // the women's sleeves end in gloves: draw the hands bare
    const part = parts[p + 'Peasant_Arms'], hands = [...under(rig.handL), ...under(rig.handR)], split = inside => cached(`hands:${p}:${inside}`, () => splitPart(part, hands, inside));
    if (D.arms) crowd.addPart(s, split(false), tex.peasant, [0, 0.12, 1], lin(D.arms, 2.3)); else crowd.addPart(s, split(false), tex[texOf('Peasant')], l.hsvArms, [1.3, 1.3, 1.3]);
    crowd.addPart(s, split(true), null, [0, 1, 1], lin([0.86 * l.skin[0], 0.64 * l.skin[1], 0.5 * l.skin[2]].map(v => Math.min(1, v))));
  } else cloth('Arms', l.arms, l.arms === 'Ranger' ? [0, l.hsvArms[1], l.hsvArms[2]] : l.hsvArms, D.arms);
  if (l.bracer) cloth('Arms_Bracer', 'Ranger', [0, 0.8, 1]);
  if (l.belts) cloth('Body_Belts', 'Ranger', [0, 0.8, 1]);
  if (l.knee) cloth(l.male ? 'Feet_KneePads' : 'Feet_Kneepads', 'Ranger', [0, 0.8, 1]);
  if (l.pauldron) cloth(l.male ? 'Acc_Pauldron' : 'Acc_Pauldrons', 'Ranger', [0, 0.5, 1]);
  if (l.hat === 'hood') { if (l.hoodCol) crowd.addPart(s, parts[p + 'Ranger_Head_Hood'], tex.ranger, [0, 0.12, 1], lin(l.hoodCol, 2.2)); else crowd.addPart(s, parts[p + 'Ranger_Head_Hood'], tex[texOf('Ranger')], [l.hsvBody[0], l.hsvBody[1] * 0.8, 1], [1.2, 1.2, 1.2]); }
  for (const g of l.garb || []) wearGarb(crowd, s, rig, p, g, lin);

  // Clothing never cuts through the body: only the skin an outfit leaves uncovered is drawn at all.
  const skin = lin(l.skin), one = [0, 1, 1], skinTex = tex[l.male ? 'human_male' : 'human_female'];
  crowd.addPart(s, parts[p + 'Skin_Head'], skinTex, one, skin); crowd.addPart(s, parts[p + 'Skin_Chest'], skinTex, one, skin);
  if (cut) crowd.addPart(s, parts[p + 'Skin_Hand'], skinTex, one, skin);
  else if (l.arms === 'Peasant' && l.male) { crowd.addPart(s, parts[p + 'Skin_Forearm'], skinTex, one, skin); crowd.addPart(s, parts[p + 'Skin_Hand'], skinTex, one, skin); }
  crowd.addPart(s, parts[p + 'Eyes'], tex.eye_brown, one, [1, 1, 1]);
  const hairHsv = l.age === 'elder' ? [0, 0.1, 1] : one, hairTex = tex[l.hairTex ? 'hair_2' : 'hair_1'];
  crowd.addPart(s, cut ? cached('brows:' + p, () => calmBrows(parts[p + 'Brows'])) : parts[p + 'Brows'], hairTex, hairHsv, lin(l.hair, 0.8));
  const covered = ['hood', 'coif', 'kerchief', 'kettle', 'sallet', 'great', 'veil', 'cap'].includes(l.hat);
  if (!l.bald && !covered) crowd.addPart(s, parts[p + 'Hair'], hairTex, hairHsv, lin(l.hair));

  // build: thicken or slim each bone across its length
  const girth = []; for (let i = 0; i < rig.count; i++) girth.push([1, 1, 1]);
  const G = (bone, f) => { girth[bone] = [f, 1, f]; };
  G(rig.pelvis, l.torso * lerp(1, l.belly, 0.6)); G(rig.spine1, l.torso * l.belly); G(rig.spine2, l.torso * lerp(1, l.belly, 0.7)); G(rig.spine3, l.torso);
  const arm = l.limbs * (cut && l.male ? 0.88 : 1); G(rig.upArmL, arm); G(rig.upArmR, arm);   // the pack's men have a wrestler's shoulders G(rig.loArmL, l.limbs); G(rig.loArmR, l.limbs);
  G(rig.thighL, l.limbs * lerp(1, l.belly, 0.3)); G(rig.thighR, l.limbs * lerp(1, l.belly, 0.3)); G(rig.calfL, l.limbs); G(rig.calfR, l.limbs);
  G(rig.neck, lerp(1, l.torso, 0.5));
  for (let i = rig.head; i < rig.subtreeEnd[rig.head]; i++) girth[i] = [l.head, l.head, l.head];
  actor.girth = girth;

  const varies = l.hat === 'coif' || l.hat === 'flatcap' || l.hat === 'kerchief' || l.hat === 'felt' || l.hat === 'cap';
  crowd.addPart(s, hatGeometry(rig, p, l.hat), null, one, varies ? lin(l.hatColor) : [1, 1, 1]);

  let hang = null;
  if (l.carry !== 'none') {
    const left = LEFT_HAND.has(l.carry), hand = left ? rig.handL : rig.handR, off = gripOffset(left);
    if (HANGING.has(l.carry)) {
      // hangs straight down from the fist whatever the arm does: it rides the person's first free prop slot
      crowd.addPart(s, cached('hang:' + l.carry, () => rigid(piece(carryShape(l.carry)), RIG_BONES)), null);
      hang = { bone: hand, local: rig.restWorldRot[hand].inverse.rot(off), swing: rng.value };
    } else {
      const h = rig.restWorldPos[hand].add(off);
      crowd.addPart(s, cached(`held:${p}:${l.carry}`, () => rigid(piece(carryShape(l.carry), trs([h.x, h.y, h.z])), hand)), null);
    }
    if (left) actor.curlL = 0.85; else actor.curlR = 0.85;
    if (UPRIGHT[l.carry] && !actor.afterSolve) actor.afterSolve = a => bearUpright(a, UPRIGHT[l.carry]);
  }
  return { hang };
}

// Long shafts stand upright beside their bearer and a drawn sword points at the ground. up: which way the grip's thumb side
// goes; y: height of the fist; side, front: where it is held, in metres for a grown man.
const UPRIGHT = {
  spear: { up: 1, y: 1.0, side: 0.34, front: 0.14 }, pike: { up: 1, y: 1.0, side: 0.32, front: 0.16 }, staff: { up: 1, y: 1.0, side: 0.34, front: 0.14 }, pitchfork: { up: 1, y: 1.0, side: 0.34, front: 0.12 },
  bow: { up: 0, y: 0.92, side: 0.36, front: 0.14 }, sword: { up: -1, y: 0.97, side: 0.34, front: 0.08 },
};
function bearUpright(a, u) {
  const rig = a.rig, pose = a.pose, s = a.scale, q = a.rotation, sgn = Math.sign(rig.restWorldPos[rig.handR].x) || 1, hip = pose.wpos[rig.pelvis];
  const at = q.rot(new V3(sgn * u.side * s, 0, u.front * s)), bob = (hip.y - a.groundY - rig.hipHeight * s) * 0.5;
  const wrist = new V3(hip.x + at.x, a.groundY + u.y * s + bob + 0.02, hip.z + at.z);
  const turn = q.mul(u.up ? Q.fromTo(V3.forward, new V3(0, u.up, 0.03)) : Q.identity).mul(rig.restWorldRot[rig.handR]);
  pose.twoBoneIK(rig.upArmR, rig.loArmR, rig.handR, wrist, q.rot(new V3(sgn * 0.7, -0.6, -0.7)), 1, turn);
}

/** Move a hanging thing (basket, bucket) to the fist. Call after the body is solved. */
export function followHang(crowd, actor, hang, time) {
  const p = actor.pose, pos = p.wpos[hang.bone].add(p.wrot[hang.bone].rot(hang.local.mul(p.scale)));
  crowd.setProp(actor.slot, 0, pos, Q.euler(Math.sin(time * 3.1 + hang.swing) * 4, actor.yaw + hang.swing * 40, Math.sin(time * 2.3 + hang.swing) * 3), p.scale);
}
