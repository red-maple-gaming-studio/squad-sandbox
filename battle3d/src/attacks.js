// How each kind of unit holds what it carries, and its attack: a short track keyed by hand (wind-up, contact,
// recoil, recovery), like the duel in the market town. None of this is motion capture. Positions are in the unit's
// own space, metres for a body of scale 1: x to its right, y up from the ground, z ahead.
import { Track } from '../../town/src/scenes/puppet.js';

// one frame of a kit, as numbers: lean and twist (degrees), drop and fwd (metres the hips sink and travel),
// right grip and what it holds points along, left grip and its direction, how much each arm is taken over (0 leaves
// the recorded motion alone), and snap (1 = the weapon's striking part is brought exactly onto the target)
export const N = 19, LEAN = 0, TWIST = 1, DROP = 2, FWD = 3, GR = 4, AR = 7, GL = 10, AL = 13, WR = 16, WL = 17, SNAP = 18;
const flat = o => [o.lean, o.twist, o.drop, o.fwd, ...o.R, ...o.aR, ...o.L, ...o.aL, o.wR, o.wL, o.snap];
const REST = { lean: 0, twist: 0, drop: 0, fwd: 0, R: [0.26, 1.0, 0.15], aR: [0, 0.3, 1], L: [-0.26, 1.0, 0.15], aL: [0, 0, 1], wR: 0, wL: 0, snap: 0 };

/**
 * @param o.hold    how the unit stands and walks with its things
 * @param o.keys    [time, changes, 'hit'?] in order; the last one returns to the hold
 * @param o.cue     seconds into the attack when the blow lands or the shot leaves
 * @param o.len     metres from the right fist to the part of the weapon that lands
 * @param o.contact metres ahead of the unit that part is at the cue (so the unit knows how close to walk)
 */
function kit(o) {
  const hold = { ...REST, ...o.hold }, track = new Track(N, o.keys[o.keys.length - 1][0] + 0.01);
  let cur = hold; track.key(0, ...flat(hold));
  for (const [t, change, hit] of o.keys) { cur = change === 'hold' ? hold : { ...cur, ...change }; track[hit ? 'hit' : 'key'](t, ...flat(cur)); }
  return { ...o, hold: flat(hold), track, length: o.keys[o.keys.length - 1][0] };
}

// at rest the shield hangs at the left side, turned out and a little forward; in a fight it comes up in front
const SHIELD = { L: [-0.33, 0.97, 0.1], aL: [-0.84, 0.06, 0.55], wL: 1 }, GUARD = { L: [-0.2, 1.2, 0.42], aL: [0.05, 0.1, 1] };

export const KITS = {
  // a cut from the shoulder, behind the shield
  sword: kit({ ranged: false, len: 0.82, contact: 1.62, cue: 0.62, sound: 'steel',
    hold: { R: [0.34, 0.83, 0.07], aR: [0.22, -0.86, 0.42], wR: 1, ...SHIELD },
    keys: [[0.36, { twist: 30, lean: 2, R: [0.36, 1.6, -0.02], aR: [0.2, 0.72, -0.66], ...GUARD }],
      [0.62, { lean: 14, twist: -22, fwd: 0.3, drop: 0.06, R: [0.1, 1.3, 0.58], aR: [-0.3, 0.2, 0.93], snap: 1 }, 'hit'], [0.72, {}],
      [1.0, { lean: 8, twist: -6, fwd: 0.2, drop: 0.02, R: [0.22, 1.3, 0.44], aR: [-0.1, 0.55, 0.82], snap: 0 }], [1.5, 'hold']] }),
  // an overhead chop
  axe: kit({ ranged: false, len: 0.42, contact: 1.36, cue: 0.68, sound: 'chop',
    hold: { R: [0.34, 0.82, 0.07], aR: [0.3, -0.6, 0.66], wR: 1, ...SHIELD },
    keys: [[0.4, { twist: 26, lean: -6, R: [0.3, 1.75, -0.1], aR: [0, 0.6, -0.8], ...GUARD }],
      [0.68, { lean: 20, twist: -20, fwd: 0.35, drop: 0.1, R: [0.15, 1.2, 0.62], aR: [0, -0.25, 0.97], snap: 1 }, 'hit'], [0.8, {}],
      [1.12, { lean: 8, twist: -4, fwd: 0.2, drop: 0.03, R: [0.25, 1.15, 0.4], aR: [0, 0.5, 0.86], snap: 0 }], [1.6, 'hold']] }),
  // the pike comes down level, the left hand takes the shaft, and both drive it home
  pike: kit({ ranged: false, len: 0.9, contact: 1.54, cue: 0.82, sound: 'shieldWood', shaftL: 0.4,
    hold: { R: [0.31, 1.26, 0.19], aR: [0, 1, 0.0], wR: 1 },
    keys: [[0.46, { twist: 34, lean: -4, fwd: -0.08, R: [0.3, 1.12, -0.3], aR: [0, 0.05, 1], wL: 1 }],
      [0.82, { twist: -24, lean: 16, fwd: 0.35, drop: 0.1, R: [0.2, 1.15, 0.3], aR: [0, -0.02, 1], snap: 1 }, 'hit'], [0.96, {}],
      [1.36, { twist: 10, lean: 4, fwd: 0.1, drop: 0.02, R: [0.3, 1.12, -0.15], aR: [0, 0.1, 1], snap: 0 }], [1.95, 'hold']] }),
  // from the saddle: an overhand thrust past the horse's neck
  rider: kit({ ranged: false, len: 1.38, contact: 1.9, cue: 0.74, sound: 'shieldWood',
    hold: { R: [0.42, 1.14, 0.24], aR: [0, 1, 0.0], wR: 1, L: [-0.36, 1.1, 0.2], aL: [-0.84, 0.06, 0.55], wL: 1 },
    keys: [[0.42, { twist: 28, lean: -4, R: [0.38, 1.5, -0.3], aR: [0, -0.1, 1] }],
      [0.74, { twist: -22, lean: 18, R: [0.3, 1.34, 0.42], aR: [0, -0.3, 0.95], snap: 1 }, 'hit'], [0.88, {}],
      [1.22, { twist: 6, lean: 6, R: [0.36, 1.36, 0.0], aR: [0, 0.2, 1], snap: 0 }], [1.75, 'hold']] }),
  // raise, draw to the cheek, hold, loose
  bow: kit({ ranged: true, cue: 1.25, sound: 'whoosh', drawFrom: 0.5,
    hold: { L: [-0.37, 0.9, 0.14], aL: [0, 1, 0.1], wL: 1 },
    keys: [[0.5, { twist: 38, L: [-0.14, 1.42, 0.6], aL: [0, 1, 0], R: [-0.1, 1.4, 0.44], aR: [0, 0, 1], wR: 1 }],
      [1.0, { twist: 48, lean: -3, R: [0.14, 1.46, -0.02] }], [1.25, {}], [1.38, { R: [0.24, 1.46, -0.18] }],
      [1.8, { twist: 18, lean: 0, L: [-0.26, 1.2, 0.4], R: [0.25, 1.1, 0.1], wR: 0.4 }], [2.3, 'hold']] }),
  // the staff goes up, then points; what it sends leaves its head
  staff: kit({ ranged: true, cue: 0.9, sound: 'whoosh', cast: true,
    hold: { R: [0.33, 1.14, 0.18], aR: [-0.02, 1, 0], wR: 1 },
    keys: [[0.5, { lean: -6, twist: 14, R: [0.32, 1.5, 0.15], aR: [0, 1, -0.15], L: [-0.25, 1.35, 0.3], aL: [0, 0.3, 1], wL: 1 }],
      [0.86, { lean: 12, twist: -14, fwd: 0.15, R: [0.25, 1.3, 0.6], aR: [0, 0.75, 0.66] }, 'hit'], [1.06, {}],
      [1.5, { lean: 2, twist: 0, fwd: 0, R: [0.3, 1.15, 0.3], aR: [0, 1, 0], wL: 0.4 }], [2.0, 'hold']] }),
  // a pouch of herbs and powder, thrown overarm
  throw: kit({ ranged: true, cue: 0.82, sound: 'whoosh', toss: true,
    hold: {},
    keys: [[0.5, { twist: 30, lean: -8, R: [0.38, 1.55, -0.3], aR: [0, 1, 0], wR: 1 }],
      [0.8, { twist: -24, lean: 14, fwd: 0.15, R: [0.2, 1.55, 0.55], aR: [0, 0.3, 1] }, 'hit'], [1.0, { R: [0.15, 1.2, 0.5] }],
      [1.5, 'hold']] }),
  // the same with the left hand, when the right one is full
  throwL: kit({ ranged: true, cue: 0.82, sound: 'whoosh', toss: true, left: true,
    hold: {},
    keys: [[0.5, { twist: -30, lean: -8, L: [-0.38, 1.5, -0.25], aL: [0, 0, 1], wL: 1 }],
      [0.8, { twist: 24, lean: 14, fwd: 0.15, L: [-0.2, 1.5, 0.52], aL: [0, 0, 1] }, 'hit'], [1.0, { L: [-0.15, 1.2, 0.5] }],
      [1.5, 'hold']] }),
  // both fists from overhead; at rest they steady the coffin from below
  smash: kit({ ranged: false, len: 0.02, contact: 1.0, cue: 0.94, sound: 'thudKnee', ground: true,
    hold: { R: [0.33, 0.88, -0.2], aR: [0, 0.2, 1], L: [-0.33, 0.88, -0.2], aL: [0, 0.2, 1], wR: 1, wL: 1 },
    keys: [[0.6, { lean: -12, R: [0.25, 1.95, 0.1], aR: [0, 1, 0], L: [-0.25, 1.95, 0.1], aL: [0, 1, 0], wR: 1, wL: 1 }],
      [0.94, { lean: 42, drop: 0.16, fwd: 0.3, R: [0.14, 0.8, 0.72], aR: [0, -0.3, 1], L: [-0.14, 0.8, 0.72], aL: [0, -0.3, 1], snap: 1 }, 'hit'], [1.12, {}],
      [1.6, { lean: 16, drop: 0.06, fwd: 0.1, R: [0.25, 1.0, 0.4], L: [-0.25, 1.0, 0.4], snap: 0 }], [2.2, 'hold']] }),
};
/** What a hand that carries something hanging (a lantern, herbs, a box) does whatever the kit says. */
export const CARRY = { L: [-0.34, 0.84, 0.06], R: [0.34, 0.84, 0.06], aL: [0, 0, 1] };
