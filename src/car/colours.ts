/** The colours that the player can have a car or van painted in. */
const HEX = {
  red: 0xc8452e, orange: 0xe07a26, yellow: 0xe6b12e, green: 0x3f9155, turquoise: 0x2f9d98,
  blue: 0x2f68b4, wine: 0x7d2543, pink: 0xdf8a9e, white: 0xe4e4e2, graphite: 0x474c57,
};
export type ColourId = keyof typeof HEX;
export const COLOURS: Record<ColourId, number> = HEX;
export const COLOUR_IDS = Object.keys(HEX) as ColourId[];
/** Everything leaves the factory in this one. */
export const FACTORY: ColourId = 'red';

/** For drawings in the menus: a little stronger, as the light of the game shows it, and a darker tone of it. */
export function inks(id: ColourId) {
  const rgb = [16, 8, 0].map((s) => (COLOURS[id] >> s) & 255), grey = rgb[0] * 0.25 + rgb[1] * 0.65 + rgb[2] * 0.1;
  const css = (k: number) => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, (grey + (v - grey) * 1.2) * k))).toString(16).padStart(2, '0')).join('')}`;
  return { body: css(1.05), dark: css(0.68) };
}
