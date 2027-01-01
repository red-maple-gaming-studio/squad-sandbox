// What stands around the houses and in the square: yard clutter, the well, the inn's tables, lamp posts,
// washing lines, trees and the fields beyond the last houses.
import { Rng } from '../core/rng.js';
import { add, sub, mul, norm, up, IDENT, euler, trs } from './meshbuilder.js';
import { distToPolyline, CANAL_HALF } from './plan.js';
import * as Props from './props.js';

const dir2 = (p, i) => { const a = p[Math.min(i + 1, p.length - 1)], b = p[Math.max(i - 1, 0)], x = a[0] - b[0], y = a[1] - b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const OPEN = { smith: 1, carpenter: 1, potter: 1, dyer: 1, stable: 1 };

/** Clutter by the front door and in the yard behind one house. */
export function buildYard(w, plan, h) {
  const rng = new Rng(h.seed + 5); w.place(IDENT);
  const free = (p, r) => {
    const q = [p[0], p[2]];
    if (plan._inSquare(q) || plan._inKeep(q, 4) || Math.abs(q[0] - plan.canalX(q[1])) < CANAL_HALF + 1.5) return false;
    for (const s of plan._streets) if (distToPolyline(q, s.smooth) < s.width * 0.5 - 0.2 + r) return false;
    for (const o of plan._houses) {
      if (o === h) continue; const rx = q[0] - o.pos[0], rz = q[1] - o.pos[1], R = o.right, F = o.forward;
      if (Math.abs(rx * R[0] + rz * R[1]) < o.w * 0.5 + r && Math.abs(rx * F[0] + rz * F[1]) < o.d * 0.5 + r) return false;
    }
    return true;
  };
  const hw = h.w * 0.5, hd = h.d * 0.5, yawBack = h.yawDeg + 180;
  // a trodden apron before the door: cobbles where the house stands on a paved street, beaten earth elsewhere
  {
    const f = h.world(0, 0, hd + 2.5), q = [f[0], f[2]], inTown = Math.hypot(q[0], q[1]) < 82;
    let paved = plan._inSquare([q[0] * 0.9, q[1] * 0.9]);
    for (const s of plan._streets) if (distToPolyline(q, s.smooth) < s.width * 0.5 + 3.5) paved = true;
    const deep = h.kind === 'inn' ? 5 : paved ? 3.2 : 2.2, b = w.B(paved && inTown ? 'cobble' : 'dirtroad'), y = paved && inTown ? 0.03 : 0.022, e = hw + (paved ? 0.5 : -0.3);
    b.color = paved && inTown ? [0.95, 0.92, 0.87] : [0.98, 0.94, 0.86];
    const z0 = OPEN[h.kind] ? hd + 0.85 : hd - 0.1;
    b.quad(h.world(-e, y, z0), h.world(-e + 0.4, y, hd + deep), h.world(e - 0.4, y, hd + deep), h.world(e, y, z0));
  }
  // by the front door
  for (let i = 0; i < 2; i++) {
    const p = h.world(rng.range(-hw + 0.5, hw - 0.5), 0.04, hd + 0.55);
    if (!free(p, 0.15) || OPEN[h.kind]) continue;
    const k = rng.int(0, 6);
    if (k === 0) Props.barrel(w, p, rng.range(0.8, 1));
    else if (k === 1) Props.bench(w, p, h.yawDeg, 1.5);
    else if (k === 2) { Props.flowerPot(w, p, rng); Props.flowerPot(w, add(p, [0.4, 0, 0.1]), rng); }
    else if (k === 3) Props.crate(w, p, 0.55, h.yawDeg + rng.range(-20, 20));
    else if (k === 4) { Props.sack(w, p, 0.9, i); Props.sack(w, add(p, sub(h.world(0.5, 0, 0), h.world(0, 0, 0))), 0.8, i + 3); }
    else Props.ladder(w, p, h.world(rng.range(-hw + 0.5, hw - 0.5), 3.3, hd + 0.1));
    plan.addCircle(p[0], p[2], 0.45, 'prop');
  }
  // behind and beside
  const items = rng.int(2, 5);
  for (let i = 0; i < items; i++) {
    const side = rng.chance(0.35);
    let p;
    if (side) { const sx = (rng.chance(0.5) ? 1 : -1) * (hw + rng.range(1, 2)); p = h.world(sx, 0.02, rng.range(-hd, hd)); }
    else { const bx = rng.range(-hw, hw); p = h.world(bx, 0.02, -hd - rng.range(1.2, 3.5)); }
    if (!free(p, 1.3)) continue;
    let r = 0.6, kind = 'prop';
    switch (rng.int(0, 9)) {
      case 0: Props.firewood(w, p, yawBack + rng.range(-10, 10), rng, rng.int(3, 6)); r = 1.2; break;
      case 1: {
        const q = add(p, mul(norm([rng.range(-1, 1), 0, rng.range(-1, 1)]), rng.range(4, 6)));
        if (free(q, 0.5) && free(mul(add(p, q), 0.5), 0.5)) { Props.laundry(w, add(p, up(2.1)), add(q, up(2.1)), rng); r = 0.1; plan.addCircle(q[0], q[2], 0.1, 'prop'); } else { Props.barrel(w, p); r = 0.45; }
        break;
      }
      case 2: Props.barrel(w, p); Props.barrel(w, add(p, [0.75, 0, 0.2]), 0.85); r = 0.8; break;
      case 3: { const cy = rng.range(0, 360); Props.cart(w, p, cy, rng, rng.int(0, 5)); r = 1.3; break; }
      case 4: Props.haystack(w, p, rng.range(0.8, 1.2), i); r = 1.1; break;
      case 5: { const sz = rng.range(0.8, 1.2); Props.tree(w, p, rng, sz, rng.chance(0.25) ? 1 : 0); r = 0.35; kind = 'tree'; break; }
      case 6: Props.bush(w, p, rng); Props.bush(w, add(p, [1.4, 0, 0.5]), rng, 0.8); r = 0.8; break;
      case 7: Props.crate(w, p, 0.7, rng.range(0, 90)); Props.crate(w, add(p, [0.9, 0, 0.1]), 0.55, rng.range(0, 90)); Props.sack(w, add(p, [0.3, 0, 0.9]), 1, i); r = 0.9; break;
      default: Props.trough(w, p, rng.range(0, 180)); r = 0.9; break;
    }
    plan.addCircle(p[0], p[2], r, kind);
  }
}

/** The well, the inn's terrace and supper table, lamp posts, loose clutter between the stalls, washing lines. */
export function buildSquareFurniture(w, plan, feat, rng) {
  w.place(IDENT);
  const wellP = [12.5, 0.05, 13.2]; Props.well(w, wellP); plan.addCircle(wellP[0], wellP[2], 1.25, 'well'); feat.poi([12.5, 1.6, 13.2], 'well');
  for (const t of plan.inn.tables) {
    const tp = [t.x, 0, t.z];
    Props.table(w, add(tp, up(0.05)), 92, 1.9, 0.8, 0.76); Props.bench(w, add(tp, [-0.68, 0.05, 0]), 92, 1.8); Props.bench(w, add(tp, [0.68, 0.05, 0]), 92, 1.8);
    const pl = w.B('plain');
    for (let i = 0; i < 3; i++) { const mx = rng.range(-0.2, 0.2), mz = rng.range(-0.7, 0.7); pl.pushAt(add(tp, [mx, 0.81, mz]), rng.range(0, 360)); Props.mug(pl, [0.62, 0.5, 0.36]); pl.pop(); }
    plan.addBox(t.x, t.z, 92, 1.0, 0.95, 'table');
  }
  buildSupperTable(w, plan);
  Props.barrel(w, [-26.2, 0.05, 12.5]); Props.barrel(w, [-26.6, 0.05, 11.6], 0.9); Props.barrel(w, [-25.6, 0.05, 13.3], 0.85);
  plan.addCircle(-26.2, 12.4, 1.0, 'prop');

  // lamp posts
  const pk = w.B('planks'), glow = w.B('glow'), mt = w.B('metal');
  const posts = [[-9, 0, 9.5], [9.5, 0, -8.5], [-8.5, 0, -9], [8, 0, 9.5], [-24.2, 0, 6.5], [-24.2, 0, 13.5], [-24.6, 0, -1]];
  for (const s of plan._streets)
    for (let i = 6; i < s.smooth.length - 2; i += 9) {
      const d = dir2(s.smooth, i), k = (s.width * 0.5 - 0.3) * (i % 2 === 0 ? 1 : -1), p = [s.smooth[i][0] - d[1] * k, s.smooth[i][1] + d[0] * k];
      if (Math.hypot(p[0], p[1]) < 100 && Math.abs(p[0] - plan.canalX(p[1])) > CANAL_HALF + 0.9) posts.push([p[0], 0, p[1]]);
    }
  for (const p of posts) {
    pk.color = [0.42, 0.33, 0.26]; pk.rod(p, add(p, up(3.3)), 0.07, 6, 0.05); pk.beam(add(p, [0, 3.2, 0]), add(p, [0.5, 3.35, 0]), 0.05, 0.05);
    mt.color = [0.22, 0.22, 0.23]; mt.box(add(p, [0.5, 3.22, 0]), [0.2, 0.05, 0.2], 0.4, 0.4); mt.box(add(p, [0.5, 2.88, 0]), [0.18, 0.04, 0.18]);
    glow.color = [0.62, 0.47, 0.27]; glow.box(add(p, [0.5, 3.05, 0]), [0.15, 0.3, 0.15]);
    feat.lamp(add(p, [0.5, 2.7, 0]), 10, false, 'street'); plan.addCircle(p[0], p[2], 0.18, 'lamp');
  }

  // odds and ends between the stalls
  for (let i = 0; i < 16; i++) {
    const a = rng.range(0, 6.283), r = rng.range(18.5, 21), p = [Math.sin(a) * r * 1.1, 0.05, Math.cos(a) * r * 0.9];
    if (!plan._inSquare([p[0] * 1.04, p[2] * 1.04])) continue;
    let clear = true;
    for (const s of plan._streets) if (distToPolyline([p[0], p[2]], s.smooth) < s.width * 0.5 + 1) clear = false;
    for (const o of plan._circles) if (Math.hypot(o.x - p[0], o.z - p[2]) < o.r + 0.9) clear = false;
    for (const s of plan._stalls) if (Math.hypot(s.pos[0] - p[0], s.pos[1] - p[2]) < 3.4) clear = false;
    if (!clear || p[0] < -18) continue;
    const k = rng.int(0, 4);
    if (k === 0) Props.barrel(w, p, rng.range(0.8, 1)); else if (k === 1) Props.crate(w, p, rng.range(0.5, 0.75), rng.range(0, 90)); else if (k === 2) { Props.sack(w, p, 1, i); Props.sack(w, add(p, [0.5, 0, 0.2]), 0.85, i + 1); } else { const cy = rng.range(0, 360); Props.cart(w, p, cy, rng, rng.int(1, 5)); }
    plan.addCircle(p[0], p[2], k === 3 ? 1.6 : 0.6, 'prop');
  }
  // washing strung across two narrow lanes
  Props.laundry(w, [-33.5, 5.2, 21.5], [-39.5, 5.4, 27.5], rng, false);
  Props.laundry(w, [-27.5, 5.0, -29.5], [-22.5, 5.3, -33], rng, false);

  // the woodcutter's block, with split logs lying round it
  {
    const b = [-46.5, 0, 12.5], r = new Rng(9); pk.color = [0.6, 0.48, 0.36]; pk.cylinder(b, 0.3, 0.5, 9);
    pk.color = [0.85, 0.7, 0.5];
    for (let i = 0; i < 9; i++) { const q = add(b, [r.range(0.5, 1.4), 0.07, r.range(-0.9, 0.9)]), a = r.range(0, 3.14); pk.rod(q, add(q, [Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32]), 0.07, 5); }
    plan.addCircle(b[0], b[2], 0.4, 'prop');
  }
}

// The supper table beside the inn: trestle table, four stools, and the supper itself (the mugs belong to the diners).
function buildSupperTable(w, plan) {
  const t = plan.inn.table, H = t.height;
  w.place(trs([t.x, 0.05, t.z], euler(0, 96, 0)));
  Props.table(w, [0, 0, 0], 0, t.length, t.width, H - 0.05);
  const pl = w.B('plain'), pk = w.B('planks'), fire = w.B('fire');
  pl.color = [0.8, 0.6, 0.36]; pl.blob([-0.5, H, 0.02], [0.13, 0.06, 0.09], 4, 0.1, 3, 8);                      // a loaf
  pk.color = [0.62, 0.48, 0.34]; pk.box([0.52, H - 0.04, -0.02], [0.3, 0.02, 0.2]);                             // a board
  pl.color = [0.93, 0.82, 0.45]; pl.box([0.5, H, -0.03], [0.12, 0.06, 0.1], 0.6, 1);                             // cheese
  pl.color = [0.6, 0.4, 0.3]; Props.pot(pl, [0.02, H - 0.05, -0.22], 0.07, 0.22, 1);                            // a jug
  pl.color = [0.9, 0.86, 0.74]; pl.cylinder([-0.2, H - 0.05, 0.24], 0.016, 0.12, 6);                            // a candle
  fire.color = [1, 0.7, 0.3]; fire.blob([-0.2, H + 0.1, 0.24], [0.014, 0.03, 0.014], 2, 0, 3, 5);
  const sx = [-0.36, 0.36, 0.36, -0.36], sz = [-0.62, -0.62, 0.62, 0.62];
  for (let i = 0; i < 4; i++) Props.stool(w, [sx[i], -0.05, sz[i]], 0.47);
  w.place(IDENT);
  plan.addBox(t.x, t.z, 96, t.length * 0.5 + 0.05, t.width * 0.5 + 0.05, 'table');
}

/** Trees and bushes round the town, willows on the far bank, and field strips beyond the houses. */
export function buildGreenery(w, plan, rng) {
  w.place(IDENT);
  let placed = 0;
  for (let i = 0; i < 900 && placed < 150; i++) {
    const c = rng.inCircle(), p = [c[0] * 235, c[1] * 235], r = Math.hypot(p[0], p[1]);
    if (r < 42 || plan._inKeep(p, 6) || Math.abs(p[0] - plan.canalX(p[1])) < CANAL_HALF + 2.5) continue;
    if (r < 120 && !rng.chance(0.45)) continue;
    let ok = true;
    for (const s of plan._streets) if (distToPolyline(p, s.smooth) < s.width * 0.5 + 2) { ok = false; break; }
    if (ok) for (const h of plan._houses) {
      const rx = p[0] - h.pos[0], rz = p[1] - h.pos[1], R = h.right, F = h.forward;
      if (Math.abs(rx * R[0] + rz * R[1]) < h.w * 0.5 + 2.2 && Math.abs(rx * F[0] + rz * F[1]) < h.d * 0.5 + 2.2) { ok = false; break; }
    }
    if (ok) for (const o of plan._circles) if (Math.hypot(o.x - p[0], o.z - p[1]) < o.r + 1.2) { ok = false; break; }
    if (!ok) continue;
    const q = [p[0], 0, p[1]];
    if (rng.chance(0.72)) { const sz = rng.range(0.9, 1.6); Props.tree(w, q, rng, sz, rng.chance(0.2) ? 1 : rng.chance(0.2) ? 2 : 0); plan.addCircle(p[0], p[1], 0.4, 'tree'); }
    else { const sz = rng.range(0.8, 1.4); Props.bush(w, q, rng, sz); plan.addCircle(p[0], p[1], 0.7 * sz, 'tree'); }
    placed++;
  }
  // willows leaning over the far bank
  for (let i = 0; i < 9; i++) {
    const z = -70 + i * 19 + rng.range(-4, 4), x = plan.canalX(z) + CANAL_HALF + rng.range(2, 4);
    let ok = true;
    for (const s of plan._streets) if (distToPolyline([x, z], s.smooth) < s.width * 0.5 + 1.5) ok = false;
    const sz = rng.range(1.1, 1.5); if (!ok) continue;
    Props.tree(w, [x, 0, z], rng, sz, 2); plan.addCircle(x, z, 0.45, 'tree');
  }
  // field strips beyond the houses
  for (let i = 0; i < 14; i++) {
    const a = rng.range(0, 6.283), r = rng.range(135, 200), c = [Math.sin(a) * r, Math.cos(a) * r];
    if (Math.abs(c[0] - plan.canalX(c[1])) < 30 || plan._inKeep(c, 30)) continue;
    const straw = !rng.chance(0.5), b = w.B(straw ? 'straw' : 'fields');
    b.color = straw ? rng.jitter([0.95, 0.92, 0.7], 0.05) : rng.jitter([0.85, 0.8, 0.7], 0.05);
    b.pushAt([c[0], 0.02, c[1]], rng.range(0, 180)); const fw = rng.range(14, 26), fl = rng.range(24, 44);
    // no field under the town gate and its wall (the dice are still thrown, so the other fields stay where they were)
    const clear = plan._gate && Math.hypot(c[0] - plan._gate[0], c[1] - plan._gate[1]) < 62;
    if (!clear) b.quad([-fw, 0, -fl], [-fw, 0, fl], [fw, 0, fl], [fw, 0, -fl]);
    // furrows, so a field reads as worked land from above
    const fur = w.B('furrows'); fur.xf = b.xf; fur.color = straw ? [0.8, 0.74, 0.5] : [0.62, 0.56, 0.46];
    if (!clear) for (let x = -fw + 1; x < fw; x += 2.4) fur.quad([x, 0.004, -fl + 0.5], [x, 0.004, fl - 0.5], [x + 0.5, 0.004, fl - 0.5], [x + 0.5, 0.004, -fl + 0.5]);
    fur.xf = IDENT; b.pop();
  }
}
