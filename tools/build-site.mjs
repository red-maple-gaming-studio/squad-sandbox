// Collects the files the site is served from into dist/, the same set the Pages workflow publishes.
// The sandbox has no bundling step: every page runs from its source files as they are.
import { cpSync, rmSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'dist');
const FILES = ['index.html', 'style.css', 'script.js', 'battle.html', 'battle.css', 'battle.js', 'sword-qi.html', 'combat-field.html', 'nav.css', 'nav.js', 'town.html', 'battle3d.html',
  'assets/arena/beach-arena.jpg', 'assets/arena/cells.json', 'town/town.css', 'battle3d/battle3d.css'];
const FOLDERS = ['assets/units', 'assets/tier1', 'assets/tier2-3', 'assets/song', 'assets/sword-qi', 'assets/combat-field', 'assets/clans', 'town/src', 'town/vendor', 'town/assets', 'battle3d/src'];
// kept in the repo but not loaded by any page
const LEFT_OUT = ['assets/tier1/anim/blue-fighter-2/walk-24fps', 'assets/tier1/anim/blue-fighter-2/attack-24fps', 'assets/tier1/anim/blue-crossbowman', 'assets/tier1/anim/bowman/shoot-24fps',
  'assets/tier1/anim/rider/thrust-level-24fps', 'assets/tier1/anim/rider/thrust-down-24fps', 'assets/clans/sprites', 'town/assets/pikemen'];

rmSync(out, { recursive: true, force: true });
for (const f of FILES) { mkdirSync(dirname(join(out, f)), { recursive: true }); cpSync(join(root, f), join(out, f)); }
for (const f of FOLDERS) cpSync(join(root, f), join(out, f), { recursive: true });
for (const f of LEFT_OUT) if (existsSync(join(out, f))) rmSync(join(out, f), { recursive: true });

const size = dir => readdirSync(dir).reduce((n, f) => { const p = join(dir, f), s = statSync(p); return n + (s.isDirectory() ? size(p) : s.size); }, 0);
console.log(`dist/ is ready: ${(size(out) / 1048576).toFixed(1)} MB`);
