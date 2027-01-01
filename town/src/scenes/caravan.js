// A trading caravan: three loaded carts, each drawn by an animal and led by a driver on foot. It comes in by the
// South Road, halts on the quay to trade, then leaves over the bridge and returns later. Port of Caravan.cs.
//
// The drivers are townsfolk playing recorded walks: each one covers exactly the ground his own take covers and steers
// for his place beside his animal, and the caravan keeps pace with the lead driver. The animals are not recorded:
// their legs, heads and tails are moved by the formulas below.
import * as THREE from '../../vendor/three.module.js';
import { V3, DEG, RAD, clamp, clamp01, lerpU, invLerp, deltaAngle, moveTowards, smooth } from '../core/umath.js';
import { Rng } from '../core/rng.js';
import { applyRole } from '../people/wardrobe.js';
import { surface } from '../render/materials.js';
import { WorldBatches, euler, trs, mmul, cmul } from '../world/meshbuilder.js';
import { getTexture, UV_SCALE } from '../world/textures.js';
import { wheel, sack, barrel, crate, Wood, DarkWood } from '../world/props.js';

const PACE = 0.95;                 // metres a second on a clear road
const SLOW = 0.62;                 // with somebody close in front
const SPACING = 8.6;               // from one animal to the next
export const TOW = 3.1;                   // from an animal back to its cart's axle
const AHEAD = 1.35, SIDE = 0.85;   // the driver's place: by the animal's head, to one side
const OFF_MARK = 0.4;               // a standing driver this far from his place steps back to it
const HALT_FOR = 38, AWAY_FOR = 25;
const ROOM = 1.8, ROOM_LEAST = 1.4;   // clear ground wanted, and insisted on, either side of the road's centre line
const DRIVER_IDLE = ['stand_a', 'stretch', 'drink_soda', 'wait_b', 'talk_b', 'wipe'];
const DRIVER_WALK = ['walk_slow_a', 'walk_slow_c', 'walk_l'];
const COMING = 0, HALTED = 1, LEAVING = 2, AWAY = 3;
const WALK = 0, STAND = 1, BACK = 2;   // what a driver is doing: walking with the caravan, standing, stepping back to his place

// ---------- the road ----------
/** The plan's caravan route, eased away from anything a cart would clip, with distances along it. */
class Road {
  constructor(plan) {
    const b = plan.bounds, inTown = p => p.x > b.minX + 4 && p.x < b.maxX - 4 && p.z > b.minZ + 4 && p.z < b.maxZ - 4;
    let pts = plan.caravan.route.map(p => ({ x: p.x, z: p.z }));
    const n = pts.length, touched = new Array(n).fill(false);
    for (let pass = 0; pass < 10; pass++) {
      const room = pass < 9 ? ROOM : ROOM_LEAST;
      pts.forEach((p, i) => {
        if (!inTown(p) || !plan.blocked(p.x, p.z, room)) return;
        const q = plan.constrain(p.x, p.z, room); p.x = q.x; p.z = q.z;
        for (let k = Math.max(1, i - 5); k <= Math.min(n - 2, i + 5); k++) touched[k] = true;
      });
      if (pass === 9) break;
      // round off the kinks the nudging left, a few points either side of each
      for (let k = 0; k < 2; k++) pts = pts.map((p, i) => (touched[i] ? { x: (pts[i - 1].x + 2 * p.x + pts[i + 1].x) / 4, z: (pts[i - 1].z + 2 * p.z + pts[i + 1].z) / 4 } : p));
    }
    this.pts = pts; this.cum = [0];
    for (let i = 1; i < n; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    this.total = this.cum[n - 1];
    // halt with the lead animal by the crane on the quay
    const h = plan.caravan.halt; let best = Infinity; this.haltAt = 0;
    pts.forEach((p, i) => { const d = (p.x - h.x) ** 2 + (p.z - h.z) ** 2; if (d < best) { best = d; this.haltAt = this.cum[i]; } });
  }

  /** The point d metres along and the way the road runs there. Past either end it carries straight on. */
  at(d) {
    const pts = this.pts, cum = this.cum;
    let lo = 1, hi = pts.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < d) lo = mid + 1; else hi = mid; }
    const a = pts[lo - 1], b = pts[lo], seg = Math.max(1e-4, cum[lo] - cum[lo - 1]), u = (d - cum[lo - 1]) / seg;
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, dx: (b.x - a.x) / seg, dz: (b.z - a.z) / seg };
  }
  /** The driver's place for an animal d metres along: by its head, to one side. */
  slot(d) { const q = this.at(d + AHEAD); q.x -= q.dz * SIDE; q.z += q.dx * SIDE; return q; }
}

// ---------- meshes with moving parts ----------
const materials = new Map();
const look = name => { let m = materials.get(name); if (!m) materials.set(name, m = surface({ map: getTexture(name) })); return m; };

/**
 * One mesh whose parts (legs, head, tail, wheels) move by rewriting its vertices, so an animal or a cart stays a
 * single draw call. Each part is built in its own space; `set(k, m)` puts part k where the 3x4 matrix m says, in the
 * mesh's space. Geometry a part adds to other batches (sacks, barrel hoops) rides along as fixed child meshes.
 */
class Jointed {
  /** @param {string} main the batch that moves @param {((w: WorldBatches) => void)[]} parts */
  constructor(name, main, parts) {
    const w = new WorldBatches(n => UV_SCALE[n] ?? 0.5), b = w.B(main);
    this.ranges = parts.map(build => { const from = b.vertexCount; build(w); return [from, b.vertexCount]; });
    const g = b.toGeometry();
    this.pos = g.attributes.position; this.nrm = g.attributes.normal;
    this.pos.setUsage(THREE.DynamicDrawUsage); this.nrm.setUsage(THREE.DynamicDrawUsage);
    this.rest = this.pos.array.slice(); this.restN = this.nrm.array.slice();
    g.boundingSphere.radius *= 1.4;      // room for the parts to swing
    const mesh = this.mesh = new THREE.Mesh(g, look(main));
    mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true; mesh.rotation.order = 'YXZ';
    for (const [other, ob] of w.builders) {
      const og = other === main ? null : ob.toGeometry(); if (!og) continue;
      const child = new THREE.Mesh(og, look(other)); child.name = name + ' ' + other; child.castShadow = true; child.receiveShadow = true; mesh.add(child);
    }
  }
  set(k, m) {
    const r = this.rest, rn = this.restN, p = this.pos.array, n = this.nrm.array;
    for (let i = this.ranges[k][0] * 3, end = this.ranges[k][1] * 3; i < end; i += 3) {
      const x = r[i], y = r[i + 1], z = r[i + 2], nx = rn[i], ny = rn[i + 1], nz = rn[i + 2];
      p[i] = m[0] * x + m[1] * y + m[2] * z + m[3]; p[i + 1] = m[4] * x + m[5] * y + m[6] * z + m[7]; p[i + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
      n[i] = m[0] * nx + m[1] * ny + m[2] * nz; n[i + 1] = m[4] * nx + m[5] * ny + m[6] * nz; n[i + 2] = m[8] * nx + m[9] * ny + m[10] * nz;
    }
    this.pos.needsUpdate = true; this.nrm.needsUpdate = true;
  }
}

// parts of an animal
const BODY = 0, HEAD = 1, TAIL = 2, LEGS = 3;      // then an upper and a lower part for each of the four legs
// Walk: each hoof stands for a little over half the stride and the four land one after another (near hind, near
// fore, off hind, off fore). Legs are numbered near fore, off fore, near hind, off hind.
const STANCE = 0.62, REACH = 21 * DEG, LEG_PHASE = [0.25, 0.75, 0, 0.5];

/** An ox (0), a horse (1) or a mule (2), standing with its back along +Z and the middle of its barrel at the origin. */
function makeBeast(kind) {
  const coat = [[0.82, 0.74, 0.6], [0.45, 0.3, 0.2], [0.5, 0.46, 0.42]][kind];
  const len = kind === 0 ? 1.0 : 0.92, girth = [0.42, 0.36, 0.32][kind], h = [1.02, 1.12, 0.95][kind], legLen = h - girth * 0.55;
  const nk = kind === 0 ? 0.28 : 0.5, hd = [0, nk * (kind === 0 ? 0.1 : 0.8), nk], at = (x, y, z) => [hd[0] + x, hd[1] + y, hd[2] + z];
  const parts = [];
  parts[BODY] = w => {
    const pl = w.B('plain'); pl.color = coat;
    pl.blob([0, 0, 0], [girth, girth, len], 3, 0.06, 6, 10);
    pl.blob([0, 0.08, len * 0.75], [girth * 0.8, girth * 0.9, girth * 0.9], 4, 0.05, 4, 8);
    // the mule's rolled blanket
    if (kind === 2) { pl.color = [0.6, 0.3, 0.24]; pl.blob([0, girth * 0.8, -0.1], [girth * 0.9, 0.1, 0.4], 5, 0.1, 3, 8); }
    // collar
    pl.color = [0.36, 0.26, 0.2]; pl.pushRot([0, 0.03, len * 0.5], euler(90, 0, 0));
    pl.lathe([0, 0, 0], [[girth * 0.95, -0.05], [girth * 1.05, 0], [girth * 0.95, 0.05]], 10); pl.pop();
  };
  parts[HEAD] = w => {
    const pl = w.B('plain'); pl.color = coat;
    pl.rod([0, 0, 0], hd, girth * 0.5, 7, girth * 0.36);
    pl.blob(at(0, -0.06, 0.16), [0.11, 0.12, kind === 0 ? 0.2 : 0.24], 8, 0.04, 4, 7);
    pl.color = cmul(coat, 0.7); pl.blob(at(0, -0.12, 0.36), [0.075, 0.07, 0.08], 9, 0, 3, 6);
    if (kind === 0) {
      // horns
      pl.color = [0.9, 0.88, 0.8];
      for (const s of [-1, 1]) pl.rod(at(s * 0.1, 0.06, 0.05), at(s * 0.3, 0.2, 0.1), 0.03, 5, 0.008);
    } else {
      // ears and mane
      const e = kind === 2 ? 0.2 : 0.11; pl.color = cmul(coat, 0.9);
      for (const s of [-1, 1]) pl.box(at(s * 0.07, 0.1 + e * 0.5, 0.04), [0.04, e, 0.03], 0.3, 1);
      pl.color = cmul(coat, 0.45); pl.boxRot([0, nk * 0.5 + 0.1, nk * 0.45], [0.03, 0.1, nk * 0.8], euler(-38, 0, 0));
    }
  };
  parts[TAIL] = w => { const pl = w.B('plain'); pl.color = cmul(coat, 0.6); pl.rod([0, 0, 0], [0, -0.7, -0.1], 0.03, 5, 0.045); };
  const hips = [];
  for (let i = 0; i < 4; i++) {
    const front = i < 2, knee = [0, -legLen * 0.5, front ? 0.02 : -0.04];
    hips.push({ at: [(i % 2 === 0 ? -1 : 1) * girth * 0.55, -girth * 0.45, (front ? 1 : -1) * len * 0.68], knee });
    parts[LEGS + i * 2] = w => { const pl = w.B('plain'); pl.color = cmul(coat, 0.92); pl.rod([0, 0, 0], knee, 0.085, 6, 0.055); };
    parts[LEGS + i * 2 + 1] = w => {
      const pl = w.B('plain'); pl.color = cmul(coat, 0.92); pl.rod([0, 0, 0], [0, -legLen * 0.5 + 0.06, -knee[2]], 0.055, 6, 0.045);
      pl.color = cmul(coat, 0.4); pl.cylinder([0, -legLen * 0.5, -knee[2]], 0.06, 0.07, 6);
    };
  }
  const reach = Math.sin(REACH) * legLen;
  return {
    kind, len, legLen, hips, model: new Jointed(['ox', 'horse', 'mule'][kind], 'plain', parts),
    height: legLen + girth * 0.45,            // of the barrel's middle over the ground
    neck: [0, 0.12, len * 0.95], dock: [0, 0.15, -len * 0.95],
    stride: 2 * reach / STANCE,               // ground covered in one full turn of the legs
    phase: kind * 0.37, gait: 0,
  };
}

/** Where one leg is, `p` of the way round its stride: the swing at the hip and the fold at the knee, in degrees. */
function legPose(beast, p, gait) {
  const L = beast.legLen, reach = Math.sin(REACH) * L;
  let x, fold = 0;                              // x: how far the hoof is in front of the hip
  if (p < STANCE) x = reach * (1 - 2 * p / STANCE);          // planted: the ground goes by underneath at the animal's own pace
  else { const u = (p - STANCE) / (1 - STANCE); x = reach * (2 * smooth(u) - 1); fold = Math.sin(u * Math.PI) * 34; }
  return { swing: -Math.asin(x / L) * RAD * gait, fold: fold * gait };
}

/** Pose an animal's parts from where it is in its stride (b.phase) and how much it is walking (b.gait). t: seconds, for the idle movements. */
function poseBeast(b, t, seed) {
  const m = b.model, g = b.gait, rest = 1 - g, turn = b.phase * Math.PI * 2;
  for (let i = 0; i < 4; i++) {
    const hip = b.hips[i], p = legPose(b, (b.phase + LEG_PHASE[i]) % 1, g);
    // the leg is let out a touch as it swings, so a planted hoof stays on the ground instead of lifting off it
    const c = Math.cos(p.swing * DEG), upper = mmul(trs(hip.at, euler(p.swing, 0, 0)), [1, 0, 0, 0, 0, 1 / c, 0, 0, 0, 0, 1, 0]);
    m.set(LEGS + i * 2, upper); m.set(LEGS + i * 2 + 1, mmul(upper, trs(hip.knee, euler(p.fold, 0, 0))));
  }
  // the head nods with the walk; standing, it drops and looks about
  const nod = 8 + Math.sin(turn * 2) * 3.5 * g + rest * (Math.sin(t * 0.5 + seed) * 6 + 6);
  m.set(HEAD, trs(b.neck, euler(nod, rest * Math.sin(t * 0.23 + seed) * 14, 0)));
  const flick = Math.max(0, Math.sin(t * 0.9 + seed * 3) - 0.8) * 5;
  m.set(TAIL, trs(b.dock, euler(Math.sin(t * 1.3 + seed) * 4 + flick * 20, 0, Math.sin(t * 1.9 + seed * 2) * (7 + 9 * rest) + Math.sin(t * 11) * flick * 30)));
}

/** A two-wheeled cart built along +Z from the axle, as props.cart, but with the wheels a part of their own so they turn. */
export function makeCart(load, rng) {
  const body = w => {
    const pk = w.B('planks'); pk.color = cmul(Wood, 0.88);
    pk.box([0, 0.78, 0], [1.3, 0.08, 2.5], 1, 1, true);
    pk.color = cmul(Wood, 0.78);
    pk.box([-0.66, 1.05, 0], [0.05, 0.46, 2.5]); pk.box([0.66, 1.05, 0], [0.05, 0.46, 2.5]); pk.box([0, 1.05, -1.25], [1.3, 0.46, 0.05]);
    pk.beam([-0.5, 0.78, 1.2], [-0.45, 0.95, 3.6], 0.06, 0.07); pk.beam([0.5, 0.78, 1.2], [0.45, 0.95, 3.6], 0.06, 0.07);
    switch (load) {
      case 1: for (let i = 0; i < 5; i++) { const x = rng.range(-0.35, 0.35); sack(w, [x, 0.82 + (i > 2 ? 0.4 : 0), -0.9 + (i % 3) * 0.8], rng.range(0.8, 1), i); } break;
      case 4: for (let i = 0; i < 11; i++) { const up = i > 7; sack(w, up ? [rng.range(-0.15, 0.15), 1.22, -0.7 + (i - 8) * 0.65] : [i % 2 ? 0.32 : -0.32, 0.82, -0.9 + (i >> 1) * 0.6], rng.range(0.85, 1), i); } break;
      case 2: barrel(w, [-0.3, 0.82, -0.7], 0.85); barrel(w, [0.3, 0.82, -0.1], 0.85); barrel(w, [-0.25, 0.82, 0.6], 0.85); break;
      case 3: crate(w, [-0.25, 0.82, -0.7], 0.55, 10); crate(w, [0.3, 0.82, 0.1], 0.5, -8); crate(w, [-0.1, 1.37, -0.5], 0.45, 30); sack(w, [0.1, 0.82, 0.85], 0.9, 4); break;
    }
  };
  const wheels = w => {
    const pk = w.B('planks'); pk.color = DarkWood; pk.rod([-0.85, 0, 0], [0.85, 0, 0], 0.05, 6);
    wheel(w, [-0.8, 0, 0], [1, 0, 0], 0.6); wheel(w, [0.8, 0, 0], [1, 0, 0], 0.6);
  };
  return { model: new Jointed('cart', 'planks', [body, wheels]), roll: rng.range(0, 360) };
}

// ---------- the caravan ----------
export class Caravan {
  constructor(game) {
    this.game = game; this.road = new Road(game.plan); this.rng = new Rng(808);
    this.group = new THREE.Group(); this.group.name = 'caravan'; game.scene.add(this.group);
    /** @type {{beast, cart, driver, offset:number, shown:boolean, mode:number}[]} */
    this.units = [];
    for (let i = 0; i < 3; i++) {
      const driver = game.sim.create(i !== 1, 'adult', l => { applyRole(l, ['farmer', 'goodwife', 'tunic'][i], game.sim.rng); l.carry = i === 0 ? 'staff' : 'none'; l.hat = ['straw', 'kerchief', 'felt'][i]; l.stoop = 0; });
      driver.role = 'staged'; driver.external = true; driver.name = 'carter';
      const u = { beast: makeBeast(i), cart: makeCart(1 + i, new Rng(40 + i)), driver, offset: -i * SPACING, shown: false, mode: WALK, walk: driver.actor.clips[DRIVER_WALK[i]] || driver.actor.clips.walk_a, faceYaw: 0, segmentLeft: 0, stoodFor: 0, along: 0, behind: 0 };
      this.group.add(u.beast.model.mesh, u.cart.model.mesh);
      this.units.push(u);
    }
    this.last = (this.units.length - 1) * SPACING + TOW + 1;    // how far the lead animal is past the end before the last cart has gone
    this.s = 70; this.speed = PACE; this.stage = COMING; this.halt = 0; this.time = 0; this.patience = 0; this.rollIn = 0;
    this.tick(0.0001);
  }

  /** What the caravan is doing: 'coming', 'halted', 'leaving' or 'away'. */
  get state() { return ['coming', 'halted', 'leaving', 'away'][this.stage]; }

  tick(dt) {
    if (dt <= 0) return;
    this.time += dt;
    const road = this.road, units = this.units;
    // come in, stop on the quay, move on after a while, stay away a while, come back
    let want = PACE;
    if (this.stage === COMING && this.s >= road.haltAt) { this.stage = HALTED; this.halt = HALT_FOR; }
    if (this.stage === HALTED) { want = 0; this.halt -= dt; if (this.halt <= 0) this.stage = LEAVING; }
    if (this.stage === LEAVING && this.s >= road.total + this.last) { this.stage = AWAY; this.halt = AWAY_FOR; }
    if (this.stage === AWAY) { this.halt -= dt; if (this.halt > 0) return; this.stage = COMING; this.s = 0; this.speed = PACE; }

    // each animal and cart is on the road while any of it is; the first of them still here sets the pace
    for (const u of units) { const d = this.s + u.offset, on = d >= 0 && d - TOW <= road.total; if (on !== u.shown) this.show(u, on); }
    const lead = units.find(u => u.shown);
    if (!lead) { this.s += this.speed * dt; return; }
    if (want > 0) want = this.giveWay(lead, want, dt);

    // the drivers walk; the lead driver's own steps say how far the caravan has come
    for (const u of units) if (u.shown) this.drive(u, dt, u === lead, want);
    // (if he has fallen a little behind his place, the caravan holds back for him)
    const towards = want > 0 && lead.mode === WALK ? clamp(lead.along - 1.2 * lead.behind, 0, PACE * 1.15) : 0;
    this.speed = moveTowards(this.speed, towards, dt * (towards > this.speed ? 0.9 : 2.5));
    const ds = this.speed * dt; this.s += ds;

    const moving = this.game.sim.moving, plan = this.game.plan;
    for (const u of units) {
      if (!u.shown) continue;
      const d = this.s + u.offset, at = road.at(d), b = u.beast, bm = b.model.mesh;
      // the animal: its feet follow the ground, and its legs turn as fast as the road goes by
      const span = b.len * 0.68, fore = plan.groundY(at.x + at.dx * span, at.z + at.dz * span), hind = plan.groundY(at.x - at.dx * span, at.z - at.dz * span);
      const before = (b.phase + LEG_PHASE[0]) % 1;
      b.phase = (b.phase + ds / b.stride) % 1; b.gait = moveTowards(b.gait, clamp01(this.speed / 0.3), dt * 1.6);
      const turn = b.phase * Math.PI * 2, bob = Math.abs(Math.sin(turn * 2)) * 0.012 * b.gait;
      bm.position.set(at.x, (fore + hind) * 0.5 + b.height + bob, at.z);
      bm.rotation.set(-Math.atan2(fore - hind, span * 2) + Math.sin(turn * 2) * 0.6 * DEG * b.gait, Math.atan2(at.dx, at.dz), Math.sin(turn) * 1.2 * DEG * b.gait);
      poseBeast(b, this.time, u.offset);
      if (b.gait > 0.5 && (b.phase + LEG_PHASE[0]) % 1 < before) this.game.sfx('hoof', at, 0.4, 0.8 + b.kind * 0.15);   // one hoof of the four is heard

      // the cart trails on its shafts
      const c = u.cart, cm = c.model.mesh, ca = road.at(d - TOW), cy = plan.groundY(ca.x, ca.z), tx = at.x - ca.x, tz = at.z - ca.z, far = tx * tx + tz * tz > 0.01;
      c.roll += ds / 0.6 * RAD;
      cm.position.set(ca.x, cy + 0.03, ca.z);
      cm.rotation.set(-Math.atan2(plan.groundY(at.x, at.z) - cy, TOW) + Math.sin(turn * 0.5 + u.offset) * 0.5 * DEG * b.gait, far ? Math.atan2(tx, tz) : Math.atan2(ca.dx, ca.dz), Math.sin(turn * 0.7) * 0.7 * DEG * b.gait);
      if (ds > 0) c.model.set(1, trs([0, 0.6, 0], euler(c.roll, 0, 0)));
      // townsfolk walk round these
      moving.push({ x: at.x, z: at.z, r: 1.15, y: 1.2 }, { x: ca.x, z: ca.z, r: 1.45, y: 1.3 });
    }

    // wheels on the cobbles: one cart's worth of rumble, wherever the middle of the caravan is
    this.rollIn -= dt;
    if (this.rollIn <= 0 && this.speed > 0.3) { this.rollIn = 2; const mid = road.at(this.s + units[1].offset - TOW); this.game.sfx('cartRoll', mid, 0.9 * this.speed / PACE, 0.9 + this.rng.range(0, 0.2)); }
  }

  /** Slow for anyone in the road ahead of the lead animal; wait a moment for someone right in the way. */
  giveWay(lead, want, dt) {
    const at = this.road.at(this.s + lead.offset), sim = this.game.sim;
    let near = false, inWay = false;
    const look = (x, z) => {
      const rx = x - at.x, rz = z - at.z, ahead = rx * at.dx + rz * at.dz, across = Math.abs(rx * at.dz - rz * at.dx);
      if (ahead > 0.4 && ahead < 4.6 && across < 1.5) near = true;
      if (ahead > 0.4 && ahead < 3.2 && across < 1.25) inWay = true;
    };
    for (const p of sim.people) if (!p.seated && !this.units.some(u => u.driver === p)) look(p.x, p.z);
    for (const f of this.game.folk?.figures || []) look(f.x, f.z);
    // nobody waits for ever: after a few seconds the caravan edges forward and people step aside
    this.patience = inWay ? this.patience + dt : Math.max(0, this.patience - dt * 0.5);
    return inWay && this.patience < 3 ? 0 : near ? SLOW : want;
  }

  /** Bring an animal, its cart and its driver onto the road, or take them off it. */
  show(u, on) {
    u.shown = on; u.beast.model.mesh.visible = on; u.cart.model.mesh.visible = on;
    const p = u.driver, a = p.actor;
    a.visible = on;
    if (!on) { this.game.crowd.hide(a.slot); a.position = new V3(0, -60, 4000); p.doing = 'standing'; u.mode = STAND; return; }
    // he arrives walking, in his place beside the animal
    const sl = this.road.slot(this.s + u.offset);
    a.rate = PACE / (u.walk.speed * a.scale);
    a.play(u.walk, 0.01, this.rng.range(0, u.walk.length)); a.fade = 1;
    a.position = new V3(sl.x, 0, sl.z); a.yaw = Math.atan2(sl.dx, sl.dz) * RAD; a.resetFeet(); p.ground();
    u.mode = WALK; p.doing = 'walking'; p.walk = u.walk; u.along = 0; u.behind = 0;
  }

  /**
   * One driver, one frame. He walks with the caravan, stands, or steps back to his place if a standing take has
   * carried him off it; in every case he moves only as far as his own take carries him.
   */
  drive(u, dt, isLead, want) {
    const p = u.driver, a = p.actor, plan = this.game.plan, road = this.road, d = this.s + u.offset;
    const sl = road.slot(d), own = u.walk.speed * a.scale, ox = sl.x - a.position.x, oz = sl.z - a.position.z;
    // how far his place beside the animal is ahead of him, measured along the road, and how far off it he is in all
    const behind = u.behind = ox * sl.dx + oz * sl.dz, off = Math.hypot(ox, oz), still = want === 0 && this.speed < 0.08;
    const pathYaw = Math.atan2(sl.dx, sl.dz) * RAD;
    u.stoodFor += dt;

    // The lead driver sets off and stops for the caravan; the others set off as their animals come up to them.
    let mode = u.mode;
    if (mode === STAND) {
      if (want > 0 && (isLead || (u.stoodFor > 0.8 && behind > 0.1))) mode = WALK;
      else if (still && u.segmentLeft <= 0 && off > OFF_MARK) mode = BACK;
    } else if (mode === BACK) { if (want > 0) mode = WALK; else if (off < 0.25) mode = STAND; }
    else if (isLead ? want === 0 : still && behind < 0.2) mode = STAND;
    if (mode !== u.mode) {
      if (mode === STAND) { u.stoodFor = 0; p.doing = 'standing'; u.faceYaw = pathYaw + (this.stage === HALTED ? 150 : 0); this.idle(u, 0.45); }
      else if (u.mode === STAND) { p.doing = 'walking'; p.walk = u.walk; a.rate = 0.6; a.play(u.walk, 0.4, 0); }
      u.mode = mode;
    }

    let step;
    if (mode === STAND) {
      // a standing take, changed now and then; at the halt he turns to keep an eye on the animal
      step = a.advance(dt);
      u.segmentLeft -= dt;
      const dy = deltaAngle(a.yaw, u.faceYaw);
      if (Math.abs(dy) > 4) a.yaw += clamp(dy, -1, 1) * Math.min(Math.abs(dy), 50 * dt + Math.abs(dy) * 1.5 * dt);
      if (u.segmentLeft <= 0 && !(still && off > OFF_MARK)) this.idle(u, 0.55);
    } else {
      // steer along his own lane, closing on it from wherever he is (or straight for his place, if the caravan is waiting)
      const here = road.slot(d - behind), ax = mode === BACK ? sl.x : here.x + here.dx * 0.9, az = mode === BACK ? sl.z : here.z + here.dz * 0.9;
      const dy = deltaAngle(a.yaw, Math.atan2(ax - a.position.x, az - a.position.z) * RAD);
      a.yaw += clamp(dy, -1, 1) * Math.min(Math.abs(dy), (60 + Math.abs(dy) * 2.2) * dt);
      const pace = mode === BACK ? 0.75 * own : isLead ? want : clamp(this.speed + 1.5 * behind, 0.5 * own, 1.45 * own);
      a.rate = moveTowards(a.rate, pace / own * lerpU(0.55, 1, invLerp(150, 50, Math.abs(dy))), dt * 1.5);
      step = a.advance(dt);
    }
    const fx = Math.sin(a.yaw * DEG), fz = Math.cos(a.yaw * DEG), b = plan.bounds;
    let x = a.position.x + fx * step, z = a.position.z + fz * step;
    if (x > b.minX + 1 && x < b.maxX - 1 && z > b.minZ + 1 && z < b.maxZ - 1 && plan.blocked(x, z, 0.28)) ({ x, z } = plan.constrain(x, z, 0.28));
    a.position = new V3(x, 0, z); p.ground();
    u.along = step / dt * (fx * sl.dx + fz * sl.dz);     // his speed along the road
    p.tickGlance(dt);
  }

  /** Start another standing take, as the townsfolk do. */
  idle(u, fade) {
    const p = u.driver, a = p.actor, sim = this.game.sim, rng = p.rng;
    const c = sim.pickClip(p, DRIVER_IDLE), use = sim.usable(a, c), len = use[1] - use[0];
    let start = use[0], dur = len;
    if (len > 9) { dur = rng.range(4.5, 8.5); start = use[0] + rng.range(0, len - dur); }
    a.rate = rng.range(0.92, 1.06);
    a.play(c, fade, start); u.segmentLeft = dur - 0.15;
  }
}
