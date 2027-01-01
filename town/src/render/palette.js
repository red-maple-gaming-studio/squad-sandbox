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
 * MAPLE INK, version 3: the painted medieval European look of the 3D pages.
 * Ground of sand and packed earth, olive grass, charcoal slate, dull brick-red clay, cream plaster, brown oak. The
 * buildings and the land stay quiet; the colour comes from clothes, canopies and goods. Roofs multiply the grey slate
 * texture, so 1 is "as painted" in textures.js.
 */
export const TOWN = {
  plasters: [[0.97, 0.9, 0.75], [0.95, 0.87, 0.7], [0.97, 0.91, 0.77], [0.93, 0.86, 0.72], [0.98, 0.92, 0.79], [0.92, 0.83, 0.66], [0.95, 0.89, 0.76]],
  oak: [0.92, 0.9, 0.86],
  paints: [[0.34, 0.46, 0.4], [0.56, 0.2, 0.18], [0.28, 0.4, 0.52], [0.76, 0.58, 0.24], [0.5, 0.17, 0.2], [0.36, 0.42, 0.26]],
  shutter: [0.72, 0.6, 0.48], innShutter: [0.5, 0.17, 0.17], door: [0.78, 0.64, 0.5],
  // charcoal slate almost everywhere; about one roof in twelve is clay
  roofs: [[1.04, 1.06, 1.08], [0.92, 0.94, 0.97], [1.06, 1.04, 1.02], [0.97, 0.98, 1], [0.9, 0.9, 0.92], [1.03, 1.03, 1.05], 'clay', [0.95, 0.96, 0.98], [1.08, 1.06, 1.04], [0.94, 0.95, 0.99], [1, 0.98, 0.96], [0.98, 1, 1.03]],
  clay: [1.5, 0.96, 0.7],          // dull brick tiles (over the tile texture)
  glass: [0.62, 0.64, 0.64],         // leaded panes by day
  stone: [0.9, 0.87, 0.82], quoin: [1.12, 1.03, 0.88],
  // the ground is blended in one shader (materials.js, groundSurface): display colours
  grass: [0.54, 0.535, 0.315], grassDry: [0.66, 0.6, 0.38], grassDeep: [0.45, 0.47, 0.265],
  sand: [0.83, 0.695, 0.53], sandPale: [0.86, 0.755, 0.61], ochre: [0.79, 0.615, 0.4], earth: [0.62, 0.48, 0.345], cobble: [0.8, 0.69, 0.555],
  water: [0.43, 0.5, 0.435],
  street: [0.8, 0.84, 0.86],         // the bridge deck, over the cobble texture
  burgundy: [0.52, 0.13, 0.15], bannerTrim: [0.85, 0.72, 0.5],
  keepStone: [0.86, 0.84, 0.81],
  keepRoof: [1, 1.01, 1.05],
  oakLeaf: [1.02, 0.98, 0.76], autumnLeaf: [0.98, 0.84, 0.56], pineLeaf: [0.56, 0.62, 0.5],
};
/** Daylight and dusk, [day, dusk]. Day is soft and even, mostly sky; dusk stays warm, with small amber lantern points. */
export const LIGHT = {
  sun: [[0.9, 0.845, 0.755], [0.84, 0.56, 0.34]],
  sky: [[0.57, 0.575, 0.58], [0.56, 0.47, 0.36]],
  bounce: [[0.52, 0.5, 0.465], [0.52, 0.41, 0.29]],
  haze: [[0.8, 0.72, 0.56], [0.28, 0.23, 0.17]],
  sunHeight: [48, 30],              // degrees above the horizon: day, dusk
  shadow: [0.78, 0.5],              // how dark a cast shadow is, 0..1
  shadowBlur: 9,
  occlusion: [0.5, 0.55],           // darkening in corners and under things
  line: 0.62, toneLine: 0.12,       // strength of the ink outline and of the lighter line at tone changes
  foldLine: 0.3,                    // and of the fine line where a surface turns
  lineWidth: 0.8,
  saturation: 0.9,
  // tone curves (red, green, blue; input 0..1 in even steps) that give the picture the v3 paintings' range: day, night
  grade: [
    [[0.041, 0.078, 0.129, 0.186, 0.256, 0.327, 0.381, 0.42, 0.463, 0.515, 0.574, 0.636, 0.691, 0.759, 0.854, 0.927, 0.959], [0.038, 0.078, 0.137, 0.201, 0.263, 0.319, 0.363, 0.398, 0.44, 0.499, 0.567, 0.637, 0.696, 0.733, 0.766, 0.803, 0.831], [0.009, 0.05, 0.12, 0.187, 0.246, 0.306, 0.359, 0.411, 0.472, 0.522, 0.556, 0.591, 0.629, 0.666, 0.704, 0.741, 0.769]],
    [[0.017, 0.054, 0.099, 0.143, 0.195, 0.244, 0.281, 0.321, 0.379, 0.46, 0.557, 0.648, 0.722, 0.78, 0.83, 0.877, 0.911], [0.022, 0.064, 0.12, 0.162, 0.192, 0.236, 0.307, 0.389, 0.455, 0.498, 0.526, 0.549, 0.576, 0.608, 0.644, 0.682, 0.71], [0.013, 0.057, 0.113, 0.161, 0.216, 0.28, 0.334, 0.378, 0.416, 0.454, 0.491, 0.529, 0.566, 0.604, 0.641, 0.679, 0.707]],
  ],
  gradeAmount: 0.75, brush: 0.5, hush: 0.34,     // how far colours are pulled to those curves, and gathered into brush dabs
  inkDay: [0.25, 0.19, 0.15], inkDusk: [0.11, 0.075, 0.06],
};
/** Line weight of the ink pass (the town's own; a page with a longer lens divides it by its lens factor). */
export const INK_EDGE = 0.012;
