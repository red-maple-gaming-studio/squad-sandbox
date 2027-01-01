// Four friends at a table beside the inn. A short staged scene on a loop: a story, a laugh that catches each of
// them at a different moment, a secret whispered to a neighbour, and a toast. Port of Supper.cs. The scene is keyed
// by hand, not motion capture. The table, stools and food are built by the town (yards.js); the mugs are made here.
import { V3, Q, DEG, clamp01, smoothStep, invLerp, repeat } from '../core/umath.js';
import { trs, euler } from '../world/meshbuilder.js';
import { mug } from '../world/props.js';
import { piece, applyRole } from '../people/wardrobe.js';
import { rigid } from '../people/crowd.js';
import { Puppet, Track, GRIP_R } from './puppet.js';

export const LENGTH = 26;
const MUG_HALF = 0.055, MUG_RADIUS = 0.046;
const MUG_COLOURS = [[0.6, 0.48, 0.34], [0.5, 0.5, 0.52], [0.66, 0.42, 0.3], [0.56, 0.5, 0.4]];
// Where the middle of the mug sits relative to the hand joint, in the hand's frame: against the palm, with the fingers
// round the far side. (GRIP_R is made for a sword hilt; a mug is three times as thick.)
const MUG_GRIP = new V3(0.075, -0.058, 0.01), MUG_CURL = 0.5;
const THUMB_CURL = [-0.8, 0, 0.6];   // per thumb joint, in the units of Pose.curlFingers: the thumb lies along the near side of the rim
const MEET_RADIUS = 0.082, TOAST_TWIST = [-6, -22, -6, -22];   // how far from the middle the mugs meet; who has to turn to reach
const HANDLE_TURN = -135;   // degrees about the mug's axis: the handle sits by the heel of the hand, clear of the fingers and of the other mugs
const PX = [-0.36, 0.36, 0.36, -0.36], PZ = [-0.62, -0.62, 0.62, 0.62];   // the seats in the table's own frame

function slerpDir(a, b, t) {
  const q = Q.fromTo(a, b); return Q.slerp(Q.identity, q, t).rot(a).normalized;
}

export class Supper {
  /** @param {Game} game */
  constructor(game) {
    this.game = game; this.time = 0; this.prev = 0;
    const inn = game.plan.inn, t = inn.table;
    this.tableH = t.height; this.centre = new V3(t.x, 0, t.z); this.tableRot = Q.yaw(t.yaw * 180 / Math.PI);
    this.who = [];      // 0 storyteller, 1 smith, 2 youth, 3 man in a cap
    this.body = [];     // per person: lean, twist, side, lift (mug to lips), toast, nod, laugh, left x y z, left curl
    this.looks = [[], [], [], []];   // [time, target] (0-3 a person, 4 own mug, 5 the middle of the table, 6 the square)
    this.mugWant = [];  // where each mug's middle is asked to be this frame
    this.cues = [];     // {t, kind, who}
    this.seat = inn.seats.map(s => new V3(s.x, 0, s.z)); this.seatYaw = inn.seats.map(s => s.yaw * 180 / Math.PI);

    const cast = (name, age, tweak) => {
      const p = game.sim.create(true, age, l => { l.carry = 'none'; l.stoop = 0; l.body = l.arms = l.legs = l.feet = 'Peasant'; l.scale = 1; applyRole(l, 'tunic', game.sim.rng); tweak(l); });
      p.name = name; p.seated = true;
      return new Puppet(p);
    };
    this.who[0] = cast('storyteller', 'elder', l => { l.hat = 'felt'; l.hatColor = [0.45, 0.22, 0.2]; l.torso = 0.98; l.belly = 1.1; l.hsvBody = [0.05, 0.7, 1.2]; });
    this.who[1] = cast('smith', 'adult', l => { l.hat = 'none'; l.bald = true; l.torso = 1.16; l.limbs = 1.15; l.belly = 1.12; l.scale = 1.05; l.hsvBody = [-0.03, 0.5, 0.95]; });
    this.who[2] = cast('youth', 'youth', l => { l.hat = 'none'; l.hsvBody = [0.2, 0.75, 1.25]; });
    this.who[3] = cast('man in a cap', 'adult', l => { l.hat = 'flatcap'; l.hatColor = [0.3, 0.36, 0.3]; l.belly = 1.05; l.hsvBody = [-0.12, 0.65, 1.15]; });
    for (let i = 0; i < 4; i++) {
      const p = this.who[i], r = Q.yaw(this.seatYaw[i]), rig = p.rig;
      p.seated = true; p.shieldL = false; p.root = this.seat[i].clone(); p.yaw = this.seatYaw[i]; p.curlR = MUG_CURL; p.curlL = 0.3;
      p.footRestL = this.seat[i].add(r.rot(new V3(-0.15, 0.05, 0.34 + (i % 2) * 0.06))); p.footRestR = this.seat[i].add(r.rot(new V3(0.15, 0.05, 0.4 - (i % 2) * 0.07)));
      // the mug lives in the right hand: its middle at the grip, its axis along the hand frame's z
      const o = rig.restWorldPos[rig.handR].add(MUG_GRIP);
      const g = piece(b => { b.push(trs([0, 0, -MUG_HALF], euler(90, 0, 0))); b.push(euler(0, HANDLE_TURN, 0)); mug(b, MUG_COLOURS[i]); b.pop(); b.pop(); }, trs([o.x, o.y, o.z]));
      game.crowd.addPart(p.actor.slot, rigid(g, rig.handR), null);
      this.body[i] = new Track(11, LENGTH);
    }
    this.score();
  }

  score() {
    const look = (i, t, target) => this.looks[i].push([t, target]);
    const cue = (t, kind, who) => this.cues.push({ t, kind, who });
    // resting left hand: on the table edge. values: lean, twist, side, lift, toast, nod, laugh, lx, ly, lz, lcurl
    const rest = (lean = 8, twist = 0, side = 0, nod = 0) => [lean, twist, side, 0, 0, nod, 0, -0.2, 0.8, 0.36, 0.3];
    const [st, sm, yo, cp] = this.body;

    // --- the story (0-8): the teller's free hand draws it in the air; he looks from face to face
    st.key(0, 10, 0, 0, 0, 0, 0, 0, -0.26, 1.02, 0.4, 0.15).key(1.2, 13, -8, 0, 0, 0, 0, 0, -0.36, 1.22, 0.36, 0.1).key(2.2, 12, 8, 0, 0, 0, 4, 0, -0.1, 1.1, 0.46, 0.2)
      .key(3.3, 16, 0, 0, 0, 0, 0, 0, -0.2, 1.3, 0.5, 0.05).key(4.4, 10, -6, 0, 0, 0, 0, 0, -0.4, 1.05, 0.3, 0.25).key(5.4, 14, 6, 0, 0, 0, 3, 0, -0.14, 1.16, 0.5, 0.6)
      .key(6.5, 18, 0, 0, 0, 0, 0, 0, -0.12, 0.98, 0.5, 0.1).hit(7.4, 6, 0, 0, 0, 0, -6, 0, -0.44, 1.3, 0.3, 0.0).key(8.2, 4, 0, 0, 0, 0, -4, 0.5, -0.36, 1.05, 0.34, 0.2);
    look(0, 0, 2); look(0, 1.5, 1); look(0, 3.0, 3); look(0, 4.6, 2); look(0, 5.8, 1); look(0, 7.2, 3);
    // smith: listens, takes a long pull at his mug part-way through
    sm.key(0, ...rest(6, 4)).key(2.4, ...rest(8, 4)).key(3.5, 4, 4, 0, 1, 0, 0, 0, -0.2, 0.8, 0.36, 0.3).key(4.7, 0, 4, 0, 1, 0, 0, 0, -0.2, 0.8, 0.36, 0.3).key(6.0, ...rest(8, 6)).key(7.6, ...rest(8, 6));
    look(1, 0, 0); look(1, 3.2, 4); look(1, 5.4, 0);
    // youth: all ears, chin on his fist
    yo.key(0, 16, 0, 0, 0, 0, 0, 0, 0.06, 1.125, 0.165, 0.9).key(4.0, 18, 0, 2, 0, 0, 4, 0, 0.06, 1.12, 0.17, 0.9).key(7.4, 20, 0, 0, 0, 0, 0, 0, 0.06, 1.12, 0.18, 0.9);
    look(2, 0, 0);
    // capped man: sits back, arms easy, glances at the square and back
    cp.key(0, ...rest(-2, -4)).key(3.0, ...rest(0, -10)).key(5.0, ...rest(2, -2)).key(7.6, ...rest(4, 0));
    look(3, 0, 0); look(3, 2.6, 6); look(3, 4.4, 0);

    // --- the laugh (8-12): each is caught at a different moment and takes it differently
    sm.hit(8.05, -8, 6, 0, 0, 0, -10, 1, -0.2, 0.8, 0.36, 0.3).key(9.6, -4, 4, 0, 0, 0, -6, 0.7, -0.2, 0.8, 0.36, 0.3).key(11.2, ...rest(6, 2));          // head back, big shoulders shaking
    cp.key(8.3, ...rest(4, 0)).hit(8.7, 20, 0, 0, 0, 0, 8, 0.6, -0.26, 0.98, 0.4, 0.0).hit(8.95, 22, 0, 0, 0, 0, 10, 0.8, -0.24, 0.8, 0.4, 0.0)                // slaps the table
      .key(10.4, 10, -6, 0, 0, 0, 0, 0.4, -0.22, 0.8, 0.38, 0.2).key(11.6, ...rest(4, 0));
    yo.key(8.6, 20, 0, 0, 0, 0, 0, 0, 0.06, 1.12, 0.18, 0.9).hit(9.1, 30, 0, 6, 0, 0, 14, 0.9, -0.16, 0.82, 0.36, 0.5).key(10.6, 22, 0, 0, 0, 0, 6, 0.5, -0.18, 0.8, 0.36, 0.4).key(11.8, ...rest(12, 0));   // folds over the table
    st.key(9.0, 2, 0, 0, 0, 0, -2, 0.35, -0.24, 0.8, 0.36, 0.3).key(9.8, 2, 0, 0, 1, 0, 0, 0, -0.22, 0.8, 0.36, 0.3).key(10.9, -2, 0, 0, 1, 0, 0, 0, -0.22, 0.8, 0.36, 0.3).key(12.2, ...rest(6, 0));          // pleased with himself, drinks
    look(1, 8.0, 6); look(1, 9.4, 0); look(3, 8.6, 5); look(3, 9.6, 1); look(2, 9.0, 5); look(2, 10.6, 0); look(0, 8.2, 1); look(0, 9.6, 4); look(0, 11.4, 3);
    cue(8.95, 0, 3); cue(8.05, 3, 1);

    // --- the secret (12-17): the youth leans to the capped man beside him and whispers behind his hand
    yo.key(12.6, 10, 16, 8, 0, 0, 0, 0, -0.18, 0.8, 0.36, 0.4).key(13.4, 12, 28, 17, 0, 0, 2, 0, 0.11, 1.2, 0.21, 0.2).key(15.6, 12, 30, 18, 0, 0, 4, 0, 0.12, 1.21, 0.21, 0.2).key(16.6, ...rest(10, 0));
    cp.key(12.8, ...rest(4, 0)).key(13.6, 6, -10, -12, 0, 0, 0, 0, -0.22, 0.8, 0.38, 0.3).key(15.4, 6, -12, -13, 0, 0, 4, 0, -0.22, 0.8, 0.38, 0.3)
      .hit(16.0, 0, 0, 0, 0, 0, -6, 0.55, -0.22, 0.8, 0.38, 0.3).key(17.2, ...rest(4, 0));                                                                      // gets it a beat late, chuckles
    sm.key(12.4, ...rest(6, 2)).key(13.8, ...rest(10, -14)).key(15.2, ...rest(8, -6, 0, 6)).key(16.6, ...rest(6, 0));
    st.key(13.0, ...rest(6, 6)).key(15.0, ...rest(10, 10)).key(16.8, ...rest(8, 0));
    look(2, 12.6, 3); look(2, 16.3, 0); look(3, 12.9, 5); look(3, 15.9, 2); look(3, 16.8, 0); look(1, 13.4, 2); look(1, 15.0, 4); look(1, 16.4, 0); look(0, 12.8, 2); look(0, 14.6, 3); look(0, 16.6, 1);

    // --- the toast (17-24): the teller lifts his mug; the others follow one by one; the mugs meet over the table, then everybody drinks
    const toast = (lean, lift, toast, nod = 0) => [lean, 0, 0, lift, toast, nod, 0, -0.2, 0.8, 0.36, 0.3];
    st.key(17.4, ...toast(8, 0, 0)).key(18.3, ...toast(10, 0, 0.45)).key(19.4, ...toast(20, 0, 0.6)).hit(20.05, ...toast(28, 0, 1)).key(20.4, ...toast(28, 0, 1)).key(20.75, ...toast(18, 0, 0.7)).key(21.4, ...toast(2, 1, 0)).key(22.5, ...toast(-3, 1, 0)).key(23.8, ...toast(8, 0, 0));
    sm.key(17.8, ...toast(6, 0, 0)).key(18.9, ...toast(14, 0, 0.5)).hit(20.05, ...toast(26, 0, 1)).key(20.4, ...toast(26, 0, 1)).key(20.85, ...toast(14, 0, 0.6)).key(21.9, ...toast(0, 1, 0)).key(23.3, ...toast(-6, 1, 0, -8)).key(24.6, ...toast(6, 0, 0));
    yo.key(18.3, ...toast(10, 0, 0)).key(19.3, ...toast(18, 0, 0.55)).hit(20.05, ...toast(30, 0, 1)).key(20.4, ...toast(30, 0, 1)).key(20.9, ...toast(16, 0, 0.6)).key(21.6, ...toast(4, 1, 0)).key(22.3, ...toast(2, 1, 0)).key(23.4, ...toast(12, 0, 0));
    cp.key(18.7, ...toast(4, 0, 0)).key(19.5, ...toast(16, 0, 0.6)).hit(20.05, ...toast(28, 0, 1)).key(20.4, ...toast(28, 0, 1)).key(20.95, ...toast(12, 0, 0.5)).key(22.2, ...toast(0, 1, 0)).key(23.0, ...toast(-2, 1, 0)).key(24.2, ...toast(4, 0, 0))
      .key(24.9, 4, 0, 0, 0, 0, 0, 0, 0.06, 1.12, 0.2, 0.2).key(25.5, ...rest(0, -2));                                                                           // wipes his mouth on the back of his hand
    look(0, 17.6, 1); look(0, 18.4, 3); look(0, 19.2, 5); look(0, 20.6, 2); look(0, 21.2, 4); look(0, 23.6, 2);
    look(1, 17.6, 0); look(1, 19.2, 5); look(1, 20.6, 0); look(1, 21.6, 4); look(1, 24.4, 0);
    look(2, 17.6, 0); look(2, 19.4, 5); look(2, 20.6, 1); look(2, 21.4, 4); look(2, 23.2, 0);
    look(3, 17.6, 0); look(3, 19.6, 5); look(3, 20.6, 0); look(3, 22.0, 4); look(3, 24.0, 0);
    cue(20.14, 1, 0); cue(23.8, 2, 0); cue(24.6, 2, 1); cue(23.4, 2, 2); cue(24.2, 2, 3); cue(12.2, 2, 0); cue(6.0, 2, 1);
    for (const l of this.looks) l.sort((a, b) => a[0] - b[0]);
    for (const t of this.body) t.sort();
  }

  /** A point between the eyes of diner i, for the others to look at. */
  head(i) { const a = this.who[i].actor; return a.pose.wpos[a.rig.head].add(new V3(0, 0.08, 0)); }

  /** Where the middle of diner i's mug is when it stands on the table. */
  mugRest(i) { return this.seat[i].add(Q.yaw(this.seatYaw[i]).rot(new V3(0.17, this.tableH + MUG_HALF + 0.012, i === 1 ? 0.43 : 0.46))); }   // the smith's stands clear of the cheese board

  /** Where diner i's mug really is this frame: its middle, its axis (base to rim) and the side its handle is on. */
  mugNow(i) {
    const p = this.who[i], pose = p.pose;
    return { pos: pose.wpos[p.rig.handR].add(p.frameR.rot(MUG_GRIP.mul(pose.scale))), axis: p.frameR.rot(V3.forward), handle: p.frameR.rot(new V3(Math.cos(HANDLE_TURN * DEG), Math.sin(HANDLE_TURN * DEG), 0)), half: MUG_HALF * pose.scale, radius: MUG_RADIUS * pose.scale };
  }

  /** The puppet curls the thumb with the fingers, which puts it inside a thing as thick as a mug: lay it outside instead. */
  wrapThumb(p) {
    const rig = p.rig, pose = p.pose, bones = rig.fingerBones[1];
    let n = 0;
    for (let k = 0; k < bones.length; k++) if (rig.fingerIsThumb[1][k]) pose.local[bones[k]].copy(rig.restRot[bones[k]].mul(Q.angleAxis(THUMB_CURL[n++] * 38, rig.fingerAxis[1][k])));
    pose.updateSubtree(rig.handR);
    this.game.crowd.setPose(p.actor.slot, pose, p.actor.girth);
  }

  tick(dt) {
    this.prev = this.time; this.time = repeat(this.time + dt, LENGTH);
    const time = this.time, centre = this.centre, tableH = this.tableH;
    for (let i = 0; i < 4; i++) {
      const p = this.who[i], v = this.body[i].sample(time), seat = this.seat[i];
      const rot = Q.yaw(this.seatYaw[i]);
      const laugh = v[6], shake = Math.sin(time * (17 + i * 1.7)) * laugh;
      p.root = seat.clone(); p.yaw = this.seatYaw[i]; p.hip = 0.585 + Math.abs(shake) * 0.006;
      p.lean = v[0] + shake * 2.6; p.twist = v[1]; p.side = v[2]; p.nod = v[5] + shake * 2;
      // where the eyes go
      let target = 0; const lk = this.looks[i];
      for (let k = 0; k < lk.length; k++) if (lk[k][0] <= time) target = lk[k][1]; else break;
      if (lk.length > 0 && time < lk[0][0]) target = lk[lk.length - 1][1];
      p.headLook = target < 4 ? (target === i ? this.head((i + 1) % 4) : this.head(target)) : target === 4 ? this.mugRest(i) : target === 5 ? centre.add(new V3(0, tableH + 0.35, 0)) : new V3(0, 1.4, 0);
      p.headWeight = 1;

      // the mug: one arc from the table to the lips and back; in the toast it goes out over the middle of the table instead
      const lift = smoothStep(0, 1, clamp01(v[3])), toast = clamp01(v[4]);
      const rest = this.mugRest(i);
      // while he drinks the head comes up off his chest: eyes over the rim, chin lifting as the mug tips
      if (lift > 0) { p.headLook = V3.lerp(p.headLook, seat.add(rot.rot(new V3(0, 1.3, 2.5))), lift); p.nod -= 6 * lift; }
      const a = p.actor, rig = a.rig;
      let headJoint = a.pose.wpos[rig.head], headRot = a.pose.wrot[rig.head].mul(rig.restWorldRot[rig.head].inverse);
      if (p.first) { headJoint = seat.add(new V3(0, 1.2, 0)); headRot = rot; }      // nothing solved yet
      const fwd = headRot.rot(V3.forward);
      const tilt = V3.up.mul(0.62).sub(fwd.mul(0.78)).normalized;
      const mouth = headJoint.add(headRot.rot(new V3(0, 0.035, 0.105)));
      const atLips = mouth.sub(tilt.mul(MUG_HALF - 0.01)).add(fwd.mul(0.05));
      const arc = Math.sin(lift * Math.PI) * 0.05;
      let grip = V3.lerp(rest, atLips, lift).add(new V3(0, arc, 0)).add(rot.rot(new V3(arc, 0, 0)));
      let axis = slerpDir(V3.up, tilt, smoothStep(0, 1, invLerp(0.7, 1, lift)));
      if (toast > 0) {
        // each mug keeps to its own quarter of a small square, so the four rims touch and none passes through another
        const outward = this.tableRot.rot(new V3(Math.sign(PX[i]), 0, Math.sign(PZ[i]))).normalized;
        const meet = centre.add(new V3(0, tableH + 0.33, 0)).add(outward.mul(MEET_RADIUS));
        const raised = rest.add(new V3(0, 0.3, 0)).add(rot.rot(new V3(0, 0, -0.06)));
        const t1 = smoothStep(0, 1, invLerp(0, 0.6, toast)), t2 = invLerp(0.6, 1, toast);
        grip = V3.lerp(V3.lerp(grip, raised, t1), meet, t2 * t2);
        axis = slerpDir(axis, V3.up.sub(outward.mul(0.2)).normalized, t2);
        // an arm alone does not reach the middle of the table: come half off the stool and bring the mug shoulder round
        const reach = smoothStep(0, 1, invLerp(0.45, 1, toast));
        p.twist += TOAST_TWIST[i] * reach; p.hip += 0.03 * reach; p.hipShift = new V3(0, 0, 0.06 * reach);
      } else p.hipShift = new V3();
      // the puppet steers the point a hilt would sit at; the mug's middle is a little further into the palm
      const frame = p.first ? Q.look(V3.up, V3.up.cross(rot.rot(V3.forward))) : p.frameR;
      this.mugWant[i] = grip;
      p.gripR = grip.sub(frame.rot(MUG_GRIP.sub(GRIP_R)).mul(a.scale)); p.aimR = axis;
      p.gripL = seat.add(rot.rot(new V3(v[7], v[8], v[9]))); p.aimL = rot.rot(new V3(0.75, 0.1, 0.65)); p.curlL = v[10];
      p.solve(this.game.crowd, dt, 4.2);
      this.wrapThumb(p);
    }
    const prev = this.prev;
    for (const c of this.cues) {
      const crossed = prev <= time ? (c.t > prev && c.t <= time) : (c.t > prev || c.t <= time);
      if (!crossed) continue;
      const at = centre.add(new V3(0, tableH + 0.3, 0)), sfx = (...a) => this.game.sfx(...a);
      if (c.kind === 0) sfx('mugDown', at, 0.7, 0.9);                                    // a palm slaps the table
      if (c.kind === 1) { sfx('mugClink', at, 0.8, 1); sfx('mugClink', at, 0.5, 1.12); }  // the toast
      if (c.kind === 2) sfx('mugDown', this.mugRest(c.who), 0.25, 1.5);                  // a mug set down
      if (c.kind === 3) sfx('laugh', at, 0.6, 1);
    }
  }
}
