// Throwaway test page for the static world: a high three-quarter camera through a long lens, a warm sun with
// shadows, and a few keys. Not part of the game.
//   drag: pan   wheel: zoom   Q/E: turn   N: afternoon or dusk   G: show the walking graph and blocked ground
//   URL: ?x=0&z=0&d=150&yaw=28&pitch=45&dusk=1&debug=1&seed=1
import * as THREE from '../../vendor/three.module.js';
import { shared } from '../render/materials.js';
import { buildWorld } from './index.js';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(20, innerWidth / innerHeight, 2, 1600);
const sun = new THREE.DirectionalLight(0xffffff, 1), sky = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target, sky);

const world = buildWorld(num('seed', 1));
scene.add(world.group);
const lampLights = world.lamps.slice(0, 24).map(l => { const p = new THREE.PointLight(l.color, 0, l.range * 1.6, 1.6); p.position.set(l.x, l.y, l.z); scene.add(p); return p; });

const view = { x: num('x', 0), z: num('z', 2), d: num('d', 150), yaw: num('yaw', 28), pitch: num('pitch', 45), dusk: num('dusk', 0) };
function applyView() {
  const yaw = view.yaw * Math.PI / 180, pitch = view.pitch * Math.PI / 180, f = new THREE.Vector3(view.x, 1, view.z);
  camera.position.set(f.x - Math.sin(yaw) * Math.cos(pitch) * view.d, f.y + Math.sin(pitch) * view.d, f.z - Math.cos(yaw) * Math.cos(pitch) * view.d);
  camera.lookAt(f); camera.near = Math.max(1, view.d * 0.1); camera.far = view.d + 900; camera.updateProjectionMatrix();
  const k = view.dusk, elev = (31 - 22 * k) * Math.PI / 180, az = (236 + 26 * k) * Math.PI / 180;
  const toSun = new THREE.Vector3(-Math.cos(elev) * Math.sin(az), Math.sin(elev), -Math.cos(elev) * Math.cos(az));
  // the reference lighting: a strong warm sun over a weak cool sky (linear values; three's matt surfaces divide by pi)
  const S = THREE.SRGBColorSpace, mixc = (c, a, b) => c.setRGB(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, S);
  mixc(sun.color, [1.36, 1.12, 0.80], [0.62, 0.30, 0.20]); sun.intensity = Math.PI;
  mixc(sky.color, [0.40, 0.47, 0.62], [0.17, 0.20, 0.38]); mixc(sky.groundColor, [0.40, 0.34, 0.31], [0.13, 0.12, 0.20]); sky.intensity = Math.PI;
  scene.background = mixc(new THREE.Color(), [0.90, 0.80, 0.66], [0.25, 0.22, 0.36]);
  const r = Math.min(220, Math.max(30, view.d * 0.42)), c = sun.shadow.camera;
  sun.target.position.copy(f); sun.position.copy(f).addScaledVector(toSun, 400);
  c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 50; c.far = 800; c.updateProjectionMatrix();
  shared.uDusk.value = k; for (const l of lampLights) l.intensity = k * 40;
}

// the walking graph and the blocked ground, for checking the plan against the town
const debug = new THREE.Group(); debug.visible = !!num('debug', 0); scene.add(debug);
{
  const plan = world.plan, pts = [];
  for (const [a, b] of plan.edges) pts.push(plan.nodes[a].x, 0.5, plan.nodes[a].z, plan.nodes[b].x, 0.5, plan.nodes[b].z);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  debug.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x1040ff, depthTest: false })));
  const bp = [];
  for (let z = -170; z <= 170; z += 1) for (let x = -170; x <= 170; x += 1) if (plan.blocked(x, z, 0.3)) bp.push(x, 0.3, z);
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
  debug.add(new THREE.Points(bg, new THREE.PointsMaterial({ color: 0xff2020, size: 0.6, depthTest: false })));
  const sp = [];
  const mark = (p) => sp.push(p.x, 0.6, p.z);
  plan.stalls.forEach(s => { mark(s.keeper); s.browse.forEach(mark); }); plan.workshops.forEach(s => mark(s.work)); plan.inn.seats.forEach(mark);
  plan.spawnPoints.forEach(mark); plan.guardBeats.forEach(b => b.points.forEach(mark)); plan.chatSpots.forEach(mark); plan.workSpots.forEach(mark); plan.caravan.route.forEach(mark);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  debug.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x20ff40, size: 0.9, depthTest: false })));
}

const hud = document.getElementById('hud');
let last = performance.now(), frames = 0, fps = 0, fpsT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; frames++; fpsT += dt;
  if (fpsT > 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; }
  shared.uTime.value = now / 1000; world.update(dt, now / 1000);
  applyView(); renderer.render(scene, camera);
  const i = renderer.info.render;
  window.__info = { calls: i.calls, triangles: i.triangles, fps, stats: world.stats, lamps: world.lamps.length, smoke: world.smoke.length };
  hud.textContent = `build ${world.stats.buildMs} ms   meshes ${world.stats.meshes}   ${world.stats.triangles} triangles in the world\ndraw calls ${i.calls}   triangles drawn ${i.triangles}   ${fps.toFixed(0)} fps\nhouses ${world.stats.houses}   lamps ${world.lamps.length}   chimneys ${world.smoke.length}`;
  requestAnimationFrame(frame);
}
window.__world = world; window.__view = view; window.__hud = hud; window.__debug = debug;
requestAnimationFrame(frame);

addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; });
addEventListener('wheel', e => { view.d = Math.min(520, Math.max(9, view.d * Math.pow(1.0015, e.deltaY))); });
addEventListener('keydown', e => {
  if (e.key === 'q') view.yaw += 8; if (e.key === 'e') view.yaw -= 8; if (e.key === 'n') view.dusk = view.dusk ? 0 : 1; if (e.key === 'g') debug.visible = !debug.visible;
  if (e.key === 'r') view.pitch = Math.min(85, view.pitch + 5); if (e.key === 'f') view.pitch = Math.max(15, view.pitch - 5);
});
let drag = null;
addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; });
addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', e => {
  if (!drag) return; const k = view.d * 0.0011, dx = (e.clientX - drag[0]) * k, dy = (e.clientY - drag[1]) * k, yaw = view.yaw * Math.PI / 180; drag = [e.clientX, e.clientY];
  view.x += -Math.cos(yaw) * dx * -1 * -1 + Math.sin(yaw) * dy; view.z += Math.sin(yaw) * dx + Math.cos(yaw) * dy;
});
