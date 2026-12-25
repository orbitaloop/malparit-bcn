/** Ids and sizes (metres) of the tiling materials of the facades, shared by the workers and the shaders. */
export const M = { NOISE: 0, STUCCO: 1, OLD: 2, ASHLAR: 3, RUSTIC: 4, STONE: 5, BRICK: 6, PARTY: 7, GRESITE: 8, SGRAF: 9, WOOD: 10, LOUVRE: 11, SLATS: 12, SHUT: 13, GRILLE: 14, METAL: 15, CORRU: 16, FABRIC: 17, STRIPE: 18, GRANITE: 19, RASILLA: 20, TEULA: 21, GRAVEL: 22, CONCRETE: 23, PANEL: 24, LACE: 25, LEAF: 26, CORD: 27, IRON: 28, SCORED: 29, PERF: 30, TILE: 31 } as const
export const MTILE = [1, 2, 4, 2.4, 2.4, 2, 1.5, 3, .8, 1.2, 1, .5, .5, .8, .8, 1, 1, 1, 1.2, 1.2, 1.4, 1.6, 3, 2.4, 1, .6, .8, .4, .5, 2.4, .4, 1.2]
export const NLAYERS = 32
/** special values of aMat.x (above the tiling layers) */
export const S = { GLASS: 40, SHOPGLASS: 41, LIGHT: 42, CURTAIN: 43, MURAL: 44, FAR: 64 } as const
