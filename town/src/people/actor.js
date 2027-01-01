// One animated body: plays motion-capture clips with cross-fades, pins planted feet with leg IK, turns head and
// chest towards things worth looking at, and writes its pose to the crowd renderer. Port of Actor.cs.
import { V3, Q, RAD, clamp, smooth, lerp, lerpAngle, deltaAngle, moveTowards } from '../core/umath.js';
import { Pose } from './rig.js';

/** Unity's SmoothDamp. state: { v } keeps the velocity between calls. */
export function smoothDamp(cur, target, state, smoothTime, maxSpeed, dt) {
  smoothTime = Math.max(0.0001, smoothTime);
  const omega = 2 / smoothTime, x = omega * dt, exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  let change = cur - target; const orig = target, maxChange = maxSpeed * smoothTime;
  change = clamp(change, -maxChange, maxChange); target = cur - change;
  const temp = (state.v + omega * change) * dt;
  state.v = (state.v - omega * temp) * exp;
  let out = target + (change + temp) * exp;
  if ((orig - cur > 0) === (out > orig)) { out = orig; state.v = (out - orig) / dt; }
  return out;
}

const newFoot = () => ({ locked: false, wasContact: false, pin: new V3(), w: 0 });

export class Actor {
  constructor(rig, clips) {
    this.rig = rig; this.clips = clips; this.pose = new Pose(rig); this.prevPose = new Pose(rig); this.scratch = null;
    this.slot = 0; this.position = new V3(); this.yaw = 0; this.scale = 1; this.girth = null; this.rate = 1;
    this.footLock = true; this.groundY = 0; this.stoop = 0;
    /** Degrees to raise the head by: the recorded takes, moved onto this rig, all carry it too low. */
    this.headLift = 0;
    /** Bring the body down until its soles touch: on this rig the standing and walking takes hang 10 to 15 cm in the air. */
    this.settle = false;
    this.curlL = 0.28; this.curlR = 0.28; this.visible = true;
    this.clip = null; this.clipTime = 0; this.prev = null; this.prevTime = 0; this.fade = 1; this.fadeDur = 0.3;
    this.lookTarget = new V3(); this.lookWeightTarget = 0; this.lookWeight = 0; this.lookYaw = 0; this.lookPitch = 0; this.lookYawVel = { v: 0 }; this.lookPitchVel = { v: 0 };
    this.footL = newFoot(); this.footR = newFoot();
    /** Called after the body is solved so scenes can place hands, props or whole poses. */
    this.afterSolve = null;
    // In-place takes wander about their own origin; the anchor is where a take stood and faced when it started,
    // so a new take always begins exactly where the body already is.
    this.aYaw = 0; this.pYaw = 0; this.aOff = new V3(); this.pOff = new V3();
  }
  get rotation() { return Q.yaw(this.yaw); }
  get forward() { return V3.heading(this.yaw); }
  get clipDone() { return !!this.clip && !this.clip.loop && this.clipTime >= this.clip.length - 0.02; }

  clipAnchor(c, t) {
    const rig = this.rig; this.scratch ||= new Pose(rig);
    c.sample(t, this.scratch);
    const f = this.scratch.local[0].mul(this.scratch.local[rig.pelvis]).mul(rig.restWorldRot[rig.pelvis].inverse).rot(V3.forward);
    return { facing: Math.atan2(f.x, f.z) * RAD, off: new V3(this.scratch.hips.x, 0, this.scratch.hips.z) };
  }

  /** How far above the ground a take carries the lower foot, in metres for a grown body (the middle of a few samples). */
  hover(c) {
    if (c.hover !== undefined) return c.hover;
    const rig = this.rig, P = this.scratch ||= new Pose(rig), lows = [];
    for (let i = 0; i < 25; i++) { c.sample(c.length * i / 25, P); P.solveWorld(new V3(), Q.identity, 1); lows.push(Math.min(P.wpos[rig.footL].y, P.wpos[rig.footR].y) - rig.ankleHeight); }
    return c.hover = Math.max(0, lows.sort((a, b) => a - b)[10]);
  }

  play(clip, fadeTime = 0.35, startTime = 0) {
    if (!clip || (clip === this.clip && clip.loop)) return;
    if (this.clip && !this.clip.loop) {
      // move the actor to where the body really is now, so nothing jumps
      const a = this.clipAnchor(this.clip, this.clipTime), np = this.position.add(Q.yaw(this.yaw - this.aYaw).rot(a.off.sub(this.aOff).mul(this.scale)));
      this.position = new V3(np.x, this.position.y, np.z);
      this.yaw = this.yaw - this.aYaw + a.facing; this.pYaw = a.facing; this.pOff = a.off;
    } else { this.pYaw = 0; this.pOff = new V3(); }
    this.prev = this.clip; this.prevTime = this.clipTime;
    this.clip = clip; this.clipTime = startTime;
    if (clip.loop) { this.aYaw = 0; this.aOff = new V3(); } else { const a = this.clipAnchor(clip, startTime); this.aYaw = a.facing; this.aOff = a.off; }
    this.fadeDur = Math.max(0.01, fadeTime); this.fade = this.prev ? 0 : 1;
  }

  /** Advance time. Returns forward travel this step from the clips' own root motion. */
  advance(dt) {
    if (!this.clip) return 0;
    this.clipTime += dt * this.rate;
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeDur); if (this.prev) this.prevTime += dt * this.rate; }
    let sp = this.clip.loop ? this.clip.speed : 0;
    if (this.fade < 1 && this.prev) sp = lerp(this.prev.loop ? this.prev.speed : 0, sp, smooth(this.fade));
    return sp * this.rate * this.scale * dt;
  }
  resetFeet() { this.footL = newFoot(); this.footR = newFoot(); }

  solve(crowd, dt) {
    if (!this.clip) return;
    const rig = this.rig, pose = this.pose, blending = this.fade < 1 && this.prev;
    let contacts = this.clip.sample(this.clipTime, pose);
    if (blending) {
      const pc = this.prev.sample(this.prevTime, this.prevPose), w = smooth(this.fade);
      this.prevPose.blendTo(pose, w); pose.copyFrom(this.prevPose);
      if (w < 0.5) contacts = pc;
    }
    pose.curlFingers(0, this.curlL, this.curlL * 0.8); pose.curlFingers(1, this.curlR, this.curlR * 0.8);
    const bend = (b, q) => pose.local[b].copy(pose.local[b].mul(rig.restWorldRot[b].inverse).mul(q).mul(rig.restWorldRot[b]));
    if (this.headLift) { bend(rig.neck, Q.angleAxis(-this.headLift * 0.4, V3.right)); bend(rig.head, Q.angleAxis(-this.headLift * 0.6, V3.right)); }
    if (this.stoop !== 0) {
      const lean = Q.angleAxis(this.stoop * 0.5, V3.right);
      bend(rig.spine2, lean); bend(rig.spine3, lean); bend(rig.neck, Q.angleAxis(-this.stoop * 0.45, V3.right));
    }
    const bw = blending ? smooth(this.fade) : 1, rootRot = Q.yaw(this.yaw - lerpAngle(this.pYaw, this.aYaw, bw));
    const root = this.position.sub(rootRot.rot(V3.lerp(this.pOff, this.aOff, bw).mul(this.scale)));
    if (this.settle) root.y -= (blending ? lerp(this.hover(this.prev), this.hover(this.clip), bw) : this.hover(this.clip)) * this.scale;
    pose.solveWorld(root, rootRot, this.scale);
    this.solveLook(dt);
    if (this.footLock) {
      this.pinFoot(this.footL, (contacts & 1) !== 0, rig.thighL, rig.calfL, rig.footL, dt);
      this.pinFoot(this.footR, (contacts & 2) !== 0, rig.thighR, rig.calfR, rig.footR, dt);
    }
    if (this.afterSolve) this.afterSolve(this);
    if (this.visible && crowd) crowd.setPose(this.slot, pose, this.girth);
  }

  solveLook(dt) {
    this.lookWeight = moveTowards(this.lookWeight, this.lookWeightTarget, dt * 1.6);
    if (this.lookWeight <= 0.001 && Math.abs(this.lookYaw) < 0.1) return;
    const rig = this.rig, pose = this.pose, h = rig.head;
    const fwd = pose.wrot[h].mul(rig.restWorldRot[h].inverse).rot(V3.forward), to = this.lookTarget.sub(pose.wpos[h]);
    const curYaw = Math.atan2(fwd.x, fwd.z) * RAD, wantYaw = Math.atan2(to.x, to.z) * RAD;
    const curPitch = Math.asin(clamp(fwd.y, -1, 1)) * RAD, wantPitch = Math.atan2(to.y, Math.hypot(to.x, to.z)) * RAD;
    const dy = clamp(deltaAngle(curYaw, wantYaw) + this.lookYaw, -70, 70) * this.lookWeight, dp = clamp(wantPitch - curPitch + this.lookPitch, -30, 30) * this.lookWeight;
    this.lookYaw = smoothDamp(this.lookYaw, dy, this.lookYawVel, 0.22, 400, dt); this.lookPitch = smoothDamp(this.lookPitch, dp, this.lookPitchVel, 0.22, 400, dt);
    const right = this.rotation.rot(V3.right);
    const turn = (bone, share) => {
      const d = Q.angleAxis(this.lookYaw * share, V3.up).mul(Q.angleAxis(-this.lookPitch * share, right)), parentWorld = pose.wrot[rig.parent[bone]];
      const world = d.mul(parentWorld.mul(pose.local[bone]));
      pose.local[bone].copy(parentWorld.inverse.mul(world)); pose.wrot[bone].copy(world);
    };
    turn(rig.spine3, 0.18); turn(rig.neck, 0.27); turn(rig.head, 0.55);
    pose.updateSubtree(rig.spine3);
  }

  pinFoot(f, contact, thigh, calf, foot, dt) {
    const pose = this.pose, fk = pose.wpos[foot].clone(), s = this.scale, minY = this.groundY + this.rig.ankleHeight * s * 0.92;
    const plant = () => { f.locked = true; f.pin = fk.clone(); if (f.pin.y < minY) f.pin.y = minY; };
    if (contact && !f.wasContact) plant();
    if (!contact) f.locked = false;
    if (f.locked && fk.sub(f.pin).sqrMagnitude > 0.30 * 0.30 * s * s) f.locked = false;
    if (contact && !f.locked && f.w <= 0.01 && f.wasContact) plant();   // re-plant after a shuffle
    f.wasContact = contact;
    f.w = moveTowards(f.w, f.locked ? 1 : 0, dt / (f.locked ? 0.06 : 0.14));
    const target = V3.lerp(fk, f.pin, f.w);
    if (target.y < minY) target.y = minY;
    if (target.sub(fk).sqrMagnitude < 1e-8) return;
    const pole = pose.wpos[calf].sub(pose.wpos[thigh].add(fk).mul(0.5)).add(this.forward.mul(0.04));
    pose.twoBoneIK(thigh, calf, foot, target, pole);
  }
}
