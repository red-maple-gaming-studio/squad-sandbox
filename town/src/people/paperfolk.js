// The five clan pikemen: painted paper figures with four views (front, back, left, right). A figure always turns
// its sheet to the camera and shows whichever view matches the way it is facing, so it can be walked round.
// Port of SpriteFolk.cs. Headings are in degrees.
import * as THREE from '../../vendor/three.module.js';
import { Q, DEG, RAD, deltaAngle, moveTowards } from '../core/umath.js';
import { surface } from '../render/materials.js';

const VIEWS = ['front', 'back', 'left', 'right'];
const moveTowardsAngle = (a, b, max) => { const d = deltaAngle(a, b); return Math.abs(d) <= max ? b : a + Math.sign(d) * max; };

export class PaperFigure {
  constructor(clan, height, textures) {
    this.name = clan; this.height = height; this.x = 0; this.z = 0; this.yaw = 0; this.speed = 0; this.controlled = false;
    this.beat = []; this.beatAt = 0; this.wait = 0; this.stride = 0; this.shown = -1; this.y = 0;
    const img = textures[0].image, w = height * (img ? img.width / img.height : 0.4) * 0.5;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-w, 0, 0, w, 0, 0, w, height, 0, -w, height, 0]), 3));
    // this world is the mirror image of the one the numbers come from, so the sheet is turned over to keep the painting the right way round
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([1, 0, 0, 0, 0, 1, 1, 1]), 2));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    this.materials = textures.map(t => surface({ map: t, color: 0xfffaf0, vertexColors: false, side: THREE.DoubleSide, alphaTest: 0.5 }));
    this.depths = textures.map(t => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, this.materials[0]); this.mesh.name = 'pikeman ' + clan;
    this.mesh.castShadow = true; this.mesh.receiveShadow = false; this.mesh.frustumCulled = false; this.mesh.customDepthMaterial = this.depths[0];
  }
  get title() { return this.name[0].toUpperCase() + this.name.slice(1) + ' Dragon pikeman'; }
  /** Stop patrolling and keep watch where it stands (used when the viewer steps out of it). */
  stayHere() { this.beat = [{ x: this.x, z: this.z }]; this.beatAt = 0; this.wait = 0; this.speed = 0; }

  /** Walk the beat: stride to the next post, stand a while, turn about. */
  patrol(plan, people, moving, dt) {
    if (this.controlled || !this.beat.length) { if (!this.controlled) this.speed = 0; return; }
    if (this.wait > 0) { this.wait -= dt; this.speed = 0; return; }
    if (this.beatAt >= this.beat.length) this.beatAt = 0;
    const tx = this.beat[this.beatAt].x - this.x, tz = this.beat[this.beatAt].z - this.z, d = Math.hypot(tx, tz);
    if (d < 0.25) {
      this.beatAt = (this.beatAt + 1) % this.beat.length; this.wait = 3 + (this.beatAt * 2.7 + this.name.length) % 5;
      if (this.beat.length === 1) this.wait = 9999;
      return;
    }
    // give way to anyone right in front
    let want = 1.05;
    for (const p of people) { const rx = p.x - this.x, rz = p.z - this.z; if (rx * rx + rz * rz < 1.1 && rx * tx + rz * tz > 0) want = 0; }
    // and to a cart or a beast crossing the beat
    for (const m of moving) { const rx = m.x - this.x, rz = m.z - this.z, reach = m.r + 1.0; if (rx * rx + rz * rz < reach * reach && rx * tx + rz * tz > 0) want = 0; }
    this.speed = moveTowards(this.speed, want, dt * 2.5);
    this.yaw = moveTowardsAngle(this.yaw, Math.atan2(tx, tz) * RAD, 200 * dt);
    const np = plan.constrain(this.x + Math.sin(this.yaw * DEG) * this.speed * dt, this.z + Math.cos(this.yaw * DEG) * this.speed * dt, 0.35);
    this.x = np.x; this.z = np.z;
  }

  show(plan, camYaw, dt, time) {
    this.stride += this.speed * dt * 1.9;
    const walking = this.speed > 0.05, hop = walking ? Math.abs(Math.sin(this.stride * Math.PI)) * 0.05 : 0;
    const tilt = walking ? Math.sin(this.stride * Math.PI) * 2.6 : Math.sin(time * 0.9 + this.height * 40) * 0.5;
    this.y = plan.groundY(this.x, this.z);
    this.mesh.position.set(this.x, this.y + 0.04 + hop, this.z);
    const q = Q.euler(0, camYaw, tilt); this.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    // which painted view? compare the facing with the camera's (0: walking away from the viewer)
    const rel = deltaAngle(camYaw, this.yaw), v = Math.abs(rel) < 45 ? 1 : Math.abs(rel) > 135 ? 0 : rel > 0 ? 2 : 3;
    if (v !== this.shown) { this.shown = v; this.mesh.material = this.materials[v]; this.mesh.customDepthMaterial = this.depths[v]; }
  }
}

export class PaperFolk {
  /** @param {object} plan the town plan (its guardBeats say where each stands) @param {string} base assets folder */
  constructor(plan, base) {
    this.plan = plan; this.group = new THREE.Group(); this.group.name = 'pikemen'; this.figures = [];
    this.ready = this.load(base);
  }
  async load(base) {
    const loader = new THREE.TextureLoader();
    const tex = url => new Promise((ok, fail) => loader.load(url, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ok(t); }, undefined, () => fail(new Error(url))));
    for (const b of this.plan.guardBeats) {
      const f = new PaperFigure(b.clan, b.height, await Promise.all(VIEWS.map(v => tex(`${base}pikemen/${b.clan}-${v}.webp`))));
      f.yaw = b.yaw * RAD; f.beat = b.points.map(p => ({ x: p.x, z: p.z })); f.x = f.beat[0].x; f.z = f.beat[0].z;
      this.figures.push(f); this.group.add(f.mesh);
    }
  }
  /** @param moving the simulation's list of moving things, so townsfolk walk round the figures */
  tick(dt, time, camYaw, people, moving) {
    const carts = moving.slice();   // what was there before the figures add themselves
    for (const f of this.figures) {
      if (dt > 0) f.patrol(this.plan, people, carts, dt);
      f.show(this.plan, camYaw, dt, time);
      moving.push({ x: f.x, z: f.z, r: 0.35, y: 1.5 });
    }
  }
}
