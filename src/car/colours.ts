import type { AreaId } from '../game/tiles.ts';

/** The colours that the player can have a car or van painted in. The last five are below the patterns of SPECIAL. */
const HEX = {
  red: 0xc8452e, orange: 0xe07a26, yellow: 0xe6b12e, green: 0x3f9155, turquoise: 0x2f9d98,
  blue: 0x2f68b4, wine: 0x7d2543, pink: 0xdf8a9e, white: 0xe4e4e2, graphite: 0x474c57,
  azulejo: 0xeceae0, calcada: 0xe6dfcf, beach: 0xf0e9d8, grapes: 0xe5dcb4, filigree: 0x2a2438,
};
export type ColourId = keyof typeof HEX;
export const COLOURS: Record<ColourId, number> = HEX;
export const COLOUR_IDS = Object.keys(HEX) as ColourId[];
/** Paints with a pattern, for those who have found all the lost tiles of a part of the city (area) or have a name in all of it. ink: the second colour. number: which pattern of PATTERNS in patterns.ts. */
export const SPECIAL: Partial<Record<ColourId, { area?: AreaId; ink: number; number: number }>> = {
  azulejo: { area: 'old', ink: 0x2c5fae, number: 1 }, calcada: { area: 'east', ink: 0x3a3a42, number: 2 }, beach: { area: 'sea', ink: 0x1f8f94, number: 3 }, grapes: { area: 'gaia', ink: 0x7a2c5e, number: 4 }, filigree: { ink: 0xf2b632, number: 5 },
};
/** Everything leaves the factory in this one. */
export const FACTORY: ColourId = 'red';

/** For drawings in the menus: a little stronger, as the light of the game shows it, and a darker tone of it. */
export function inks(id: ColourId) {
  const rgb = [16, 8, 0].map((s) => (COLOURS[id] >> s) & 255), grey = rgb[0] * 0.25 + rgb[1] * 0.65 + rgb[2] * 0.1;
  const css = (k: number) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, (grey + (v - grey) * 1.2) * k))).toString(16).padStart(2, '0')).join('')}`;
  return { body: css(1.05), dark: css(0.68) };
}
