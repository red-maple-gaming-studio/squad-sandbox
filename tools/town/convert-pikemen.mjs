// Copies the five clan pikeman paintings (four views each) from the Unity project into the page's assets as WebP.
// Usage: node tools/town/convert-pikemen.mjs [path to the Unity project]
import { readdirSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = join(process.argv[2] || 'D:/code/3Dtest', 'Assets', 'Resources', 'Pikemen'), out = join(root, 'town', 'assets', 'pikemen');
mkdirSync(out, { recursive: true });
for (const f of readdirSync(src).filter(f => f.endsWith('.png'))) {
  const m = /^(\w+)-dragon-pikeman_(front|back|left|right)/.exec(f); if (!m) continue;
  const img = sharp(join(src, f)), meta = await img.metadata(), h = Math.min(meta.height, 1024);
  const info = await img.resize({ height: h }).webp({ quality: 90, alphaQuality: 100 }).toFile(join(out, `${m[1]}-${m[2]}.webp`));
  console.log(`${m[1]}-${m[2]}.webp ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)} KB`);
}
