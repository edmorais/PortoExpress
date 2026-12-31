/**
 * The course of a day, from hour to hour: where the sun and the moon stand, the colours of the light and the sky, and how
 * busy the city is. Everything here is numbers between a few fixed hours. light.ts turns them into light.
 */
export const TIMES = ['morning', 'noon', 'dusk', 'night'] as const;
export type Time = (typeof TIMES)[number];
/** When each of them is at its clearest. */
export const HOUR: Record<Time, number> = { morning: 8, noon: 13, dusk: 19, night: 21 };
/** A shift begins and ends at these hours, whatever its length in minutes. */
export const WORK = [8, 21] as const;

export type RGB = [number, number, number];
type Tint = [colour: string, strength: number];
interface Palette {
  hour: number;
  /** Light on surfaces: in the sun or the moon, in the shade on walls, and in the shade on the ground. */
  light: Tint; shade: Tint; floor: Tint;
  /** The sky at the horizon, which is also the haze, higher up, and around the sun. */
  low: string; high: string; glow: string; disc: string;
  clouds: string;
  /** Haze: begins at, complete at (metres), and how much of it there is at most. */
  haze: [number, number, number];
}
/** Like a comic book: flat tones and strong colours. */
const PALETTES: Palette[] = [
  { hour: 5, light: ['#90acff', 0.5], shade: ['#6478d0', 0.38], floor: ['#667cd6', 0.68], low: '#36509c', high: '#111a4a', glow: '#5872c0', disc: '#fff7cf', clouds: '#3b55a0', haze: [250, 1900, 0.85] },
  { hour: 6.4, light: ['#ffbe9c', 1.2], shade: ['#8c90dc', 0.68], floor: ['#8a92de', 0.78], low: '#ffc2a6', high: '#5480cc', glow: '#ffe2b4', disc: '#fff3cc', clouds: '#ffb4ae', haze: [250, 2000, 0.9] },
  { hour: 8, light: ['#ffe9b8', 1.25], shade: ['#a0a8e8', 0.8], floor: ['#9ca4e4', 0.86], low: '#ffe3b0', high: '#58b4ee', glow: '#fff3c0', disc: '#fffdf0', clouds: '#ffffff', haze: [250, 2100, 0.9] },
  { hour: 10.5, light: ['#fff8e2', 1.25], shade: ['#a0b2ee', 0.84], floor: ['#9fb0ec', 0.9], low: '#cfe9ee', high: '#38a0ec', glow: '#ecf6ec', disc: '#fffad4', clouds: '#ffffff', haze: [290, 2200, 0.86] },
  { hour: 13, light: ['#fffbee', 1.25], shade: ['#a0b4f0', 0.84], floor: ['#a0b2ee', 0.9], low: '#bfe8f7', high: '#2f97ea', glow: '#e4f7f7', disc: '#fff9c8', clouds: '#ffffff', haze: [300, 2200, 0.85] },
  { hour: 16.5, light: ['#fff0c8', 1.3], shade: ['#a0acec', 0.8], floor: ['#9eaaea', 0.87], low: '#e2ebdc', high: '#3f94e2', glow: '#fff2c8', disc: '#fff8c4', clouds: '#fffaf0', haze: [285, 2150, 0.87] },
  { hour: 19, light: ['#ffab66', 1.45], shade: ['#9a7cd4', 0.68], floor: ['#9278d2', 0.76], low: '#ffb070', high: '#5a62b8', glow: '#ffe08a', disc: '#fff3b0', clouds: '#ff8f80', haze: [250, 2000, 0.9] },
  { hour: 20, light: ['#c08cc0', 0.8], shade: ['#8a80d8', 0.6], floor: ['#8680da', 0.76], low: '#d87c92', high: '#2c3684', glow: '#f09a90', disc: '#fff3c0', clouds: '#8a5c9c', haze: [250, 1950, 0.88] },
  { hour: 21, light: ['#90acff', 0.5], shade: ['#6478d0', 0.38], floor: ['#667cd6', 0.68], low: '#36509c', high: '#111a4a', glow: '#5872c0', disc: '#fff7cf', clouds: '#3b55a0', haze: [250, 1900, 0.85] },
];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** An hour from 0 to 24. */
export const onClock = (hour: number) => ((hour % 24) + 24) % 24;

/** Values at some hours, in order, with straight lines between them, also across midnight. */
export type Track = [hour: number, value: number][];
export function along(track: Track, hour: number): number {
  const h = onClock(hour), n = track.length, i = track.findIndex(([t]) => t > h), [t1, v1] = track[i < 0 ? 0 : i], [t0, v0] = track[(i < 0 ? n : i || n) - 1];
  const long = onClock(t1 - t0) || 24;
  return mix(v0, v1, onClock(h - t0) / long);
}
/** The same with a smooth curve, for hours between the first and the last. */
function curve(track: Track, hour: number): number {
  const n = track.length, i = clamp(track.findIndex(([t]) => t > hour) < 0 ? n - 2 : track.findIndex(([t]) => t > hour) - 1, 0, n - 2);
  const [t0, v0] = track[i], [t1, v1] = track[i + 1], long = t1 - t0, k = clamp((hour - t0) / long, 0, 1);
  const slope = (j: number) => { const [a, b] = [track[Math.max(0, j - 1)], track[Math.min(n - 1, j + 1)]]; return (b[1] - a[1]) / (b[0] - a[0]); };
  const k2 = k * k, k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * v0 + (k3 - 2 * k2 + k) * long * slope(i) + (3 * k2 - 2 * k3) * v1 + (k3 - k2) * long * slope(i + 1);
}

/** Between these hours, the moon gives the light. Around them nothing throws a shadow, so nobody sees the change. */
const SUNSET = 20, SUNRISE = 6.05;
// degrees from north, clockwise, and above the horizon
const SUN_AZ: Track = [[6.05, 82], [8, 105], [13, 205], [19, 282], [20, 294]], SUN_UP: Track = [[6.05, -3], [8, 27], [13, 56], [19, 15], [20, -6]];
const MOON_AZ: Track = [[20, 118], [21, 130], [25, 172], [30.05, 232]], MOON_UP: Track = [[20, 36], [21, 48], [25, 57], [30.05, 28]];
/** How much of the light comes straight from the sun or the moon. */
const DIRECT: Track = [[5.2, 1], [5.9, 0], [6.2, 0], [7.2, 1], [19.15, 1], [19.9, 0], [20.1, 0], [21, 1]];
/** How clearly the sun or the moon can be seen, and the rings around them. */
const DISC: Track = [[5.2, 1], [5.95, 0], [6.15, 0], [6.4, 1], [19.7, 1], [19.98, 0], [20.15, 0], [20.9, 1]];
const STARS: Track = [[4.8, 1], [5.9, 0], [19.8, 0], [21, 1]];
/** Street lamps come on in the evening, and windows one by one. */
const LAMPS: Track = [[5.9, 1], [6.7, 0], [18.2, 0], [18.7, 0.5], [19, 0.5], [20.2, 1]];
const WINDOWS: Track = [[1, 0.14], [4.5, 0.06], [6.4, 0.22], [7.6, 0], [17.8, 0], [19, 0.25], [21, 0.42], [22.5, 0.4]];
/** Light in rooms and shops against the day outside. */
const DARK: Track = [[5.6, 1], [7, 0], [18.2, 0], [20.2, 1]];
/** People on the pavements and cars on the streets. */
const PEOPLE: Track = [[2, 0.12], [5, 0.08], [8, 0.75], [10.5, 1], [19, 1], [21, 0.4], [23, 0.28]];
const CARS: Track = [[2, 0.3], [5, 0.3], [7.5, 1], [10, 0.9], [16, 0.9], [18, 1], [19, 1], [21, 0.7], [23, 0.5]];

/** The lowest the light can come from. The sun one sees sinks further, but shadows would become endless. */
const LOWEST = 11;

export interface Day {
  hour: number;
  /** Towards the light, and towards the sun or the moon in the sky: x east, y up, z south. */
  from: RGB; disc: RGB;
  /** How bright and which colour surfaces are, in the light and in the shade: screen colour times strength. */
  light: { rgb: RGB; k: number }; shade: { rgb: RGB; k: number }; floor: { rgb: RGB; k: number };
  /** 0 when nothing throws a shadow. */
  direct: number; shine: number;
  low: RGB; high: RGB; glow: RGB; face: RGB; clouds: RGB;
  haze: RGB;
  stars: number; lamps: number; windows: number; dark: number;
  people: number; cars: number;
  /** The weather, see weather.ts: wet streets and a covered sky, from 0 to 1, and how thick fog is at the height of the river. */
  wet: number; cover: number; mist: number;
  /** How much of each time of day there is. Together 1. */
  mix: Record<Time, number>;
}

const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
const between = (a: RGB, b: RGB, k: number) => a.map((v, i) => mix(v, b[i], k)) as RGB;
const COLOURS = PALETTES.map((p) => ({ ...p, light: rgb(p.light[0]), shade: rgb(p.shade[0]), floor: rgb(p.floor[0]), k: [p.light[1], p.shade[1], p.floor[1]], low: rgb(p.low), high: rgb(p.high), glow: rgb(p.glow), disc: rgb(p.disc), clouds: rgb(p.clouds) }));
const towards = (azimuth: number, up: number): RGB => { const a = (azimuth * Math.PI) / 180, u = (up * Math.PI) / 180; return [Math.cos(u) * Math.sin(a), Math.sin(u), -Math.cos(u) * Math.cos(a)]; };
/** How clearly each time of day is there. Between them, one fades into the next. */
const MIX: Record<Time, Track> = {
  morning: [[5.5, 0], [6.8, 1], [8.5, 1], [11, 0]], noon: [[8.5, 0], [11, 1], [15.5, 1], [18.5, 0]],
  dusk: [[15.5, 0], [18.5, 1], [19.5, 1], [21, 0]], night: [[5.5, 1], [6.8, 0], [19.5, 0], [21, 1]],
};

/** Where the light comes from at an hour, and where the sun or the moon is in the sky. */
export function sunAt(hour: number): Pick<Day, 'from' | 'disc'> {
  const h = onClock(hour), moon = h >= SUNSET || h < SUNRISE, late = moon && h < SUNRISE ? h + 24 : h;
  const az = curve(moon ? MOON_AZ : SUN_AZ, late), up = curve(moon ? MOON_UP : SUN_UP, late);
  return { disc: towards(az, up), from: towards(az, Math.max(LOWEST, up)) };
}

export function dayAt(hour: number): Day {
  const h = onClock(hour), n = COLOURS.length, i = COLOURS.findIndex((p) => p.hour > h), b = COLOURS[i < 0 ? 0 : i], a = COLOURS[(i < 0 ? n : i || n) - 1], k = onClock(h - a.hour) / (onClock(b.hour - a.hour) || 24);
  const tint = (name: 'light' | 'shade' | 'floor', j: number) => ({ rgb: between(a[name], b[name], k), k: mix(a.k[j], b.k[j], k) });
  return {
    hour: h, ...sunAt(h),
    light: tint('light', 0), shade: tint('shade', 1), floor: tint('floor', 2),
    direct: along(DIRECT, h), shine: along(DISC, h),
    low: between(a.low, b.low, k), high: between(a.high, b.high, k), glow: between(a.glow, b.glow, k), face: between(a.disc, b.disc, k), clouds: between(a.clouds, b.clouds, k),
    haze: between(a.haze, b.haze, k),
    stars: along(STARS, h), lamps: along(LAMPS, h), windows: along(WINDOWS, h), dark: along(DARK, h),
    people: along(PEOPLE, h), cars: along(CARS, h), wet: 0, cover: 0, mist: 0,
    mix: Object.fromEntries(TIMES.map((t) => [t, along(MIX[t], h)])) as Record<Time, number>,
  };
}

/** The hour in a shift that has some seconds left. It goes on at the same pace in overtime. */
export const workingHour = (left: number, length: number) => WORK[0] + (WORK[1] - WORK[0]) * (1 - left / length);
/** Hours that pass in a second of driving around: as in a shift, but a night does not last as long. */
export const pace = (hour: number, length: number) => ((WORK[1] - WORK[0]) / length) * (1 + 1.5 * along([[4.5, 1], [6, 0], [21.5, 0], [23, 1]], hour));

/** Reads an hour from the address of the page: dusk, 7 or 18:45. */
export function readHour(words: string | null): number | null {
  if (!words) return null;
  const named = TIMES.find((t) => t === words), clock = /^(\d{1,2})(?::([0-5]\d))?$/.exec(words);
  return named ? HOUR[named] : clock && Number(clock[1]) < 24 ? Number(clock[1]) + Number(clock[2] ?? 0) / 60 : null;
}
