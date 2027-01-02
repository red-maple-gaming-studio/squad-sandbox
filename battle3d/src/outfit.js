// Dresses one clan unit: the body shape, the skin its clothes leave bare, and everything it wears and carries. What a
// unit wears is written down in roster.js as a list of cuts and pieces (cut.js, gear.js); it is made once, merged by
// material, and shared by every copy of that unit on the field.
import * as THREE from '../../town/vendor/three.module.js';
import { trs, euler } from '../../town/src/world/meshbuilder.js';
import { rigid, RIG_BONES } from '../../town/src/people/crowd.js';
import { piece } from '../../town/src/people/wardrobe.js';
import { Bench, bodyOf, lin } from './cut.js';
import { COL } from './gear.js';

export { lin, COL };
const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const TALL = 1.05, SLIM = 0.93;     // drawn a little taller and slimmer than the base body

const cache = new Map();
const cached = (key, make) => { let g = cache.get(key); if (g === undefined) cache.set(key, g = make()); return g; };

/** The bow and its loose pieces live in the unit's own prop slots, so the scene can aim the bow and draw the string. */
export const BOW = { stave: 0, stringA: 1, stringB: 2, arrow: 3, belly: 0.15 };
function bowPieces(o) {
  const col = o.col, tip = o.tip, str = o.string || [0.9, 0.86, 0.76], curl = o.curl ?? 0.5;
  return {
    stave: cached(`bow:${col}:${tip}:${curl}`, () => rigid(piece(m => {
      m.color = col; const N = 18, at = u => [0, u * tip, -BOW.belly * ((1 + curl) * u * u - curl * u ** 8)], r = u => 0.0165 - 0.0095 * Math.abs(u) ** 1.5;
      for (let i = 0; i < N; i++) { const u = i / N * 2 - 1, v = (i + 1) / N * 2 - 1; m.color = mulc(col, i % 2 ? 1 : 0.9); m.rod(at(u), at(v), r(u), 7, r(v)); }
      m.color = COL.leather; m.rod([0, -0.06, 0], [0, 0.06, 0], 0.0205, 9); for (const s of [-1, 1]) { m.color = mulc(col, 0.6); m.rod(at(s * 0.5), at(s * 0.54), 0.0165, 7); m.rod(at(s * 0.97), at(s), 0.0105, 6); }
    }), RIG_BONES + BOW.stave)),
    stringA: cached('bow:sa' + str, () => rigid(piece(m => { m.color = str; m.rod([0, 0, 0], [0, 0, 1], 0.0035, 4); }), RIG_BONES + BOW.stringA)),
    stringB: cached('bow:sb' + str, () => rigid(piece(m => { m.color = str; m.rod([0, 0, 0], [0, 0, 1], 0.0035, 4); }), RIG_BONES + BOW.stringB)),
    arrow: cached('bow:arrow' + o.fletch, () => rigid(piece(m => {
      m.color = COL.bamboo; m.rod([0, 0, 0], [0, 0, 0.74], 0.006, 5); m.color = COL.steel; m.push(trs([0, 0, 0.74], euler(90, 0, 0))); m.lathe([0, 0, 0], [[0.014, 0], [0, 0.06]], 5); m.pop();
      m.color = o.fletch || [0.8, 0.3, 0.3]; m.box([0, 0, 0.06], [0.004, 0.045, 0.1]); m.box([0, 0, 0.06], [0.045, 0.004, 0.1]);
    }), RIG_BONES + BOW.arrow)),
  };
}
/** Something a caster sends: a small bright ball in prop slot 0. */
const orbPiece = () => cached('orb', () => rigid(piece(m => { m.blob([0, 0, 0], [0.07, 0.07, 0.07], 3, 0.15, 4, 7); }), RIG_BONES));
const pouchPiece = () => cached('pouch', () => rigid(piece(m => { m.color = COL.linen; m.blob([0, 0, 0], [0.06, 0.07, 0.06], 5, 0.25, 4, 6); m.color = COL.leather; m.blob([0, 0.07, 0], [0.025, 0.02, 0.025], 5, 0.2, 2, 5); }), RIG_BONES));

/** The pack's brows slant down in a scowl: lay them nearly level. */
function calmBrows(part) { const g = part.clone(), P = g.attributes.position; let mid = 0; for (let i = 0; i < P.count; i++) mid += P.getY(i) / P.count; for (let i = 0; i < P.count; i++) P.setY(i, mid + (P.getY(i) - (Math.abs(P.getX(i)) - 0.033) * 0.34 - mid) * 0.62); return g; }

/**
 * Dress a unit. `d` is one entry of the roster (see roster.js).
 * @returns what the unit holds, for the animation: { right, left, props, bowTip }
 */
export function dressUnit(assets, crowd, actor, d) {
  const p = d.female ? 'F_' : 'M_', s = actor.slot, rig = actor.rig, parts = assets.parts, tex = assets.tex, one = [0, 1, 1], B = d.build || {};
  actor.scale = (B.scale ?? 1) * TALL; actor.stoop = B.stoop ?? 0; actor.settle = true; actor.headLift = B.lift ?? 30;
  crowd.mirror(s);   // the baked rig is left-handed: turned over, its R bones are the unit's own right, as on the sheets

  // what it wears, made once
  for (const { tex: t, geometry } of cached('unit:' + d.id, () => { const b = new Bench(bodyOf(assets, p)); d.wear(b); return b.finish(); })) crowd.addPart(s, geometry, t);

  // skin: only what the outfit leaves bare is drawn at all
  const skin = lin(d.skin || [1, 0.95, 0.9], d.skinGain || 1), skinTex = tex[d.female ? 'human_female' : 'human_male'], skinHsv = d.skinHsv || one;
  for (const name of d.bare || ['Head', 'Chest', 'Hand']) crowd.addPart(s, parts[p + 'Skin_' + name], skinTex, skinHsv, skin);
  if (!d.faceless) {
    crowd.addPart(s, parts[p + 'Eyes'], tex.eye_brown, one, d.eyes || [1, 1, 1]);
    if (!d.noBrows) crowd.addPart(s, cached('brows:' + p, () => calmBrows(parts[p + 'Brows'])), tex.hair_1, one, mulc(lin(d.hair || [0.45, 0.4, 0.36]), 0.9));
  }

  // build: thicken or slim each bone across its length
  const girth = []; for (let i = 0; i < rig.count; i++) girth.push([1, 1, 1]);
  const G = (bone, f) => { girth[bone] = [f, 1, f]; }, torso = (B.torso ?? 1) * SLIM, belly = B.belly ?? 1, limbs = (B.limbs ?? 1) * SLIM, head = B.head ?? 1, arms = limbs * (B.arms ?? 0.86);
  G(rig.pelvis, torso * (1 + (belly - 1) * 0.6)); G(rig.spine1, torso * belly); G(rig.spine2, torso * (1 + (belly - 1) * 0.7)); G(rig.spine3, torso); G(rig.neck, 1 + (torso - 1) * 0.5);
  for (const b of [rig.upArmL, rig.upArmR, rig.loArmL, rig.loArmR]) G(b, arms); G(rig.calfL, limbs); G(rig.calfR, limbs);
  G(rig.thighL, limbs * (1 + (belly - 1) * 0.3)); G(rig.thighR, limbs * (1 + (belly - 1) * 0.3));
  for (let i = rig.head; i < rig.subtreeEnd[rig.head]; i++) girth[i] = [head, head, head];
  if (B.hands) for (const h of [rig.handL, rig.handR]) for (let i = h; i < rig.subtreeEnd[h]; i++) girth[i] = [B.hands, B.hands, B.hands];
  actor.girth = girth;

  const held = { right: d.right || null, left: d.left || null, props: {}, bowTip: 0 };
  if (d.bow) { const b = bowPieces(d.bow); for (const k of ['stave', 'stringA', 'stringB', 'arrow']) crowd.addPart(s, b[k], null); held.left = 'bow'; held.bowTip = d.bow.tip; }
  if (d.orb) { crowd.addPart(s, orbPiece(), null, one, d.orb); held.props.orb = d.orb; }
  if (d.pouch) { crowd.addPart(s, pouchPiece(), null); held.props.pouch = true; }
  return held;
}
export { THREE };
