/** Rain and river fog: what they do to the light of an hour (day.ts), and to the car. */
import type { DayKind } from '../game/days.ts';
import type { Day, RGB } from './day.ts';

/**
 * Fog is as thick as this at the height of the river, for every metre one looks through it, and thins out by two thirds
 * with every so many metres uphill. At Ribeira one sees about 90 m, at Aliados 300 m, and in the Antas everything.
 */
export const FOG = { thick: 0.04, high: 24 };
/** How well tyres hold on wet streets, and how well the brakes work, compared with dry ones. */
export const WET = { grip: 0.7, braking: 0.7 };

/** Fog at a height, 1 at the river. */
export const fogAt = (y: number) => Math.exp(-Math.max(0, y) / FOG.high);

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const blend = (a: RGB, b: RGB, k: number): RGB => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const bright = (c: RGB) => c[0] * 0.25 + c[1] * 0.65 + c[2] * 0.1;
/** The same colour as if clouds hung before it: as bright as it was, times this, but nearly grey. */
const dull = (c: RGB, tint: RGB, k: number, times = 1): RGB => { const l = bright(c) * times; return blend(c, [Math.min(1, tint[0] * l), Math.min(1, tint[1] * l), Math.min(1, tint[2] * l)], k); };

const SLATE: RGB = [0.9, 1, 1.16], MILK: RGB = [1, 1, 1.03];

/** How an hour looks in some weather. y: how high the player is, because on the hills the sun comes through the fog. */
export function inWeather(day: Day, kind: DayKind, y = 0): Day {
  if (kind === 'rain') {
    return {
      ...day, wet: 1, cover: 1, direct: day.direct * 0.2, shine: 0, stars: 0,
      light: { rgb: dull(day.light.rgb, SLATE, 0.8), k: day.light.k * 0.85 },
      shade: { rgb: dull(day.shade.rgb, SLATE, 0.6, 1.1), k: day.shade.k * 1.22 }, floor: { rgb: dull(day.floor.rgb, SLATE, 0.6, 1.1), k: day.floor.k * 1.25 },
      low: dull(day.low, SLATE, 0.82, 0.92), high: dull(day.high, SLATE, 0.8, 1.12), glow: dull(day.glow, SLATE, 0.8, 0.92), clouds: dull(day.clouds, SLATE, 0.85, 0.66),
      haze: [Math.min(70, day.haze[0]), Math.min(1150, day.haze[1]), 0.97],
      // lights are on all day
      lamps: Math.max(day.lamps, 0.2), windows: Math.max(day.windows, 0.2),
      people: day.people * 0.6,
    };
  }
  if (kind === 'fog') {
    const here = fogAt(y);
    return {
      ...day, mist: FOG.thick, direct: day.direct * mix(1, 0.25, here), shine: day.shine * mix(1, 0.5, here),
      low: dull(day.low, MILK, 0.75, 1.02), glow: dull(day.glow, MILK, 0.5, 1),
      shade: { rgb: dull(day.shade.rgb, MILK, 0.45 * here, 1.05), k: day.shade.k * mix(1, 1.08, here) }, floor: { rgb: dull(day.floor.rgb, MILK, 0.45 * here, 1.05), k: day.floor.k * mix(1, 1.05, here) },
      lamps: Math.max(day.lamps, 0.25 * here), windows: Math.max(day.windows, 0.15 * here),
      people: day.people * mix(1, 0.8, here),
    };
  }
  return day;
}
