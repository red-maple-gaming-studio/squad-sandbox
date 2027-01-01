// The plan of the town: an irregular square, streets that wander off it, the canal, the keep, every building
// lot and market stall, the walking graph, and what people must steer around.
//
// All positions are in metres on the ground plane: x and z. A heading `yaw` is in radians and means
// forward = (sin yaw, 0, cos yaw), so `object.rotation.y = yaw` works directly.
import { Rng } from '../core/rng.js';

const DEG = Math.PI / 180;
export const CANAL_HALF = 4.6;
export const WATER_LEVEL = -1.15;
export const BRIDGE_Z = 1.5, BRIDGE_HALF = 2.7, BRIDGE_RISE = 1.05, BRIDGE_REACH = 7;
/** How far the quay's walking line lies from the canal wall. */
export const QUAY_LANE = 3.8;
export const TRADES = ['bread', 'pottery', 'toys', 'cloth', 'fruit', 'tools', 'cheese', 'fish', 'flowers', 'candles', 'spices', 'baskets', 'leather', 'pies'];

// ---------- 2D helpers on [x, z] pairs ----------
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul2 = (a, s) => [a[0] * s, a[1] * s];
const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
const len2 = a => Math.hypot(a[0], a[1]);
const norm2 = a => { const l = len2(a) || 1; return [a[0] / l, a[1] / l]; };
const P = a => ({ x: a[0], z: a[1] });

/** Catmull-Rom curve through the points, sampled about every `step` metres. */
export function smooth(p, step) {
  const o = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(len2(sub2(p2, p1)) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      o.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  o.push(p[p.length - 1]);
  return o;
}

export function distToPolyline(p, line) {
  let best = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1], abx = b[0] - a[0], aby = b[1] - a[1];
    let t = ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / Math.max(1e-6, abx * abx + aby * aby);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = a[0] + abx * t - p[0], dy = a[1] + aby * t - p[1], d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/**
 * One building lot.
 * @typedef {object} House
 * @property {number} x        centre
 * @property {number} z
 * @property {number} yaw      radians; the front door faces this way
 * @property {number} yawDeg   the same in degrees
 * @property {number} w        width along the front, metres
 * @property {number} d        depth, metres
 * @property {number} storeys  1 to 3
 * @property {'home'|'shop'|'smith'|'carpenter'|'potter'|'dyer'|'inn'|'stable'} kind
 * @property {number} seed
 * @property {number} eaves    height of the eaves (set when the house is built)
 * @property {number} ridge    height of the roof ridge (set when the house is built)
 */
class Lot {
  constructor(o) { Object.assign(this, { eaves: 0, ridge: 0 }, o); this.x = this.pos[0]; this.z = this.pos[1]; this.yaw = this.yawDeg * DEG; }
  get forward() { return [Math.sin(this.yaw), Math.cos(this.yaw)]; }
  get right() { return [Math.cos(this.yaw), -Math.sin(this.yaw)]; }
  /** A point given in the house's own frame (x to its right, z out of the front door) as world [x, y, z]. */
  world(x, y, z) { const r = this.right, f = this.forward; return [this.pos[0] + r[0] * x + f[0] * z, y, this.pos[1] + r[1] * x + f[1] * z]; }
}

/**
 * @typedef {object} Spot     a place to stand
 * @property {number} x
 * @property {number} z
 * @property {number} yaw     radians, the way to face
 */

export class TownPlan {
  /** @param {number} seed */
  constructor(seed) {
    const rng = new Rng(seed);
    this._rng = rng;
    /** The seed the town was laid out from. */
    this.seed = seed;
    /** Walkable limits of the map. Anything outside counts as blocked. @type {{minX:number,maxX:number,minZ:number,maxZ:number}} */
    this.bounds = { minX: -170, maxX: 170, minZ: -170, maxZ: 170 };

    // ----- internal layout data ([x, z] pairs), used by the builders -----
    this._square = [[-24, -17], [-26.5, 5], [-20, 19.5], [-5, 23.5], [13, 21], [24.5, 12.5], [27, -6], [18.5, -19], [3, -22.5], [-12, -21]];
    this._streets = [];
    this._canal = [[63, -260], [60, -110], [57, -60], [54.5, -20], [57, 12], [63, 45], [61, 85], [66, 130], [64, 260]];
    this._canalSmooth = smooth(this._canal, 4);
    this._keepCentre = [3, 92]; this._keepSize = [44, 36];
    /** @type {Lot[]} */ this._houses = [];
    this._stalls = [];
    this._nodes = []; this._links = [];
    this._circles = []; this._boxes = []; this._bridges = [BRIDGE_Z];   // where the canal can be crossed

    this._street('Castle Street', 6.5, 4, 21, 8.5, 38, 3.5, 54, 3, 72);
    this._street('Quay Street', 6.5, 25.5, 3, 38, 5.5, 49.5, 2);
    this._street('East Road', 6, 62.5, 1, 78, -2, 104, 4, 150, -2);
    this._street('South Road', 7.5, 10.5, -20, 14, -44, 8.5, -72, 12, -112, 6, -170);
    this._street('West Lane', 5, -25, -5, -44, -8.5, -68, -3, -100, -9);
    this._street('Mill Lane', 4.5, -22, 13.5, -37, 27, -50, 47, -58, 76);
    this._street('Tanners Row', 5, -18, -19, -29, -37, -33, -60, -44, -92);
    // the quay keeps a clear lane between the houses and the cargo standing at the water's edge
    const qx = z => Math.round((this.canalX(z) - CANAL_HALF - QUAY_LANE) * 10) / 10;
    this._street('Quayside', 5, qx(-44), -44, qx(-18), -18, qx(2), 2, qx(22), 22, qx(44), 44);
    // the carters' way from the South Road to the quay
    this._street('Wharf Lane', 5.5, 14, -44, 31, -44.6, qx(-44), -44);
    this._buildLots(rng);
    this._buildGraph();
    this._buildStalls(rng);
    this._publish();
  }

  _street(name, width, ...xy) {
    const pts = []; for (let i = 0; i < xy.length; i += 2) pts.push([xy[i], xy[i + 1]]);
    const s = { name, width, pts, smooth: smooth(pts, 2.5) };
    this._streets.push(s); return s;
  }

  // ---------- geometry queries ----------
  _inSquare(p) {
    const sq = this._square; let inside = false;
    for (let i = 0, j = sq.length - 1; i < sq.length; j = i++)
      if ((sq[i][1] > p[1]) !== (sq[j][1] > p[1]) && p[0] < ((sq[j][0] - sq[i][0]) * (p[1] - sq[i][1])) / (sq[j][1] - sq[i][1]) + sq[i][0]) inside = !inside;
    return inside;
  }
  /** True when the point lies on the market square. */
  inSquare(x, z) { return this._inSquare([x, z]); }
  /** The x of the canal's centre line at a given z. */
  canalX(z) {
    const c = this._canalSmooth;
    for (let i = 0; i + 1 < c.length; i++)
      if (z >= c[i][1] && z <= c[i + 1][1]) { const t = (z - c[i][1]) / Math.max(1e-9, c[i + 1][1] - c[i][1]); return c[i][0] + (c[i + 1][0] - c[i][0]) * t; }
    return c[0][0];
  }
  _inKeep(p, margin) { return Math.abs(p[0] - this._keepCentre[0]) < this._keepSize[0] * 0.5 + margin && Math.abs(p[1] - this._keepCentre[1]) < this._keepSize[1] * 0.5 + margin; }
  /** Height of the ground under a point: 0 everywhere except over the hump of the bridge. */
  groundY(x, z) {
    const bz = this._bridges.find(b => Math.abs(z - b) <= BRIDGE_HALF + 0.5); if (bz === undefined) return 0;
    const cx = this.canalX(bz), u = (x - (cx - BRIDGE_REACH)) / (2 * BRIDGE_REACH);
    return u <= 0 || u >= 1 ? 0 : Math.sin(u * Math.PI) * BRIDGE_RISE + 0.04;
  }

  static _corners(h, grow) {
    const r = mul2(h.right, h.w * 0.5 + grow), f = mul2(h.forward, h.d * 0.5 + grow), p = h.pos;
    return [sub2(sub2(p, r), f), sub2(add2(p, r), f), add2(add2(p, r), f), add2(sub2(p, r), f)];
  }
  static _overlap(a, b, margin) {
    const ca = TownPlan._corners(a, margin), cb = TownPlan._corners(b, 0);
    for (const axis of [a.right, a.forward, b.right, b.forward]) {
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (let i = 0; i < 4; i++) { const pa = dot2(ca[i], axis), pb = dot2(cb[i], axis); a0 = Math.min(a0, pa); a1 = Math.max(a1, pa); b0 = Math.min(b0, pb); b1 = Math.max(b1, pb); }
      if (a1 < b0 || b1 < a0) return false;
    }
    return true;
  }
  _fits(h) {
    const c = TownPlan._corners(h, 0.2);
    c.push(h.pos); for (let i = 0; i < 4; i++) c.push(mul2(add2(c[i], c[(i + 1) % 4]), 0.5));
    for (const p of c) {
      if (this._inSquare(p)) return false;
      if (Math.abs(p[0] - this.canalX(p[1])) < CANAL_HALF + 2.2) return false;
      if (this._inKeep(p, 5)) return false;
      for (const s of this._streets) if (distToPolyline(p, s.smooth) < s.width * 0.5 + 0.2) return false;
    }
    for (const o of this._houses) if (TownPlan._overlap(h, o, 0.35)) return false;
    return true;
  }

  // ---------- lots ----------
  _frontage(a, b, toStreet, rng, setback, shopChance, maxDist) {
    const dir = norm2(sub2(b, a)), len = len2(sub2(b, a)); let t = rng.range(0, 1.5);
    while (t < len) {
      const w = rng.range(6.2, 10.5), d = rng.range(6.5, 9.5);
      const edge = add2(a, mul2(dir, t + w * 0.5));
      if (len2(edge) > maxDist) { t += w; continue; }
      const seed = rng.int(1, 99999), storeys = len2(edge) < 60 ? rng.pick(2, 2, 3, 3) : rng.pick(1, 2, 2);
      const yawDeg = Math.atan2(toStreet[0], toStreet[1]) / DEG + rng.range(-5, 5);
      const pos = sub2(edge, mul2(toStreet, d * 0.5 + setback + rng.range(0, 0.7)));
      const kind = rng.chance(shopChance) ? 'shop' : 'home';
      const h = new Lot({ pos, yawDeg, w, d, storeys, kind, seed });
      if (this._fits(h)) { this._houses.push(h); t += w + rng.range(0.1, 1.6); } else t += 1.2;
    }
  }

  _buildLots(rng) {
    // fixed landmarks first
    const fixed = (x, z, yawDeg, w, d, storeys, kind, seed) => { const h = new Lot({ pos: [x, z], yawDeg, w, d, storeys, kind, seed }); this._houses.push(h); return h; };
    this._inn = fixed(-34.5, 5.5, 97, 16, 10.5, 3, 'inn', 7);
    fixed(21.5, 22.5, 218, 9.5, 8, 2, 'smith', 11);
    fixed(-14.5, -28.6, 20, 9, 7.5, 2, 'carpenter', 13);
    fixed(27, -15.5, 300, 8.5, 7.5, 2, 'potter', 17);
    fixed(39.4, -27, 85, 9, 7.5, 2, 'dyer', 19);
    fixed(-37.5, -14.2, 8, 9, 6.5, 1, 'stable', 23);

    // a ring of houses round the square, fronts facing in
    const sq = this._square;
    for (let i = 0; i < sq.length; i++) {
      const a = sq[i], b = sq[(i + 1) % sq.length], e = sub2(b, a);
      let n = norm2([-e[1], e[0]]); if (dot2(n, sub2([0, 0], a)) < 0) n = mul2(n, -1);
      this._frontage(a, b, n, rng, 0.2, 0.55, 999);
    }
    // both sides of every street
    for (const s of this._streets) {
      if (s.name === 'Quayside') continue;
      for (let i = 0; i + 1 < s.pts.length; i++) {
        const a = s.pts[i], b = s.pts[i + 1], d = norm2(sub2(b, a)), n = [-d[1], d[0]], half = s.width * 0.5 + 0.3;
        this._frontage(add2(a, mul2(n, half)), add2(b, mul2(n, half)), mul2(n, -1), rng, 0.1, 0.3, 135);
        this._frontage(sub2(b, mul2(n, half)), sub2(a, mul2(n, half)), n, rng, 0.1, 0.3, 135);
      }
    }
    // a second row where the first leaves room, to fill the blocks
    const first = this._houses.length;
    for (let i = 6; i < first; i++) {
      const h = this._houses[i];
      if (len2(h.pos) > 95 || !rng.chance(0.6)) continue;
      const w = rng.range(6, 9), d = rng.range(6, 8), seed = rng.int(1, 99999), storeys = rng.pick(1, 2, 2), yawDeg = h.yawDeg + 180 + rng.range(-12, 12);
      const pos = add2(sub2(h.pos, mul2(h.forward, h.d * 0.5 + d * 0.5 + rng.range(5, 9))), mul2(h.right, rng.range(-2, 2)));
      const back = new Lot({ pos, yawDeg, w, d, storeys, kind: 'home', seed });
      if (this._fits(back)) this._houses.push(back);
    }
  }

  // ---------- market ----------
  _buildStalls(rng) {
    // loose arcs round the middle of the square, every counter facing the open centre
    const angles = [12, 38, 64, 96, 124, 152, 196, 222, 248, 276, 304, 332, 174, 350];
    const radii = [16.5, 15.5, 15, 15.5, 15, 15.5, 16.5, 15.2, 15.6, 15.2, 15.6, 16.2, 17.5, 18.5];
    for (let i = 0; i < angles.length; i++) {
      const a0 = (angles[i] + rng.range(-3, 3)) * DEG, r = radii[i] + rng.range(-0.6, 0.6);
      // keep clear of the street mouths, of the ways from the streets into the middle, and of the other stalls
      const at = a => {
        let q = [Math.sin(a) * r * 1.12, Math.cos(a) * r * 0.92];
        for (const s of this._streets) if (distToPolyline(q, s.smooth) < s.width * 0.5 + 2.2) { q = mul2(q, 0.86); break; }
        return q;
      };
      const ok = (q, gap) => this._mouthLinks.every(l => distToPolyline(q, l) > 3.1) && this._stalls.every(o => len2(sub2(o.pos, q)) > gap) && len2(sub2(q, [12.5, 13.2])) > 4.4 && len2(q) > 9.5 && !(q[0] < -17.5 && q[1] > -14 && q[1] < 13.5);
      let p = at(a0), found = false;
      for (const gap of [6.2, 5.4, 4.8]) {
        for (let k = 0; k <= 30 && !found; k++) for (const sc of [1, 0.86]) { const q = mul2(at(a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3 * DEG), sc); if (ok(q, gap)) { p = q; found = true; break; } }
        if (found) break;
      }
      const yawDeg = Math.atan2(-p[0], -p[1]) / DEG + rng.range(-9, 9), yaw = yawDeg * DEG;
      const f = [Math.sin(yaw), Math.cos(yaw)], rt = [f[1], -f[0]];
      const k = add2(sub2(p, mul2(f, 1.25)), mul2(rt, rng.range(-0.5, 0.5)));
      const customers = [];
      for (let c = 0; c < 3; c++) customers.push(add2(add2(p, mul2(f, rng.range(1.55, 1.9))), mul2(rt, (c - 1) * 0.95 + rng.range(-0.15, 0.15))));
      const cw = 2.7 + (i % 3) * 0.25;
      this._stalls.push({ pos: p, trade: i, yawDeg, keeper: k, customers, counterWidth: cw });
      // the counter and its posts are solid; the keeper is only something to walk round
      const mid = add2(p, mul2(f, 0.2));
      this.addBox(mid[0], mid[1], yawDeg, cw * 0.5 + 0.2, 0.75, 'stall');
      this.addCircle(k[0], k[1], 0.5, 'keeper', false);
    }
  }

  // ---------- obstacles ----------
  /** Add a round obstacle. Solid ones block `blocked()`; the others are only places people stand. */
  addCircle(x, z, r, kind = 'prop', solid = true) { this._circles.push({ x, z, r, kind, solid }); }
  /** Add a solid box: centre, heading in degrees, half width (across) and half depth (along the heading). */
  addBox(x, z, yawDeg, hw, hd, kind = 'wall') { this._boxes.push({ x, z, yaw: yawDeg * DEG, hw, hd, kind }); }

  // ---------- walking graph ----------
  _node(p) { this._nodes.push(p); this._links.push([]); return this._nodes.length - 1; }
  _link(a, b) { if (a === b || this._links[a].includes(b)) return; this._links[a].push(b); this._links[b].push(a); }
  _findNode(p) { let best = 0, bd = Infinity; this._nodes.forEach((n, i) => { const d = (n[0] - p[0]) ** 2 + (n[1] - p[1]) ** 2; if (d < bd) { bd = d; best = i; } }); return best; }

  _buildGraph() {
    this._ringNodes = []; this._exitNodes = []; this._quayNodes = []; this._exitStreets = []; this._mouthLinks = [];
    const ring = 14;
    for (let i = 0; i < ring; i++) { const a = (i * Math.PI * 2) / ring; this._ringNodes.push(this._node([Math.sin(a) * 11.6, Math.cos(a) * 10.4])); }
    for (let i = 0; i < ring; i++) this._link(this._ringNodes[i], this._ringNodes[(i + 1) % ring]);
    for (const s of this._streets) {
      let prev = -1;
      for (let i = 0; i < s.pts.length; i++) {
        // Wharf Lane runs between two nodes that exist already: the South Road's corner and the foot of the quay
        const joins = s.name === 'Wharf Lane' && (i === 0 || i === s.pts.length - 1);
        const n = joins ? this._findNode(s.pts[i]) : this._node(s.pts[i]);
        if (prev >= 0) this._link(prev, n);
        else if (s.name !== 'East Road' && s.name !== 'Quayside' && s.name !== 'Wharf Lane') {
          // join the street mouth to the nearest point of the ring
          let best = this._ringNodes[0];
          for (const r of this._ringNodes) if (len2(sub2(this._nodes[r], s.pts[i])) < len2(sub2(this._nodes[best], s.pts[i]))) best = r;
          this._link(best, n); this._mouthLinks.push([this._nodes[best], s.pts[i]]);
        }
        prev = n;
        if (s.name === 'Quayside') this._quayNodes.push(n);
      }
      if (!['Quay Street', 'Quayside', 'Castle Street', 'Wharf Lane'].includes(s.name)) { this._exitNodes.push(prev); this._exitStreets.push(s); }
    }
    // the bridge joins Quay Street to the East Road, and the quay meets Quay Street at the bridge foot
    const quayEnd = this._findNode([49.5, 2]), eastStart = this._findNode([62.5, 1]);
    this._link(quayEnd, eastStart);
    this._link(quayEnd, this._quayNodes[2]);
    this._link(this._findNode([38, 5.5]), this._quayNodes[2]);
  }

  /** Index of the graph node nearest to a point. */
  findNode(x, z) { return this._findNode([x, z]); }

  /** Shortest route over the walking graph between two node indices, as a list of node indices. */
  pathNodes(from, to) {
    const n = this._nodes.length, dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
    dist[from] = 0;
    for (let iter = 0; iter < n; iter++) {
      let u = -1; for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || u === to) break;
      done[u] = true;
      for (const v of this._links[u]) { const nd = dist[u] + len2(sub2(this._nodes[u], this._nodes[v])); if (nd < dist[v]) { dist[v] = nd; prev[v] = u; } }
    }
    if (from !== to && prev[to] < 0) return [];
    const path = [];
    for (let k = to; k >= 0; k = prev[k]) { path.push(k); if (k === from) break; }
    return path.reverse();
  }

  /**
   * A walking route between two places. Each end may be a node index or a point {x, z}; a point is joined to
   * its nearest node. Returns the way-points [{x, z, node}], ending at `to` itself when `to` is a point
   * (node is -1 for that last one). Empty when there is no route.
   * @param {number|{x:number,z:number}} from
   * @param {number|{x:number,z:number}} to
   * @returns {{x:number,z:number,node:number}[]}
   */
  findPath(from, to) {
    const a = typeof from === 'number' ? from : this.findNode(from.x, from.z), b = typeof to === 'number' ? to : this.findNode(to.x, to.z);
    const ids = this.pathNodes(a, b); if (!ids.length) return [];
    const out = ids.map(i => ({ x: this._nodes[i][0], z: this._nodes[i][1], node: i }));
    if (typeof to !== 'number') out.push({ x: to.x, z: to.z, node: -1 });
    return out;
  }

  // ---------- collision ----------
  /**
   * Bake the obstacles into a grid of clearances (distance to the nearest solid thing). Called once by
   * buildWorld after every builder has added its obstacles.
   */
  bakeCollision() {
    const cell = 0.5, min = -174, size = Math.round(348 / cell) + 1, MAXC = 3, g = new Float32Array(size * size).fill(MAXC);
    this._grid = { cell, min, size, data: g, max: MAXC };
    const stamp = (x0, x1, z0, z1, sdf) => {
      const i0 = Math.max(0, Math.floor((x0 - MAXC - min) / cell)), i1 = Math.min(size - 1, Math.ceil((x1 + MAXC - min) / cell));
      const j0 = Math.max(0, Math.floor((z0 - MAXC - min) / cell)), j1 = Math.min(size - 1, Math.ceil((z1 + MAXC - min) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = sdf(min + i * cell, min + j * cell), k = j * size + i; if (d < g[k]) g[k] = d; }
    };
    for (const c of this._circles) if (c.solid) stamp(c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r, (x, z) => Math.hypot(x - c.x, z - c.z) - c.r);
    for (const b of this._boxes) {
      const s = Math.sin(b.yaw), c = Math.cos(b.yaw), ext = Math.hypot(b.hw, b.hd);
      stamp(b.x - ext, b.x + ext, b.z - ext, b.z + ext, (x, z) => {
        const rx = x - b.x, rz = z - b.z, qx = Math.abs(rx * c - rz * s) - b.hw, qz = Math.abs(rx * s + rz * c) - b.hd;
        return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
      });
    }
    // the canal: water and its coping, except where the bridge crosses
    const edge = CANAL_HALF + 0.5;
    for (let j = 0; j < size; j++) {
      const z = min + j * cell, cx = this.canalX(z), bz = this._bridges.reduce((a, b) => (Math.abs(z - b) < Math.abs(z - a) ? b : a)), bx = this.canalX(bz), onBridge = Math.abs(z - bz) < BRIDGE_HALF;
      const i0 = Math.max(0, Math.floor((cx - edge - MAXC - min) / cell)), i1 = Math.min(size - 1, Math.ceil((cx + edge + MAXC - min) / cell));
      for (let i = i0; i <= i1; i++) {
        const x = min + i * cell; let d = Math.abs(x - cx) - edge;
        if (onBridge && Math.abs(x - bx) < BRIDGE_REACH + 1) continue;
        // near the bridge the bank ends at the parapet, so do not let the water reach round it
        if (Math.abs(z - bz) < BRIDGE_HALF + MAXC && d < 0) d = Math.max(d, -(Math.abs(z - bz) - BRIDGE_HALF));
        const k = j * size + i; if (d < g[k]) g[k] = d;
      }
    }
  }

  /**
   * Distance in metres from a point to the nearest solid thing (building, wall, stall, canal water, big prop),
   * negative inside one. Capped at 3.
   */
  clearance(x, z) {
    const g = this._grid; if (!g) return 3;
    const fx = (x - g.min) / g.cell, fz = (z - g.min) / g.cell;
    if (fx < 0 || fz < 0 || fx >= g.size - 1 || fz >= g.size - 1) return -1;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * g.size + i, d = g.data;
    return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + g.size] * (1 - u) + d[k + g.size + 1] * u) * v;
  }

  /**
   * True when a circle of the given radius would touch a building, the keep's walls, a market stall, the canal
   * water or a big prop, or would leave the map. People, the duel and other moving things are not included.
   * @param {number} x
   * @param {number} z
   * @param {number} [radius]  up to about 2.5 m
   */
  blocked(x, z, radius = 0.3) {
    const b = this.bounds;
    if (x - radius < b.minX || x + radius > b.maxX || z - radius < b.minZ || z + radius > b.maxZ) return true;
    return this.clearance(x, z) < radius;
  }

  /**
   * Push a circle out of whatever it overlaps (for the walk-about figure and for anyone nudged into a wall).
   * @returns {{x:number, z:number}} the nearest free position
   */
  constrain(x, z, radius = 0.3) {
    const b = this.bounds, e = 0.25;
    for (let it = 0; it < 6; it++) {
      const c = this.clearance(x, z); if (c >= radius) break;
      let gx = this.clearance(x + e, z) - this.clearance(x - e, z), gz = this.clearance(x, z + e) - this.clearance(x, z - e);
      const l = Math.hypot(gx, gz); if (l < 1e-5) break;
      const step = Math.min(radius - c + 0.01, 0.6); x += (gx / l) * step; z += (gz / l) * step;
    }
    return { x: Math.min(b.maxX - radius, Math.max(b.minX + radius, x)), z: Math.min(b.maxZ - radius, Math.max(b.minZ + radius, z)) };
  }

  // ---------- the public, documented view of the plan ----------
  _publish() {
    const sq = this._square, kc = this._keepCentre, ks = this._keepSize, bx = this.canalX(BRIDGE_Z);

    /** The market square: its middle, a rough radius, and its outline. @type {{centre:{x:number,z:number}, radius:number, polygon:{x:number,z:number}[]}} */
    this.square = { centre: { x: 0, z: 0 }, radius: 21, polygon: sq.map(P) };

    /** Where the duel is fought: the middle of the sawdust ring. `radius` is the ring the fighters keep to (people walking by
     *  stay out of it); onlookers stand at about `ringRadius`. @type {{x:number,z:number,radius:number,ringRadius:number}} */
    this.duelSpot = { x: 0, z: 0, radius: 4.7, ringRadius: 6.1 };

    /** Streets. `points` are the surveyed corners (also graph nodes), `line` the smoothed centre line. @type {{name:string,width:number,points:{x:number,z:number}[],line:{x:number,z:number}[]}[]} */
    this.streets = this._streets.map(s => ({ name: s.name, width: s.width, points: s.pts.map(P), line: s.smooth.map(P) }));

    /** The canal: smoothed centre line (running from -z to +z), widths and water height. Use `canalX(z)` for its centre at any z.
     *  @type {{centre:{x:number,z:number}[], halfWidth:number, width:number, waterLevel:number}} */
    this.canal = { centre: this._canalSmooth.map(P), halfWidth: CANAL_HALF, width: CANAL_HALF * 2, waterLevel: WATER_LEVEL };

    /** The stone bridge. It runs along x, centred on (x, z); the deck is `halfWidth` wide each side and humps up by `rise`
     *  (see `groundY`). `west` and `east` are its two ends. @type {{x:number,z:number,halfWidth:number,halfLength:number,rise:number,west:{x:number,z:number},east:{x:number,z:number}}} */
    this.bridge = { x: bx, z: BRIDGE_Z, halfWidth: BRIDGE_HALF - 0.4, halfLength: BRIDGE_REACH, rise: BRIDGE_RISE, west: { x: bx - BRIDGE_REACH, z: BRIDGE_Z }, east: { x: bx + BRIDGE_REACH, z: BRIDGE_Z } };

    /** The quay on the west bank: the line people walk, its graph nodes, and the crane. @type {{line:{x:number,z:number}[], nodes:number[], crane:{x:number,z:number}}} */
    this.quay = { line: this._streets.find(s => s.name === 'Quayside').smooth.map(P), nodes: this._quayNodes.slice(), crane: { x: this.canalX(11) - CANAL_HALF - 1.4, z: 11 } };

    /** The keep: centre and size of the curtain wall, the gate in its south wall (people pass through it heading +z),
     *  where the two gate guards stand, and the donjon. @type {{centre:{x:number,z:number}, size:{x:number,z:number}, gate:{x:number,z:number,yaw:number,halfWidth:number}, guardPosts:Spot[], donjon:{x:number,z:number,height:number}}} */
    this.keep = {
      centre: P(kc), size: P(ks), gate: { x: kc[0], z: kc[1] - ks[1] * 0.5, yaw: 0, halfWidth: 2.1 },
      guardPosts: [-1, 1].map(s => ({ x: kc[0] + s * 4.4, z: kc[1] - ks[1] * 0.5 - 4.6, yaw: (180 - s * 12) * DEG })),
      donjon: { x: kc[0] + 2, z: kc[1] + ks[1] * 0.5 - 12, height: 21 },
    };

    /** Every building. @type {House[]} */
    this.houses = this._houses;

    // the supper table beside the inn
    const sy = 96, sc = [-22.4, 10.2], rs = Math.sin(sy * DEG), rc = Math.cos(sy * DEG);
    const roles = ['storyteller', 'smith', 'youth', 'man in a cap'], px = [-0.36, 0.36, 0.36, -0.36], pz = [-0.62, -0.62, 0.62, 0.62];
    const tables = [[-23.2, 2.6], [-22.2, -11.4]], sits = [[[-0.68, -0.45, 92], [0.68, 0.3, 272], [0.68, -0.5, 272]], [[-0.68, 0.2, 92], [0.68, 0.1, 272]]];
    /**
     * The inn. `table` is the supper table (centre, heading of its long axis' normal, height of the top); `seats` are its four
     * stools in the order storyteller, smith, youth, man in a cap, each facing the table. `seatHeight` is the top of a stool.
     * `tables` are the inn's two other outdoor tables with the places regulars sit on their benches (bench top 0.51 m).
     * `door` is just outside the front door.
     * @type {{house:House, door:Spot, table:{x:number,z:number,yaw:number,height:number,length:number,width:number}, seats:(Spot & {role:string})[], seatHeight:number,
     *         tables:{x:number,z:number,yaw:number,height:number,seats:Spot[]}[]}}
     */
    this.inn = {
      house: this._inn,
      door: (() => { const p = this._inn.world(0, 0, this._inn.d * 0.5 + 2.6); return { x: p[0], z: p[2], yaw: this._inn.yaw }; })(),
      table: { x: sc[0], z: sc[1], yaw: sy * DEG, height: 0.74, length: 1.5, width: 0.66 },
      seats: roles.map((role, i) => ({ role, x: sc[0] + rc * px[i] + rs * pz[i], z: sc[1] - rs * px[i] + rc * pz[i], yaw: (sy + (pz[i] < 0 ? 0 : 180)) * DEG })),
      seatHeight: 0.47,
      tables: tables.map((t, k) => ({ x: t[0], z: t[1], yaw: 92 * DEG, height: 0.81, seats: sits[k].map(s => ({ x: t[0] + s[0], z: t[1] + s[1], yaw: s[2] * DEG })) })),
    };

    /**
     * The market stalls, one per trade. (x, z, yaw) is the middle of the counter and the way it faces (towards customers).
     * `keeper` stands behind it facing out; `browse` are three places in front, facing the goods. `counterHeight` is the top
     * of the counter, `width` its length.
     * @type {{id:number, trade:string, x:number, z:number, yaw:number, width:number, counterHeight:number, keeper:Spot, browse:Spot[]}[]}
     */
    this.stalls = this._stalls.map((s, i) => ({
      id: i, trade: TRADES[s.trade], x: s.pos[0], z: s.pos[1], yaw: s.yawDeg * DEG, width: s.counterWidth, counterHeight: 0.96,
      keeper: { x: s.keeper[0], z: s.keeper[1], yaw: s.yawDeg * DEG },
      browse: s.customers.map(c => ({ x: c[0], z: c[1], yaw: (s.yawDeg + 180) * DEG })),
    }));

    /**
     * The open workshops and the stable. `work` is where the tradesman stands (y is the workshop floor, 0.2 m above the street)
     * and the way he faces: the smith at the anvil, the carpenter at the saw-horses, the potter at the wheel, the dyer at the vats.
     * @type {{kind:'smith'|'carpenter'|'potter'|'dyer'|'stable', work:{x:number,y:number,z:number,yaw:number}, house:House}[]}
     */
    this.workshops = [];
    const work = { smith: [-0.15, -1.6, 90, 0.2], carpenter: [0.4, -1.65, 0, 0.2], potter: [0.75, -1.5, -90, 0.2], dyer: [-0.1, -0.3, 180, 0.2], stable: [-2.2, 0.9, 200, 0] };
    for (const h of this._houses) {
      const k = work[h.kind]; if (!k) continue;
      const p = h.world(k[0], k[3], h.d * 0.5 + k[1]);
      this.workshops.push({ kind: h.kind, work: { x: p[0], y: p[1], z: p[2], yaw: (h.yawDeg + k[2]) * DEG }, house: h });
    }

    /** Other people with a job and a fixed place to do it. @type {(Spot & {kind:string})[]} */
    this.workSpots = [
      { kind: 'sweeper', x: -26.5, z: -3.2, yaw: 60 * DEG }, { kind: 'woodcutter', x: -47.25, z: 12.5, yaw: 90 * DEG },
      { kind: 'water carrier', x: 11.2, z: 11.6, yaw: 40 * DEG }, { kind: 'quay porter', x: this.canalX(-6.5) - CANAL_HALF - 2.4, z: -6.5, yaw: 80 * DEG },
      { kind: 'boatman', x: this.canalX(17.5) - CANAL_HALF - 1.2, z: 17.5, yaw: 100 * DEG },
    ];

    /** Places where two or three people stop to talk; `yaw` is the axis they stand along. @type {Spot[]} */
    this.chatSpots = [[10.2, 11.6, 60], [-9.5, -10.5, 10], [-14.5, 9.5, 130], [4.5, 30, 80], [37, 6.5, 20], [11.5, -33, 110], [this.canalX(15) - CANAL_HALF - 4.2, 15, 170], [-35, -6.5, 95], [-30, 21, 40], [this.canalX(-14) - CANAL_HALF - 4.4, -14, 5], [-23.5, -27.5, 60], [4.5, 60, 100]]
      .map(c => ({ x: c[0], z: c[1], yaw: c[2] * DEG }));

    /** Walking graph: node positions. The first 14 are a ring round the duel in the square; the rest follow the streets. @type {{x:number,z:number}[]} */
    this.nodes = this._nodes.map(P);
    /** Walking graph: undirected edges as pairs of node indices. @type {[number, number][]} */
    this.edges = [];
    this._links.forEach((l, a) => l.forEach(b => { if (a < b) this.edges.push([a, b]); }));
    /** Walking graph: for each node, the indices of its neighbours. @type {number[][]} */
    this.links = this._links;
    /** Nodes of the ring round the middle of the square. @type {number[]} */
    this.ringNodes = this._ringNodes;
    /** Nodes at the far ends of the five roads out of town. @type {number[]} */
    this.exitNodes = this._exitNodes;
    /** Nodes along the quay. @type {number[]} */
    this.quayNodes = this._quayNodes;
    /** Where people enter and leave: the far end of each road, with the heading that walks into town. @type {{x:number,z:number,yaw:number,node:number,street:string}[]} */
    this.spawnPoints = this._exitNodes.map((n, i) => {
      const s = this._exitStreets[i].pts, a = s[s.length - 1], b = s[s.length - 2];
      return { x: a[0], z: a[1], yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), node: n, street: this._exitStreets[i].name };
    });

    /**
     * What `blocked()` is made from, plus the soft spots people merely walk round.
     * circles: {x, z, r, kind, solid}; boxes: {x, z, yaw, hw (half width across), hd (half depth along yaw), kind}.
     * Kinds: house, stall, wall, tower, parapet, prop, lamp, tree, table, well, keeper (soft), duel (soft).
     * The canal is not listed: it is `|x - canalX(z)| < canal.halfWidth + 0.5` except on the bridge.
     * @type {{circles:{x:number,z:number,r:number,kind:string,solid:boolean}[], boxes:{x:number,z:number,yaw:number,hw:number,hd:number,kind:string}[]}}
     */
    this.obstacles = { circles: this._circles, boxes: this._boxes };
    for (const h of this._houses) this.addBox(h.pos[0], h.pos[1], h.yawDeg, h.w * 0.5 + 0.1, h.d * 0.5 + 0.1, 'house');
    this.addCircle(0, 0, 4.7, 'duel', false);

    // the caravan: in by the South Road, along the quay, out over the bridge
    const ql = z => { const q = this._streets.find(t => t.name === 'Quayside').smooth; for (let i = 0; i + 1 < q.length; i++) if (z >= q[i][1] && z <= q[i + 1][1]) return q[i][0] + (q[i + 1][0] - q[i][0]) * (z - q[i][1]) / (q[i + 1][1] - q[i][1]); return q[0][0]; };
    const raw = [[6, -168], [12, -112], [8.5, -72], [13.6, -47], [20, -44.4], [31, -44.6], [ql(-44) - 3, -44.3], [ql(-39), -39], [ql(-30), -30], [ql(-18), -18], [ql(-8), -8], [ql(-3) + 0.6, -3], [bx - 5.6, 1.4], [bx, 1.6], [bx + 7, 1.2], [78, -2], [104, 4], [150, -2], [176, -3]];
    const route = smooth(raw, 1.5); let total = 0, haltAt = 0, haltI = 0, best = Infinity; const cum = [0];
    for (let i = 1; i < route.length; i++) { total += len2(sub2(route[i], route[i - 1])); cum.push(total); }
    route.forEach((p, i) => { const d = (p[0] - ql(-12)) ** 2 + (p[1] + 12) ** 2; if (d < best) { best = d; haltAt = cum[i]; haltI = i; } });
    /**
     * The caravan's road, sampled about every 1.5 m: in by the South Road, onto the quay, out over the bridge and the East Road.
     * It halts with its lead animal at `halt` (index `haltIndex`, `haltDistance` metres along; `distances[i]` is the distance to
     * point i and `length` the whole way).
     * @type {{route:{x:number,z:number}[], distances:number[], length:number, halt:{x:number,z:number}, haltIndex:number, haltDistance:number}}
     */
    this.caravan = { route: route.map(P), distances: cum, length: total, halt: P(route[haltI]), haltIndex: haltI, haltDistance: haltAt };

    /**
     * The five clan pikemen's beats. Each walks from point to point and back, pausing at each; a beat of one point is a post.
     * `yaw` is the heading to start with, `height` the height of the painted figure.
     * @type {{clan:'ly'|'red'|'frost'|'jade'|'black', yaw:number, height:number, points:{x:number,z:number}[]}[]}
     */
    this.guardBeats = [
      { clan: 'ly', height: 2.12, yaw: 200 * DEG, points: [[-6.5, -11], [-11.5, 3.5], [-7.5, 10.5]].map(P) },
      { clan: 'red', height: 2.1, yaw: 180 * DEG, points: [[4.5, 26], [4.5, 62]].map(P) },
      { clan: 'frost', height: 2.1, yaw: 250 * DEG, points: [[46.8, 4.6], [38.5, 7.2]].map(P) },
      { clan: 'jade', height: 2.1, yaw: 0, points: [[12.6, -28], [10.2, -64]].map(P) },
      { clan: 'black', height: 2.16, yaw: 180 * DEG, points: [[ql(-38) - 0.6, -38], [ql(-22) - 0.6, -22]].map(P) },
    ];

    /** Small creatures' homes: the cat on the quay, the pigeons' patch in the square, and where birds wheel. @type {{cat:{x:number,y:number,z:number,yaw:number}, pigeons:{x:number,z:number,radius:number}, birds:{x:number,z:number,radius:number}[]}} */
    this.ambient = { cat: { x: this.canalX(-9.5) - CANAL_HALF - 0.9, y: 0.05, z: -9.5, yaw: 80 * DEG }, pigeons: { x: -13, z: 14.5, radius: 2.2 }, birds: [{ x: kc[0], z: kc[1], radius: 20 }, { x: 0, z: 0, radius: 30 }] };

    /** Things worth a glance or a closer look (filled in as the town is built): stall goods, signs, the forge, the well, the
     *  duel, the keep gate, banners, the crane, boats... @type {{x:number,y:number,z:number,kind:string}[]} */
    this.pointsOfInterest = [];
  }
}
