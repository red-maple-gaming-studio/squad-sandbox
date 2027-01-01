// The fight in the middle of the square: a sixteen-second choreographed loop for two armoured fighters.
// Sword and blue kite shield against war hammer and red round shield. Port of Duel.cs. The fight is keyed by hand
// (the tracks below), not motion capture; the puppets add the weight.
import { V3, Q, RAD, clamp, clamp01, repeat } from '../core/umath.js';
import { trs, euler } from '../world/meshbuilder.js';
import { rigid } from '../people/crowd.js';
import { piece, applyRole } from '../people/wardrobe.js';
import { Puppet, Track, GRIP_R, GRIP_L } from './puppet.js';

export const LENGTH = 16;
// how far along the weapon (hand widths from the fist, before the fighter's scale) the part that lands is
const SWORD_REACH = 0.92, HAMMER_REACH = 0.96, HAMMER_HEAD = 0.84;
// where the missed hammer blow lands, in arena metres (a little under the cobbles, so the head is pressed onto them)
const ROAD_HIT = new V3(0.72, 0.03, -0.12);
const SPACE = -0.5;
const STEP_TIME = 0.24, STEP_LEAD = 0.16, HOP_AT = 0.42;
// a blow rests on what it hit for this long before the arm draws it back
const DWELL = 0.07;
// the hips are keyed this much ahead of the arms: a heavy body takes that long to answer, and a blow needs it there
const BODY_LEAD = 0.08;
// cue kinds
const SWORD_ON_SHIELD = 0, HAMMER_ON_SHIELD = 1, HAMMER_ON_ROAD = 2, WHOOSH = 3, KNEE = 4, HEAVY_HIT = 5;

const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const rnd = (a, b) => a + (b - a) * Math.random();
function slerpDir(a, b, t) {
  const th = Math.acos(clamp(a.dot(b), -1, 1));
  if (th < 1e-4) return V3.lerp(a, b, t).normalized;
  const s = Math.sin(th); return a.mul(Math.sin((1 - t) * th) / s).add(b.mul(Math.sin(t * th) / s)).normalized;
}

// ---------- the shapes a weapon must stay out of ----------
// Points on each weapon that are tested: [x, y, z, radius] in the weapon's own metres (z along the blade or shaft, x
// across the hand: the hammer head's long axis). The sword is its hilt and blade; the hammer is its shaft, the
// head with its two faces and corners, and the top spike.
const SWORD_POINTS = [[0, 0, -0.1, 0.028], [0, 0, 0.04, 0.03], [0, 0, 0.94, 0.004], [0, 0, 0.86, 0.012], [0, 0, 0.76, 0.02], [0, 0, 0.64, 0.024], [0, 0, 0.52, 0.025], [0, 0, 0.4, 0.025], [0, 0, 0.28, 0.025], [0, 0, 0.16, 0.025]];
const HAMMER_POINTS = [[0, 0, 0.98, 0.006], [0, 0, 0.84, 0.04], [0.075, 0, 0.84, 0.035], [-0.075, 0, 0.84, 0.035], [0, 0, 0.68, 0.024], [0, 0, 0.52, 0.02], [0, 0, 0.36, 0.02], [0, 0, 0.2, 0.02], [0, 0, -0.13, 0.02]];
for (const x of [-0.1, 0.1]) for (const y of [-0.035, 0.035]) for (const z of [0.8, 0.88]) HAMMER_POINTS.push([x, y, z, 0.022]);
// Shields are described in their own space: the board lies in x-z and its painted face looks along +y.
const SHIELD_BACK = 0.05, SHIELD_MID = 0.09;
const KITE = [[-0.26, 0.3], [0, 0.36], [0.26, 0.3], [0.24, 0.0], [0.13, -0.36], [0, -0.58], [-0.13, -0.36], [-0.24, 0.0]], KITE_MID = [0, -0.05];
const ROUND = [[0, 0.18], [0.06, 0.165], [0.09, 0.122], [0.2, 0.11], [0.365, 0.078]];        // [radius, height of the face], boss in the middle
/** For a point over a shield: metres inside the rim (negative outside), height of the face there, and the way out to the nearest rim. */
function roundFace(x, z) {
  const r = Math.hypot(x, z), k = r > 1e-5 ? 1 / r : 0; let face = 0.075;
  for (let i = 0; i + 1 < ROUND.length; i++) { const a = ROUND[i], b = ROUND[i + 1]; if (r >= a[0] && r <= b[0]) face = a[1] + (b[1] - a[1]) * (r - a[0]) / (b[0] - a[0]); }
  return { inside: 0.365 - r, face, outX: x * k, outZ: z * k };
}
function kiteFace(x, z) {
  let inside = false, near = 1e9, outX = 0, outZ = 0, face = 0.075;
  for (let i = 0; i < KITE.length; i++) {
    const a = KITE[i], b = KITE[(i + 1) % KITE.length], ex = b[0] - a[0], ez = b[1] - a[1];
    if ((a[1] > z) !== (b[1] > z) && x < ex * (z - a[1]) / ez + a[0]) inside = !inside;
    const t = clamp01(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)), dx = a[0] + ex * t - x, dz = a[1] + ez * t - z, d = Math.hypot(dx, dz);
    if (d < near) { near = d; outX = dx / (d || 1); outZ = dz / (d || 1); }
    // the face is a low pyramid: its height is the share of the middle point in the facet the point is over
    const mx = KITE_MID[0], mz = KITE_MID[1], den = (a[1] - b[1]) * (mx - b[0]) + (b[0] - a[0]) * (mz - b[1]);
    const wm = ((a[1] - b[1]) * (x - b[0]) + (b[0] - a[0]) * (z - b[1])) / den, wa = ((b[1] - mz) * (x - b[0]) + (mx - b[0]) * (z - b[1])) / den;
    if (wm >= 0 && wa >= 0 && wm + wa <= 1) face = 0.075 + 0.05 * wm + 0.012;
  }
  return inside ? { inside: near, face, outX, outZ } : { inside: -near, face: 0.075, outX: -outX, outZ: -outZ };
}

export class Duel {
  constructor(game) {
    this.game = game;
    const spot = game.plan.duelSpot;
    /** The middle of the arena; the keyed positions are metres from here. */
    this.origin = new V3(spot.x, game.plan.groundY(spot.x, spot.z), spot.z);
    this.a = this.fighter(true); this.b = this.fighter(false);          // a: sword, b: hammer
    this.a.leftLeads = true; this.b.leftLeads = true;
    this.a.shieldUp = V3.up;                                             // the kite hangs point down, whatever the forearm does
    // quick feet: the keyed lunges and the sidestep cover ground faster than an easy step can follow
    for (const p of [this.a, this.b]) { p.stepTime = STEP_TIME; p.stepChase = true; p.stepLead = STEP_LEAD; p.stepLeadMax = 0.4; p.hopAt = HOP_AT; }
    this.cues = []; this.time = 0; this.prev = 0; this.armTime = 0;
    this.shapeA = null; this.shapeB = null;            // each fighter's shield and body as last solved
    this.headA = this.origin.clone(); this.headB = this.origin.clone();
    this.a.constrainR = (grip, aim) => this.keepOut(this.a, true, grip, aim); this.b.constrainR = (grip, aim) => this.keepOut(this.b, false, grip, aim);
    const cue = (t, kind) => this.cues.push({ t, kind });

    // body: x, z (arena metres; fighters face each other along x), facing offset, hip height, lean, twist, side bend, kneel
    const bodyA = this.bodyA = new Track(8, LENGTH), bodyB = this.bodyB = new Track(8, LENGTH);
    // arms: right grip (x right, y up, z forward, body space), weapon direction, left grip, shield normal, aim weight (0 none, >0 snap the weapon head to the target)
    const armsA = this.armsA = new Track(13, LENGTH), armsB = this.armsB = new Track(13, LENGTH);

    // ---- guard, measuring each other
    bodyA.key(0.0, -1.25, 0.0, 0, 0.93, 6, 12, 0, 0).key(0.9, -1.12, 0.12, 0, 0.92, 7, 14, 0, 0);
    bodyB.key(0.0, 1.25, 0.0, 0, 0.93, 6, 10, 0, 0).key(0.9, 1.18, -0.1, 0, 0.92, 7, 12, 0, 0);
    armsA.key(0.0, 0.28, 1.06, 0.36, -0.2, 0.82, 0.5, -0.2, 1.2, 0.42, 0.1, 0.1, 1, 0).key(0.9, 0.3, 1.1, 0.34, -0.15, 0.85, 0.45, -0.2, 1.22, 0.44, 0.1, 0.1, 1, 0);
    armsB.key(0.0, 0.32, 1.0, 0.3, 0.05, 0.9, 0.4, -0.2, 1.16, 0.42, 0.1, 0.05, 1, 0).key(0.9, 0.32, 1.02, 0.3, 0.05, 0.9, 0.4, -0.2, 1.18, 0.44, 0.1, 0.05, 1, 0);

    // ---- pressure: three sword blows drive the hammer man back
    bodyA.key(1.3, -1.0, 0.1, 0, 0.93, 2, 34, 0, 0).hit(1.62, -0.5, 0.05, 0, 0.88, 14, -22, 0, 0).key(1.9, -0.5, 0.05, 0, 0.9, 8, -6, 0, 0)
         .key(2.3, -0.42, 0.0, 0, 0.92, 4, -30, 0, 0).hit(2.62, 0.0, -0.05, 0, 0.88, 12, 24, 0, 0).key(2.9, 0.0, -0.05, 0, 0.9, 8, 10, 0, 0)
         .key(3.25, 0.05, 0.0, 0, 0.9, 4, 30, 0, 0).hit(3.55, 0.55, 0.0, 0, 0.84, 18, -14, 0, 0).key(3.95, 0.45, 0.0, 0, 0.9, 8, 4, 0, 0);
    armsA.key(1.3, 0.36, 1.62, -0.02, 0.2, 0.72, -0.66, -0.2, 1.22, 0.42, 0.1, 0.1, 1, 0).hit(1.62, 0.1, 1.3, 0.58, -0.3, 0.2, 0.93, -0.24, 1.15, 0.34, 0.3, 0.1, 0.95, 1)
         .key(1.9, 0.22, 1.3, 0.44, -0.1, 0.55, 0.82, -0.22, 1.2, 0.4, 0.1, 0.1, 1, 0)
         .key(2.3, -0.12, 1.42, 0.1, -0.85, 0.35, -0.3, -0.26, 1.18, 0.36, 0.2, 0.1, 0.97, 0).hit(2.62, 0.2, 1.2, 0.58, 0.35, 0.05, 0.93, -0.24, 1.15, 0.34, 0.3, 0.1, 0.95, 1)
         .key(2.9, 0.26, 1.2, 0.42, 0.1, 0.5, 0.86, -0.22, 1.2, 0.4, 0.1, 0.1, 1, 0)
         .key(3.25, 0.34, 1.18, -0.08, 0.0, 0.12, 1, -0.22, 1.24, 0.44, 0.1, 0.1, 1, 0).hit(3.55, 0.16, 1.22, 0.62, -0.08, 0.02, 1, -0.26, 1.16, 0.3, 0.3, 0.1, 0.95, 1)
         .key(3.95, 0.28, 1.1, 0.36, -0.15, 0.8, 0.55, -0.2, 1.22, 0.44, 0.1, 0.1, 1, 0);
    bodyB.key(1.35, 1.15, -0.08, 0, 0.9, 2, 4, 0, 0).hit(1.62, 1.2, -0.05, 0, 0.88, -6, -8, 0, 0).key(1.95, 1.62, 0.0, 0, 0.9, 4, 6, 0, 0)
         .hit(2.62, 1.7, 0.0, 0, 0.87, -7, -10, 0, 0).key(2.95, 2.12, 0.05, 0, 0.9, 4, 6, 0, 0)
         .hit(3.55, 2.2, 0.05, 0, 0.86, -9, -14, 0, 0).key(3.95, 2.55, 0.0, 0, 0.9, 2, 4, 0, 0);
    armsB.key(1.35, 0.34, 1.02, 0.26, 0.1, 0.9, 0.35, -0.1, 1.38, 0.48, 0.1, 0.3, 0.95, 0).hit(1.62, 0.34, 1.0, 0.2, 0.1, 0.92, 0.3, -0.08, 1.36, 0.4, 0.15, 0.3, 0.95, 0)
         .key(1.95, 0.34, 1.02, 0.24, 0.1, 0.9, 0.35, -0.16, 1.26, 0.44, 0.1, 0.1, 1, 0)
         .hit(2.62, 0.34, 1.0, 0.2, 0.1, 0.92, 0.3, -0.2, 1.14, 0.42, -0.1, -0.1, 0.99, 0).key(2.95, 0.34, 1.02, 0.24, 0.1, 0.9, 0.35, -0.16, 1.2, 0.44, 0.1, 0.05, 1, 0)
         .hit(3.55, 0.36, 1.0, 0.16, 0.1, 0.92, 0.3, -0.1, 1.22, 0.4, 0.2, 0.05, 0.98, 0).key(3.95, 0.34, 1.04, 0.26, 0.1, 0.9, 0.35, -0.18, 1.18, 0.44, 0.1, 0.05, 1, 0);
    cue(1.62, 0); cue(2.62, 0); cue(3.55, 0);

    // ---- the hammer man answers with everything he has; the swordsman slips aside and the blow breaks cobbles
    bodyB.key(4.35, 2.4, 0.0, 0, 0.94, -12, 30, 0, 0).key(4.8, 2.15, 0.0, 0, 0.95, -14, 34, 0, 0).hit(5.2, 1.55, 0.0, 0, 0.7, 52, -18, 0, 0)
         .key(5.45, 1.55, 0.0, 0, 0.72, 46, -14, 0, 0).key(6.2, 1.6, 0.0, 0, 0.78, 36, -8, 0, 0).key(6.6, 1.65, 0.0, 0, 0.82, 26, 0, 0, 0);
    armsB.key(4.35, 0.3, 1.7, -0.1, 0.15, 0.55, -0.82, -0.26, 1.1, 0.36, 0.3, 0, 0.95, 0).key(4.8, 0.28, 1.78, -0.14, 0.1, 0.4, -0.9, -0.26, 1.1, 0.36, 0.3, 0, 0.95, 0)
         .hit(5.2, 0.1, 0.62, 0.72, 0, -0.66, 0.75, -0.3, 0.86, 0.4, 0.5, 0.3, 0.8, -1)
         .key(5.45, 0.1, 0.7, 0.7, 0, -0.5, 0.86, -0.3, 0.88, 0.4, 0.5, 0.3, 0.8, 0).key(6.2, 0.16, 0.74, 0.62, 0, -0.3, 0.95, -0.28, 0.95, 0.4, 0.4, 0.2, 0.9, 0)
         .key(6.6, 0.24, 0.86, 0.5, 0.05, 0.2, 0.98, -0.26, 1.2, 0.42, 0.2, 0.3, 0.93, 0);
    bodyA.key(4.5, 0.42, 0.0, 0, 0.9, 6, 8, 0, 0).key(4.95, 0.1, 0.6, 0, 0.88, 4, 10, -8, 0).key(5.2, -0.15, 1.3, 14, 0.88, 6, 16, -6, 0).key(5.8, -0.1, 1.3, 18, 0.92, 4, 30, 0, 0);
    armsA.key(4.5, 0.3, 1.1, 0.34, -0.15, 0.85, 0.45, -0.18, 1.3, 0.46, 0.1, 0.2, 0.97, 0).key(5.2, 0.34, 1.12, 0.2, 0.1, 0.9, 0.3, -0.22, 1.24, 0.4, 0.1, 0.1, 1, 0)
         .key(5.8, 0.42, 1.5, -0.12, 0.75, 0.3, -0.58, -0.24, 1.2, 0.38, 0.1, 0.1, 1, 0);
    cue(4.9, 3); cue(5.2, 2);

    // ---- the sweep at head height; the hammer man ducks under it
    bodyA.key(6.35, 0.1, 1.1, 16, 0.92, 2, 42, 0, 0).hit(6.95, 0.5, 0.6, 10, 0.9, 8, -44, 0, 0).key(7.4, 0.5, 0.5, 6, 0.92, 6, -30, 0, 0).key(8.0, 0.3, 0.3, 0, 0.93, 6, 8, 0, 0);
    armsA.key(6.35, 0.5, 1.52, -0.16, 0.9, 0.1, -0.42, -0.24, 1.2, 0.38, 0.1, 0.1, 1, 0).key(6.7, 0.46, 1.56, 0.3, 0.95, 0.05, 0.3, -0.24, 1.2, 0.38, 0.1, 0.1, 1, 0)
         .hit(6.95, 0.0, 1.56, 0.56, -0.5, 0.0, 0.86, -0.26, 1.16, 0.34, 0.2, 0.1, 0.97, 0)
         .key(7.4, -0.3, 1.42, 0.3, -0.95, 0.1, 0.2, -0.26, 1.16, 0.34, 0.2, 0.1, 0.97, 0).key(8.0, 0.28, 1.08, 0.36, -0.2, 0.82, 0.5, -0.2, 1.2, 0.42, 0.1, 0.1, 1, 0);
    bodyB.hit(6.88, 1.7, 0.15, 0, 0.58, 34, 6, 6, 0).key(7.3, 1.72, 0.15, 0, 0.6, 30, 4, 4, 0).key(7.9, 1.7, 0.1, 0, 0.9, 8, 10, 0, 0);
    armsB.hit(6.88, 0.32, 0.72, 0.4, 0.1, 0.5, 0.86, -0.1, 1.08, 0.4, 0.0, 0.75, 0.66, 0).key(7.3, 0.32, 0.74, 0.4, 0.1, 0.5, 0.86, -0.1, 1.08, 0.4, 0.0, 0.75, 0.66, 0)
         .key(7.9, 0.32, 1.0, 0.3, 0.05, 0.9, 0.4, -0.2, 1.16, 0.42, 0.1, 0.05, 1, 0);
    cue(6.88, 3);

    // ---- the hammer man comes on: two short blows on the kite shield, each one a step
    bodyB.key(8.5, 1.5, 0.1, 0, 0.92, 0, 26, 0, 0).hit(8.85, 1.1, 0.1, 0, 0.88, 14, -16, 0, 0).key(9.15, 1.1, 0.1, 0, 0.9, 8, -4, 0, 0)
         .key(9.5, 1.0, 0.05, 0, 0.93, 0, 28, 0, 0).hit(9.85, 0.6, 0.0, 0, 0.88, 14, -16, 0, 0).key(10.2, 0.6, 0.0, 0, 0.9, 8, -2, 0, 0);
    armsB.key(8.5, 0.38, 1.52, 0.0, 0.2, 0.75, -0.62, -0.2, 1.16, 0.4, 0.1, 0.05, 1, 0).hit(8.85, 0.14, 1.36, 0.5, -0.25, 0.25, 0.93, -0.22, 1.14, 0.38, 0.2, 0.05, 0.98, 1)
         .key(9.15, 0.22, 1.32, 0.4, -0.1, 0.55, 0.83, -0.2, 1.16, 0.4, 0.1, 0.05, 1, 0)
         .key(9.5, 0.38, 1.55, 0.0, 0.2, 0.75, -0.62, -0.2, 1.16, 0.4, 0.1, 0.05, 1, 0).hit(9.85, 0.14, 1.36, 0.5, -0.25, 0.25, 0.93, -0.22, 1.14, 0.38, 0.2, 0.05, 0.98, 1)
         .key(10.2, 0.24, 1.3, 0.36, -0.05, 0.6, 0.8, -0.2, 1.16, 0.4, 0.1, 0.05, 1, 0);
    bodyA.hit(8.85, 0.0, 0.15, 0, 0.88, -4, -8, 0, 0).key(9.2, -0.4, 0.05, 0, 0.9, 4, 6, 0, 0).hit(9.85, -0.5, 0.0, 0, 0.86, -6, -10, 0, 0).key(10.2, -0.85, 0.0, 0, 0.9, 4, 6, 0, 0);
    armsA.hit(8.85, 0.3, 1.04, 0.22, -0.1, 0.9, 0.4, -0.1, 1.34, 0.44, 0.1, 0.25, 0.96, 0).key(9.2, 0.3, 1.06, 0.28, -0.1, 0.9, 0.4, -0.16, 1.26, 0.44, 0.1, 0.1, 1, 0)
         .hit(9.85, 0.3, 1.02, 0.2, -0.1, 0.9, 0.4, -0.08, 1.36, 0.4, 0.1, 0.3, 0.95, 0).key(10.2, 0.3, 1.06, 0.28, -0.1, 0.9, 0.4, -0.16, 1.26, 0.44, 0.1, 0.1, 1, 0);
    cue(8.85, 1); cue(9.85, 1);

    // ---- the heavy one: both hands' worth of weight comes down on the shield and the swordsman goes to a knee
    bodyB.key(10.7, 0.55, 0.0, 0, 0.95, -14, 34, 0, 0).key(11.05, 0.4, 0.0, 0, 0.96, -16, 38, 0, 0).hit(11.42, 0.0, 0.0, 0, 0.84, 30, -22, 0, 0)
         .key(11.7, 0.02, 0.0, 0, 0.86, 22, -14, 0, 0).key(12.6, 0.1, 0.0, 0, 0.9, 12, 0, 0, 0).key(13.2, 0.2, 0.0, 0, 0.92, 8, 8, 0, 0);
    armsB.key(10.7, 0.3, 1.72, -0.12, 0.12, 0.5, -0.86, -0.26, 1.08, 0.36, 0.3, 0, 0.95, 0).key(11.05, 0.28, 1.8, -0.16, 0.1, 0.38, -0.92, -0.26, 1.08, 0.36, 0.3, 0, 0.95, 0)
         .hit(11.42, 0.12, 1.28, 0.56, -0.1, -0.35, 0.93, -0.3, 0.98, 0.36, 0.4, 0.2, 0.9, 1)
         .key(11.7, 0.2, 1.36, 0.4, -0.05, 0.62, 0.78, -0.3, 1.0, 0.36, 0.4, 0.2, 0.9, 0).key(12.6, 0.26, 1.08, 0.36, 0.0, 0.5, 0.86, -0.24, 1.12, 0.4, 0.2, 0.1, 0.97, 0)
         .key(13.2, 0.3, 1.02, 0.3, 0.05, 0.85, 0.5, -0.2, 1.16, 0.42, 0.1, 0.05, 1, 0);
    bodyA.key(10.9, -0.95, 0.0, 0, 0.9, 2, -4, 0, 0).hit(11.42, -1.0, 0.0, 0, 0.8, -4, -8, 0, 0).key(11.85, -1.12, 0.0, 0, 0.5, 10, -6, 0, 1).key(12.9, -1.12, 0.0, 0, 0.5, 14, -4, 0, 1)
         .key(13.3, -1.1, 0.0, 0, 0.58, 8, 20, 0, 1).hit(13.75, -0.85, 0.0, 0, 0.9, 6, -24, 0, 0).key(14.2, -0.9, 0.0, 0, 0.92, 6, 0, 0, 0);
    armsA.key(10.9, 0.3, 1.04, 0.24, -0.1, 0.9, 0.4, -0.08, 1.46, 0.42, 0.0, 0.45, 0.9, 0).hit(11.42, 0.32, 0.98, 0.16, -0.1, 0.9, 0.4, -0.06, 1.5, 0.36, 0.0, 0.55, 0.84, 0)
         .key(11.85, 0.44, 0.5, 0.1, 0.93, -0.3, 0.12, -0.06, 1.12, 0.34, 0.0, 0.6, 0.8, 0).key(12.9, 0.44, 0.5, 0.12, 0.93, -0.3, 0.12, -0.08, 1.1, 0.36, 0.0, 0.55, 0.84, 0)
         .key(13.3, 0.4, 0.66, -0.1, 0.5, -0.2, 0.84, -0.1, 1.16, 0.5, 0.0, 0.4, 0.92, 0).hit(13.75, 0.14, 1.34, 0.56, -0.3, 0.55, 0.78, -0.2, 1.2, 0.4, 0.1, 0.1, 1, 1)
         .key(14.2, 0.28, 1.1, 0.36, -0.2, 0.82, 0.5, -0.2, 1.2, 0.42, 0.1, 0.1, 1, 0);
    cue(11.05, 3); cue(11.42, 5); cue(11.85, 4); cue(13.75, 0);

    // ---- he drives up with a rising cut that the round shield only just catches; they break apart and circle back
    bodyB.hit(13.75, 0.35, 0.0, 0, 0.88, -8, -12, 0, 0).key(14.3, 0.85, -0.05, 0, 0.92, 4, 6, 0, 0).key(15.2, 1.15, -0.05, 0, 0.93, 6, 10, 0, 0);
    armsB.hit(13.75, 0.34, 1.0, 0.2, 0.1, 0.92, 0.3, -0.12, 1.24, 0.44, 0.1, -0.1, 0.99, 0).key(14.3, 0.32, 1.02, 0.28, 0.05, 0.9, 0.4, -0.2, 1.18, 0.42, 0.1, 0.05, 1, 0)
         .key(15.2, 0.32, 1.0, 0.3, 0.05, 0.9, 0.4, -0.2, 1.16, 0.42, 0.1, 0.05, 1, 0);
    bodyA.key(15.2, -1.2, -0.05, 0, 0.93, 6, 12, 0, 0);
    armsA.key(15.2, 0.28, 1.06, 0.36, -0.2, 0.82, 0.5, -0.2, 1.2, 0.42, 0.1, 0.1, 1, 0);

    // ---- what had to change from the Unity keys once the fight was measured in the browser
    const shift = (track, from, to, k, by) => track.times.forEach((t, i) => { if (t >= from && t <= to) track.values[i][k] += by; });
    // The hammer blows were keyed with the men 1.0 to 1.1 m apart: nearer than the hammer is long, so the head went
    // past the kite shield into the man behind it and the two shields overlapped. The swordsman gives more ground.
    shift(bodyA, 8.8, 14.25, 0, SPACE);
    // The kite shield stands 37 cm above the fist that holds it. Where the sword arm works across the body (the wind-up
    // for the backhand cut, and the sweep with its follow-through) the blade went through its top; the shield now
    // drops out of the way there, the sword is carried higher, and it comes back to guard point up over the rim.
    const edit = (track, t, changes) => { const v = track.values[track.times.indexOf(t)]; for (const k in changes) v[k] = changes[k]; };
    edit(armsA, 2.3, { 1: 1.52, 7: 1.02 }); edit(armsA, 2.62, { 7: 1.06 });
    edit(armsA, 6.7, { 7: 1.06 }); edit(armsA, 6.95, { 7: 1.0 }); edit(armsA, 7.4, { 1: 1.5, 7: 1.0 });
    armsA.key(7.72, -0.02, 1.52, 0.34, -0.45, 0.85, 0.25, -0.24, 1.04, 0.36, 0.1, 0.1, 1, 0);
    // The missed blow came down through the hammer man's own right thigh: the fist lands a hand's width further out.
    // and his shield swings wide of the shaft instead of across it.
    edit(armsB, 5.2, { 0: 0.22, 6: -0.42, 9: -0.1 }); edit(armsB, 5.45, { 0: 0.22, 6: -0.42, 9: -0.1 }); edit(armsB, 6.2, { 6: -0.36, 9: 0.1 });
    // Getting up from the missed blow, and again from the duck, he pointed the hammer straight at the swordsman, who
    // stands close on his right there: it came up through the kite shield. He draws it in and carries it upright until he has room,
    // and the swordsman falls back from the sweep a little sooner (which also spreads his retreat over more steps).
    edit(armsB, 6.2, { 0: 0.05, 1: 0.8, 2: 0.4, 3: -0.2, 4: 0.5, 5: 0.85 }); edit(armsB, 6.6, { 0: 0.1, 2: 0.42, 3: -0.1, 4: 0.8, 5: 0.58 });
    // While the hammer is down he also stays square to the line he struck along and only looks at the man who slipped
    // aside; turning with him at once dragged the hammer head across the road into the swordsman's legs.
    edit(bodyB, 5.2, { 2: 34 }); edit(bodyB, 5.45, { 2: 36 }); edit(bodyB, 6.2, { 2: 22 });
    for (const t of [6.88, 7.3]) edit(armsB, t, { 0: 0.36, 2: 0.22, 3: 0.4, 4: 0.75, 5: 0.1 });
    edit(bodyA, 7.4, { 0: 0.38, 1: 0.45 }); edit(bodyA, 8.0, { 0: 0.05, 1: 0.2 });
    for (const t of [bodyA, bodyB, armsA, armsB]) t.sort();
    // every aimed blow, with the time of the striker's next key (the arms catch up with the clock by then)
    this.dwells = [];
    for (const tr of [armsA, armsB]) tr.times.forEach((t, i) => { if (tr.values[i][12] !== 0) this.dwells.push([t, tr.times[i + 1]]); });
  }

  // ---------- casting and armour ----------
  fighter(sword) {
    const game = this.game, sim = game.sim, crowd = game.crowd;
    const p = sim.create(true, 'adult', l => {
      applyRole(l, 'plain');
      l.body = l.arms = l.legs = l.feet = 'Ranger'; l.hat = 'none'; l.carry = 'none'; l.bald = true; l.stoop = 0;
      l.bracer = false; l.belts = true; l.knee = false; l.pauldron = false; l.texRanger = sword ? 0 : 2;
      l.hsvBody = sword ? [0.36, 0.95, 1.25] : [-0.08, 1.0, 1.2]; l.hsvArms = l.hsvBody.slice(); l.hsvLegs = [0, 0.4, 0.9];
      l.scale = sword ? 1.03 : 1.07; l.torso = sword ? 1.08 : 1.16; l.belly = sword ? 1.0 : 1.12; l.limbs = sword ? 1.06 : 1.14; l.head = 1;
    });
    p.name = sword ? 'swordsman' : 'hammer man';
    const pup = new Puppet(p), rig = p.actor.rig, slot = p.actor.slot;
    const steel = sword ? [0.74, 0.76, 0.8] : [0.6, 0.58, 0.56], dark = [0.3, 0.3, 0.33];
    const cloth = sword ? [0.2, 0.34, 0.66] : [0.66, 0.17, 0.14], trim = sword ? [0.9, 0.85, 0.7] : [0.85, 0.7, 0.3];
    const P = bone => rig.restWorldPos[bone];
    // a rigid piece that follows one bone; it is drawn round `at` (model space, rest pose). The bone's girth widens it with the build.
    const wear = (bone, build, at = P(bone)) => crowd.addPart(slot, rigid(piece(build, trs([at.x, at.y, at.z])), bone), null);
    const to = (from, bone, k) => { const d = P(bone).sub(P(from)); return [d.x * k, d.y * k, d.z * k]; };

    // helm
    wear(rig.head, m => {
      const c = [0, 0.085, 0.012];
      m.color = steel;
      if (sword) {
        m.lathe(c, [[0.128, -0.07], [0.132, 0.03], [0.118, 0.1], [0.07, 0.15], [0, 0.175]], 12, 1.12);
        m.color = dark; m.box([c[0], c[1], c[2] + 0.14], [0.03, 0.15, 0.02]); m.box([c[0], c[1] + 0.03, c[2] + 0.135], [0.2, 0.022, 0.03]);
      } else {
        m.lathe(c, [[0.21, 0.0], [0.13, 0.045], [0.118, 0.11], [0.06, 0.15], [0, 0.158]], 12, 1.1); m.lathe(c, [[0.13, 0.043], [0.21, -0.002]], 12, 1.1);
        // mail curtain round the back and sides of the head, open at the face (in Unity the gap sat behind the right ear)
        m.color = [0.4, 0.4, 0.42]; m.pushAt(c, -145); m.lathe([0, 0, 0], [[0.15, -0.17], [0.128, -0.06], [0.126, 0.06]], 10, 1, 250); m.pop();
      }
    });
    // cuirass over a coloured surcoat
    wear(rig.spine2, m => {
      const o = P(rig.spine2), n = P(rig.neck), chest = [(o.x + n.x) * 0.5 - o.x, (o.y + n.y) * 0.5 - o.y - 0.02, (o.z + n.z) * 0.5 - o.z + 0.01];
      m.color = steel; m.blob(chest, [0.2, 0.2, 0.16], 3, 0.03, 6, 12);       // a little deeper than Unity's 0.145, so the back plate covers the coat
      m.color = dark; m.blob([chest[0], chest[1] - 0.02, chest[2]], [0.203, 0.02, 0.163], 3, 0, 2, 12);
    });
    wear(rig.pelvis, m => {
      m.color = cloth; m.lathe([0, 0, 0], [[0.215, -0.2], [0.19, 0.0], [0.185, 0.14]], 12, 0.74);
      m.color = trim; m.lathe([0, 0, 0], [[0.218, -0.2], [0.216, -0.17]], 12, 0.74);
      m.color = dark; m.lathe([0, 0, 0], [[0.196, 0.03], [0.196, 0.08]], 12, 0.76);
    });
    for (const left of [true, false]) {
      const up = left ? rig.upArmL : rig.upArmR, lo = left ? rig.loArmL : rig.loArmR, hd = left ? rig.handL : rig.handR;
      const th = left ? rig.thighL : rig.thighR, ca = left ? rig.calfL : rig.calfR, ft = left ? rig.footL : rig.footR, sx = left ? -1 : 1;
      wear(up, m => { m.color = steel; m.blob([sx * 0.02, 0.02, 0], [0.1, 0.085, 0.1], 5, 0.04, 4, 9); m.color = mulc(steel, 0.9); m.rod(to(up, lo, 0.3), to(up, lo, 0.92), 0.058, 8, 0.052); });
      wear(lo, m => { m.color = steel; m.blob([0, 0, 0], [0.062, 0.062, 0.066], 7, 0.03, 3, 8); m.color = mulc(steel, 0.92); m.rod(to(lo, hd, 0.12), to(lo, hd, 0.97), 0.055, 8, 0.043); });
      wear(hd, m => { m.color = mulc(dark, 1.3); m.blob([sx * 0.07, -0.015, 0.008], [0.062, 0.04, 0.055], 9, 0.05, 3, 7); });
      wear(th, m => { m.color = mulc(steel, 0.94); m.rod(to(th, ca, 0.22), to(th, ca, 0.95), 0.1, 9, 0.078); });   // wider than Unity (0.088, 0.07): the breeches hid them
      wear(ca, m => { m.color = steel; m.blob([0, 0, 0.02], [0.068, 0.07, 0.075], 11, 0.03, 3, 8); m.color = mulc(steel, 0.92); m.rod(to(ca, ft, 0.1), to(ca, ft, 0.98), 0.066, 9, 0.05); });
    }
    // weapon, gripped in the right fist: the shaft runs along z
    wear(rig.handR, m => {
      if (sword) {
        m.color = [0.82, 0.84, 0.88]; m.box([0, 0, 0.5], [0.012, 0.05, 0.78], 0.5, 1); m.box([0, 0, 0.9], [0.008, 0.03, 0.08], 0.2, 1);
        m.color = [0.7, 0.58, 0.3]; m.box([0, 0, 0.09], [0.03, 0.2, 0.028]); m.blob([0, 0, -0.1], [0.028, 0.028, 0.028], 1, 0, 3, 6);
        m.color = [0.3, 0.22, 0.18]; m.rod([0, 0, -0.08], [0, 0, 0.08], 0.018, 6);
      } else {
        // The head lies across the hand (x), which is the plane the arm swings in, and has a face at each end, so
        // a blow lands face first whichever way the wrist has rolled. (Unity: one face and a back spike along y.)
        m.color = [0.5, 0.38, 0.28]; m.rod([0, 0, -0.15], [0, 0, 0.86], 0.02, 6, 0.018);
        m.color = [0.36, 0.36, 0.4]; m.box([0, 0, 0.84], [0.15, 0.075, 0.085], 1, 1, true);
        m.color = [0.3, 0.3, 0.33]; m.box([-0.09, 0, 0.84], [0.04, 0.09, 0.1], 1, 1, true); m.box([0.09, 0, 0.84], [0.04, 0.09, 0.1], 1, 1, true);
        m.color = [0.36, 0.36, 0.4]; m.push(trs([0, 0, 0.88], euler(90, 0, 0))); m.box([0, 0.05, 0], [0.024, 0.1, 0.024], 0.2, 0.2); m.pop();
        m.color = [0.3, 0.3, 0.33]; m.rod([0, 0, 0.6], [0, 0, 0.8], 0.024, 6);
      }
    }, P(rig.handR).add(GRIP_R));
    // shield on the left arm: face along y, long axis along z, hand behind the boss
    wear(rig.handL, m => {
      const y = 0.075;
      if (sword) {
        const rim = [[-0.26, y, 0.3], [0, y + 0.03, 0.36], [0.26, y, 0.3], [0.24, y, 0.0], [0.13, y, -0.36], [0, y, -0.58], [-0.13, y, -0.36], [-0.24, y, 0.0]];
        const mid = [0, y + 0.05, -0.05], dn = (v, d) => [v[0], v[1] - d, v[2]];
        for (let i = 0; i < rim.length; i++) {
          const p0 = rim[i], p1 = rim[(i + 1) % rim.length];
          m.color = (i < 2 || i > 5) === (i % 2 === 0) ? [0.2, 0.36, 0.72] : [0.26, 0.42, 0.78]; m.tri(mid, p0, p1);
          m.color = [0.34, 0.27, 0.2]; m.tri(dn(mid, 0.045), dn(p1, 0.02), dn(p0, 0.02));
          m.color = [0.75, 0.76, 0.8]; m.rod(p0, p1, 0.012, 4);
        }
        m.color = [0.92, 0.88, 0.75]; m.box([mid[0], mid[1] + 0.006, mid[2] - 0.08], [0.05, 0.012, 0.62]); m.box([mid[0], mid[1] + 0.006, mid[2] + 0.1], [0.36, 0.012, 0.05]);
      } else {
        const c = [0, y, 0];
        m.color = [0.7, 0.16, 0.13]; m.lathe(c, [[0.36, 0], [0.2, 0.035], [0.08, 0.05], [0, 0.05]], 16);
        m.color = [0.34, 0.27, 0.2]; m.lathe(c, [[0, -0.01], [0.36, -0.005]], 16);
        m.color = [0.62, 0.6, 0.56]; m.lathe(c, [[0.09, 0.045], [0.06, 0.09], [0, 0.105]], 10);
        m.lathe(c, [[0.365, -0.008], [0.365, 0.012], [0.335, 0.014]], 16);
        m.color = [0.9, 0.82, 0.6]; for (let i = 0; i < 4; i++) { m.pushAt([0, y + 0.03, 0], i * 90 + 45); m.box([0, 0.008, 0.21], [0.05, 0.012, 0.2]); m.pop(); }
      }
    }, P(rig.handL).add(GRIP_L).add(new V3(0.05, 0, 0)));
    return pup;
  }

  // ---------- frame ----------
  /** A fighter's shield as the weapons see it: where the board is, and its face. */
  shieldOf(p, kite) {
    const s = p.actor.scale, rot = p.frameL, o = p.handL.add(rot.rot(GRIP_L.add(new V3(0.05, 0, 0)).mul(s))), face = kite ? kiteFace : roundFace;
    return { o, rot, inv: rot.inverse, s, face, normal: rot.rot(V3.up), at: (x, y, z) => o.add(rot.rot(new V3(x, y, z).mul(s))) };
  }
  /** A fighter's trunk and head as rounded rods: [from, to, radius]. */
  bodyOf(p) {
    const W = p.pose.wpos, rig = p.rig, s = p.actor.scale, headRot = p.pose.wrot[rig.head].mul(rig.restWorldRot[rig.head].inverse);
    const head = W[rig.head].add(headRot.rot(new V3(0, 0.085, 0.012).mul(s)));
    return [[W[rig.pelvis].clone(), W[rig.neck].clone(), 0.185 * s], [head, head, 0.14 * s]];
  }
  /** His legs, the same way (they are only known once the whole body is solved). */
  legsOf(p) {
    const W = p.pose.wpos, rig = p.rig, s = p.actor.scale, rod = (a, b, r) => [W[a].clone(), W[b].clone(), r * s];
    return [rod(rig.thighL, rig.calfL, 0.095), rod(rig.thighR, rig.calfR, 0.095), rod(rig.calfL, rig.footL, 0.07), rod(rig.calfR, rig.footR, 0.07)];
  }

  /**
   * Keep a weapon out of both fighters, both shields and the road. Each tested point that is inside something is
   * pushed out of it: sideways pushes turn the weapon about the fist, pushes along the weapon move the fist back.
   * A blow therefore stops on the face of what it hits and rests there until the arm draws it away.
   */
  keepOut(p, isA, grip, aim) {
    const foe = isA ? this.b : this.a, mine = isA ? this.shapeA : this.shapeB, theirs = isA ? this.shapeB : this.shapeA;
    p.touch = null;
    if (!theirs || !mine || foe.first) return null;
    const s = p.actor.scale, points = isA ? SWORD_POINTS : HAMMER_POINTS, ground = this.origin.y;
    // his own trunk as it is this frame and his legs as they were on the last one; the other man as last solved
    const rods = [...this.bodyOf(p), ...mine.legs, ...theirs.body, ...theirs.legs];
    const ball = (pt, r, a, b, R) => {     // out of a capsule from a to b
      const ab = b.sub(a), t = clamp01(pt.sub(a).dot(ab) / Math.max(1e-6, ab.sqrMagnitude)), d = pt.sub(a.add(ab.mul(t))), m = d.magnitude;
      return m < R + r && m > 1e-5 ? d.mul((R + r - m) / m) : null;
    };
    // Out of a shield. A weapon is in the board when the line from the fist to one of its points crosses the board
    // inside the rim; a point that got behind it round the rim is left alone. `g` is the fist in the shield's space.
    const board = (sh, g, pt, r) => {
      const l = sh.inv.rot(pt.sub(sh.o)).div(sh.s), m = r / sh.s, front = g.y > SHIELD_MID, level = front ? sh.face(l.x, l.z).face + m : SHIELD_BACK - m;
      if (front ? l.y >= level : l.y <= level) return null;
      const t = (l.y > SHIELD_MID) === front ? 1 : (g.y - SHIELD_MID) / (g.y - l.y), f = sh.face(g.x + (l.x - g.x) * t, g.z + (l.z - g.z) * t);
      if (f.inside < -m) return null;
      const dy = level - l.y, rim = f.inside + m;      // going out past the rim may be the shorter way
      return rim < Math.abs(dy) ? sh.rot.rot(new V3(f.outX, 0, f.outZ)).mul(rim * sh.s) : sh.normal.mul(dy * sh.s);
    };
    // the fist can only be where the arm reaches: bring it in first, or the weapon would be drawn somewhere else than was tested
    const shoulder = p.pose.wpos[p.rig.upArmR], arm = (p.rig.upArmLen + p.rig.loArmLen) * s * 0.995, wrist = p.frameR.rot(GRIP_R.mul(s));
    for (let pass = 0; pass < 6; pass++) {
      const out = grip.sub(wrist).sub(shoulder), far = out.magnitude;
      if (far > arm) grip = shoulder.add(out.mul(arm / far)).add(wrist);
      let side = p.frameR.rot(V3.right); side = side.sub(aim.mul(side.dot(aim))).normalized;
      const fistIn = sh => sh.inv.rot(grip.sub(sh.o)).div(sh.s), gMine = fistIn(mine.shield), gTheirs = fistIn(theirs.shield);
      let worst = null, depth = 1e-4, along = 0, hit = false, where = null;
      const offer = (push, z, strike, pt) => { if (push && push.sqrMagnitude > depth * depth) { worst = push; depth = push.magnitude; along = z; hit = strike; where = pt; } };
      const flat = aim.cross(side);
      for (const [px, py, pz, pr] of points) {
        const pt = grip.add(aim.mul(pz * s)).add(side.mul(px * s)).add(flat.mul(py * s)), r = pr * s;
        if (pt.y < ground + r) offer(new V3(0, ground + r - pt.y, 0), pz * s, true, pt);
        for (const b of rods) offer(ball(pt, r, b[0], b[1], b[2]), pz * s, false, pt);
        offer(board(theirs.shield, gTheirs, pt, r), pz * s, gTheirs.y > SHIELD_MID, pt); offer(board(mine.shield, gMine, pt, r + 0.045), pz * s, false, pt);
      }
      if (!worst) break;
      if (hit) p.touch = where.add(worst);
      if (along > 0.3) { const back = aim.mul(Math.min(0, worst.dot(aim))); grip = grip.add(back); aim = aim.mul(along).add(worst.sub(back)).normalized; }
      else grip = grip.add(worst);
    }
    return { grip, aim };
  }

  /** Direct one fighter for this frame. */
  drive(p, body, arms, isA, foeShield, dt) {
    const v = body.sample(this.time + BODY_LEAD), sign = isA ? 1 : -1, O = this.origin, s = p.actor.scale;
    const root = O.add(new V3(v[0], 0, v[1])), other = (isA ? this.b : this.a).root, toOther = other.sub(root);
    let face = Math.atan2(toOther.x, toOther.z) * RAD; if (toOther.sqrMagnitude < 0.01) face = isA ? 90 : 270;
    p.root = root; p.yaw = face + v[2] * sign; p.hip = v[3] * p.rig.hipHeight; p.lean = v[4]; p.twist = v[5]; p.side = v[6]; p.kneel = v[7];
    const h = arms.sample(this.armTime), rot = Q.yaw(p.yaw);
    let grip = root.add(rot.rot(new V3(h[0], h[1], h[2])).mul(s)), dir = rot.rot(new V3(h[3], h[4], h[5])).normalized;
    const aim = h[12], w = clamp01(Math.abs(aim));
    if (aim > 0.01 && foeShield) {
      // snap the weapon's end onto the other man's shield (a finger's depth into the face: keepOut stops it there)
      const target = foeShield.at(0, foeShield.face(0, 0).face - 0.05, 0), reach = (isA ? SWORD_REACH : HAMMER_REACH) * s;
      const want = target.sub(grip), d = want.magnitude, wd = want.div(Math.max(d, 1e-4));
      dir = slerpDir(dir, wd, w);
      grip = grip.add(wd.mul(clamp(d - reach, -0.3, 0.3) * w));
    } else if (aim < -0.01) {
      // the blow that misses: the shaft keeps most of its keyed slant and the head is brought down flat on the road
      const target = O.add(ROAD_HIT), want = target.sub(grip);
      dir = slerpDir(dir, want.normalized, w * 0.3);
      const miss = target.sub(grip.add(dir.mul(HAMMER_HEAD * s))), m = miss.magnitude;
      grip = grip.add(miss.mul(w * Math.min(1, 0.3 / Math.max(m, 1e-4))));
    }
    p.gripR = grip; p.aimR = dir;
    p.gripL = root.add(rot.rot(new V3(h[6], h[7], h[8])).mul(s)); p.aimL = rot.rot(new V3(h[9], h[10], h[11]));
    p.headLook = other.add(new V3(0, 1.45, 0));
    p.solve(this.game.crowd, dt, 6.5);
    const shape = { shield: this.shieldOf(p, isA), body: this.bodyOf(p), legs: this.legsOf(p) };
    if (isA) this.shapeA = shape; else this.shapeB = shape;
    return p.handR.add(p.frameR.rot(GRIP_R.mul(s))).add(p.frameR.rot(V3.forward).mul((isA ? SWORD_REACH : HAMMER_HEAD) * s));
  }

  tick(dt) {
    const game = this.game, fx = game.fx, a = this.a, b = this.b, O = this.origin;
    this.prev = this.time; this.time = repeat(this.time + dt, LENGTH);
    const time = this.time, prev = this.prev;
    // set both roots first so each faces where the other really is
    const va = this.bodyA.sample(time + BODY_LEAD); a.root = O.add(new V3(va[0], 0, va[1]));
    const vb = this.bodyB.sample(time + BODY_LEAD); b.root = O.add(new V3(vb[0], 0, vb[1]));
    // a blow that lands stays on the shield or the road for a moment: the arms' clock stops there, then catches up
    this.armTime = time;
    for (const [hit, next] of this.dwells) if (time > hit && time < next) this.armTime = time < hit + DWELL ? hit : hit + (time - hit - DWELL) * (next - hit) / (next - hit - DWELL);
    // the man being hit is solved first, so the blow lands on where his shield is now and not where it was a frame ago
    const swordLeads = time < 4.2 || time > 13;
    const driveA = () => { this.headA = this.drive(a, this.bodyA, this.armsA, true, this.shapeB && this.shapeB.shield, dt); };
    const driveB = () => { this.headB = this.drive(b, this.bodyB, this.armsB, false, this.shapeA && this.shapeA.shield, dt); };
    if (swordLeads) { driveB(); driveA(); } else { driveA(); driveB(); }
    const focus = game.sim.duelFocus = a.root.add(b.root).mul(0.5).add(new V3(0, 1.25, 0));

    const crossed = t => (prev <= time ? (t > prev && t <= time) : (t > prev || t <= time));
    for (const c of this.cues) {
      if (c.kind === WHOOSH) { if (crossed(c.t)) game.sfx('whoosh', focus, 0.5, rnd(0.9, 1.15)); continue; }
      if (c.kind === KNEE) { if (crossed(c.t)) { const p = a.root.add(Q.yaw(a.yaw).rot(new V3(0.2, 0.05, -0.05))); fx.dustPuff(p, 0.8, 8); game.sfx('thudKnee', p, 0.7, 0.9); } continue; }
      // A blow sparks and sounds when the weapon really lands. It is listened for from just before the keyed time;
      // if nothing has touched a little after it, the cue plays anyway.
      if (crossed(c.t - 0.08)) c.armed = true;
      if (!c.armed) continue;
      const striker = c.kind === SWORD_ON_SHIELD ? a : b, late = crossed(c.t + 0.12);
      if (!striker.touch && !late) continue;
      c.armed = false; c.landed = time;
      const at = striker.touch || (striker === a ? this.headA : this.headB);
      switch (c.kind) {
        case SWORD_ON_SHIELD: fx.sparks(at, 10); game.sfx('steel', at, 0.8, rnd(0.92, 1.1)); game.sfx('shieldWood', at, 0.6, 1.1); break;
        case HAMMER_ON_SHIELD: fx.sparks(at, 8); game.sfx('shieldWood', at, 0.9, rnd(0.85, 0.95)); game.sfx('steel', at, 0.35, 0.7); break;
        case HAMMER_ON_ROAD: { const p = new V3(at.x, O.y + 0.08, at.z); fx.sparks(p, 16); fx.dustPuff(p, 1.2, 12); fx.chips(p, 9); game.sfx('hammerStone', p, 1, 1); game.sfx('steel', p, 0.3, 0.6); break; }
        case HEAVY_HIT: fx.sparks(at, 18); fx.dustPuff(a.root.add(new V3(0, 0.1, 0)), 0.9, 6); game.sfx('shieldWood', at, 1, 0.72); game.sfx('steel', at, 0.7, 0.62); game.sfx('hammerArmor', at, 0.5, 1.3); break;
      }
    }
  }
}
