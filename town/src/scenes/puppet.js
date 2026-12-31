// A hand-directed body for the staged scenes. The choreography says where the hips, chest, hands and feet should
// be; the puppet solves spine, arms and legs with IK, keeps planted feet planted, and adds the follow-through and
// settling that make weight readable. Port of Puppet.cs. These bodies are keyed by hand, not motion capture.
import { V3, Q, RAD, DEG, clamp, clamp01, lerpAngle, smoothStep, repeat, deltaAngle } from '../core/umath.js';
import { smoothDamp } from '../people/actor.js';

/** Where a weapon or mug sits in a fist, relative to the hand joint, in the hand's frame. */
export const GRIP_R = new V3(0.085, -0.03, 0.01), GRIP_L = new V3(-0.085, -0.03, 0.01);

// semi-implicit damped spring: a little overshoot gives recoil and settle for free
function spring(cur, target, vel, freq, damp, dt) {
  const k = freq * freq * 39.48, c = 2 * damp * freq * 6.283;
  vel.v += (k * (target - cur) - c * vel.v) * dt; return cur + vel.v * dt;
}
function spring3(cur, target, vel, freq, damp, dt) {
  const k = freq * freq * 39.48, c = 2 * damp * freq * 6.283;
  vel.x += (k * (target.x - cur.x) - c * vel.x) * dt; vel.y += (k * (target.y - cur.y) - c * vel.y) * dt; vel.z += (k * (target.z - cur.z) - c * vel.z) * dt;
  return new V3(cur.x + vel.x * dt, cur.y + vel.y * dt, cur.z + vel.z * dt);
}
function slerpDir(a, b, t) {
  const d = clamp(a.dot(b), -1, 1), th = Math.acos(d);
  if (th < 1e-4) return V3.lerp(a, b, t).normalized;
  const s = Math.sin(th); return a.mul(Math.sin((1 - t) * th) / s).add(b.mul(Math.sin(t * th) / s)).normalized;
}
const newFoot = () => ({ planted: new V3(), from: new V3(), to: new V3(), t: 0, stepping: false });

export class Puppet {
  /** @param {Person} person a person made by sim.create(); the puppet takes the body over */
  constructor(person) {
    this.person = person; this.actor = person.actor; this.rig = this.actor.rig; this.pose = this.actor.pose;
    person.external = true; person.role = 'staged';
    // directed each frame
    this.root = new V3(); this.yaw = 0; this.hip = 0.95; this.hipShift = new V3();
    this.lean = 0; this.twist = 0; this.side = 0;
    this.headLook = new V3(); this.headWeight = 1; this.nod = 0;
    this.gripR = new V3(); this.gripL = new V3(); this.aimR = V3.up; this.aimL = V3.forward; this.armR = 1; this.armL = 1;
    this.shieldL = true;          // the left hand's frame is given by a facing normal instead of a shaft direction
    this.shieldUp = null; this.shieldHang = 0.8;   // with shieldL: which way the board's long axis (z) should point (a V3, or null to follow the forearm), and how firmly
    this.curlL = 0.92; this.curlR = 0.92;
    this.kneel = 0;               // 0 standing .. 1 right knee on the ground
    this.seated = false; this.footRestL = new V3(); this.footRestR = new V3();
    this.stanceWidth = 0.23; this.lead = 0.2; this.leftLeads = true;
    // results
    this.frameR = Q.identity; this.frameL = Q.identity; this.handR = new V3(); this.handL = new V3();
    // smoothing state
    this.sLean = 0; this.sTwist = 0; this.sSide = 0; this.sHip = 0; this.vLean = { v: 0 }; this.vTwist = { v: 0 }; this.vSide = { v: 0 }; this.vHip = { v: 0 };
    this.sGripR = new V3(); this.sGripL = new V3(); this.vGripR = new V3(); this.vGripL = new V3(); this.sAimR = V3.up; this.sAimL = V3.forward;
    this.sRoot = new V3(); this.vRoot = new V3(); this.sYaw = 0; this.first = true;
    this.fl = newFoot(); this.fr = newFoot(); this.breath = person.rng.range(0, 6);
    this.lookYaw = 0; this.lookPitch = 0; this.lookYawV = { v: 0 }; this.lookPitchV = { v: 0 };
    /** (V3) => void, called when a stepping foot lands */
    this.onFootfall = null;
    /** (grip, aim) => {grip, aim}: a scene may keep what the right hand holds out of things. Called after smoothing, before the arm is solved. */
    this.constrainR = null;
    this.rollR = null; this.rollL = null;      // each hand's x axis on the last frame
    this.rollRate = 900; this.frameDt = 0;     // the fastest a hand may roll about what it holds (degrees a second)
    this.stepTime = 0.3;          // seconds one step takes
    this.stepLead = 0.14; this.stepLeadMax = 0.2;   // a step lands this many seconds of travel ahead, up to so many metres
    this.stepChase = false;       // a foot in the air keeps homing on where the body is going
    this.hopAt = Infinity;        // a planted foot left this far behind (m) steps even while the other is in the air
  }

  footHome(left, rot, at) {
    const fwd = left === this.leftLeads ? this.lead : -this.lead;
    let local = new V3(left ? -this.stanceWidth : this.stanceWidth, 0, fwd);
    if (this.kneel > 0.5 && !left) local = new V3(this.stanceWidth * 0.8, 0, -0.5);
    const p = at.add(rot.rot(local)); p.y = at.y + 0.05; return p;
  }

  /** Solve the body for this frame and write it to the crowd renderer. */
  solve(crowd, dt, armFreq = 5.5) {
    const rig = this.rig, pose = this.pose, actor = this.actor, want = Q.yaw(this.yaw);
    if (this.first) {
      this.first = false; this.sRoot = this.root.clone(); this.sYaw = this.yaw; this.sLean = this.lean; this.sTwist = this.twist; this.sSide = this.side; this.sHip = this.hip;
      this.sGripR = this.gripR.clone(); this.sGripL = this.gripL.clone(); this.sAimR = this.aimR.normalized; this.sAimL = this.aimL.normalized;
      this.fl.planted = this.seated ? this.footRestL.clone() : this.footHome(true, want, this.root); this.fr.planted = this.seated ? this.footRestR.clone() : this.footHome(false, want, this.root);
    }
    this.frameDt = dt;
    const sub = dt > 0.02 ? 2 : 1, h = dt / sub;
    for (let i = 0; i < sub; i++) {
      this.sRoot = spring3(this.sRoot, this.root, this.vRoot, 3.2, 0.9, h);
      this.sLean = spring(this.sLean, this.lean, this.vLean, 3.4, 0.62, h); this.sTwist = spring(this.sTwist, this.twist, this.vTwist, 3.6, 0.6, h); this.sSide = spring(this.sSide, this.side, this.vSide, 3.2, 0.7, h);
      this.sHip = spring(this.sHip, this.hip, this.vHip, 3.0, 0.6, h);
      this.sGripR = spring3(this.sGripR, this.gripR, this.vGripR, armFreq, 0.62, h); this.sGripL = spring3(this.sGripL, this.gripL, this.vGripL, armFreq, 0.7, h);
    }
    this.sYaw = lerpAngle(this.sYaw, this.yaw, 1 - Math.exp(-dt * 7));
    this.sAimR = slerpDir(this.sAimR, this.aimR.normalized, clamp01(1 - Math.exp(-dt * 16))); this.sAimL = slerpDir(this.sAimL, this.aimL.normalized, clamp01(1 - Math.exp(-dt * 12)));
    this.breath += dt;
    const br = Math.sin(this.breath * 1.9), sLean = this.sLean, sTwist = this.sTwist, sSide = this.sSide;

    const rot = Q.yaw(this.sYaw), s = actor.scale;
    pose.reset(); pose.curlFingers(0, this.curlL, this.curlL * 0.85); pose.curlFingers(1, this.curlR, this.curlR * 0.85);
    pose.hips = new V3(this.hipShift.x, this.sHip + br * 0.004, this.hipShift.z - sLean * 0.0028);
    pose.solveWorld(this.sRoot, rot, s);
    const R = (l, t, sd) => rot.mul(Q.euler(l, t, 0)).mul(Q.euler(0, 0, -sd)), set = (bone, q) => pose.setWorldRot(bone, q.mul(rig.restWorldRot[bone]));
    set(rig.pelvis, R(sLean * 0.22, sTwist * 0.25, sSide * 0.3));
    set(rig.spine1, R(sLean * 0.5, sTwist * 0.5, sSide * 0.55));
    set(rig.spine2, R(sLean * 0.78 + br * 0.6, sTwist * 0.78, sSide * 0.8));
    set(rig.spine3, R(sLean + br * 1.2, sTwist, sSide));
    // shoulders hang instead of sitting in the T-pose
    set(rig.clavL, R(sLean, sTwist, sSide - 7)); set(rig.clavR, R(sLean, sTwist, sSide + 7));
    pose.updateSubtree(rig.pelvis);

    // head: towards what matters, eased
    const to = this.headLook.sub(pose.wpos[rig.head]), chest = R(sLean * 0.6, sTwist, sSide * 0.5);
    if (to.sqrMagnitude > 0.01 && this.headWeight > 0) {
      const local = chest.inverse.rot(to.normalized);
      const hy = clamp(Math.atan2(local.x, local.z) * RAD, -75, 75), hp = clamp(-Math.asin(clamp(local.y, -1, 1)) * RAD, -35, 40);
      this.lookYaw = smoothDamp(this.lookYaw, this.lookYaw + deltaAngle(this.lookYaw, hy * this.headWeight), this.lookYawV, 0.16, 600, dt);
      this.lookPitch = smoothDamp(this.lookPitch, hp * this.headWeight + this.nod, this.lookPitchV, 0.16, 600, dt);
    } else {
      this.lookYaw = smoothDamp(this.lookYaw, this.lookYaw + deltaAngle(this.lookYaw, 0), this.lookYawV, 0.2, 600, dt);
      this.lookPitch = smoothDamp(this.lookPitch, this.nod, this.lookPitchV, 0.2, 600, dt);
    }
    pose.setWorldRot(rig.neck, chest.mul(Q.euler(this.lookPitch * 0.35, this.lookYaw * 0.4, 0)).mul(rig.restWorldRot[rig.neck]));
    pose.setWorldRot(rig.head, chest.mul(Q.euler(this.lookPitch, this.lookYaw, 0)).mul(rig.restWorldRot[rig.head]));
    pose.updateSubtree(rig.neck);

    // arms
    const held = this.constrainR ? this.constrainR(this.sGripR, this.sAimR) : null;
    const a = this.solveArm(false, held ? held.grip : this.sGripR, held ? held.aim : this.sAimR, false, this.armR, rot.rot(new V3(0.75, -0.8, -0.4))); this.frameR = a.frame; this.handR = a.hand;
    const b = this.solveArm(true, this.sGripL, this.sAimL, this.shieldL, this.armL, rot.rot(new V3(-0.75, -0.8, -0.4))); this.frameL = b.frame; this.handL = b.hand;

    // legs
    if (this.seated) {
      this.legTo(true, this.footRestL, rot, rot.rot(new V3(-0.15, 0.3, 1))); this.legTo(false, this.footRestR, rot, rot.rot(new V3(0.15, 0.3, 1)));
    } else {
      this.step(this.fl, true, rot, dt, this.fr); this.step(this.fr, false, rot, dt, this.fl);
      this.legTo(true, this.fl.planted, rot, rot.rot(new V3(-0.25, 0.1, 1)));
      const poleR = V3.lerp(rot.rot(new V3(0.25, 0.1, 1)), rot.rot(new V3(0.1, -1, 0.45)), smoothStep(0, 1, this.kneel));
      this.legTo(false, this.fr.planted, rot, poleR);
    }
    crowd.setPose(actor.slot, pose, actor.girth);
    actor.position = this.sRoot.clone(); actor.yaw = this.sYaw;
  }

  solveArm(left, grip, aim, byNormal, weight, pole) {
    const rig = this.rig, pose = this.pose, up = left ? rig.upArmL : rig.upArmR, lo = left ? rig.loArmL : rig.loArmR, hd = left ? rig.handL : rig.handR;
    const off = (left ? GRIP_L : GRIP_R).mul(pose.scale);
    let frame = Q.identity, target = grip;
    for (let pass = 0; pass < 2; pass++) {
      pose.twoBoneIK(up, lo, hd, target, pole, weight);
      let f = pose.wpos[hd].sub(pose.wpos[lo]).normalized; if (left) f = f.neg();
      let x, y, z;
      if (byNormal) {
        y = aim; x = this.rollAxis(left, f, y, y.cross(V3.up));
        // a shield hangs by its own weight: lean its long axis (z) towards shieldUp instead of leaving it to the forearm
        const hang = left && this.shieldUp ? this.shieldUp.sub(y.mul(this.shieldUp.dot(y))) : null;
        if (hang && hang.sqrMagnitude > 1e-4) { const mixed = y.cross(hang.normalized).mul(this.shieldHang).add(x.mul(1 - this.shieldHang)); if (mixed.sqrMagnitude > 1e-6) x = mixed.normalized; }
        z = x.cross(y);
      }
      else { z = aim; x = this.rollAxis(left, f, z, V3.up.cross(z)); y = z.cross(x); }
      frame = Q.look(z, y);
      target = grip.sub(frame.rot(off));
    }
    // the wrist goes where this frame puts it, so what the fist holds sits exactly at the grip
    pose.twoBoneIK(up, lo, hd, target, pole, weight);
    if (left) this.rollL = frame.rot(V3.right); else this.rollR = frame.rot(V3.right);
    if (weight > 0.01) { pose.setWorldRot(hd, Q.slerp(pose.wrot[hd], frame.mul(rig.restWorldRot[hd]), weight)); pose.updateSubtree(hd); }
    return { hand: pose.wpos[hd].clone(), frame: pose.wrot[hd].mul(rig.restWorldRot[hd].inverse) };
  }

  // The hand's x axis: the forearm's direction, squared to `axis` (the shaft, or a shield's normal). When the forearm
  // runs nearly along the axis that is ill-defined and would spin from frame to frame, so it leans on the last frame's.
  rollAxis(left, forearm, axis, fallback) {
    let x = forearm.sub(axis.mul(forearm.dot(axis))); const m = x.magnitude, last = left ? this.rollL : this.rollR;
    x = m < 1e-2 ? fallback.normalized : x.div(m);
    if (!last) return x;
    let keep = last.sub(axis.mul(last.dot(axis))); const w = clamp01((m - 0.2) / 0.3);
    if (keep.sqrMagnitude < 1e-4) return x;
    keep = keep.normalized;
    if (w < 1) { const mixed = keep.mul(1 - w).add(x.mul(w)); if (mixed.sqrMagnitude > 1e-6) x = mixed.normalized; }
    // a wrist turns over quickly but not in one frame
    const turn = Math.acos(clamp(keep.dot(x), -1, 1)), most = this.rollRate * DEG * this.frameDt;
    if (turn <= most || !(most > 0)) return x;
    const about = keep.cross(x);
    return Q.angleAxis(most * RAD, about.sqrMagnitude > 1e-8 ? about : axis).rot(keep);
  }

  legTo(left, foot, rot, pole) {
    const rig = this.rig, pose = this.pose, th = left ? rig.thighL : rig.thighR, ca = left ? rig.calfL : rig.calfR, ft = left ? rig.footL : rig.footR;
    const ankle = foot.add(new V3(0, rig.ankleHeight * pose.scale - 0.05 + 0.045, 0));
    let toe = rot.mul(Q.yaw(left ? -12 : 12));
    if (!left && this.kneel > 0.5 && !this.seated) toe = toe.mul(Q.euler(55, 0, 0));
    pose.twoBoneIK(th, ca, ft, ankle, pole, 1, toe.mul(rig.restWorldRot[ft]));
  }

  step(f, left, rot, dt, other) {
    const home = this.footHome(left, rot, this.sRoot);
    const leadBy = () => { const v = new V3(this.vRoot.x, 0, this.vRoot.z).mul(this.stepLead), m = v.magnitude; return m > this.stepLeadMax ? v.mul(this.stepLeadMax / m) : v; };
    if (f.stepping) {
      if (this.stepChase) f.to = home.add(leadBy());
      f.t += dt / this.stepTime;
      const u = smoothStep(0, 1, clamp01(f.t));
      f.planted = V3.lerp(f.from, f.to, u).add(new V3(0, Math.sin(u * Math.PI) * 0.085, 0));
      if (f.t >= 1) { f.stepping = false; f.planted = f.to.clone(); if (this.onFootfall) this.onFootfall(f.to); }
      return;
    }
    const err = Math.hypot(home.x - f.planted.x, home.z - f.planted.z);
    if (err > (this.kneel > 0.5 ? 0.12 : 0.24) && (!other.stepping || err > this.hopAt)) {
      f.stepping = true; f.t = 0; f.from = f.planted.clone();
      f.to = home.add(leadBy());
    }
  }
}

/** A looping track of keyed values with smooth interpolation; a key can be marked as a strike so motion accelerates into it. */
export class Track {
  constructor(width, length = 16) { this.times = []; this.values = []; this.strike = []; this.length = length; this.result = new Array(width).fill(0); this.sorted = true; }
  key(t, ...v) { this.times.push(t); this.values.push(v); this.strike.push(false); this.sorted = false; return this; }
  hit(t, ...v) { this.times.push(t); this.values.push(v); this.strike.push(true); this.sorted = false; return this; }
  sort() {
    const idx = this.times.map((_, i) => i).sort((a, b) => this.times[a] - this.times[b]);
    this.times = idx.map(i => this.times[i]); this.values = idx.map(i => this.values[i]); this.strike = idx.map(i => this.strike[i]); this.sorted = true;
  }
  sample(t) {
    if (!this.sorted) this.sort();
    const n = this.times.length; t = repeat(t, this.length);
    let i1 = 0; while (i1 < n && this.times[i1] <= t) i1++;
    const a = (i1 - 1 + n) % n, b = i1 % n; let ta = this.times[a], tb = this.times[b];
    if (i1 === 0) ta -= this.length; if (i1 === n) tb += this.length;
    let u = clamp01((t - ta) / Math.max(1e-4, tb - ta));
    if (this.strike[b]) u = u * u * (1.6 - 0.6 * u);                 // wind-up lingers, the blow lands fast
    else if (this.strike[a]) u = 1 - (1 - u) * (1 - u);              // snaps off the contact, then settles
    else u = u * u * (3 - 2 * u);
    const va = this.values[a], vb = this.values[b], r = this.result;
    for (let k = 0; k < r.length; k++) r[k] = va[k] + (vb[k] - va[k]) * u;
    return r;
  }
}
