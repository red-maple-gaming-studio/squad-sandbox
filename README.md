# Squad Sandbox

A small static web version of our 3x3 squad board game, on the beach arena.
Live: https://red-maple-gaming-studio.github.io/squad-sandbox/

Design: Figma "Turn-Based RPG – Unit Fight Cards", section "Website · Squad Sandbox", and HacknPlan wiki #198.
Asset sizes, colours and arena geometry: `assets/BUILD-NOTES.md`.

## What it does

- Two 3x3 boards on the beach arena, Blue on the left and Red on the right. The front columns face each other.
- Unit sets: **Atlantica 9** (spear, sword, axe, bow, gun, cannon, healer, wizard, bard) and **Our ideas**
  (spear, axe, sword + shield, bow, lance, gun, plus the To-decide Ideas 7-11: cannon, dual axes, dual swords, assassin, mage). Every unit uses its real sprite from the Figma UX.
- Drag a unit from the list onto any cell of either side. Drag a placed unit to move it; dropping on a filled cell
  swaps them (across sides too). Drag a unit back onto the list to remove it. Dropping anywhere else does nothing.
- Without dragging: tap a unit in the list, then tap a cell.
- Tap a placed unit to see who it can hit: green = can pick, grey = can't reach, red = target, orange = also hit,
  with HIT and DMG badges. Tap another green enemy to change the target.
- **Our ideas** only: half-tile "guarding spots" between two lanes (Idea 12). A unit there stands in both lanes,
  so it guards two allies behind it against melee and gun picks, unless it is stunned. "Guarding spot sample" shows it.
  Geometry and rules: `assets/BUILD-NOTES.md`.
- Load sample, Swap sides, Clear board, and Copy link (the layout goes into the link).
- **Fighter** (first in both lists) is the animated unit, from the blue Fighter idle and walk sprites. **Play** is on
  when a Fighter is on the board: each Fighter idles, walks to the nearest enemy in its own lane (front column first;
  on a half-tile spot both lanes count), stops in front of it, walks back to its cell and idles again. With no enemy
  in the lane it walks up to the enemy's front cell in that lane. Sheets: `assets/units/{blue,red}/fighter-{idle,walk}-{left,right}.webp`
  (one row of 300 x 300 frames, 12 fps). The red Fighter is the blue art mirrored and recoloured.
- Phones: sideways only. Upright shows "Turn your phone sideways".

## Running

Plain HTML, CSS and JS, no build step. Open `index.html` in a browser.

Every push to `main` deploys to GitHub Pages through `.github/workflows/pages.yml`
(Settings → Pages → Source: GitHub Actions).
