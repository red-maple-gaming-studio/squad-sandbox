# Tier 1 units v2 (lit) — 5 clans x 3 units x 5 directions = 75 PNG

Path: sprites/{clan}_{unit}/{clan}_{unit}_{direction}.png
- clan: red, jade, ly, frost, black
- unit: fighter, pikeman, axeman
- direction:
  - frontright: 3/4 view, used on the combat field. Mirror horizontally for front-left (the right-side squad).
  - front, right, back, left: kept for animation later.

Each file: RGBA, 640 x 1152, transparent background, feet centred at x = 320, ground line the same as the source sheet.
The soft ground shadow under the feet is painted in (from Muse). Remove it if the sandbox draws its own shadows.
Source sheets: ../sheets-4dir/*_4dir.png and ../{fighter,pikeman,axeman}-5clan-*.png (frontright).


In this repo: the pictures saved as lossless WebP (pixel for pixel the PNGs). The 15 `_frontright` files are the v3
set (units-v2-lit-sprites-v3.zip): re-rendered on a key colour and keyed, with no painted ground shadow. The other 4
directions are still v2, with the shadow painted in. The Clan Fields board uses `assets/clans/{clan}-dragon-{unit}.webp`:
the v3 frontright picture at half size, cropped, otherwise as delivered (the board draws its own shadow).
`assets/clans/board.json` holds each one's size, feet point and man height.

Added from units-frontright-new-v1.zip (front-right only, keyed, no painted shadow, lossless WebP):
- 16 new units: `{red,jade,ly,frost}_{bowman,novice,medic,rider}_frontright`. Riders are 768 x 1152, the rest 640 x 1152.
- Black Dragon v2: `black_{fighter,pikeman,axeman,bowman,novice,coffinbearer,rider}_frontright` (novice is the Dark Mage, there is no
  Medic). The black fighter, pikeman and axeman front-right pictures are replaced; their other 4 directions are still the
  old v2 design and no longer match.
- Feet points are the ones in that zip's README; `assets/clans/board.json` holds them for the half-size board pictures.
