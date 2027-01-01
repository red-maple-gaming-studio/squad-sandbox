// East Asian timber halls, built in code: a stone platform, an odd number of bays between dark red columns, plaster
// and paper-lattice walls, bracket blocks under the eaves and a tiled hip roof whose line sags towards the eaves and
// lifts at the corners (after the "raising the roof" rule of the Song building manual, tuned by eye).
// buildHall takes the same house record as buildHouse (houses.js) and reports the same features, so a town or a
// yard can be built with either. The numbers to tune are in KIT.
import { Rng } from '../core/rng.js';
import { add, cmul, euler, trs, mmul, mpoint } from './meshbuilder.js';
import { interior, innExtras, sign, lantern } from './houses.js';
import { PALETTE as P } from '../render/palette.js';

export const KIT = {
  platform: 0.36,        // height of the stone platform
  storey: 3.0,           // column height of the ground storey
  upper: 2.3,            // column height of an upper storey
  overhang: 1.0,         // how far the eaves reach past the columns
  rise: 0.34,            // ridge height as a share of the roof's depth
  curve: 1.75,           // 1 = straight slope; larger = flatter at the eaves and steeper at the ridge
  cornerLift: 0.42,      // metres the eave corners turn up
  skirt: 0.9,            // reach of the lower roof round a two-storey hall
};
const OPEN = { smith: 1, carpenter: 1, potter: 1, dyer: 1, stable: 1 };

/** A roof surface patch drawn from both sides (the underside shows from below the eaves). */
function sheet(b, g, nu, nt, under) {
  for (let i = 0; i < nu; i++) for (let j = 0; j < nt; j++) {
    const p00 = g(i / nu, j / nt), p10 = g((i + 1) / nu, j / nt), p11 = g((i + 1) / nu, (j + 1) / nt), p01 = g(i / nu, (j + 1) / nt);
    if (b.quadUV) b.quadUV(p00, p10, p11, p01, p00.uv, p10.uv, p11.uv, p01.uv); else b.quad(p00, p10, p11, p01);
    if (under) { const c = b.color; b.color = cmul(c, 0.55); b.quad(p01, p11, p10, p00); b.color = c; }
  }
}
/**
 * A hip roof with a curved line. ex, ez: half-sizes of the eaves; rl: half-length of the ridge; y: eaves height;
 * R: rise. Returns the ridge height. `hole` > 0 leaves the middle open (the skirt roof round an upper storey).
 */
function roof(w, ex, ez, rl, y, R, tint, rng, hole = 0) {
  const tiles = w.B('rooftile'), rd = w.B('stone'), t1 = hole > 0 ? hole : 1;
  const H = (u, t) => y + R * Math.pow(t, KIT.curve) + KIT.cornerLift * Math.pow(Math.abs(u), 3) * (1 - t) * (1 - t) - 0.05 * Math.sin(Math.min(1, t * 1.2) * Math.PI);
  const TU = 1 / 1.3, TV = 1 / 1.9, slope = Math.hypot(ez, R);   // one texture repeat: 4 ribs in 1.3 m, 4 courses in 1.9 m
  const uv = (p, across, t) => { p.uv = [across * TU, t * slope * TV]; return p; };
  const front = s => (a, b) => { const u = a * 2 - 1, t = b * t1, hx = ex + (rl - ex) * t; return uv([u * hx * s, H(u, t), s * ez * (1 - t)], u * hx, t); };
  const side = s => (a, b) => { const u = a * 2 - 1, t = b * t1, hx = ex + (rl - ex) * t; return uv([s * hx, H(u, t), -u * s * ez * (1 - t)], u * ez * (1 - t), t * (ex - rl) / ez); };
  tiles.color = tint; tiles.washAmp = 0.16;
  for (const s of [1, -1]) { sheet(tiles, (a, b) => front(s)(s > 0 ? 1 - a : a, b), 10, 6, true); sheet(tiles, (a, b) => side(s)(1 - a, b), 8, 6, true); }
  tiles.washAmp = 0.1;
  // ridges: one along the top, one down each hip, ending in a lifted tip
  rd.color = P.ridge;
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    let prev = null;
    for (let k = 0; k <= 6; k++) { const t = (k / 6) * t1, hx = ex + (rl - ex) * t, p = [sx * hx, H(1, t) + 0.06, sz * ez * (1 - t)]; if (prev) rd.rod(prev, p, k === 1 ? 0.07 : 0.1, 5, 0.1); prev = p; }
    const tip = [sx * ex, H(1, 0) + 0.06, sz * ez]; rd.rod(tip, [sx * (ex + 0.22), tip[1] + 0.24, sz * (ez + 0.22)], 0.07, 5, 0.02);
  }
  const top = y + R * Math.pow(t1, KIT.curve);
  if (hole === 0) {
    rd.rod([-rl - 0.1, top + 0.12, 0], [rl + 0.1, top + 0.12, 0], 0.15, 6);
    for (const s of [1, -1]) { rd.rod([s * (rl + 0.05), top + 0.1, 0], [s * (rl + 0.5), top + 0.55, 0], 0.13, 6, 0.03); }
  }
  // the eaves board, following the lifted line
  const tb = w.B('timber'); tb.color = P.timberDark;
  for (const s of [1, -1]) for (let i = 0; i < 10; i++) {
    const a = front(s)(i / 10, 0), b = front(s)((i + 1) / 10, 0); tb.rod([a[0], a[1] - 0.06, a[2]], [b[0], b[1] - 0.06, b[2]], 0.06, 4);
    if (i < 8) { const c = side(s)(i / 8, 0), d = side(s)((i + 1) / 8, 0); tb.rod([c[0], c[1] - 0.06, c[2]], [d[0], d[1] - 0.06, d[2]], 0.06, 4); }
  }
  return top;
}
/** Columns on a rectangle, with a beam on top and bracket blocks (a much simplified dougong) under the eaves. */
function frame(w, xs, hd, y, H, r) {
  const col = w.B('plain'), tb = w.B('timber'), st = w.B('stone');
  for (const x of xs) for (const z of [hd, -hd]) {
    col.color = P.timberRed; col.baseShade = 0.78; col.cylinder([x, y, z], r, H, 8, r * 0.9); col.baseShade = 1;
    st.color = P.stone; st.cylinder([x, y - 0.02, z], r * 1.6, 0.12, 8);
    tb.color = P.timberDark; tb.box([x, y + H + 0.3, z], [0.34, 0.16, 0.34]); tb.box([x, y + H + 0.46, z], [0.62, 0.14, 0.2]); tb.box([x, y + H + 0.46, z], [0.2, 0.14, 0.62]);
    tb.box([x, y + H + 0.6, z + Math.sign(z) * 0.24], [0.5, 0.12, 0.5]);
  }
  const x0 = xs[0], x1 = xs[xs.length - 1];
  tb.color = P.timberRed;
  for (const z of [hd, -hd]) { tb.box([(x0 + x1) / 2, y + H + 0.1, z], [x1 - x0 + 0.5, 0.26, 0.2]); tb.box([(x0 + x1) / 2, y + H - 0.32, z], [x1 - x0, 0.14, 0.12]); }
  for (const x of [x0, x1]) { tb.box([x, y + H + 0.1, 0], [0.2, 0.26, hd * 2 + 0.5]); tb.box([x, y + H - 0.32, 0], [0.12, 0.14, hd * 2]); }
}
/** A paper window behind a timber lattice, on a wall facing +z at depth z. */
function lattice(w, x0, x1, y0, y1, z, rng) {
  const paper = w.B('glow'), tb = w.B('timber');
  paper.color = cmul(P.paper, rng.chance(0.7) ? 0.85 : 0.7);   // the glow material brightens these at dusk
  paper.quad([x1, y0, z], [x1, y1, z], [x0, y1, z], [x0, y0, z]);
  tb.color = cmul(P.lattice, 1.5);
  const nx = Math.max(2, Math.round((x1 - x0) / 0.3)), ny = Math.max(2, Math.round((y1 - y0) / 0.3));
  for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; tb.box([x, (y0 + y1) / 2, z + 0.02], [i % nx ? 0.03 : 0.07, y1 - y0, 0.04]); }
  for (let j = 0; j <= ny; j++) { const yy = y0 + (y1 - y0) * j / ny; tb.box([(x0 + x1) / 2, yy, z + 0.02], [x1 - x0, j % ny ? 0.03 : 0.07, 0.04]); }
}
/** The walls of one storey between the columns: plaster with a timber dado; on the front, a door bay and lattice windows. */
function walls(w, xs, hd, y, H, plaster, rng, o) {
  const pl = w.B('plaster'), tb = w.B('timber'), pk = w.B('planks'), n = xs.length - 1, mid = (n - 1) / 2, x0 = xs[0], x1 = xs[n];
  pl.color = plaster;
  const panel = (a, b, flip) => { if (flip) pl.quad(a, [a[0], y + H, a[2]], [b[0], y + H, b[2]], b); else pl.quad(b, [b[0], y + H, b[2]], [a[0], y + H, a[2]], a); };
  panel([x0, y, -hd + 0.06], [x1, y, -hd + 0.06], true);                                 // back
  panel([x1, y, -hd], [x1, y, hd], true); panel([x0, y, hd], [x0, y, -hd], true);        // sides
  tb.color = P.timberDark;
  for (const x of [x0, x1]) { tb.box([x, y + 0.45, 0], [0.1, 0.12, hd * 2]); tb.box([x, y + H * 0.5, 0], [0.1, 0.1, hd * 2]); }
  tb.box([(x0 + x1) / 2, y + 0.45, -hd + 0.06], [x1 - x0, 0.12, 0.1]);
  if (o.open) return;
  for (let i = 0; i < n; i++) {
    const a = xs[i] + 0.14, b = xs[i + 1] - 0.14, z = hd - 0.06;
    if (i === mid && o.door) {
      // the door bay: two leaves in vermilion, a threshold and a lintel
      const c = (a + b) / 2, dw = Math.min(1.9, b - a - 0.3);
      pl.color = plaster; pl.quad([b, y, z], [b, y + H, z], [c + dw / 2, y + H, z], [c + dw / 2, y, z]); pl.quad([c - dw / 2, y, z], [c - dw / 2, y + H, z], [a, y + H, z], [a, y, z]); pl.quad([c + dw / 2, y + 2.3, z], [c + dw / 2, y + H, z], [c - dw / 2, y + H, z], [c - dw / 2, y + 2.3, z]);
      pk.color = o.gateRed ? P.vermilion : cmul(P.timberRed, 0.9);
      for (const s of [-1, 1]) { pk.box([c + s * dw / 4, y + 1.15, z + 0.03], [dw / 2 - 0.03, 2.3, 0.07]); }
      tb.color = P.timberDark; tb.box([c, y + 2.36, z + 0.04], [dw + 0.3, 0.14, 0.14]); tb.box([c, y + 0.05, z + 0.04], [dw + 0.2, 0.1, 0.16]);
      const mt = w.B('metal'); mt.color = P.gold; for (const s of [-1, 1]) mt.blob([c + s * 0.12, y + 1.2, z + 0.08], [0.04, 0.04, 0.03], 3, 0, 3, 5);
    } else {
      pl.color = plaster; pl.quad([b, y, z], [b, y + 0.95, z], [a, y + 0.95, z], [a, y, z]); pl.quad([b, y + H - 0.5, z], [b, y + H, z], [a, y + H, z], [a, y + H - 0.5, z]);
      lattice(w, a, b, y + 0.95, y + H - 0.5, z, rng);
      tb.color = P.timberDark; tb.box([(a + b) / 2, y + 0.92, z + 0.03], [b - a, 0.1, 0.1]);
    }
  }
}

/**
 * Build one hall into the batches. h: { seed, pos: [x, z], yawDeg, w, d, storeys, kind }. Reports lamps, smoke
 * holes and points of interest through `feat`, and writes the eaves and ridge heights back onto the house.
 */
export function buildHall(w, h, feat) {
  const rng = new Rng(h.seed), open = !!OPEN[h.kind], two = h.storeys > 1 && !open;
  const m = trs([h.pos[0], 0, h.pos[1]], euler(0, h.yawDeg, 0)); w.place(m);
  const hw = h.w / 2 - 0.5, hd = h.d / 2 - 0.5, bays = h.w >= 10.5 ? 5 : 3, xs = []; for (let i = 0; i <= bays; i++) xs.push(-hw + (2 * hw) * i / bays);
  const plaster = rng.jitter(rng.pick(P.parchment, P.plasterWarm, P.plasterCool, P.parchment), 0.03);
  const tile = rng.jitter(rng.chance(0.75) ? P.roofTile : P.roofTileWarm, 0.03), base = open ? 0.2 : KIT.platform;
  // the platform and its steps
  const st = w.B('stone'); st.color = P.stone; st.baseShade = 0.75;
  if (open) { st.box([0, 0.1, -hd], [h.w + 0.3, 0.2, 0.6]); st.box([-hw - 0.2, 0.1, 0], [0.6, 0.2, h.d]); st.box([hw + 0.2, 0.1, 0], [0.6, 0.2, h.d]); }
  else { st.box([0, base / 2, 0], [h.w + 0.5, base, h.d + 0.5]); st.box([0, base * 0.33, hd + 0.75], [2.6, base * 0.66, 0.7]); st.box([0, base * 0.16, hd + 1.15], [2.9, base * 0.33, 0.6]); }
  st.baseShade = 1;
  // ground storey
  const H = KIT.storey + rng.range(-0.1, 0.15);
  frame(w, xs, hd, base, H, 0.17);
  walls(w, xs, hd, base, H, plaster, rng, { open, door: true, gateRed: h.kind === 'inn' || rng.chance(0.3) });
  if (open) interior(w, h, rng, -hw, hw, -hd, hd, H + base, plaster, cmul(P.timberDark, 1.6), feat, m);
  let eaves = base + H + 0.62, ridge;
  const over = KIT.overhang, ex = hw + over, ez = hd + over;
  if (two) {
    // a lower roof round the building, then a smaller storey and the main roof
    const inset = 0.9, hw2 = hw - inset, hd2 = hd - inset, t1 = (over + inset - 0.1) / (hd + over);
    roof(w, ex, ez, Math.max(0.6, hw - hd * 0.75), eaves, ez * 2 * KIT.rise * 0.8, tile, rng, Math.min(0.6, t1));
    const y2 = eaves + ez * 2 * KIT.rise * 0.8 * Math.pow(Math.min(0.6, t1), KIT.curve) - 0.25, xs2 = xs.map(x => x * hw2 / hw), H2 = KIT.upper;
    frame(w, xs2, hd2, y2, H2, 0.14);
    walls(w, xs2, hd2, y2, H2, plaster, rng, { open: false, door: false });
    const tb = w.B('timber'); tb.color = P.timberRed;   // a balcony rail
    for (const z of [hd2 + 0.5, -hd2 - 0.5]) tb.box([0, y2 + 0.7, z], [hw2 * 2 + 1, 0.07, 0.07]);
    for (const x of [hw2 + 0.5, -hw2 - 0.5]) tb.box([x, y2 + 0.7, 0], [0.07, 0.07, hd2 * 2 + 1]);
    eaves = y2 + H2 + 0.62;
    ridge = roof(w, hw2 + over, hd2 + over, Math.max(0.6, hw2 - hd2 * 0.55), eaves, (hd2 + over) * 2 * KIT.rise, tile, rng);
  } else ridge = roof(w, ex, ez, Math.max(0.6, hw - hd * 0.55), eaves, ez * 2 * KIT.rise, tile, rng);
  h.eaves = eaves; h.ridge = ridge;
  // smoke rises from a hole near the ridge of some
  if (h.kind !== 'stable' && (rng.chance(0.5) || h.kind === 'inn' || h.kind === 'smith')) feat.chimneys.push(mpoint(m, [rng.range(-0.4, 0.4) * hw, ridge + 0.3, -0.3]));
  // what the kind adds: a lantern by the door, a shop's awning and counter, the inn's porch, a hanging sign
  const zf = hd;
  if (!open) {
    const lx = xs[(bays + 1) / 2] - 0.05, lp = [lx, base + 2.45, zf + 0.75];
    const mt = w.B('metal'); mt.color = P.ink; mt.rod([lx, base + 2.9, zf + 0.1], [lx, base + 2.9, zf + 0.75], 0.025, 5);
    lantern(w, lp); feat.lamp(mpoint(m, add(lp, [0, -0.3, 0.6])), 7.5, false, 'door');
  }
  if (h.kind === 'shop') {
    const cl = w.B('clothsway'), pk = w.B('planks'), tb = w.B('timber'), side = rng.chance(0.5) ? 1 : -1, a = side > 0 ? xs[(bays + 1) / 2] + 0.1 : xs[0], b = side > 0 ? xs[bays] : xs[(bays - 1) / 2] - 0.1;
    cl.color = rng.pickFrom(P.awnings);
    cl.quad([a, base + 2.75, zf + 0.1], [b, base + 2.75, zf + 0.1], [b, base + 2.2, zf + 1.9], [a, base + 2.2, zf + 1.9]); cl.quad([a, base + 2.2, zf + 1.9], [b, base + 2.2, zf + 1.9], [b, base + 2.75, zf + 0.1], [a, base + 2.75, zf + 0.1]);
    cl.cloth([a, base + 2.2, zf + 1.9], [b, base + 2.2, zf + 1.9], 0.3, 1, 5);
    tb.color = P.timberDark; for (const x of [a + 0.1, b - 0.1]) tb.rod([x, 0, zf + 1.85], [x, base + 2.2, zf + 1.85], 0.05, 5);
    pk.color = [0.74, 0.6, 0.42]; pk.box([(a + b) / 2, base + 0.45, zf + 0.9], [b - a - 0.4, 0.9, 0.7]);
  }
  if (h.kind === 'inn') innExtras(w, h, cmul(P.timberRed, 1.1), feat, mmul(m, trs([0, 0, 0])));
  if (h.kind === 'shop' || h.kind === 'inn' || (open && h.kind !== 'stable')) {
    const inn = h.kind === 'inn', sp = [inn ? -2.6 : rng.range(-hw + 0.8, hw - 0.8), inn ? 4.2 : 3.3, h.d / 2 + 0.5];
    sign(w, sp, P.vermilion, rng, inn ? 1.5 : 1, h.kind); feat.poi(mpoint(m, add(sp, [0, -0.5, 0.8])), 'sign');
  }
}
