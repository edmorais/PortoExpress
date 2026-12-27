/**
 * What trees look like. The game draws them from this table (trees.ts), and the map is planted with it (tools/planting.ts),
 * so that a tree is as wide in the game as the place that was found for it.
 */

/** The four kinds of tree. The map knows them by these numbers: see tools/greenery.py. */
export const ROUND = 0, PINE = 1, CYPRESS = 2, BUSH = 3;

type Range = readonly [small: number, large: number];
type Colour = readonly [r: number, g: number, b: number];
export interface Form {
  name: string;
  /** In metres, for the smallest and the largest: height of the trunk below the leaves, half the width of the crown, and its height. */
  trunk: Range; radius: Range; height: Range;
  /** How wide the crown is near its bottom and near its top, as a share of its full width. */
  low: number; high: number;
  /** How far smaller crowns grow out of the main one: 0 not at all, 1 far. */
  lobes: number;
  /** How far the top leans over, as a share of its height. */
  lean: number;
  /** The darkest and the lightest leaves, the way the graphics card counts colours. */
  leaf: readonly [Colour, Colour];
}

const GREEN = [[0.10, 0.19, 0.035], [0.24, 0.30, 0.06]] as const, FRESH = [[0.17, 0.27, 0.045], [0.31, 0.37, 0.07]] as const, DEEP = [[0.055, 0.135, 0.035], [0.12, 0.21, 0.05]] as const;
const NEEDLES = [[0.045, 0.115, 0.04], [0.09, 0.17, 0.05]] as const, DARK = [[0.03, 0.085, 0.035], [0.055, 0.115, 0.04]] as const, SILVER = [[0.12, 0.19, 0.1], [0.2, 0.27, 0.15]] as const;
const PLUM = [[0.105, 0.03, 0.035], [0.19, 0.055, 0.05]] as const;

/** By kind. A tree keeps the number of its form in the map, so new ones go at the end. At most eight of each. */
export const FORMS: readonly (readonly Form[])[] = [
  [
    { name: 'round', trunk: [1.4, 3.2], radius: [1.2, 3.9], height: [2.4, 6.6], low: 0.92, high: 0.84, lobes: 0.55, lean: 0.03, leaf: GREEN },
    { name: 'lime', trunk: [1.7, 3.3], radius: [1.1, 3.0], height: [3.2, 9.4], low: 0.95, high: 0.62, lobes: 0.25, lean: 0.01, leaf: GREEN },
    { name: 'plane', trunk: [2.6, 4.6], radius: [1.9, 5.8], height: [3.8, 10.4], low: 0.8, high: 0.92, lobes: 1, lean: 0.03, leaf: FRESH },
    { name: 'poplar', trunk: [0.8, 1.7], radius: [0.7, 1.7], height: [5, 14], low: 0.92, high: 0.66, lobes: 0, lean: 0.02, leaf: GREEN },
    { name: 'sweetgum', trunk: [1.5, 2.5], radius: [1.1, 2.9], height: [3.4, 9.6], low: 1, high: 0.5, lobes: 0.12, lean: 0.01, leaf: FRESH },
    { name: 'jacaranda', trunk: [2.2, 3.8], radius: [1.8, 5.0], height: [1.8, 4.2], low: 0.7, high: 0.94, lobes: 0.9, lean: 0.08, leaf: FRESH },
    { name: 'orange tree', trunk: [1.2, 2.1], radius: [0.9, 1.7], height: [1.6, 3.0], low: 0.94, high: 0.9, lobes: 0, lean: 0, leaf: DEEP },
    { name: 'plum', trunk: [1.4, 2.2], radius: [1.1, 2.4], height: [2.0, 4.4], low: 0.84, high: 0.8, lobes: 0.4, lean: 0.03, leaf: PLUM },
  ],
  [
    { name: 'stone pine', trunk: [2.8, 8.8], radius: [1.7, 4.8], height: [1.6, 3.6], low: 0.88, high: 0.86, lobes: 0.7, lean: 0.03, leaf: NEEDLES },
    { name: 'maritime pine', trunk: [3.6, 11.5], radius: [1.3, 3.1], height: [2.4, 5.4], low: 0.86, high: 0.62, lobes: 0.9, lean: 0.06, leaf: NEEDLES },
    { name: 'cedar', trunk: [0.8, 1.9], radius: [1.7, 4.4], height: [4.4, 11.5], low: 1, high: 0.46, lobes: 0.5, lean: 0.01, leaf: SILVER },
    { name: 'spruce', trunk: [0.5, 1.3], radius: [1.1, 2.6], height: [4.4, 13], low: 1, high: 0.36, lobes: 0, lean: 0, leaf: DARK },
    { name: 'pine in the wind', trunk: [1.3, 3.9], radius: [1.5, 3.6], height: [1.3, 2.7], low: 0.84, high: 0.9, lobes: 0.8, lean: 0.32, leaf: NEEDLES },
  ],
  [
    { name: 'cypress', trunk: [0.4, 0.7], radius: [0.55, 1.15], height: [3.4, 11], low: 0.95, high: 0.62, lobes: 0, lean: 0.01, leaf: DARK },
    { name: 'thuja', trunk: [0.2, 0.4], radius: [0.8, 1.7], height: [2.2, 6.2], low: 1, high: 0.55, lobes: 0, lean: 0, leaf: DEEP },
  ],
  [
    { name: 'bush', trunk: [0, 0], radius: [0.6, 1.5], height: [0.9, 2.1], low: 0.95, high: 0.85, lobes: 0.3, lean: 0, leaf: [[0.12, 0.2, 0.05], [0.22, 0.25, 0.08]] },
    { name: 'low bush', trunk: [0, 0], radius: [0.8, 2.2], height: [0.6, 1.3], low: 1, high: 0.8, lobes: 0.8, lean: 0, leaf: GREEN },
    { name: 'tall bush', trunk: [0, 0.2], radius: [0.5, 1.2], height: [1.3, 3.2], low: 0.86, high: 0.8, lobes: 0.2, lean: 0.03, leaf: DEEP },
    { name: 'camellia', trunk: [0.1, 0.5], radius: [0.8, 1.9], height: [1.3, 3.0], low: 0.95, high: 0.75, lobes: 0.7, lean: 0, leaf: DEEP },
  ],
];

/** Added to the number of a tree: a car runs into it as into a lamp post, and it has no wall of its own. */
export const POST = 8192;
/** Added to the number of a tree beside a road: people and vans pass under its leaves. */
export const PRUNED = 16384;
const CLEAR = 2.7;
/** The number that stands for a tree in the map. size and shade go from 0 to 1. more: POST, PRUNED or both. */
export const encode = (kind: number, form: number, size: number, shade: number, more = 0) => kind + 4 * Math.max(0, Math.min(15, Math.round(size * 15))) + 64 * Math.min(15, Math.floor(shade * 16)) + 1024 * form + more;

export interface Shape { form: Form; kind: number; shade: number; trunk: number; radius: number; height: number }
export function shapeOf(code: number): Shape {
  const kind = code & 3, form = FORMS[kind][((code >> 10) & 7) % FORMS[kind].length], size = ((code >> 2) & 15) / 15, at = ([a, b]: Range) => a + (b - a) * size;
  return { form, kind, shade: ((code >> 6) & 15) / 15, trunk: Math.max(code & PRUNED ? CLEAR : 0, at(form.trunk)), radius: at(form.radius), height: at(form.height) };
}
/** The largest size, from 0 to 1, at which a form is no wider than this. Less than 0: even the smallest is wider. */
export const fitting = (form: Form, radius: number) => Math.min(1, (radius - form.radius[0]) / (form.radius[1] - form.radius[0]));
