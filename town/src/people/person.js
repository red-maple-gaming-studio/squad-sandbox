// One townsperson: decides where to go and why, steers round obstacles and neighbours, and plays recorded motion
// that nobody standing near is already using. Port of Person.cs. Headings here are in degrees.
import { V3, DEG, RAD, clamp, clamp01, lerp, invLerp, deltaAngle, moveTowards } from '../core/umath.js';

export class Person {
  constructor(sim, actor, look, rng) {
    this.sim = sim; this.actor = actor; this.look = look; this.rng = rng;
    this.role = 'wanderer'; this.doing = 'standing'; this.name = '';
    this.hang = null;
    // walking
    this.route = []; this.routeAt = 0; this.walk = null; this.pace = 1; this.lane = rng.range(-1, 1); this.blocked = 0; this.yieldFor = 0; this.onArrive = null;
    // standing
    this.homeX = 0; this.homeZ = 0; this.homeYaw = 0; this.hasFacing = false;
    this.idle = null; this.segmentLeft = 0; this.stayLeft = 0; this.focus = null; this.partner = null;
    this.reservedStall = -1; this.reservedSlot = -1; this.reservedRing = -1; this.reservedChat = -1;
    this.glanceIn = rng.range(1, 5); this.glanceFor = 0;
    this.seated = false; this.external = false; this.lift = 0;
  }
  get x() { return this.actor.position.x; }
  get z() { return this.actor.position.z; }
  get moving() { return this.doing === 'walking'; }
  get clipName() { return this.actor.clip ? this.actor.clip.name : ''; }

  place(x, z, yaw) { this.actor.position = new V3(x, 0, z); this.actor.yaw = yaw; this.homeX = x; this.homeZ = z; this.homeYaw = yaw; this.ground(); }
  ground() { const a = this.actor, y = this.sim.plan.groundY(a.position.x, a.position.z) + this.lift; a.position.y = y; a.groundY = y; }

  // ---------- standing ----------
  /** Stay here for a while, playing takes from the given set. */
  stand(clips, seconds, lookAt = null, face = false, faceYaw = 0) {
    this.doing = 'standing'; this.idle = clips; this.stayLeft = seconds; this.focus = lookAt; this.hasFacing = face; this.homeYaw = faceYaw; this.homeX = this.x; this.homeZ = this.z;
    this.nextSegment(0.45);
  }

  nextSegment(fade) {
    const c = this.sim.pickClip(this, this.idle), rng = this.rng;
    if (!c) return;
    const use = this.sim.usable(this.actor, c), len = use[1] - use[0];
    let start = use[0], dur = len;
    if (len > 9) { dur = rng.range(4.5, 8.5); start = use[0] + rng.range(0, len - dur); }
    else if (this.seated && len > 4) { dur = rng.range(3, len - 0.3); start = use[0] + rng.range(0, len - dur); }
    this.actor.rate = rng.range(0.92, 1.06);
    this.actor.play(c, fade, start); this.segmentLeft = dur - 0.15;
  }

  // ---------- walking ----------
  walkTo(x, z, arrived = null, direct = false) {
    const route = this.route = []; this.routeAt = 0; this.onArrive = arrived;
    const plan = this.sim.plan, px = this.x, pz = this.z;
    if (!direct && Math.hypot(x - px, z - pz) > 9) {
      const path = plan.pathNodes(plan.findNode(px, pz), plan.findNode(x, z)), N = plan.nodes;
      for (let i = 0; i < path.length; i++) {
        const n = N[path[i]];
        // skip a first node that lies behind us and a last node that overshoots
        if (i === 0 && path.length > 1) { const m = N[path[1]]; if ((m.x - px) * (n.x - px) + (m.z - pz) * (n.z - pz) < 0) continue; }
        if (i === path.length - 1 && path.length > 1) {
          const q = N[path[i - 1]], dx = x - q.x, dz = z - q.z;
          if (dx * (n.x - q.x) + dz * (n.z - q.z) < (dx * dx + dz * dz) * 0.6 && Math.hypot(x - n.x, z - n.z) > 3 && (x - n.x) * (q.x - n.x) + (z - n.z) * (q.z - n.z) > 0) continue;
        }
        // keep to one side of the street so the crowd does not walk in single file
        const a = i > 0 ? N[path[i - 1]] : { x: px, z: pz }, b = i + 1 < path.length ? N[path[i + 1]] : { x, z };
        let dx = b.x - a.x, dz = b.z - a.z; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m;
        const off = 0.9 + this.lane * 0.7;
        route.push({ x: n.x + dz * off, z: n.z - dx * off });
      }
    }
    route.push({ x, z });
    this.startWalking();
  }

  startWalking() {
    this.doing = 'walking'; this.focus = null; this.partner = null; this.blocked = 0;
    this.walk = this.sim.pickWalk(this);
    this.actor.rate = this.pace;
    this.actor.play(this.walk, 0.4, this.rng.range(0, this.walk.length));
  }

  release() {
    const sim = this.sim;
    if (this.reservedStall >= 0) { sim.stallSlots[this.reservedStall][this.reservedSlot] = null; this.reservedStall = -1; }
    if (this.reservedRing >= 0) { sim.ring[this.reservedRing] = null; this.reservedRing = -1; }
    if (this.reservedChat >= 0) { sim.releaseChat(this); this.reservedChat = -1; }
  }

  // ---------- frame ----------
  tick(dt) {
    if (this.external) return;
    if (this.doing === 'walking') this.tickWalk(dt);
    else if (this.doing === 'yielding') { this.yieldFor -= dt; this.actor.advance(dt); if (this.yieldFor <= 0) this.startWalking(); }
    else this.tickStand(dt);
    this.tickGlance(dt);
  }

  tickStand(dt) {
    const a = this.actor;
    a.advance(dt);
    this.segmentLeft -= dt; this.stayLeft -= dt;
    if (this.hasFacing) {
      const d = deltaAngle(a.yaw, this.homeYaw);
      if (Math.abs(d) > 4) a.yaw += clamp(d, -1, 1) * Math.min(Math.abs(d), 50 * dt + Math.abs(d) * 1.5 * dt);
    }
    if (this.stayLeft <= 0 && this.role === 'wanderer') { this.sim.decide(this); return; }
    if (this.segmentLeft <= 0) {
      if (!this.seated && this.role !== 'wanderer' && Math.hypot(this.x - this.homeX, this.z - this.homeZ) > 0.55) {
        // a take that wandered off its mark: step back to it
        const hx = this.homeX, hz = this.homeZ, hy = this.homeYaw, hf = this.hasFacing, set = this.idle, f = this.focus;
        this.walkTo(hx, hz, () => { this.stand(set, 9999, f, hf, hy); this.homeX = hx; this.homeZ = hz; }, true);
        return;
      }
      this.nextSegment(0.55);
    }
  }

  tickWalk(dt) {
    const a = this.actor, sim = this.sim, px = this.x, pz = this.z, target = this.route[this.routeAt];
    let tx = target.x - px, tz = target.z - pz; const dist = Math.hypot(tx, tz), last = this.routeAt === this.route.length - 1;
    if (dist < (last ? 0.3 : 1.5)) {
      if (last) { const cb = this.onArrive; this.onArrive = null; if (cb) cb(); else sim.decide(this); return; }
      this.routeAt++; return;
    }
    const wx = tx / dist, wz = tz / dist;
    let fx = Math.sin(a.yaw * DEG), fz = Math.cos(a.yaw * DEG), sx = wx, sz = wz, slow = 1, someoneAhead = false;

    // neighbours: pass on the right, give way when someone is right in front
    const people = sim.people;
    for (let i = 0; i < people.length; i++) {
      const o = people[i]; if (o === this || o.seated) continue;
      const rx = o.x - px, rz = o.z - pz, d = Math.hypot(rx, rz);
      if (d > 2.6 || d < 0.001) continue;
      const nx = rx / d, nz = rz / d, ahead = nx * fx + nz * fz;
      if (ahead < -0.25) continue;
      if (last && dist < 1.6 && !o.moving) continue;        // stepping into a place in a group
      const side = fx * nz - fz * nx, s = side >= -0.15 ? 1 : -1;      // side > 0: the other is on our left
      let k = 1 - d / 2.6; k *= k;
      const push = k * 2.2 * Math.max(0.2, ahead) * s;
      sx += fz * push - nx * (k * 0.5); sz += -fx * push - nz * (k * 0.5);
      if (ahead > 0.72 && d < 1.05) { slow = Math.min(slow, invLerp(0.45, 1.05, d)); someoneAhead = true; }
    }
    // things: stalls, posts, the well, carts, the fighters' ring, and whatever else is moving about
    const obs = sim.plan.obstacles.circles, dyn = sim.moving, total = obs.length + dyn.length;
    for (let i = 0; i < total; i++) {
      const ob = i < obs.length ? obs[i] : dyn[i - obs.length], rx = ob.x - px, rz = ob.z - pz, r = ob.r + 0.45, d = Math.hypot(rx, rz);
      if (d > r + 1.6 || d < 0.001) continue;
      if (last && Math.hypot(target.x - ob.x, target.z - ob.z) < r + 0.3) continue;
      const nx = rx / d, nz = rz / d, ahead = nx * wx + nz * wz;
      if (ahead < 0) continue;
      const k = 1 - clamp01((d - r) / 1.6), s = wx * nz - wz * nx >= 0 ? 1 : -1, back = k * (d < r ? 2.5 : 0.4);
      sx += wz * k * 1.8 * s - nx * back; sz += -wx * k * 1.8 * s - nz * back;
      if (i >= obs.length && ahead > 0.6 && d < r + 0.35) { slow = Math.min(slow, 0.2); someoneAhead = true; }
    }
    if (sx * sx + sz * sz < 1e-4) { sx = wx; sz = wz; }
    const dy = deltaAngle(a.yaw, Math.atan2(sx, sz) * RAD);
    a.yaw += clamp(dy, -1, 1) * Math.min(Math.abs(dy), (60 + Math.abs(dy) * 2.2) * dt);
    const turnSlow = invLerp(150, 50, Math.abs(dy)), arriveSlow = last ? lerp(0.72, 1, invLerp(0.3, 1.4, dist)) : 1;
    const wantRate = this.pace * Math.max(0.3, Math.min(slow, lerp(0.55, 1, turnSlow))) * arriveSlow;
    a.rate = moveTowards(a.rate, wantRate, dt * 1.5);

    if (someoneAhead && slow < 0.25) this.blocked += dt; else this.blocked = Math.max(0, this.blocked - dt * 0.5);
    if (this.blocked > 0.7) {
      // stop and let them by
      this.blocked = 0; this.doing = 'yielding'; this.yieldFor = this.rng.range(0.9, 2.2);
      const c = sim.pickClip(this, sim.sets.yield), use = sim.usable(a, c); a.rate = 1; a.play(c, 0.35, this.rng.range(use[0], Math.max(use[0], use[1] - 3)));
      return;
    }
    const step = a.advance(dt);
    fx = Math.sin(a.yaw * DEG); fz = Math.cos(a.yaw * DEG);
    const np = sim.plan.constrain(px + fx * step, pz + fz * step, 0.28);
    a.position = new V3(np.x, 0, np.z); this.ground();
  }

  tickGlance(dt) {
    const a = this.actor, rng = this.rng;
    if (this.focus || this.partner) {
      // attend to what we are here for, with the odd look away
      this.glanceIn -= dt;
      const f = this.partner ? this.partner.actor.pose.wpos[this.partner.actor.rig.head] : this.focus;
      if (this.glanceIn < 0) { this.glanceFor = rng.range(0.8, 1.8); this.glanceIn = rng.range(4, 11); }
      if (this.glanceFor > 0) { this.glanceFor -= dt; a.lookWeightTarget = 0.15; }
      else { a.lookTarget = f; a.lookWeightTarget = this.seated ? 0.85 : 0.75; }
      return;
    }
    this.glanceIn -= dt;
    if (this.glanceFor > 0) { this.glanceFor -= dt; if (this.glanceFor <= 0) a.lookWeightTarget = 0; return; }
    if (this.glanceIn > 0) return;
    this.glanceIn = rng.range(2.5, 7);
    const t = this.sim.interesting(this);
    if (t) { a.lookTarget = t; a.lookWeightTarget = rng.range(0.6, 1); this.glanceFor = rng.range(0.9, 2.4); }
  }
}
