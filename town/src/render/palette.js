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
  roofTile: [1.75, 1.62, 1.5],       // grey-blue fired tile (over the slate texture)
  roofTileWarm: [1.9, 1.55, 1.25],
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
/** Line weight of the ink pass (the town's own; a page with a longer lens divides it by its lens factor). */
export const INK_EDGE = 0.012;
