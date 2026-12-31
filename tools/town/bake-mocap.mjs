// Retargets the CMU motion-capture BVH takes onto the two character rigs and writes compact clip sets the town
// page loads (town/assets/mocap-m.bin and mocap-f.bin). Port of the Unity version's MocapBaker.cs.
//
//   node tools/town/bake-mocap.mjs [path to the Unity project, default D:/code/3Dtest]
//
// Rotations are transferred in world space; legs are then re-solved so ankles follow the recorded (scaled) ankle
// paths exactly, which keeps planted feet planted on the new proportions.
//
// File layout (little endian): "TMC1", clip count u32, bone count u32, then per clip: name length u8, name (ASCII),
// padding to 4 bytes, frames u32, fps f32, loop u32, speed f32 (m/s, loops only), hips f32 x 3 per frame,
// rotations i16 x 4 per bone per frame (x y z w, / 32767), contact u8 per frame (bit 0 left foot planted, bit 1
// right), padding to 4 bytes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readGlb } from './glb.mjs';
import { V3, Q, RAD } from '../../town/src/core/umath.js';
import { Pose, ANIM_BONES, rigFromGltf } from '../../town/src/people/rig.js';

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../..');
const unity = process.argv[2] || 'D:/code/3Dtest', SRC = path.join(unity, 'MocapSource'), OUT = path.join(repo, 'town/assets');

const WALK = 'walk', INPLACE = 'inplace';
// file, clip name, kind (the take-to-clip table of the Unity version; takes the town does not use are left out)
const TAKES = [
  ['07_01', 'walk_a', WALK], ['08_01', 'walk_b', WALK], ['35_01', 'walk_c', WALK], ['39_01', 'walk_d', WALK], ['16_15', 'walk_e', WALK], ['12_01', 'walk_f', WALK],
  ['05_01', 'walk_g', WALK], ['06_01', 'walk_h', WALK], ['10_04', 'walk_i', WALK], ['43_01', 'walk_j', WALK], ['45_01', 'walk_k', WALK], ['46_01', 'walk_l', WALK],
  ['07_04', 'walk_slow_a', WALK], ['08_04', 'walk_slow_b', WALK], ['37_01', 'walk_slow_c', WALK],
  ['17_08', 'walk_heavy', WALK], ['17_05', 'walk_hobble', WALK], ['17_06', 'walk_jaunty', WALK], ['70_03', 'walk_carry', WALK], ['15_01', 'walk_wander', WALK],
  ['77_02', 'stand_a', INPLACE], ['77_01', 'look_around', INPLACE], ['40_10', 'wait_a', INPLACE], ['40_11', 'wait_b', INPLACE],
  ['18_08', 'talk_a', INPLACE], ['19_08', 'talk_b', INPLACE], ['22_21', 'talk_c', INPLACE], ['23_21', 'talk_d', INPLACE],
  ['74_12', 'thinker', INPLACE], ['13_14', 'laugh_a', INPLACE], ['14_17', 'laugh_b', INPLACE], ['79_70', 'laugh_c', INPLACE], ['13_26', 'wave', INPLACE],
  ['15_06', 'reach', INPLACE], ['26_09', 'pickup', INPLACE], ['79_01', 'chop_wood', INPLACE], ['79_55', 'sweep_a', INPLACE], ['13_23', 'sweep_b', INPLACE],
  ['62_07', 'hammer_a', INPLACE], ['62_10', 'hammer_b', INPLACE], ['62_12', 'drink_stand', INPLACE], ['80_05', 'dig', INPLACE], ['79_10', 'chop_onions', INPLACE],
  ['13_20', 'wipe', INPLACE], ['79_89', 'hold_baby', INPLACE], ['42_01', 'stretch', INPLACE],
  ['13_04', 'sit_chin', INPLACE], ['14_30', 'sit_ankle', INPLACE], ['75_19', 'sit_medium', INPLACE], ['79_12', 'sit_eat', INPLACE], ['79_42', 'sit_soup', INPLACE],
  ['79_38', 'drink_water', INPLACE], ['22_13', 'pass_drink_a', INPLACE], ['23_13', 'pass_drink_b', INPLACE], ['13_09', 'drink_soda', INPLACE],
  ['18_12', 'friends_a', INPLACE], ['19_12', 'friends_b', INPLACE],
];
const SOURCE_FOR_ANIM = ['Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck1', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
// bones whose rest direction is matched to the source rest direction (limbs); the rest assume an upright rest pose
const ALIGN_DIR = ANIM_BONES.map((_, k) => k >= 6);
const WALK_FPS = 30, INPLACE_FPS = 24, INPLACE_MAX_SECONDS = 16;

function parseBvh(file) {
  const tok = fs.readFileSync(file, 'utf8').split(/\s+/).filter(Boolean);
  const b = { names: [], parents: [], offsets: [], channels: [], channelStart: [], stride: 0, frames: 0, frameTime: 0, data: null };
  const stack = []; let cur = -1, endSite = false, i = 0;
  for (; i < tok.length; i++) {
    const t = tok[i];
    if (t === 'ROOT' || t === 'JOINT') { b.names.push(tok[++i]); b.parents.push(cur); b.offsets.push(new V3()); b.channels.push([]); b.channelStart.push(0); cur = b.names.length - 1; endSite = false; }
    else if (t === 'End') { i++; endSite = true; }
    else if (t === '{') stack.push(cur);
    else if (t === '}') { stack.pop(); if (endSite) endSite = false; else cur = b.parents[cur]; if (!endSite && stack.length) cur = stack[stack.length - 1]; }
    else if (t === 'OFFSET') { const o = new V3(+tok[i + 1], +tok[i + 2], +tok[i + 3]); i += 3; if (!endSite) b.offsets[cur] = o; }
    else if (t === 'CHANNELS') { const n = +tok[++i], ch = []; for (let k = 0; k < n; k++) { const c = tok[++i]; ch.push((c.endsWith('position') ? 0 : 3) + (c.charCodeAt(0) - 88)); } b.channels[cur] = ch; b.channelStart[cur] = b.stride; b.stride += n; }
    else if (t === 'MOTION') break;
  }
  for (; i < tok.length; i++) { if (tok[i] === 'Frames:') b.frames = +tok[++i]; else if (tok[i] === 'Time:') { b.frameTime = +tok[++i]; i++; break; } }
  b.data = new Float32Array(b.frames * b.stride);
  for (let k = 0; k < b.data.length && i < tok.length; k++, i++) b.data[k] = +tok[i];
  return b;
}

const AXES = [V3.right, V3.up, V3.forward];
/** One frame: world rotations and positions in the source's own (right-handed) space. Rotation channels multiply in channel order. */
function evalBvh(b, frame, rot, pos) {
  const o = frame * b.stride;
  for (let j = 0; j < b.names.length; j++) {
    const p = b.offsets[j].clone(); let q = Q.identity; const ch = b.channels[j], cs = o + b.channelStart[j];
    for (let k = 0; k < ch.length; k++) { const v = b.data[cs + k]; if (ch[k] < 3) { if (ch[k] === 0) p.x = v; else if (ch[k] === 1) p.y = v; else p.z = v; } else q = q.mul(Q.angleAxis(v, AXES[ch[k] - 3])); }
    const par = b.parents[j];
    if (par < 0) { rot[j] = q; pos[j] = p; } else { rot[j] = rot[par].mul(q); pos[j] = pos[par].add(rot[par].rot(p)); }
  }
}
// into the page's space (the Unity project's numbers: mirrored left to right)
const toQ = q => new Q(q.x, -q.y, -q.z, q.w), toV = p => new V3(-p.x, p.y, p.z);

/** True when the body stands in the calibration T-pose on this frame: both arms straight out to the sides. */
function isTPose(b, frame, rot, pos) {
  evalBvh(b, frame, rot, pos);
  const J = n => b.names.indexOf(n), hipsRot = rot[J('Hips')].inverse;
  const out = (a, c) => hipsRot.rot(pos[J(c)].sub(pos[J(a)]).normalized);
  const lu = out('LeftArm', 'LeftForeArm'), ll = out('LeftForeArm', 'LeftHand'), ru = out('RightArm', 'RightForeArm'), rl = out('RightForeArm', 'RightHand');
  return lu.x > 0.9 && ll.x > 0.88 && ru.x < -0.9 && rl.x < -0.88;
}

function retarget(b, rig, name, kind, log) {
  const fps = kind === WALK ? WALK_FPS : INPLACE_FPS, step = Math.max(1, Math.round(1 / fps / b.frameTime)), sj = b.names.length;
  const srot = new Array(sj), spos = new Array(sj);
  // trim the calibration T-pose at either end, and the move out of it
  let f0 = 0, f1 = b.frames; const margin = Math.round(0.7 / b.frameTime);
  // (a single T-pose frame is one the BVH conversion put in front of the take: only that frame goes)
  { let k = 0; while (k < b.frames * 0.4 && isTPose(b, k, srot, spos)) k++;
    if (k > 0) f0 = Math.min(b.frames - 1, k * b.frameTime < 0.2 ? k : k + margin);
    let e = b.frames - 1; while (e > b.frames * 0.6 && isTPose(b, e, srot, spos)) e--;
    const held = b.frames - 1 - e; if (held > 0) f1 = Math.max(f0 + 1, held * b.frameTime < 0.2 ? e + 1 : e - margin); }
  let n = Math.floor((f1 - f0) / step);
  if (kind === INPLACE) n = Math.min(n, INPLACE_MAX_SECONDS * fps);
  if (n < 8) return null;
  const nb = ANIM_BONES.length, src = SOURCE_FOR_ANIM.map(s => b.names.indexOf(s));
  const sHips = src[0], sLFoot = src[16], sRFoot = src[20];

  // rest-pose alignment
  const align = new Array(nb);
  for (let k = 0; k < nb; k++) {
    const tb = rig.animBones[k]; align[k] = rig.restWorldRot[tb];
    if (!ALIGN_DIR[k]) continue;
    const child = b.parents.findIndex(p => p === src[k]); let tchild = -1;
    for (let j = tb + 1; j < rig.subtreeEnd[tb]; j++) if (rig.parent[j] === tb && (tchild < 0 || rig.names[j].startsWith('middle'))) tchild = j;
    if (child < 0 || tchild < 0 || b.offsets[child].sqrMagnitude < 1e-6) continue;
    const sdir = toV(b.offsets[child]).normalized, tdir = rig.restWorldPos[tchild].sub(rig.restWorldPos[tb]).normalized;
    align[k] = Q.fromTo(tdir, sdir).mul(rig.restWorldRot[tb]);
  }
  const srcLeg = b.offsets[src[15]].magnitude + b.offsets[src[16]].magnitude, scale = (rig.thighLen + rig.calfLen) / srcLeg;

  // pass 1: source ankles and hips in metres
  const hips = new Array(n), ankL = new Array(n), ankR = new Array(n), grot = new Array(n * nb);
  for (let i = 0; i < n; i++) {
    evalBvh(b, f0 + i * step, srot, spos);
    hips[i] = toV(spos[sHips]).mul(scale); ankL[i] = toV(spos[sLFoot]).mul(scale); ankR[i] = toV(spos[sRFoot]).mul(scale);
    for (let k = 0; k < nb; k++) grot[i * nb + k] = toQ(srot[src[k]]).mul(align[k]);
  }
  const ys = []; for (let i = 0; i < n; i++) ys.push(ankL[i].y, ankR[i].y);
  ys.sort((x, y) => x - y); const dy = rig.ankleHeight - ys[Math.floor(ys.length * 0.04)];
  for (let i = 0; i < n; i++) { hips[i].y += dy; ankL[i].y += dy; ankR[i].y += dy; }

  // contacts from the recorded ankle paths
  const contact = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1), dt = (c - a) / fps;
    if (ankL[i].y < rig.ankleHeight + 0.045 && ankL[c].sub(ankL[a]).magnitude / dt < 0.32) contact[i] |= 1;
    if (ankR[i].y < rig.ankleHeight + 0.045 && ankR[c].sub(ankR[a]).magnitude / dt < 0.32) contact[i] |= 2;
  }

  // frame of reference: walks get a constant-velocity origin along the mean heading
  let a0 = 0, a1 = n - 1, loop = false, speed = 0, origin, yaw;
  const pelvisInv = rig.restWorldRot[rig.pelvis].inverse;
  if (kind === WALK) {
    // heel strikes: the left ankle is furthest ahead of the hips along the direction of travel
    const head = hips[n - 1].sub(hips[0]).flat().normalized, lead = new Array(n); let leadMax = 0;
    for (let i = 0; i < n; i++) { lead[i] = ankL[i].sub(hips[i]).dot(head); leadMax = Math.max(leadMax, lead[i]); }
    const strikes = [];
    for (let i = Math.max(8, Math.floor(n / 10)); i < n - 3; i++) {
      if (lead[i] < leadMax * 0.55) continue;
      let peak = true;
      for (let k = -8; k <= 8 && peak; k++) { const j = i + k; if (j >= 0 && j < n && k !== 0 && (lead[j] > lead[i] || (lead[j] === lead[i] && k < 0))) peak = false; }
      if (peak) strikes.push(i);
    }
    let best = Infinity;
    for (let s = 0; s + 1 < strikes.length; s++) {
      const i = strikes[s], j = strikes[s + 1], dur = (j - i) / fps;
      if (dur < 0.7 || dur > 1.9) continue;
      // only stretches where the body faces the way it travels at a walking pace (long takes turn, stop and back up)
      const tr = hips[j].sub(hips[i]).flat(), face = k => grot[k * nb].mul(pelvisInv).rot(V3.forward).flat().normalized.dot(tr.normalized);
      if (tr.magnitude / dur < 0.4 || face(i) < 0.8 || face(j) < 0.8 || face((i + j) >> 1) < 0.8) continue;
      let d = Math.abs(hips[i].y - hips[j].y) * 4;
      for (let k = 0; k < nb; k++) d += Q.angle(grot[i * nb].inverse.mul(grot[i * nb + k]), grot[j * nb].inverse.mul(grot[j * nb + k])) * 0.01;
      if (d < best) { best = d; a0 = i; a1 = j; }
    }
    if (best === Infinity) { log.push(`NOCYCLE ${name} strikes=${strikes.length} at ${strikes.join()} n=${n} f0=${f0} f1=${f1} leadMax=${leadMax.toFixed(2)}`); return null; }
    loop = true;
    const travel = hips[a1].sub(hips[a0]).flat();
    speed = travel.magnitude / ((a1 - a0) / fps); yaw = Math.atan2(travel.x, travel.z) * RAD; origin = new V3(hips[a0].x, 0, hips[a0].z);
    // a take where the body does not face the way it travels (walking backwards, turning on the spot), or hardly
    // travels at all, is no use as a walk
    const facing = grot[a0 * nb].mul(pelvisInv).rot(V3.forward).flat().normalized.dot(travel.normalized);
    if (facing < 0.7 || speed < 0.4) { log.push(`NOTAWALK ${name} facing=${facing.toFixed(2)} speed=${speed.toFixed(2)}`); return null; }
  } else {
    // anchor the take to where the body is when it starts, so switching clips never makes a body jump
    let fwd = new V3(), o = new V3(); const m = Math.min(10, n);
    for (let i = 0; i < m; i++) { fwd = fwd.add(grot[i * nb].mul(pelvisInv).rot(V3.forward)); o = o.add(hips[i]); }
    yaw = Math.atan2(fwd.x, fwd.z) * RAD; origin = o.div(m).flat();
  }
  const unYaw = Q.yaw(-yaw), vel = new V3(0, 0, loop ? speed : 0);

  const frames = a1 - a0 + 1, pose = new Pose(rig);
  const clip = { name, frames, fps, loop, speed, hips: new Array(frames), rot: new Array(frames * nb), contact: new Uint8Array(frames) };
  let maxReach = 0, drift = 0, hipSum = 0;
  const world = new Array(rig.count);
  for (let f = 0; f < frames; f++) {
    const i = a0 + f, t = f / fps, back = vel.mul(t);
    const hp = unYaw.rot(hips[i].sub(origin)).sub(back), la = unYaw.rot(ankL[i].sub(origin)).sub(back), ra = unYaw.rot(ankR[i].sub(origin)).sub(back);
    pose.reset(); pose.hips.copy(hp);
    // world rotations -> locals, top-down
    world[0] = rig.restRot[0];
    for (let bi = 1; bi < rig.count; bi++) {
      const k = rig.isAnim[bi];
      if (k >= 0) { world[bi] = unYaw.mul(grot[i * nb + k]); pose.local[bi].copy(world[rig.parent[bi]].inverse.mul(world[bi])); }
      else world[bi] = world[rig.parent[bi]].mul(pose.local[bi]);
    }
    pose.solveWorld(V3.zero, Q.identity, 1);
    const footL = pose.wrot[rig.footL].clone(), footR = pose.wrot[rig.footR].clone();
    const ahead = pose.wrot[rig.pelvis].mul(pelvisInv).rot(V3.forward).mul(0.05);
    const poleL = pose.wpos[rig.calfL].sub(pose.wpos[rig.thighL].add(pose.wpos[rig.footL]).mul(0.5)).add(ahead);
    const poleR = pose.wpos[rig.calfR].sub(pose.wpos[rig.thighR].add(pose.wpos[rig.footR]).mul(0.5)).add(ahead);
    pose.twoBoneIK(rig.thighL, rig.calfL, rig.footL, la, poleL, 1, footL);
    pose.twoBoneIK(rig.thighR, rig.calfR, rig.footR, ra, poleR, 1, footR);
    clip.hips[f] = hp;
    for (let k = 0; k < nb; k++) clip.rot[f * nb + k] = pose.local[rig.animBones[k]].clone();
    clip.contact[f] = contact[i];
    maxReach = Math.max(maxReach, Math.hypot(hp.x, hp.z)); hipSum += hp.y;
    if (f === frames - 1) drift = Math.hypot(hp.x - clip.hips[0].x, hp.z - clip.hips[0].z);
  }
  if (loop) {
    // close the cycle: spread the end-to-start difference across the loop
    const last = frames - 1, dh = clip.hips[0].sub(clip.hips[last]);
    const diff = []; for (let k = 0; k < nb; k++) diff.push(clip.rot[k].mul(clip.rot[last * nb + k].inverse));
    for (let f = 0; f < frames; f++) {
      let u = f / last; u = u * u * (3 - 2 * u);
      clip.hips[f] = clip.hips[f].add(dh.mul(u));
      for (let k = 0; k < nb; k++) clip.rot[f * nb + k] = Q.slerp(Q.identity, diff[k], u).mul(clip.rot[f * nb + k]);
    }
    // centre sideways sway on the path
    const mx = clip.hips.reduce((s, h) => s + h.x, 0) / frames; for (const h of clip.hips) h.x -= mx;
  }
  log.push(`${name.padEnd(14)} frames=${String(frames).padStart(4)} len=${((frames - 1) / fps).toFixed(1).padStart(5)}s trimmed=${(f0 * b.frameTime).toFixed(1)}/${((b.frames - f1) * b.frameTime).toFixed(1)}s loop=${loop ? 1 : 0} speed=${speed.toFixed(2)} reach=${maxReach.toFixed(2)} drift=${drift.toFixed(2)} hipY=${(hipSum / frames).toFixed(2)} scale=${scale.toFixed(4)}`);
  return clip;
}

function write(file, clips) {
  const nb = ANIM_BONES.length, parts = [];
  const head = Buffer.alloc(12); head.write('TMC1', 0, 'ascii'); head.writeUInt32LE(clips.length, 4); head.writeUInt32LE(nb, 8); parts.push(head);
  for (const c of clips) {
    const nameLen = 1 + c.name.length, pad = (4 - (nameLen % 4)) % 4, nm = Buffer.alloc(nameLen + pad); nm.writeUInt8(c.name.length, 0); nm.write(c.name, 1, 'ascii'); parts.push(nm);
    const h = Buffer.alloc(16); h.writeUInt32LE(c.frames, 0); h.writeFloatLE(c.fps, 4); h.writeUInt32LE(c.loop ? 1 : 0, 8); h.writeFloatLE(c.speed, 12); parts.push(h);
    const hips = new Float32Array(c.frames * 3); c.hips.forEach((v, i) => { hips[i * 3] = v.x; hips[i * 3 + 1] = v.y; hips[i * 3 + 2] = v.z; }); parts.push(Buffer.from(hips.buffer));
    const rot = new Int16Array(c.rot.length * 4); c.rot.forEach((q0, i) => { const q = q0.normalized; rot[i * 4] = Math.round(q.x * 32767); rot[i * 4 + 1] = Math.round(q.y * 32767); rot[i * 4 + 2] = Math.round(q.z * 32767); rot[i * 4 + 3] = Math.round(q.w * 32767); }); parts.push(Buffer.from(rot.buffer));
    parts.push(Buffer.from(c.contact)); const cp = (4 - (c.frames % 4)) % 4; if (cp) parts.push(Buffer.alloc(cp));
  }
  fs.writeFileSync(file, Buffer.concat(parts));
}

const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const { json } = readGlb(path.join(OUT, 'characters.glb'));
const parsed = {};
for (const [file] of TAKES) if (!parsed[file] && fs.existsSync(path.join(SRC, file + '.bvh')) && (!only || only.includes(file))) parsed[file] = parseBvh(path.join(SRC, file + '.bvh'));
for (const [skin, tag] of [['Rig_M', 'm'], ['Rig_F', 'f']]) {
  const rig = rigFromGltf(json, skin), clips = [], log = [];
  for (const [file, name, kind] of TAKES) {
    if (!parsed[file]) { if (!only) log.push('MISSING ' + file); continue; }
    try { const c = retarget(parsed[file], rig, name, kind, log); if (c) clips.push(c); } catch (e) { log.push(`FAILED ${name}: ${e.stack}`); }
  }
  const out = path.join(OUT, `mocap-${tag}${only ? '-test' : ''}.bin`);
  write(out, clips);
  if (tag === 'm') console.log(log.join('\n'));
  console.log(`${path.basename(out)}: ${clips.length} clips, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`);
}
