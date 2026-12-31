// Small vector and quaternion classes with the same meaning as Unity's Vector3, Quaternion and Mathf, so the
// hand-keyed scenes and the motion baker port from the Unity version number for number. No dependencies: the page
// and the offline Node tools both use this file.
//
// Conventions (as in the Unity project): Y up, a heading `yaw` in degrees means forward = (sin yaw, 0, cos yaw).

export const DEG = Math.PI / 180, RAD = 180 / Math.PI;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * clamp01(t);
export const lerpU = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (a === b ? 0 : clamp01((v - a) / (b - a)));
export const smooth = t => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const smoothStep = (a, b, t) => { t = clamp01(t); t = t * t * (3 - 2 * t); return a + (b - a) * t; };
export const repeat = (t, len) => t - Math.floor(t / len) * len;
/** Shortest signed difference between two angles in degrees, -180..180. */
export const deltaAngle = (a, b) => { let d = repeat(b - a, 360); if (d > 180) d -= 360; return d; };
export const lerpAngle = (a, b, t) => a + deltaAngle(a, b) * clamp01(t);
export const moveTowards = (a, b, max) => (Math.abs(b - a) <= max ? b : a + Math.sign(b - a) * max);

export class V3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  static get zero() { return new V3(0, 0, 0); } static get one() { return new V3(1, 1, 1); }
  static get up() { return new V3(0, 1, 0); } static get down() { return new V3(0, -1, 0); }
  static get forward() { return new V3(0, 0, 1); } static get back() { return new V3(0, 0, -1); }
  static get right() { return new V3(1, 0, 0); } static get left() { return new V3(-1, 0, 0); }
  clone() { return new V3(this.x, this.y, this.z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(o) { this.x = o.x; this.y = o.y; this.z = o.z; return this; }
  add(o) { return new V3(this.x + o.x, this.y + o.y, this.z + o.z); }
  sub(o) { return new V3(this.x - o.x, this.y - o.y, this.z - o.z); }
  mul(s) { return new V3(this.x * s, this.y * s, this.z * s); }
  div(s) { return new V3(this.x / s, this.y / s, this.z / s); }
  neg() { return new V3(-this.x, -this.y, -this.z); }
  scale(o) { return new V3(this.x * o.x, this.y * o.y, this.z * o.z); }
  dot(o) { return this.x * o.x + this.y * o.y + this.z * o.z; }
  cross(o) { return new V3(this.y * o.z - this.z * o.y, this.z * o.x - this.x * o.z, this.x * o.y - this.y * o.x); }
  get sqrMagnitude() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  get magnitude() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }
  get normalized() { const m = this.magnitude; return m > 1e-9 ? new V3(this.x / m, this.y / m, this.z / m) : new V3(0, 0, 0); }
  /** The same vector with y set to 0 (or to the given height). */
  flat(y = 0) { return new V3(this.x, y, this.z); }
  static dot(a, b) { return a.dot(b); } static cross(a, b) { return a.cross(b); }
  static distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }
  static lerp(a, b, t) { t = clamp01(t); return new V3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); }
  static lerpU(a, b, t) { return new V3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); }
  static moveTowards(a, b, max) { const d = b.sub(a), m = d.magnitude; return m <= max || m < 1e-9 ? b.clone() : a.add(d.mul(max / m)); }
  /** Angle between two directions in degrees. */
  static angle(a, b) { const d = Math.sqrt(a.sqrMagnitude * b.sqrMagnitude); return d < 1e-15 ? 0 : Math.acos(clamp(a.dot(b) / d, -1, 1)) * RAD; }
  /** forward = (sin yaw, 0, cos yaw), yaw in degrees */
  static heading(yawDeg) { const a = yawDeg * DEG; return new V3(Math.sin(a), 0, Math.cos(a)); }
}
export const v3 = (x, y, z) => new V3(x, y, z);
/** Heading in degrees of a direction on the ground. */
export const yawOf = d => Math.atan2(d.x, d.z) * RAD;

export class Q {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  static get identity() { return new Q(0, 0, 0, 1); }
  clone() { return new Q(this.x, this.y, this.z, this.w); }
  copy(o) { this.x = o.x; this.y = o.y; this.z = o.z; this.w = o.w; return this; }
  /** this * o: apply o first, then this. */
  mul(o) {
    return new Q(
      this.w * o.x + this.x * o.w + this.y * o.z - this.z * o.y, this.w * o.y + this.y * o.w + this.z * o.x - this.x * o.z,
      this.w * o.z + this.z * o.w + this.x * o.y - this.y * o.x, this.w * o.w - this.x * o.x - this.y * o.y - this.z * o.z);
  }
  /** Rotate a vector. */
  rot(v) {
    const { x, y, z, w } = this, tx = 2 * (y * v.z - z * v.y), ty = 2 * (z * v.x - x * v.z), tz = 2 * (x * v.y - y * v.x);
    return new V3(v.x + w * tx + (y * tz - z * ty), v.y + w * ty + (z * tx - x * tz), v.z + w * tz + (x * ty - y * tx));
  }
  get inverse() { return new Q(-this.x, -this.y, -this.z, this.w); }
  get normalized() { const m = Math.hypot(this.x, this.y, this.z, this.w) || 1; return new Q(this.x / m, this.y / m, this.z / m, this.w / m); }
  static angleAxis(deg, axis) { const a = deg * DEG * 0.5, s = Math.sin(a), n = axis.normalized; return new Q(n.x * s, n.y * s, n.z * s, Math.cos(a)); }
  /** Unity's order: turn about Z, then X, then Y (degrees). */
  static euler(x, y, z) { return Q.angleAxis(y, V3.up).mul(Q.angleAxis(x, V3.right)).mul(Q.angleAxis(z, V3.forward)); }
  static yaw(deg) { const a = deg * DEG * 0.5; return new Q(0, Math.sin(a), 0, Math.cos(a)); }
  static fromTo(a, b) {
    const u = a.normalized, v = b.normalized, d = u.dot(v);
    if (d > 0.999999) return new Q(0, 0, 0, 1);
    if (d < -0.999999) { let ax = V3.right.cross(u); if (ax.sqrMagnitude < 1e-6) ax = V3.up.cross(u); return Q.angleAxis(180, ax); }
    const c = u.cross(v); return new Q(c.x, c.y, c.z, 1 + d).normalized;
  }
  /** Rotation whose +Z looks along `forward` with +Y as near `up` as it can be. */
  static look(forward, up = V3.up) {
    const z = forward.normalized; if (z.sqrMagnitude < 1e-12) return Q.identity;
    let x = up.cross(z); if (x.sqrMagnitude < 1e-12) x = (Math.abs(z.y) > 0.9 ? V3.forward : V3.up).cross(z);
    x = x.normalized; const y = z.cross(x);
    return Q.fromBasis(x, y, z);
  }
  static fromBasis(x, y, z) {
    const m00 = x.x, m01 = y.x, m02 = z.x, m10 = x.y, m11 = y.y, m12 = z.y, m20 = x.z, m21 = y.z, m22 = z.z, tr = m00 + m11 + m22;
    let q;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = new Q((m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, 0.25 * s); }
    else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = new Q(0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s); }
    else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = new Q((m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s); }
    else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = new Q((m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s); }
    return q.normalized;
  }
  static slerpU(a, b, t) {
    let bx = b.x, by = b.y, bz = b.z, bw = b.w, d = a.x * bx + a.y * by + a.z * bz + a.w * bw;
    if (d < 0) { d = -d; bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let k0, k1;
    if (d > 0.9995) { k0 = 1 - t; k1 = t; } else { const th = Math.acos(d), s = Math.sin(th); k0 = Math.sin((1 - t) * th) / s; k1 = Math.sin(t * th) / s; }
    return new Q(a.x * k0 + bx * k1, a.y * k0 + by * k1, a.z * k0 + bz * k1, a.w * k0 + bw * k1).normalized;
  }
  static slerp(a, b, t) { return Q.slerpU(a, b, clamp01(t)); }
  /** Angle between two rotations in degrees. */
  static angle(a, b) { const d = Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w)); return d > 0.999999 ? 0 : Math.acos(d) * 2 * RAD; }
}
export const euler = (x, y, z) => Q.euler(x, y, z);
