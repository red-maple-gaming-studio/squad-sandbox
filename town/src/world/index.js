// The static world of the market town: everything that does not walk.
//
//   import { buildWorld } from './world/index.js';
//   const world = buildWorld();            // { group, plan, lamps, smoke, steam, flags, update, stats }
//   scene.add(world.group);
import * as THREE from '../../vendor/three.module.js';
import { Rng } from '../core/rng.js';
import { surface, waterSurface, groundSurface } from '../render/materials.js';
import { WorldBatches, IDENT, DEG } from './meshbuilder.js';
import { getTexture, UV_SCALE, painted } from './textures.js';
import { TownPlan, WATER_LEVEL } from './plan.js';
import { buildGround, buildCanal, buildBarge, groundSplat, SPLAT_HALF } from './ground.js';
import { buildHouse } from './houses.js';
import { buildHall } from './halls.js';
import { buildKeep } from './keep.js';
import { buildLandmarks } from './landmarks.js';
import { buildStall } from './stalls.js';
import { buildQuarters } from './quarters.js';
import { buildYard, buildSquareFurniture, buildGreenery } from './yards.js';

/** The seed of the reference town. `buildWorld(1)` (the default) builds exactly that town. */
const REFERENCE_SEED = 20261231;
const SWAY = 0.12;            // metres a fully free piece of cloth moves in the wind
const LAMP = 0xffa348, HEARTH = 0xff9038, GLOW = new THREE.Color(1.3, 0.47, 0.11), FIRE = new THREE.Color(1.5, 0.55, 0.15);

// Which texture and behaviour each batch of geometry gets. `ground` layers lie almost flat on one another, so each
// is pushed back a little further in depth than the one above it and none of them cast shadows.
const LOOK = {
  grass: { open: true, ground: 8 }, fields: { tex: 'dirt', ground: 6 }, straw: { tex: 'thatch', ground: 6 }, furrows: { tex: 'dirt', ground: 5 },
  dirtroad: { tex: 'dirt', ground: 4 }, cobble: { tex: 'cobble', ground: 3 },
  stone: { tex: 'stone' }, brick: { tex: 'brick' }, plaster: { tex: 'plaster' }, timber: { tex: 'timber' }, planks: { tex: 'planks' },
  slate: { tex: 'slate' }, rooftile: { tex: 'tile' }, thatch: { tex: 'thatch' }, dirt: { tex: 'dirt' }, cloth: { tex: 'cloth' }, metal: { tex: 'metal' },
  foliage: { tex: 'foliage' }, plain: { tex: 'plain' }, wicker: { tex: 'wicker' },
  clothsway: { tex: 'cloth', side: THREE.DoubleSide },
  pane: { tex: 'leaded', glow: GLOW }, panedark: { tex: 'leaded' }, board: { tex: 'board' },
  glow: { tex: 'plain', glow: GLOW }, fire: { tex: 'plain', glow: FIRE, glowDay: 0.55 },
  water: { water: true },
};
const uvScaleOf = name => UV_SCALE[(LOOK[name] || {}).tex] ?? 0.5;
uvScaleOf.grain = name => painted.on && (name === 'timber' || name === 'planks');

function makeLook(plan) {
  const cache = new Map();
  return (name, swaying) => {
    const key = name + (swaying ? '~' : ''); let l = cache.get(key);
    if (!l) {
      const d = LOOK[name]; if (!d) throw new Error('No look for batch ' + name);
      let material;
      if (d.water) material = waterSurface();
      else {
        material = d.open ? groundSurface(groundSplat(plan), SPLAT_HALF, { grass: getTexture('grass'), dirt: getTexture('dirt'), cobble: getTexture('cobble') }) : surface({ map: getTexture(d.tex), side: d.side, glow: d.glow, glowDay: d.glowDay, leads: painted.on && d.tex === 'leaded', sway: swaying ? SWAY : 0 });
        if (d.ground) { material.polygonOffset = true; material.polygonOffsetFactor = d.ground * 0.5; material.polygonOffsetUnits = d.ground * 2; }
      }
      material.name = 'town_' + name;
      l = { material, cast: !d.ground && !d.water, receive: true };
      cache.set(key, l);
    }
    return l;
  };
}

/**
 * Build the whole static town.
 * @param {number} [seed] 1 gives the reference town; any other integer gives a different one on the same street plan.
 * @returns {{
 *   group: THREE.Group,
 *   plan: TownPlan,
 *   lamps: {x:number, y:number, z:number, color:number, range:number, kind:string}[],
 *   smoke: {x:number, y:number, z:number}[],
 *   steam: {x:number, y:number, z:number}[],
 *   flags: null,
 *   update: (dt:number, time:number) => void,
 *   stats: {buildMs:number, meshes:number, triangles:number, vertices:number, houses:number}
 * }}
 *   group  every static mesh (one per material) plus the barge; shadows are already set, the ground only receives.
 *   plan   see plan.js.
 *   lamps  places worth a real light at dusk. kind: street, door, inn, stall, window (warm lamp colour) or forge, kiln,
 *          brazier, torch, candle (hearth colour). Sorted with the square's and the inn's first.
 *   smoke  chimney tops.   steam  the pie seller's cauldron.
 *   flags  nothing to do: flags, banners, awnings, laundry and leaves sway in the material.
 *   update moves the barge along the canal; call it every frame with the frame time and the running time in seconds.
 */
export function buildWorld(seed = 1, options = {}) {
  const house = options.style === 'halls' ? buildHall : buildHouse;   // 'halls': East Asian halls in place of the timber-framed houses
  const t0 = performance.now(), s = seed === 1 ? REFERENCE_SEED : seed;
  const plan = new TownPlan(s), rng = plan._rng;      // one stream of random numbers lays out the plan and then builds it
  const lamps = [], chimneys = [], steam = [], hearths = [], spinners = [];
  const feat = {
    chimneys, steam, hearths,
    lamp(p, range = 7, hearth = false, kind = 'street') { lamps.push({ x: p[0], y: p[1], z: p[2], color: hearth ? HEARTH : LAMP, range, kind }); },
    /** Something that turns: `build(batches)` draws it about its own z axis; it stands at `pos` with that axis heading `yawDeg`. */
    spinner(pos, yawDeg, speed, build) { spinners.push({ pos, yawDeg, speed, build }); },
    poi(p, kind) { plan.pointsOfInterest.push({ x: p[0], y: p[1], z: p[2], kind }); },
  };

  const w = new WorldBatches(uvScaleOf);
  buildGround(w, plan);
  buildCanal(w, plan, feat, rng);
  for (const h of plan._houses) { house(w, h, feat); w.place(IDENT); buildYard(w, plan, h); }
  w.place(IDENT);
  if (options.style !== 'halls') buildLandmarks(w, plan, feat);
  buildKeep(w, plan, feat, rng);
  for (const st of plan._stalls) buildStall(w, st, feat, new Rng(st.trade * 131 + 7));
  w.place(IDENT);
  buildSquareFurniture(w, plan, feat, rng);
  buildGreenery(w, plan, rng, new WorldBatches(uvScaleOf));
  const quarters = buildQuarters(plan, feat, () => new WorldBatches(uvScaleOf));

  const group = new THREE.Group(); group.name = 'town';
  const look = makeLook(plan);
  w.commit(group, look);
  for (const q of quarters) { q.group = new THREE.Group(); q.group.name = 'quarter ' + q.id; q.w.commit(q.group, look); group.add(q.group); }

  // the barge that drifts down the canal and comes round again
  const bw = new WorldBatches(uvScaleOf); buildBarge(bw, new Rng(5));
  const barge = new THREE.Group(); barge.name = 'barge'; barge.rotation.order = 'YXZ'; bw.commit(barge, look); group.add(barge);
  // mill wheel and windmill sails
  for (const sp of spinners) {
    const sw = new WorldBatches(uvScaleOf); sp.build(sw);
    const holder = new THREE.Group(); holder.name = 'spinner'; holder.position.set(sp.pos[0], sp.pos[1], sp.pos[2]); holder.rotation.y = sp.yawDeg * DEG;
    sp.wheel = new THREE.Group(); sw.commit(sp.wheel, look); holder.add(sp.wheel); group.add(holder);
  }
  const canal = plan._canalSmooth, mid = (canal.length - 1) * 2;
  const update = (dt, time) => {
    for (const sp of spinners) sp.wheel.rotation.z = time * sp.speed;
    const sAlong = ((time * 0.55) % 260 + 260) % 260 - 130 + mid;
    const i = Math.min(canal.length - 2, Math.max(0, Math.floor(sAlong / 4))), u = sAlong / 4 - i, a = canal[i], b = canal[i + 1];
    barge.position.set(a[0] + (b[0] - a[0]) * u + 1.4, WATER_LEVEL + Math.sin(time * 1.1) * 0.02, a[1] + (b[1] - a[1]) * u);
    barge.rotation.set(Math.sin(time * 0.9) * 0.8 * DEG, Math.atan2(b[0] - a[0], b[1] - a[1]), Math.sin(time * 1.3) * 1.1 * DEG);
  };
  update(0, 0);

  // collision, then make sure everything the plan hands out stands on free ground
  plan.bakeCollision();
  settle(plan);

  plan.pointsOfInterest.push({ x: 0, y: 1.3, z: 0, kind: 'duel' }, { x: plan.inn.table.x, y: 1.0, z: plan.inn.table.z, kind: 'supper' });
  for (const h of hearths) plan.pointsOfInterest.push({ x: h[0], y: h[1], z: h[2], kind: 'fire' });
  lamps.push({ x: plan.inn.table.x, y: 1.3, z: plan.inn.table.z, color: HEARTH, range: 5, kind: 'candle' });
  const near = l => Math.min(Math.hypot(l.x, l.z), Math.hypot(l.x - plan.inn.table.x, l.z - plan.inn.table.z) + 6) - (l.kind === 'forge' || l.kind === 'candle' ? 30 : 0);
  lamps.sort((a, b) => near(a) - near(b));

  let triangles = 0, vertices = 0, meshes = 0;
  group.traverse(o => { if (o.isMesh) { meshes++; triangles += o.geometry.index.count / 3; vertices += o.geometry.attributes.position.count; } });
  return {
    group, plan, lamps,
    smoke: chimneys.map(p => ({ x: p[0], y: p[1], z: p[2] })),
    steam: steam.map(p => ({ x: p[0], y: p[1], z: p[2] })),
    flags: null,
    update,
    stats: { buildMs: Math.round(performance.now() - t0), meshes, triangles, vertices, houses: plan._houses.length },
  };
}

// Nudge the places people are sent to (graph nodes, beats, work and chat spots) off anything solid.
function settle(plan) {
  const fix = (p, r) => { for (let i = 0; i < 6 && plan.blocked(p.x, p.z, r + 0.05); i++) { const q = plan.constrain(p.x, p.z, r + 0.15); p.x = q.x; p.z = q.z; } };
  plan.nodes.forEach((p, i) => { fix(p, 0.7); plan._nodes[i][0] = p.x; plan._nodes[i][1] = p.z; });
  for (const p of plan.workSpots) fix(p, 0.4);
  for (const p of plan.chatSpots) fix(p, 0.9);
  for (const p of plan.keep.guardPosts) fix(p, 0.4);
  for (const s of plan.stalls) { fix(s.keeper, 0.3); for (const b of s.browse) fix(b, 0.3); }
  fix(plan.ambient.cat, 0.2);
  for (const sp of plan.spawnPoints) { const n = plan.nodes[sp.node]; sp.x = n.x; sp.z = n.z; }
}

export { TownPlan };
