// Small moving details that reward zooming in: birds wheeling over the keep, pigeons in the square that scatter when
// somebody walks through them, and a cat on the quay. Port of Ambient.cs (the barge on the canal belongs to the world).
//
// None of this is recorded motion: the birds' circles, the flapping, the pecking and the cat's breathing are formulas.
// Each flock is one instanced mesh; the wings flap in the vertex shader.
import * as THREE from '../../vendor/three.module.js';
import { DEG, RAD, clamp, lerpAngle, moveTowards, smooth } from '../core/umath.js';
import { Rng } from '../core/rng.js';
import { surface } from '../render/materials.js';
import { WorldBatches, MeshBuilder } from '../world/meshbuilder.js';
import { getTexture } from '../world/textures.js';

const BIRDS = 9, PIGEONS = 7;

/** Build one small painted shape. `fn(b, wing)`: call wing(side) before adding a wing's triangles and wing(0) after. */
function shape(fn) {
  const b = new MeshBuilder(new WorldBatches(), 'plain', 0.5), marks = [];
  fn(b, side => marks.push([b.vertexCount, side]));
  const g = b.toGeometry(), wing = new Float32Array(b.vertexCount);
  marks.forEach(([from, side], k) => wing.fill(side, from, k + 1 < marks.length ? marks[k + 1][0] : b.vertexCount));
  g.setAttribute('wing', new THREE.BufferAttribute(wing, 1));
  return g;
}

// Wings turn about the body's long axis at the height of their roots. aFlap is per bird: x the angle the wings are
// raised by, y how far they are spread (a folded wing is drawn in against the body).
function flapping(sh, rootY) {
  sh.uniforms.uWingY = { value: rootY };
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float wing; attribute vec2 aFlap; uniform float uWingY;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      if (wing != 0.0) { float a = aFlap.x * wing, c = cos(a), s = sin(a), x = transformed.x * aFlap.y, y = transformed.y - uWingY;
        transformed.x = x * c - y * s; transformed.y = uWingY + x * s + y * c; }`);
}

/** A flock: one instanced mesh in the town's painted material, with a depth material that flaps the same way for shadows. */
function flock(name, geometry, count, rootY) {
  const material = surface({ map: getTexture('plain'), side: THREE.DoubleSide }), base = material.onBeforeCompile;
  material.onBeforeCompile = sh => { base(sh); flapping(sh, rootY); };
  material.customProgramCacheKey = () => 'surface:flock';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = sh => flapping(sh, rootY);
  depth.customProgramCacheKey = () => 'depth:flock';
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false; mesh.customDepthMaterial = depth;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const flap = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2); flap.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aFlap', flap);
  return { mesh, flap };
}

export class Ambient {
  constructor(game) {
    this.game = game; this.time = 0;
    const rng = this.rng = new Rng(31), home = game.plan.ambient, plan = game.plan;
    this.group = new THREE.Group(); this.group.name = 'ambient'; game.scene.add(this.group);
    this.dummy = new THREE.Object3D(); this.dummy.rotation.order = 'YXZ';

    // birds: five wheel over the keep, the rest over the town
    const keep = home.birds[0], town = home.birds[1];
    this.birds = [];
    for (let i = 0; i < BIRDS; i++) {
      const centre = i < 5 ? { x: keep.x + rng.signed * 8, z: keep.z + rng.signed * 8 } : { x: town.x + rng.signed * town.radius, z: town.z + rng.signed * town.radius };
      this.birds.push({ centre, radius: rng.range(9, 26), speed: rng.range(0.25, 0.5) * (rng.chance(0.5) ? 1 : -1), phase: rng.range(0, 6.28), height: rng.range(17, 30) });
    }
    this.birdFlock = flock('birds', shape((b, wing) => {
      b.color = [0.2, 0.2, 0.22]; b.blob([0, 0, 0], [0.07, 0.06, 0.2], 1, 0, 3, 5);
      b.color = [0.24, 0.24, 0.27];
      for (const side of [-1, 1]) { wing(side); b.tri([0, 0, 0.1], [side * 0.42, 0, -0.02], [0, 0, -0.1]); }
      wing(0);
    }), BIRDS, 0);

    // pigeons: a patch of the square they peck about in
    const patch = home.pigeons;
    this.pigeons = [];
    const grey = new THREE.Color();
    this.pigeonFlock = flock('pigeons', shape((b, wing) => {
      b.color = [1, 1, 1]; b.blob([0, 0.07, 0], [0.05, 0.05, 0.09], 2, 0, 3, 6); b.blob([0, 0.13, 0.07], [0.028, 0.03, 0.03], 3, 0, 3, 5);
      b.color = [0.64, 0.64, 0.65]; b.box([0, 0.07, -0.1], [0.05, 0.012, 0.08]);
      b.color = [0.8, 0.8, 0.82];
      for (const side of [-1, 1]) { wing(side); b.quad([0, 0.085, 0.05], [side * 0.15, 0.085, 0.03], [side * 0.19, 0.085, -0.04], [0, 0.085, -0.07]); }
      wing(0);
    }), PIGEONS, 0.085);
    for (let i = 0; i < PIGEONS; i++) {
      const at = plan.constrain(patch.x + rng.signed * patch.radius, patch.z + rng.signed * patch.radius * 0.73, 0.3);
      const c = rng.jitter([0.55, 0.56, 0.62], 0.08); this.pigeonFlock.mesh.setColorAt(i, grey.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace));
      this.pigeons.push({ x: at.x, y: plan.groundY(at.x, at.z) + 0.06, z: at.z, phase: rng.range(0, 6), yaw: rng.range(0, 360), spread: 0.12, flying: false, startle: -1, fear: 0, turn: 0, end: 0, from: 0, way: 1, radius: 4, height: 4 });
    }
    this.group.add(this.birdFlock.mesh, this.pigeonFlock.mesh);

    // the cat, sitting on the quay
    const w = new MeshBuilder(new WorldBatches(), 'plain', 0.5), ginger = [0.78, 0.5, 0.25];
    w.color = ginger;
    w.blob([0, 0.13, 0], [0.09, 0.11, 0.16], 1, 0.05, 4, 7); w.blob([0, 0.27, 0.1], [0.065, 0.06, 0.065], 2, 0, 3, 6);
    for (const side of [-1, 1]) { w.box([side * 0.04, 0.345, 0.1], [0.045, 0.06, 0.02], 0.15, 1); w.blob([side * 0.04, 0.025, 0.15], [0.025, 0.025, 0.04], 5, 0, 2, 5); }
    // the tail lies curled round its feet
    w.rod([0, 0.04, -0.14], [0.12, 0.035, -0.12], 0.02, 4); w.rod([0.12, 0.035, -0.12], [0.15, 0.03, 0.02], 0.02, 4, 0.012);
    w.color = [0.95, 0.9, 0.82]; w.blob([0, 0.17, 0.125], [0.045, 0.06, 0.03], 3, 0, 2, 5);      // white bib
    const cat = this.cat = new THREE.Mesh(w.toGeometry(), surface({ map: getTexture('plain') }));
    cat.name = 'cat'; cat.castShadow = true; cat.receiveShadow = true;
    cat.position.set(home.cat.x, home.cat.y, home.cat.z); cat.rotation.y = home.cat.yaw;
    this.catYaw = home.cat.yaw * RAD; this.catTime = 0; this.meowIn = rng.range(15, 40);
    this.group.add(cat);

    this.tick(0.0001);
  }

  /** Everything that might startle a pigeon or interest the cat: walkers, the pikemen, carts and animals. */
  movers() {
    const g = this.game, out = [];
    for (const p of g.sim.people) if (p.moving) out.push({ x: p.x, z: p.z, r: 0 });
    for (const f of g.folk?.figures || []) if (f.speed > 0.05) out.push({ x: f.x, z: f.z, r: 0 });
    for (const m of g.sim.moving) out.push({ x: m.x, z: m.z, r: m.r });
    return out;
  }

  tick(dt) {
    if (dt <= 0) return;
    const time = this.time += dt, d = this.dummy, movers = this.movers();

    // birds wheel, flapping a while and gliding a while
    this.birds.forEach((b, i) => {
      const a = b.phase + time * b.speed, way = Math.sign(b.speed);
      d.position.set(b.centre.x + Math.sin(a) * b.radius, b.height + Math.sin(a * 2.3) * 1.5, b.centre.z + Math.cos(a) * b.radius);
      d.rotation.set(0, Math.atan2(Math.cos(a) * way, -Math.sin(a) * way), -18 * DEG * way);
      d.updateMatrix(); this.birdFlock.mesh.setMatrixAt(i, d.matrix);
      const glide = Math.sin(time * 0.7 + b.phase) > 0.3 ? 0.15 : 1;
      this.birdFlock.flap.setXY(i, Math.sin(time * 9 + b.phase * 3) * 38 * DEG * glide, 1);
    });
    this.birdFlock.mesh.instanceMatrix.needsUpdate = true; this.birdFlock.flap.needsUpdate = true;

    this.tickPigeons(dt, time, movers);

    // the cat breathes, watches whoever goes by, and now and then has something to say
    this.catTime += dt; this.cat.scale.set(1, 1 + Math.sin(this.catTime * 1.6) * 0.02, 1);
    const cx = this.cat.position.x, cz = this.cat.position.z, homeYaw = this.game.plan.ambient.cat.yaw * RAD;
    let wantYaw = homeYaw, nearest = 16;
    for (const m of movers) { const q = (m.x - cx) ** 2 + (m.z - cz) ** 2; if (q < nearest) { nearest = q; wantYaw = homeYaw + clamp(((Math.atan2(m.x - cx, m.z - cz) * RAD - homeYaw + 540) % 360) - 180, -55, 55); } }
    this.catYaw = lerpAngle(this.catYaw, wantYaw, 1 - Math.exp(-dt * 2.5)); this.cat.rotation.y = this.catYaw * DEG;
    this.meowIn -= dt;
    if (this.meowIn < 0 && nearest < 6) { this.meowIn = this.rng.range(30, 70); this.game.sfx('meow', this.cat.position, 0.8, this.rng.range(0.9, 1.15)); }
  }

  // Pigeons peck about until somebody walks through them; then the flock goes up, flies a loop and settles again.
  tickPigeons(dt, time, movers) {
    const d = this.dummy, flockOf = this.pigeonFlock, rng = this.rng;
    let scare = null;
    for (const pg of this.pigeons) {
      pg.fear = 0;
      for (const m of movers) { const reach = m.r > 0 ? m.r + 1.6 : 2.12; if ((m.x - pg.x) ** 2 + (m.z - pg.z) ** 2 < reach * reach) { pg.fear = 1; scare ||= m; } }
    }
    if (scare && !this.pigeons.some(pg => pg.flying || pg.startle >= 0)) {
      // the nearest go first and the rest follow within half a second
      for (const pg of this.pigeons) pg.startle = pg.fear ? rng.range(0, 0.12) : rng.range(0.1, 0.5);
      const mid = this.game.plan.ambient.pigeons;
      this.game.sfx('wingFlap', mid, 1, rng.range(0.9, 1.1));
      this.scareFrom = { x: scare.x, z: scare.z };
    }
    this.pigeons.forEach((pg, i) => {
      if (pg.startle >= 0 && (pg.startle -= dt) < 0) {
        // up and away from whatever came too close, then round in a circle that ends where it began
        const away = Math.atan2(pg.x - this.scareFrom.x, pg.z - this.scareFrom.z) + rng.signed * 0.5;
        pg.flying = true; pg.turn = 0; pg.end = Math.PI * 2; pg.way = rng.chance(0.5) ? 1 : -1; pg.from = away + pg.way * Math.PI / 2;
        pg.radius = rng.range(3.2, 6); pg.height = rng.range(3, 5.2);
        if (i % 2 === 0) this.game.fx.flecks({ x: pg.x, y: pg.y + 0.3, z: pg.z }, 2);
      }
      let x = pg.x, y = pg.y, z = pg.z, yaw, pitch, roll = 0, flap = 0;
      if (pg.flying) {
        pg.turn += dt * (5.5 / pg.radius) * Math.min(1, 0.35 + pg.turn);
        // somebody is still standing in the patch: go round again
        if (pg.fear && pg.end - pg.turn < 2.2) pg.end += Math.PI * 2;
        if (pg.turn >= pg.end) { pg.flying = false; pg.phase += 1.7; }
        const a = pg.from + pg.turn * pg.way, up = smooth(Math.min(1, pg.turn / 0.9, (pg.end - pg.turn) / 1.6));
        x += pg.radius * (Math.sin(pg.from) - Math.sin(a)); z += pg.radius * (Math.cos(pg.from) - Math.cos(a));
        y += pg.height * up + Math.sin(time * 22 + pg.phase) * 0.06 * up;
        yaw = Math.atan2(-Math.cos(a) * pg.way, Math.sin(a) * pg.way) * RAD; pitch = -15; roll = -pg.way * 22 * up;
        flap = Math.sin(time * 26 + pg.phase * 2) * 55 * DEG + 0.2;
      } else {
        yaw = pg.phase * 57 + Math.sin(time * 0.3 + pg.phase) * 40;
        pitch = Math.max(0, Math.sin(time * 3.2 + pg.phase * 5)) * 28;
      }
      pg.spread = moveTowards(pg.spread, pg.flying ? 1 : 0.12, dt * 5);
      pg.yaw = lerpAngle(pg.yaw, yaw, 1 - Math.exp(-dt * 9));
      d.position.set(x, y, z); d.rotation.set(pitch * DEG, pg.yaw * DEG, roll * DEG);
      d.updateMatrix(); flockOf.mesh.setMatrixAt(i, d.matrix);
      flockOf.flap.setXY(i, flap, pg.spread);
    });
    flockOf.mesh.instanceMatrix.needsUpdate = true; flockOf.flap.needsUpdate = true;
  }
}
