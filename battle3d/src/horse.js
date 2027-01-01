// A Rider's horse. The character pack has no horse, so this one is modelled in code from rigid pieces (barrel, neck,
// head, eight leg segments, tail) and its gait is procedural: each hoof stays planted where it landed while the body
// travels over it, then steps ahead, with the legs solved by two-bone IK. Nothing here is motion capture.
import { V3, Q, clamp, clamp01, repeat } from '../../town/src/core/umath.js';
import { rigid } from '../../town/src/people/crowd.js';
import { piece } from '../../town/src/people/wardrobe.js';
import { lin } from './outfit.js';

const BODY = 0, NECK = 1, HEAD = 2, UPPER = 3, LOWER = 7, TAIL = 11;
// hips in the horse's own space (metres at size 1): two fore, two hind
const HIPS = [new V3(-0.16, 1.02, 0.48), new V3(0.16, 1.02, 0.48), new V3(-0.17, 1.06, -0.52), new V3(0.17, 1.06, -0.52)];
const UP = [0.52, 0.52, 0.56, 0.56], LO = [0.52, 0.52, 0.54, 0.54];
// when in the stride each hoof lifts (share of a cycle): a four-beat walk, and a trot in diagonal pairs
const WALK = [0.25, 0.75, 0.0, 0.5], TROT = [0.5, 0.0, 0.0, 0.5], SWING = 0.4;
const NECK_AT = new V3(0, 1.3, 0.56), NECK_LEN = 0.62, TAIL_AT = new V3(0, 1.3, -0.74);
export const SADDLE = 1.43;   // height of the saddle at size 1

const cache = new Map();
const cached = (key, make) => { let g = cache.get(key); if (!g) cache.set(key, g = make()); return g; };

// Pieces are white where the coat shows (the instance tint colours them) and darker where the mane, tail and hooves are.
function pieces(style) {
  const bony = style === 'skeletal', shaggy = style === 'shaggy', fat = shaggy ? 1.14 : bony ? 0.72 : 1, mane = [0.42, 0.42, 0.42], hoof = [0.3, 0.3, 0.3];
  const P = (slot, fn) => rigid(piece(fn), slot);
  const g = {
    body: P(BODY, m => {
      m.color = [1, 1, 1]; m.blob([0, 1.13, -0.02], [0.29 * fat, 0.31 * fat, 0.8], 3, 0.03, 8, 14); m.blob([0, 1.16, 0.5], [0.27 * fat, 0.35 * fat, 0.3], 5, 0.04, 6, 12); m.blob([0, 1.19, -0.52], [0.3 * fat, 0.33 * fat, 0.34], 7, 0.04, 6, 12);
      m.blob([0, 1.34, 0.62], [0.17 * fat, 0.2 * fat, 0.2], 11, 0.04, 5, 10);   // the withers rise into the neck
      m.color = [0.93, 0.93, 0.93]; m.blob([0, 0.98, 0.0], [0.24 * fat, 0.16 * fat, 0.55], 13, 0.03, 5, 12);
      if (bony) { m.color = [0.5, 0.48, 0.44]; for (let i = 0; i < 6; i++) m.lathe([0, 1.14, -0.3 + i * 0.13], [[0.2, 0], [0.205, 0.02]], 10, 1); }
      if (shaggy) { m.color = [0.82, 0.82, 0.82]; m.blob([0, 0.92, 0], [0.24, 0.12, 0.6], 9, 0.35, 4, 10); }
    }),
    neck: P(NECK, m => {
      m.color = [1, 1, 1]; m.lathe([0, -0.14, 0.02], [[0.24 * fat, 0], [0.22 * fat, 0.18], [0.18 * fat, 0.42], [0.145 * fat, 0.62], [0.13 * fat, NECK_LEN + 0.16]], 10, 1.25, 360, true);
      m.blob([0, NECK_LEN * 0.55, -0.07 * fat], [0.09 * fat, NECK_LEN * 0.55, 0.14 * fat], 5, 0.03, 6, 8);   // the crest
      m.color = mane; if (!bony) for (let i = 0; i < 6; i++) m.blob([0, 0.04 + i * (NECK_LEN + 0.06) / 6, -0.2 * fat - (i % 2) * 0.015], [shaggy ? 0.07 : 0.04, 0.09, shaggy ? 0.1 : 0.065], i, 0.25, 3, 6);
    }),
    head: P(HEAD, m => {
      m.color = [1, 1, 1]; m.blob([0, 0.0, 0.06], [0.115 * (bony ? 0.85 : 1), 0.15, 0.19], 3, 0.04, 6, 10); m.rod([0, -0.02, 0.12], [0, -0.09, 0.47], 0.1 * (bony ? 0.8 : 1), 9, 0.066);
      m.blob([0, -0.1, 0.1], [0.085, 0.1, 0.13], 6, 0.04, 4, 8); m.color = [0.8, 0.78, 0.76]; m.blob([0, -0.1, 0.47], [0.07, 0.065, 0.06], 4, 0.03, 4, 8);
      m.color = [0.15, 0.13, 0.13]; m.blob([-0.035, -0.08, 0.52], [0.014, 0.018, 0.012], 2, 0, 2, 4); m.blob([0.035, -0.08, 0.52], [0.014, 0.018, 0.012], 2, 0, 2, 4);
      m.color = [0.9, 0.9, 0.9]; m.rod([-0.065, 0.1, -0.02], [-0.085, 0.25, -0.03], 0.035, 5, 0.006); m.rod([0.065, 0.1, -0.02], [0.085, 0.25, -0.03], 0.035, 5, 0.006); m.color = mane;
      if (!bony) { m.box([0, 0.12, 0.02], [0.06, 0.06, 0.16]); m.color = [0.05, 0.05, 0.05]; m.blob([-0.09, 0.03, 0.14], [0.02, 0.025, 0.03], 2, 0, 3, 5); m.blob([0.09, 0.03, 0.14], [0.02, 0.025, 0.03], 2, 0, 3, 5); }
      else { m.color = [0.4, 3.0, 1.6]; m.blob([-0.085, 0.03, 0.14], [0.025, 0.028, 0.03], 2, 0, 3, 5); m.blob([0.085, 0.03, 0.14], [0.025, 0.028, 0.03], 2, 0, 3, 5); }
    }),
    tail: P(TAIL, m => { m.color = mane; m.rod([0, 0.02, 0.02], [0, -0.16, -0.1], 0.05, 6, shaggy ? 0.1 : 0.075); m.lathe([0, -0.86, -0.16], [[0.012, 0], [0.06, 0.25], [shaggy ? 0.11 : 0.085, 0.55], [0.06, 0.72]], 7, 0.8); }),
    saddle: P(BODY, m => { m.color = [0.4, 0.28, 0.2]; m.blob([0, SADDLE - 0.03, -0.02], [0.2, 0.06, 0.3], 3, 0.05, 4, 9); m.box([0, SADDLE + 0.02, -0.3], [0.26, 0.1, 0.06]); m.box([0, SADDLE + 0.02, 0.24], [0.2, 0.09, 0.05]); }),
    legs: [],
  };
  for (let i = 0; i < 4; i++) {
    const thick = (i < 2 ? 0.085 : 0.11) * fat * (bony ? 0.8 : 1);
    g.legs.push([
      P(UPPER + i, m => { m.color = [1, 1, 1]; m.rod([0, 0.06, 0], [0, -UP[i], 0], thick * 1.05, 8, 0.06 * fat); m.blob([0, -0.1, i < 2 ? 0.0 : -0.03], [thick * 1.25, 0.2, thick * (i < 2 ? 1.5 : 2.0)], 3 + i, 0.03, 5, 8); m.blob([0, -UP[i], 0], [0.066 * fat, 0.07, 0.07 * fat], 9, 0.03, 3, 7); }),
      P(LOWER + i, m => {
        m.color = [0.92, 0.92, 0.92]; m.rod([0, 0.02, 0], [0, -LO[i] + 0.07, 0], 0.055 * fat, 7, 0.042 * fat); m.blob([0, -LO[i] + 0.13, 0], [0.055 * fat, 0.05, 0.06 * fat], 4, 0.03, 3, 6);
        if (shaggy) { m.color = [0.8, 0.8, 0.8]; m.rod([0, -LO[i] + 0.2, 0], [0, -LO[i] + 0.06, 0], 0.05, 6, 0.085); }
        m.color = hoof; m.rod([0, -LO[i] + 0.09, 0], [0, -LO[i], 0.01], 0.052, 7, 0.07);
      }),
    ]);
  }
  return g;
}
// the saddle cloth is a skirt hanging over the barrel; a ragged one for the dead horse
function clothPiece(ragged) {
  return cached('cloth' + ragged, () => rigid(piece(m => {
    m.color = [1, 1, 1];
    for (let i = 0; i < 10; i++) {
      const z0 = -0.46 + i * 0.082, z1 = z0 + 0.082, d0 = ragged ? 0.5 + ((i * 37) % 5) * 0.07 : 0.52, d1 = ragged ? 0.5 + (((i + 1) * 37) % 5) * 0.07 : 0.52;
      for (const sx of [-1, 1]) {
        const top0 = [sx * 0.1, 1.455, z0], top1 = [sx * 0.1, 1.455, z1], mid0 = [sx * 0.31, 1.22, z0], mid1 = [sx * 0.31, 1.22, z1], lo0 = [sx * 0.315, 1.455 - d0, z0], lo1 = [sx * 0.315, 1.455 - d1, z1];
        if (sx > 0) { m.quad(top0, top1, mid1, mid0); m.quad(mid0, mid1, lo1, lo0); m.quad(mid0, lo0, lo1, mid1); m.quad(top0, mid0, mid1, top1); }
        else { m.quad(top1, top0, mid0, mid1); m.quad(mid1, mid0, lo0, lo1); m.quad(mid1, lo1, lo0, mid0); m.quad(top1, mid1, mid0, top0); }
      }
      m.quad([-0.1, 1.455, z0], [-0.1, 1.455, z1], [0.1, 1.455, z1], [0.1, 1.455, z0]);
    }
  }), BODY));
}

// A long trapper in two parts, after the mounted knight's sheet: one over the rump, one round the chest and knotted in
// front, leaving the saddle and the rider's legs clear. Each is rings of points (top, widest, hem) joined by strips.
const TRAP_REAR = [[-0.92, 0.17, 1.34, 0.27, 1.16, 0.3, 0.6], [-0.78, 0.22, 1.48, 0.35, 1.22, 0.39, 0.53], [-0.56, 0.22, 1.54, 0.385, 1.25, 0.43, 0.5], [-0.36, 0.21, 1.53, 0.38, 1.24, 0.42, 0.56], [-0.14, 0.2, 1.48, 0.35, 1.22, 0.39, 0.62]];
const TRAP_FORE = [[0.12, 1.47, 0.24, 0.32, 1.2, 0.24, 0.35, 0.86, 0.26], [0.2, 1.46, 0.4, 0.33, 1.18, 0.42, 0.37, 0.66, 0.44], [0.25, 1.38, 0.58, 0.32, 1.12, 0.62, 0.34, 0.54, 0.62], [0.2, 1.24, 0.78, 0.23, 1.04, 0.82, 0.24, 0.72, 0.84], [0, 1.14, 0.88, 0, 1.02, 0.91, 0, 0.94, 0.91]];
function trapper() {
  return cached('trapper', () => rigid(piece(m => {
    const both = (a, b, c, d) => { m.quad(a, b, c, d); m.quad(d, c, b, a); };
    const rear = TRAP_REAR.map(([z, tx, ty, mx, my, hx, hy]) => [[0, ty + 0.02, z], [tx, ty, z], [mx, my, z], [hx, hy, z]]);
    const fore = TRAP_FORE.map(([a, b, c, d, e, f, g, h, i]) => [[a, b, c], [d, e, f], [g, h, i]]);
    for (const sx of [-1, 1]) for (const rings of [rear, fore]) for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k + 1 < rings[i].length; k++) {
      const g = (i % 2 ? 0.9 : 1) * (k === rings[i].length - 2 ? 0.93 : 1), f = p => [p[0] * sx, p[1], p[2]]; m.color = [g, g, g];
      both(f(rings[i][k]), f(rings[i + 1][k]), f(rings[i + 1][k + 1]), f(rings[i][k + 1]));
    }
  }), BODY));
}
// the white crosses on the trapper's flanks
function crosses() {
  return cached('crosses', () => rigid(piece(m => {
    m.color = [0.85, 0.68, 0.4]; m.blob([0, 1.05, 0.92], [0.045, 0.045, 0.03], 2, 0, 4, 7);   // the brooch at the chest
    m.color = [1, 1, 1];
    const at = (sx, u, v) => [sx * (0.4 + (1.24 - v) * 0.07), v, u], both = (a, b, c, d) => { m.quad(a, b, c, d); m.quad(d, c, b, a); };
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
      // four arms that widen outwards
      const c = [-0.47, 0.96], ca = [0, 1, 0, -1][i], sa = [1, 0, -1, 0][i], q = (r, h) => at(sx, c[0] + ca * r - sa * h, c[1] + sa * r + ca * h);
      both(q(0, -0.03), q(0.17, -0.055), q(0.17, 0.055), q(0, 0.03));
    }
  }), BODY));
}

export class Horse {
  /** @param def { size, coat, mane, cloth, shaggy?, skeletal?, trapper? } `trapper`: a long crossed horse cloth in place of the saddle cloth */
  constructor(crowd, def, sound) {
    this.crowd = crowd; this.def = def; this.size = def.size || 1; this.sound = sound;
    this.row = crowd.addPerson();
    const style = def.skeletal ? 'skeletal' : def.shaggy ? 'shaggy' : 'plain', g = cached(style, () => pieces(style)), coat = lin(def.coat), one = [0, 1, 1];
    for (const k of ['body', 'neck', 'head']) crowd.addPart(this.row, g[k], null, one, coat);
    crowd.addPart(this.row, g.tail, null, one, lin(def.mane, 2.4));
    for (const [up, lo] of g.legs) { crowd.addPart(this.row, up, null, one, coat); crowd.addPart(this.row, lo, null, one, coat); }
    crowd.addPart(this.row, def.trapper ? trapper() : clothPiece(!!def.skeletal), null, one, lin(def.cloth));
    if (def.trapper) crowd.addPart(this.row, crosses(), null, one, lin([0.93, 0.91, 0.85]));
    crowd.addPart(this.row, g.saddle, null, one, [1, 1, 1]);
    this.pos = new V3(); this.yaw = 0; this.speed = 0; this.travel = 0; this.time = Math.random() * 10;
    this.feet = null; this.toss = 0; this.lastPos = null; this.lastYaw = 0;
  }
  get rot() { return Q.yaw(this.yaw); }
  /** Where the rider sits: the top of the saddle. */
  saddle() { return this.bodyPoint(new V3(0, SADDLE, -0.04)); }
  bodyPoint(local) { return this.base.add(this.bodyRot.rot(local.mul(this.size))); }

  place(pos, yaw) { this.pos = pos.clone(); this.yaw = yaw; this.feet = null; this.lastPos = null; this.frame(0); }
  hide() { this.crowd.hide(this.row); }

  /** Call every frame after the horse's position and heading were set. */
  frame(dt) {
    const k = this.size, rot = this.rot;
    // how far the horse went since the last frame drives the stride, so the hooves keep pace with the ground
    let step = 0;
    if (this.lastPos) step = Math.hypot(this.pos.x - this.lastPos.x, this.pos.z - this.lastPos.z) + Math.abs(this.yaw - this.lastYaw) * 0.012 * k;
    this.lastPos = this.pos.clone(); this.lastYaw = this.yaw;
    this.speed = dt > 0 ? step / dt : 0; this.time += dt;
    const trot = this.speed > 2.3 * k, stride = (trot ? 2.1 : 1.6) * k, gait = trot ? TROT : WALK;
    const before = this.travel; this.travel += step / stride;
    const bob = Math.sin(this.travel * Math.PI * 4) * (trot ? 0.035 : 0.014) * k * clamp01(this.speed), breathe = Math.sin(this.time * 1.6) * 0.004;
    this.base = new V3(this.pos.x, this.pos.y + bob + breathe, this.pos.z);
    this.bodyRot = rot.mul(Q.euler(Math.sin(this.travel * Math.PI * 4 + 1) * (trot ? 1.6 : 0.8) * clamp01(this.speed), 0, 0));
    const fwd = rot.rot(V3.forward);

    if (!this.feet) this.feet = HIPS.map(h => ({ at: this.ground(h, 0), from: null, u: 1 }));
    for (let i = 0; i < 4; i++) {
      const f = this.feet[i], ph = repeat(this.travel + gait[i], 1), was = repeat(before + gait[i], 1);
      const swinging = ph < SWING && step > 1e-5;
      if (swinging && (f.u >= 1 || was > ph)) { f.from = f.at.clone(); f.u = 0; }
      if (f.u < 1) {
        f.u = swinging ? Math.max(f.u, ph / SWING) : 1;
        // it lands ahead of the hip by half of what the body will travel while it is planted
        const land = this.ground(HIPS[i], 0).add(fwd.mul(stride * ((1 - SWING) * 0.5 + SWING * (1 - f.u))));
        const u = f.u * f.u * (3 - 2 * f.u);
        f.at = V3.lerpU(f.from, land, u); f.at.y = this.pos.y + Math.sin(f.u * Math.PI) * (trot ? 0.2 : 0.12) * k;
        if (f.u >= 1) { f.at.y = this.pos.y; if (this.sound) this.sound(f.at); }
      } else if (Math.hypot(f.at.x - this.ground(HIPS[i], 0).x, f.at.z - this.ground(HIPS[i], 0).z) > 0.75 * k) { f.from = f.at.clone(); f.u = 0.001; }   // left behind by a turn on the spot
    }
    this.write();
  }
  ground(hip, ahead) { const p = this.pos.add(this.rot.rot(new V3(hip.x, 0, hip.z + ahead).mul(this.size))); p.y = this.pos.y; return p; }

  write() {
    const c = this.crowd, row = this.row, k = this.size, R = this.bodyRot, fwd = R.rot(V3.forward);
    c.setSlot(row, BODY, this.base, R, k);
    // neck and head: nod with the stride, and toss now and then
    const nod = Math.sin(this.travel * Math.PI * 4) * 4 * clamp01(this.speed) + Math.sin(this.time * 0.7) * 2 + this.toss * 14;
    const neckRot = R.mul(Q.euler(52 + nod, 0, 0)), neckAt = this.bodyPoint(NECK_AT);
    c.setSlot(row, NECK, neckAt, neckRot, k);
    const headAt = neckAt.add(neckRot.rot(new V3(0, NECK_LEN * k, 0)));
    c.setSlot(row, HEAD, headAt, R.mul(Q.euler(38 - nod * 0.6 - this.toss * 20, Math.sin(this.time * 0.43) * 6, 0)), k);
    c.setSlot(row, TAIL, this.bodyPoint(TAIL_AT), R.mul(Q.euler(-8 - clamp(this.speed, 0, 3) * 6, 0, Math.sin(this.time * 2.1) * 7)), k);
    for (let i = 0; i < 4; i++) {
      const H = this.bodyPoint(HIPS[i]), F = this.feet[i].at, a = UP[i] * k, b = LO[i] * k;
      const d = F.sub(H), dist = clamp(d.magnitude, Math.abs(a - b) + 0.01, (a + b) * 0.999), dir = d.normalized;
      const cosA = clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1);
      const pole = fwd.mul(i < 2 ? 1 : -1); let perp = pole.sub(dir.mul(pole.dot(dir))); perp = perp.sqrMagnitude > 1e-8 ? perp.normalized : fwd;
      const mid = H.add(dir.mul(a * cosA)).add(perp.mul(a * Math.sqrt(Math.max(0, 1 - cosA * cosA)))), end = H.add(dir.mul(dist));
      c.setSlot(row, UPPER + i, H, Q.fromTo(V3.down, mid.sub(H)), k);
      c.setSlot(row, LOWER + i, mid, Q.fromTo(V3.down, end.sub(mid)), k);
    }
    this.toss = Math.max(0, this.toss - 0.03);
  }
  /** Where an enemy's blow lands: the horse's chest, on the side the blow comes from. */
  chest() { return this.bodyPoint(new V3(0, 1.2, 0.78)); }
}
