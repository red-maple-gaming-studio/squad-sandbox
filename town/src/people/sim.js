// Casts the town: who lives here, what each of them is doing, and the shared knowledge they need (free places at
// stalls, the ring round the fight, who is using which motion nearby). Port of CrowdSim.cs.
import { V3, Q, DEG, RAD } from '../core/umath.js';
import { Rng } from '../core/rng.js';
import { Actor } from './actor.js';
import { Pose } from './rig.js';
import { Person } from './person.js';
import { randomLook, dress, followHang, applyRole } from './wardrobe.js';

export const SETS = {
  yield: ['stand_a', 'talk_b', 'drink_soda', 'hold_baby', 'pass_drink_a'],
  browse: ['reach', 'pickup', 'stand_a', 'talk_b', 'drink_water', 'hold_baby', 'pass_drink_a', 'wipe', 'chop_onions'],
  watch: ['stand_a', 'laugh_c', 'talk_b', 'drink_soda', 'stretch', 'hold_baby', 'wave', 'laugh_a', 'pass_drink_b', 'sit_soup', 'drink_stand'],
  chat: ['talk_a', 'talk_b', 'laugh_c', 'laugh_a', 'laugh_b', 'wave', 'pass_drink_a', 'pass_drink_b'],
  wait: ['wait_a', 'wait_b', 'stand_a', 'stretch', 'drink_soda'],
  keeper: ['stand_a', 'wipe', 'reach', 'chop_onions', 'talk_a', 'sit_eat', 'sit_soup', 'pass_drink_a', 'stretch', 'drink_soda', 'pickup', 'hold_baby', 'drink_water'],
  guard: ['stand_a', 'wait_b', 'stretch', 'drink_soda', 'talk_b'],
  seated: ['talk_c', 'talk_d', 'thinker', 'friends_a'],
  gait: ['walk_a', 'walk_c', 'walk_e', 'walk_f', 'walk_g', 'walk_h', 'walk_i', 'walk_j', 'walk_k', 'walk_l', 'walk_slow_a', 'walk_slow_b', 'walk_slow_c', 'walk_wander', 'walk_d'],
  gaitElder: ['walk_hobble', 'walk_l', 'walk_k', 'walk_slow_c', 'walk_g'],
  gaitChild: ['walk_b', 'walk_d', 'walk_a', 'walk_j', 'walk_i'],
};

const WORK = {
  smith: { clips: ['hammer_a', 'hammer_b', 'wipe'], tool: 'hammer', male: true, tweak: (l, rng) => { applyRole(l, 'smith', rng); l.torso = 1.14; l.limbs = 1.14; l.belly = 1.1; } },
  carpenter: { clips: ['hammer_a', 'hammer_b', 'wipe', 'reach'], tool: 'hammer', male: true },
  potter: { clips: ['chop_onions', 'wipe', 'sit_eat', 'reach'], tool: 'none', male: false },
  dyer: { clips: ['reach', 'wipe', 'pickup', 'sweep_b'], tool: 'none', male: false },
  stable: { clips: ['dig', 'sweep_a', 'pickup'], tool: 'spade', male: true, name: 'stable hand' },
  sweeper: { clips: ['sweep_a', 'sweep_b'], tool: 'broom', male: false, tweak: l => { l.hat = 'kerchief'; } },
  woodcutter: { clips: ['chop_wood', 'chop_wood', 'pickup', 'stretch'], tool: 'axe', male: true },
  'water carrier': { clips: ['pickup', 'reach', 'wipe', 'drink_water'], tool: 'bucket', male: false },
  'quay porter': { clips: ['pickup', 'reach', 'stretch', 'wait_b'], tool: 'none', male: true },
  boatman: { clips: ['wait_a', 'stand_a', 'drink_soda', 'wave'], tool: 'staff', male: true, tweak: l => { l.hat = 'straw'; } },
};

export class CrowdSim {
  /** @param {{assets, crowd, plan}} game */
  constructor(game) {
    this.game = game; this.plan = game.plan; this.assets = game.assets; this.crowd = game.crowd; this.rng = new Rng(4242);
    this.people = []; this.wanderers = []; this.sets = SETS; this.time = 0;
    /** Moving things that are not townsfolk ({x, z, r}), refreshed every frame by their owners. */
    this.moving = [];
    const plan = this.plan, rng = this.rng, duel = plan.duelSpot;
    this.duelFocus = new V3(duel.x, 1.3, duel.z);
    this.stallSlots = plan.stalls.map(s => s.browse.map(() => null));
    // places round the fight, leaving gaps so the ring looks gathered, not drilled
    this.ring = new Array(18).fill(null); this.ringPos = [];
    for (let i = 0; i < 18; i++) {
      const a = (i + rng.range(-0.28, 0.28)) * Math.PI * 2 / 18, r = rng.range(5.7, 6.5) + (i % 3 === 1 ? 0.7 : 0);
      this.ringPos.push({ x: duel.x + Math.sin(a) * r, z: duel.z + Math.cos(a) * r });
    }
    if (!plan.obstacles.circles.some(c => c.kind === 'duel')) plan.obstacles.circles.push({ x: duel.x, z: duel.z, r: duel.radius, kind: 'duel', solid: false });
    this.chats = plan.chatSpots.map(c => ({ x: c.x, z: c.z, yaw: c.yaw * RAD, a: null, b: null }));
    this.usableOf = new Map(); this.probe = null;
  }

  // ---------- casting ----------
  create(male, age, tweak = null) {
    const rng = this.rng, look = randomLook(rng, male, age); if (tweak) tweak(look);
    const sex = male ? 'M' : 'F', actor = new Actor(this.assets.rigs[sex], this.assets.clips[sex].clips);
    actor.slot = this.crowd.addPerson();
    const p = new Person(this, actor, look, new Rng(rng.int(1, 999999)));
    actor.headLift = look.headLift ?? 22; actor.settle = true;
    p.hang = dress(this.assets, this.crowd, actor, look, rng).hang;
    p.pace = age === 'child' ? rng.range(1.05, 1.2) : age === 'elder' ? rng.range(0.8, 0.92) : rng.range(0.8, 1.0);
    this.people.push(p);
    return p;
  }

  populate() {
    const plan = this.plan, rng = this.rng;
    // stallholders
    for (const s of plan.stalls) {
      const male = rng.chance(0.5);
      const p = this.create(male, rng.chance(0.2) ? 'elder' : 'adult', l => { l.carry = 'none'; if (l.hat === 'none' && rng.chance(0.5)) l.hat = male ? 'flatcap' : 'kerchief'; });
      p.role = 'keeper'; p.name = s.trade + ' seller';
      p.place(s.keeper.x, s.keeper.z, s.yaw * RAD);
      p.stand(SETS.keeper, 9999, new V3(s.x, 1.0, s.z), true, s.yaw * RAD);
    }
    // tradesmen at work, and the others with a job and a fixed place to do it
    for (const w of plan.workshops) this.worker(w.kind, w.work.x, w.work.z, w.work.yaw * RAD, w.work.y);
    for (const w of plan.workSpots) this.worker(w.kind, w.x, w.z, w.yaw * RAD, 0);
    // guards at the keep gate
    // guards at the keep gate, and wherever else the landmarks post one: each kind of soldier from its own sheet
    const ARMS = { townguard: 'spear', pikeman: 'pike', swordsman: 'sword', crossbowman: 'crossbow', archer: 'bow', knight: 'sword' };
    plan.keep.guardPosts.forEach((g, i) => {
      const kind = g.kind || (i % 2 ? 'pikeman' : 'townguard');
      const p = this.create(true, 'adult', l => { applyRole(l, kind, rng); l.carry = ARMS[kind]; l.stoop = 0; l.scale = Math.max(l.scale, 1); });
      p.role = 'guard'; p.name = kind === 'townguard' ? 'town guard' : kind;
      p.place(g.x, g.z, g.yaw * RAD); p.stand(SETS.guard, 9999, null, true, p.homeYaw);
    });
    // regulars at the inn's other tables
    const regulars = [[[true, 'adult'], [false, 'adult'], [true, 'elder']], [[true, 'adult'], [true, 'youth']]];
    plan.inn.tables.forEach((t, k) => t.seats.forEach((seat, i) => { const r = (regulars[k] || regulars[0])[i] || [true, 'adult']; this.sit(seat.x, seat.z, seat.yaw * RAD, r[0], r[1]); }));
    // the ring round the fight always has a core of onlookers
    for (const slot of [0, 2, 5, 7, 10, 12, 15]) {
      const p = this.create(rng.chance(0.55), rng.pick('adult', 'adult', 'youth', 'elder', 'child'), l => { if (l.carry === 'staff') l.carry = 'none'; });
      p.role = 'spectator'; p.name = 'onlooker'; this.ring[slot] = p;
      const q = this.ringPos[slot], yaw = Math.atan2(plan.duelSpot.x - q.x, plan.duelSpot.z - q.z) * RAD;
      p.place(q.x, q.z, yaw); p.stand(SETS.watch, 9999, this.duelFocus, true, yaw);
    }
    // everyone else is out and about
    const ages = ['adult', 'adult', 'adult', 'youth', 'elder', 'adult', 'child', 'adult', 'youth', 'elder', 'adult', 'child', 'adult'];
    const stroll = plan.nodes.filter(n => Math.hypot(n.x, n.z) < 80);
    for (let i = 0; i < 27; i++) {
      const age = ages[i % ages.length], male = rng.chance(0.5);
      const p = this.create(male, age, l => {
        const r = rng.value;
        l.carry = age === 'elder' && r < 0.6 ? 'staff' : age === 'child' ? 'none' : r < 0.25 ? 'basket' : r < 0.33 ? 'bucket' : r < 0.42 ? 'bundle' : r < 0.48 ? 'jug' : 'none';
        // what the sheets put in their hands
        const by = { farmer: ['pitchfork', 0.45], child: ['toyhorse', 0.4], baker: ['basket', 0.8], goodwife: ['basket', 0.5], priest: ['staff', 0.7], merchant: ['book', 0.7], lady: ['book', 0.6], archer: ['bow', 0.8], lord: ['none', 1] }[l.role];
        if (by && rng.chance(by[1])) l.carry = by[0];
      });
      p.role = 'wanderer'; p.name = age === 'child' ? 'child' : age === 'elder' ? 'elder' : age === 'youth' ? 'youth' : male ? 'townsman' : 'townswoman';
      this.wanderers.push(p);
      const n = rng.pickFrom(stroll), c = rng.inCircle(), q = plan.constrain(n.x + c[0] * 1.5, n.z + c[1] * 1.5, 0.4);
      p.place(q.x, q.z, rng.range(0, 360));
      this.decide(p);
    }
  }

  worker(kind, x, z, yaw, lift) {
    const w = WORK[kind]; if (!w) return null;
    const p = this.create(w.male, 'adult', l => { l.carry = w.tool; if (w.tweak) w.tweak(l, this.rng); });
    p.role = 'worker'; p.name = w.name || kind; p.lift = lift;
    p.place(x, z, yaw); p.stand(w.clips, 9999, null, true, yaw);
    return p;
  }

  sit(x, z, yaw, male, age) {
    const p = this.create(male, age, l => { l.carry = 'none'; l.stoop = 0; });
    p.role = 'seated'; p.name = 'inn guest'; p.seated = true; p.actor.footLock = false; p.actor.settle = false; p.lift = 0.02;
    p.place(x, z, yaw);
    const across = new V3(x, 0, z).add(Q.yaw(yaw).rot(new V3(0, 1.15, 1.3)));
    p.stand(SETS.seated, 9999, across, false, yaw);
    return p;
  }

  // ---------- what next? ----------
  decide(p) {
    p.release();
    const plan = this.plan, rng = p.rng;
    for (let tries = 0; tries < 6; tries++) {
      const r = rng.value;
      if (r < 0.36) {
        const s = rng.int(0, this.stallSlots.length), c = rng.int(0, this.stallSlots[s].length);
        if (this.stallSlots[s][c]) continue;
        this.stallSlots[s][c] = p; p.reservedStall = s; p.reservedSlot = c;
        const spot = plan.stalls[s], at = spot.browse[c], goods = new V3(spot.x, 0.95, spot.z), yaw = Math.atan2(spot.x - at.x, spot.z - at.z) * RAD;
        p.walkTo(at.x, at.z, () => p.stand(SETS.browse, rng.range(9, 22), goods, true, yaw));
        return;
      }
      if (r < 0.54) {
        const s = rng.int(0, this.ring.length);
        if (this.ring[s]) continue;
        this.ring[s] = p; p.reservedRing = s; const q = this.ringPos[s];
        p.walkTo(q.x, q.z, () => p.stand(SETS.watch, rng.range(14, 34), this.duelFocus, true, Math.atan2(plan.duelSpot.x - q.x, plan.duelSpot.z - q.z) * RAD));
        return;
      }
      if (r < 0.72) {
        const s = rng.int(0, this.chats.length), ch = this.chats[s], first = !ch.a;
        if (!first && ch.b) continue;
        if (first) ch.a = p; else ch.b = p;
        p.reservedChat = s;
        const k = first ? -0.48 : 0.48, yaw = ch.yaw + (first ? 0 : 180);
        p.walkTo(ch.x + Math.sin(ch.yaw * DEG) * k, ch.z + Math.cos(ch.yaw * DEG) * k, () => {
          const other = ch.a === p ? ch.b : ch.a;
          if (other && !other.moving) {
            const stay = rng.range(12, 24);
            p.stand(SETS.chat, stay, null, true, yaw); p.partner = other;
            other.stand(SETS.chat, stay + rng.range(-2, 2), null, true, other.homeYaw); other.partner = p;
          } else p.stand(SETS.wait, rng.range(10, 18), null, true, yaw);   // waiting for a friend
        });
        return;
      }
      // a stroll down one of the streets and back
      const n = plan.nodes[rng.int(0, plan.nodes.length)], m = Math.hypot(n.x, n.z);
      if (m > 95 || Math.hypot(n.x - p.x, n.z - p.z) < 14 || m < 6) continue;
      const c = rng.inCircle(), dest = plan.constrain(n.x + c[0] * 1.6, n.z + c[1] * 1.6, 0.5);
      p.walkTo(dest.x, dest.z, () => p.stand(SETS.wait, rng.range(2.5, 6)));
      return;
    }
    p.stand(SETS.wait, rng.range(2, 4));
  }

  releaseChat(p) {
    const ch = this.chats[p.reservedChat], other = ch.a === p ? ch.b : ch.a;
    if (ch.a === p) ch.a = null; else ch.b = null;
    if (other) other.partner = null;
    p.partner = null;
  }

  // ---------- shared knowledge ----------
  /**
   * The part of a take worth playing, as [start, end]. Recordings often open, close or pause in a calibration pose
   * (arms straight out, or both hands held up); the longest stretch without one is kept.
   */
  usable(actor, c) {
    let r = this.usableOf.get(c); if (r) return r;
    if (c.loop) { r = [0, c.length]; this.usableOf.set(c, r); return r; }
    const rig = actor.rig; if (!this.probe || this.probe.rig !== rig) this.probe = new Pose(rig);
    const probe = this.probe, overhead = !/^(chop_wood|dig|hammer|stretch|reach)/.test(c.name);
    const bad = t => {
      c.sample(t, probe); probe.solveWorld(V3.zero, Q.identity, 1);
      const P = probe.wpos, l = P[rig.handL].sub(P[rig.upArmL]).normalized, rr = P[rig.handR].sub(P[rig.upArmR]).normalized;
      if (Math.abs(l.y) < 0.45 && Math.abs(rr.y) < 0.45 && l.dot(rr) < -0.7) return true;            // arms out to the sides
      return overhead && P[rig.handL].y > P[rig.head].y && P[rig.handR].y > P[rig.head].y;            // both hands up
    };
    const step = 0.1, n = Math.floor(c.length / step);
    let best0 = 0, best1 = -1, run = 0;
    for (let i = 0; i <= n; i++) {
      if (bad(i * step)) { run = i + 1; continue; }
      if (i - run > best1 - best0) { best0 = run; best1 = i; }
    }
    let t0 = best0 * step, t1 = best1 < 0 ? c.length : Math.min(c.length, best1 * step);
    if (best0 > 0) t0 += 0.7; if (best1 < n) t1 -= 0.7;
    r = [t0, Math.max(t0 + 0.5, t1)]; this.usableOf.set(c, r); return r;
  }

  /** Choose a take that nobody within a few paces is playing. */
  pickClip(p, names, radius = 7.5) {
    const lib = p.actor.clips, options = []; let leastBad = null, bestDist = -1;
    for (const n of names) {
      const c = lib[n]; if (!c) continue;
      if (c === p.actor.clip && names.length > 1) continue;
      let nearest = Infinity;
      for (const o of this.people) if (o !== p && o.clipName === n) nearest = Math.min(nearest, (o.x - p.x) ** 2 + (o.z - p.z) ** 2);
      if (nearest > radius * radius) options.push(c);
      if (nearest > bestDist) { bestDist = nearest; leastBad = c; }
    }
    if (options.length) return options[p.rng.int(0, options.length)];
    return leastBad || lib.stand_a;
  }

  pickWalk(p) {
    const set = p.look.age === 'elder' ? SETS.gaitElder : p.look.age === 'child' ? SETS.gaitChild : SETS.gait;
    if (p.walk) {
      let clash = false;
      for (const o of this.people) if (o !== p && o.moving && o.walk === p.walk && (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < 36) clash = true;
      if (!clash) return p.walk;
    }
    return this.pickClip(p, set, 9);
  }

  /** Something near this person worth a glance, or null. */
  interesting(p) {
    const px = p.x, pz = p.z, fx = Math.sin(p.actor.yaw * DEG), fz = Math.cos(p.actor.yaw * DEG), rng = p.rng;
    let target = null, found = 0;
    const offer = t => { found++; if (rng.int(0, found) === 0) target = t; };
    const dx = this.duelFocus.x - px, dz = this.duelFocus.z - pz, dm = Math.hypot(dx, dz);
    if (dm < 17 && dm > 2 && (dx * fx + dz * fz) / dm > -0.3) { offer(this.duelFocus); offer(this.duelFocus); }
    for (const s of this.plan.stalls) { const x = s.x - px, z = s.z - pz, m = x * x + z * z; if (m < 36 && (x * fx + z * fz) / Math.sqrt(m || 1) > -0.2) offer(new V3(s.x, 1.0, s.z)); }
    for (const o of this.people) {
      if (o === p) continue; const x = o.x - px, z = o.z - pz, m = x * x + z * z;
      if (m < 20 && m > 0.3 && (x * fx + z * fz) / Math.sqrt(m) > 0.1) offer(o.actor.pose.wpos[o.actor.rig.head]);
    }
    for (const m of this.moving) { const x = m.x - px, z = m.z - pz, d = x * x + z * z; if (d < 60 && d > 0.3 && (x * fx + z * fz) / Math.sqrt(d) > 0) offer(new V3(m.x, m.y ?? 1.4, m.z)); }
    return target;
  }

  // ---------- frame ----------
  tick(dt) {
    this.time += dt;
    const people = this.people, crowd = this.crowd;
    for (let i = 0; i < people.length; i++) people[i].tick(dt);
    this.moving.length = 0;
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      p.actor.solve(crowd, dt);
      if (p.hang) followHang(crowd, p.actor, p.hang, this.time);
    }
  }
}
