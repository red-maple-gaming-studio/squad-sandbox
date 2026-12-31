// Loads what the offline tools baked: the character parts (glTF), the two rigs, the motion clips and the textures.
import * as THREE from '../../vendor/three.module.js';
import { rigFromGltf, parseClips } from './rig.js';

const COMPONENT = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/** Reads a binary glTF file: its JSON and a function that returns an accessor's data as a typed array. */
function parseGlb(buffer) {
  const dv = new DataView(buffer), jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLen))), binStart = 20 + jsonLen + 8;
  const accessor = i => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = COMPONENT[a.componentType];
    return new T(buffer.slice(binStart + (v.byteOffset || 0) + (a.byteOffset || 0), binStart + (v.byteOffset || 0) + (a.byteOffset || 0) + a.count * WIDTH[a.type] * T.BYTES_PER_ELEMENT));
  };
  return { json, accessor };
}

const TEXTURES = ['eye_brown', 'hair_1', 'hair_2', 'human_female', 'human_male', 'peasant', 'peasant_2', 'peasant_3', 'ranger', 'ranger_2', 'ranger_3'];

/**
 * @param {string} base folder of the baked assets (with a trailing slash)
 * @returns {Promise<{rigs: {M: Rig, F: Rig}, clips: {M, F}, parts: Object<string, THREE.BufferGeometry>, tex: Object<string, THREE.Texture>}>}
 */
export async function loadCharacterAssets(base) {
  const get = async f => { const r = await fetch(base + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer(); };
  const loader = new THREE.TextureLoader();
  const texture = name => new Promise((ok, fail) => loader.load(`${base}tex/${name}.webp`, t => {
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ok(t);   // glTF texture coordinates start at the top
  }, undefined, () => fail(new Error('texture ' + name))));
  const [glb, mocapM, mocapF, ...texs] = await Promise.all([get('characters.glb'), get('mocap-m.bin'), get('mocap-f.bin'), ...TEXTURES.map(texture)]);
  const { json, accessor } = parseGlb(glb);
  const parts = {};
  for (const mesh of json.meshes) {
    const p = mesh.primitives[0], g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(accessor(p.attributes.POSITION), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(accessor(p.attributes.NORMAL), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(accessor(p.attributes.TEXCOORD_0), 2));
    g.setAttribute('boneIndex', new THREE.BufferAttribute(accessor(p.attributes.JOINTS_0), 4));
    g.setAttribute('boneWeight', new THREE.BufferAttribute(accessor(p.attributes.WEIGHTS_0), 4, true));
    g.setIndex(new THREE.BufferAttribute(accessor(p.indices), 1));
    parts[mesh.name] = g;
  }
  const tex = {}; TEXTURES.forEach((n, i) => { tex[n] = texs[i]; });
  return { rigs: { M: rigFromGltf(json, 'Rig_M'), F: rigFromGltf(json, 'Rig_F') }, clips: { M: parseClips(mocapM), F: parseClips(mocapF) }, parts, tex };
}
