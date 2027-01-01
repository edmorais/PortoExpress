/**
 * Every sound of the game, worked out from noise, waves and filters when the game starts. No recordings, so nothing to
 * download or to license. Loops have no seam: they are filtered twice, round and round, and everything in them repeats.
 */
import { seeded } from '../game/shift.ts';

export interface Sample { rate: number; channels: Float32Array[] }
export const RATE = 32000, TAU = Math.PI * 2;
const SLOW = 16000;

// ---------------------------------------------------------------- tools
type Filter = (x: number) => number;
/** The usual second-order filters. band has a gain of 1 in the middle. */
export function filter(kind: 'low' | 'high' | 'band', hz: number, q = 0.7, rate = RATE): Filter {
  const w = (TAU * Math.min(hz, rate * 0.47)) / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const mid = kind === 'low' ? (1 - c) / 2 : (1 + c) / 2;
  const b0 = (kind === 'band' ? al : mid) / a0, b1 = (kind === 'band' ? 0 : kind === 'low' ? 1 - c : -(1 + c)) / a0, b2 = (kind === 'band' ? -al : mid) / a0, a1 = (-2 * c) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
function noise(n: number, seed: number) { const r = seeded(seed), out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = r() * 2 - 1; return out; }
/** Runs twice over a loop, so that the filters are already swinging where it starts again. */
function round(n: number, make: (i: number) => number) { const out = new Float32Array(n); for (let i = 0; i < n; i++) make(i); for (let i = 0; i < n; i++) out[i] = make(i); return out; }
/** Makes a sound as loud as this on average (loops), or at its loudest moment (single sounds). */
function level(s: Float32Array, rms: number) { let e = 0; for (const v of s) e += v * v; const k = rms / Math.sqrt(e / s.length || 1); for (let i = 0; i < s.length; i++) s[i] *= k; return s; }
function peak(s: Float32Array, top: number) { let m = 1e-9; for (const v of s) m = Math.max(m, Math.abs(v)); for (let i = 0; i < s.length; i++) s[i] *= top / m; return s; }
/** Lets the last moments fade, so that nothing ends with a click. */
function fade(s: Float32Array, seconds = 0.03, rate = RATE) { const n = Math.min(s.length, Math.round(seconds * rate)); for (let i = 0; i < n; i++) s[s.length - 1 - i] *= i / n; return s; }
const mono = (s: Float32Array, rate = RATE): Sample => ({ rate, channels: [s] });
/** Something struck that rings: one tone that dies away. */
function ring(out: Float32Array, at: number, hz: number, decay: number, gain: number, rate = RATE) {
  const i0 = Math.round(at * rate), n = Math.min(out.length - i0, Math.round(decay * 7 * rate)), w = (TAU * hz) / rate, k = Math.exp(-1 / (decay * rate));
  for (let i = 0, a = gain; i < n; i++, a *= k) out[i0 + i] += a * Math.min(1, i / 12) * Math.sin(w * i);
}
/** A burst of noise that dies away. */
function burst(out: Float32Array, at: number, decay: number, gain: number, seed: number, ...filters: Filter[]) {
  const i0 = Math.round(at * RATE), n = Math.min(out.length - i0, Math.round(decay * 7 * RATE)), r = seeded(seed), k = Math.exp(-1 / (decay * RATE));
  for (let i = 0, a = gain; i < n; i++, a *= k) { let v = (r() * 2 - 1) * a * Math.min(1, i / 16); for (const f of filters) v = f(v); out[i0 + i] += v; }
}
/** A dull blow: a deep tone that sinks. */
function blow(out: Float32Array, at: number, from: number, to: number, decay: number, gain: number) {
  const i0 = Math.round(at * RATE), n = Math.min(out.length - i0, Math.round(decay * 7 * RATE));
  for (let i = 0, p = 0; i < n; i++) { const t = i / RATE; p += (TAU * (to + (from - to) * Math.exp(-t / 0.035))) / RATE; out[i0 + i] += gain * Math.exp(-t / decay) * Math.min(1, i / 30) * Math.sin(p); }
}

// ---------------------------------------------------------------- engines
/** Revolutions per minute at which the engine is worked out. In between, the nearest two play faster or slower. */
export const BANDS = [900, 1550, 2600, 4000, 5900];
/** The four cylinders are never quite the same. That gives an old engine its burble. */
const CYLINDERS = [{ power: 1.06, late: 0 }, { power: 0.76, late: 0.04 }, { power: 1.14, late: -0.025 }, { power: 0.88, late: 0.02 }];

/** A loop of whole engine cycles: two turns, in which every cylinder fires once. load: 0 rolling, 1 pulling hard. */
export function engine(rpm: number, load: number, diesel = false): Float32Array {
  const cycles = Math.max(5, Math.round((1.15 * rpm) / 120)), n = Math.round((cycles * 120 * RATE) / rpm), random = seeded(rpm * 3 + load * 17 + (diesel ? 1 : 0));
  const push = new Float32Array(n), air = new Float32Array(n), tick = new Float32Array(n), every = n / (cycles * 4);
  const rise = 0.0006 * RATE, fall = (0.0021 + 0.0016 * (1 - load)) * RATE, long = Math.round(fall * 6);
  for (let k = 0; k < cycles * 4; k++) {
    const c = CYLINDERS[k % 4], at = Math.round((k + c.late) * every) + n, strong = c.power * (1 + (random() - 0.5) * (0.26 - 0.16 * load));
    for (let i = 0; i < long; i++) {
      const v = strong * ((1 - Math.exp(-i / rise)) * Math.exp(-i / fall) - 0.3 * Math.exp(-(((i - fall * 3) / fall) ** 2)));
      push[(at + i) % n] += v;
      air[(at + i) % n] += Math.max(0, v) * (random() * 2 - 1);
    }
    // valves, and in a diesel the hard knock of the fuel burning
    for (const [when, g, d] of [[0.3, 0.25, 0.0007], [0.75, 0.2, 0.0007], ...(diesel ? [[0.04, 1.5 - 0.5 * load, 0.0011]] : [])]) for (let i = 0; i < 160; i++) tick[(at + Math.round(when * every) + i) % n] += g * (random() * 2 - 1) * Math.exp(-i / (d * RATE));
  }
  // what leaves the exhaust is not the pressure but its sudden changes, coloured by the pipe, the silencer and the body
  const deep = filter('low', 190, 0.7), pipe = filter('band', 128, 1.6), box = filter('band', 285, 2), bark = filter('band', 540, 2.2), rasp = filter('band', 1050, 1.8), hiss = filter('band', 2100, 0.7), click = filter('band', diesel ? 1900 : 3200, 1), dull = filter('low', 1100 + 3400 * load), clean = filter('high', 45);
  const drive = 0.9 + 1.1 * load, edge = RATE / (TAU * 260);
  let before = 0;
  const out = level(round(n, (i) => {
    const x = push[i], d = (x - before) * edge;
    before = x;
    return 0.28 * deep(x) + 0.32 * pipe(x) + 0.85 * box(d) + (0.55 + 0.45 * load) * bark(d) + (0.22 + 0.5 * load) * rasp(d) + (0.12 + 0.3 * load) * hiss(air[i]);
  }), 0.5);
  return level(round(n, (i) => clean(dull(Math.tanh(drive * out[i]))) + (diesel ? 0.2 : 0.05) * click(tick[i])), 0.2);
}

// ---------------------------------------------------------------- tyres, wind and crashes
/** Rubber that slides: a wavering tone and its overtones, with some breath. */
function squeal(): Float32Array {
  const n = RATE * 2, r = noise(n, 5), wobble = filter('low', 14, 0.7), quick = filter('low', 60, 0.7), sway = level(round(n, (i) => wobble(r[i])), 1), shake = level(round(n, (i) => quick(r[(i * 7) % n])), 1);
  const hz = Float32Array.from({ length: n }, (_, i) => 830 * (1 + 0.045 * sway[i] + 0.02 * shake[i]));
  const sum = hz.reduce((a, b) => a + b, 0) / RATE, fit = Math.round(sum) / sum; // a whole number of waves
  const breath = filter('band', 1700, 1.2), tone = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i++) { p += (TAU * hz[i] * fit) / RATE; tone[i] = (Math.sin(p) + 0.55 * Math.sin(2 * p + 0.6) + 0.4 * Math.sin(3 * p + 1.1) + 0.15 * Math.sin(5 * p)) * (0.75 + 0.2 * shake[i]); }
  return level(round(n, (i) => Math.tanh(1.3 * tone[i]) + 0.8 * breath(r[i])), 0.2);
}
function hum(seconds: number, seed: number, rms: number, filters: Filter[], swell: (t: number) => number = () => 1, rate = RATE) {
  const n = Math.round(seconds * rate), r = noise(n, seed);
  return level(round(n, (i) => { let v = r[i]; for (const f of filters) v = f(v); return v * swell(i / n); }), rms);
}
/** Slow changes that repeat with the loop. */
const waver = (depth: number, ...turns: number[]) => (t: number) => 1 + turns.reduce((s, k, i) => s + (depth / (i + 1)) * Math.sin(TAU * (k * t + i * 0.31)), 0);
/** Steel wheels on rails, and the hum of the motors. */
function rails(): Float32Array {
  const n = RATE * 2, r = noise(n, 14), low = filter('band', 340, 1), high = filter('band', 1150, 3), swell = waver(0.18, 2, 5);
  return level(round(n, (i) => { const t = i / RATE; return (1.3 * low(r[i]) + 0.7 * high(r[i])) * swell(i / n) + 0.16 * Math.sin(TAU * 118 * t) + 0.1 * Math.sin(TAU * 236.5 * t) + 0.05 * Math.sin(TAU * 591 * t); }), 0.2);
}
/** Off the road: grit, and many small bumps. */
function rough(): Float32Array {
  const n = RATE * 2, random = seeded(8), knocks = new Float32Array(n), r = noise(n, 9);
  for (let k = 0; k < 70; k++) { const at = Math.floor(random() * n), g = 0.4 + random(); for (let i = 0; i < 900; i++) knocks[(at + i) % n] += g * Math.exp(-i / 260) * Math.sin(i * 0.016 * (0.8 + 0.4 * g)); }
  const grit = filter('band', 1300, 0.6), low = filter('low', 320), uneven = filter('low', 9), patches = level(round(n, (i) => uneven(r[(i * 5) % n])), 1);
  return level(round(n, (i) => low(knocks[i]) * 1.3 + 0.9 * grit(r[i]) * Math.max(0.15, 0.6 + 0.35 * patches[i])), 0.2);
}
function scrape(): Float32Array {
  const n = Math.round(RATE * 1.5), r = noise(n, 11), jolt = filter('low', 45), jolts = level(round(n, (i) => jolt(r[(i * 3) % n])), 1), a = filter('band', 640, 4), b = filter('band', 1450, 6), c = filter('band', 2700, 5), d = filter('band', 300, 1);
  return level(round(n, (i) => { const x = r[i] * (0.5 + 0.5 * Math.abs(jolts[i])); return 1.6 * a(x) + 1.5 * b(x) + 0.9 * c(x) + d(x); }), 0.2);
}
/** Sheet metal: many tones that do not fit together, and die quickly. */
function crunch(hard: number, seed: number): Float32Array {
  const out = new Float32Array(Math.round(RATE * (0.5 + 0.7 * hard))), r = seeded(seed);
  blow(out, 0, 170, 62, 0.05 + 0.03 * hard, 0.75);
  burst(out, 0, 0.02, 1.5, seed, filter('low', 3200));
  burst(out, 0.008, 0.05 + 0.06 * hard, 1.5, seed + 50, filter('band', 780, 0.6), filter('high', 220));
  for (let k = 0; k < 7 + 12 * hard; k++) {
    const at = r() ** 1.6 * (0.09 + 0.22 * hard), hz = 170 * 2 ** (r() * 3.6);
    burst(out, at, 0.012 + 0.03 * r(), (0.5 + 0.5 * r()) * (1 - at), seed + k, filter('band', hz * 1.6, 1.4));
    ring(out, at, hz, 0.02 + (0.1 * r()) / (hz / 400), 0.13 + 0.16 * r());
  }
  if (hard > 0.5) for (let k = 0; k < 26; k++) ring(out, 0.05 + 0.55 * r() ** 1.5, 2600 + 5200 * r(), 0.012 + 0.03 * r(), 0.05 + 0.07 * r()); // glass
  return fade(peak(out.map((v) => Math.tanh(1.4 * v)), 0.9), 0.08);
}
function thud(): Float32Array {
  const out = new Float32Array(Math.round(RATE * 0.45));
  blow(out, 0, 150, 70, 0.045, 0.7); burst(out, 0, 0.022, 1.4, 21, filter('low', 1400)); burst(out, 0.012, 0.035, 0.9, 22, filter('band', 430, 1.2));
  return fade(peak(out, 0.9));
}
/** A hollow iron post. Its tones are those of a bar that is held at one end. */
function clang(): Float32Array {
  const out = new Float32Array(Math.round(RATE * 1.9));
  blow(out, 0, 160, 75, 0.045, 0.7); burst(out, 0, 0.012, 1.2, 31, filter('low', 4200));
  for (const [hz, d, g] of [[196, 0.5, 0.42], [203, 0.42, 0.3], [548, 0.4, 0.4], [1071, 0.28, 0.32], [1085, 0.24, 0.2], [1768, 0.17, 0.22], [2640, 0.1, 0.14], [3690, 0.06, 0.09]]) ring(out, 0, hz, d, g);
  return fade(peak(out, 0.9), 0.2);
}
/** Chairs and a table that tumble over each other, with a few cups. */
function clatter(): Float32Array {
  const out = new Float32Array(Math.round(RATE * 1.1)), r = seeded(77);
  blow(out, 0, 190, 95, 0.03, 0.4);
  for (let k = 0; k < 15; k++) { // wood and thin metal legs
    const at = 0.62 * r() ** 1.5, loud = 0.95 * (1 - at) * (0.55 + 0.45 * r()), hz = 330 * 2 ** (r() * 1.7);
    burst(out, at, 0.007 + 0.008 * r(), loud, 200 + k, filter('band', hz * 1.5, 1.1));
    ring(out, at, hz, 0.022 + 0.02 * r(), loud * 0.38); ring(out, at, hz * 2.76, 0.012 + 0.014 * r(), loud * 0.22);
  }
  for (let k = 0; k < 8; k++) { const at = 0.07 + 0.6 * r(), hz = 2700 + 2600 * r(); ring(out, at, hz, 0.035 + 0.03 * r(), 0.12 + 0.08 * r()); ring(out, at, hz * 1.52, 0.02, 0.07); } // cups
  return fade(peak(out.map((v) => Math.tanh(1.2 * v)), 0.88), 0.12);
}
/** Two notes at once, as most cars have. Loops for as long as somebody presses it. */
function horn(low: number, high: number): Float32Array {
  const n = RATE, a = Math.round(low), b = Math.round(high), warm = filter('low', 2600), nose = filter('band', 1250, 1.2);
  const reed = (hz: number, i: number) => { let v = 0; for (let k = 1; k * hz < 6500; k++) v += Math.sin((TAU * hz * k * i) / n + k * k * 0.7) / k ** 0.8; return v; };
  return level(round(n, (i) => { const v = Math.tanh(0.9 * (reed(a, i) + 0.9 * reed(b, i))); return warm(v) + 0.9 * nose(v); }), 0.2);
}

// ---------------------------------------------------------------- the city
/** Waves that break and run back, wide from left to right. */
function sea(): Sample {
  const seconds = 14, n = SLOW * seconds;
  const channels = [0, 1].map((side) => {
    const r = noise(n, 41 + side), rumble = filter('low', 240, 0.7, SLOW), far = filter('band', 600, 0.5, SLOW);
    let a = 0, b = 0;
    return round(n, (i) => {
      const t = i / SLOW;
      let crash = 0, wash = 0;
      for (const [at, big] of [[0.5, 1], [5.3, 0.7], [9.4, 0.88]]) {
        const s = (t - at - side * 0.25 + seconds * 2) % seconds;
        crash += big * Math.min(1, s / 1.3) ** 2 * Math.exp(-Math.max(0, s - 1.3) / 0.9);
        wash += big * Math.min(1, s / 2) ** 2 * Math.exp(-Math.max(0, s - 2) / 1.9);
      }
      const open = 0.08 + 0.5 * Math.min(1, crash) + 0.16 * wash; // the more foam, the brighter
      a += open * (r[i] - a); b += open * (a - b);
      return b * (0.22 + 1.1 * crash + 0.7 * wash) + (0.5 + 1.6 * crash) * rumble(r[i]) + 0.25 * far(r[i]);
    });
  });
  for (const c of channels) level(c, 0.15);
  return { rate: SLOW, channels };
}
// ---------------------------------------------------------------- people
/** The three strongest bands of the vowels, for a man. */
const VOWELS = { a: [730, 1090, 2440], e: [530, 1840, 2480], i: [280, 2250, 3010], o: [560, 840, 2410], u: [310, 870, 2240] };
type Vowel = keyof typeof VOWELS;
/** Somebody says a syllable, from one vowel to the next. hz: pitch at the start, in the middle and at the end. small: a shorter throat than a man's. Goes round at the end of out. */
function say(out: Float32Array, at: number, long: number, hz: [number, number, number], from: Vowel, to: Vowel, small: number, gain: number, loud: number, rate: number) {
  const n = Math.round(long * rate), i0 = Math.round(at * rate), most = Math.min(rate * 0.45, 5200), pitch = Math.max(...hz), k1 = Math.floor(most / pitch), amps = new Float32Array(k1 + 1);
  for (let i = 0, p = 0; i < n; i++) {
    const t = i / n, h = t < 0.5 ? hz[0] + (hz[1] - hz[0]) * t * 2 : hz[1] + (hz[2] - hz[1]) * (t * 2 - 1);
    p += (TAU * h * (1 + 0.006 * Math.sin(i * 0.0011))) / rate;
    if (i % 64 === 0) {
      const turn = Math.max(0, Math.min(1, (t - 0.25) / 0.4));
      for (let k = 1; k <= k1; k++) {
        let a = 0;
        for (let f = 0; f < 3; f++) a += [1, 0.62, 0.3][f] / (1 + ((k * h - (VOWELS[from][f] + (VOWELS[to][f] - VOWELS[from][f]) * turn) * small) / [85, 105, 170][f]) ** 2);
        amps[k] = (a + 0.015) / k ** (0.9 - 0.6 * loud); // the louder, the brighter
      }
    }
    let v = 0;
    for (let k = 1; k <= k1; k++) v += amps[k] * Math.sin(k * p);
    out[(i0 + i) % out.length] += gain * v * Math.min(1, i / (0.018 * rate)) * Math.min(1, (n - i) / (0.35 * n)) ** 1.3;
  }
}
/** Many people talk at once. Nobody can be understood. */
function crowd(): Sample {
  const seconds = 7, n = SLOW * seconds, list = Object.keys(VOWELS) as Vowel[], random = seeded(91);
  return { rate: SLOW, channels: [0, 1].map((side) => {
    const out = new Float32Array(n);
    for (let who = 0; who < 6; who++) {
      const woman = (who + side) % 2 === 1, base = (woman ? 195 : 112) * (0.9 + 0.25 * random()), near = 0.35 + 0.65 * random();
      for (let t = seconds * random(), end = t + seconds; t < end - 0.4;) {
        const words = 4 + Math.floor(random() * 9);
        for (let k = 0; k < words && t < end - 0.3; k++) {
          const long = 0.09 + 0.13 * random(), h = base * (1.12 - (0.22 * k) / words + 0.12 * random());
          say(out, t % seconds, long, [h, h * 1.04, h * 0.95], list[Math.floor(random() * 5)], list[Math.floor(random() * 5)], woman ? 1.16 : 1, near * (0.6 + 0.4 * random()), 0.15, SLOW);
          t += long * (0.95 + 0.35 * random());
        }
        t += 0.25 + 1.3 * random();
      }
    }
    const soft = filter('low', 1900, 0.6, SLOW), clean = filter('high', 120, 0.7, SLOW);
    return level(round(n, (i) => clean(soft(out[i]))), 0.12);
  }) };
}
/** A short cry of somebody who jumps aside. */
function cry(hz: [number, number, number], from: Vowel, to: Vowel, small: number, long: number): Float32Array {
  const out = new Float32Array(Math.round((long + 0.05) * RATE)), clean = filter('high', 160);
  say(out, 0.004, long, hz, from, to, small, 1, 0.8, RATE);
  return fade(peak(out.map((v) => Math.tanh(1.6 * clean(v))), 0.8), 0.05);
}
/** A shoe on stone. */
function step(seed: number): Float32Array {
  const out = new Float32Array(Math.round(RATE * 0.16));
  blow(out, 0.002, 150, 90, 0.012, 0.5); burst(out, 0.002, 0.006, 1.1, seed, filter('band', 1500 + 260 * (seed % 3), 1)); burst(out, 0.035, 0.012, 0.5, seed + 9, filter('band', 2300, 0.8));
  return fade(peak(out, 0.7), 0.05);
}

/** Water against the quay: soft and uneven. */
function river(): Sample {
  const n = SLOW * 9;
  return { rate: SLOW, channels: [0, 1].map((side) => {
    const r = noise(n, 51 + side), random = seeded(53 + side), laps = new Float32Array(n), soft = filter('low', 420, 0.7, SLOW), wet = filter('band', 820, 1.1, SLOW);
    for (let k = 0; k < 26; k++) { const at = Math.floor(random() * n), long = SLOW * (0.15 + 0.35 * random()), g = 0.3 + 0.7 * random(); for (let i = 0; i < long; i++) laps[(at + i) % n] += g * Math.sin((Math.PI * i) / long) ** 2; }
    return level(round(n, (i) => 0.6 * soft(r[i]) + laps[i] * (0.5 * soft(r[i]) + 1.1 * wet(r[i]))), 0.15);
  }) };
}
/** Rain on streets and roofs: an even hiss, and drops that hit something close by. */
function rain(): Sample {
  const n = SLOW * 8;
  return { rate: SLOW, channels: [0, 1].map((side) => {
    const r = noise(n, 71 + side), random = seeded(73 + side), out = new Float32Array(n), body = filter('band', 1500, 0.4, SLOW), top = filter('high', 3200, 0.6, SLOW), low = filter('low', 420, 0.6, SLOW), gusts = waver(0.12, 1, 3, 4 + side);
    for (let k = 0; k < 420; k++) {
      const at = Math.floor(random() * n), hz = 700 + 2300 * random() ** 2, g = 0.1 + 0.55 * random() ** 4, long = Math.round(SLOW * 0.03);
      for (let i = 0; i < long; i++) out[(at + i) % n] += g * (i / long < 0.03 ? i / long / 0.03 : 1) * Math.exp(-i / (SLOW * 0.005)) * Math.sin((TAU * hz * i) / SLOW);
    }
    const hiss = round(n, (i) => (0.8 * body(r[i]) + 0.2 * top(r[i]) + 0.8 * low(r[i])) * gusts(i / n));
    return level(out.map((v, i) => hiss[i] + v), 0.15);
  }) };
}
/** The horn at the mouth of the river, from far away: long and low, with a grunt at the end. */
function foghorn(): Float32Array {
  const long = 3.1, n = Math.round(SLOW * 4.6), out = new Float32Array(n), far = filter('low', 620, 0.7, SLOW), chest = filter('band', 300, 1.1, SLOW);
  for (let i = 0, p = 0; i < n; i++) {
    const t = i / SLOW, end = Math.max(0, t - long), loud = Math.min(1, t / 0.28) * (end ? Math.exp(-end / 0.34) : 1), hz = 116 * (1 - 0.03 * Math.exp(-t / 0.12)) * (t > long - 0.35 ? 0.84 : 1);
    p += (TAU * hz) / SLOW;
    let v = 0;
    for (let k = 1; k < 9; k++) v += Math.sin(p * k + k * k * 0.5) / k ** 0.75;
    v = Math.tanh(0.8 * v) * loud;
    out[i] = far(v) + 0.7 * chest(v);
  }
  // it comes back from the other side
  const back = Math.round(SLOW * 0.42);
  for (let i = n - 1; i >= back; i--) out[i] += 0.3 * out[i - back];
  return fade(peak(out, 0.8), 0.3, SLOW);
}
/** A city that never stops: far-away streets, all at once. */
function city(): Sample {
  return { rate: SLOW, channels: [0, 1].map((side) => {
    const far = filter('band', 700, 0.5, SLOW), n = SLOW * 11, r = noise(n, 61 + side), low = filter('low', 160, 0.6, SLOW), mid = filter('low', 380, 0.5, SLOW), move = waver(0.2, 1, 3, 4 + side), pass = waver(0.5, 2, 5 - side);
    return level(round(n, (i) => (1.5 * low(r[i]) + 0.5 * mid(r[i])) * move(i / n) + 0.09 * far(r[i]) * pass(i / n)), 0.15);
  }) };
}
function crickets(): Sample {
  const n = RATE * 4;
  return { rate: RATE, channels: [0, 1].map((side) => {
    const out = new Float32Array(n);
    // each sings a pitch and a beat of its own
    for (const [hz, beats, g, shift] of [[4310, 9, 1, 0], [4720, 7, 0.6, 0.3], [3980, 11, 0.4, 0.7]].map((c, i) => (i % 2 === side ? c : [c[0] + 45, c[1], c[2] * 0.6, c[3] + 0.02]))) {
      for (let b = 0; b < beats; b++) for (let k = 0; k < 4; k++) {
        const at = Math.round((((b + shift) / beats) * 4 + k * 0.03) * RATE), long = Math.round(0.019 * RATE);
        for (let i = 0; i < long; i++) out[(at + i) % n] += g * Math.sin((Math.PI * i) / long) ** 2 * Math.sin((TAU * hz * i) / RATE);
      }
    }
    return level(out, 0.1);
  }) };
}
/** A tone whose pitch follows points in time (seconds, hertz, loudness), with overtones shaped by a beak. */
function voice(points: [number, number, number][], tones: (hz: number, k: number) => number, most: number, shake = 0): Float32Array {
  const end = points[points.length - 1][0], n = Math.round(end * RATE), out = new Float32Array(n);
  for (let i = 0, p = 0, j = 0; i < n; i++) {
    const t = i / RATE;
    while (t > points[j + 1][0]) j++;
    const [t0, h0, g0] = points[j], [t1, h1, g1] = points[j + 1], s = (t - t0) / (t1 - t0), k = s * s * (3 - 2 * s), hz = h0 + (h1 - h0) * k, g = g0 + (g1 - g0) * k;
    p += (TAU * hz) / RATE;
    let v = 0;
    if (g > 0.001) for (let o = 1; o <= most && o * hz < RATE * 0.45; o++) v += tones(o * hz, o) * Math.sin(o * p);
    out[i] = v * g * (1 - shake + shake * Math.sin(TAU * 41 * t) ** 2);
  }
  return out;
}
/** Herring gulls: a few long, falling cries. */
function gull(seed: number): Float32Array {
  const r = seeded(seed), points: [number, number, number][] = [[0, 700, 0]];
  let t = 0.02;
  for (let k = 0, cries = 2 + Math.floor(r() * 4), high = 1050 + 260 * r(); k < cries; k++) {
    const long = (k ? 0.2 : 0.34) + 0.16 * r(), g = 1 - 0.12 * k;
    points.push([t, high * 0.62, 0], [t + long * 0.22, high, g], [t + long * 0.6, high * 0.93, g * 0.9], [t + long, high * 0.6, 0]);
    t += long + 0.06 + 0.07 * r(); high *= 0.97;
  }
  points.push([t, 600, 0]);
  const beak = (hz: number) => Math.exp(-(((hz - 2100) / 1100) ** 2)) + 0.5 * Math.exp(-(((hz - 3900) / 900) ** 2)) + 0.12;
  return fade(peak(voice(points, beak, 9, 0.3), 0.8));
}
/** Small birds: quick chirps, or the slow whistle of a blackbird. */
function bird(seed: number): Float32Array {
  const r = seeded(seed), slow = seed % 2 === 0, points: [number, number, number][] = [[0, 3000, 0]];
  let t = 0.01;
  for (let k = 0, notes = slow ? 4 + Math.floor(r() * 3) : 3 + Math.floor(r() * 6), base = slow ? 1900 : 3700 + 900 * r(); k < notes; k++) {
    const long = slow ? 0.1 + 0.16 * r() : 0.045 + 0.05 * r(), from = base * (slow ? 2 ** ((Math.floor(r() * 8) - 3) / 12) : 1.18), to = from * (slow ? 0.94 + 0.14 * r() : 0.72 + 0.1 * r()), g = 0.6 + 0.4 * r();
    points.push([t, from, 0], [t + long * 0.25, from, g], [t + long * 0.75, to, g * 0.8], [t + long, to, 0]);
    t += long + (slow ? 0.03 + 0.06 * r() : 0.04 + 0.08 * r());
  }
  points.push([t, 3000, 0]);
  return fade(peak(voice(points, (_, k) => 0.14 ** (k - 1), 3), 0.8));
}
/** Pigeons fly up: their wings clap, first hard and close together, then further away. */
function wings(seed: number): Float32Array {
  const out = new Float32Array(Math.round(RATE * 1.5)), r = seeded(seed);
  for (let who = 0; who < 4; who++) for (let k = 0, t = 0.12 * r() + 0.02 * who; k < 9 + who; k++, t += 0.075 + 0.022 * r()) {
    const g = (0.5 + 0.5 * r()) * Math.exp(-k * 0.21);
    burst(out, t, 0.011, g, seed * 50 + who * 20 + k, filter('band', 1100 + 500 * r(), 0.8)); burst(out, t + 0.012, 0.02, g * 0.55, seed * 70 + who * 20 + k, filter('high', 2300, 0.6), filter('low', 6500));
  }
  return fade(peak(out, 0.8), 0.3);
}
/** A pigeon coos: a deep rolling tone in three parts. */
function coo(seed: number): Float32Array {
  const r = seeded(seed), hz = 300 + 60 * r();
  return fade(peak(voice([[0, hz, 0], [0.07, hz * 1.05, 0.55], [0.24, hz, 0.5], [0.3, hz * 0.95, 0.08], [0.4, hz * 1.22, 1], [0.78, hz * 1.12, 0.8], [0.88, hz, 0.1], [0.97, hz * 1.02, 0.5], [1.18, hz * 0.92, 0]], (_, k) => 0.16 ** (k - 1), 4, 0.35), 0.7), 0.05);
}
/** What a rooster's beak lets through. */
const crest = (hz: number) => Math.exp(-(((hz - 1450) / 650) ** 2)) + 0.55 * Math.exp(-(((hz - 3100) / 900) ** 2)) + 0.1;
/** Co-co-ri-cóóó. */
function crow(): Float32Array {
  return fade(peak(voice([[0, 430, 0], [0.03, 560, 0.7], [0.13, 530, 0.6], [0.17, 430, 0], [0.21, 520, 0], [0.24, 660, 0.8], [0.33, 620, 0.6], [0.37, 520, 0], [0.41, 640, 0], [0.46, 900, 1], [0.62, 920, 0.95], [0.69, 750, 0.7], [0.75, 840, 0.95], [1.1, 730, 0.8], [1.42, 540, 0.35], [1.62, 420, 0]], crest, 11, 0.28), 0.8), 0.1);
}
/** The same rooster, half asleep. */
const cluck = () => fade(peak(voice([[0, 300, 0], [0.025, 440, 1], [0.09, 330, 0.2], [0.12, 300, 0], [0.24, 310, 0], [0.265, 470, 0.9], [0.36, 330, 0.15], [0.42, 300, 0]], crest, 11, 0.4), 0.7), 0.04);
/** A cake slides on its board. */
function squelch(): Float32Array {
  const out = new Float32Array(Math.round(RATE * 0.5));
  for (const [i, at] of [0, 0.09, 0.2].entries()) { blow(out, at, 210 - 40 * i, 90, 0.05, 0.6); burst(out, at + 0.01, 0.035, 0.7 - 0.15 * i, 141 + i, filter('band', 700 - 150 * i, 1.4), filter('low', 1800)); }
  return fade(peak(out, 0.75), 0.1);
}
/** Somebody has bumped a piano: many strings at once, and none of them the right one. */
function jangle(): Float32Array {
  const out = new Float32Array(Math.round(RATE * 2.2));
  for (const [i, n] of [-26, -21, -20, -14, -9, -8, -3, 4, 5].entries()) for (let k = 1; k < 7; k++) ring(out, 0.012 * i, 440 * 2 ** (n / 12) * k * (1 + 0.0004 * k * k), 0.55 / k ** 0.7, 0.5 / k ** 1.3);
  blow(out, 0, 160, 70, 0.07, 1.2);
  return fade(peak(out, 0.8), 0.5);
}
/** Wine runs up and down in a barrel. */
function slosh(): Float32Array {
  const out = new Float32Array(Math.round(RATE * 0.9));
  blow(out, 0, 130, 80, 0.06, 1);
  for (const [i, at] of [0.03, 0.22, 0.4, 0.55].entries()) {
    const body = filter('band', 520 + 130 * (i % 2), 0.9), wet = filter('low', 1500), line = noise(Math.round(RATE * 0.22), 151 + i), g = 0.9 * 0.72 ** i;
    line.forEach((v, k) => { const s = Math.sin((Math.PI * k) / line.length) ** 2; out[Math.round(at * RATE) + k] += g * s * wet(body(v)); });
    blow(out, at + 0.07, 240 + 60 * i, 420 + 50 * i, 0.03, 0.3 * g);
  }
  return fade(peak(out, 0.75), 0.15);
}
/** A clock strikes, and it is not sure of it: the second time is lower. */
function chime(): Float32Array {
  const out = new Float32Array(Math.round(RATE * 1.9));
  for (const [at, hz, g] of [[0, 392, 1], [0.3, 366, 0.8]]) {
    for (const [k, d, v] of [[1, 0.55, 0.5], [2.02, 0.35, 0.3], [2.98, 0.2, 0.22], [5.43, 0.07, 0.15]]) ring(out, at, hz * k, d, g * v);
    burst(out, at, 0.006, 0.25 * g, 161 + Math.round(at * 10), filter('band', 1900, 1));
  }
  return fade(peak(out, 0.7), 0.5);
}
/** A cloud of bees comes close and goes away again. */
function buzz(): Float32Array {
  const long = 2.6, out = new Float32Array(Math.round(RATE * long)), r = seeded(171), body = filter('band', 620, 0.6);
  for (let who = 0; who < 9; who++) {
    const hz = 185 + 75 * r(), turn = 0.7 + 1.6 * r(), from = TAU * r(), near = 0.35 + 0.65 * r();
    for (let i = 0, p = 0; i < out.length; i++) {
      const t = i / RATE, a = Math.sin(TAU * turn * t + from);
      p += (hz * (1 + 0.07 * a + 0.02 * Math.sin(TAU * 11 * t + from))) / RATE;
      out[i] += near * (0.45 + 0.55 * a * a) * (2 * (p % 1) - 1) * 0.3;
    }
  }
  for (let i = 0; i < out.length; i++) { const t = i / RATE; out[i] = (0.35 * out[i] + body(out[i])) * Math.min(1, t / 0.12) * Math.min(1, (long - t) / 1.3); }
  return fade(peak(out, 0.6), 0.1);
}
/** A bronze bell: its lowest tone lasts longest. */
function bell(hz: number): Float32Array {
  const out = new Float32Array(Math.round(RATE * 6.5));
  for (const [k, d, g] of [[0.5, 2.4, 0.42], [1, 1.7, 0.5], [1.004, 1.5, 0.25], [1.19, 1.1, 0.4], [1.5, 0.7, 0.2], [2, 0.8, 0.5], [2.01, 0.7, 0.2], [2.52, 0.4, 0.2], [2.98, 0.3, 0.2], [4.1, 0.16, 0.16], [5.4, 0.09, 0.1]]) ring(out, 0, hz * k, d, g);
  burst(out, 0, 0.012, 0.35, 71, filter('band', 2400, 1));
  return fade(peak(out, 0.8), 1);
}

// ---------------------------------------------------------------- the Portuguese guitar, for the little music there is
/** One course: two strings, not quite in tune with each other. The string is a delay that slowly loses its brightness. */
function pluck(out: Float32Array, at: number, hz: number, gain: number, seed: number, ringing = 0.997) {
  for (const [bend, late, share] of [[0.9991, 0, 1], [1.0012, 0.006, 0.8]]) {
    const wait = RATE / (hz * bend) - 0.5, whole = Math.floor(wait), part = wait - whole, line = noise(whole + 2, seed), i0 = Math.round((at + late) * RATE);
    const nail = Math.max(1, Math.round(whole * 0.13)), shaped = line.map((v, i) => v - 0.9 * line[(i - nail + line.length) % line.length]); // plucked close to the bridge
    let p = 0, before = 0;
    for (let i = i0; i < out.length; i++) {
      const a = shaped[(p - whole + 2 * shaped.length) % shaped.length], b = shaped[(p - whole - 1 + 2 * shaped.length) % shaped.length], v = a + (b - a) * part;
      shaped[p] = ringing * (0.5 * v + 0.5 * before); before = v;
      p = (p + 1) % shaped.length;
      out[i] += gain * share * v;
    }
  }
}
const NOTE = (n: number) => 440 * 2 ** (n / 12); // half tones from A4
/** Notes as [seconds, half tones from A4, loudness]. */
function phrase(notes: [number, number, number?][], tail: number): Float32Array {
  const out = new Float32Array(Math.round((Math.max(...notes.map((n) => n[0])) + tail) * RATE));
  notes.forEach(([at, n, g = 1], i) => pluck(out, at, NOTE(n), g, 100 + i));
  const wood = filter('band', 420, 1.2), shine = filter('band', 2900, 0.9), clean = filter('high', 130);
  for (let i = 0; i < out.length; i++) { const v = clean(out[i]); out[i] = v + 0.7 * wood(v) + 0.5 * shine(v); }
  for (let i = 0; i < 48; i++) out[i] *= i / 48; // no click at the start
  return fade(peak(out, 0.8), tail * 0.7);
}
/** A quick trembling on one note, as guitarists here like to end. */
const tremble = (at: number, n: number, times: number, g = 0.7): [number, number, number][] => Array.from({ length: times }, (_, i) => [at + i * 0.075, n, g * (0.6 + 0.4 * Math.sin((Math.PI * (i + 1)) / (times + 1)))]);
function coins(): Float32Array {
  const out = new Float32Array(Math.round(RATE * 0.8)), r = seeded(81);
  for (const at of [0, 0.07, 0.115, 0.2]) for (const k of [1, 1.52, 2.31]) ring(out, at, (2700 + 700 * r()) * k * 0.9, 0.05 + 0.05 * r(), 0.3 / k);
  return fade(peak(out, 0.35), 0.2);
}
/** A tile that is tapped: hard and clear. */
function clink(): Float32Array {
  const out = new Float32Array(Math.round(RATE * 0.7));
  for (const [k, decay, gain] of [[1, 0.11, 0.5], [2.71, 0.06, 0.35], [4.18, 0.03, 0.3], [5.93, 0.02, 0.2]]) ring(out, 0, 1180 * k, decay, gain);
  burst(out, 0, 0.004, 0.4, 91, filter('high', 2500));
  return fade(peak(out, 0.5), 0.2);
}
function together(a: Float32Array, b: Float32Array, at: number) { const out = new Float32Array(Math.max(a.length, b.length + Math.round(at * RATE))); out.set(a); b.forEach((v, i) => { out[i + Math.round(at * RATE)] += v; }); return peak(out, 0.8); }

/** Names of the sounds, and how each is made. */
export const RECIPES = {
  ...Object.fromEntries(BANDS.flatMap((rpm, i) => [[`pull${i}`, () => mono(engine(rpm, 1))], [`roll${i}`, () => mono(engine(rpm, 0))]])) as Record<`${'pull' | 'roll'}${0 | 1 | 2 | 3 | 4}`, () => Sample>,
  petrol: () => mono(engine(1900, 0.45)), diesel: () => mono(engine(1700, 0.45, true)),
  squeal: () => mono(squeal()), rough: () => mono(rough()), scrape: () => mono(scrape()), rails: () => mono(rails()),
  tyres: () => mono(hum(2.5, 3, 0.2, [filter('band', 260, 0.5), filter('low', 1500)], waver(0.1, 3, 7))),
  wind: () => mono(hum(3.5, 4, 0.2, [filter('high', 350, 0.6), filter('low', 1500, 0.6)], waver(0.22, 1, 3, 5))),
  thud: () => mono(thud()), bump: () => mono(crunch(0.3, 121)), crash: () => mono(crunch(1, 122)), clang: () => mono(clang()), clatter: () => mono(clatter()),
  horn: () => mono(horn(405, 508)), hornHigh: () => mono(horn(468, 556)), hornLow: () => mono(horn(318, 392)),
  sea, river, city, crickets, rain, foghorn: () => ({ rate: SLOW, channels: [foghorn()] }),
  gull0: () => mono(gull(1)), gull1: () => mono(gull(2)), gull2: () => mono(gull(6)),
  bird0: () => mono(bird(2)), bird1: () => mono(bird(3)), bird2: () => mono(bird(4)), bird3: () => mono(bird(7)),
  wings0: () => mono(wings(1)), wings1: () => mono(wings(2)), coo0: () => mono(coo(1)), coo1: () => mono(coo(4)),
  bell: () => mono(bell(311)),
  rooster: () => mono(crow()), cluck: () => mono(cluck()), squelch: () => mono(squelch()), jangle: () => mono(jangle()),
  slosh: () => mono(slosh()), chime: () => mono(chime()), buzz: () => mono(buzz()),
  // hmm! and uuuiii!
  hmph: () => mono(cry([330, 275, 205], 'e', 'o', 1.17, 0.36)), cheer: () => mono(together(cry([390, 560, 690], 'u', 'i', 1.17, 0.42), cry([690, 820, 560], 'i', 'i', 1.17, 0.4), 0.38)),
  crowd, step0: () => mono(step(301)), step1: () => mono(step(302)), step2: () => mono(step(303)),
  // ei! ui! ah! oi! by men, and higher
  man0: () => mono(cry([190, 265, 170], 'e', 'i', 1, 0.3)), man1: () => mono(cry([170, 290, 200], 'u', 'i', 1, 0.24)), man2: () => mono(cry([230, 250, 150], 'a', 'a', 1, 0.36)), man3: () => mono(cry([180, 240, 160], 'o', 'i', 1, 0.32)),
  woman0: () => mono(cry([330, 460, 300], 'e', 'i', 1.17, 0.28)), woman1: () => mono(cry([310, 540, 390], 'u', 'i', 1.17, 0.22)), woman2: () => mono(cry([480, 560, 330], 'a', 'a', 1.17, 0.4)), woman3: () => mono(cry([350, 430, 290], 'o', 'i', 1.17, 0.3)),
  start: () => mono(phrase([[0, 0], [0.13, 5], [0.26, 9], [0.39, 12], [0.6, 10], [0.73, 9], [0.86, 5], ...tremble(1.05, 12, 9)], 1.3)),
  collected: () => mono(phrase([[0, 5], [0.11, 12]], 0.8)),
  delivered: () => mono(together(phrase([[0, 5], [0.09, 9], [0.18, 12], [0.3, 17]], 1.1), coins(), 0.36)),
  ruined: () => mono(phrase([[0, 8], [0.2, 5], [0.4, 2], [0.7, -4]], 1.2)),
  talk: () => mono(phrase([[0, 17], [0.09, 21]], 0.4)),
  dared: () => mono(phrase([[0, 12, 0.7], [0.06, 17, 0.8], [0.12, 24]], 0.5)), tipLost: () => mono(phrase([[0, 6], [0.13, 0]], 0.6)),
  // a star in one of the quarters
  star: () => mono(phrase([[0, 7], [0.1, 12], [0.2, 16], [0.3, 19], [0.42, 16], [0.52, 24]], 1.1)),
  // a lost tile
  tile: () => mono(together(clink(), phrase([[0, 12], [0.09, 16], [0.18, 19], [0.27, 24], [0.45, 19], [0.54, 24]], 1.2), 0.09)),
  // before a timed run: once for every second, and then off you go
  count: () => mono(phrase([[0, 5]], 0.35)), go: () => mono(phrase([[0, 17], [0.05, 24]], 0.8)),
  late: () => mono(phrase([[0, 8], [0.16, 7], [0.32, 8], [0.48, 7]], 0.8)),
  hurry: () => mono(phrase([[0, 12], [0.14, 12], [0.42, 12], [0.56, 12]], 0.7)),
  over: () => mono(phrase([[0, 0], [0.16, 3], [0.32, 8], [0.48, 7], [0.72, 5], [0.9, 3], [1.08, 2], ...tremble(1.4, 5, 12), [2.4, -7], [2.44, 0], [2.48, 5]], 1.8)),
} satisfies Record<string, () => Sample>;
export type SoundName = keyof typeof RECIPES;
