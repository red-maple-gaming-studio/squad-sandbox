// Converts the Quaternius character FBX files into one glTF file the town page loads.
//
//   node tools/town/convert-models.mjs [path to the Unity project, default D:/code/3Dtest]
//
// Steps: FBX2glTF turns each FBX into a .glb (temporary); this script then bakes every part into the rest pose in
// model space (metres, Y up, facing +Z), mirrors it left to right, renumbers the bone indices to one rig per sex, splits the body skin into
// regions (so the page draws only the skin an outfit leaves uncovered) and writes town/assets/characters.glb.
// The colour textures are resized and written as WebP next to it.
//
// Why mirrored: the town is a port of a Unity project, and Unity's space is left-handed. The page keeps Unity's
// numbers (x, z and every hand-keyed pose) and reads them as three.js's right-handed space, so the whole town is the
// mirror image of the Unity one. The characters are mirrored here to match: a left hand stays a left hand.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import sharp from 'sharp';
import { readGlb, GlbWriter } from './glb.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../..');
const unity = process.argv[2] || 'D:/code/3Dtest';
const MODELS = path.join(unity, 'Assets/ThirdParty/Quaternius/Models'), TEX = path.join(unity, 'Assets/ThirdParty/Quaternius/Textures');
const OUT = path.join(repo, 'town/assets');
const FBX2GLTF = path.join(repo, 'node_modules/fbx2gltf/bin', os.type(), os.type() === 'Windows_NT' ? 'FBX2glTF.exe' : 'FBX2glTF');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'town-models-'));

// body regions by the bone a vertex follows most (same table as the Unity version)
const REGIONS = [
  ['Head', ['Head', 'neck_01']], ['Chest', ['spine_03', 'clavicle']], ['Torso', ['pelvis', 'spine_01', 'spine_02', 'root']],
  ['UpperArm', ['upperarm']], ['Forearm', ['lowerarm']], ['Hand', ['hand', 'index', 'middle', 'ring', 'pinky', 'thumb']],
  ['Thigh', ['thigh']], ['Calf', ['calf']], ['Foot', ['foot', 'ball']],
];
const regionOf = bone => { for (const [r, bones] of REGIONS) for (const b of bones) if (bone.startsWith(b)) return r; return 'Torso'; };

function convert(name) {
  const out = path.join(tmp, name);
  execFileSync(FBX2GLTF, ['--binary', '--input', path.join(MODELS, name + '.fbx'), '--output', out], { stdio: 'ignore' });
  return load(out + '.glb');
}

/** A converted file with the world matrix of every node. */
function load(file) {
  const g = readGlb(file), nodes = g.json.nodes, parent = new Array(nodes.length).fill(-1);
  nodes.forEach((n, i) => (n.children || []).forEach(c => { parent[c] = i; }));
  const world = new Array(nodes.length);
  const local = n => n.matrix ? new THREE.Matrix4().fromArray(n.matrix) : new THREE.Matrix4().compose(
    new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1])));
  const solve = i => world[i] || (world[i] = parent[i] < 0 ? local(nodes[i]) : solve(parent[i]).clone().multiply(local(nodes[i])));
  nodes.forEach((_, i) => solve(i));
  return { ...g, nodes, parent, world };
}

/** The rig of a base character: bones in depth-first order, rest pose in metres with scale removed. */
function buildRig(file, flip) {
  const rootNode = file.nodes.findIndex(n => n.name === 'root');
  const order = []; (function walk(i) { order.push(i); (file.nodes[i].children || []).forEach(walk); })(rootNode);
  const rig = { names: [], parents: [], worldPos: [], worldRot: [], localPos: [], localRot: [] };
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (const n of order) {
    file.world[n].decompose(p, q, s);
    rig.names.push(file.nodes[n].name); rig.parents.push(n === rootNode ? -1 : order.indexOf(file.parent[n]));
    const wp = p.clone().applyQuaternion(flip), wq = flip.clone().multiply(q).normalize();
    rig.worldPos.push(wp.set(-wp.x, wp.y, wp.z)); rig.worldRot.push(wq.set(wq.x, -wq.y, -wq.z, wq.w));   // mirrored
  }
  for (let i = 0; i < order.length; i++) {
    const pa = rig.parents[i];
    if (pa < 0) { rig.localPos.push(rig.worldPos[i].clone()); rig.localRot.push(rig.worldRot[i].clone()); continue; }
    const inv = rig.worldRot[pa].clone().invert();
    rig.localPos.push(rig.worldPos[i].clone().sub(rig.worldPos[pa]).applyQuaternion(inv)); rig.localRot.push(inv.multiply(rig.worldRot[i]).normalize());
  }
  return rig;
}

/** Bake one skinned mesh of a converted file into the rest pose. region: keep only that body region's triangles. */
function bakeMesh(file, nodeIndex, rig, flip, region) {
  const node = file.nodes[nodeIndex], skin = file.json.skins[node.skin], mesh = file.json.meshes[node.mesh];
  const ibm = file.accessor(skin.inverseBindMatrices);
  const skinMat = skin.joints.map((j, k) => file.world[j].clone().multiply(new THREE.Matrix4().fromArray(ibm, k * 16)));
  const remap = skin.joints.map(j => Math.max(0, rig.names.indexOf(file.nodes[j].name)));
  const jointName = skin.joints.map(j => file.nodes[j].name);
  const P = [], N = [], UV = [], J = [], W = [], I = [];
  for (const prim of mesh.primitives) {
    const pos = file.accessor(prim.attributes.POSITION), nrm = file.accessor(prim.attributes.NORMAL), uv = prim.attributes.TEXCOORD_0 !== undefined ? file.accessor(prim.attributes.TEXCOORD_0) : null;
    const jn = file.accessor(prim.attributes.JOINTS_0), wt = file.accessor(prim.attributes.WEIGHTS_0), idx = file.accessor(prim.indices);
    const wtScale = wt instanceof Float32Array ? 1 : wt instanceof Uint8Array ? 1 / 255 : 1 / 65535;
    const count = pos.length / 3, base = P.length / 3, vertRegion = new Array(count);
    const v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const w = [0, 1, 2, 3].map(k => wt[i * 4 + k] * wtScale), sum = w[0] + w[1] + w[2] + w[3] || 1;
      a.set(0, 0, 0); b.set(0, 0, 0);
      let top = 0;
      for (let k = 0; k < 4; k++) {
        if (w[k] <= 0) continue;
        if (w[k] > w[top]) top = k;
        const m = skinMat[jn[i * 4 + k]];
        a.addScaledVector(v.fromArray(pos, i * 3).applyMatrix4(m), w[k] / sum);
        b.addScaledVector(n.fromArray(nrm, i * 3).transformDirection(m), w[k] / sum);
      }
      a.applyQuaternion(flip); b.applyQuaternion(flip).normalize(); a.x = -a.x; b.x = -b.x;   // mirrored
      P.push(a.x, a.y, a.z); N.push(b.x, b.y, b.z); UV.push(uv ? uv[i * 2] : 0, uv ? uv[i * 2 + 1] : 0);
      // four strongest bones, weights as bytes that add up to 255
      const bytes = w.map(x => Math.round(x / sum * 255)); bytes[top] += 255 - (bytes[0] + bytes[1] + bytes[2] + bytes[3]);
      for (let k = 0; k < 4; k++) { J.push(bytes[k] > 0 ? remap[jn[i * 4 + k]] : 0); W.push(bytes[k]); }
      vertRegion[i] = regionOf(jointName[jn[i * 4 + top]]);
    }
    for (let i = 0; i < idx.length; i += 3) {
      if (region) { const hit = (vertRegion[idx[i]] === region) + (vertRegion[idx[i + 1]] === region) + (vertRegion[idx[i + 2]] === region); if (hit < 2) continue; }
      I.push(base + idx[i], base + idx[i + 2], base + idx[i + 1]);   // mirrored: the winding turns round
    }
  }
  if (!I.length) return null;
  // drop unused vertices
  const used = new Int32Array(P.length / 3).fill(-1), o = { p: [], n: [], uv: [], j: [], w: [], i: [] };
  for (const k of I) {
    if (used[k] < 0) { used[k] = o.p.length / 3; o.p.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); o.n.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]); o.uv.push(UV[k * 2], UV[k * 2 + 1]); for (let c = 0; c < 4; c++) { o.j.push(J[k * 4 + c]); o.w.push(W[k * 4 + c]); } }
    o.i.push(used[k]);
  }
  return { position: new Float32Array(o.p), normal: new Float32Array(o.n), uv: new Float32Array(o.uv), joints: new Uint8Array(o.j), weights: new Uint8Array(o.w), index: o.p.length / 3 > 65535 ? new Uint32Array(o.i) : new Uint16Array(o.i) };
}

const out = new GlbWriter(), json = out.json;
json.nodes = []; json.meshes = []; json.skins = []; json.scenes = [{ nodes: [] }]; json.scene = 0;
const report = [];

function addPart(id, m, skinIndex) {
  if (!m) return;
  json.meshes.push({ name: id, primitives: [{ attributes: {
    POSITION: out.add(m.position, 'VEC3', { target: 34962, minMax: true }), NORMAL: out.add(m.normal, 'VEC3', { target: 34962 }), TEXCOORD_0: out.add(m.uv, 'VEC2', { target: 34962 }),
    JOINTS_0: out.add(m.joints, 'VEC4', { target: 34962 }), WEIGHTS_0: out.add(m.weights, 'VEC4', { target: 34962, normalized: true }),
  }, indices: out.add(m.index, 'SCALAR', { target: 34963 }) }] });
  json.nodes.push({ name: id, mesh: json.meshes.length - 1, skin: skinIndex });
  json.scenes[0].nodes.push(json.nodes.length - 1);
  report.push(`${id.padEnd(26)} ${String(m.position.length / 3).padStart(6)} verts ${String(m.index.length / 3).padStart(6)} tris`);
}

for (const sex of ['Male', 'Female']) {
  const p = sex[0], base = convert('Base_' + sex);
  // which way does the converted model face? toes ahead of the ankle along +Z is what the page expects
  const noFlip = new THREE.Quaternion(), probe = buildRig(base, noFlip);
  const toe = probe.worldPos[probe.names.indexOf('ball_l')].z - probe.worldPos[probe.names.indexOf('foot_l')].z;
  const flip = toe >= 0 ? noFlip : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const rig = buildRig(base, flip);
  report.push(`  left thigh x ${rig.worldPos[rig.names.indexOf('thigh_l')].x.toFixed(3)} (negative = Unity's side)`);
  const n = rig.names.length, first = json.nodes.length;
  for (let i = 0; i < n; i++) json.nodes.push({ name: rig.names[i], translation: rig.localPos[i].toArray(), rotation: rig.localRot[i].toArray() });
  for (let i = 0; i < n; i++) if (rig.parents[i] >= 0) (json.nodes[first + rig.parents[i]].children ||= []).push(first + i);
  json.nodes.push({ name: 'Rig_' + p, children: [first] }); json.scenes[0].nodes.push(json.nodes.length - 1);
  const ibm = new Float32Array(n * 16), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) m.compose(rig.worldPos[i], rig.worldRot[i], one).invert().toArray(ibm, i * 16);
  json.skins.push({ name: 'Rig_' + p, joints: rig.names.map((_, i) => first + i), skeleton: first, inverseBindMatrices: out.add(ibm, 'MAT4') });
  const skin = json.skins.length - 1;
  report.push(`${sex}: ${n} bones, facing ${toe >= 0 ? '+Z' : '-Z (turned round)'}, pelvis height ${rig.worldPos[rig.names.indexOf('pelvis')].y.toFixed(3)} m, head joint ${rig.worldPos[rig.names.indexOf('Head')].y.toFixed(3)} m`);

  base.nodes.forEach((node, i) => {
    if (node.mesh === undefined) return;
    const name = node.name;
    if (name.includes('Human_Body')) for (const [r] of REGIONS) addPart(`${p}_Skin_${r}`, bakeMesh(base, i, rig, flip, r), skin);
    else if (name.includes('Hair')) addPart(`${p}_Hair`, bakeMesh(base, i, rig, flip), skin);
    else if (name.includes('Eyes')) addPart(`${p}_Eyes`, bakeMesh(base, i, rig, flip), skin);
    else if (name.includes('Eyebrows')) addPart(`${p}_Brows`, bakeMesh(base, i, rig, flip), skin);
  });
  for (const outfit of ['Peasant', 'Ranger']) {
    const file = convert(`${sex}_${outfit}`);
    file.nodes.forEach((node, i) => {
      if (node.mesh === undefined) return;
      const part = node.name.startsWith(`${sex}_${outfit}_`) ? node.name.slice(`${sex}_${outfit}_`.length) : node.name;
      addPart(`${p}_${outfit}_${part}`, bakeMesh(file, i, rig, flip), skin);
    });
  }
}
fs.mkdirSync(OUT, { recursive: true });
out.write(path.join(OUT, 'characters.glb'));

// colour textures: 1024 px WebP (the page brightens the dark outfit textures in its shader)
fs.mkdirSync(path.join(OUT, 'tex'), { recursive: true });
for (const f of fs.readdirSync(TEX).filter(f => f.endsWith('.png') && !/Regular_.*Dark/.test(f))) {
  const dst = path.join(OUT, 'tex', f.replace(/^T_/, '').replace(/_BaseColor/, '').replace('.png', '.webp').toLowerCase());
  const meta = await sharp(path.join(TEX, f)).metadata();
  await sharp(path.join(TEX, f)).resize({ width: Math.min(1024, meta.width), height: Math.min(1024, meta.height) }).webp({ quality: 88 }).toFile(dst);
  report.push(`texture ${path.basename(dst)} from ${meta.width}x${meta.height}`);
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(report.join('\n'));
console.log(`characters.glb ${(fs.statSync(path.join(OUT, 'characters.glb')).size / 1e6).toFixed(2)} MB`);
