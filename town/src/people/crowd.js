// Draws every person with instancing. Poses are solved on the CPU and written to one float texture (a row per
// person, three texels per bone); the vertex shader skins from it. Each (part, texture) pair is one draw call
// however many people wear it. Rigid things a person carries (hat, tool, mug, weapon) are drawn the same way: their
// vertices follow one bone, or one of the person's free "prop" slots, which a scene can place anywhere.
import * as THREE from '../../vendor/three.module.js';
import { shared, paint } from '../render/materials.js';

export const RIG_BONES = 65, PROP_SLOTS = 6, SLOTS = RIG_BONES + PROP_SLOTS;

const SKIN_PARS = `
  uniform highp sampler2D uBones;
  attribute vec4 boneIndex; attribute vec4 boneWeight;
  attribute float aSlot; attribute vec3 aHsv; attribute vec3 aTint;
  uniform float uTime; attribute float aSway;   // aSway: how freely a vertex of loose cloth moves (0 where a part has none)
  vec3 swayed(vec3 p) {
    if (aSway > 0.0) { float ph = p.x * 2.1 + p.z * 1.7 + aSlot * 1.3; p.xz += vec2(sin(uTime * 2.2 + ph), cos(uTime * 1.7 + ph * 1.3)) * (0.04 * aSway); }
    return p;
  }
  varying vec3 vHsv; varying vec3 vTint;
  mat4 boneMatrix(float bone) {
    int x = int(bone) * 3, y = int(aSlot);
    vec4 r0 = texelFetch(uBones, ivec2(x, y), 0), r1 = texelFetch(uBones, ivec2(x + 1, y), 0), r2 = texelFetch(uBones, ivec2(x + 2, y), 0);
    return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
  }
  mat4 skinMatrix() {
    return boneMatrix(boneIndex.x) * boneWeight.x + boneMatrix(boneIndex.y) * boneWeight.y + boneMatrix(boneIndex.z) * boneWeight.z + boneMatrix(boneIndex.w) * boneWeight.w;
  }`;

function patchVertex(sh, uBones) {
  sh.uniforms.uBones = uBones; sh.uniforms.uTime = shared.uTime;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + SKIN_PARS)
    .replace('#include <beginnormal_vertex>', 'mat4 skinM = skinMatrix();\n vec3 objectNormal = normalize(mat3(skinM) * normal) * sign(determinant(mat3(skinM)));   // a mirrored body turns its faces over\n\n vHsv = aHsv; vTint = aTint;')
    .replace('#include <begin_vertex>', 'vec3 transformed = swayed((skinM * vec4(position, 1.0)).xyz);');
}

export class Crowd {
  /** @param {number} capacity most people (bodies) there can be */
  constructor(capacity = 128) {
    this.capacity = capacity; this.people = 0;
    this.data = new Float32Array(SLOTS * 3 * 4 * capacity);
    this.texture = new THREE.DataTexture(this.data, SLOTS * 3, capacity, THREE.RGBAFormat, THREE.FloatType);
    this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter; this.texture.needsUpdate = true;
    this.uBones = { value: this.texture };
    this.group = new THREE.Group(); this.group.name = 'crowd';
    this.batches = new Map();
    this.mirrored = new Uint8Array(capacity);   // bodies drawn as their mirror image: see mirror()
    // the depth pass (shadows, and the ink outline's depth) skins the same way
    this.depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    this.depthMaterial.onBeforeCompile = sh => {
      sh.uniforms.uBones = this.uBones; sh.uniforms.uTime = shared.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN_PARS)
        .replace('#include <begin_vertex>', 'vec3 transformed = swayed((skinMatrix() * vec4(position, 1.0)).xyz);');
    };
  }

  /** Draw a body mirrored in the plane x = 0, so that its right hand is the one on its right as we see it. */
  mirror(slot) { this.mirrored[slot] = 1; }

  /** Reserve a body. Returns its slot. */
  addPerson() { if (this.people >= this.capacity) { console.warn('crowd is full'); return this.capacity - 1; } return this.people++; }

  /**
   * Give a person a part. geometry needs boneIndex and boneWeight attributes (see rigid() for things that follow one bone).
   * hsv = hue shift (turns), saturation, value; tint multiplies the colour. texture may be null for a plain painted part.
   */
  addPart(slot, geometry, texture, hsv = [0, 1, 1], tint = [1, 1, 1]) {
    if (!geometry) return;
    let key = this.batches.get(geometry); if (!key) this.batches.set(geometry, key = new Map());
    let b = key.get(texture);
    if (!b) { b = this.makeBatch(geometry, texture); key.set(texture, b); }
    if (b.count === b.max) this.grow(b);
    const i = b.count++;
    b.slot[i] = slot; b.hsv.set(hsv, i * 3); b.tint.set(tint, i * 3);
    b.geometry.instanceCount = b.count;
    for (const a of [b.aSlot, b.aHsv, b.aTint]) a.needsUpdate = true;
  }

  makeBatch(geometry, texture) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = geometry.index; for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
    const b = { geometry: g, count: 0, max: 0, texture };
    const layered = !!(texture && texture.isDataArrayTexture);   // many patterns in one: each vertex says which (aLayer)
    const m = new THREE.MeshLambertMaterial({ map: layered ? null : texture || null, side: THREE.DoubleSide, vertexColors: !!geometry.attributes.color, alphaTest: layered ? 0.5 : 0 });
    m.onBeforeCompile = sh => {
      patchVertex(sh, this.uBones);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vHsv; varying vec3 vTint;
          vec3 hsvShift(vec3 c, vec3 hsv) {   // hue turn about the grey axis, then saturation and value
            const vec3 k = vec3(0.57735); float a = hsv.x * 6.2831853, cs = cos(a), sn = sin(a);
            c = c * cs + cross(k, c) * sn + k * dot(k, c) * (1.0 - cs);
            float l = dot(c, vec3(0.299, 0.587, 0.114));
            return max(vec3(0.0), mix(vec3(l), c, hsv.y) * hsv.z);
          }`)
        .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = hsvShift(pow(diffuseColor.rgb, vec3(0.72)), vHsv) * vTint;')
        // ink-wash contour: pigment pools towards silhouettes
        .replace('#include <opaque_fragment>', `{ float rim = abs(dot(normalize(vNormal), normalize(vViewPosition))); outgoingLight *= mix(0.62, 1.0, smoothstep(0.05, 0.45, rim)); }
          #include <opaque_fragment>`);
      if (layered) {
        sh.uniforms.uLayers = { value: texture };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n attribute float aLayer; flat varying float vLayer; varying vec2 vTile;').replace('vTint = aTint;', 'vTint = aTint; vLayer = aLayer; vTile = uv;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n uniform mediump sampler2DArray uLayers; flat varying float vLayer; varying vec2 vTile;')
          .replace('#include <map_fragment>', 'diffuseColor *= texture(uLayers, vec3(fract(vLayer) > 0.25 ? clamp(vTile, 0.002, 0.998) : vTile, floor(vLayer)));');
      }
      paint(sh);
    };
    m.customProgramCacheKey = () => 'crowd' + (texture ? (layered ? 2 : 1) : 0) + (geometry.attributes.color ? 1 : 0);
    b.mesh = new THREE.Mesh(g, m);
    b.mesh.frustumCulled = false; b.mesh.castShadow = true; b.mesh.receiveShadow = true; b.mesh.customDepthMaterial = this.depthMaterial;
    this.group.add(b.mesh);
    this.grow(b);
    return b;
  }

  grow(b) {
    const max = Math.max(8, b.max * 2), slot = new Float32Array(max), hsv = new Float32Array(max * 3), tint = new Float32Array(max * 3);
    if (b.max) { slot.set(b.slot); hsv.set(b.hsv); tint.set(b.tint); }
    Object.assign(b, { max, slot, hsv, tint });
    b.geometry.setAttribute('aSlot', b.aSlot = new THREE.InstancedBufferAttribute(slot, 1));
    b.geometry.setAttribute('aHsv', b.aHsv = new THREE.InstancedBufferAttribute(hsv, 3));
    b.geometry.setAttribute('aTint', b.aTint = new THREE.InstancedBufferAttribute(tint, 3));
    b.geometry._maxInstanceCount = undefined;   // three.js remembers the old size once a batch has been drawn; growing one later must clear it
  }

  /** Write a person's skinning matrices from a solved pose. girth: per-bone [x, y, z] thickness, or null. */
  setPose(slot, pose, girth) {
    const rig = pose.rig, d = this.data, s = pose.scale, WP = pose.wpos, WR = pose.wrot, BR = rig.bindRot, BP = rig.bindPos;
    let o = slot * SLOTS * 12;
    for (let i = 0; i < rig.count; i++) {
      const q = WR[i], p = WP[i]; let sx = s, sy = s, sz = s;
      if (girth) { const g = girth[i]; sx *= g[0]; sy *= g[1]; sz *= g[2]; }
      const x2 = q.x + q.x, y2 = q.y + q.y, z2 = q.z + q.z, xx = q.x * x2, yy = q.y * y2, zz = q.z * z2, xy = q.x * y2, xz = q.x * z2, yz = q.y * z2, wx = q.w * x2, wy = q.w * y2, wz = q.w * z2;
      const m00 = (1 - yy - zz) * sx, m01 = (xy - wz) * sy, m02 = (xz + wy) * sz, m10 = (xy + wz) * sx, m11 = (1 - xx - zz) * sy, m12 = (yz - wx) * sz, m20 = (xz - wy) * sx, m21 = (yz + wx) * sy, m22 = (1 - xx - yy) * sz;
      // the bind matrix (inverse rest), as rotation rows and translation
      const b = BR[i], t = BP[i], bx2 = b.x + b.x, by2 = b.y + b.y, bz2 = b.z + b.z, bxx = b.x * bx2, byy = b.y * by2, bzz = b.z * bz2, bxy = b.x * by2, bxz = b.x * bz2, byz = b.y * bz2, bwx = b.w * bx2, bwy = b.w * by2, bwz = b.w * bz2;
      const b00 = 1 - byy - bzz, b01 = bxy - bwz, b02 = bxz + bwy, b10 = bxy + bwz, b11 = 1 - bxx - bzz, b12 = byz - bwx, b20 = bxz - bwy, b21 = byz + bwx, b22 = 1 - bxx - byy;
      d[o++] = m00 * b00 + m01 * b10 + m02 * b20; d[o++] = m00 * b01 + m01 * b11 + m02 * b21; d[o++] = m00 * b02 + m01 * b12 + m02 * b22; d[o++] = m00 * t.x + m01 * t.y + m02 * t.z + p.x;
      d[o++] = m10 * b00 + m11 * b10 + m12 * b20; d[o++] = m10 * b01 + m11 * b11 + m12 * b21; d[o++] = m10 * b02 + m11 * b12 + m12 * b22; d[o++] = m10 * t.x + m11 * t.y + m12 * t.z + p.y;
      d[o++] = m20 * b00 + m21 * b10 + m22 * b20; d[o++] = m20 * b01 + m21 * b11 + m22 * b21; d[o++] = m20 * b02 + m21 * b12 + m22 * b22; d[o++] = m20 * t.x + m21 * t.y + m22 * t.z + p.z;
      if (this.mirrored[slot]) { d[o - 12] = -d[o - 12]; d[o - 11] = -d[o - 11]; d[o - 10] = -d[o - 10]; d[o - 9] = -d[o - 9]; }
    }
  }

  /** Place one of a person's prop slots (0..PROP_SLOTS-1): position V3, rotation Q, uniform scale. */
  setProp(slot, k, pos, q, s = 1) {
    const d = this.data; let o = (slot * SLOTS + RIG_BONES + k) * 12;
    const x2 = q.x + q.x, y2 = q.y + q.y, z2 = q.z + q.z, xx = q.x * x2, yy = q.y * y2, zz = q.z * z2, xy = q.x * y2, xz = q.x * z2, yz = q.y * z2, wx = q.w * x2, wy = q.w * y2, wz = q.w * z2;
    d[o++] = (1 - yy - zz) * s; d[o++] = (xy - wz) * s; d[o++] = (xz + wy) * s; d[o++] = pos.x;
    d[o++] = (xy + wz) * s; d[o++] = (1 - xx - zz) * s; d[o++] = (yz - wx) * s; d[o++] = pos.y;
    d[o++] = (xz - wy) * s; d[o++] = (yz + wx) * s; d[o++] = (1 - xx - yy) * s; d[o++] = pos.z;
    if (this.mirrored[slot]) { d[o - 12] = -d[o - 12]; d[o - 11] = -d[o - 11]; d[o - 10] = -d[o - 10]; d[o - 9] = -d[o - 9]; }
  }
  /** Place any of a row's slots by index (0..SLOTS-1): for bodies that are not people, such as a horse made of rigid pieces. */
  setSlot(row, index, pos, q, s = 1) { this.setProp(row, index - RIG_BONES, pos, q, s); }
  /** Hide a body (all its matrices collapse to a point under the ground). */
  hide(slot) { this.data.fill(0, slot * SLOTS * 12, (slot + 1) * SLOTS * 12); for (let i = 0; i < SLOTS; i++) this.data[(slot * SLOTS + i) * 12 + 7] = -50; }

  /** Call once a frame after the poses are written. */
  update() { this.texture.needsUpdate = true; }
  get drawCalls() { let n = 0; for (const m of this.batches.values()) n += m.size; return n; }
}

/**
 * Makes a rigid thing ready for the crowd: every vertex follows one slot (a bone index, or RIG_BONES + k for prop
 * slot k). For a bone the geometry is in model space at the rest pose; for a prop slot it is in the prop's own space.
 */
export function rigid(geometry, slotIndex) {
  const n = geometry.attributes.position.count, idx = new Uint8Array(n * 4), w = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { idx[i * 4] = slotIndex; w[i * 4] = 255; }
  geometry.setAttribute('boneIndex', new THREE.BufferAttribute(idx, 4)); geometry.setAttribute('boneWeight', new THREE.BufferAttribute(w, 4, true));
  if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return geometry;
}
export { shared };
