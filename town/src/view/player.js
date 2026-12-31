// Walk-about mode: the viewer steps into the town as one of the clan pikemen (or a townsman) and strolls wherever
// they like. Movement is relative to the camera. Buildings, the canal and people block the way.
// Port of PlayerControl.cs.
import { V3, DEG, RAD, deltaAngle, moveTowards } from '../core/umath.js';
import { SETS } from '../people/sim.js';

const moveTowardsAngle = (a, b, max) => { const d = deltaAngle(a, b); return Math.abs(d) <= max ? b : a + Math.sign(d) * max; };

export class Player {
  constructor(game) {
    this.game = game; this.rig = game.rig; this.active = false; this.choice = 0; this.moving3d = false; this.savedDist = 150;
    const t = this.townsman = game.sim.create(true, 'adult', l => { l.body = 'Ranger'; l.arms = 'Ranger'; l.legs = 'Peasant'; l.feet = 'Ranger'; l.hat = 'felt'; l.carry = 'none'; l.hsvBody = [0.02, 0.75, 1.1]; l.scale = 1.02; });
    t.role = 'staged'; t.name = 'you';
    t.place(-5.5, -13.2, 20); t.stand(SETS.wait, 99999);
  }
  get figures() { return this.game.folk.figures; }
  get choices() { return this.figures.length + 1; }
  get choiceName() { return this.choice < this.figures.length ? this.figures[this.choice].title : 'Townsman'; }
  get position() { if (this.choice < this.figures.length) { const f = this.figures[this.choice]; return new V3(f.x, f.y, f.z); } return this.townsman.actor.position; }

  toggle() {
    const rig = this.rig; this.active = !this.active;
    if (this.active) { this.savedDist = rig.dist; this.take(); rig.dist = Math.min(rig.dist, 24); rig.walkMode = true; rig.tracking = () => this.position; }
    else { this.drop(); rig.walkMode = false; rig.tracking = null; rig.dist = Math.max(this.savedDist, 60); }
  }
  next() { if (this.active) this.drop(); this.choice = (this.choice + 1) % this.choices; if (this.active) this.take(); }
  take() { if (this.choice < this.figures.length) this.figures[this.choice].controlled = true; else { this.townsman.external = true; this.moving3d = false; } }
  drop() {
    if (this.choice < this.figures.length) { const f = this.figures[this.choice]; f.controlled = false; f.stayHere(); }
    else { this.townsman.external = false; this.townsman.stand(SETS.wait, 99999); }
  }

  tick(dt) {
    if (!this.active || dt <= 0) return;
    const K = this.rig.keys, plan = this.game.plan;
    const kx = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0), ky = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0);
    const go = kx !== 0 || ky !== 0, brisk = K.has('ShiftLeft') || K.has('ShiftRight');
    let wantYaw = 0;
    if (go) { const { ahead, right } = this.rig.groundAxes(), d = right.mul(kx).add(ahead.mul(ky)); wantYaw = Math.atan2(d.x, d.z) * RAD; }

    if (this.choice < this.figures.length) {
      const f = this.figures[this.choice];
      f.speed = moveTowards(f.speed, go ? (brisk ? 2.6 : 1.45) : 0, dt * 6);
      if (go) f.yaw = moveTowardsAngle(f.yaw, wantYaw, 420 * dt);
      const c = plan.constrain(f.x + Math.sin(f.yaw * DEG) * f.speed * dt, f.z + Math.cos(f.yaw * DEG) * f.speed * dt, 0.35), np = this.pushOut(c.x, c.z);
      f.x = np.x; f.z = np.z;
      return;
    }
    const t = this.townsman, a = t.actor, clips = a.clips;
    if (go !== this.moving3d) {
      this.moving3d = go;
      if (go) { t.doing = 'walking'; a.play(clips.walk_a, 0.25, 0); } else { t.doing = 'standing'; a.play(clips.stand_a, 0.3, 1); }
    }
    if (go) {
      a.rate = brisk ? 1.3 : 0.95;
      a.yaw = moveTowardsAngle(a.yaw, wantYaw, 300 * dt);
      const step = a.advance(dt), c = plan.constrain(t.x + Math.sin(a.yaw * DEG) * step, t.z + Math.cos(a.yaw * DEG) * step, 0.3), np = this.pushOut(c.x, c.z);
      a.position = new V3(np.x, 0, np.z); t.ground();
    } else { a.rate = 1; a.advance(dt); if (a.clipDone) a.play(clips.stand_a, 0.5, 0.5); }
  }

  // do not walk through people
  pushOut(x, z) {
    for (const o of this.game.sim.people) {
      if (o === this.townsman && this.choice >= this.figures.length) continue;
      const dx = x - o.x, dz = z - o.z, m = Math.hypot(dx, dz);
      if (m < 0.5 && m > 1e-4) { x = o.x + dx / m * 0.5; z = o.z + dz / m * 0.5; }
    }
    return { x, z };
  }
}
