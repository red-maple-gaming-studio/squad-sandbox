// The shared palette of the 3D pages: ochre ground, parchment walls, grey roof tiles, dark red timber, muted greens,
// and vermilion as the one strong accent. Colours are display (sRGB) values that multiply a texture, so 1 is "as
// painted" and values may go a little over 1. Change them here and both pages follow.
export const PALETTE = {
  ink: [0.2, 0.13, 0.09],            // outlines and the darkest timber
  parchment: [0.95, 0.88, 0.72],     // plastered walls, paper
  plasterWarm: [0.92, 0.82, 0.64],
  plasterCool: [0.86, 0.85, 0.78],
  ochre: [1.3, 1.1, 0.78],           // paving (over the cobble texture)
  sand: [1.16, 1.06, 0.84],
  stone: [0.84, 0.8, 0.72],
  roofTile: [1.12, 1.1, 1.06],       // grey fired tile (over the tile texture)
  roofTileWarm: [1.2, 1.06, 0.92],
  ridge: [0.7, 0.68, 0.64],
  timberRed: [0.62, 0.2, 0.14],      // columns and beams
  timberDark: [0.4, 0.27, 0.2],
  lattice: [0.36, 0.22, 0.16],
  paper: [1.0, 0.86, 0.6],           // window paper; glows at dusk
  vermilion: [0.86, 0.25, 0.13],     // the accent: doors, lanterns, tassels, banners' trim
  gold: [0.95, 0.8, 0.4],
  slateBlue: [0.62, 0.7, 0.86],
  moss: [0.8, 0.95, 0.7],
  dryGrass: [1.12, 0.98, 0.66],
  awnings: [[0.42, 0.5, 0.62], [0.78, 0.66, 0.42], [0.56, 0.62, 0.48], [0.7, 0.42, 0.34]],
};
/**
 * MAPLE INK: the painted medieval European look of the 3D pages.
 * The medieval European town, after the painted target: cream plaster, dark oak, slate and clay-tile roofs, moss,
 * burgundy accents, sandy earth. Roofs multiply the grey slate texture, so a clay roof is a value well over 1 in red.
 */
export const TOWN = {
  plasters: [[0.98, 0.93, 0.8], [0.96, 0.9, 0.76], [0.97, 0.92, 0.8], [0.94, 0.9, 0.8], [0.99, 0.95, 0.85], [0.93, 0.86, 0.72], [0.96, 0.92, 0.82]],
  oak: [0.98, 0.88, 0.78],
  paints: [[0.36, 0.46, 0.38], [0.56, 0.2, 0.18], [0.3, 0.38, 0.48], [0.72, 0.58, 0.26], [0.5, 0.16, 0.2], [0.34, 0.4, 0.26]],
  roofs: [[1.06, 1.06, 1.08], [0.98, 1.0, 1.04], [1.1, 1.1, 1.1], 'clay', [1.02, 1.04, 1.1]],   // blue-grey slate shingles, with the odd clay-tile roof
  clay: [1.85, 1.12, 0.74],           // round fired tiles (over the ribbed tile texture)
  glass: [0.5, 0.5, 0.58],          // leaded panes by day
  grass: [0.93, 0.98, 0.78],          // muted, mossy; not a lawn green
  square: [1.02, 1.0, 0.95],
  sand: [1.42, 1.42, 1.36],          // the duel ground: pale, lighter than the cobbles round it       // sandy cobbles
  street: [1.0, 0.98, 0.93],
  earth: [1.04, 0.97, 0.85],
  burgundy: [0.52, 0.13, 0.16], bannerTrim: [0.8, 0.66, 0.46],
  keepStone: [0.86, 0.88, 0.9],     // grey rubble stone, cooler than the house plinths
  keepRoof: [1.02, 1.04, 1.1],
  oakLeaf: [0.86, 0.93, 0.72], autumnLeaf: [1.2, 0.92, 0.5], pineLeaf: [0.6, 0.78, 0.66],
};
/** Daylight and dusk. Shadows are soft, short and warm grey-brown, never black; dusk is blue-violet with amber lamps. */
export const LIGHT = {
  sun: [[1.27, 1.16, 0.95], [0.62, 0.3, 0.2]],
  sky: [[0.56, 0.54, 0.5], [0.4, 0.44, 0.64]],
  bounce: [[0.48, 0.42, 0.36], [0.26, 0.3, 0.44]],
  haze: [[0.93, 0.85, 0.7], [0.26, 0.32, 0.46]],
  sunHeight: [33, 10],              // degrees above the horizon: afternoon, dusk
  shadow: [0.6, 0.62],              // how dark a cast shadow is, 0..1
  shadowBlur: 5,
  line: 0.64, toneLine: 0.18,       // strength of the ink outline and of the lighter line at tone changes
  saturation: 0.88,                 // of the finished picture: below 1 is the muted, painted look
  inkDay: [0.27, 0.18, 0.12],
};
/** Line weight of the ink pass (the town's own; a page with a longer lens divides it by its lens factor). */
export const INK_EDGE = 0.012;
