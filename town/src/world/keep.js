// The stone keep: curtain wall, round towers, a gatehouse with a real passage, the donjon, banners and pennants.
import { TOWN } from '../render/palette.js';
import { add, mul, len, sub, up, down, lerp, cmul, WHITE, euler, trs, mmul, lookRotation, translate, mpoint, DEG } from './meshbuilder.js';
import { archDoor } from './houses.js';
import { haystack, barrel, crate, tree } from './props.js';

const Stone = TOWN.keepStone;

/** One round tower of the keep on its own, its door and banner facing `yaw`. */
export function keepTower(w, p, yaw, rng) {
  const keep = w.pending, st = w.B('stone'), sl = w.B('slate'), pl = w.B('plain'), cl = w.B('clothsway'), pk = w.B('planks'), r = 4.3, th = 12.5, ch = r * 1.25;
  w.place(mmul(keep, trs(p, euler(0, yaw, 0))));
  st.color = Stone; st.baseShade = 0.68; st.lathe([0, 0, 0], [[r + 0.5, 0], [r, 1.6], [r, th], [r + 0.45, th + 0.5], [r + 0.45, th + 1.3], [r + 0.05, th + 1.3], [r + 0.05, th + 0.5], [0, th + 0.5]], 16); st.baseShade = 1;
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI * 2) / 10; st.pushRot([Math.cos(a) * (r + 0.25), th + 1.7, Math.sin(a) * (r + 0.25)], euler(0, -a / DEG, 0)); st.box([0, 0, 0], [0.42, 0.8, 1.15]); st.pop(); }
  sl.color = TOWN.keepRoof; sl.lathe([0, 0, 0], [[r - 0.25, th + 0.55], [r * 0.5, th + 0.55 + ch * 0.52], [0, th + 0.55 + ch]], 16);
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.6; pl.color = [0.07, 0.07, 0.08]; pl.pushRot([Math.cos(a) * (r + 0.02), th * 0.55 + (i % 2) * 2.2, Math.sin(a) * (r + 0.02)], euler(0, 90 - a / DEG, 0)); pl.box([0, 0, 0], [0.16, 1.3, 0.05]); pl.pop(); }
  banner(cl, pk, [0, th * 0.86, r + 0.1], TOWN.burgundy, TOWN.bannerTrim, rng); archDoor(w, [0, 0.25, r + 0.42], 0, 1.3, 1.9);
  w.place(keep);
}
export function buildKeep(w, plan, feat, rng) {
  const c = plan._keepCentre, hx = plan._keepSize[0] * 0.5, hz = plan._keepSize[1] * 0.5;
  const m = translate([c[0], 0, c[1]]); w.place(m);
  const st = w.B('stone'), sl = w.B('slate'), pk = w.B('planks'), mt = w.B('metal'), pl = w.B('plain'), cl = w.B('clothsway'), ground = w.B('dirtroad'), glow = w.B('glow'), fire = w.B('fire');
  st.color = Stone; st.baseShade = 0.7;
  const H = 8.5, T = 2.2, gate = 2.1;

  const wall = (a, b) => {
    const d = sub(b, a), l = len(d), r = lookRotation(mul(d, 1 / l)), mid = mul(add(a, b), 0.5);
    st.pushRot(mid, r); st.color = cmul(Stone, rng.range(0.94, 1.02));
    st.box([0, H * 0.5, 0], [T, H, l]);
    st.baseShade = 1;
    st.box([-T * 0.5 + 0.2, H + 0.45, 0], [0.4, 0.9, l]);      // parapet on the outer face
    for (let z = -l * 0.5 + 0.8; z < l * 0.5 - 0.5; z += 2.1) st.box([-T * 0.5 + 0.2, H + 1.3, z], [0.42, 0.8, 1.05]);
    for (let z = -l * 0.5 + 3; z < l * 0.5 - 2; z += 6.5) { pl.pushRot(mid, r); pl.color = [0.08, 0.08, 0.09]; pl.box([-T * 0.5 - 0.01, H * 0.62, z], [0.03, 1.3, 0.16]); pl.pop(); }
    st.baseShade = 0.7; st.pop();
    plan.addBox(c[0] + mid[0], c[1] + mid[2], Math.atan2(d[0], d[2]) / DEG, T * 0.5, l * 0.5, 'wall');
  };
  // curtain wall, walked so the battlements face outwards
  wall([-hx, 0, -hz], [-hx, 0, hz]);
  wall([-hx, 0, hz], [hx, 0, hz]);
  wall([hx, 0, hz], [hx, 0, -hz]);
  wall([hx, 0, -hz], [gate + 2.6, 0, -hz]);
  wall([-gate - 2.6, 0, -hz], [-hx, 0, -hz]);

  // corner towers
  let ti = 0;
  for (const p of [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz]]) {
    const r = 4.3 + (ti % 2) * 0.5, th = 12.5 + (ti === 2 ? 2.5 : 0) + (ti % 2) * 1.2;
    st.color = cmul(Stone, rng.range(0.92, 1.0)); st.baseShade = 0.68;
    st.lathe(p, [[r + 0.5, 0], [r, 1.6], [r, th], [r + 0.45, th + 0.5], [r + 0.45, th + 1.3], [r + 0.05, th + 1.3], [r + 0.05, th + 0.5], [0, th + 0.5]], 16); st.baseShade = 1;
    for (let i = 0; i < 10; i++) { const a = (i * Math.PI * 2) / 10; st.pushRot(add(add(p, mul([Math.cos(a), 0, Math.sin(a)], r + 0.25)), up(th + 1.7)), euler(0, -a / DEG, 0)); st.box([0, 0, 0], [0.44, 0.8, 1.25]); st.pop(); }
    // every tower: a slate cone set inside the parapet, a stone finial, and a burgundy banner hung on its outer face
    const ch = r * 1.25;
    sl.color = TOWN.keepRoof; sl.lathe(p, [[r - 0.25, th + 0.55], [r * 0.5, th + 0.55 + ch * 0.52], [0, th + 0.55 + ch]], 16);
    st.color = cmul(Stone, 0.95); st.lathe(p, [[0.16, th + 0.4 + ch], [0.2, th + 0.75 + ch], [0.09, th + 0.95 + ch], [0.17, th + 1.15 + ch], [0, th + 1.55 + ch]], 6);
    if (ti % 2 === 0) {
      pk.color = [0.4, 0.3, 0.22]; pk.rod(add(p, up(th + 1.4 + ch)), add(p, up(th + 4 + ch)), 0.05, 5);
      pennant(cl, add(p, up(th + 3.9 + ch)), TOWN.burgundy, rng, 2.4);
      feat.poi(mpoint(m, add(p, up(th + 3.5 + ch))), 'pennant');
    }
    {
      const dl = Math.hypot(p[0], p[2]), dx = p[0] / dl, dz = p[2] / dl, at = [p[0] + dx * (r + 0.1), th * 0.86, p[2] + dz * (r + 0.1)], rot = euler(0, Math.atan2(-dx, -dz) / DEG, 0);
      cl.pushRot(at, rot); pk.pushRot(at, rot); banner(cl, pk, [0, 0, 0], TOWN.burgundy, TOWN.bannerTrim, rng); cl.pop(); pk.pop();
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.6; pl.color = [0.07, 0.07, 0.08];
      pl.pushRot(add(add(p, mul([Math.cos(a), 0, Math.sin(a)], r + 0.02)), up(th * 0.55 + (i % 2) * 2.2)), euler(0, 90 - a / DEG, 0)); pl.box([0, 0, 0], [0.16, 1.3, 0.05]); pl.pop();
    }
    { const dl = Math.hypot(p[0], p[2]), ux = -p[0] / dl, uz = -p[2] / dl; archDoor(w, [p[0] + ux * (r + 0.42), 0.25, p[2] + uz * (r + 0.42)], Math.atan2(ux, uz) / DEG, 1.3, 1.9); }   // a door from the bailey
    plan.addCircle(c[0] + p[0], c[1] + p[2], r + 0.5, 'tower');
    ti++;
  }

  // gatehouse: two piers and a chamber above an open passage
  st.color = cmul(Stone, 0.97); st.baseShade = 0.7;
  st.box([-gate - 1.7, 5.5, -hz - 0.6], [3.4, 11, 5.6]); st.box([gate + 1.7, 5.5, -hz - 0.6], [3.4, 11, 5.6]); st.baseShade = 1;
  for (const s of [-1, 1]) plan.addBox(c[0] + s * (gate + 1.7), c[1] - hz - 0.6, 0, 1.7, 2.8, 'wall');
  st.box([0, 8.1, -hz - 0.6], [gate * 2, 5.8, 5.4], 1, 1, true);
  for (let i = 0; i < 5; i++) { const a = (Math.PI * (i + 0.5)) / 5; st.color = cmul(Stone, 0.82); st.pushRot([Math.cos(a) * (gate - 0.25), 4.3 + Math.sin(a) * 0.95, -hz - 3.3], euler(0, 0, a / DEG - 90)); st.box([0, 0, 0], [0.9, 0.55, 0.3]); st.pop(); }
  st.color = Stone;
  for (let x = -gate - 3; x <= gate + 3.1; x += 1.75) { st.box([x, 11.45, -hz - 3.2], [0.95, 0.9, 0.45]); st.box([x, 11.45, -hz + 2.0], [0.95, 0.9, 0.45]); }
  mt.color = [0.2, 0.2, 0.22];     // portcullis, half raised
  for (let x = -gate + 0.3; x < gate; x += 0.55) mt.beam([x, 3.4, -hz - 2.6], [x, 5.3, -hz - 2.6], 0.07, 0.07);
  for (let y = 3.7; y < 5.3; y += 0.6) mt.beam([-gate, y, -hz - 2.6], [gate, y, -hz - 2.6], 0.06, 0.06);
  pk.color = [0.55, 0.42, 0.3];    // doors standing open
  pk.pushRot([-gate, 0, -hz - 3.3], euler(0, 105, 0)); pk.box([1.0, 2.1, 0], [2.0, 4.2, 0.14]); pk.pop();
  pk.pushRot([gate, 0, -hz - 3.3], euler(0, -105, 0)); pk.box([-1.0, 2.1, 0], [2.0, 4.2, 0.14]); pk.pop();
  // long banners either side of the gate
  banner(cl, pk, [-gate - 1.7, 9.8, -hz - 3.45], TOWN.burgundy, TOWN.bannerTrim, rng);
  banner(cl, pk, [gate + 1.7, 9.8, -hz - 3.45], TOWN.burgundy, TOWN.bannerTrim, rng);
  feat.poi(mpoint(m, [0, 7.5, -hz - 3.5]), 'banner'); feat.poi(mpoint(m, [0, 2, -hz - 3.5]), 'gate');
  for (const x of [-gate - 0.2, gate + 0.2]) {
    const tp = [x, 3.0, -hz - 3.5]; mt.color = [0.2, 0.2, 0.2]; mt.rod(tp, add(tp, [0, 0.5, -0.3]), 0.03, 5);
    fire.color = [1, 0.5, 0.15]; fire.blob(add(tp, [0, 0.62, -0.36]), [0.09, 0.16, 0.09], 2, 0.3, 3, 6);
    feat.lamp(mpoint(m, add(tp, [0, 0.3, -1.2])), 9, true, 'torch'); feat.hearths.push(mpoint(m, add(tp, [0, 0.62, -0.36])));
  }

  // donjon
  const dz = hz - 12; st.color = cmul(Stone, 0.95); st.baseShade = 0.7;
  st.box([2, 10, dz], [14, 20, 13], 0.96, 0.96); st.baseShade = 1;
  plan.addBox(c[0] + 2, c[1] + dz, 0, 7.1, 6.6, 'wall');
  st.box([2, 20.4, dz], [14.4, 0.8, 13.4]);
  for (let s = 0; s < 4; s++)
    for (let u = -6; u <= 6.1; u += 2) {
      const q = s === 0 ? [2 + u, 21.3, dz - 6.5] : s === 1 ? [2 + u, 21.3, dz + 6.5] : s === 2 ? [2 - 7, 21.3, dz + u] : [2 + 7, 21.3, dz + u];
      st.box(q, s < 2 ? [1.0, 1.0, 0.5] : [0.5, 1.0, 1.0]);
    }
  for (let f = 0; f < 3; f++) for (let k = -1; k <= 1; k++) {
    const lit = rng.chance(0.5), b = lit ? glow : pl; b.color = lit ? [0.32, 0.26, 0.2] : [0.08, 0.09, 0.1];
    b.box([2 + k * 3.8, 6.5 + f * 4.6, dz - 6.3 + f * 0.09], [0.7, 1.6, 0.1]);
    if (lit && f < 2) feat.lamp(mpoint(m, [2 + k * 3.8, 6.5 + f * 4.6, dz - 7.2]), 6, false, 'window');
  }
  pk.color = [0.4, 0.3, 0.22]; pk.rod([2, 20.8, dz], [2, 27.5, dz], 0.09, 6);
  pennant(cl, [2, 27.3, dz], [0.72, 0.18, 0.15], rng, 4.2, [0.92, 0.8, 0.36]);
  feat.poi(mpoint(m, [3.5, 26.5, dz + 1]), 'pennant');
  sl.color = TOWN.keepRoof; sl.pushAt([2, 20.8, dz], 0); sl.gable([0, 0, 0], 9, 8, 3.4, 0.3); sl.pop();
  st.color = cmul(Stone, 0.9);
  for (const e of [-1, 1]) { const a = [2 + e * 4.5, 20.8, dz - 4], b = [2 + e * 4.5, 20.8, dz + 4], t = [2 + e * 4.5, 24.2, dz]; if (e > 0) st.tri(a, t, b); else st.tri(b, t, a); }

  // bailey: packed earth, a lean-to, practice post and stores
  ground.color = [0.9, 0.86, 0.8]; ground.quad([-hx, 0.03, -hz], [-hx, 0.03, hz], [hx, 0.03, hz], [hx, 0.03, -hz]);
  pk.color = [0.6, 0.48, 0.35];
  for (let x = -hx + 3; x < -hx + 12; x += 3) pk.beam([x, 0, -4.5], [x, 2.6, -4.5], 0.16, 0.16);
  sl.color = [1, 0.94, 0.88];
  sl.quadUV([-hx + 12.5, 2.5, -4.2], [-hx + 1.2, 2.5, -4.2], [-hx + 1.2, 3.9, -10], [-hx + 12.5, 3.9, -10], [0, 0], [3.6, 0], [3.6, 2], [0, 2]);
  w.place(m);
  haystack(w, [-hx + 5, 0, -8], 1.2, 4); barrel(w, [-hx + 9, 0, -7.5]); barrel(w, [-hx + 9.8, 0, -7.9], 0.9); crate(w, [-hx + 10.5, 0, -6.5], 0.7, 20);
  plan.addCircle(c[0] - hx + 5, c[1] - 8, 1.2, 'prop'); plan.addCircle(c[0] - hx + 9.6, c[1] - 7.4, 0.9, 'prop');
  pk.color = [0.55, 0.42, 0.3]; pk.rod([9, 0, -6], [9, 1.9, -6], 0.09, 6); pk.rod([8.3, 1.45, -6], [9.7, 1.45, -6], 0.05, 5);
  const th = w.B('thatch'); th.color = WHITE; th.blob([9, 1.2, -6], [0.28, 0.42, 0.22], 3, 0.15, 4, 7); th.blob([9, 1.85, -6], [0.17, 0.17, 0.17], 4, 0.1, 3, 6);
  plan.addCircle(c[0] + 9, c[1] - 6, 0.45, 'prop');
  for (let i = 0; i < 3; i++) { const tp = [-hx - 8 - i * 6, 0, hz + 4 - i * 9]; tree(w, tp, rng, 1.3, i === 1 ? 1 : 0); plan.addCircle(c[0] + tp[0], c[1] + tp[2], 0.4, 'tree'); }
}

export function banner(cl, pk, top, a, b, rng) {
  pk.color = [0.35, 0.27, 0.2]; pk.rod(add(top, [-0.75, 0, 0]), add(top, [0.75, 0, 0]), 0.04, 5);
  cl.sway = [0, rng.value];
  // burgundy with a swallow tail, a narrow cream hem down each side and a cream diamond
  const L = 4.2, part = (x0, x1, yt, y0, y1, z, c) => { cl.color = c; cl.quadUV(add(top, [x1, -yt, z]), add(top, [x0, -yt, z]), add(top, [x0, -y0, z]), add(top, [x1, -y1, z]), [0, 0], [1, 0], [1, 1], [0, 1], 0.55 * yt / L, 0.55); };
  part(-0.65, 0, 0, L + 0.5, L, -0.03, a); part(0, 0.65, 0, L, L + 0.5, -0.03, a);
  for (const z of [0, -0.06]) {
    part(-0.65, -0.55, 0, L + 0.5, L + 0.42, z, b); part(0.55, 0.65, 0, L + 0.42, L + 0.5, z, b);
    cl.color = b; cl.quadUV(add(top, [0.36, -1.9, z]), add(top, [0, -1.25, z]), add(top, [-0.36, -1.9, z]), add(top, [0, -2.55, z]), [0, 0], [1, 0], [1, 1], [0, 1], 0.2, 0.3);
  }
  cl.sway = [0, 0];
}

/** A long tapering flag streaming from the top of a pole. */
export function pennant(cl, top, c, rng, length, stripe = null) {
  cl.sway = [0, rng.value]; const n = 6, dir = mul([0.86, 0, 0.5], length);
  for (let i = 0; i < n; i++) {
    const u0 = i / n, u1 = (i + 1) / n, h0 = lerp(0.5, 0.12, u0) * length * 0.32, h1 = lerp(0.5, 0.12, u1) * length * 0.32;
    cl.color = stripe && i % 2 === 1 ? stripe : c;
    const a = add(top, mul(dir, u0)), b = add(top, mul(dir, u1));
    cl.quadUV(a, add(a, down(h0 * 2)), add(b, down(h1 * 2)), b, [u0, 1], [u0, 0], [u1, 0], [u1, 1], u0 * 2.4, u1 * 2.4);
  }
  cl.sway = [0, 0];
}
