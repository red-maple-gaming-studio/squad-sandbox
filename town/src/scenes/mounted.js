// The mounted knight who sits his horse before the keep, and the saddled bay tied up at the guardhouse.
// The horse is the one the clan riders use (battle3d/src/horse.js): modelled in code, its stance procedural.
// The knight is not motion capture either: hips on the saddle, feet in the stirrups, hands on rein and lance, by IK.
import { V3, Q, RAD } from '../core/umath.js';
import { Horse, SADDLE } from '../../../battle3d/src/horse.js';
import { applyRole } from '../people/wardrobe.js';

const BAY = [0.58, 0.33, 0.18], MANE = [0.12, 0.1, 0.09];

export class Mounted {
  constructor(game) {
    this.game = game; this.time = 0;
    const plan = game.plan, crowd = game.crowd, rng = game.sim.rng;
    this.horses = (plan.horseSpots || []).map((s, i) => {
      const h = new Horse(crowd, { size: s.ridden ? 1.06 : 1.0, coat: BAY, mane: MANE, cloth: s.ridden ? [0.14, 0.42, 0.5] : [0.42, 0.29, 0.2], trapper: s.ridden }, null);
      h.place(new V3(s.x, 0, s.z), s.yaw * RAD); h.nextToss = 3 + i * 2.3;
      if (s.ridden) {
        const p = game.sim.create(true, 'adult', l => { applyRole(l, 'knight', rng); l.garb = l.garb.map(g => (g[0] === 'heater' ? ['heater', g[1], { spin: -90, col: [0.13, 0.39, 0.47] }] : g)); l.carry = 'spear'; l.stoop = 0; l.scale = 1.02; });
        p.role = 'guard'; p.name = 'mounted knight';
        p.place(s.x, s.z, s.yaw * RAD); p.stand(['stand_a'], 99999, null, true, s.yaw * RAD);
        h.rider = p;
      }
      return h;
    });
  }

  tick(dt) {
    this.time += dt;
    for (const h of this.horses) {
      if (this.time > h.nextToss) { h.toss = 1; h.nextToss = this.time + 6 + Math.random() * 9; }
      h.frame(dt);
      if (h.rider) this.seat(h, h.rider.actor);
    }
  }

  seat(h, a) {
    const pose = a.pose, rig = a.rig, s = a.scale, seat = h.saddle(), rot = h.bodyRot, left = Math.sign(rig.restWorldPos[rig.thighL].x) || -1;
    pose.reset(); pose.curlFingers(0, 0.85, 0.7); pose.curlFingers(1, 0.85, 0.7);
    pose.hips = new V3(0, rig.hipHeight, 0);
    pose.solveWorld(new V3(seat.x, seat.y - (rig.hipHeight - 0.07) * s, seat.z), rot, s);
    const side = 0.3 * h.size + 0.05, at = (x, y, z) => h.bodyPoint(new V3(x, y, z));
    for (const L of [true, false]) {
      const sx = left * (L ? 1 : -1), foot = at(sx * side / h.size, (SADDLE * h.size - 0.66 * s) / h.size, 0.16), toe = rot.mul(Q.euler(-8, sx * 14, 0));
      pose.twoBoneIK(L ? rig.thighL : rig.thighR, L ? rig.calfL : rig.calfR, L ? rig.footL : rig.footR, foot, rot.rot(new V3(sx * 0.9, 0.2, 1)), 1, toe.mul(rig.restWorldRot[L ? rig.footL : rig.footR]));
    }
    // left hand on the rein above the withers; right hand holds the lance upright, its butt by the stirrup
    const sway = Math.sin(this.time * 1.6) * 0.004;
    pose.twoBoneIK(rig.upArmL, rig.loArmL, rig.handL, at(left * 0.1, SADDLE + 0.3 + sway, 0.36), rot.rot(new V3(left * 0.6, -1, -0.4)), 1, rot.mul(Q.euler(0, 0, left * -70)).mul(rig.restWorldRot[rig.handL]));
    const up = rot.mul(Q.fromTo(V3.forward, new V3(0, 1, 0.1).normalized));
    pose.twoBoneIK(rig.upArmR, rig.loArmR, rig.handR, at(-left * 0.36, SADDLE + 0.22, 0.22), rot.rot(new V3(-left * 0.8, -1, -0.5)), 1, up.mul(rig.restWorldRot[rig.handR]));
    a.position = new V3(h.pos.x, 0, h.pos.z);
    this.game.crowd.setPose(a.slot, pose, a.girth);
  }
}
