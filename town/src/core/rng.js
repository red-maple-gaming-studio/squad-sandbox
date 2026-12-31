// Seeded random numbers and tileable value noise, so the town is the same on every run.

/** Small deterministic random source (xorshift32). */
export class Rng {
  /** @param {number} seed any integer */
  constructor(seed) {
    this.s = (Math.imul(seed | 0, 747796405) + 2891336453) >>> 0;
    if (this.s === 0) this.s = 0x9e3779b9;
    this.next();
  }
  /** Next raw 32-bit unsigned integer. */
  next() {
    let s = this.s;
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return (this.s = s);
  }
  /** A float in [0, 1). */
  get value() { return (this.next() & 0xffffff) / 16777216; }
  /** A float in [-1, 1). */
  get signed() { return this.value * 2 - 1; }
  /** A float in [a, b). */
  range(a, b) { return a + (b - a) * this.value; }
  /** An integer in [a, b). */
  int(a, b) { return b <= a ? a : a + (this.next() % (b - a)); }
  /** True with probability p. */
  chance(p) { return this.value < p; }
  /** One of the arguments. */
  pick(...items) { return items[this.int(0, items.length)]; }
  /** One element of an array. */
  pickFrom(items) { return items[this.int(0, items.length)]; }
  /** A point in the unit disc, as [x, y]. */
  inCircle() { const a = this.value * 6.2831853, r = Math.sqrt(this.value); return [Math.cos(a) * r, Math.sin(a) * r]; }
  /** Nudge a colour [r, g, b] in hue, saturation and value by up to `amount`. */
  jitter(c, amount) {
    const [h, s, v] = rgbToHsv(c);
    const h2 = h + this.signed * amount * 0.25, s2 = s + this.signed * amount, v2 = v + this.signed * amount;
    return hsvToRgb(h2 - Math.floor(h2), clamp01(s2), clamp01(v2));
  }
}

const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);

export function rgbToHsv([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h /= 6; if (h < 0) h += 1;
  }
  return [h, max <= 0 ? 0 : d / max, max];
}

export function hsvToRgb(h, s, v) {
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  switch (((i % 6) + 6) % 6) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    default: return [v, p, q];
  }
}

/** Hash of two integers and a seed, 0..1. */
export function hash01(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h ^= h >>> 16;
  return (h & 0xffffff) / 16777216;
}

function tileUV(x, y, px, py, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  const a = hash01(x0, y0, seed), b = hash01(x1, y0, seed), c = hash01(x0, y1, seed), d = hash01(x1, y1, seed);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

/**
 * Fractal noise over a unit square that tiles. `baseCells` is the number of lattice cells across the tile;
 * `stretchU` above 1 gives streaks running along v.
 */
export function fbm(u, v, baseCells, octaves, seed, stretchU = 1) {
  let sum = 0, amp = 0.5, norm = 0, cells = baseCells;
  for (let o = 0; o < octaves; o++) {
    const cu = Math.max(1, Math.round(cells * stretchU));
    sum += amp * tileUV(u * cu, v * cells, cu, cells, seed + o * 17); norm += amp; amp *= 0.5; cells *= 2;
  }
  return sum / norm;
}
