// Battle board: two 3x3 squads of Tier 1 units on the meadow, placed by drag and drop.
// The drag code follows script.js (the Squad Sandbox): pointer events, so it also works on touch screens.

"use strict";

// A page can load this script with its own settings in window.BOARD_PAGE, set before the script tag (sword-qi.html
// does: another background and grid, more units, its own saved board). Without it, this is the battle board.
//   storageKey, viewKey   where the board and the view are saved
//   rowY, colLines        the grid on that page's background (same 2048x1152 board space)
//   depth                 [scale at the back row's feet, scale at the front row's]: units grow towards the front
//   lines, anims, scales, mounted   extra unit groups for the Units panel, with their clips and sizes
//   ownUnitsOnly          the Units panel has that page's groups only, none of the battle board's units
//   playHint              the Play button's tooltip while nothing on the board can attack
//   sample                that page's Load sample
//   countY                where the two count pills sit (board y), when the top of the picture is covered
//   grid                  draw the grid's lines on the board (a background with no grid painted in it); the page's
//                         #btn-grid shows and hides them
const PAGE = window.BOARD_PAGE || {};
const SVGNS = "http://www.w3.org/2000/svg";
const SIDES = ["blue", "red"];
const STORAGE_KEY = PAGE.storageKey || "squad-sandbox:battle:v1";

// ---------- board geometry (background.png pixels, 2048x1152, measured from the image) ----------
const ROW_Y = PAGE.rowY || [423, 579, 780, 996];
// Slanted column lines: x at the top line (y 423) and the bottom line (y 996), left to right on screen.
const COL_LINES = PAGE.colLines || {
  blue: [[262.4, 15.7], [464.6, 268.3], [689.1, 543.6], [890.9, 800.9]],
  red: [[1164.2, 1247.2], [1363.9, 1503.5], [1592.6, 1776.6], [1795.8, 2026.5]],
};
const xAt = (line, y) => line[0] + (line[1] - line[0]) * (y - ROW_Y[0]) / (ROW_Y[3] - ROW_Y[0]);

// Gap between a unit's feet and its tile's bottom border, as a share of the tile's height.
const FEET_MARGIN = 0.1;
// Tiles are keyed "row-col": row 0-2 top to bottom, col 0-2 left to right on screen.
const KEYS = [0, 1, 2].flatMap(r => [0, 1, 2].map(c => `${r}-${c}`));
const GEOM = {};
for (const side of SIDES) for (const k of KEYS) {
  const [row, col] = k.split("-").map(Number);
  const l = COL_LINES[side], y0 = ROW_Y[row], y1 = ROW_Y[row + 1];
  const quad = [[xAt(l[col], y0), y0], [xAt(l[col + 1], y0), y0], [xAt(l[col + 1], y1), y1], [xAt(l[col], y1), y1]];
  // Feet stand a small margin above the tile's bottom border, centred between the slanted lines at that height.
  const feetY = y1 - FEET_MARGIN * (y1 - y0);
  GEOM[`${side}:${k}`] = {
    quad, cx: quad.reduce((s, p) => s + p[0], 0) / 4, cy: (y0 + y1) / 2,
    feetX: (xAt(l[col], feetY) + xAt(l[col + 1], feetY)) / 2, feetY,
  };
}

// ---------- units ----------
// Tier 1 sprites have a blue and a red PNG each, already facing the right way (blue right, red left).
// Tier 2-3 sprites are blue only (assets/tier2-3/, all facing right): the red side shows them mirrored for now.
// Each class line starts with its Tier 1 unit, then its Tier 2-3 units, as in _overview-by-class-line.png.
const LINES = PAGE.ownUnitsOnly ? PAGE.lines : [
  ...(PAGE.lines || []),
  { name: "New · animated", units: [["fighter-anim", "New Fighter"], ["fighter-anim2", "New Fighter 2"], ["crossbow-anim", "New Crossbowman"], ["bowman-anim", "New Bowman"], ["rider-anim", "New Rider"]] },
  { name: "Fighter line", units: [["fighter", "Fighter"], ["soldier", "Soldier"], ["sentinel", "Sentinel"], ["champion", "Champion"]] },
  { name: "Pikeman line", units: [["pikeman", "Pikeman"], ["spearman", "Spearman"], ["centurion", "Centurion"]] },
  { name: "Militia line", units: [["militia", "Militia"], ["skirmisher", "Skirmisher"], ["ranger", "Ranger"], ["rogue", "Rogue"], ["assassin", "Assassin"]] },
  { name: "Bowman line", units: [["bowman", "Bowman"], ["archer", "Archer"], ["warbow", "Warbow"], ["crossbowman", "Crossbowman"], ["arbalest", "Arbalest"]] },
  { name: "Novice line", units: [["novice", "Novice"], ["apprentice", "Apprentice"], ["fire-mage", "Fire Mage"], ["ice-mage", "Ice Mage"]] },
  { name: "Medic line", units: [["medic", "Medic"], ["priestess", "Priestess"], ["templar", "Templar"]] },
  { name: "Rider line", units: [["rider", "Rider"], ["cavalier", "Cavalier"], ["scout", "Scout"], ["knight", "Knight"], ["hussar", "Hussar"]] },
];
const TIER1 = new Set(["fighter", "pikeman", "militia", "bowman", "novice", "medic", "rider"]);
const MOUNTED = new Set(["rider", "cavalier", "scout", "knight", "hussar", "rider-anim", ...(PAGE.mounted || [])]);
const UNITS = LINES.flatMap(l => l.units.map(([id, name]) => ({ id, name, line: l.name, tier1: TIER1.has(id) })));
const unitDef = id => UNITS.find(u => u.id === id);

// ---------- animated units ----------
// Each one has idle, walk and attack clips. All clips of a unit share one feet point (ax, ay) in their frames,
// so switching clips doesn't make it jump. scale is the whole-image scale on the board.
// ground: the line the feet stand on in that clip's frames [x1, y1, x2, y2], which the ground shadow pivots on.
// reach: board px between the attacker's feet and the target's feet when it swings; hit: the frames that land.
const ANIMS = {
  // From sprites-idle-walk.zip, saved at half size.
  "fighter-anim": {
    dir: "assets/tier1/anim/blue-fighter", name: "New Fighter", reach: 150, hit: [6, 8],
    clips: {
      idle: { frames: 12, fps: 6, w: 384, h: 384, ax: 192, ay: 379, ground: [185, 376, 253, 360] },
      walk: { frames: 12, fps: 12, w: 384, h: 384, ax: 192, ay: 379, ground: [120, 375, 260, 375] },
      attack: { frames: 14, fps: 18, w: 576, h: 416, ax: 192, ay: 411, ground: [185, 408, 253, 392] },
    },
  },
  // Idle: the still PNG. Attack: Attacking_sprite_descending_from video frames 1-95 (0-based; guard, raise, lunge and
  // slash, hold, back to guard), background, slash streak, sparks and dust keyed out, every second frame, played at
  // 24 fps (twice the filmed pace).
  // attack-24fps/ keeps all 119 frames (WebP). hit: the frames where the blade lands.
  // Walk: Medieval_soldier_walking_with_sword video frames 77-115 (2 steps, loops cleanly), pink keyed out,
  // every second frame, played at 24 fps (twice the filmed pace); walk-24fps/ keeps all 39 frames. walkSpeed matches
  // his steps at that rate, so the feet don't slide. walkFar: up to `dist` board px he walks at walkSpeed; further than
  // that he speeds up so the walk takes as long as a `dist` one, but never faster than `max` px a second. The walk's
  // frame rate rises with the speed (the same board px per frame), so the feet still don't slide.
  "fighter-anim2": {
    dir: "assets/tier1/anim/blue-fighter-2", name: "New Fighter 2", reach: 165, hit: [21, 23], walkSpeed: 170, walkFar: { dist: 450, max: 340 },
    clips: {
      idle: { frames: 1, fps: 1, w: 216, h: 404, ax: 108, ay: 402, ground: [64, 400, 180, 373] },
      walk: { frames: 20, fps: 24, w: 311, h: 392, ax: 112, ay: 387, ground: [40, 386, 200, 386] },
      attack: { frames: 48, fps: 24, w: 575, h: 452, ax: 172, ay: 449, ground: [40, 448, 300, 448] },
    },
  },
};
// New Crossbowman: the still Tier 2-3 Crossbowman sprite everywhere (board, card, drag ghost), and the plants-shield
// video only while it attacks on Play: frames 45-120 (he pulls the pavise down, plants it, crouches behind it, rises,
// aims, shoots, holds), all 76 played once, then every second frame backwards so he takes the pavise up again.
// The video's own bolt leaves the frame after 3 frames and a drawn bolt carries on from there (shotAt, bolt) to the
// enemy in front. The ground shadow painted into the video is keyed out of the frames, so the board's own shadow is
// the only one. The attack clip has its own scale (k) and anchor: the man stands as tall as the still and the middle
// of his two feet sits where the still's does. fade: the still and the clip's first frame are different poses, so
// each dissolves into the other over this many seconds instead of cutting. The files sit in the "arbalest" folder.
ANIMS["crossbow-anim"] = {
  name: "New Crossbowman", ranged: true, fade: 0.18,
  card: "assets/tier2-3/crossbowman.png?v=2",
  shotAt: 61, bolt: [478, 87],                   // attack step where the video bolt leaves the frame, and where (frame px)
  clips: {
    idle: { frames: 1, fps: 1, w: 512, h: 576, ax: 256, ay: 556, url: "assets/tier2-3/crossbowman.png?v=2", ground: [161, 553, 323, 531] },
    attack: {
      frames: 76, fps: 24, w: 481, h: 359, ax: 130, ay: 359, k: 0.56, ground: [27, 358, 296, 358], dir: "assets/tier2-3/anim/arbalest", ext: "webp", ver: "?v=3",
      seq: [...Array(76).keys(), ...Array.from({ length: 37 }, (_, j) => 74 - 2 * j), 0],
    },
  },
};
// New Bowman: the Archer_drawing_and_firing_bow video (72 frames at 24 fps: idle, nock, draw, release, back to idle),
// grey background keyed out, saved at 0.7 size. Idle is video frame 1. shoot/ is every second frame (1, 3, ... 71) at
// 12 fps; shoot-24fps/ keeps all 72. The video's arrow is removed once it leaves the bow (frame 45 = step 22) and an
// arrow drawn on the board flies from the bow hand (bolt) to the enemy in front.
ANIMS["bowman-anim"] = {
  name: "New Bowman", ranged: true, shotAt: 22, bolt: [304, 106], arrow: true,
  clips: {
    idle: { frames: 1, fps: 1, w: 393, h: 490, ax: 150, ay: 487, ground: [107, 486, 218, 471], url: "assets/tier1/anim/bowman/idle/00.webp" },
    attack: { frames: 36, fps: 12, w: 393, h: 490, ax: 150, ay: 487, ground: [107, 486, 218, 471], dir: "assets/tier1/anim/bowman/shoot", ext: "webp" },
  },
};
// New Rider: three videos keyed and cut onto one canvas and one anchor (lowest hoof, middle of the horse's trunk).
//   gallop: Knight_on_horse_galloping_action frames 63-81 (1-based), a 19-frame loop at 24 fps. The board runs at
//     12 fps, so it shows every second frame: 0, 2, ... 18, 1, 3, ... (all 19 frames come round every 19 steps).
//   level: Knight_on_horse_thrusting_spear, a level thrust, used on a mounted target; scaled x1.03 to the gallop.
//   down: Rider_thrusting_spear_on_horseback, a downward thrust, used on a target on foot; scaled x0.89.
//     Its video has black bars, which cut the lowest hooves and the spear's top.
//   The thrust folders hold every second frame (36, 12 fps); the -24fps folders keep all 72.
// from: the gallop frame the thrust's first frame matches, so the gallop runs until that frame and then switches.
// to: the gallop frame to carry on from after the thrust. hit: the step where the spear reaches furthest, and
// tip: how far in front of the anchor its point is then (frame px). Idle, the card and the drag picture are the
// still Tier 1 blue Rider at the regular Rider's size and feet line; the animation only shows during Play.
ANIMS["rider-anim"] = {
  name: "New Rider", rider: true, gallopSpeed: 420,
  card: "assets/tier1/sprites/blue-rider.png",
  clips: {
    idle: { frames: 1, fps: 1, w: 512, h: 576, ax: 253, ay: 554, ground: [128, 511, 274, 572], url: "assets/tier1/sprites/blue-rider.png" },
    gallop: { frames: 19, fps: 12, k: 0.74, w: 433, h: 346, ax: 189, ay: 336, ground: [79, 342, 299, 342], dir: "assets/tier1/anim/rider/gallop", ext: "webp" },
    level: { frames: 36, fps: 12, k: 0.74, w: 433, h: 346, ax: 189, ay: 336, ground: [79, 342, 299, 342], dir: "assets/tier1/anim/rider/thrust-level", ext: "webp", from: 13, to: 0, hit: 19, tip: 240 },
    down: { frames: 36, fps: 12, k: 0.74, w: 433, h: 346, ax: 189, ay: 336, ground: [79, 342, 299, 342], dir: "assets/tier1/anim/rider/thrust-down", ext: "webp", from: 3, to: 8, hit: 16, tip: 197 },
  },
};
// How high an arrow rises above the straight line to its target, in board px: more for a far target, a little more
// again when the target stands higher on the board than the archer (it has to be lobbed up to it).
function arrowArc(from, to) {
  const dist = Math.hypot(to[0] - from[0], to[1] - from[1]), up = Math.max(0, from[1] - to[1]);
  return Math.min(260, Math.max(30, dist * 0.16 + up * 0.25));
}
const ARROW_SPEED = 1000;
const DASH_SPEED = 1100; // board px a second, for a unit that has no walk clip
const BOLT_SPEED = 1400; // board px a second
Object.assign(ANIMS, PAGE.anims || {});
const isAnim = id => Object.prototype.hasOwnProperty.call(ANIMS, id);
const frameUrl = (id, clip, i) => {
  const c = ANIMS[id].clips[clip], nn = String(i).padStart(c.pad || 2, "0");
  return c.url || (c.dir ? `${c.dir}/${nn}.${c.ext}${c.ver || ""}` : `${ANIMS[id].dir}/${clip}/${nn}.png`);
};
// A unit marked `redden` has blue pictures only: on the red side its blue cloth is turned maroon (see redOf).
const animUrl = (id, clip, i, side) => {
  const c = ANIMS[id].clips[clip];
  if (side === "red" && c.redUrl) return c.redUrl;   // its own picture for the red side, drawn facing right like the blue one
  const url = frameUrl(id, clip, i);
  return side === "red" && ANIMS[id].redden ? redOf(url, id, clip) : url;
};
// Red copies are made in the browser, a clip at a time, the first time one of its frames is wanted on the red side:
// each picture is drawn to a canvas, its blue-dominant pixels recoloured by how blue they are (skin, leather, wood
// and steel stay as painted), and kept as a blob. Until a frame's copy is ready the blue picture shows.
const redUrls = new Map(), redQueue = [];
let redBusy = 0;
function redOf(url, id, clip) {
  const have = redUrls.get(url);
  if (have) return have === true ? url : have;
  const c = ANIMS[id].clips[clip];
  for (let i = 0; i < c.frames; i++) { const u = frameUrl(id, clip, i); if (!redUrls.has(u)) { redUrls.set(u, true); redQueue.push(u); } }
  pumpRed();
  return url;
}
function pumpRed() {
  while (redBusy < 4 && redQueue.length) {
    const url = redQueue.shift(), im = new Image();
    redBusy++;
    const done = () => { redBusy--; pumpRed(); };
    im.onerror = done;
    im.onload = () => {
      const cv = document.createElement("canvas"); cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      const cx = cv.getContext("2d"); cx.drawImage(im, 0, 0);
      const data = cx.getImageData(0, 0, cv.width, cv.height), p = data.data;
      for (let i = 0; i < p.length; i += 4) {
        if (!p[i + 3]) continue;
        const r = p[i], g = p[i + 1], b = p[i + 2], m = Math.min(1, Math.max(0, (b - Math.max(r, g * 0.92) - 4) / 20));
        if (!m) continue;
        p[i] = r + (Math.min(255, b * 1.12) - r) * m; p[i + 1] = g + (g * 0.5 - g) * m; p[i + 2] = b + (r * 0.6 - b) * m;
      }
      cx.putImageData(data, 0, 0);
      cv.toBlob(blob => { if (blob) redUrls.set(url, URL.createObjectURL(blob)); done(); }, "image/webp", 0.9);
    };
    im.src = url;
  }
}
// Units with an attack take part in Play; an idle-only unit just keeps idling.
const canPlay = id => isAnim(id) && !ANIMS[id].idleOnly;
const fxUrl = (f, i) => `${f.dir}/${String(i).padStart(2, "0")}.${f.ext}${f.ver || ""}`;
// A big unit (`size: 2` in its ANIMS entry, a boss) fills a block of 2x2 tiles. The board keeps it under the block's
// back-left tile; it stands with its feet on the block's middle point, and nothing else stands on its four tiles.
// It never swaps: what is put on its tiles takes its place, and what stood where it is put goes.
const isBig = id => isAnim(id) && ANIMS[id].size === 2;
const blockOf = k => { const [r, c] = k.split("-").map(Number); return [k, `${r}-${c + 1}`, `${r + 1}-${c}`, `${r + 1}-${c + 1}`]; };
// the block for a big unit aimed at tile k: `grab` is which of its tiles is held ([rows, cols] from the back-left
// one), and the block is pulled back inside the grid where it would stick out
const blockAt = (k, grab = [0, 0]) => { const [r, c] = k.split("-").map(Number), fit = v => Math.max(0, Math.min(1, v)); return `${fit(r - grab[0])}-${fit(c - grab[1])}`; };
// the tile under which the board keeps whatever stands on tile k: k itself, or a big unit's back-left tile
function holder(side, k) {
  if (board[side][k]) return k;
  return ["0-0", "0-1", "1-0", "1-1"].find(a => isBig(board[side][a]) && blockOf(a).includes(k)) || null;
}
// where the unit kept under tile k stands
function geomOf(side, k) {
  return isBig(board[side][k]) ? bigGeom(side, k) : GEOM[`${side}:${k}`];
}
function bigGeom(side, k) {
  const [r, c] = k.split("-").map(Number), y = ROW_Y[r + 1];
  return { feetX: xAt(COL_LINES[side][c + 1], y), feetY: y };
}
// Put a unit on a tile (a big unit: on the block that starts there). Whatever stood there goes.
function place(side, k, id) {
  const keys = isBig(id) ? blockOf(k) : [k];
  for (const t of keys) { const h = holder(side, t); if (h) delete board[side][h]; }
  board[side][keys[0]] = id;
}
// a saved board: no big unit outside the grid, nothing under a big unit
function tidy(b) {
  for (const side of SIDES) {
    const taken = new Set();
    for (const k of KEYS) if (isBig(b[side][k])) {
      if (!["0-0", "0-1", "1-0", "1-1"].includes(k) || blockOf(k).some(t => taken.has(t))) { delete b[side][k]; continue; }
      blockOf(k).forEach(t => taken.add(t));
    }
    for (const k of KEYS) if (b[side][k] && !isBig(b[side][k]) && taken.has(k)) delete b[side][k];
  }
  return b;
}
const WALK_SPEED = 160; // board px a second
const HIT_FLASH = 0.25, HIT_GAP = 0.1; // seconds: how long one being-hit reaction lasts, and the pause before the next
const unitName = id => unitDef(id).name;
const spriteUrl = (side, id) => (isAnim(id) ? animUrl(id, "idle", 0, side) : TIER1.has(id) ? `assets/tier1/sprites/${side}-${id}.png` : `assets/tier2-3/${id}.png?v=2`);
// No red Tier 2-3 sprite yet: show the blue one mirrored on the red side.
const mirrored = (side, id) => side === "red" && !TIER1.has(id);
// Units grow towards the front of the board on a page that sets `depth` (feetY = where the unit stands).
const depth = y => (PAGE.depth ? PAGE.depth[0] + (PAGE.depth[1] - PAGE.depth[0]) * (y - GEOM["blue:0-0"].feetY) / (GEOM["blue:2-0"].feetY - GEOM["blue:0-0"].feetY) : 1);

// Sprites are 512x576. Tier 1 feet are at the bottom edge; Tier 2-3 feet are 20 px higher (y 556).
const SPRITE_W = 512, SPRITE_H = 576;
const feetInSprite = id => (isAnim(id) ? ANIMS[id].clips.idle.ay : TIER1.has(id) ? 576 : 556);
const frameSize = id => (isAnim(id) ? [ANIMS[id].clips.idle.w, ANIMS[id].clips.idle.h] : [SPRITE_W, SPRITE_H]);
// Size table: one scale per unit, for the whole 512x576 image (never stretched). Feet stay on the feet position.
// Foot units: the visible body (feet to skull or helmet top, plumes, hats' feathers and weapon tips left out)
// is 197.5 board px tall, the height of a Tier 1 foot unit at half size. The figures are drawn at different
// sizes inside their frames, so each one was measured and checked side by side.
// Mounted units: the horse is the same size on every mounted unit (ear height and rump-to-muzzle length
// matched), at the size the Rider rule set (shoulder at about 90% of a foot unit's height). Riders on top
// come out larger than foot units; that is accepted.
const UNIT_SCALE = {
  // New animated Fighter: 359 px feet to helmet top in its half-size frames, so it matches the Fighter (200 px)
  "fighter-anim": 0.557,
  // New Fighter 2: its frames are at the size of the Tier 1 Fighter sprite (helmet to feet 398 px), so the same 0.5
  "fighter-anim2": 0.5,
  // New Crossbowman: helmet to feet 354 px in its video frames, so 197.5 on the board like the other foot units
  "crossbow-anim": 0.419, "bowman-anim": 0.49, "rider-anim": 0.566,
  // Tier 1 foot
  fighter: 0.5, pikeman: 0.5, militia: 0.5, bowman: 0.5, novice: 0.5, medic: 0.5,
  // Fighter line
  soldier: 0.42, sentinel: 0.42, champion: 0.4,
  // Pikeman line
  spearman: 0.5, centurion: 0.49,
  // Militia line
  skirmisher: 0.422, ranger: 0.453, rogue: 0.422, assassin: 0.422,
  // Bowman line
  archer: 0.44, warbow: 0.402, crossbowman: 0.419, arbalest: 0.419,
  // Novice line
  apprentice: 0.396, "fire-mage": 0.435, "ice-mage": 0.489,
  // Medic line
  priestess: 0.403, templar: 0.42,
  // Mounted (the two Tier 1 Rider images have different horses). Sized so the horse's body is about 170-185 board px
  // wide, inside the narrowest tile (214 px, top row); the riders keep their sizes relative to each other.
  "rider:blue": 0.566, "rider:red": 0.547, cavalier: 0.597, scout: 0.54, knight: 0.595, hussar: 0.538,
};
// Where a mounted unit stands, in image px: [x, y] is put on the tile's feet point. x is the middle of the horse
// (head to tail, lance left out). y is set so the middle of the hoof line (GROUND) sits 7 board px above the feet
// point, the same place the middle of a foot unit's two feet sits; a horse's far hooves are much higher in the
// picture than its near ones, so standing it on its lowest hoof left it floating high in the tile.
const MOUNT_ANCHOR = {
  "rider:blue": [253, 554], "rider:red": [258, 574], cavalier: [252, 535], scout: [255, 534], knight: [253, 536], hussar: [253, 536],
};
Object.assign(UNIT_SCALE, PAGE.scales || {});
const anchorOf = (side, unit) => MOUNT_ANCHOR[`${unit}:${side}`] || MOUNT_ANCHOR[unit] || null;
function scaleOf(side, unit) {
  return UNIT_SCALE[`${unit}:${side}`] ?? UNIT_SCALE[unit] ?? 0.5;
}

// Sample: top row to bottom row, each row left to right on screen.
const SAMPLE = PAGE.sample || {
  blue: [["bowman", "rider", "pikeman"], ["medic", "militia", "fighter"], ["novice", "rider", "pikeman"]],
  red: [["pikeman", "rider", "bowman"], ["fighter", "militia", "medic"], ["pikeman", "rider", "novice"]],
};

// ---------- state ----------
// board.blue["row-col"] = unit id
let board = loadBoard();
let armed = null; // unit id armed for tap-to-place
let drag = null;

function loadBoard() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && saved.blue && saved.red) {
      for (const side of SIDES) for (const k of Object.keys(saved[side])) {
        if (!KEYS.includes(k) || !UNITS.some(u => u.id === saved[side][k])) delete saved[side][k];
      }
      return tidy(saved);
    }
  } catch (_) { /* ignore */ }
  return { blue: {}, red: {} };
}
function saveBoard() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(board)); } catch (_) { /* storage may be off */ }
}

// ---------- svg helpers ----------
function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}
function pill(parent, x, y, text, fill, stroke) {
  const h = 46, w = text.length * 17 + 40;
  const g = el("g", {}, parent);
  el("rect", { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: h / 2, fill, stroke, "stroke-width": 3 }, g);
  const t = el("text", { x, y: y + 9, "text-anchor": "middle", class: "count-text battle-count" }, g);
  t.textContent = text;
}
// The line each still sprite stands on, in image px: [x1, y1, x2, y2] through its two ground contacts (both feet, or
// a horse's two nearest hooves). Most units stand at an angle, so one foot is higher in the picture than the other;
// the shadow pivots on this line so it starts at both feet. Spear butts and sword tips are not contacts.
// Measured from the pictures (lower convex hull of the body, thin parts removed). Tier 1 has one picture per side.
const GROUND = {
  "blue-bowman": [238, 573, 337, 549], "blue-fighter": [212, 574, 328, 547], "blue-medic": [220, 573, 320, 551], "blue-militia": [211, 574, 324, 543],
  "blue-novice": [222, 574, 294, 555], "blue-pikeman": [201, 550, 313, 517], "blue-rider": [128, 511, 274, 572], "red-bowman": [167, 549, 264, 575],
  "red-fighter": [207, 551, 299, 575], "red-medic": [188, 556, 285, 575], "red-militia": [190, 545, 284, 575], "red-novice": [210, 555, 278, 573],
  "red-pikeman": [203, 546, 297, 575], "red-rider": [222, 573, 400, 550], "apprentice": [216, 554, 307, 530], "arbalest": [154, 524, 270, 552],
  "archer": [233, 553, 352, 523], "assassin": [168, 554, 345, 504], "cavalier": [133, 493, 276, 553], "centurion": [205, 531, 312, 500],
  "champion": [97, 534, 315, 542], "crossbowman": [161, 553, 323, 531], "fire-mage": [217, 554, 297, 533], "hussar": [125, 493, 283, 553],
  "ice-mage": [218, 554, 292, 535], "knight": [139, 496, 275, 553], "priestess": [207, 553, 330, 526], "ranger": [199, 553, 320, 521],
  "rogue": [173, 555, 356, 502], "scout": [138, 488, 295, 553], "sentinel": [186, 553, 323, 524], "skirmisher": [188, 554, 348, 515],
  "soldier": [200, 554, 335, 523], "spearman": [205, 530, 311, 499], "templar": [214, 555, 345, 526], "warbow": [128, 527, 302, 553],
};
const groundOf = (side, id, clip) => (isAnim(id) ? ANIMS[id].clips[clip || "idle"].ground : GROUND[TIER1.has(id) ? `${side}-${id}` : id]);
// that line on the board, for a picture drawn at (x0, y0) with scale k; mirrorX is set when the picture is flipped
function groundOnBoard(line, x0, y0, k, mirrorX) {
  const X = px => (mirrorX === null ? x0 + px * k : 2 * mirrorX - (x0 + px * k));
  return [X(line[0]), y0 + line[1] * k, X(line[2]), y0 + line[3] * k].map(v => v.toFixed(2)).join(",");
}
function spriteImage(parent, side, unit, cx, feetY, extra = {}) {
  const k = scaleOf(side, unit) * depth(feetY), [fw, fh] = frameSize(unit), w = fw * k, h = fh * k, mount = anchorOf(side, unit);
  const img = el("image", {
    href: spriteUrl(side, unit), x: cx - (isAnim(unit) ? ANIMS[unit].clips.idle.ax : mount ? mount[0] : fw / 2) * k, y: feetY - (mount ? mount[1] : feetInSprite(unit)) * k, width: w, height: h, class: "sprite", ...extra,
  }, parent);
  if (mirrored(side, unit)) img.setAttribute("transform", `translate(${2 * cx} 0) scale(-1 1)`);
  img.dataset.ground = groundOnBoard(groundOf(side, unit), Number(img.getAttribute("x")), Number(img.getAttribute("y")), k, mirrored(side, unit) ? cx : null);
  el("title", {}, img).textContent = `${side === "blue" ? "Blue" : "Red"} ${unitName(unit)}`;
  return img;
}
const $ = id => document.getElementById(id);

// ---------- static parts ----------
function buildBoard() {
  const cells = $("g-cells");
  for (const side of SIDES) for (const k of KEYS) {
    el("polygon", { points: GEOM[`${side}:${k}`].quad.map(p => p.join(",")).join(" "), class: "cell", "data-side": side, "data-key": k }, cells);
    if (PAGE.grid) el("polygon", { points: GEOM[`${side}:${k}`].quad.map(p => p.join(",")).join(" ") }, $("g-grid"));
  }
}

// ---------- rendering ----------
function render() {
  renderList();
  renderBoard();
}

function renderList() {
  const list = $("unit-list");
  list.innerHTML = "";
  let line = null;
  for (const u of UNITS) {
    if (u.line !== line) {
      line = u.line;
      const head = document.createElement("li");
      head.className = "line-title";
      head.textContent = u.line;
      head.dataset.line = u.line;   // a page can style a group by its name
      list.appendChild(head);
    }
    const li = document.createElement("li");
    const card = document.createElement("div");
    card.className = "unit-card" + (isAnim(u.id) && !ANIMS[u.id].card ? " anim" : u.tier1 ? " t1" : " t23") + (armed === u.id ? " armed" : "");
    card.dataset.unit = u.id;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${u.name}: drag onto a tile, or tap then tap a tile`);
    card.innerHTML = `<img src="${(isAnim(u.id) && ANIMS[u.id].card) || spriteUrl("blue", u.id)}" alt=""><span class="name">${u.name}</span>`;
    li.appendChild(card);
    list.appendChild(li);
  }
}

function renderBoard() {
  document.querySelectorAll("#g-cells .cell").forEach(p => {
    const side = p.dataset.side, occ = holder(side, p.dataset.key);
    p.setAttribute("class", "cell" + (occ ? ` occ-${side}` : armed ? " armed-target" : ""));
  });

  // sprites, top row first so the rows in front overlap the ones behind
  const gs = $("g-sprites");
  gs.innerHTML = "";
  for (const key of Object.keys(spriteEls)) delete spriteEls[key];
  // (a big unit stands on the line between its two rows: over the back one, under the front one)
  const standing = KEYS.flatMap(k => SIDES.filter(side => board[side][k]).map(side => ({ side, k, y: geomOf(side, k).feetY }))).sort((a, b) => a.y - b.y);
  for (const { side, k } of standing) {
    const id = board[side][k];
    const g = geomOf(side, k);
    const lifted = drag && drag.from && drag.from.side === side && drag.from.key === k;
    const img = spriteImage(gs, side, id, g.feetX, g.feetY, {
      class: "sprite" + (lifted ? " lifted" : "") + (isAnim(id) ? " anim-sprite" : ""), "data-row": isBig(id) ? Number(k[0]) + 0.5 : k[0],
      ...(PAGE.pictureFor && PAGE.blank && isAnim(id) ? { href: PAGE.blank } : {}),   // setFrame, below, asks the page for its picture
    });
    spriteEls[`${side}:${k}`] = img;
    if (isAnim(id)) setFrame(img, side, id, "idle", idleFrame(id, performance.now(), `${side}:${k}`), g.feetX, g.feetY, side === "red");
    // get the red copies of all its clips ready before Play needs them
    if (side === "red" && isAnim(id) && ANIMS[id].redden) for (const clip of Object.keys(ANIMS[id].clips)) animUrl(id, clip, 0, side);
  }
  updatePlayButton();

  // team counts above each grid
  const gc = $("g-counts");
  gc.innerHTML = "";
  for (const side of SIDES) {
    const l = COL_LINES[side];
    const x = (l[0][0] + l[3][0]) / 2;
    pill(gc, x, PAGE.countY || 56, `${side.toUpperCase()} · ${Object.keys(board[side]).length} / 9`, "rgba(18,20,26,.85)", side === "blue" ? "#3b82f6" : "#ef4444");
  }
}

// ---------- animation: idle on the board, and Play (idle, walk, attack, walk back, idle) ----------
const spriteEls = {}; // "side:key" -> the <image> drawn for that tile
let play = null;      // the Play run in progress
let idleT0 = 0; // loops restart from their first frame when a Play run ends, so they carry on without a jump
const idlePhase = {};   // a `randomStart` idle loop starts at its own frame on each tile, so units don't breathe in step
let idleStill = false; // a page's switch (Clan Fields' "Idle animation"): units stand on the first frame of their idle loop
const idleFrame = (id, now, where) => {
  const c = ANIMS[id].clips.idle;
  if (idleStill) return c.seq ? c.seq[0] : 0;
  const n = Math.floor(Math.max(0, now - idleT0) / 1000 * c.fps) + (c.randomStart ? (idlePhase[where + id] ??= Math.floor(Math.random() * c.frames)) : 0);
  return c.seq ? c.seq[n % c.seq.length] : n % c.frames;
};

// Show one frame of an animated unit with its feet at (x, feetY); flip mirrors it around its feet.
function setFrame(img, side, id, clip, i, x, feetY, flip) {
  const c = ANIMS[id].clips[clip], k = (c.k || scaleOf(side, id)) * depth(feetY), url = animUrl(id, clip, i, side);
  const tag = `${clip}${i}${flip ? "f" : ""}${x.toFixed(1)}${url.startsWith("blob:") ? "r" : ""}`;
  if (img.dataset.frame === tag) return;
  img.dataset.frame = tag;
  if (c.mask) img.setAttribute("mask", `url(#${c.mask})`); else img.removeAttribute("mask");
  img.dataset.ground = groundOnBoard(c.ground, x - c.ax * k, feetY - c.ay * k, k, flip ? x : null);
  img.setAttribute("href", PAGE.pictureFor ? PAGE.pictureFor(img, url) : url);   // a page may show its own version of the frame (Clan Fields: the night picture)
  img.setAttribute("x", x - c.ax * k);
  img.setAttribute("y", feetY - c.ay * k);
  img.setAttribute("width", c.w * k);
  img.setAttribute("height", c.h * k);
  if (flip) img.setAttribute("transform", `translate(${2 * x} 0) scale(-1 1)`);
  else img.removeAttribute("transform");
}

// The enemy right in front: the nearest enemy in the same row (Red's front column is on its left).
function enemyInFront(side, row) {
  const foe = side === "blue" ? "red" : "blue";
  for (const c of foe === "red" ? [0, 1, 2] : [2, 1, 0]) {
    const k = holder(foe, `${row}-${c}`);   // a big unit stands in both of its rows
    if (k) return { side: foe, key: k };
  }
  return null;
}

function updatePlayButton() {
  const btn = $("btn-play");
  if (!btn) return;
  const onBoard = SIDES.some(side => Object.values(board[side]).some(canPlay)) || SIDES.some(side => comboKeys(side));
  if (PAGE.combo && SIDES.some(side => comboKeys(side))) preloadCombo();
  btn.disabled = !onBoard || !!play;
  if ($("btn-skill")) $("btn-skill").disabled = !!play || !SIDES.some(side => Object.values(board[side]).some(id => canPlay(id) && ANIMS[id].skill));
  btn.title = onBoard ? "Play the animated units' attack" : PAGE.playHint || "Place a New Fighter on the board first";
}

let hintTimer = 0;
function flashHint(text) {
  const hint = $("hint");
  hint.textContent = text;
  hint.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { if (!armed) hint.hidden = true; }, 3000);
}

// `only(id, side, key)`: which units take part (all that can, when left out).
// ---------- a combo ----------
// PAGE.combo: when one side holds `min` or more of the units `is` picks, they attack together instead of each on
// its own. They glow and fade out, a summoned figure (a folder of frames: dir, frames, fps, w, h, its base point ax,
// ay, scale k) plays once at their centre, facing the enemy; on frame `loose` its volley flies from the point `bow` of
// its pictures and rains on the enemy units in their `cols` back columns, each of which is hit; from frame `back`
// the units fade in again.
const comboKeys = side => {
  const C = PAGE.combo;
  if (!C) return null;
  const keys = KEYS.filter(k => board[side][k] && C.is(board[side][k]));
  return keys.length >= C.min ? keys : null;
};
const comboUrl = i => `${PAGE.combo.dir}/${String(i).padStart(2, "0")}.${PAGE.combo.ext || "png"}${PAGE.combo.ver || ""}`;
let comboLoaded = false;
function preloadCombo() {
  if (comboLoaded) return;
  comboLoaded = true;
  for (let i = 0; i < PAGE.combo.frames; i++) { const im = new Image(); im.src = comboUrl(i); (preloadCombo.keep ||= []).push(im); }
}
// the enemy units in their `cols` back columns (the ones furthest from the attacker); if nobody stands there, those
// of their nearest column that holds anyone
function comboTargets(side, cols) {
  const foe = side === "blue" ? "red" : "blue", order = foe === "red" ? [2, 1, 0] : [0, 1, 2];
  const inCol = c => [...new Set([0, 1, 2].map(r => holder(foe, `${r}-${c}`)).filter(Boolean))];
  let out = [...new Set(order.slice(0, cols).flatMap(inCol))];
  if (!out.length) out = [...order].reverse().map(inCol).find(l => l.length) || [];
  return out.map(k => ({ side: foe, key: k }));
}
function makeCombo(side, keys) {
  const C = PAGE.combo, targets = comboTargets(side, C.cols || 2);
  if (!targets.length) return null;
  const gs = keys.map(k => geomOf(side, k)), dir = side === "blue" ? 1 : -1;
  const x = gs.reduce((s, g) => s + g.feetX, 0) / gs.length, y = gs.reduce((s, g) => s + g.feetY, 0) / gs.length + (C.drop || 0);
  const t0 = C.glow, tL = t0 + C.loose / C.fps, from = [x + dir * (C.bow[0] - C.ax) * C.k, y + (C.bow[1] - C.ay) * C.k];
  const c = { side, x, y, dir, t0, imgs: keys.map(k => spriteEls[`${side}:${k}`]), total: t0 + C.frames / C.fps + 0.2, tBack: t0 + C.back / C.fps, arrows: [], hits: [] };
  targets.forEach((tg, n) => {
    const g = geomOf(tg.side, tg.key), img = spriteEls[`${tg.side}:${tg.key}`];
    let first = Infinity;
    for (let a = 0; a < (C.each || 2); a++) {
      // spread over the unit: left and right of its middle, from its shins to its chest
      const to = [g.feetX - dir * 10 + [0, 16, -16, 8, -24, 24][a % 6], g.feetY - [40, 85, 60, 110, 30, 95][a % 6] * depth(g.feetY)];
      const start = tL + (n * 0.07 + a * 0.16 + Math.floor(a / 3) * 0.05) % (C.spread || 0.45), dist = Math.hypot(to[0] - from[0], to[1] - from[1]), flight = 0.45 + dist / 2600;
      c.arrows.push({ t0: start, t1: start + flight, from, to, arc: 120 + dist * 0.22 });
      first = Math.min(first, start + flight);
    }
    c.hits.push([img, first]);
  });
  return c;
}
function drawCombo(c, t) {
  const C = PAGE.combo;
  // the units: a glow, then gone while the figure stands, then back
  const out = Math.min(1, Math.max(0, (t - C.glow * 0.45) / (C.glow * 0.55))), back = Math.min(1, Math.max(0, (t - c.tBack) / Math.max(0.01, c.total - 0.2 - c.tBack)));
  const o = t >= c.tBack ? back : 1 - out;
  for (const img of c.imgs) { img.setAttribute("opacity", o.toFixed(3)); img.classList.toggle("combo-glow", t < C.glow || (t >= c.tBack && back < 1)); }
  // the figure
  const i = Math.floor((t - c.t0) * C.fps), on = i >= 0 && i < C.frames;
  if (!on) { if (c.el) { c.el.remove(); c.el = null; } }
  else {
    if (!c.el) {
      c.el = el("image", { class: "combo-fx", "pointer-events": "none", x: c.x - C.ax * C.k, y: c.y - C.ay * C.k, width: C.w * C.k, height: C.h * C.k }, $("g-fx"));
      if (c.dir < 0) c.el.setAttribute("transform", `translate(${2 * c.x} 0) scale(-1 1)`);
    }
    const url = comboUrl(i);
    if (c.el.getAttribute("href") !== url) c.el.setAttribute("href", url);
  }
  // the volley: glowing arrows on a high arc, nose down as they land
  for (const a of c.arrows) {
    const live = t >= a.t0 && t < a.t1;
    if (!live) { if (a.el) { a.el.remove(); a.el = null; } continue; }
    if (!a.el) {
      a.el = el("g", { class: "combo-arrow", "pointer-events": "none" }, $("g-fx"));
      el("line", { x1: -46, y1: 0, x2: 0, y2: 0, stroke: C.colour || "#ff7a1a", "stroke-width": 9, "stroke-linecap": "round", opacity: 0.35 }, a.el);
      el("line", { x1: -38, y1: 0, x2: 0, y2: 0, stroke: C.core || "#ffe08a", "stroke-width": 3, "stroke-linecap": "round" }, a.el);
      el("polygon", { points: "0,-5 12,0 0,5", fill: C.core || "#ffe08a" }, a.el);
    }
    const u = (t - a.t0) / (a.t1 - a.t0), dx = a.to[0] - a.from[0], dy = a.to[1] - a.from[1];
    const x = a.from[0] + dx * u, y = a.from[1] + dy * u - a.arc * 4 * u * (1 - u);
    a.el.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.atan2(dy - a.arc * 4 * (1 - 2 * u), dx) * 180 / Math.PI).toFixed(1)})`);
  }
}

function startPlay(only) {
  if (play) return;
  if (armed) setArmed(armed);
  const actors = [], combos = [], joined = new Set();
  let missing = 0;
  if (typeof only !== "function") for (const side of SIDES) {
    const keys = comboKeys(side), c = keys && makeCombo(side, keys);
    if (!c) continue;
    combos.push(c);
    for (const k of keys) joined.add(`${side}:${k}`);
  }
  for (const side of SIDES) for (const k of KEYS) {
    const id = board[side][k];
    if (joined.has(`${side}:${k}`)) continue;   // in a combo: no shot of its own
    if (!canPlay(id) || (typeof only === "function" && !only(id, side, k))) continue;
    const A = ANIMS[id];
    const img = spriteEls[`${side}:${k}`];
    const target = A.skill ? null : enemyInFront(side, Number(k[0]));   // a skill falls on the whole enemy squad
    if (!img || (!target && !A.skill)) { missing++; continue; }
    const g = geomOf(side, k), tg = target && geomOf(target.side, target.key);
    const dir = side === "blue" ? 1 : -1;  // blue faces right, red faces left (mirrored)
    const face = side === "red";           // flip when facing left
    const home = g.feetX;
    const a = { img, side, id, feetY: g.feetY, target: target && spriteEls[`${target.side}:${target.key}`] };
    if (A.skill) {
      // A skill: its clip plays once where the unit stands, then the unit idles again. Its effect (`fx`: a folder of
      // frames, see the page's settings) starts at clip frame `start`, drawn over the units with the point `at` of
      // its pictures on the middle of the enemy squad, `size` (a share of the board's width) wide, mirrored for
      // the red side like the unit. Every enemy unit is hit when effect frame `hit` shows.
      const c = A.clips[A.skill.clip], F = A.skill.fx, foe = side === "blue" ? "red" : "blue", mid = GEOM[`${foe}:1-1`];
      a.steps = [{ clip: A.skill.clip, seq: [...Array(c.frames).keys()], fps: c.fps, x0: home, x1: home, flip: face }, { clip: "idle", dur: 0.05, x0: home, x1: home, flip: face }];
      const t0 = F.start / c.fps;
      a.fx = { ...F, t0, t1: t0 + F.frames / F.fps, x: mid.cx, y: mid.cy, k: F.size * IMG_W / F.w, flip: face };
      a.targets = KEYS.filter(t => board[foe][t]).map(t => spriteEls[`${foe}:${t}`]);
      a.hitTimes = [t0 + F.hit / F.fps];
    } else if (A.ranged) {
      const c = A.clips.attack, k2 = (c.k || scaleOf(side, id)) * depth(g.feetY);
      const from = [home + dir * (A.bolt[0] - c.ax) * k2, g.feetY + (A.bolt[1] - c.ay) * k2];
      const to = [tg.feetX - dir * 18, tg.feetY - 105 * depth(tg.feetY)];   // the target's chest
      const dist = Math.hypot(to[0] - from[0], to[1] - from[1]);
      // an arrow is slower than a bolt and travels a longer, curved path
      const arc = A.arrow ? arrowArc(from, to) : 0;
      const flight = Math.max(0.15, dist / (A.arrow ? ARROW_SPEED : BOLT_SPEED)) * (A.arrow ? 1 + 0.35 * arc / Math.max(1, dist) : 1);
      const tShot = A.shotAt / c.fps;
      // once, then the still again (also while other units are still finishing their run)
      const seq = c.seq || [...Array(c.frames).keys()];
      a.steps = [
        { clip: "attack", seq, fps: c.fps, x0: home, x1: home, flip: face, fade: A.fade, from: { clip: "idle", i: 0 } },
        { clip: "idle", dur: A.fade || 0.05, x0: home, x1: home, flip: face, fade: A.fade, from: { clip: "attack", i: seq.at(-1) } },
      ];
      // `arrowPic` { url, w, h, tip: [x, y] }: the flying arrow as a picture (drawn pointing right), at the unit's own scale
      a.bolt = { t0: tShot, t1: tShot + flight, from, to, arrow: !!A.arrow, arc, pic: A.arrowPic, k: k2 };
      a.hitWindow = [tShot + flight, tShot + flight + 0.3];
    } else if (A.qi) {
      // Sword qi: the clip plays in place, and its painted crescents fly off towards the enemy. They only get as far
      // as the picture is wide, so each one is carried on from there by a drawn crescent (as the crossbow bolt is),
      // at the same speed, to the enemy in front. Each crescent is its own hit, landing when it gets there.
      const c = A.clips.attack, kq = (c.k || scaleOf(side, id)) * depth(g.feetY), Q = A.qi;
      const reach = (c.w - c.ax) * kq * (1 - Q.fade), d = Math.abs(tg.feetX - home), v = Q.speed * kq;
      a.steps = [{ clip: "attack", seq: [...Array(c.frames).keys()], fps: c.fps, x0: home, x1: home, flip: face }, { clip: "idle", dur: 0.05, x0: home, x1: home, flip: face }];
      a.hitTimes = Q.exit.map(f => Math.max(0, f / c.fps + (d - reach) / v));
      // a target the painted crescents reach (or nearly) needs no drawn one
      a.qi = d <= reach + 60 ? [] : Q.exit.map(f => ({ t0: f / c.fps, t1: f / c.fps + (d - reach) / v, x0: home + dir * reach, x1: tg.feetX, y: g.feetY - Q.height * kq, size: Q.size * kq / 100, dir }));
    } else if (A.rider) {
      // Gallop to the target, thrust, gallop back flipped. The thrust starts while still riding in, on the gallop
      // frame it matches, and the horse arrives as the spear reaches furthest; the rest of the thrust plays there.
      const g = A.clips.gallop, atk = MOUNTED.has(board[target.side][target.key]) ? "level" : "down", c = A.clips[atk];
      const kk = g.k * depth(a.feetY), N = g.frames, step = 24 / g.fps;          // the board shows every 2nd frame
      const stop = tg.feetX - dir * (c.tip * kk + 40);                          // the spear point ends just short of the target's middle
      const D = Math.abs(stop - home), want = D / A.gallopSpeed * g.fps;       // steps the ride should take
      // steps n with gallop frame (first + step * n) % N === frame; the one nearest the wanted count
      const stepsTo = (first, frame, target, least) => {
        let n = 0; while ((first + step * n) % N !== frame) n++;
        while (n < least || Math.abs(n + N - target) < Math.abs(n - target)) n += N;
        return n;
      };
      const nOut = stepsTo(0, c.from, want - c.hit, 2), tOut = (nOut + c.hit) / g.fps, v = D / tOut;
      const xSwitch = home + dir * v * nOut / g.fps;
      const rest = c.frames - 1 - c.hit;
      const nBack = stepsTo(c.to, 0, D / v * g.fps, 4);                         // ends on the frame before gallop frame 0
      const seq = (first, n) => Array.from({ length: n }, (_, j) => (first + step * j) % N);
      a.steps = [
        { clip: "idle", dur: 0.4, x0: home, x1: home, flip: face },
        { clip: "gallop", seq: seq(0, nOut), fps: g.fps, x0: home, x1: xSwitch, flip: face },
        { clip: atk, seq: seq(0, c.hit).map((_, j) => j), fps: c.fps, x0: xSwitch, x1: stop, flip: face },
        { clip: atk, seq: Array.from({ length: rest + 1 }, (_, j) => c.hit + j), fps: c.fps, x0: stop, x1: stop, flip: face },
        { clip: "gallop", seq: seq(c.to, nBack), fps: g.fps, x0: stop, x1: home, flip: !face },
        { clip: "idle", dur: 0.3, x0: home, x1: home, flip: face },
      ];
      const tHit = 0.4 + tOut;
      a.hitWindow = [tHit, tHit + 0.3];
    } else {
      const stop = tg.feetX - dir * A.reach * depth(g.feetY);
      const D = Math.abs(stop - home), base = (A.walkSpeed || WALK_SPEED) * depth(g.feetY), far = A.walkFar;
      // A unit with no walk clip dashes to its target and back on its idle picture, facing the enemy both ways.
      const W = A.clips.walk, go = W ? "walk" : "idle";
      const speed = !W ? DASH_SPEED * depth(g.feetY) : far && D > far.dist ? Math.min(far.max, base * D / far.dist) : base;
      const walk = D / speed, wfps = W ? W.fps * speed / base : undefined;
      const at = A.clips.attack;
      // attackFar { base, max, from, to }: the attack clip plays `base` times its own pace for a walk of up to `from`
      // board px, rising to `max` times for one of `to` px or more, so a far target doesn't make the whole turn drag
      const F = A.attackFar, quick = !F ? 1 : F.base + (F.max - F.base) * Math.min(1, Math.max(0, (D - F.from) / (F.to - F.from))), afps = at.fps * quick;
      a.steps = [
        { clip: "idle", dur: 0.6, x0: home, x1: home, flip: face },
        { clip: go, dur: walk, fps: wfps, x0: home, x1: stop, flip: face },
        { clip: "attack", dur: at.frames / afps, fps: afps, x0: stop, x1: stop, flip: face },
        { clip: go, dur: walk, fps: wfps, x0: stop, x1: home, flip: W ? !face : face },  // walk back facing home
        { clip: "idle", dur: 0.4, x0: home, x1: home, flip: face },
      ];
      const tAtk = 0.6 + walk;
      a.hitWindow = [tAtk + A.hit[0] / afps, tAtk + (A.hit[1] + 1) / afps];
    }
    for (const st of a.steps) if (st.seq && st.dur === undefined) st.dur = st.seq.length / st.fps;
    a.total = a.steps.reduce((sum, st) => sum + st.dur, 0);
    if (a.fx) a.total = Math.max(a.total, a.fx.t1);   // the unit idles until its effect is over
    actors.push(a);
    // draw the actor over the other units of its row, under the rows in front of it
    const gs = $("g-sprites"), row = Number(img.dataset.row);
    const after = [...gs.children].find(n => Number(n.dataset.row) > row);
    gs.insertBefore(img, after || null);
    if (A.fade) {
      // the look being left, drawn over the new one and fading out (see playFrame)
      a.ghost = el("image", { opacity: 0, "pointer-events": "none" });
      a.ghost.dataset.row = row;
      setFrame(a.ghost, side, id, "idle", 0, a.steps[0].x0, a.feetY, a.steps[0].flip);
      gs.insertBefore(a.ghost, img.nextSibling);
    }
  }
  if (!actors.length && !combos.length) { flashHint("No enemy in the animated unit's row to attack"); return; }
  if (missing) flashHint("An animated unit with no enemy in its row stays put");
  // Every hit plays its own reaction on its target. A unit's hits queue up: one that lands while a reaction is still
  // playing (or right on top of another) waits and plays straight after it, HIT_GAP apart, so each one shows.
  const landed = new Map();
  for (const a of actors) for (const tg of a.targets || (a.target ? [a.target] : [])) landed.set(tg, [...(landed.get(tg) || []), ...(a.hitTimes || [a.hitWindow[0]])]);
  for (const c of combos) for (const [tg, at] of c.hits) landed.set(tg, [...(landed.get(tg) || []), at]);
  const hits = [...landed].map(([target, times]) => {
    let free = 0;
    return { target, windows: times.sort((x, y) => x - y).map(t => { const s = Math.max(t, free); free = s + HIT_FLASH + HIT_GAP; return [s, s + HIT_FLASH]; }) };
  });
  play = { actors, combos, hits, end: Math.max(0, ...hits.map(h => h.windows.at(-1)[1]), ...combos.map(c => c.total)), t0: performance.now() };
  document.body.classList.add("playing");
  updatePlayButton();
}

function playFrame(a, t) {
  const T = t;
  let s = 0;
  while (s < a.steps.length - 1 && t >= a.steps[s].dur) { t -= a.steps[s].dur; s++; }
  const st = a.steps[s], c = ANIMS[a.id].clips[st.clip];
  const u = st.dur > 0 ? Math.min(1, t / st.dur) : 1;
  const fps = st.fps || c.fps;
  let i = Math.max(0, Math.floor(t * fps));   // the first tick can come a moment before the run's start time
  if (st.seq) i = st.seq[Math.min(st.seq.length - 1, i)];
  else i = st.clip === "attack" ? Math.min(c.frames - 1, i) : i % c.frames;
  if (idleStill && st.clip === "idle") i = c.seq ? c.seq[0] : 0;   // idle animation is off: a still, also in a Play run
  const x = st.x0 + (st.x1 - st.x0) * u;
  setFrame(a.img, a.side, a.id, st.clip, i, x, a.feetY, st.flip);
  if (a.ghost) {
    const f = st.fade && st.from && t < st.fade ? 1 - t / st.fade : 0;
    if (f > 0) setFrame(a.ghost, a.side, a.id, st.from.clip, st.from.i, x, a.feetY, st.flip);
    a.ghost.setAttribute("opacity", f.toFixed(3));
  }
  if (a.fx) drawFx(a, T);
  if (a.bolt) drawBolt(a, T);
  if (a.qi) drawQi(a, T);
}

// A skill's effect: one picture over the units, its frames shown by the clock.
function drawFx(a, t) {
  const f = a.fx, on = t >= f.t0 && t < f.t1;
  if (!on) { if (f.el) { f.el.remove(); f.el = null; } return; }
  if (!f.el) {
    f.el = el("image", { class: "skill-fx", opacity: f.opacity ?? 1, "pointer-events": "none", x: f.x - f.at[0] * f.k, y: f.y - f.at[1] * f.k, width: f.w * f.k, height: f.h * f.k }, $("g-fx"));
    if (f.flip) f.el.setAttribute("transform", `translate(${2 * f.x} 0) scale(-1 1)`);
  }
  const i = Math.min(f.frames - 1, Math.floor((t - f.t0) * f.fps)), url = fxUrl(f, i);
  if (f.el.getAttribute("href") !== url) f.el.setAttribute("href", url);
}

// Sword qi carried on past the swordsman's picture: an ink-black crescent with a gold glow (battle.css), bulging the
// way it flies.
function drawQi(a, t) {
  for (const q of a.qi) {
    const on = t >= q.t0 && t < q.t1;
    if (!on) { if (q.el) { q.el.remove(); q.el = null; } continue; }
    if (!q.el) {
      q.el = el("g", { class: "qi-crescent" }, $("g-fx"));
      el("path", { d: "M0,-50 A50,50 0 0 1 0,50 A82,82 0 0 0 0,-50 Z", fill: "#fff6d2", stroke: "#fde68a", "stroke-width": 10, "stroke-linejoin": "round" }, q.el);
      el("path", { d: "M0,-50 A50,50 0 0 1 0,50 A82,82 0 0 0 0,-50 Z", fill: "#1b1713" }, q.el);
    }
    const u = (t - q.t0) / (q.t1 - q.t0), x = q.x0 + (q.x1 - q.x0) * u;
    q.el.setAttribute("transform", `translate(${x.toFixed(1)} ${q.y.toFixed(1)}) scale(${(q.dir * q.size).toFixed(3)} ${q.size.toFixed(3)})`);
    q.el.setAttribute("opacity", Math.min(1, (t - q.t0) / 0.15).toFixed(2));
  }
}

// A crossbow bolt: shaft, iron head and fletching, flying in a straight line from the crossbow to the target.
function drawBolt(a, t) {
  const b = a.bolt, on = t >= b.t0 && t < b.t1;
  if (!on) { if (b.el) { b.el.remove(); b.el = null; } return; }
  if (!b.el) {
    b.el = el("g", { class: "bolt" }, $("g-fx"));
    if (b.pic) el("image", { href: b.pic.url, x: -b.pic.tip[0] * b.k, y: -b.pic.tip[1] * b.k, width: b.pic.w * b.k, height: b.pic.h * b.k }, b.el);
    const len = b.arrow ? 52 : 30, w = b.arrow ? 2.2 : 3;   // an arrow is longer and thinner than a bolt
    if (!b.pic) {
      el("line", { x1: -len, y1: 0, x2: 0, y2: 0, stroke: "#6b4423", "stroke-width": w, "stroke-linecap": "round" }, b.el);
      el("polygon", { points: "0,-4 9,0 0,4", fill: "#4b5563" }, b.el);
      el("polygon", { points: `${-len},0 ${-len - 8},-5 ${-len - 4},0 ${-len - 8},5`, fill: "#e5e7eb" }, b.el);
    }
  }
  const u = (t - b.t0) / (b.t1 - b.t0);
  const dx = b.to[0] - b.from[0], dy = b.to[1] - b.from[1];
  // A bolt flies straight. An arrow flies an arc from the bow to the target: it rises by b.arc at mid flight (set
  // from the distance to the target, see arrowArc) on top of the straight line between the two points, so a far or
  // higher target gets a taller, longer arc, and the arrow points along its path, nose down as it lands.
  const lift = b.arc || 0;
  const x = b.from[0] + dx * u, y = b.from[1] + dy * u - lift * 4 * u * (1 - u);
  const ang = Math.atan2(dy - lift * 4 * (1 - 2 * u), dx) * 180 / Math.PI;
  b.el.setAttribute("transform", `translate(${x} ${y}) rotate(${ang})${b.pic && dx < 0 ? " scale(1 -1)" : ""}`);   // a picture flying left: not upside down
}

// ---------- ground shadows ----------
// The sun is on the left, so every unit throws a shadow to the right of its feet. A shadow is a second copy of the
// sprite's current picture, turned black, blurred and faded by the #unit-shadow filter, then laid flat on the ground:
// flattened to SHADOW_FLAT of its height and leaned right by SHADOW_LEAN, pivoting on the line its feet stand on
// (GROUND, or a clip's "ground"), so the shadow starts at the feet with no gap. syncShadows runs
// every frame and copies each sprite (board units, Play actors, the drop preview), so a shadow always matches the
// frame on show. Nothing is baked into the images.
// A page can set its own (PAGE.shadow: { lean, flat, contact }): contact adds a soft dark patch under the feet, so
// the shadow is seen to start at the soles.
const SH = PAGE.shadow || {};
const SHADOW_LEAN = SH.lean ?? 0.5, SHADOW_FLAT = SH.flat ?? 0.24, SHADOW_SLOPE = 0.08;
const contactOf = new Map();
const shadowOf = new Map();
function syncShadows() {
  const gsh = $("g-shadows");
  for (const [img, sh] of shadowOf) if (!img.isConnected) { sh.remove(); shadowOf.delete(img); if (contactOf.has(img)) { contactOf.get(img).remove(); contactOf.delete(img); } }
  for (const img of document.querySelectorAll("#g-sprites image:not(.torch-lit), #g-preview image")) {   // (not a page's own light layers)
    let sh = shadowOf.get(img);
    if (!sh) { sh = el("image", { filter: "url(#unit-shadow)" }, gsh); shadowOf.set(img, sh); }
    const flip = img.getAttribute("transform") || "";
    const fade = img.classList.contains("lifted") ? 0.35 : Number(img.getAttribute("opacity") || 1);
    const sig = [img.getAttribute("href"), img.getAttribute("x"), img.getAttribute("y"), img.getAttribute("width"), img.dataset.ground, flip, fade].join("|");
    if (sh.dataset.sig === sig) continue;
    sh.dataset.sig = sig;
    for (const a of ["href", "x", "y", "width", "height"]) sh.setAttribute(a, img.getAttribute(a));
    // A point h above the feet line moves right by LEAN * h and ends FLAT * h above the line; points on the line
    // stay put. Applied after the red side's mirror, so red shadows fall right too.
    const [x1, y1, x2, y2] = img.dataset.ground.split(",").map(Number);
    // The pivot goes through the middle of the two contacts. It follows their slope only up to SHADOW_SLOPE: a
    // steeper pivot squashes the shadow into a streak on one side and fattens it on the other (worst for horses,
    // whose hooves are far apart in depth), so the rest of the slope is split evenly between the two contacts.
    const true_s = Math.abs(x2 - x1) < 1 ? 0 : (y2 - y1) / (x2 - x1);
    const s = Math.max(-SHADOW_SLOPE, Math.min(SHADOW_SLOPE, true_s));
    const y0 = (y1 + y2) / 2 - s * (x1 + x2) / 2, L = SHADOW_LEAN, F = SHADOW_FLAT;
    sh.setAttribute("transform", `matrix(${1 + L * s} ${(1 - F) * s} ${-L} ${F} ${L * y0} ${(1 - F) * y0}) ${flip}`);
    sh.setAttribute("opacity", fade);
    if (SH.contact) {
      let ct = contactOf.get(img);
      if (!ct) { ct = el("ellipse", { fill: "#140d06", filter: "url(#shadow-contact)" }); gsh.insertBefore(ct, sh); contactOf.set(img, ct); }
      const rx = Math.max(12, Math.abs(x2 - x1) * 0.5 * 1.2);
      for (const [a, v] of [["cx", (x1 + x2) / 2 + rx * 0.12], ["cy", (y1 + y2) / 2 - 1], ["rx", rx], ["ry", Math.max(4, rx * 0.26)], ["opacity", SH.contact * fade]]) ct.setAttribute(a, v);
    }
  }
}

function tick(now) {
  if (play) {
    const t = (now - play.t0) / 1000;
    let done = true;
    for (const a of play.actors) {
      playFrame(a, t);
      if (t < a.total) done = false;
    }
    for (const c of play.combos) drawCombo(c, t);
    for (const h of play.hits) h.target.classList.toggle("hit", h.windows.some(w => t >= w[0] && t < w[1]));
    if (t < play.end) done = false;
    if (done) {
      for (const c of play.combos) for (const img of c.imgs) { img.removeAttribute("opacity"); img.classList.remove("combo-glow"); }
      play = null;
      idleT0 = now;
      $("g-fx").innerHTML = "";
      document.body.classList.remove("playing");
      renderBoard();
    }
  } else {
    for (const [where, img] of Object.entries(spriteEls)) {
      if (!img.classList.contains("anim-sprite")) continue;
      const [side, k] = where.split(":"), g = geomOf(side, k), id = board[side][k];
      setFrame(img, side, id, "idle", idleFrame(id, now, where), g.feetX, g.feetY, side === "red");
    }
  }
  syncShadows();
  requestAnimationFrame(tick);
}

// Load every frame up front so the clips don't flicker the first time they play.
function preloadFrames() {
  for (const id of Object.keys(ANIMS).filter(unitDef)) for (const [clip, c] of Object.entries(ANIMS[id].clips)) {   // this page's units only
    for (let i = 0; i < c.frames; i++) { const im = new Image(); im.src = frameUrl(id, clip, i); }
  }
  for (const id of Object.keys(ANIMS).filter(unitDef)) if (ANIMS[id].skill) {
    const f = ANIMS[id].skill.fx;
    for (let i = 0; i < f.frames; i++) { const im = new Image(); im.src = fxUrl(f, i); }
  }
}

// ---------- actions ----------
function commit() { saveBoard(); render(); }

function moveOrSwap(from, to) {
  if (from.side === to.side && from.key === to.key) return;
  const a = board[from.side][from.key];
  if (isBig(a) || isBig(board[to.side][holder(to.side, to.key)])) {   // a big unit never swaps
    delete board[from.side][from.key];
    place(to.side, to.key, a);
    return;
  }
  const b = board[to.side][to.key];
  board[to.side][to.key] = a;
  if (b) board[from.side][from.key] = b; else delete board[from.side][from.key];
}
function setArmed(id) {
  armed = armed === id ? null : id;
  const hint = $("hint");
  if (armed) {
    const n = unitName(armed);
    hint.textContent = `Tap a tile to place ${n} · tap ${n} again to cancel`;
    hint.hidden = false;
  } else hint.hidden = true;
  render();
}
function onCellTap(side, k) {
  if (!armed) return;
  place(side, isBig(armed) ? blockAt(k) : k, armed);
  setArmed(armed); // turns it off and renders
  saveBoard();
}

// ---------- drag and drop ----------
function cellAt(x, y) {
  const hit = document.elementFromPoint(x, y);
  if (hit && hit.classList && hit.classList.contains("cell")) return { side: hit.dataset.side, key: hit.dataset.key };
  return null;
}

function startPointer(e, source) {
  if (e.button !== undefined && e.button !== 0) return;
  drag = { source, startX: e.clientX, startY: e.clientY, active: false, pointerId: e.pointerId };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
}

function beginDrag() {
  drag.active = true;
  const s = drag.source;
  drag.unit = s.unit || board[s.side][s.key];
  drag.from = s.unit ? null : { side: s.side, key: s.key };
  const ghost = document.createElement("img");
  ghost.className = "ghost";
  const ghostSide = drag.from ? drag.from.side : "blue";
  ghost.src = (isAnim(drag.unit) && ANIMS[drag.unit].card) || spriteUrl(ghostSide, drag.unit);
  drag.ghostFlip = mirrored(ghostSide, drag.unit) ? " scaleX(-1)" : "";
  ghost.alt = "";
  // the same shadow under the dragged picture (battle.css lays .ghost-shadow flat)
  const shade = document.createElement("img");
  shade.className = "ghost ghost-shadow";
  shade.src = ghost.src;
  shade.alt = "";
  document.body.appendChild(shade);
  drag.ghostShadow = shade;
  document.body.appendChild(ghost);
  drag.ghost = ghost;
  if (s.cardEl) s.cardEl.classList.add("dragging");
  document.body.classList.add("is-dragging");
  if (armed) setArmed(armed);
  renderBoard();
  paintDrag(drag.startX, drag.startY);
}

function paintDrag(x, y) {
  const over = cellAt(x, y);
  // A placed unit dropped anywhere off the tiles is removed.
  const removing = !!drag.from && !over;
  // a big unit lands on a block of tiles: `over` becomes the block's back-left tile
  const big = isBig(drag.unit);
  if (over && big) over.key = blockAt(over.key, drag.source.grab);
  const fromKeys = drag.from ? (big ? blockOf(drag.from.key) : [drag.from.key]) : [], overKeys = over ? (big ? blockOf(over.key) : [over.key]) : [];
  drag.over = over;
  // feet of the ghost a little below the pointer, so the tile under the pointer stays visible
  const gw = drag.ghost.offsetWidth || 170, gh = drag.ghost.offsetHeight || 191;
  drag.ghost.style.transform = `translate(${x - gw / 2}px, ${y - gh * 0.9}px)${drag.ghostFlip}`;
  drag.ghostShadow.style.transform = `translate(${x - gw / 2}px, ${y - gh * 0.9}px) matrix(1, 0, ${-SHADOW_LEAN}, ${SHADOW_FLAT}, 0, 0)${drag.ghostFlip}`;
  document.querySelectorAll("#g-cells .cell").forEach(p => {
    const side = p.dataset.side, k = p.dataset.key;
    const isFrom = drag.from && drag.from.side === side && fromKeys.includes(k);
    const occ = holder(side, k);
    let cls = "cell";
    if (over && over.side === side && overKeys.includes(k) && !(isFrom && drag.from.key === over.key)) cls += occ && !isFrom ? " swap-over" : " over";
    else if (isFrom) cls += removing ? " removing" : ` occ-${side}`;
    else cls += occ ? " swap" : " drop";
    p.setAttribute("class", cls);
  });
  const panel = $("units-panel");
  panel.classList.toggle("remove-zone", !!drag.from);
  panel.classList.toggle("remove-over", removing);
  const gp = $("g-preview");
  gp.innerHTML = "";
  if (over && !(drag.from && drag.from.side === over.side && drag.from.key === over.key)) {
    const g = big ? bigGeom(over.side, over.key) : GEOM[`${over.side}:${over.key}`];
    spriteImage(gp, over.side, drag.unit, g.feetX, g.feetY, { opacity: 0.5 });
  }
}

function onMove(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  if (!drag.active) {
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
    beginDrag();
  }
  e.preventDefault();
  paintDrag(e.clientX, e.clientY);
}

function endDrag() {
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("pointerup", onUp);
  window.removeEventListener("pointercancel", onCancel);
  document.body.classList.remove("is-dragging");
  $("units-panel").classList.remove("remove-zone", "remove-over");
  document.querySelectorAll(".unit-card.dragging").forEach(c => c.classList.remove("dragging"));
  $("g-preview").innerHTML = "";
}

function onUp(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const d = drag;
  endDrag();
  drag = null;
  if (!d.active) {
    // a tap, not a drag
    if (d.source.unit) setArmed(d.source.unit);
    return;
  }
  const ghost = d.ghost;
  if (d.ghostShadow) d.ghostShadow.remove();
  if (d.over) {
    if (d.from) moveOrSwap(d.from, d.over);
    else place(d.over.side, d.over.key, d.unit);
    ghost.remove();
    commit();
  } else if (d.from) {
    delete board[d.from.side][d.from.key];
    ghost.remove();
    commit();
  } else {
    // a new unit dropped off the board: slide back, nothing changes
    ghost.classList.add("back");
    setTimeout(() => ghost.remove(), 220);
    render();
  }
}
function onCancel(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const d = drag;
  endDrag();
  drag = null;
  if (d.ghost) d.ghost.remove();
  if (d.ghostShadow) d.ghostShadow.remove();
  render();
}

// ---------- tile colour and zoom (remembered between visits) ----------
const VIEW_KEY = PAGE.viewKey || "squad-sandbox:battle:view:v1";
const IMG_W = 2048, IMG_H = 1152, ZOOM_MIN = 1, ZOOM_MAX = 4, ZOOM_STEP = 1.25;
// z = zoom, (cx, cy) = the board point at the middle of the view
let view = loadView();
let pan = null;              // a pan in progress
const touches = new Map();  // pointers down on the empty board, for pinch

function loadView() {
  const v = { tint: true, grid: true, units: true, z: 1, cx: IMG_W / 2, cy: IMG_H / 2 };
  try { Object.assign(v, JSON.parse(localStorage.getItem(VIEW_KEY)) || {}); } catch (_) { /* ignore */ }
  return v;
}
function saveView() {
  try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch (_) { /* storage may be off */ }
}
function applyView() {
  view.z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, view.z));
  const w = IMG_W / view.z, h = IMG_H / view.z;
  view.cx = Math.min(IMG_W - w / 2, Math.max(w / 2, view.cx));
  view.cy = Math.min(IMG_H - h / 2, Math.max(h / 2, view.cy));
  $("arena").setAttribute("viewBox", `${view.cx - w / 2} ${view.cy - h / 2} ${w} ${h}`);
  $("btn-zoom-reset").textContent = `${Math.round(view.z * 100)}%`;
  $("btn-zoom-out").disabled = view.z <= ZOOM_MIN;
  $("btn-zoom-in").disabled = view.z >= ZOOM_MAX;
  document.querySelector(".arena-wrap").classList.toggle("zoomed", view.z > 1);
  document.body.classList.toggle("no-tint", !view.tint);
  $("btn-tint").textContent = `Tile colour: ${view.tint ? "On" : "Off"}`;
  $("btn-tint").setAttribute("aria-pressed", String(view.tint));
  if ($("btn-units")) {   // the unit list on or off; the field takes the freed room
    document.body.classList.toggle("no-units", !view.units);
    $("btn-units").textContent = `Unit list: ${view.units ? "On" : "Off"}`;
    $("btn-units").setAttribute("aria-pressed", String(view.units));
  }
  if ($("btn-grid")) {
    document.body.classList.toggle("no-grid", !view.grid);
    $("btn-grid").textContent = `Grid: ${view.grid ? "On" : "Off"}`;
    $("btn-grid").setAttribute("aria-pressed", String(view.grid));
  }
  saveView();
}
// Board point under a screen point.
function boardPoint(x, y) {
  return new DOMPoint(x, y).matrixTransform($("arena").getScreenCTM().inverse());
}
// Zoom by a factor, keeping the board point under (x, y) where it is on screen.
function zoomAt(factor, x, y) {
  const before = boardPoint(x, y);
  view.z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, view.z * factor));
  applyView();
  const after = boardPoint(x, y);
  view.cx += before.x - after.x;
  view.cy += before.y - after.y;
  applyView();
}
function zoomCentre(factor) {
  const r = $("arena").getBoundingClientRect();
  zoomAt(factor, r.left + r.width / 2, r.top + r.height / 2);
}

// Pointer down on the board without starting a unit drag: pan with one pointer, pinch with two.
function startPan(e) {
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2) {
    const [a, b] = [...touches.values()];
    pan = { pinch: true, dist: Math.hypot(a.x - b.x, a.y - b.y) };
  } else if (touches.size === 1) {
    pan = { pinch: false, x: e.clientX, y: e.clientY, moved: false };
  }
  if (touches.size === 1) {
    window.addEventListener("pointermove", onPanMove);
    window.addEventListener("pointerup", onPanUp);
    window.addEventListener("pointercancel", onPanUp);
  }
}
function onPanMove(e) {
  if (!pan || !touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pan.pinch && touches.size >= 2) {
    const [a, b] = [...touches.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (pan.dist > 0) zoomAt(dist / pan.dist, (a.x + b.x) / 2, (a.y + b.y) / 2);
    pan.dist = dist;
    return;
  }
  if (pan.pinch) return;
  if (!pan.moved && Math.hypot(e.clientX - pan.x, e.clientY - pan.y) < 6) return;
  pan.moved = true;
  document.querySelector(".arena-wrap").classList.add("panning");
  const p0 = boardPoint(pan.x, pan.y), p1 = boardPoint(e.clientX, e.clientY);
  view.cx -= p1.x - p0.x;
  view.cy -= p1.y - p0.y;
  pan.x = e.clientX; pan.y = e.clientY;
  applyView();
}
function onPanUp(e) {
  touches.delete(e.pointerId);
  if (touches.size === 1 && pan && pan.pinch) {
    // one finger left after a pinch: carry on panning from it
    const [t] = [...touches.values()];
    pan = { pinch: false, x: t.x, y: t.y, moved: true };
    return;
  }
  if (touches.size) return;
  pan = null;
  document.querySelector(".arena-wrap").classList.remove("panning");
  window.removeEventListener("pointermove", onPanMove);
  window.removeEventListener("pointerup", onPanUp);
  window.removeEventListener("pointercancel", onPanUp);
}

// ---------- wiring ----------
function closeMenu() { $("actions").classList.remove("open"); $("btn-menu").setAttribute("aria-expanded", "false"); }

function wire() {
  $("unit-list").addEventListener("pointerdown", e => {
    const card = e.target.closest(".unit-card");
    if (!card) return;
    e.preventDefault();
    startPointer(e, { unit: card.dataset.unit, cardEl: card });
  });
  $("unit-list").addEventListener("keydown", e => {
    const card = e.target.closest(".unit-card");
    if (card && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setArmed(card.dataset.unit); }
  });
  $("arena").addEventListener("pointerdown", e => {
    e.preventDefault();
    const p = e.target.closest(".cell");
    // a second finger on the board turns a pan into a pinch, never a unit drag
    if (p && !pan && !drag) {
      const side = p.dataset.side, k = p.dataset.key;
      if (armed) { onCellTap(side, k); return; }
      const h = holder(side, k);   // a big unit is picked up by any of its tiles; `grab` is which one
      if (h) { startPointer(e, { side, key: h, grab: [k[0] - h[0], k[2] - h[2]] }); return; }
    }
    if (!drag) startPan(e);
  });
  $("arena").addEventListener("wheel", e => {
    e.preventDefault();
    zoomAt(Math.pow(ZOOM_STEP, -Math.sign(e.deltaY) * Math.min(3, Math.abs(e.deltaY) / 100 || 1)), e.clientX, e.clientY);
  }, { passive: false });
  $("btn-zoom-in").addEventListener("click", () => zoomCentre(ZOOM_STEP));
  $("btn-zoom-out").addEventListener("click", () => zoomCentre(1 / ZOOM_STEP));
  $("btn-zoom-reset").addEventListener("click", () => { view.z = 1; view.cx = IMG_W / 2; view.cy = IMG_H / 2; applyView(); });
  if ($("btn-play")) $("btn-play").addEventListener("click", () => startPlay());
  // a unit with a skill: the page's Skill button plays every such unit's skill alone, and so does a double click on one
  if ($("btn-skill")) $("btn-skill").addEventListener("click", () => startPlay(id => !!ANIMS[id].skill));
  $("arena").addEventListener("dblclick", e => {
    const p = e.target.closest(".cell"), h = p && holder(p.dataset.side, p.dataset.key);
    if (h && canPlay(board[p.dataset.side][h]) && ANIMS[board[p.dataset.side][h]].skill) startPlay((id, side, k) => side === p.dataset.side && k === h);
  });   // a page with nothing to play has no Play button
  if ($("btn-units")) $("btn-units").addEventListener("click", () => { view.units = !view.units; applyView(); });
  if ($("btn-grid")) $("btn-grid").addEventListener("click", () => { view.grid = !view.grid; applyView(); });
  $("btn-tint").addEventListener("click", () => { view.tint = !view.tint; applyView(); });
  $("btn-sample").addEventListener("click", () => {
    board = { blue: {}, red: {} };
    for (const side of SIDES) SAMPLE[side].forEach((row, r) => row.forEach((id, c) => { if (id) board[side][`${r}-${c}`] = id; }));
    closeMenu(); commit();
  });
  $("btn-clear").addEventListener("click", () => {
    board = { blue: {}, red: {} };
    closeMenu(); commit();
  });
  $("btn-menu").addEventListener("click", () => {
    const open = !$("actions").classList.contains("open");
    $("actions").classList.toggle("open", open);
    $("btn-menu").setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && armed) setArmed(armed); });
}

buildBoard();
wire();
applyView();
render();
preloadFrames();
requestAnimationFrame(tick);
