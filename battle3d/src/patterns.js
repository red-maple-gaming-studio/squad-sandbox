// The materials the clan units are made of, painted in code: small grey tiles (the colour comes from the piece that
// wears them) for cloth, mail, rattan, scales, quilting, wood, steel, leather, fur, hair, hide, bone and bandage, and
// the clans' emblems as cut-out pictures.
import * as THREE from '../../town/vendor/three.module.js';

const N = 256;
function random(seed) { let s = seed * 7919 + 17; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const g = v => { const k = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${k},${k},${k})`; };
const ga = (v, a) => { const k = Math.round(v * 255); return `rgba(${k},${k},${k},${a})`; };

/** Draws something four times so that what crosses an edge of the tile comes back in on the other side. */
function wrap(c, x, y, draw) { for (const dx of [0, x > N / 2 ? -N : N]) for (const dy of [0, y > N / 2 ? -N : N]) { c.save(); c.translate(x + dx, y + dy); draw(c); c.restore(); } }
function blotches(c, r, n, size, lo, hi, a) { for (let i = 0; i < n; i++) { const v = r() < 0.5 ? lo : hi, R = size * (0.5 + r()); wrap(c, r() * N, r() * N, q => { const f = q.createRadialGradient(0, 0, 0, 0, 0, R); f.addColorStop(0, ga(v, a)); f.addColorStop(1, ga(v, 0)); q.fillStyle = f; q.fillRect(-R, -R, R * 2, R * 2); }); } }
function strokes(c, r, n, len, width, lo, hi, a, angle = Math.PI / 2, spread = 0.3) { for (let i = 0; i < n; i++) { const v = lo + (hi - lo) * r(), L = len * (0.5 + r()), t = angle + (r() - 0.5) * spread, b = (r() - 0.5) * L * 0.3; wrap(c, r() * N, r() * N, q => { q.rotate(t); q.strokeStyle = ga(v, a); q.lineWidth = width * (0.5 + r()); q.lineCap = 'round'; q.beginPath(); q.moveTo(-L / 2, 0); q.quadraticCurveTo(0, b, L / 2, 0); q.stroke(); }); } }

// each: [metres one tile covers, base grey, painter]
const TILES = {
  cloth: [0.42, 0.9, (c, r) => { blotches(c, r, 40, 46, 0.7, 1, 0.16); strokes(c, r, 46, 110, 3, 0.45, 0.62, 0.2, Math.PI / 2, 0.5); strokes(c, r, 30, 90, 4, 1, 1, 0.22, Math.PI / 2, 0.5); strokes(c, r, 420, 12, 1, 0.55, 0.75, 0.16, Math.PI / 2, 3); }],
  rag: [0.4, 0.84, (c, r) => { blotches(c, r, 70, 40, 0.35, 1, 0.24); strokes(c, r, 120, 90, 2.4, 0.2, 0.5, 0.35, Math.PI / 2, 0.35); strokes(c, r, 40, 70, 2, 1, 1, 0.2, Math.PI / 2, 0.4); }],
  quilt: [0.24, 0.94, (c, r) => { blotches(c, r, 30, 40, 0.75, 1, 0.14); for (let i = 0; i < 6; i++) { const x = (i + 0.5) * N / 6; for (let k = -8; k <= 8; k++) { c.fillStyle = ga(0.35, 0.42 * Math.pow(1 - Math.abs(k) / 9, 2.2)); c.fillRect(x + k, 0, 1, N); } for (let y = 4; y < N; y += 16) { c.fillStyle = ga(0.25, 0.5); c.fillRect(x - 1, y, 2, 7); } } strokes(c, r, 80, 24, 1.4, 0.5, 0.7, 0.2, 0, 0.6); }],
  mail: [0.15, 0.5, (c, r) => { const n = 12, d = N / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) wrap(c, (i + (j % 2) * 0.5) * d, (j + 0.5) * d, q => { q.lineWidth = 4.4; q.strokeStyle = g(0.24); q.beginPath(); q.ellipse(0, 1.6, d * 0.44, d * 0.5, 0, 0, 7); q.stroke(); q.lineWidth = 3.2; q.strokeStyle = g(0.84 + r() * 0.16); q.beginPath(); q.ellipse(0, 0, d * 0.42, d * 0.48, 0, 0.3, Math.PI * 1.25); q.stroke(); }); }],
  lamellar: [0.22, 0.4, (c, r) => { const nx = 9, ny = 4, w = N / nx, h = N / ny; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = i * w, y = j * h, v = 0.78 + r() * 0.2; c.fillStyle = g(v); c.beginPath(); c.roundRect(x + 1.6, y + 3, w - 3.2, h - 8, 7); c.fill(); c.fillStyle = ga(1, 0.35); c.fillRect(x + 5, y + 8, 4, h - 22); c.fillStyle = g(0.28); for (const k of [0.2, 0.74]) { c.fillRect(x + w / 2 - 2, y + h * k, 4, 6); } } }],
  rattan: [0.13, 0.36, (c, r) => { const n = 8, d = N / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const over = (i + j) % 2, v = 0.78 + r() * 0.22; c.fillStyle = g(v); c.beginPath(); if (over) c.roundRect(i * d - 2, j * d + 4, d + 4, d - 8, 8); else c.roundRect(i * d + 5, j * d - 1, d - 10, d + 2, 7); c.fill(); c.strokeStyle = ga(0.35, 0.5); c.lineWidth = 1.5; c.beginPath(); if (over) { c.moveTo(i * d, j * d + d / 2); c.lineTo(i * d + d, j * d + d / 2); } else { c.moveTo(i * d + d / 2, j * d); c.lineTo(i * d + d / 2, j * d + d); } c.stroke(); } }],
  straw: [0.16, 0.62, (c, r) => { const n = 16, h = N / n; for (let j = 0; j < n; j++) { c.fillStyle = g(0.84 + r() * 0.14); c.fillRect(0, j * h, N, h - 3); let x = r() * 20; while (x < N) { c.strokeStyle = ga(0.3, 0.55); c.lineWidth = 2; c.beginPath(); c.moveTo(x, j * h); c.lineTo(x + 6, j * h + h - 3); c.stroke(); x += 14 + r() * 16; } } }],
  wood: [0.34, 0.86, (c, r) => { blotches(c, r, 20, 50, 0.6, 1, 0.14); strokes(c, r, 190, 130, 2, 0.3, 0.6, 0.3, Math.PI / 2, 0.05); for (const x of [0, 64, 128, 192]) { c.fillStyle = ga(0.16, 0.75); c.fillRect(x, 0, 3, N); c.fillStyle = ga(1, 0.25); c.fillRect(x + 3, 0, 2, N); } }],
  shaft: [0.2, 0.88, (c, r) => { strokes(c, r, 200, 110, 2, 0.35, 0.7, 0.3, Math.PI / 2, 0.08); strokes(c, r, 60, 80, 2, 1, 1, 0.3, Math.PI / 2, 0.08); }],
  steel: [0.3, 0.86, (c, r) => { blotches(c, r, 60, 34, 0.45, 1, 0.22); strokes(c, r, 70, 34, 1.2, 0.3, 0.5, 0.35, 0.6, 2.6); strokes(c, r, 50, 40, 1.6, 1, 1, 0.3, 0.6, 2.6); }],
  rust: [0.26, 0.74, (c, r) => { blotches(c, r, 130, 26, 0.25, 1, 0.34); strokes(c, r, 260, 6, 3, 0.2, 0.5, 0.35, 0, 6); }],
  leather: [0.3, 0.86, (c, r) => { blotches(c, r, 60, 34, 0.5, 1, 0.2); strokes(c, r, 120, 26, 1.4, 0.3, 0.55, 0.32, 0.3, 3); }],
  bands: [0.16, 0.9, (c, r) => { for (let j = 0; j < 5; j++) { const y = j * N / 5; for (let k = 0; k < 14; k++) { c.fillStyle = ga(0.3, 0.5 * Math.pow(1 - k / 14, 2)); c.beginPath(); c.moveTo(0, y + k); c.lineTo(N, y + k); c.lineTo(N, y + k + 1); c.lineTo(0, y + k + 1); c.fill(); } } strokes(c, r, 90, 40, 1.3, 0.5, 0.7, 0.3, 0.1, 0.3); }],
  fur: [0.26, 0.6, (c, r) => { strokes(c, r, 520, 34, 4.5, 0.25, 0.7, 0.6, Math.PI / 2, 0.9); strokes(c, r, 420, 30, 2.6, 0.75, 1, 0.65, Math.PI / 2, 0.9); }],
  hair: [0.16, 0.6, (c, r) => { strokes(c, r, 260, 190, 4, 0.3, 0.7, 0.6, Math.PI / 2, 0.14); strokes(c, r, 150, 170, 2, 0.8, 1, 0.6, Math.PI / 2, 0.14); }],
  hide: [0.5, 0.86, (c, r) => { blotches(c, r, 70, 40, 0.55, 1, 0.2); strokes(c, r, 800, 13, 1.5, 0.35, 0.65, 0.34, Math.PI / 2, 0.8); strokes(c, r, 420, 12, 1.4, 1, 1, 0.3, Math.PI / 2, 0.8); }],
  shag: [0.34, 0.74, (c, r) => { blotches(c, r, 50, 40, 0.4, 1, 0.22); strokes(c, r, 560, 32, 2.6, 0.22, 0.6, 0.45, Math.PI / 2, 0.9); strokes(c, r, 420, 28, 2, 0.9, 1, 0.5, Math.PI / 2, 0.9); }],
  bone: [0.3, 0.88, (c, r) => { blotches(c, r, 70, 24, 0.5, 1, 0.24); strokes(c, r, 90, 30, 1.3, 0.25, 0.5, 0.4, Math.PI / 2, 0.8); }],
  leaf: [0.14, 0.5, (c, r) => { for (let i = 0; i < 240; i++) { const v = 0.35 + r() * 0.65, a = r() * 7; wrap(c, r() * N, r() * N, q => { q.rotate(a); q.fillStyle = g(v); q.beginPath(); q.ellipse(0, 0, 15, 6, 0, 0, 7); q.fill(); q.strokeStyle = ga(0.15, 0.6); q.lineWidth = 1.4; q.stroke(); }); } }],
  plain: [1, 1, () => {}],
};

const DRAGON = 'M58.6 0L59.6 0.2L60.6 2.6L60.7 4.3L61.9 5.9L60.6 8.6L60.6 10.6L61.2 11.7L63 11.9L65.7 7.9L68.2 7.4L68.6 8.3L68.6 9.7L68.3 11.9L67.3 13.7L67.5 14.9L68.2 15L69.8 14.2L70.8 13L72.1 12.7L73.8 12.7L74.8 13.7L74.9 18.5L72.6 19.1L70.6 21L69.8 22.3L69.8 23.3L70.5 23.9L72.8 24.9L73.6 25.9L74.1 26.9L73.9 28.5L72.6 29.7L70 29.9L69 30.4L68.3 30.9L68.2 31.5L68.5 31.8L69.8 31.8L72.1 33.3L73.9 35.6L73.6 37L70.8 38.1L69.3 39.6L69.3 40.6L70.8 42.7L73.8 42.4L76.1 43.9L76.1 45L74.9 46L74.8 47.2L76.1 48.3L77.6 50.7L78.1 54.1L77.6 55.1L76.1 54.8L71.5 49.7L66 46.2L60.6 46.2L58.1 45.7L56.8 46.7L55.1 47.2L54 48.5L54.1 49.7L62.4 50.3L64.9 51L67.3 52.6L69 56.1L69.6 58.4L70.3 63.9L69.1 68L68.5 68.8L68 71.5L66.5 72.6L62.9 73.9L61.2 76.7L61.7 77.4L63.2 77.4L66.5 78.4L66.7 79.7L67.5 80.4L67.5 80.9L66.8 81.5L61.6 83.2L60.1 85.1L60.2 88.3L58.1 89.6L57.4 89.6L56.9 89.1L56.1 85.6L54.8 83.7L52.5 82L52.1 81L52.3 75.2L52.6 74.4L53.1 73.9L54.6 73.6L56.1 71.5L62.2 70.3L63.9 67.2L64.2 66L64 59.7L63.5 58.4L61.6 56.6L58.3 57.3L58.4 57.9L59.9 58.4L60.6 59.1L61.1 60.4L60.9 62L61.4 63L61.4 64.5L60.6 67.5L59.2 68.3L55.8 68.3L53.5 67.8L52.6 69.1L52.6 72.1L51.2 73.9L49.8 76.7L48.8 79.4L46.7 80.7L45.5 80.7L45 81.8L43.9 82.8L41.7 83.3L41.1 82.2L41.4 81.5L42.2 81.2L42.9 79.9L44.9 80L45.2 78.7L44.9 76.4L45.4 75.6L45.2 72.8L47 70.6L47.2 68.6L48.7 67.2L50.7 67L52.5 66.3L53.1 63.5L52.8 59.4L53.8 58.3L55.6 57.8L56.1 57.1L53.6 56.9L52.8 57.8L49.2 59.4L48.2 60.7L45.7 61.9L44.7 64.7L43.4 65.7L41.9 66L41.6 66.5L41.1 69.1L40.3 71L39.1 71.8L37 71.9L36.3 71.3L36.6 70L36.3 66.5L35.3 65.2L33.8 64.2L32.5 61.6L31 60.6L30 59.1L27.1 58.3L26.1 55.4L25.4 54.8L23.1 54.3L22.3 53.6L21.9 52.8L21.9 49.7L22.4 44.1L23.1 42.6L24.4 43.1L25.6 42.7L26.7 43.1L26.7 50.7L27.1 52.8L27.7 53.8L29.9 54L32.5 55.9L34.7 55.9L36 55.1L36.8 49.8L36.3 47.5L35.1 46.4L35.1 45.5L35.8 44.9L35.8 43.7L34.3 42.4L33 39.6L33.5 37.8L33.3 36.1L32.2 35.1L29 35L29.2 34.2L30.4 34L30.9 33.3L30.7 32.3L29.5 31.2L29.5 30.4L30.5 29.4L32.5 28.5L33.3 27.2L35.3 25.6L35.6 24.8L39.8 22.6L41.1 20.5L41.9 20.3L43.2 18.8L44.1 18.5L45.7 18.8L46 21.3L47.7 24.6L48.3 24.6L48.7 24.1L49.7 19.5L51 19L52 19.6L52 20.6L51.2 21.5L50.8 22.6L52.3 24.6L52.3 27.2L49.8 28.7L49.7 29.9L51.7 30.9L54.5 31.5L55.4 32.8L55.3 34.8L54.3 36.6L53.8 38.6L54 40.3L54.3 40.6L58.3 40.8L58.1 32.2L57.4 30.4L57.3 27.7L55.6 23.8L55.4 19.1L56.4 16.8L56.4 15.5L55.8 14.5L55.8 9.9L56.4 6.4L57.1 5.1L57.4 1.7L58.1 0.3L58.6 0.2ZM42.4 25.6L40.6 27.9L40.6 28.5L41.7 28.5L43.2 28.1L43.7 27.4L43.7 25.9L42.6 25.6ZM37.6 31.7L36.3 32.8L36.3 33.8L37.5 34.2L37.8 34.7L37.6 40.4L38.3 41.4L40.6 41.3L41.3 40.8L42.2 38.8L41.9 34.8L40.6 33.8L38.6 33.7L38.3 33.3L38.4 31.7L37.8 31.7ZM26.9 36L27.7 36L30.4 38L30.9 39.4L30 40.3L28.5 40.1L27.6 40.4L26.9 39.9L26.9 38.9L26.4 38.1L26.9 36.1ZM45.7 36.6L45.2 37.1L45 40.1L47.2 40.4L48 39.9L49 39.9L50.3 39.8L50 38.3L48 36.8L45.9 36.6ZM43.2 56.8L42.2 57.4L42.1 58.9L42.7 60.6L44.4 61.1L45.4 61.1L44.6 59.4L44.4 57.9L43.4 56.8ZM64.4 85.6L65.8 86L67.3 88.6L67.3 90.6L66 91.9L65.8 93.1L66.8 94.1L68.3 97.9L69.8 98.7L69.6 100L69 100L68.5 98.8L67.7 98.2L63.4 98.2L62 96.9L62.2 93.1L60.6 88.1L62 85.8L64.4 85.8Z';
const line = (c, w, pts) => { c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); };
// emblems are drawn in white (and greys) on nothing, in a box 100 across
const EMBLEMS = {
  dragon: c => c.fill(new Path2D(DRAGON), 'evenodd'),
  // Ly and Jade: a medallion with a coiled figure
  coil: c => { c.beginPath(); c.arc(50, 50, 46, 0, 7); c.fill(); c.strokeStyle = g(0.5); line(c, 4, Array.from({ length: 40 }, (_, i) => [50 + Math.cos(i / 6.3) * 40, 50 + Math.sin(i / 6.3) * 40])); line(c, 8, Array.from({ length: 34 }, (_, i) => { const a = i / 5, q = 6 + i * 0.8; return [50 + Math.cos(a) * q, 50 + Math.sin(a) * q]; })); for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.5; line(c, 5, [[50 + Math.cos(a) * 24, 50 + Math.sin(a) * 24], [50 + Math.cos(a + 0.35) * 36, 50 + Math.sin(a + 0.35) * 36]]); } },
  flake: c => { line(c, 6, Array.from({ length: 41 }, (_, i) => [50 + Math.cos(i / 6.36) * 45, 50 + Math.sin(i / 6.36) * 45])); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, p = (q, d = 0) => [50 + Math.cos(a + d) * q, 50 + Math.sin(a + d) * q]; line(c, 5, [p(0), p(36)]); line(c, 4, [p(33, 0.34), p(21), p(33, -0.34)]); } },
  // the Frost shield: antlered marks above and below the boss
  antler: c => { for (const s of [-1, 1]) { line(c, 7, [[50 + s * 13, 30], [50 + s * 22, 18], [50 + s * 15, 2]]); line(c, 6, [[50 + s * 20, 22], [50 + s * 32, 26]]); line(c, 5, [[50 + s * 18, 12], [50 + s * 29, 9]]); line(c, 7, [[50, 90], [50 + s * 12, 72], [50 + s * 24, 64]]); line(c, 5, [[50 + s * 12, 72], [50 + s * 22, 78]]); line(c, 5, [[50, 90], [50 + s * 11, 84]]); } line(c, 7, [[50, 70], [50, 99]]); },
  // the Black clan's broken arch over a blade
  arch: c => { c.beginPath(); c.moveTo(50, 4); c.quadraticCurveTo(62, 20, 92, 28); c.lineTo(98, 44); c.quadraticCurveTo(86, 48, 82, 66); c.quadraticCurveTo(70, 38, 50, 34); c.quadraticCurveTo(30, 36, 12, 48); c.lineTo(22, 68); c.quadraticCurveTo(4, 56, 4, 42); c.quadraticCurveTo(38, 24, 50, 4); c.fill(); c.beginPath(); c.moveTo(34, 60); c.lineTo(60, 50); c.lineTo(66, 60); c.lineTo(57, 64); c.lineTo(56, 98); c.lineTo(44, 98); c.lineTo(45, 66); c.fill(); },
  // and its thorned spear
  thorn: c => { c.beginPath(); c.moveTo(50, 2); c.lineTo(57, 14); c.lineTo(55, 40); c.lineTo(78, 8); c.lineTo(74, 30); c.lineTo(56, 52); c.lineTo(57, 60); c.lineTo(66, 64); c.lineTo(55, 70); c.lineTo(50, 99); c.lineTo(45, 70); c.lineTo(34, 64); c.lineTo(43, 60); c.lineTo(44, 52); c.lineTo(22, 34); c.lineTo(16, 12); c.lineTo(45, 40); c.lineTo(43, 14); c.fill(); },
  knot: c => { for (let i = 0; i < 6; i++) { c.save(); c.translate(50, 50); c.rotate(i * Math.PI / 3); c.lineWidth = 5; c.beginPath(); c.ellipse(0, -28, 9, 17, 0, 0, 7); c.stroke(); c.restore(); } },
};

// Every pattern is one layer of a single array texture, so all a unit wears is one draw call. Layer 0 is plain white.
const NAMES = ['', ...Object.keys(TILES), ...Object.keys(EMBLEMS).map(n => 'emblem:' + n)];
/** The layer of a pattern, as the crowd's shader reads it: a half added marks a cut-out picture, which does not repeat. */
export function layer(name) { const i = NAMES.indexOf(name || ''); if (i < 0) throw new Error('no pattern called ' + name); return i + (name && name.startsWith('emblem:') ? 0.5 : 0); }
let sheet = null;
/** All patterns (drawn the first time they are asked for). */
export function patterns() {
  if (sheet) return sheet;
  const data = new Uint8Array(N * N * 4 * NAMES.length), cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d', { willReadFrequently: true });
  NAMES.forEach((name, i) => {
    c.save(); c.clearRect(0, 0, N, N);
    if (name.startsWith('emblem:')) { c.scale(N / 100, N / 100); c.fillStyle = c.strokeStyle = '#fff'; c.lineCap = c.lineJoin = 'round'; EMBLEMS[name.slice(7)](c); }
    else { const [, base, draw] = TILES[name] || [0, 1, null]; c.fillStyle = g(base); c.fillRect(0, 0, N, N); if (draw) draw(c, random(name.length * 31 + name.charCodeAt(0))); }
    c.restore();
    const px = c.getImageData(0, 0, N, N).data, o = i * N * N * 4;
    for (let y = 0; y < N; y++) data.set(px.subarray(y * N * 4, (y + 1) * N * 4), o + (N - 1 - y) * N * 4);   // bottom row first, as pictures are uploaded
  });
  const t = sheet = new THREE.DataArrayTexture(data, N, N, NAMES.length);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
/** Tiles per metre of a material. */
export const density = name => (TILES[name] ? 1 / TILES[name][0] : 1);
