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

## Market Town 3D (`town.html`)

A living medieval market town drawn with three.js: a real-time diorama to watch and walk through, not a game.
About 70 townsfolk, 14 market stalls, a keep, a canal, a duel in the square, a supper table by the inn, and a caravan.
It is a port of the Unity project `3Dtest` (Market Town).

Controls:

| Key | What it does |
|---|---|
| Drag, `W A S D`, arrows | Pan (one finger on a touch screen) |
| Wheel, pinch | Zoom |
| `Q` `E` | Turn the view |
| `1` `2` `3` `4` | The duel, the whole town, follow a passer-by (again for the next), the supper table |
| `5` `6` `7` | The market square, the market street, the night festival (also the Square, Street and Festival buttons) |
| `Tab` | Walk about: step into the town as a pikeman or a townsman. `W A S D` walks, `Shift` hurries, drag or `Q` `E` looks |
| `C` | Change who you are |
| `N` `M` `F` `H` | Afternoon or dusk, sound, frame rate, help |
| `P` | The painted finish on or off, to compare (also the Paint button) |
| `Space` `R` `Esc` | Pause, start again, close help |

How it is made:

- Code: plain ES modules in `town/src/`, three.js vendored in `town/vendor/` (no CDN, no bundling). `town/src/game.js` puts it together:
  `world/` (the town, generated in code), `people/` (rig, clips, crowd renderer, wardrobe, simulation),
  `scenes/` (duel, supper, caravan), `fx/` (particles, small animals, sound), `render/` (materials, lights, ink pass), `view/` (camera, walk-about).
- The town, props, the remaining textures and all sound are generated at start-up. The only files loaded are the characters, the motion and the painted textures in `town/assets/`.
- People are drawn with instancing: bone matrices in a float texture, skinning in the vertex shader, one draw call per clothing part.
- All walking and idling is recorded motion. The duel and the supper table are keyed by hand; animals and birds are procedural.
- Offline tools (need the Unity project beside this one, `npm install` first):
  `npm run town:models` (FBX to `characters.glb` and textures), `npm run town:mocap` (64 BVH takes to `mocap-m.bin` / `mocap-f.bin`),
  `npm run town:pikemen` (the 20 clan pikeman paintings to WebP; kept in `town/assets/pikemen/`, but no page shows them any more).
- The web town is the mirror image of the Unity one: it keeps Unity's numbers and reads them in three.js space.

Credits:

- Character models: Quaternius (quaternius.com), "Universal Base Characters" and "Modular Character Outfits - Fantasy", free versions, CC0 1.0.
- Motion capture: Carnegie Mellon University Motion Capture Database, in the BVH conversion by Bruce Hahne (cgspeed). The data used in this project was obtained from mocap.cs.cmu.edu.
  The database was created with funding from NSF EIA-0196217. Free to use, including commercially.
- three.js: MIT licence.
- Clan pikeman paintings: our own art.

Both 3D pages are medieval European, in the painted style called **Maple Ink**: timber-framed houses built in code, cream plaster, oak, charcoal slate with a few clay roofs, soft ink lines. Market Town 3D follows its third version (v3): a close view at about 45 degrees, sand and packed earth, patchy olive grass, soft even daylight with gentle occlusion in the corners, and a warm dusk with small lantern points; the colour comes from clothes and goods. Its colours and light are collected in `town/src/render/palette.js`. The town's ground is one blended surface: `groundSplat` in `town/src/world/ground.js` marks where it is trodden, cobbled or worn, and `groundSurface` in `town/src/render/materials.js` paints it. On Market Town 3D the **Halls** button (or `?style=halls`) shows a trial of East Asian timber halls (`town/src/world/halls.js`); it is not the direction of the pages.

The painted finish of Market Town 3D has two parts. The screen pass (`town/src/render/stage.js`) draws a thin brown ink line round shapes and along folds, gathers colour into small brush dabs, darkens corners, adds paper grain and lamp halos, holds back loud colours and pulls the tones to those of the v3 paintings (`LIGHT.grade` in `palette.js`, measured from the three paintovers, day and night); `P` turns it off and on. The textures of slate, clay tile, thatch, stone, plaster, oak, planks, doors, leaves, basket weave, awning cloth and leaded windows are cut from our own Maple Ink v3 sheets by `tools/town/cut-sheets.py` into `town/assets/paint/`; `?tex=plain` shows the page with the older code-made textures instead. Clan Battle 3D keeps the code-made textures.

Three hand-laid scenes stand on open ground outside the town, each composed after one of the Maple Ink v3 paintovers: a market square with a well, a market street with a horse cart, and a night festival round a stage. The layouts are in `town/src/world/quarters.js` (positions are written in the painting's own pixels) and the people in `town/src/scenes/quarters.js`. Only the scene in view is drawn and animated. The festival turns the light to night and gives the day back when you leave.

Market Town 3D also has the landmarks from the Maple Ink sheets, all built in code in `town/src/world/landmarks.js`: a stone chapel, an open market hall, a guardhouse, a merchant's house, the south gate with its wall and wall towers, a watermill (the wheel turns), a post windmill (the sails turn), a dock, a covered wagon, hand carts, fences and ricks. Each one looks for free ground near the place it wants, so the houses keep their lots.

The townsfolk are dressed from the Maple Ink character sheets (`town/src/people/garb.js`, with tunics, sleeves, hose and the nobles' cloaks cut to the body in `town/src/people/tailor.js`): each newcomer gets one sheet (villager in a hooded cape, farmer, merchant, archer, priest, noble lord and lady, goodwife, baker, child, smith) and wears its colours, with dresses, aprons, tunic skirts, capes and cloaks made in code over the character pack's clothes. Soldiers stand guard in their own kit: town guard and pikeman at the keep, swordsman and crossbowman at the south gate, knight, archer and town guard at the guardhouse. A mounted knight waits before the keep and a saddled bay is tied at the guardhouse (`town/src/scenes/mounted.js`; the horse is the clan riders' code-built horse, its stance procedural, the rider posed by IK, not motion capture). Spears, staffs, bows and drawn swords are held by arm IK on top of the recorded motion, and every townsperson's head is raised a steady 16 degrees because the recorded takes carry it too low. The Clan Battle 3D units keep their clan looks.

Both 3D pages open with sound off; the **Sound** button or `M` turns it on.

## Clan Battle 3D (`battle3d.html`)

Two squads of up to nine face each other on two 3x3 boards, as in Clan Fields, and take turns to attack once you press **Start**. All 35 Tier 1 units
of the five clans are there as 3D figures, each with an idle, a walk and an attack. Fill each side with a clan from the top bar, or mix clans in the Squads panel;
**Roster** lines all 35 up, each showing its walk and its attack in turn. Same ink-and-paper look as the town.

| Key | What it does |
|---|---|
| `P`, `Enter` or `Space` | Start the fight, pause it, go on after a pause (buttons **Start** and **Pause**) |
| `X` | Stop the fight: everyone back to their tile (button **Stop**) |
| `T` | The roster: all 35 units on parade |
| `L` | Unit names |
| `1` `2` | The whole field, close to the unit whose turn it is |
| Drag, `W A S D`, arrows, wheel, `Q` `E` | Pan, zoom, turn (one finger and pinch on a touch screen) |
| `N` `M` `F` `H` | Afternoon or dusk, sound, frame rate, help |
| `R` | Load the page again |

Arranging the squads (only while the fight is stopped): the **Squads** panel lists all 35 units, clan by clan.
Drag any of them onto a tile of either board, as many times as you like: a squad can mix clans and hold several of the same unit
(up to nine units a side). Drag a unit on the board to another tile (two units swap places), or off the board to take it out.
A click on a name adds one more to the side picked at the top of the panel, a right-click takes one off; a small L and R show how many
are on each board. The Left and Right lists in the top bar fill a board with one clan's seven, or empty it.
The sides take turns; within a side the units act in order of role. A fight needs at least one unit on each side.

The place is a walled drill yard (paving, a gate, houses behind the walls, weapon racks, drums, braziers), seen through a very long lens
at a fixed angle, which gives a near-isometric view with no sky.

How it is made:

- Each unit follows its own Maple Ink v3 character sheet (35 sheets, eight views each). What a unit wears and carries is listed piece by piece in `roster.js`.
- Code in `battle3d/src/`: `roster.js` (the clans and the 35 units: build, colours, clothes, gear, weapon kit), `cut.js` (the cutting table: cuts tunics, robes, trousers, skirts, belts and straps
  from the shape of the body, pulled taut and laid over what is already worn), `patterns.js` (cloth textures and clan emblems, painted in code), `gear.js` (hats, hair, weapons, shields, bags, the coffin),
  `outfit.js` (dresses a unit and joins all it wears into one draw call; the patterns are layers of one array texture), `horsebody.js` (the living horse, the skeleton horse, tack and horse cloth),
  `attacks.js` (the attack kits), `unit.js` (one unit: idle, walk, strike, shots), `horse.js` (the horse's gait), `board.js`, `game.js` (turns, roster, camera).
  It uses the town's rig, motion files, crowd renderer, leg IK, materials, ink pass, particles and sound from `town/src/`.
- Bodies are the same Quaternius characters as the town, recoloured per clan; everything they wear on top or carry is generated in code. No new files are loaded.
- Idle and walk of the units on foot are recorded motion (the town's CMU takes). The arms that hold a weapon or shield are placed by IK on top of it.
- The rig is left-handed, so each unit is worked out as its mirror image and drawn turned back (`crowd.mirror`). That keeps weapons in the same hand as on the sheets.
- Clan units also stand in the three v3 scenes of Market Town: the `CLANS` table in `town/src/world/quarters.js` says who stands where, `town/src/scenes/quarters.js` places them.
- Attacks are keyed by hand, one per kit: sword, axe, pike, bow, staff, throw (right or left hand), smash and the rider's lance. Each has wind-up, contact, recoil and recovery, and the weapon is snapped onto the point it hits.
- The horse is built and animated in code (no horse model or recorded horse motion): hooves are planted and stepped by gait, legs solved by IK. The rider's seat is posed by hand.
- The yard (`board.js`) is built in code from the town's houses, props and materials. Six yard guards stand along the walls; skirts and banners sway in the vertex shader.
- Everyone is drawn about 5% taller and 7% slimmer than the base body, with a smaller head.
- Arrows, magic orbs and thrown pouches fly as small props; sparks, dust and sound are made in code.
- The battle is a show: targets are picked by simple rules and nobody takes damage or falls.

## Running

`npm install`, then `npm run dev` serves every page with reload on save (it opens the town).
`npm run build` collects the site into `dist/` (the same files Pages publishes); `npm run preview` serves that folder.



The pages are plain HTML, CSS and JS with no bundling step. The older pages also open straight from the file;
the town needs a web server because it loads modules and assets.

Every push to `main` deploys to GitHub Pages through `.github/workflows/pages.yml`
(Settings → Pages → Source: GitHub Actions).
