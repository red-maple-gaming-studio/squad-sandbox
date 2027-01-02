// The people of the three quarters (world/quarters.js): stallholders, customers, soldiers, the horse and cart, the
// players on the festival stage and the crowd before it, and the clan units of Clan Battle 3D on a visit. Each quarter has a cast and a crowd of its own, made the
// first time somebody looks at it, and it stands still and undrawn while the view is elsewhere.
import { V3, Q, DEG, RAD } from '../core/umath.js';
import { Rng } from '../core/rng.js';
import { Crowd, rigid } from '../people/crowd.js';
import { CrowdSim, SETS } from '../people/sim.js';
import { applyRole, piece } from '../people/wardrobe.js';
import { trs } from '../world/meshbuilder.js';
import { smooth } from '../world/plan.js';
import { VIEW_DIST } from '../world/quarters.js';
import { Horse } from '../../../battle3d/src/horse.js';
import { Unit } from '../../../battle3d/src/unit.js';
import { UNITS } from '../../../battle3d/src/roster.js';
import { Mounted } from './mounted.js';
import { makeCart, TOW } from './caravan.js';

const NEAR = 62;            // metres from a quarter's middle at which it wakes
const CROWD = ['stand_a', 'talk_b', 'laugh_c', 'drink_soda', 'drink_stand', 'hold_baby', 'pass_drink_a', 'wait_a', 'wait_b', 'talk_a'];
const PLAY = { sing: ['wave', 'talk_a', 'laugh_a', 'talk_b'], dance: ['laugh_c', 'laugh_b', 'wave', 'laugh_a'], lute: ['hold_baby'], drum: ['chop_onions'] };
const LOOKS = { keeper: SETS.keeper, browse: SETS.browse, chat: SETS.chat, wait: SETS.wait, guard: SETS.guard, crowd: CROWD, smith: ['hammer_a', 'hammer_b', 'wipe'] };
const NAMES = { lord: 'noble', lady: 'noble lady', smith: 'smith', child: 'child', priest: 'priest', townguard: 'town guard' };

export class Quarters {
  constructor(game) { this.game = game; this.sites = game.plan.quarters || []; this.casts = new Map(); this.active = null; for (const s of this.sites) s.group.visible = false; }
  get view() { return VIEW_DIST; }

  /** Wake the quarter under the view; called every frame, paused or not. */
  look(focus, dist) {
    let on = null;
    for (const s of this.sites) {
      const d = Math.hypot(focus.x - s.x, focus.z - s.z);
      s.group.visible = d < NEAR + dist * 0.75;
      if (d < NEAR && dist < 150) on = s;
    }
    if (on && !this.casts.has(on.id)) this.casts.set(on.id, new Cast(this.game, on));
    for (const [id, c] of this.casts) c.crowd.group.visible = !!on && id === on.id;
    this.active = on ? this.casts.get(on.id) : null;
    // the old town's people are out of sight from here
    this.game.crowd.group.visible = !(on && dist < 110);
  }
  tick(dt) { if (this.active) this.active.tick(dt); }
}

class Cast {
  constructor(game, site) {
    this.game = game; this.site = site; this.time = 0;
    const plan = game.plan, want = site.cast.length + site.walks.length + (site.players || []).length + 8 + (site.clans || []).length * 2;
    this.crowd = new Crowd(want); game.scene.add(this.crowd.group);
    const sim = this.sim = new CrowdSim({ plan, assets: game.assets, crowd: this.crowd }); sim.rng = new Rng(site.seed * 17);
    const at = (x, y) => site.world(site.at(x, y)), focus = site.focus ? site.world(site.focus) : null;

    for (const [role, male, age, px, py, turn, doing, carry] of site.cast) {
      const [x, z] = at(px, py), p = this.make(role, male, age, carry);
      p.role = role === 'smith' || doing === 'guard' ? 'guard' : 'keeper'; p.doingWhat = doing; p.turn = turn + site.turn;
      p.place(x, z, p.turn);
    }
    const all = sim.people.slice();
    for (const p of all) {
      const d = p.doingWhat; let yaw = p.turn, aim = null;
      if (d === 'chat') {   // turned to whoever stands nearest
        let best = 3.2, o = null; for (const q of all) { const m = Math.hypot(q.x - p.x, q.z - p.z); if (q !== p && m < best && q.doingWhat === 'chat') { best = m; o = q; } }
        if (o) { yaw = Math.atan2(o.x - p.x, o.z - p.z) * RAD; p.partner0 = o; }
      } else if (d === 'crowd' && focus) { aim = new V3(focus[0], 2.1, focus[1]); yaw = Math.atan2(focus[0] - p.x, focus[1] - p.z) * RAD; }
      else if (d === 'browse' || d === 'keeper') aim = new V3(p.x + Math.sin(yaw * DEG) * 1.1, 0.95, p.z + Math.cos(yaw * DEG) * 1.1);
      p.actor.yaw = yaw; p.stand(LOOKS[d] || SETS.wait, 9999, aim, true, yaw); if (p.partner0) p.partner = p.partner0;
    }
    // people who come and go, each on a round of a few places
    for (const [role, male, age, way, carry] of site.walks) {
      const pts = []; for (let i = 0; i < way.length; i += 2) pts.push(at(way[i], way[i + 1]));
      const p = this.make(role, male, age, carry), rng = p.rng; let k = rng.int(0, pts.length); p.role = 'rounds';
      p.place(pts[k][0], pts[k][1], rng.range(0, 360));
      const next = () => { k = (k + 1) % pts.length; const q = plan.constrain(pts[k][0], pts[k][1], 0.5); p.walkTo(q.x, q.z, () => (rng.chance(0.45) ? (p.stand(SETS.wait, 9999), p.pauseFor = rng.range(3, 8)) : next()), true); };
      p.next = next; next();
    }
    if (site.players) this.stage(site);
    if (site.horses.length) this.mounted = new Mounted({ plan: { horseSpots: site.horses }, crowd: this.crowd, sim });
    // soldiers a landmark of this quarter posts at its door
    const ARMS = { townguard: 'spear', pikeman: 'pike', swordsman: 'sword', crossbowman: 'crossbow', archer: 'bow', knight: 'sword' };
    for (const g of site.guards) { const p = this.make(g.kind, 1, 'adult', ARMS[g.kind]); p.role = 'guard'; p.place(g.x, g.z, g.yaw * RAD); p.stand(SETS.guard, 9999, null, true, g.yaw * RAD); }
    if (site.cartRoute) this.cart(site);
    this.muster(site);
    this.tick(0.001);
  }

  /** The clan units of Clan Battle 3D on a visit: each takes the free spot nearest to the place it was given. */
  muster(site) {
    const plan = this.game.plan, hosts = { assets: this.game.assets, crowd: this.crowd, fx: this.game.fx, sfx: (...a) => this.game.sfx(...a), glow() {} }, at = (x, y) => site.world(site.at(x, y));
    const gap = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
    const ways = site.walks.flatMap(w => { const p = []; for (let i = 0; i < w[3].length; i += 2) p.push(at(w[3][i], w[3][i + 1])); return p.map((q, i) => [q, p[(i + 1) % p.length], 0.7]); });
    if (site.cartRoute) site.cartRoute.forEach((q, i, r) => ways.push([q, r[(i + 1) % r.length], 1.9]));
    const taken = this.sim.people.filter(p => p.role !== 'rounds' && !p.external).map(p => [p.x, p.z, 0.45]); this.units = []; this.posts = [];
    for (const [id, px, py, turn] of site.clans || []) {
      const d = UNITS.find(u => u.id === id), r = d.mount ? 1.25 : id === 'black-coffinbearer' ? 0.8 : 0.5, [x0, z0] = at(px, py); let best = null;
      for (let k = 0; k < 900 && !best; k++) { const a = k * 2.39996, R = 0.24 * Math.sqrt(k), x = x0 + Math.cos(a) * R, z = z0 + Math.sin(a) * R; if (!plan.blocked(x, z, r) && taken.every(t => Math.hypot(x - t[0], z - t[1]) > r + t[2] + 0.15) && ways.every(([p, q, w]) => gap(x, z, p, q) > r + w)) best = [x, z]; }
      if (!best) { console.warn('no room for ' + id); continue; }
      const u = new Unit(hosts, d, 0); u.show(new V3(best[0], 0, best[1]), turn + site.turn); this.units.push(u); taken.push([...best, r]); this.posts.push({ x: best[0], z: best[1], r, y: 1.2 });
    }
  }

  make(role, male, age, carry = 'none') {
    const sim = this.sim, p = sim.create(!!male, age, l => { applyRole(l, age === 'child' ? 'child' : role, sim.rng); l.carry = carry || 'none'; l.stoop = age === 'elder' ? l.stoop : 0; });
    p.name = NAMES[role] || (male ? 'townsman' : 'townswoman'); return p;
  }

  /** The players stand on the boards: a singer, a dancer, a lute and a drum. */
  stage(site) {
    const S = site.stageAt, r = (S.yaw) * DEG;
    for (const [role, male, age, x, z, part] of site.players) {
      const l = [S.l[0] + Math.cos(r) * x + Math.sin(r) * z, S.l[1] - Math.sin(r) * x + Math.cos(r) * z], [wx, wz] = site.world(l), p = this.make(role, male, age), yaw = S.yaw + site.turn;
      p.role = 'player'; p.lift = S.h; p.place(wx, wz, yaw); p.stand(PLAY[part], 9999, null, true, yaw);
      if (part === 'lute') {
        const rig = p.actor.rig, a = rig.restWorldPos[rig.spine2];
        this.crowd.addPart(p.actor.slot, rigid(piece(m => {
          m.pushRot([0, -0.02, 0.24], trs([0, 0, 0], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0])); m.color = [0.66, 0.42, 0.22]; m.blob([-0.1, 0, 0], [0.19, 0.15, 0.075], 3, 0, 6, 12); m.color = [0.2, 0.13, 0.09]; m.blob([-0.06, 0.01, 0.07], [0.04, 0.04, 0.01], 2, 0, 3, 8);
          m.color = [0.38, 0.25, 0.16]; m.rod([0.06, 0.03, 0.02], [0.46, 0.2, 0], 0.022, 5); m.rod([0.46, 0.2, 0], [0.5, 0.29, -0.06], 0.026, 5); m.pop();
        }, trs([a.x, a.y, a.z])), rig.spine2), null, [0, 1, 1], [1, 1, 1]);
      }
    }
  }

  /** A bay in the shafts of a loaded cart, led round the block. The carter's own steps say how far they have come. */
  cart(site) {
    const pts = site.cartRoute, loop = smooth([pts[pts.length - 1], ...pts, pts[0], pts[1]], 1), i0 = loop.findIndex(p => p === pts[0] || Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) < 0.01);
    let i1 = loop.length - 1; for (let i = loop.length - 1; i > i0 + 5; i--) if (Math.hypot(loop[i][0] - pts[0][0], loop[i][1] - pts[0][1]) < 0.01) { i1 = i; break; }
    const ring = loop.slice(i0, i1 + 1), cum = [0]; for (let i = 1; i < ring.length; i++) cum.push(cum[i - 1] + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]));
    const total = cum[cum.length - 1];
    const road = d => { d = ((d % total) + total) % total; let i = 0; while (i + 2 < cum.length && cum[i + 1] < d) i++; const u = (d - cum[i]) / (cum[i + 1] - cum[i] || 1), a = ring[i], b = ring[i + 1]; return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u }; };
    const horse = new Horse(this.crowd, { size: 1, coat: [0.58, 0.33, 0.18], mane: [0.12, 0.1, 0.09], cloth: [0.42, 0.29, 0.2] }, p => this.game.sfx('hoof', p, 0.4)), cart = makeCart(4, new Rng(44));
    this.crowd.group.add(cart.model.mesh);
    const man = this.make('tunic', 1, 'adult'); man.external = true; man.role = 'staged'; man.name = 'carter';
    const a = man.actor, clip = a.clips.walk_slow_a || a.clips.walk_a; a.rate = 0.9 / (clip.speed * a.scale); a.play(clip, 0.01, 0);
    this.led = { road, horse, cart, man, s: 11, roll: 0 }; this.lead(0.0001, true);
  }
  lead(dt, first = false) {
    const c = this.led, ds = first ? 0 : c.man.actor.advance(dt); c.s += ds;
    const at = c.road(c.s), fore = c.road(c.s + 0.7), hind = c.road(c.s - 0.7), yaw = Math.atan2(fore.x - hind.x, fore.z - hind.z), pos = new V3(at.x, 0, at.z);
    if (first) c.horse.place(pos, yaw * RAD); else { c.horse.pos = pos; c.horse.yaw = yaw * RAD; c.horse.frame(dt); }
    const ax = c.road(c.s - TOW), m = c.cart.model.mesh; c.roll += ds / 0.6 * RAD;
    m.position.set(ax.x, 0.03, ax.z); m.rotation.set(0, Math.atan2(at.x - ax.x, at.z - ax.z), 0); c.cart.model.set(1, trs([0, 0.6, 0], rollX(c.roll)));
    const q = c.road(c.s + 1.1), n = c.road(c.s + 1.8), h = Math.atan2(n.x - q.x, n.z - q.z), a = c.man.actor;
    a.position = new V3(q.x + Math.cos(h) * 1.15, 0, q.z - Math.sin(h) * 1.15); a.yaw = h * RAD; c.man.ground(); if (first) a.resetFeet();
    this.around = [{ x: at.x, z: at.z, r: 1.15, y: 1.2 }, { x: ax.x, z: ax.z, r: 1.45, y: 1.3 }];
  }

  tick(dt) {
    this.time += dt;
    if (this.led) { this.lead(dt); this.sim.moving.push(...this.around); }
    for (const p of this.sim.people) if (p.pauseFor > 0 && (p.pauseFor -= dt) <= 0) p.next();
    // the players keep to their marks: a take that wanders is drawn back before it can leave the boards
    for (const p of this.sim.people) if (p.role === 'player') { const a = p.actor.position, k = Math.min(1, dt * 1.5); a.x += (p.homeX - a.x) * k; a.z += (p.homeZ - a.z) * k; }
    this.sim.moving.push(...this.posts); for (const u of this.units) u.tick(dt);
    this.sim.tick(dt); if (this.mounted) this.mounted.tick(dt);
    this.crowd.update();
  }
}
const rollX = d => { const c = Math.cos(d * DEG), s = Math.sin(d * DEG); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; };
