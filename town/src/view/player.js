// Walk-about mode: the viewer steps into the town as a pikeman or a townsman and strolls wherever they like.
// Movement is relative to the camera. Buildings, the canal and people block the way.
// Port of PlayerControl.cs.
import { V3, DEG, RAD, deltaAngle } from '../core/umath.js';
import { SETS } from '../people/sim.js';
import { applyRole } from '../people/wardrobe.js';

const moveTowardsAngle = (a, b, max) => { const d = deltaAngle(a, b); return Math.abs(d) <= max ? b : a + Math.sign(d) * max; };

export class Player {
  constructor(game) {
    this.game = game; this.rig = game.rig; this.active = false; this.choice = 0; this.moving = false; this.savedDist = 150;
    const sim = game.sim, add = (title, x, z, yaw, tweak) => {
      const p = sim.create(true, 'adult', tweak);
      p.role = 'staged'; p.name = 'you'; p.title = title; p.place(x, z, yaw); p.stand(SETS.wait, 99999); return p;
    };
    /** Who the viewer can be; each stands about the square until chosen. */
    this.figures = [
      add('Pikeman', -6.5, -11, 200, l => { applyRole(l, 'pikeman', sim.rng); l.carry = 'pike'; l.stoop = 0; l.scale = 1.03; }),
      add('Townsman', -5.5, -13.2, 20, l => { l.body = 'Ranger'; l.arms = 'Ranger'; l.legs = 'Peasant'; l.feet = 'Ranger'; l.hat = 'felt'; l.carry = 'none'; l.hsvBody = [0.02, 0.75, 1.1]; l.scale = 1.02; }),
    ];
  }
  get who() { return this.figures[this.choice]; }
  get choiceName() { return this.who.title; }
  get position() { return this.who.actor.position; }

  toggle() {
    const rig = this.rig; this.active = !this.active;
    if (this.active) { this.savedDist = rig.dist; this.take(); rig.dist = Math.min(rig.dist, 24); rig.walkMode = true; rig.tracking = () => this.position; }
    else { this.drop(); rig.walkMode = false; rig.tracking = null; rig.dist = Math.max(this.savedDist, 60); }
  }
  next() { if (this.active) this.drop(); this.choice = (this.choice + 1) % this.figures.length; if (this.active) this.take(); }
  take() { this.who.external = true; this.moving = false; }
  drop() { this.who.external = false; this.who.stand(SETS.wait, 99999); }

  tick(dt) {
    if (!this.active || dt <= 0) return;
    const K = this.rig.keys, plan = this.game.plan;
    const kx = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0), ky = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);
    const go = kx !== 0 || ky !== 0, brisk = K.has('ShiftLeft') || K.has('ShiftRight');
    const p = this.who, a = p.actor, clips = a.clips;
    if (go !== this.moving) {
      this.moving = go;
      if (go) { p.doing = 'walking'; a.play(clips.walk_a, 0.25, 0); } else { p.doing = 'standing'; a.play(clips.stand_a, 0.3, 1); }
    }
    if (go) {
      const { ahead, right } = this.rig.groundAxes(), d = right.mul(kx).add(ahead.mul(ky));
      a.rate = brisk ? 1.3 : 0.95;
      a.yaw = moveTowardsAngle(a.yaw, Math.atan2(d.x, d.z) * RAD, 300 * dt);
      const step = a.advance(dt), c = plan.constrain(p.x + Math.sin(a.yaw * DEG) * step, p.z + Math.cos(a.yaw * DEG) * step, 0.3), np = this.pushOut(c.x, c.z);
      a.position = new V3(np.x, 0, np.z); p.ground();
    } else { a.rate = 1; a.advance(dt); if (a.clipDone) a.play(clips.stand_a, 0.5, 0.5); }
  }

  // do not walk through people
  pushOut(x, z) {
    for (const o of this.game.sim.people) {
      if (o === this.who) continue;
      const dx = x - o.x, dz = z - o.z, m = Math.hypot(dx, dz);
      if (m < 0.5 && m > 1e-4) { x = o.x + dx / m * 0.5; z = o.z + dz / m * 0.5; }
    }
    return { x, z };
  }
}
