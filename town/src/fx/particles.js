// Particles: chimney smoke, steam, hearth sparks, dust hanging in the light, and the bursts thrown up by the fight.
// Each kind is one pool drawn as soft round points. Port of Fx.cs.
import * as THREE from '../../vendor/three.module.js';
import { Rng } from '../core/rng.js';

class Pool {
  constructor(max, gravity, grow, glow) {
    this.max = max; this.gravity = gravity; this.grow = grow; this.next = 0; this.live = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max); this.age = new Float32Array(max).fill(1); this.life = new Float32Array(max).fill(1); this.draw = new Float32Array(max * 2);
    const g = this.geometry = new THREE.BufferGeometry();
    g.setAttribute('position', this.aPos = new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', this.aCol = new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('aDraw', this.aDraw = new THREE.BufferAttribute(this.draw, 2));
    for (const a of [this.aPos, this.aCol, this.aDraw]) a.setUsage(THREE.DynamicDrawUsage);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1 }, uGlow: { value: glow } },
      vertexShader: `attribute vec4 color; attribute vec2 aDraw; uniform float uScale; varying vec4 vCol;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aDraw.x * uScale / max(0.1, -mv.z); vCol = vec4(color.rgb, color.a * aDraw.y); }`,
      fragmentShader: `uniform float uGlow; varying vec4 vCol;
        void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.25, r) * vCol.a; if (a < 0.004) discard; gl_FragColor = vec4(vCol.rgb * (1.0 + uGlow * 3.0), a); }`,
      transparent: true, depthWrite: false, blending: glow > 0 ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.material); this.points.frustumCulled = false; this.points.renderOrder = 5;
  }
  emit(x, y, z, vx, vy, vz, size, life, r, g, b, a) {
    const i = this.next; this.next = (i + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a; this.size[i] = size; this.age[i] = 0; this.life[i] = life;
  }
  tick(dt) {
    const { pos, vel, age, life, size, draw, max, grow } = this, g = 9.81 * this.gravity * dt;
    for (let i = 0; i < max; i++) {
      if (age[i] >= life[i]) { draw[i * 2] = 0; continue; }
      age[i] += dt; vel[i * 3 + 1] -= g;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      const u = Math.min(1, age[i] / life[i]), rise = grow ? 0.15 : 0.05;
      // fades in fast, holds, fades out
      draw[i * 2 + 1] = u < rise ? u / rise : u < 0.6 ? (grow ? 1 - (u - rise) / (0.6 - rise) * 0.4 : 1) : (grow ? 0.6 : 1) * (1 - (u - 0.6) / 0.4);
      draw[i * 2] = size[i] * (grow ? 0.35 + 1.25 * u : 1);
    }
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aDraw.needsUpdate = true;
  }
}

export class Particles {
  /**
   * @param {{chimneys?: {x,y,z}[], steam?: {x,y,z}[], hearths?: {x,y,z}[]}} sources where smoke, steam and embers rise from
   */
  constructor(sources = {}) {
    this.group = new THREE.Group(); this.group.name = 'particles'; this.rng = new Rng(77);
    this.chimneys = sources.chimneys || []; this.steam = sources.steam || []; this.hearths = sources.hearths || [];
    this.smoke = new Pool(2600, -0.02, true, 0); this.dust = new Pool(600, 0.02, true, 0); this.motes = new Pool(400, 0, false, 0);
    this.sparkPool = new Pool(500, 1.1, false, 1); this.chipPool = new Pool(200, 1.6, false, 0);
    this.pools = [this.smoke, this.dust, this.motes, this.sparkPool, this.chipPool];
    for (const p of this.pools) this.group.add(p.points);
    this.smokeClock = 0; this.moteClock = 0; this.hearthClock = 0;
  }
  /** Bright flecks from steel on steel. p: {x, y, z}. */
  sparks(p, n) { const r = this.rng; for (let i = 0; i < n; i++) { const c = r.inCircle(); this.sparkPool.emit(p.x, p.y, p.z, c[0] * 2.6, r.range(0.6, 3.2), c[1] * 2.6, r.range(0.03, 0.07), r.range(0.25, 0.6), 1, r.range(0.6, 0.9), 0.3, 1); } }
  /** A puff of road dust. */
  dustPuff(p, size, n) { const r = this.rng; for (let i = 0; i < n; i++) { const c = r.inCircle(); this.dust.emit(p.x + c[0] * 0.2, p.y, p.z + c[1] * 0.2, c[0] * 0.9, r.range(0.15, 0.6), c[1] * 0.9, size * r.range(0.5, 1), r.range(1.2, 2.4), 0.78, 0.68, 0.52, 0.42); } }
  /** Chips of stone. */
  chips(p, n) { const r = this.rng; for (let i = 0; i < n; i++) { const c = r.inCircle(); this.chipPool.emit(p.x, p.y, p.z, c[0] * 2, r.range(1.2, 3), c[1] * 2, r.range(0.04, 0.08), r.range(0.5, 0.9), 0.5, 0.47, 0.42, 1); } }
  /** A few feathers or leaves: small pale flecks that drift down. */
  flecks(p, n, col = [0.9, 0.9, 0.86]) { const r = this.rng; for (let i = 0; i < n; i++) { const c = r.inCircle(); this.motes.emit(p.x, p.y, p.z, c[0] * 0.8, r.range(0.2, 0.9), c[1] * 0.8, r.range(0.03, 0.06), r.range(1.5, 3), col[0], col[1], col[2], 0.9); } }

  /**
   * @param {number} dt
   * @param {{x:number, z:number}} focus where the camera is looking
   * @param {number} dusk 0..1
   * @param {number} pixelScale drawing-buffer height / (2 tan(fov / 2))
   */
  tick(dt, focus, dusk, pixelScale) {
    const r = this.rng, wx = 0.75, wz = 0.42;
    if (dt > 0) {
      // every chimney gives a thread of smoke; the list is walked round so the cost stays flat
      this.smokeClock += dt * this.chimneys.length * 1.6;
      while (this.smokeClock >= 1 && this.chimneys.length) {
        this.smokeClock -= 1; const c = r.pickFrom(this.chimneys), g = r.range(0.5, 0.68) * (1 - 0.45 * dusk), k = r.range(0.5, 1.1);
        this.smoke.emit(c.x + r.signed * 0.1, c.y + 0.1, c.z + r.signed * 0.1, wx * k, r.range(0.7, 1.2), wz * k, r.range(0.7, 1.2), r.range(5, 8), g, g * 0.97, g * 0.94, 0.3);
        if (this.steam.length && r.chance(0.25)) { const s = r.pickFrom(this.steam); this.smoke.emit(s.x, s.y, s.z, wx * 0.2, 0.5, wz * 0.2, 0.3, 2.2, 0.95, 0.95, 0.95, 0.22); }
      }
      this.hearthClock += dt * 9;
      while (this.hearthClock >= 1 && this.hearths.length) {
        this.hearthClock -= 1; const h = r.pickFrom(this.hearths);
        this.sparkPool.emit(h.x + r.signed * 0.3, h.y, h.z + r.signed * 0.2, r.signed * 0.3, r.range(0.8, 1.8), r.signed * 0.3, r.range(0.02, 0.045), r.range(0.5, 1.1), 1, 0.62, 0.2, 1);
      }
      // dust hanging in the light over the square and wherever the camera is looking
      this.moteClock += dt * 26;
      while (this.moteClock >= 1) {
        this.moteClock -= 1; const c = r.inCircle(), near = r.chance(0.5), k = r.range(0.12, 0.3);
        this.motes.emit((near ? focus.x : 0) + c[0] * 26, r.range(0.3, 5), (near ? focus.z : 0) + c[1] * 26, wx * k, r.range(-0.03, 0.06), wz * k, r.range(0.025, 0.06), r.range(5, 9), 1, 0.93, 0.75, 0.4 * (1 - dusk * 0.6));
      }
      for (const p of this.pools) p.tick(dt);
    }
    for (const p of this.pools) p.material.uniforms.uScale.value = pixelScale;
  }
}
