// Rig (bones and their rest pose), Pose (a solved body) and mocap clips. Ported from the Unity version's Rig.cs and
// MocapClip.cs. No dependencies beyond umath.js, so the offline motion baker (Node) uses this same file.
import { V3, Q, clamp, clamp01 } from '../core/umath.js';

/** The bones the motion capture drives, in the order the baked clips store them. */
export const ANIM_BONES = [
  'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head',
  'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l',
  'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
  'thigh_l', 'calf_l', 'foot_l', 'ball_l',
  'thigh_r', 'calf_r', 'foot_r', 'ball_r',
];

export class Rig {
  /** @param {{names: string[], parents: number[], restPos: V3[], restRot: Q[]}} a bones in depth-first order; the root's rest is in model space */
  constructor(a) {
    this.names = a.names; this.count = a.names.length; this.parent = a.parents; this.restPos = a.restPos; this.restRot = a.restRot;
    const n = this.count;
    this.restWorldPos = new Array(n); this.restWorldRot = new Array(n); this.subtreeEnd = new Array(n).fill(0); this.index = {};
    for (let i = 0; i < n; i++) {
      this.index[a.names[i]] = i;
      const p = this.parent[i];
      if (p < 0) { this.restWorldPos[i] = this.restPos[i].clone(); this.restWorldRot[i] = this.restRot[i].clone(); }
      else { this.restWorldRot[i] = this.restWorldRot[p].mul(this.restRot[i]); this.restWorldPos[i] = this.restWorldPos[p].add(this.restWorldRot[p].rot(this.restPos[i])); }
    }
    for (let i = n - 1; i >= 0; i--) {
      if (this.subtreeEnd[i] < i + 1) this.subtreeEnd[i] = i + 1;
      const p = this.parent[i];
      if (p >= 0 && this.subtreeEnd[p] < this.subtreeEnd[i]) this.subtreeEnd[p] = this.subtreeEnd[i];
    }
    this.animBones = ANIM_BONES.map(b => this.index[b]);
    this.isAnim = new Array(n).fill(-1); this.animBones.forEach((b, k) => { this.isAnim[b] = k; });
    const ab = this.animBones;
    [this.pelvis, this.spine1, this.spine2, this.spine3, this.neck, this.head, this.clavL, this.upArmL, this.loArmL, this.handL,
      this.clavR, this.upArmR, this.loArmR, this.handR, this.thighL, this.calfL, this.footL, this.ballL, this.thighR, this.calfR, this.footR, this.ballR] = ab;
    const W = this.restWorldPos;
    this.thighLen = V3.distance(W[this.thighL], W[this.calfL]); this.calfLen = V3.distance(W[this.calfL], W[this.footL]);
    this.upArmLen = V3.distance(W[this.upArmL], W[this.loArmL]); this.loArmLen = V3.distance(W[this.loArmL], W[this.handL]);
    this.ankleHeight = W[this.footL].y; this.hipHeight = W[this.pelvis].y;

    // skinning: inverse of each bone's rest world transform, as rotation rows and a translation
    this.bindRot = this.restWorldRot.map(q => q.inverse); this.bindPos = this.restWorldPos.map((p, i) => this.bindRot[i].rot(p).neg());

    // finger joints per hand (0 = left, 1 = right) and the local axis that curls them
    this.fingerBones = [[], []]; this.fingerAxis = [[], []]; this.fingerIsThumb = [[], []];
    for (let side = 0; side < 2; side++) {
      const hand = side === 0 ? this.handL : this.handR, outward = side === 0 ? -1 : 1;
      for (let i = hand + 1; i < this.subtreeEnd[hand]; i++) {
        const name = a.names[i];
        if (name.includes('leaf')) continue;
        const thumb = name.startsWith('thumb'), dir = this.restWorldRot[i].rot(V3.up);
        const toward = thumb ? new V3(outward * 0.8, -0.6, -0.2) : V3.down;
        const axisWorld = dir.cross(toward).normalized;
        this.fingerBones[side].push(i); this.fingerAxis[side].push(this.restWorldRot[i].inverse.rot(axisWorld)); this.fingerIsThumb[side].push(thumb);
      }
    }
  }
}

/** A full-body pose: local rotations, the pelvis offset, and solved world transforms. */
export class Pose {
  constructor(rig) {
    this.rig = rig; const n = rig.count;
    this.hips = new V3(); this.scale = 1;
    this.local = Array.from({ length: n }, () => new Q()); this.wpos = Array.from({ length: n }, () => new V3()); this.wrot = Array.from({ length: n }, () => new Q());
    this.reset();
  }
  reset() { const r = this.rig; for (let i = 0; i < r.count; i++) this.local[i].copy(r.restRot[i]); this.hips.copy(r.restWorldPos[r.pelvis]); }
  copyFrom(o) { for (let i = 0; i < this.local.length; i++) this.local[i].copy(o.local[i]); this.hips.copy(o.hips); }
  /** Blend the animated bones of this pose towards another. */
  blendTo(o, w) {
    if (w <= 0) return;
    this.hips.copy(V3.lerp(this.hips, o.hips, w));
    for (const b of this.rig.animBones) this.local[b].copy(Q.slerp(this.local[b], o.local[b], w));
  }
  /** Forward kinematics from a character root: position, rotation and uniform scale. */
  solveWorld(rootPos, rootRot, s = 1) {
    this.scale = s;
    const r = this.rig, par = r.parent, rp = r.restPos, L = this.local, WP = this.wpos, WR = this.wrot, pelvis = r.pelvis;
    WR[0].copy(rootRot.mul(L[0])); WP[0].copy(rootPos.add(rootRot.rot(rp[0].mul(s))));
    for (let i = 1; i < L.length; i++) {
      const p = par[i], a = WR[p], b = L[i], o = WR[i];
      // o = a * b, in place
      const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y = a.w * b.y + a.y * b.w + a.z * b.x - a.x * b.z, z = a.w * b.z + a.z * b.w + a.x * b.y - a.y * b.x, w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
      o.x = x; o.y = y; o.z = z; o.w = w;
      if (i === pelvis) { WP[i].copy(rootPos.add(rootRot.rot(this.hips.mul(s)))); continue; }   // the pelvis offset is authored in character space
      // wpos = wpos[p] + wrot[p] * (restPos * s), in place
      const vx = rp[i].x * s, vy = rp[i].y * s, vz = rp[i].z * s, tx = 2 * (a.y * vz - a.z * vy), ty = 2 * (a.z * vx - a.x * vz), tz = 2 * (a.x * vy - a.y * vx), q = WP[p], d = WP[i];
      d.x = q.x + vx + a.w * tx + (a.y * tz - a.z * ty); d.y = q.y + vy + a.w * ty + (a.z * tx - a.x * tz); d.z = q.z + vz + a.w * tz + (a.x * ty - a.y * tx);
    }
  }
  /** Recompute everything below a bone after its world transform was edited. */
  updateSubtree(bone) {
    const r = this.rig, end = r.subtreeEnd[bone];
    for (let i = bone + 1; i < end; i++) {
      const p = r.parent[i];
      this.wrot[i].copy(this.wrot[p].mul(this.local[i]));
      this.wpos[i].copy(this.wpos[p].add(this.wrot[p].rot(r.restPos[i].mul(this.scale))));
    }
  }
  /** Set a bone's world rotation and keep its local rotation consistent. */
  setWorldRot(bone, q) { this.wrot[bone].copy(q); this.local[bone].copy(this.wrot[this.rig.parent[bone]].inverse.mul(q)); }
  /**
   * Analytic two-bone IK on solved world transforms. The end bone keeps its world rotation unless endRot is given.
   * pole is a world-space direction the middle joint should bend towards.
   */
  twoBoneIK(a, b, c, target, pole, weight = 1, endRot = null) {
    if (weight <= 0) return;
    const pa = this.wpos[a].clone(), pb = this.wpos[b].clone(), pc = this.wpos[c].clone();
    target = V3.lerp(pc, target, weight);
    const lab = pb.sub(pa).magnitude, lcb = pc.sub(pb).magnitude, at = target.sub(pa);
    const lat = clamp(at.magnitude, Math.abs(lab - lcb) + 0.001, (lab + lcb) * 0.9995);
    const dir = at.sqrMagnitude > 1e-10 ? at.normalized : V3.down;
    const cosA = clamp((lab * lab + lat * lat - lcb * lcb) / (2 * lab * lat), -1, 1);
    let perp = pole.sub(dir.mul(pole.dot(dir)));
    if (perp.sqrMagnitude < 1e-8) { const u = pb.sub(pa); perp = u.sub(dir.mul(u.dot(dir))); }
    if (perp.sqrMagnitude < 1e-8) perp = dir.cross(V3.right);
    perp = perp.normalized;
    const mid = pa.add(dir.mul(lab * cosA)).add(perp.mul(lab * Math.sqrt(Math.max(0, 1 - cosA * cosA)))), end = pa.add(dir.mul(lat));
    const endKeep = endRot || this.wrot[c].clone();
    const qa = Q.fromTo(pb.sub(pa), mid.sub(pa)), newA = qa.mul(this.wrot[a]);
    const qb = Q.fromTo(qa.rot(pc.sub(pb)), end.sub(mid)), newB = qb.mul(qa).mul(this.wrot[b]);
    this.setWorldRot(a, newA);
    this.wpos[b].copy(mid); this.setWorldRot(b, newB);
    this.wpos[c].copy(end); this.setWorldRot(c, endKeep);
    this.updateSubtree(c);
  }
  /** Curl the fingers of one hand. 0 = flat, 1 = closed fist. Call before solveWorld. */
  curlFingers(side, curl, thumbCurl) {
    const r = this.rig, bones = r.fingerBones[side], axes = r.fingerAxis[side], thumbs = r.fingerIsThumb[side];
    for (let i = 0; i < bones.length; i++) this.local[bones[i]].copy(r.restRot[bones[i]].mul(Q.angleAxis(thumbs[i] ? thumbCurl * 38 : curl * 78, axes[i])));
  }
}

/** A retargeted motion-capture take sampled at a fixed rate. */
export class MocapClip {
  /** hips: Float32Array frames*3, rot: Float32Array frames*bones*4 (x y z w), contact: Uint8Array (bit 0 left foot planted, bit 1 right) */
  constructor(o) { Object.assign(this, o); this.length = (this.frames - 1) / this.fps; }
  /** Sample into the animated bones of a pose. Returns the foot contact bits. */
  sample(time, pose) {
    let f = time * this.fps, i0, i1, t;
    if (this.loop) { const n = this.frames - 1; f -= Math.floor(f / n) * n; i0 = Math.floor(f); t = f - i0; i1 = (i0 + 1) % n; }
    else { f = clamp(f, 0, this.frames - 1.001); i0 = Math.floor(f); t = f - i0; i1 = Math.min(i0 + 1, this.frames - 1); }
    const H = this.hips, R = this.rot, nb = this.bones, ab = pose.rig.animBones, h0 = i0 * 3, h1 = i1 * 3;
    pose.hips.set(H[h0] + (H[h1] - H[h0]) * t, H[h0 + 1] + (H[h1 + 1] - H[h0 + 1]) * t, H[h0 + 2] + (H[h1 + 2] - H[h0 + 2]) * t);
    for (let b = 0; b < nb; b++) {
      const a = (i0 * nb + b) * 4, c = (i1 * nb + b) * 4, q = pose.local[ab[b]];
      let bx = R[c], by = R[c + 1], bz = R[c + 2], bw = R[c + 3];
      if (R[a] * bx + R[a + 1] * by + R[a + 2] * bz + R[a + 3] * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
      // neighbouring frames are close: a normalised lerp is as good as a slerp here
      const x = R[a] + (bx - R[a]) * t, y = R[a + 1] + (by - R[a + 1]) * t, z = R[a + 2] + (bz - R[a + 2]) * t, w = R[a + 3] + (bw - R[a + 3]) * t, m = 1 / Math.hypot(x, y, z, w);
      q.x = x * m; q.y = y * m; q.z = z * m; q.w = w * m;
    }
    return this.contact[t < 0.5 ? i0 : i1];
  }
}

/** Reads a baked clip set (see tools/town/bake-mocap.mjs for the layout). */
export function parseClips(buffer) {
  const dv = new DataView(buffer); let o = 0;
  if (dv.getUint32(0, true) !== 0x31434d54) throw new Error('not a town mocap file');   // "TMC1"
  const count = dv.getUint32(4, true), bones = dv.getUint32(8, true); o = 12;
  const clips = {}, walks = [];
  for (let c = 0; c < count; c++) {
    const nl = dv.getUint8(o++); let name = ''; for (let i = 0; i < nl; i++) name += String.fromCharCode(dv.getUint8(o++));
    o = (o + 3) & ~3;
    const frames = dv.getUint32(o, true), fps = dv.getFloat32(o + 4, true), loop = dv.getUint32(o + 8, true) === 1, speed = dv.getFloat32(o + 12, true); o += 16;
    const hips = new Float32Array(buffer.slice(o, o + frames * 12)); o += frames * 12;
    const raw = new Int16Array(buffer.slice(o, o + frames * bones * 8)); o += frames * bones * 8;
    const rot = new Float32Array(raw.length); for (let i = 0; i < raw.length; i++) rot[i] = raw[i] / 32767;
    const contact = new Uint8Array(buffer.slice(o, o + frames)); o = (o + frames + 3) & ~3;
    const clip = new MocapClip({ name, frames, fps, loop, speed, bones, hips, rot, contact });
    clips[name] = clip; if (loop) walks.push(clip);
  }
  return { clips, walks };
}

/** Builds the rigs from the parsed characters.glb JSON (skins named Rig_M and Rig_F). */
export function rigFromGltf(json, skinName) {
  const skin = json.skins.find(s => s.name === skinName), nodes = json.nodes, at = new Map(skin.joints.map((j, i) => [j, i]));
  const parents = new Array(skin.joints.length).fill(-1);
  skin.joints.forEach((j, i) => (nodes[j].children || []).forEach(c => { if (at.has(c)) parents[at.get(c)] = i; }));
  return new Rig({
    names: skin.joints.map(j => nodes[j].name), parents,
    restPos: skin.joints.map(j => new V3(...(nodes[j].translation || [0, 0, 0]))), restRot: skin.joints.map(j => new Q(...(nodes[j].rotation || [0, 0, 0, 1]))),
  });
}
export { clamp01 };
