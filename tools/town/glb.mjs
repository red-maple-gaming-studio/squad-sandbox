// Minimal reader and writer for binary glTF (.glb), enough for the character parts.
import fs from 'node:fs';

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export function readGlb(path) {
  const buf = fs.readFileSync(path);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const bin = buf.subarray(binStart, binStart + buf.readUInt32LE(20 + jsonLen));
  const accessor = i => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], n = SIZE[a.type], T = COMP[a.componentType];
    const stride = v.byteStride || n * T.BYTES_PER_ELEMENT, base = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0);
    const out = new T(a.count * n), dv = new DataView(bin.buffer, base);
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[get](k * stride + c * T.BYTES_PER_ELEMENT, true);
    return out;
  };
  return { json, accessor };
}

/** Collects typed arrays into one buffer and writes a .glb. */
export class GlbWriter {
  constructor() { this.chunks = []; this.length = 0; this.json = { asset: { version: '2.0', generator: 'squad-sandbox town tools' }, buffers: [], bufferViews: [], accessors: [] }; }
  add(array, type, { target, minMax = false, normalized = false } = {}) {
    const pad = (4 - (this.length % 4)) % 4;
    if (pad) { this.chunks.push(Buffer.alloc(pad)); this.length += pad; }
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    this.json.bufferViews.push({ buffer: 0, byteOffset: this.length, byteLength: bytes.length, ...(target ? { target } : {}) });
    this.chunks.push(bytes); this.length += bytes.length;
    const n = SIZE[type], componentType = +Object.keys(COMP).find(k => array instanceof COMP[k]);
    const acc = { bufferView: this.json.bufferViews.length - 1, componentType, count: array.length / n, type, ...(normalized ? { normalized: true } : {}) };
    if (minMax) {
      acc.min = Array(n).fill(Infinity); acc.max = Array(n).fill(-Infinity);
      for (let i = 0; i < array.length; i++) { const c = i % n; if (array[i] < acc.min[c]) acc.min[c] = array[i]; if (array[i] > acc.max[c]) acc.max[c] = array[i]; }
    }
    this.json.accessors.push(acc);
    return this.json.accessors.length - 1;
  }
  write(path) {
    const pad = (4 - (this.length % 4)) % 4; if (pad) { this.chunks.push(Buffer.alloc(pad)); this.length += pad; }
    this.json.buffers = [{ byteLength: this.length }];
    let js = Buffer.from(JSON.stringify(this.json), 'utf8'); const jp = (4 - (js.length % 4)) % 4; if (jp) js = Buffer.concat([js, Buffer.alloc(jp, 0x20)]);
    const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + this.length, 8);
    const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
    const bh = Buffer.alloc(8); bh.writeUInt32LE(this.length, 0); bh.writeUInt32LE(0x004e4942, 4);
    fs.writeFileSync(path, Buffer.concat([head, jh, js, bh, ...this.chunks]));
  }
}
