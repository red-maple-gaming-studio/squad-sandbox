// One clan unit on the field. Standing and walking are recorded CMU motion played by the town's Actor (with its
// planted feet); on top of that the arms that hold something are placed by IK, and an attack is a hand-keyed track
// (attacks.js) that bends the spine, shifts the hips over planted feet and drives the arms. A Rider has no recorded
// motion at all: he sits a procedural horse and is posed by hand.
import { V3, Q, RAD, clamp, clamp01, lerpAngle, deltaAngle, moveTowards } from '../../town/src/core/umath.js';
import { Actor } from '../../town/src/people/actor.js';
import { Puppet, GRIP_R, GRIP_L } from '../../town/src/scenes/puppet.js';
import { dressUnit, BOW } from './outfit.js';
import { KITS, CARRY, N, LEAN, TWIST, DROP, FWD, GR, AR, GL, AL, WR, WL, SNAP } from './attacks.js';
import { Horse, SADDLE } from './horse.js';

// standing takes, and the stretch of each that stays upright (some takes have the actor bend down to look at something)
const IDLES = { stand_a: [0.4, 7.8], wait_a: [3.2, 5.8], wait_b: [8.5, 15.8] };   // the upright stretch of each take: [from, to] seconds
const HURRY = 1.3;                 // walks are played this much faster than recorded: a battle is brisk
const RIDE_SPEED = 3.4, RIDE_WALK = 1.5;
const BODY_GAP = 0.27;             // how far in front of a body's middle a blow lands

/** The town's puppet, used only for its arm solver (grip exactly at the fist, wrist roll kept steady). */
class Arms extends Puppet { constructor(actor) { super({ actor, rng: { range: () => 0 } }); } }

function slerpDir(a, b, t) {
  const th = Math.acos(clamp(a.dot(b), -1, 1)); if (th < 1e-4 || t <= 0) return a; if (t >= 1) return b;
  const s = Math.sin(th); return a.mul(Math.sin((1 - t) * th) / s).add(b.mul(Math.sin(t * th) / s)).normalized;
}
const flip = v => new V3(-v.x, v.y, v.z);   // between the world and its mirror image
const v3 = (a, i) => new V3(a[i], a[i + 1], a[i + 2]);

/**
 * The baked rig and motion are left-handed, so a unit lives in the mirror image of the world (x turned over) and is drawn
 * turned back: its weapon is then in its own right hand, as on the sheets. Everything inside works in mirrored
 * coordinates (p, h, yaw, order); what the game sees and gives (pos, home, points, show, carry) is in the world's.
 */
export class Unit {
  constructor(game, def, side) {
    this.game = game; this.def = def; this.side = side; this.id = def.id; this.name = def.name;
    const assets = game.assets, sex = def.female ? 'F' : 'M', crowd = game.crowd;
    const a = this.actor = new Actor(assets.rigs[sex], assets.clips[sex].clips); a.slot = crowd.addPerson();
    this.held = dressUnit(assets, crowd, a, def);
    this.kit = KITS[def.kit]; this.arms = new Arms(a);
    this.hold = this.kit.hold.slice();
    this.leftKind = this.held.left;
    if (this.leftKind === 'hang') { this.hold.splice(GL, 3, ...CARRY.L); this.hold.splice(AL, 3, ...CARRY.aL); this.hold[WL] = 1; }
    if (this.held.right === 'hang') { this.hold.splice(GR, 3, ...CARRY.R); this.hold.splice(AR, 3, ...CARRY.aL); this.hold[WR] = 1; }
    if (def.kit === 'rider' && !this.leftKind) { this.leftKind = 'rein'; this.hold.splice(GL, 3, -0.14, 1.12, 0.36); this.hold.splice(AL, 3, 0, 1, 0); }
    this.arms.shieldUp = this.leftKind === 'shield' ? V3.up : null;
    a.curlR = this.hold[WR] > 0 ? 0.9 : 0.3; a.curlL = this.hold[WL] > 0 || this.leftKind ? 0.9 : 0.3;
    this.horse = def.mount ? new Horse(crowd, def.mount, p => game.sfx('hoof', flip(p), 0.5)) : null; if (this.horse) crowd.mirror(this.horse.row);
    a.afterSolve = () => this.overlay();
    this.vals = this.hold.slice(); this.dt = 0;
    this.shown = false; this.h = new V3(); this.hy = 0; this.p = new V3(); this.yaw = 0;
    this.state = 'idle'; this.path = []; this.then = null; this.kt = -1; this.order = null; this.cued = false;
    this.flinch = 0; this.shot = null; this.rideSpeed = 0;
    this.walk = a.clips[def.walk] || a.clips.walk_b; this.idleAt = 0;
    this.reach = this.kit.ranged ? 0 : this.kit.contact * a.scale + BODY_GAP;
    this.hideProps();
    crowd.hide(a.slot); if (this.horse) this.horse.hide();
  }
  get pos() { return flip(this.p); }
  get home() { return flip(this.h); }
  get busy() { return this.state !== 'idle'; }
  get scale() { return this.actor.scale; }

  // ---------- placing ----------
  show(home, yaw) {
    yaw = -yaw; this.shown = true; this.h = flip(home); this.hy = yaw; this.p = flip(home); this.yaw = yaw;
    this.state = 'idle'; this.path = []; this.kt = -1; this.order = null; this.shot = null; this.flinch = 0; this.rideSpeed = 0; this.vals = this.hold.slice();
    const a = this.actor; a.position = this.p.clone(); a.yaw = yaw; a.clip = null; a.prev = null; a.resetFeet(); a.lookWeightTarget = 0;
    if (this.horse) this.horse.place(this.p, yaw); else this.nextIdle(true);
    this.hideProps();
  }
  /** Held by the pointer while the squads are being arranged: stands wherever it is put. */
  carry(p) {
    this.p = new V3(-p.x, 0, p.z); this.h = this.p.clone();
    if (this.horse) this.horse.place(this.p, this.yaw); else { const a = this.actor; a.position = this.p.clone(); a.resetFeet(); }
  }
  hide() { this.shown = false; this.game.crowd.hide(this.actor.slot); if (this.horse) this.horse.hide(); }
  hideProps() { for (let k = 0; k < 6; k++) this.game.crowd.setProp(this.actor.slot, k, new V3(0, -50, 0), Q.identity, 0); }

  nextIdle(first = false) {
    const a = this.actor, names = Object.keys(IDLES).filter(n => a.clips[n] && a.clips[n] !== a.clip), name = names[Math.floor(Math.random() * names.length)], w = IDLES[name];
    a.rate = 1; a.play(a.clips[name], first ? 0.01 : 0.5, w[0] + Math.random() * (w[1] - w[0]) * 0.4); this.idleEnd = w[1];
  }

  // ---------- orders ----------
  /**
   * Attack. o: { target?: Unit, point: V3 (where the blow or shot lands), stand?: V3 (where a melee unit strikes from),
   * via?: V3[] (the way there), onHit?: () => void, done?: () => void }
   */
  attack(o) {
    o = { ...o, at: o.point, point: flip(o.point), stand: o.stand ? flip(o.stand) : null, via: (o.via || []).map(flip) };
    this.order = o; this.cued = false;
    const strike = () => { this.face(o.point, () => { this.state = 'strike'; this.kt = 0; }); };
    if (this.kit.ranged || !o.stand) strike(); else this.go([...(o.via || []), o.stand], strike);
  }
  go(points, then) {
    this.path = points.map(p => p.clone()); this.then = then; this.state = 'turn';
    if (!this.horse) { const a = this.actor; a.rate = HURRY; a.play(this.walk, 0.3, Math.random()); this.p = new V3(a.position.x, this.p.y, a.position.z); this.yaw = a.yaw; }
  }
  face(point, then) { this.faceYaw = Math.atan2(point.x - this.p.x, point.z - this.p.z) * RAD; this.then = then; this.state = 'face'; }
  finish() {
    const o = this.order; this.order = null;
    const rest = () => { this.faceYaw = this.hy; this.then = () => { this.state = 'idle'; if (o && o.done) o.done(); }; this.state = 'face'; };
    if (V3.distance(this.p.flat(), this.h.flat()) > 0.2) this.go([...(o && o.via ? o.via.slice().reverse() : []), this.h], rest); else rest();
  }
  /** Struck: a short recoil. */
  hit() { this.flinch = 1; if (this.horse) this.horse.toss = 1; }
  /** Where a blow aimed at this unit lands, coming from `from`. */
  hitPoint(from) {
    const d = from.sub(this.pos).flat().normalized;
    if (this.horse) { const c = flip(this.horse.chest()); return new V3(c.x + d.x * 0.1, c.y, c.z + d.z * 0.1); }
    return new V3(this.pos.x + d.x * BODY_GAP, this.p.y + 1.22 * this.scale * (1 - (this.actor.stoop || 0) * 0.006), this.p.z + d.z * BODY_GAP);
  }

  // ---------- frame ----------
  tick(dt) {
    if (!this.shown) return;
    this.dt = dt; const a = this.actor, mounted = !!this.horse;
    let travel = mounted ? 0 : a.advance(dt);
    this.flinch = Math.max(0, this.flinch - dt * 2.4);
    const turnTo = (yaw, rate) => { const d = deltaAngle(this.yaw, yaw); this.yaw += clamp(d, -rate * dt, rate * dt); return Math.abs(d) < 2; };
    switch (this.state) {
      case 'idle':
        if (!mounted) {
          if (!a.clip || a.clip.loop) this.nextIdle();
          else if (a.clipDone || a.clipTime >= this.idleEnd) { if (V3.distance(this.bodyAt(), this.h.flat()) > 0.45) { this.order = null; this.go([this.h], () => { this.faceYaw = this.hy; this.then = () => { this.state = 'idle'; this.nextIdle(); }; this.state = 'face'; }); } else this.nextIdle(); }
        }
        break;
      case 'turn': {   // turn on the spot towards the next point before setting off
        if (!this.path.length) { this.arrive(); break; }
        const to = this.path[0], want = Math.atan2(to.x - this.p.x, to.z - this.p.z) * RAD;
        if (Math.abs(deltaAngle(this.yaw, want)) < 50 || V3.distance(to.flat(), this.p.flat()) < 0.3) this.state = 'walk';
        else turnTo(want, mounted ? 170 : 420);
        break;
      }
      case 'walk': {
        const to = this.path[0], d = to.sub(this.p).flat(), dist = d.magnitude, want = Math.atan2(d.x, d.z) * RAD;
        if (mounted) {
          const last = this.path.length === 1, top = dist < 2.2 && last ? RIDE_WALK : RIDE_SPEED;
          this.rideSpeed = moveTowards(this.rideSpeed, top, dt * 5); travel = this.rideSpeed * dt;
        }
        this.yaw = lerpAngle(this.yaw, want, dt * (mounted ? 5 : 9));
        if (dist <= Math.max(travel, 0.04)) { this.p = new V3(to.x, this.p.y, to.z); this.path.shift(); if (!this.path.length) this.arrive(); }
        else this.p = this.p.add(d.mul(travel / dist));
        break;
      }
      case 'face':
        if (!mounted) this.syncFromActor();
        if (turnTo(this.faceYaw, mounted ? 170 : 420)) { const t = this.then; this.then = null; this.state = 'wait'; if (t) t(); }
        break;
      case 'strike': {
        this.kt += dt; const k = this.kit, o = this.order;
        if (!this.cued && this.kt >= k.cue + 0.04) { this.cued = true; this.onCue(); }
        if (this.kt >= k.length && !this.shot) { this.kt = -1; this.state = 'wait'; this.finish(); }
        if (o && o.target) { a.lookTarget = o.point.add(new V3(0, 0.3, 0)); a.lookWeightTarget = 0.7; }
        break;
      }
    }
    // standing, a unit keeps its head up and its eyes on the other side (the recorded takes look at the ground)
    if (this.state !== 'strike') { a.lookTarget = this.p.add(V3.heading(this.state === 'idle' ? this.hy : this.yaw).mul(9)).add(new V3(0, 1.62 * a.scale, 0)); a.lookWeightTarget = 0.8; }
    if (mounted) { this.rideSpeed = this.state === 'walk' ? this.rideSpeed : 0; this.horse.pos = this.p.clone(); this.horse.yaw = this.yaw; this.horse.frame(dt); }
    else if (this.state === 'walk') { a.position = this.p.clone(); a.yaw = this.yaw; }
    else if (this.state === 'turn' || this.state === 'face') a.yaw = this.yaw;
    this.solve(dt);
    if (this.shot) this.fly(dt);
  }
  /** Standing takes shift their weight about; this is where the body really is. */
  bodyAt() { const p = this.actor.pose.wpos[this.actor.rig.pelvis]; return new V3(p.x, 0, p.z); }
  syncFromActor() { const a = this.actor; this.p = new V3(a.position.x, this.p.y, a.position.z); }
  arrive() {
    const a = this.actor;
    if (!this.horse) { a.rate = 1; this.nextIdle(); a.position = this.p.clone(); }
    const t = this.then; this.then = null; this.state = 'wait'; if (t) t();
  }

  onCue() {
    const k = this.kit, o = this.order, g = this.game; if (!o) return;
    const land = () => { if (o.target) o.target.hit(); if (o.onHit) o.onHit(o.at, this); };
    if (!k.ranged) { g.sfx(k.sound, o.at, 0.9, 0.9 + Math.random() * 0.2); land(); return; }
    g.sfx(k.sound, this.pos, 0.6, 1.1);
    if (this.held.left === 'bow') this.shot = { kind: 'arrow', slot: BOW.arrow, from: this.nock.clone(), to: o.point, t: 0, time: clamp(V3.distance(this.nock, o.point) / 26, 0.18, 0.7), arc: 0.25, land };
    else if (k.cast) this.shot = { kind: 'orb', slot: 0, from: this.staffHead(), to: o.point, t: 0, time: clamp(V3.distance(this.p, o.point) / 13, 0.3, 1.1), arc: 0.3, land, col: this.held.props.orb || [2, 2, 2] };
    else this.shot = { kind: 'pouch', slot: 0, from: (k.left ? this.fistL : this.fistR).clone(), to: o.point, t: 0, time: clamp(V3.distance(this.p, o.point) / 9, 0.5, 1.3), arc: 1.6, land };
  }
  staffHead() { return this.fistR.add(this.aimR.mul(0.8 * this.scale)); }
  fly(dt) {
    const s = this.shot, c = this.game.crowd; s.t += dt / s.time;
    const u = clamp01(s.t), at = p => { const q = V3.lerpU(s.from, s.to, p); q.y += Math.sin(p * Math.PI) * s.arc; return q; };
    const p = at(u), dir = at(Math.min(1, u + 0.02)).sub(at(Math.max(0, u - 0.02))).normalized;
    c.setProp(this.actor.slot, s.slot, s.kind === 'arrow' ? p.sub(dir.mul(0.7 * this.scale)) : p, s.kind === 'pouch' ? Q.euler(u * 500, 0, u * 200) : Q.look(dir), s.kind === 'orb' ? 1 + Math.sin(u * 30) * 0.15 : this.scale);
    if (s.kind === 'orb') this.game.glow(flip(p), s.col, 2);
    if (s.t >= 1) { c.setProp(this.actor.slot, s.slot, new V3(0, -50, 0), Q.identity, 0); this.shot = null; s.land(); }
  }

  solve(dt) {
    const a = this.actor, crowd = this.game.crowd;
    // the kit's numbers for this frame, eased a little so an arm has some weight
    const want = this.kt >= 0 ? this.kit.track.sample(Math.min(this.kt, this.kit.length)) : this.hold, k = 1 - Math.exp(-dt * 24);
    for (let i = 0; i < N; i++) this.vals[i] += (want[i] - this.vals[i]) * (i === SNAP ? 1 - Math.exp(-dt * 40) : k);
    a.curlL = Math.max(this.leftKind ? 0.9 : 0.3, 0.9 * this.vals[WL]);   // the free hand closes when it takes the shaft
    if (this.horse) {
      // seated: no recorded motion. The hips ride the saddle, the legs go to the stirrups, the rest is the kit.
      const h = this.horse, pose = a.pose, rig = a.rig, s = a.scale, seat = h.saddle(), rot = h.bodyRot;
      pose.reset(); pose.curlFingers(0, a.curlL, a.curlL * 0.8); pose.curlFingers(1, a.curlR, a.curlR * 0.8);
      this.root = new V3(seat.x, seat.y - (rig.hipHeight - 0.07) * s, seat.z);
      pose.hips = new V3(0, rig.hipHeight, 0);
      pose.solveWorld(this.root, rot, s);
      a.position = this.p.clone(); a.yaw = this.yaw;
      this.overlay();
      const side = 0.3 * h.size + 0.05, stir = x => h.bodyPoint(new V3(x / h.size, (SADDLE * h.size - 0.66 * s) / h.size, 0.16));
      for (const L of [true, false]) {
        const sx = (Math.sign(rig.restWorldPos[rig.thighL].x) || -1) * (L ? 1 : -1), foot = stir(sx * side), toe = rot.mul(Q.euler(-8, sx * 14, 0));
        pose.twoBoneIK(L ? rig.thighL : rig.thighR, L ? rig.calfL : rig.calfR, L ? rig.footL : rig.footR, foot, rot.rot(new V3(sx * 0.9, 0.2, 1)), 1, toe.mul(rig.restWorldRot[L ? rig.footL : rig.footR]));
      }
      crowd.setPose(a.slot, pose, a.girth);
    } else a.solve(crowd, dt);
  }

  /** After the recorded motion is solved: the attack's body, and the arms that hold things. */
  overlay() {
    const a = this.actor, pose = a.pose, rig = a.rig, s = a.scale, v = this.vals, mounted = !!this.horse, dt = this.dt;
    const rot = mounted ? this.horse.bodyRot : Q.yaw(a.yaw), fl = this.flinch * this.flinch;
    const lean = v[LEAN] - fl * 16, twist = v[TWIST] + fl * 6, drop = v[DROP], fwd = v[FWD] - fl * 0.1;
    if (!mounted && (Math.abs(drop) > 1e-3 || Math.abs(fwd) > 1e-3)) {
      // the hips travel; the feet stay where they are planted
      const feet = [rig.footL, rig.footR].map(f => pose.wpos[f].clone()), shift = rot.rot(new V3(0, -drop * s, fwd * s));
      for (const p of pose.wpos) { p.x += shift.x; p.y += shift.y; p.z += shift.z; }
      [[rig.thighL, rig.calfL, rig.footL], [rig.thighR, rig.calfR, rig.footR]].forEach(([th, ca, ft], i) => {
        const pole = pose.wpos[ca].sub(pose.wpos[th].add(feet[i]).mul(0.5)).add(rot.rot(V3.forward).mul(0.06));
        pose.twoBoneIK(th, ca, ft, feet[i], pole);
      });
    }
    if (Math.abs(lean) > 0.05 || Math.abs(twist) > 0.05 || mounted) {
      const sway = mounted ? Math.sin(this.horse.travel * Math.PI * 4) * 2 * clamp01(this.horse.speed) + 4 : 0;
      for (const bone of [rig.spine1, rig.spine2, rig.spine3]) {
        const d = rot.mul(Q.euler((lean + sway) / 3, twist / 3, 0)).mul(rot.inverse);
        pose.setWorldRot(bone, d.mul(pose.wrot[bone])); pose.updateSubtree(bone);
      }
    }
    // body space for the hands: over the hips, facing the way the unit faces
    const pel = pose.wpos[rig.pelvis], base = mounted ? this.root : new V3(pel.x, a.position.y + (pel.y - a.position.y - rig.hipHeight * s) * 0.7 + drop * s * 0.3, pel.z);
    const W = i => base.add(rot.rot(new V3(v[i] * s, v[i + 1] * s, v[i + 2] * s))), D = i => rot.rot(v3(v, i)).normalized;
    const arms = this.arms; arms.frameDt = dt;
    let gripR = W(GR), aimR = D(AR);
    const o = this.order, snap = v[SNAP];
    if (snap > 0.001 && o && this.kit.len) {
      const dir = slerpDir(aimR, o.point.sub(gripR).normalized, snap);
      aimR = dir; gripR = V3.lerpU(gripR, o.point.sub(dir.mul(this.kit.len * s)), snap);
    }
    this.aimR = aimR;
    if (v[WR] > 0.01) { arms.solveArm(false, gripR, aimR, false, v[WR], rot.rot(new V3(0.75 - 0.6 * clamp01(aimR.y), -0.8, -0.4))); this.fistR = pose.wpos[rig.handR].add(pose.wrot[rig.handR].mul(rig.restWorldRot[rig.handR].inverse).rot(GRIP_R.mul(s))); }
    else this.fistR = pose.wpos[rig.handR].clone();
    let gripL = W(GL), aimL = D(AL), wL = v[WL];
    if (this.kit.shaftL && wL > 0.01) { gripL = gripR.add(aimR.mul(this.kit.shaftL * s)); aimL = aimR; }
    else if (this.kit.ground && snap > 0.001 && o) gripL = V3.lerpU(gripL, o.point.add(rot.rot(new V3(-0.24 * s, 0, 0))), snap);
    if (wL > 0.01) arms.solveArm(true, gripL, aimL, this.leftKind === 'shield' || this.leftKind === 'rein', wL, rot.rot(new V3(-0.75, -0.8, -0.4)));
    this.fistL = wL > 0.01 ? gripL : pose.wpos[rig.handL].clone();
    if (this.held.left === 'bow') this.bow(gripL, rot);
    if (this.held.props.pouch && this.kt > 0.2 && !this.cued) this.game.crowd.setProp(a.slot, 0, this.kit.left ? this.fistL : this.fistR, Q.identity, s);
  }

  bow(grip, rot) {
    const c = this.game.crowd, slot = this.actor.slot, s = this.scale, o = this.order, k = this.kit;
    const aim = this.kt >= 0 && o ? V3.lerp(rot.rot(V3.forward), o.point.add(new V3(0, 0.25, 0)).sub(grip).normalized, clamp01(this.kt / 0.4) * clamp01((k.length - this.kt) / 0.4)).normalized : rot.rot(new V3(-0.5, 0.05, 1)).normalized;
    const q = Q.look(aim, V3.up), tip = sy => grip.add(q.rot(new V3(0, sy * this.held.bowTip * s, -BOW.belly * s)));
    const drawn = this.kt >= k.drawFrom && !this.cued, nock = drawn ? this.fistR : grip.add(q.rot(new V3(0, 0, -BOW.belly * s)));
    this.nock = nock;
    c.setProp(slot, BOW.stave, grip, q, s);
    for (const [k2, t] of [[BOW.stringA, tip(1)], [BOW.stringB, tip(-1)]]) { const d = nock.sub(t); c.setProp(slot, k2, t, Q.fromTo(V3.forward, d), d.magnitude); }
    if (drawn) c.setProp(slot, BOW.arrow, nock, Q.look(grip.sub(nock).add(aim.mul(0.2))), s);
    else if (!this.shot) c.setProp(slot, BOW.arrow, new V3(0, -50, 0), Q.identity, 0);
  }
}
