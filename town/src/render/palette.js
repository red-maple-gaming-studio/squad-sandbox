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
 * The medieval European town, after the painted target: cream plaster, dark oak, slate and clay-tile roofs, moss,
 * burgundy accents, sandy earth. Roofs multiply the grey slate texture, so a clay roof is a value well over 1 in red.
 */
export const TOWN = {
  plasters: [[0.96, 0.9, 0.76], [0.93, 0.85, 0.68], [0.95, 0.88, 0.74], [0.9, 0.86, 0.74], [0.97, 0.93, 0.82], [0.88, 0.79, 0.62], [0.93, 0.89, 0.78]],
  oak: [0.6, 0.48, 0.38],
  paints: [[0.36, 0.46, 0.38], [0.56, 0.2, 0.18], [0.3, 0.38, 0.48], [0.72, 0.58, 0.26], [0.5, 0.16, 0.2], [0.34, 0.4, 0.26]],
  roofs: [[1.04, 1.0, 0.95], [1.38, 0.96, 0.74], [0.92, 0.91, 0.9], [1.3, 0.9, 0.7], [1.12, 1.04, 0.94]],   // slate, clay, slate, clay, weathered slate
  grass: [0.95, 0.94, 0.8],          // muted, mossy; not a lawn green
  square: [1.05, 0.98, 0.86],       // sandy cobbles
  street: [1.03, 0.97, 0.87],
  earth: [1.04, 0.97, 0.85],
  burgundy: [0.52, 0.13, 0.16], bannerTrim: [0.9, 0.78, 0.42],
  keepRoof: [1.04, 1.0, 0.95],
  oakLeaf: [0.86, 0.93, 0.72], autumnLeaf: [1.2, 0.92, 0.5], pineLeaf: [0.6, 0.78, 0.66],
};
/** Daylight and dusk. Shadows are soft, short and warm grey-brown, never black; dusk is blue-violet with amber lamps. */
export const LIGHT = {
  sun: [[1.36, 1.14, 0.84], [0.62, 0.3, 0.2]],
  sky: [[0.58, 0.53, 0.47], [0.3, 0.28, 0.58]],
  bounce: [[0.48, 0.42, 0.36], [0.2, 0.17, 0.32]],
  haze: [[0.93, 0.85, 0.7], [0.3, 0.25, 0.44]],
  sunHeight: [38, 10],              // degrees above the horizon: afternoon, dusk
  shadow: [0.6, 0.62],              // how dark a cast shadow is, 0..1
  shadowBlur: 5,
  line: 0.64, toneLine: 0.18,       // strength of the ink outline and of the lighter line at tone changes
  inkDay: [0.27, 0.18, 0.12],
};
/** Line weight of the ink pass (the town's own; a page with a longer lens divides it by its lens factor). */
export const INK_EDGE = 0.012;
