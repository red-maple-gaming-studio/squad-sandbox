// Timber-framed houses: jettied storeys, slate roofs with a sag, crooked chimneys, hanging signs, shop fronts,
// and the open ground floors of the workshops.
import { TOWN } from '../render/palette.js';
import { Rng } from '../core/rng.js';
import { add, sub, mul, lerp3, cross, norm, len, up, lerp, cmul, clerp, WHITE, DEG, euler, trs, mmul, mpoint } from './meshbuilder.js';
import { workshop, bush } from './props.js';

const Plasters = TOWN.plasters, Paints = TOWN.paints, Roofs = TOWN.roofs;
const ROOF_OF = { smith: 'clay' };   // the smithy sheet: fired clay over the forge
const Glass = TOWN.glass, GlassLit = [0.95, 0.72, 0.38];
const OPEN = { smith: 1, carpenter: 1, potter: 1, dyer: 1, stable: 1 };

/**
 * Build one house into the batches. Reports lamps, chimney tops and hearths through `feat`, and writes the
 * eaves and ridge heights back onto the house.
 */
export function buildHouse(w, h, feat) {
  const rng = new Rng(h.seed), open = !!OPEN[h.kind];
  const m = mmul(trs([h.pos[0], 0, h.pos[1]], euler(0, h.yawDeg, 0)), euler(rng.range(-0.35, 0.35), 0, rng.range(-0.35, 0.35)));
  w.place(m);
  const plaster = rng.jitter(rng.pickFrom(Plasters), 0.04), timber = rng.jitter(TOWN.oak, 0.06), paint = h.paint ?? rng.pickFrom(Paints);
  const shutter = h.kind === 'inn' ? TOWN.innShutter : rng.jitter(TOWN.shutter, 0.05);
  const roofWant = h.roof ?? ROOF_OF[h.kind];      // a landmark may fix its roof; everything else takes what the dice give
  const roofPick = rng.pickFrom(Roofs), clay = roofWant ? roofWant === 'clay' : roofPick === 'clay', roofTint = rng.jitter(clay ? TOWN.clay : roofPick === 'clay' ? TOWN.keepRoof : roofPick, 0.03);
  const thatch = (h.kind === 'stable' || (h.storeys === 1 && rng.chance(0.5))) && !roofWant;
  const style = rng.int(0, 3), hw = h.w * 0.5, hd = h.d * 0.5;
  let y = 0, doorX = h.kind === 'inn' ? 0 : rng.range(-hw + 1.2, hw - 1.2);
  if (h.kind === 'shop') doorX = rng.chance(0.5) ? hw - 1.1 : -hw + 1.1;

  const stone = w.B('stone'), pl = w.B('plaster'), tb = w.B('timber'), plain = w.B('plain');
  let topW = hw, topFront = hd;
  for (let s = 0; s < h.storeys; s++) {
    const H = s === 0 ? rng.range(2.9, 3.2) : rng.range(2.5, 2.8);
    const jf = 0.42 * s, js = 0.12 * s, x0 = -hw - js, x1 = hw + js, z0 = -hd, z1 = hd + jf;
    const stoneFloor = s === 0 && h.kind !== 'inn' && (h.kind === 'shop' || h.kind === 'smith' || h.stone === true || rng.chance(0.15));
    const FL = [x1, y, z1], FR = [x0, y, z1], BL = [x0, y, z0], BR = [x1, y, z0];
    const openFront = open && s === 0;
    if (s === 0) {
      stone.color = TOWN.stone; stone.baseShade = 0.8;
      if (!openFront) stone.box([0, 0.3, 0], [h.w + 0.16, 0.6, h.d + 0.16]);
      else { stone.box([0, 0.3, -hd + 0.15], [h.w + 0.16, 0.6, 0.4]); stone.box([-hw, 0.3, 0], [0.4, 0.6, h.d]); stone.box([hw, 0.3, 0], [0.4, 0.6, h.d]); }
      stone.baseShade = 1;
    } else {
      // joist ends under the jetty, and a floor to close the overhang
      tb.color = cmul(timber, 0.85);
      for (let x = x0 + 0.3; x < x1; x += 0.55) tb.box([x, y - 0.11, z1 - 0.2], [0.16, 0.2, 0.5], 1, 1, true);
      pl.color = cmul(plaster, 0.6); pl.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
    }
    face(w, FL, FR, H, plaster, timber, style, rng, !stoneFloor, openFront, stoneFloor);
    face(w, FR, BL, H, plaster, timber, style, rng, !stoneFloor, false, stoneFloor);
    face(w, BL, BR, H, cmul(plaster, 0.97), timber, 2, rng, !stoneFloor && s > 0, false, stoneFloor);
    face(w, BR, FL, H, plaster, timber, style, rng, !stoneFloor, false, stoneFloor);

    if (openFront) interior(w, h, rng, x0, x1, z0, z1, H, plaster, timber, feat, m);
    else {
      // windows and door on the front
      const n = Math.max(1, Math.floor((x1 - x0) / 2.5));
      for (let i = 0; i < n; i++) {
        const x = lerp(x0, x1, (i + 0.5) / n);
        if (s === 0 && Math.abs(x - doorX) < 1.25) continue;
        if (s === 0 && h.kind === 'shop') continue;
        const ww = rng.range(0.8, 1.05), wh = rng.range(1.0, 1.3);
        buildWindow(w, [x, y + H * 0.56, z1], 0, ww, wh, timber, shutter, rng, s > 0 && rng.chance(0.45));
      }
      if (s === 0) {
        if (h.kind === 'guard') archDoor(w, [doorX, 0.4, z1], 0, 1.3, 1.75, false); else door(w, [doorX, 0.6, z1], timber, rng, h.kind === 'inn' ? 1.5 : 1.0);
        stone.color = cmul(TOWN.stone, 0.95); stone.box([doorX, 0.2, z1 + 0.45], [1.6, 0.4, 0.8]); stone.box([doorX, 0.09, z1 + 0.95], [1.8, 0.18, 0.5]);
        if (h.kind === 'shop') shopFront(w, rng, x0, x1, doorX, z1, timber, paint);
        if (h.kind === 'inn' || rng.chance(0.45)) {
          const lp = [doorX + 0.95, 2.45, z1 + 0.35];
          lantern(w, lp); feat.lamp(mpoint(m, add(lp, [0, -0.3, 0.6])), 7.5, false, 'door');
        }
      }
    }
    // side and back windows
    for (let side = 0; side < 2; side++)
      if (rng.chance(s === 0 ? 0.35 : 0.7)) {
        const wz = rng.range(z0 + 1.5, z1 - 1.5);
        buildWindow(w, [side === 0 ? x0 : x1, y + H * 0.56, wz], side === 0 ? -90 : 90, 0.8, 1.05, timber, shutter, rng, false);
      }
    if (rng.chance(0.6)) { const wx = rng.range(x0 + 1.4, x1 - 1.4); buildWindow(w, [wx, y + H * 0.56, z0], 180, 0.8, 1.0, timber, shutter, rng, false); }
    y += H; topW = x1; topFront = z1;
  }

  // roof
  const width = topW * 2, depth = topFront + hd, cz = (topFront - hd) * 0.5;
  const ridgeX = h.kind === 'inn' || h.kind === 'stable' || rng.chance(0.55);
  const span = ridgeX ? depth : width, length = ridgeX ? width : depth;
  const rise = span * (thatch ? 0.62 : rng.range(0.58, 0.78));
  const roof = w.B(thatch ? 'thatch' : clay ? 'rooftile' : 'slate'); roof.color = thatch ? rng.jitter(WHITE, 0.04) : roofTint;
  const rm = trs([0, y, cz], euler(0, ridgeX ? 0 : 90, 0)), over = thatch ? 0.6 : 0.42, sag = rng.range(0.02, 0.08);
  // the covering lies a hand's breadth above the frame, so the top plate never shows through it
  roof.push(rm); roof.gable([0, 0.16, 0], length, span, rise, over, sag); roof.pop();
  const cap = w.B(thatch ? 'rooftile' : clay ? 'rooftile' : 'slate'); cap.color = thatch ? TOWN.clay : cmul(roofTint, 1.12);
  cap.push(rm); cap.box([0, rise + 0.17 - sag * 0.6, 0], [length + over * 2 + 0.04, 0.13, 0.3], 1, 0.55); cap.pop();
  h.eaves = y; h.ridge = y + rise;
  // gable ends with a little framing, plus barge boards
  pl.push(rm); tb.push(rm); pl.color = plaster; tb.color = timber;
  const gableWindows = [];
  for (let e = -1; e <= 1; e += 2) {
    const gx = (e * length) * 0.5, a = [gx, 0, -span * 0.5], b = [gx, 0, span * 0.5], c = [gx, rise, 0];
    if (e > 0) pl.tri(a, c, b); else pl.tri(b, c, a);
    const o = [e * 0.05, 0, 0], o6 = [e * 0.3, 0, 0];
    // tie beam, king post, and struts fanning from its foot; the post starts above the window when there is one
    const wn = rise > 2.2, P = (v, u) => add([gx, rise * v, span * 0.5 * u], o);
    tb.beam(add(a, o), add(b, o), 0.2, 0.12); tb.beam(P(wn ? 0.62 : 0, 0), add(c, o), 0.16, 0.12);
    for (const u of [-1, 1]) {
      tb.beam(P(0, u * (wn ? 0.3 : 0.06)), P(0.46, u * 0.54), 0.13, 0.1);
      if (wn) tb.beam(P(0, u * 0.3), P(0.68, u * 0.3), 0.13, 0.1);
      if (h.storeys === 1 && !open) { tb.beam(P(0, u * 0.62), P(0.3, u * 0.7), 0.1, 0.1); }
    }
    if (wn) tb.beam(P(0.64, -0.36), P(0.64, 0.36), 0.12, 0.1);
    tb.beam(add(add(a, o6), [0, -0.08, 0]), add(add(c, o6), [0, -0.06, 0]), 0.1, 0.22); tb.beam(add(add(b, o6), [0, -0.08, 0]), add(add(c, o6), [0, -0.06, 0]), 0.1, 0.22);
    if (rise > 2.2) gableWindows.push([[gx, rise * 0.36, 0], e > 0 ? 90 : -90]);
  }
  pl.pop(); tb.pop();
  for (const [c, yaw] of gableWindows) buildWindow(w, c, yaw, 0.6, 0.75, timber, shutter, rng, false, rm);

  // a straight stone chimney with one clay pot; the smithy's stands against the gable wall from the ground up
  if (h.kind !== 'stable') {
    const smith = h.kind === 'smith', cs = w.B('stone'), cw = smith ? 1.25 : rng.range(0.72, 0.9);
    const along = smith ? length * 0.5 + 0.5 : rng.range(-0.3, 0.3) * length, across = smith ? 0 : rng.range(0.1, 0.24) * span * (rng.chance(0.5) ? 1 : -1);
    const q = mpoint(rm, [along, 0, across]), y0 = smith ? 0 : y + rise * (1 - Math.abs(across) / (span * 0.5)) - 0.7, top = y + rise + rng.range(0.7, 1.1);
    cs.color = rng.jitter(TOWN.stone, 0.04);
    cs.box([q[0], (y0 + top) * 0.5, q[2]], [cw, top - y0, cw], 0.96, 0.96);
    if (smith) cs.box([q[0], 1.1, q[2]], [1.7, 2.2, 1.9], 0.8, 0.75);
    cs.color = cmul(TOWN.stone, 1.06); cs.box([q[0], top - 0.28, q[2]], [cw + 0.12, 0.12, cw + 0.12]); cs.box([q[0], top + 0.05, q[2]], [cw + 0.2, 0.14, cw + 0.2]);
    plain.color = [0.62, 0.37, 0.27]; plain.cylinder([q[0], top + 0.11, q[2]], 0.17, 0.42, 8, 0.13, false);
    if (rng.chance(0.62) || h.kind === 'inn' || smith) feat.chimneys.push(mpoint(m, [q[0], top + 0.6, q[2]]));
  }
  if (h.kind === 'stable') stableExtras(w, h, rm, length, rise, timber, hw, hd);
  // a cottage keeps a low picket fence and bushes before its front wall
  if (h.storeys === 1 && !open && !h.stone) {
    const z = hd + 1.05;
    for (const [fa, fb] of [[-hw, doorX - 0.9], [doorX + 0.9, hw]]) {
      if (fb - fa < 0.8) continue;
      pickets(w, [fa, 0, z], [fb, 0, z]);
      for (let x = fa + 0.45; x < fb - 0.2; x += rng.range(0.8, 1.3)) bush(w, [x, 0, hd + 0.55], rng, rng.range(0.28, 0.4));
    }
  }

  if (h.kind === 'shop' || h.kind === 'inn' || (open && h.kind !== 'stable')) {
    const inn = h.kind === 'inn', sp = [inn ? -2.6 : rng.range(-hw + 0.8, hw - 0.8), inn ? 4.4 : 3.5, hd + (h.storeys > 1 ? 0.42 : 0)];
    sign(w, sp, rng.pickFrom(Paints), rng, inn ? 1.5 : 1, h.kind);
    feat.poi(mpoint(m, add(sp, [0, -0.5, 0.8])), 'sign');
  }
  if (h.kind === 'inn') innExtras(w, h, timber, feat, m);
}

// One wall panel from a (left, seen from outside) to b, with its timber frame.
function face(w, a, b, H, plaster, timber, style, rng, frame, open, stoneWall) {
  const upH = up(H); let dir = sub(b, a); const length = len(dir); dir = mul(dir, 1 / length);
  const n = cross([0, 1, 0], dir), tb = w.B('timber'), o = mul(n, 0.03); tb.color = timber;
  const at = (p, ...offs) => offs.reduce(add, p);
  if (open) {
    // open workshop front: posts, a lintel and braces only
    tb.beam(at(a, upH, o, [0, -0.14, 0]), at(b, upH, o, [0, -0.14, 0]), 0.26, 0.28);
    const posts = Math.max(2, Math.round(length / 3.2) + 1);
    for (let i = 0; i < posts; i++) {
      const p = at(lerp3(a, b, i / (posts - 1)), o, mul(n, -0.1));
      tb.beam(p, add(p, upH), 0.24, 0.24);
      if (i > 0) tb.beam(add(p, mul(upH, 0.72)), at(p, upH, [0, -0.2, 0], mul(dir, -0.75)), 0.12, 0.16);
      if (i < posts - 1) tb.beam(add(p, mul(upH, 0.72)), at(p, upH, [0, -0.2, 0], mul(dir, 0.75)), 0.12, 0.16);
    }
    return;
  }
  const wall = w.B(stoneWall ? 'stone' : 'plaster'); wall.color = stoneWall ? TOWN.stone : plaster;
  wall.quad(a, add(a, upH), add(b, upH), b, 0.9, 1);
  if (stoneWall) { tb.beam(at(a, upH, o, [0, -0.1, 0]), at(b, upH, o, [0, -0.1, 0]), 0.2, 0.1); return; }
  if (!frame) return;
  const bw = 0.2;
  tb.beam(at(a, o, [0, 0.1, 0]), at(b, o, [0, 0.1, 0]), bw, 0.1);
  tb.beam(at(a, upH, o, [0, -0.1, 0]), at(b, upH, o, [0, -0.1, 0]), bw, 0.1);
  const bays = Math.max(2, Math.round(length / rng.range(1.25, 1.7)));
  for (let i = 0; i <= bays; i++) {
    let p = add(lerp3(a, b, i / bays), o); if (i === 0) p = add(p, mul(dir, 0.1)); if (i === bays) p = sub(p, mul(dir, 0.1));
    tb.beam(p, add(p, upH), 0.1, i === 0 || i === bays ? 0.24 : 0.15);
  }
  const bay = length / bays;
  const mid = mul(upH, 0.42); tb.beam(at(a, o, mid), at(b, o, mid), 0.13, 0.1);
  for (let i = 0; i < bays; i++) {
    const p0 = at(a, mul(dir, i * bay), o), p1 = add(p0, mul(dir, bay)), end = i === 0 || i === bays - 1;
    if (style === 1 && rng.chance(0.4)) { tb.beam(p0, add(p1, mid), 0.11, 0.1); tb.beam(p1, add(p0, mid), 0.11, 0.1); }
    else if (end) {   // the corner posts are braced, falling outward above the rail, rising inward below it
      const q0 = i === 0 ? p0 : p1, q1 = i === 0 ? p1 : p0;
      if (style !== 2) tb.beam(add(q0, mid), add(q1, upH), 0.12, 0.1);
      if (style !== 3) tb.beam(q0, add(q1, mid), 0.12, 0.1);
    }
  }
}

/** A window with its frame, shutters and sometimes a flower box. About two in three are lit at dusk. */
export function buildWindow(w, c, yaw, ww, wh, timber, paint, rng, flowerBox, extra = null) {
  const glow = w.B('pane'), dark = w.B('panedark'), tb = w.B('timber'), planks = w.B('board'), fol = w.B('foliage'), plain = w.B('plain');
  const all = [glow, dark, tb, planks, fol, plain], mm = trs(c, euler(0, yaw, 0));
  if (extra) for (const b of all) b.push(extra);
  for (const b of all) b.push(mm);
  const lit = rng.chance(0.62), pane = lit ? glow : dark;
  // by day a lit window still shows dark glass; the glow adds the light at dusk
  pane.color = lit ? clerp(Glass, clerp(GlassLit, [0.9, 0.55, 0.25], rng.value * 0.5), 0.22) : Glass;
  if (lit) pane.color = cmul(pane.color, 0.72 + 0.5 * Math.abs(Math.sin(c[0] * 12.9 + c[1] * 7.3 + c[2] * 3.1)));   // some rooms are brighter than others
  const hw = ww * 0.5, hh = wh * 0.5;
  pane.quadUV([hw, -hh, 0.1], [hw, hh, 0.1], [-hw, hh, 0.1], [-hw, -hh, 0.1], [1, 0], [1, 1], [0, 1], [0, 0]);
  tb.color = cmul(timber, 0.9);
  tb.box([0, hh + 0.05, 0.09], [ww + 0.24, 0.12, 0.14]); tb.box([0, -hh - 0.05, 0.11], [ww + 0.3, 0.12, 0.2]);
  tb.box([hw + 0.05, 0, 0.09], [0.11, wh, 0.14]); tb.box([-hw - 0.05, 0, 0.09], [0.11, wh, 0.14]);
  tb.box([0, 0, 0.11], [0.06, wh, 0.05]);
  if (rng.chance(0.7)) {
    planks.color = cmul(paint, rng.range(0.92, 1.06));
    const ang = rng.range(4, 18);
    planks.pushRot([hw + 0.1, 0, 0.1], euler(0, -ang, 0)); planks.box([ww * 0.26, 0, 0], [ww * 0.52, wh, 0.05]); planks.pop();
    planks.pushRot([-hw - 0.1, 0, 0.1], euler(0, ang + rng.range(-4, 4), 0)); planks.box([-ww * 0.26, 0, 0], [ww * 0.52, wh, 0.05]); planks.pop();
  }
  if (flowerBox) {
    planks.color = TOWN.door; planks.box([0, -hh - 0.2, 0.3], [ww + 0.1, 0.2, 0.24]);
    const petals = [[0.85, 0.25, 0.22], [0.95, 0.75, 0.25], [0.8, 0.45, 0.65], [0.95, 0.93, 0.85]];
    for (let i = 0; i < 5; i++) {
      fol.color = WHITE; fol.blob([rng.range(-hw, hw), -hh - 0.02, 0.3], [0.16, 0.14, 0.14], i + Math.trunc(c[0] * 31), 0.3, 3, 5, 0.4);
      plain.color = rng.pickFrom(petals); plain.blob([rng.range(-hw, hw), -hh + 0.08, 0.32], [0.07, 0.06, 0.07], i, 0.2, 2, 5, 0.5);
    }
  }
  for (const b of all) b.pop();
  if (extra) for (const b of all) b.pop();
}

function door(w, c, timber, rng, scale) {
  const planks = w.B('board'), tb = w.B('timber'), metal = w.B('metal');
  const dw = 1.05 * scale, dh = 2.0 + 0.15 * scale;
  planks.color = rng.jitter(TOWN.door, 0.05);
  planks.box(add(c, [0, dh * 0.5, 0.05]), [dw, dh, 0.08]);
  tb.color = cmul(timber, 0.85);
  tb.box(add(c, [dw * 0.5 + 0.08, dh * 0.5, 0.07]), [0.16, dh + 0.1, 0.16]); tb.box(add(c, [-dw * 0.5 - 0.08, dh * 0.5, 0.07]), [0.16, dh + 0.1, 0.16]);
  tb.box(add(c, [0, dh + 0.1, 0.07]), [dw + 0.36, 0.2, 0.18]);
  metal.color = [0.3, 0.3, 0.32];
  metal.box(add(c, [0, dh * 0.75, 0.1]), [dw * 0.9, 0.06, 0.02]); metal.box(add(c, [0, dh * 0.25, 0.1]), [dw * 0.9, 0.06, 0.02]);
  metal.cylinder(add(c, [-dw * 0.32, dh * 0.48, 0.1]), 0.05, 0.06, 6);
}

/** Fill a round-headed opening, facing +z: the foot at y0, the arch springing at ys with radius r (squashed by k). */
export function archFill(b, r, y0, ys, z, k = 1, n = 10) {
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * Math.PI, t1 = ((i + 1) / n) * Math.PI, x0 = Math.cos(t0) * r, x1 = Math.cos(t1) * r;
    b.quad([x0, y0, z], [x0, ys + Math.sin(t0) * r * k, z], [x1, ys + Math.sin(t1) * r * k, z], [x1, y0, z]);
  }
}
/** The ring of cut stones round an arch. */
export function archRing(st, r, ys, z, wid, depth, k = 1, n = 9) {
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * Math.PI, R = r + wid * 0.5, x = Math.cos(t) * R, y = Math.sin(t) * (r * k + wid * 0.5);
    st.pushRot([x, ys + y, z], euler(0, 0, Math.atan2(y / k, x) / DEG - 90)); st.box([0, 0, 0], [(Math.PI * R) / n * 0.96, wid, depth]); st.pop();
  }
}
/** A round-headed plank door in a cut stone frame, with two steps. h is the height to the springing of the arch. */
export function archDoor(w, c, yaw, wid, h, steps = true) {
  const pk = w.B('board'), mt = w.B('metal'), st = w.B('stone'), r = wid * 0.5;
  for (const b of [pk, mt, st]) b.pushAt(c, yaw);
  pk.color = TOWN.door; archFill(pk, r, 0, h, 0.07);
  mt.color = [0.3, 0.29, 0.29]; for (const y of [0.25, 0.85]) mt.box([0, h * y, 0.09], [wid * 0.94, 0.08, 0.03]); mt.cylinder([r * 0.6, h * 0.55, 0.09], 0.05, 0.07, 6);
  st.color = TOWN.quoin; archRing(st, r, h, 0.06, 0.26, 0.24);
  for (const s of [-1, 1]) for (let i = 0, n = Math.round(h / 0.42); i < n; i++) st.box([s * (r + 0.13 + (i % 2) * 0.04), (i + 0.5) * h / n, 0.06], [0.26 + (i % 2) * 0.08, h / n - 0.03, 0.24]);
  if (steps) { st.color = TOWN.stone; st.box([0, -0.02, 0.5], [wid + 0.7, 0.3, 0.9]); st.box([0, -0.12, 1.1], [wid + 1.0, 0.26, 0.5]); }
  for (const b of [pk, mt, st]) b.pop();
}
/** A round-headed leaded window in a cut stone frame. c is the middle of its foot. */
export function archWindow(w, c, yaw, wid, h) {
  const g = w.B('pane'), st = w.B('stone'), r = wid * 0.5;
  g.pushAt(c, yaw); st.pushAt(c, yaw);
  g.color = TOWN.glass; archFill(g, r, 0, h - r, 0.05);
  st.color = TOWN.quoin; archRing(st, r, h - r, 0.05, 0.16, 0.16, 1, 7);
  for (const s of [-1, 1]) st.box([s * (r + 0.08), (h - r) * 0.5, 0.05], [0.16, h - r, 0.16]);
  st.box([0, -0.07, 0.08], [wid + 0.45, 0.14, 0.24]);
  g.pop(); st.pop();
}
function pickets(w, a, b) {
  const pk = w.B('planks'), n = Math.max(2, Math.round((b[0] - a[0]) / 0.2));
  pk.color = [0.86, 0.72, 0.54]; for (const y of [0.25, 0.58]) pk.box([(a[0] + b[0]) * 0.5, y, a[2] - 0.04], [b[0] - a[0], 0.06, 0.04]);
  for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n); pk.box([x, 0.38, a[2]], [0.1, 0.76, 0.035], 0.75, 1); }
}
/** The hoist over the hayloft and the boarded lower walls. */
function stableExtras(w, h, rm, length, rise, timber, hw, hd) {
  const tb = w.B('timber'), pk = w.B('board'), mt = w.B('metal');
  tb.push(rm); mt.push(rm); tb.color = timber; const gx = length * 0.5;
  tb.beam([gx - 0.2, rise * 0.78, 0], [gx + 1.25, rise * 0.78, 0], 0.18, 0.18); tb.beam([gx, rise * 0.5, 0], [gx + 0.8, rise * 0.76, 0], 0.11, 0.11);
  mt.color = [0.3, 0.29, 0.29]; mt.rod([gx + 1.1, rise * 0.76, 0], [gx + 1.1, rise * 0.25, 0], 0.02, 4); mt.pop(); tb.pop();
  pk.color = TOWN.door;
  for (const s of [-1, 1]) pk.box([s * (hw + 0.03), 0.95, 0], [0.1, 0.9, h.d - 0.3]);
  pk.box([0, 0.95, -hd - 0.03], [h.w - 0.3, 0.9, 0.1]);
}

/** A wall lantern on an iron bracket; its panes light at dusk. */
export function lantern(w, p) {
  const metal = w.B('metal'), glow = w.B('glow');
  metal.color = [0.25, 0.24, 0.24];
  metal.beam(add(p, [0, 0.12, -0.35]), add(p, [0, 0.12, 0.12]), 0.04, 0.04);
  metal.box(add(p, [0, 0.04, 0.1]), [0.2, 0.04, 0.2]); metal.box(add(p, [0, -0.3, 0.1]), [0.2, 0.04, 0.2]);
  metal.box(add(p, [0, 0.1, 0.1]), [0.12, 0.08, 0.12], 0.3, 0.3);
  glow.color = [0.6, 0.45, 0.25]; glow.box(add(p, [0, -0.13, 0.1]), [0.16, 0.3, 0.16]);
}

// A shop's ground floor: a wide opening with a counter, a striped awning and a few wares on show.
function shopFront(w, rng, x0, x1, doorX, z, timber, paint) {
  const glow = w.B('glow'), planks = w.B('planks'), cloth = w.B('clothsway'), plain = w.B('plain'), tb = w.B('timber');
  const a = doorX > 0 ? x0 + 0.5 : doorX + 1.0, b = doorX > 0 ? doorX - 1.0 : x1 - 0.5, cx = (a + b) * 0.5, cw = b - a;
  if (cw < 1.4) return;
  glow.color = [0.24, 0.17, 0.11];
  glow.quad([b, 1.15, z + 0.06], [b, 2.35, z + 0.06], [a, 2.35, z + 0.06], [a, 1.15, z + 0.06]);
  tb.color = timber; tb.box([cx, 2.42, z + 0.08], [cw + 0.3, 0.16, 0.16]); tb.box([a - 0.07, 1.75, z + 0.08], [0.14, 1.3, 0.14]); tb.box([b + 0.07, 1.75, z + 0.08], [0.14, 1.3, 0.14]);
  planks.color = [0.8, 0.68, 0.52]; planks.box([cx, 1.1, z + 0.3], [cw + 0.2, 0.07, 0.6]);
  planks.beam([a, 0.6, z + 0.05], [a, 1.08, z + 0.5], 0.06, 0.06); planks.beam([b, 0.6, z + 0.05], [b, 1.08, z + 0.5], 0.06, 0.06);
  const c2 = [0.92, 0.88, 0.76], stripes = Math.max(3, Math.round(cw / 0.5));
  cloth.sway = [0, rng.value];
  for (let i = 0; i < stripes; i++) {
    cloth.color = i % 2 === 0 ? paint : c2; const u0 = lerp(a - 0.2, b + 0.2, i / stripes), u1 = lerp(a - 0.2, b + 0.2, (i + 1) / stripes);
    cloth.quadUV([u1, 2.5, z + 0.1], [u0, 2.5, z + 0.1], [u0, 2.05, z + 1.25], [u1, 2.05, z + 1.25], [0, 0], [1, 0], [1, 1], [0, 1], 0, 0.5);
    cloth.quadUV([u1, 2.05, z + 1.25], [u0, 2.05, z + 1.25], [u0, 1.85, z + 1.27], [u1, 1.85, z + 1.27], [0, 0], [1, 0], [1, 1], [0, 1], 0.5, 1.1);
  }
  tb.beam([a - 0.2, 2.05, z + 1.25], [a - 0.2, 2.5, z + 0.1], 0.04, 0.04); tb.beam([b + 0.2, 2.05, z + 1.25], [b + 0.2, 2.5, z + 0.1], 0.04, 0.04);
  const wares = rng.int(0, 4);
  for (let x = a + 0.25; x < b - 0.1; x += rng.range(0.3, 0.5)) {
    plain.color = rng.jitter(wares === 0 ? [0.8, 0.56, 0.3] : wares === 1 ? [0.75, 0.3, 0.25] : wares === 2 ? [0.9, 0.85, 0.6] : [0.4, 0.5, 0.6], 0.12);
    if (wares === 3) plain.cylinder([x, 1.14, z + 0.3], 0.09, rng.range(0.15, 0.3), 7, 0.06);
    else plain.blob([x, 1.22, z + 0.3], mul([0.12, 0.09, 0.12], rng.range(0.8, 1.2)), Math.trunc(x * 97), 0.2, 3, 6);
  }
}

// A painted board on an iron bracket; it hangs from two links and swings in the wind.
export function sign(w, p, paint, rng, scale, kind) {
  const metal = w.B('metal'), planks = w.B('planks'), plain = w.B('plain'), reach = 1.25 * scale;
  metal.color = [0.22, 0.22, 0.24];
  metal.beam(p, add(p, [0, 0, reach]), 0.05, 0.05); metal.beam(add(p, [0, -0.55, 0]), add(p, [0, 0, reach * 0.7]), 0.035, 0.035);
  const phase = rng.value, c = add(p, [0, -0.2 - 0.42 * scale, reach * 0.62]);
  metal.sway = [0.12, phase];
  for (const s of [-1, 1]) metal.beam(add(c, [0, 0.3 * scale, s * 0.28 * scale]), add(c, [0, 0.62 * scale, s * 0.28 * scale]), 0.02, 0.02);
  metal.sway = [0, 0];
  planks.sway = [0.22, phase]; plain.sway = [0.22, phase];
  planks.color = rng.jitter(paint, 0.08); planks.box(c, [0.07, 0.62 * scale, 0.82 * scale]);
  plain.color = [0.93, 0.85, 0.6];
  const emblem = kind === 'inn' ? 0 : kind === 'smith' ? 1 : rng.int(0, 5);
  for (let side = -1; side <= 1; side += 2) {
    const o = add(c, [side * 0.045, 0, 0]);
    switch (emblem) {
      case 0: plain.box(add(o, [0, -0.02, 0]), [0.02, 0.3 * scale, 0.22 * scale], 1, 0.8); plain.box(add(o, [0, 0, 0.16 * scale]), [0.02, 0.16 * scale, 0.05]); break;   // tankard
      case 1: plain.box(add(o, [0, 0.08, 0]), [0.02, 0.1 * scale, 0.44 * scale]); plain.box(add(o, [0, -0.08, 0]), [0.02, 0.26 * scale, 0.14 * scale]); break;         // anvil
      case 2: plain.blob(o, [0.012, 0.18 * scale, 0.26 * scale], 3, 0.05, 4, 8); break;                                                                               // loaf
      case 3: plain.box(add(o, [0, 0.06, -0.06]), [0.02, 0.34 * scale, 0.14 * scale]); plain.box(add(o, [0, -0.1, 0.08]), [0.02, 0.12 * scale, 0.36 * scale]); break;   // boot
      default: plain.box(o, [0.02, 0.4 * scale, 0.07]); plain.box(add(o, [0, 0.12, 0]), [0.02, 0.07, 0.4 * scale]); break;                                             // shears
    }
  }
  planks.sway = [0, 0]; plain.sway = [0, 0];
}

// Ground floor of an open workshop: inner walls, floor, ceiling and the trade's furniture.
export function interior(w, h, rng, x0, x1, z0, z1, H, plaster, timber, feat, m) {
  const pl = w.B('plaster'), floor = w.B(h.kind === 'stable' ? 'dirt' : 'stone'), tb = w.B('timber');
  pl.color = cmul(plaster, 0.55);
  pl.quad([x1 - 0.05, 0, z0 + 0.05], [x1 - 0.05, H, z0 + 0.05], [x0 + 0.05, H, z0 + 0.05], [x0 + 0.05, 0, z0 + 0.05]);
  pl.quad([x0 + 0.05, 0, z0], [x0 + 0.05, H, z0], [x0 + 0.05, H, z1], [x0 + 0.05, 0, z1]);
  pl.quad([x1 - 0.05, 0, z1], [x1 - 0.05, H, z1], [x1 - 0.05, H, z0], [x1 - 0.05, 0, z0]);
  pl.color = cmul(plaster, 0.4); pl.quad([x0, H - 0.02, z0], [x1, H - 0.02, z0], [x1, H - 0.02, z1], [x0, H - 0.02, z1]);
  floor.color = [0.8, 0.76, 0.7];
  floor.quad([x0, 0.2, z0], [x0, 0.2, z1 + 0.3], [x1, 0.2, z1 + 0.3], [x1, 0.2, z0]); floor.quad([x1, 0.2, z1 + 0.3], [x0, 0.2, z1 + 0.3], [x0, -0.2, z1 + 0.9], [x1, -0.2, z1 + 0.9]);
  tb.color = cmul(timber, 0.8); for (let x = x0 + 0.8; x < x1; x += 1.1) tb.box([x, H - 0.12, (z0 + z1) * 0.5], [0.16, 0.2, z1 - z0]);
  workshop(w, h.kind, rng, x0, x1, z0, z1, feat, m);
  feat.poi(mpoint(m, [(x0 + x1) * 0.5, 1.2, z1 - 1.5]), h.kind);
}

export function innExtras(w, h, timber, feat, m) {
  const tb = w.B('timber'), slate = w.B('slate'), z = h.d * 0.5;
  // porch over the door
  tb.color = timber;
  tb.beam([-1.6, 0, z + 1.7], [-1.6, 2.7, z + 1.7], 0.18, 0.18); tb.beam([1.6, 0, z + 1.7], [1.6, 2.7, z + 1.7], 0.18, 0.18);
  tb.beam([-1.8, 2.7, z + 1.7], [1.8, 2.7, z + 1.7], 0.16, 0.16);
  slate.color = [0.9, 0.92, 1];
  slate.quadUV([2, 2.65, z + 2], [2, 3.25, z + 0.1], [-2, 3.25, z + 0.1], [-2, 2.65, z + 2], [0, 0], [0, 0.7], [1.3, 0.7], [1.3, 0]);
  slate.quadUV([-2, 2.62, z + 2], [-2, 3.22, z + 0.1], [2, 3.22, z + 0.1], [2, 2.62, z + 2], [0, 0], [0, 0.7], [1.3, 0.7], [1.3, 0]);   // underside
  for (let i = -1; i <= 1; i += 2) {
    const lp = [i * 5.2, 2.6, z + 0.5]; lantern(w, lp); feat.lamp(mpoint(m, add(lp, [0, -0.2, 0.8])), 9, false, 'inn');
  }
  feat.lamp(mpoint(m, [0, 2.2, z + 1.2]), 8, false, 'inn');
  feat.poi(mpoint(m, [0, 2, z + 1.5]), 'inn');
}
