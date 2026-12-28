/**
 * The music of the title screen and of the garage. Both pieces are made from the sixteen bars of “Life is Change”, a theme by Eduardo Morais.
 * Like all other sounds they are worked out when the game starts (see recipes.ts). They fade out over the last bars and start again.
 */
import { seeded } from '../game/shift.ts';
import { filter, RATE, TAU, type Sample } from './recipes.ts';

/** The theme: in every bar a low note, a high one, and one that lasts for the second half. 60 is the C in the middle of the piano. */
const FOUR = [[60, 71, 67], [62, 65, 71], [60, 69, 65], [62, 67, 71]];
export const THEME = [...FOUR, ...FOUR, ...FOUR, [60, 71, 67], [62, 71, 67], [62, 71, 67], [64, 71, 67]];

/** What lies under the theme: the bass, and three notes in the middle. */
interface Chord { bass: number; mid: number[] }
const C = { bass: 36, mid: [52, 55, 62] }, G7 = { bass: 43, mid: [53, 59, 62] }, F = { bass: 41, mid: [53, 57, 60] }, G = { bass: 43, mid: [50, 55, 59] };
const GD = { bass: 38, mid: [55, 59, 62] }, EM = { bass: 40, mid: [52, 55, 59] }, AM = { bass: 33, mid: [55, 60, 64] };
const CHORDS: Chord[] = [C, G7, F, G, C, G7, F, G, C, G7, F, G, C, GD, GD, EM];

const hz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

// ---------------------------------------------------------------- the instruments
type Instrument = (pitch: number, seconds: number, seed: number) => Float32Array;
const sound = (seconds: number, make: (t: number, i: number) => number) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => make(i / RATE, i));
/** Makes the beginning of every note equally loud, whatever its pitch. Those that swell are measured as a whole. */
function even(s: Float32Array, seconds = 0.25) { let e = 0; const n = Math.min(s.length, Math.round(RATE * seconds)); for (let i = 0; i < n; i++) e += s[i] * s[i]; const k = 0.2 / Math.sqrt(e / n); for (let i = 0; i < s.length; i++) s[i] *= k; return s; }

/** A plucked string: a delay that goes round and slowly loses its brightness. soft: how round the finger is. rings: seconds until it is gone. */
function pluck(out: Float32Array, f: number, seed: number, { soft = 0, near = 0.13, rings = 4, late = 0, loud = 1 }) {
  const wait = RATE / f - 0.5, whole = Math.floor(wait), part = wait - whole, random = seeded(seed), n = whole + 2, keep = Math.exp(-6.9 / (rings * f));
  const raw = Float32Array.from({ length: n }, () => random() * 2 - 1);
  for (let k = 0, low = 0; k < 2 * n; k++) { low += (1 - soft) * (raw[k % n] - low); if (k >= n) raw[k - n] = low; }
  const nail = Math.max(1, Math.round(whole * near)), line = raw.map((v, i) => v - 0.9 * raw[(i - nail + n) % n]);
  for (let i = Math.round(late * RATE), p = 0, before = 0; i < out.length; i++) {
    const a = line[(p + 2) % n], b = line[(p + 1) % n], v = a + (b - a) * part;
    line[p] = keep * 0.5 * (v + before); before = v; p = (p + 1) % n;
    out[i] += loud * v;
  }
}
/** The Portuguese guitar: pairs of steel strings, not quite in tune with each other. The low pairs have one string an octave higher. */
const guitarra: Instrument = (pitch, seconds, seed) => {
  const out = new Float32Array(Math.round(seconds * RATE)), f = hz(pitch), wood = filter('band', 430, 1.1), shine = filter('band', 2900, 0.8), clean = filter('high', 120);
  pluck(out, f * 0.9994, seed, { rings: 10, soft: 0.35 });
  pluck(out, f * (pitch < 64 ? 2 : 1) * 1.0009, seed + 1, { rings: 9, soft: 0.4, late: 0.005, loud: pitch < 64 ? 0.4 : 0.8 });
  return even(out.map((x) => { const v = clean(x); return v + 0.6 * wood(v) + 0.35 * shine(v); }));
};
/** The guitar that goes with it, with softer strings. */
const viola: Instrument = (pitch, seconds, seed) => {
  const out = new Float32Array(Math.round(seconds * RATE)), wood = filter('band', 210, 1), clean = filter('high', 70);
  pluck(out, hz(pitch), seed, { rings: 7, soft: 0.72, near: 0.27 });
  return even(out.map((x) => { const v = clean(x); return v + 0.7 * wood(v); }));
};
const bass: Instrument = (pitch, seconds) => {
  const w = TAU * hz(pitch);
  return even(sound(seconds, (t) => Math.min(1, t / 0.007) * Math.exp(-t / 1.3) * (Math.sin(w * t) + 0.55 * Math.sin(2 * w * t) * Math.exp(-t / 0.7) + 0.28 * Math.sin(3 * w * t) * Math.exp(-t / 0.3) + 0.12 * Math.sin(5 * w * t) * Math.exp(-t / 0.08))));
};
const piano: Instrument = (pitch, seconds) => {
  const w = TAU * hz(pitch), bright = Math.min(1.5, 420 / hz(pitch));
  return even(sound(seconds, (t) => Math.min(1, t / 0.003) * Math.exp(-t / 1.1) * (Math.sin(w * t + bright * Math.exp(-t / 0.35) * Math.sin(w * t)) + 0.1 * Math.exp(-t / 0.05) * Math.sin(w * 7 * t))));
};
/** One turn of a wave made of these overtones, without those that are too high. */
function wave(f: number, overtone: (k: number) => number) {
  const out = new Float32Array(1025);
  for (let k = 1; k * f < 9000 && k < 40; k++) { const a = overtone(k); for (let i = 0; i < 1025; i++) out[i] += a * Math.sin((TAU * k * i) / 1024 + k * k); }
  return out;
}
/** Several players, or reeds, that are a little out of tune: cents. */
function choir(f: number, seconds: number, shape: Float32Array, cents: number[], rise: number, seed: number) {
  const random = seeded(seed), all = cents.map((c) => ({ at: random() * 1024, step: (f * 2 ** (c / 1200) * 1024) / RATE, sway: random() * TAU }));
  return even(sound(seconds + rise, (t) => {
    let v = 0;
    for (const o of all) { o.at = (o.at + o.step * (1 + 0.0012 * Math.sin(TAU * 4.7 * t + o.sway))) % 1024; const i = Math.floor(o.at); v += shape[i] + (shape[i + 1] - shape[i]) * (o.at - i); }
    return v * Math.min(1, 0.02 + t / rise);
  }), seconds + rise);
}
const strings: Instrument = (pitch, seconds, seed) => { const f = hz(pitch); return choir(f, seconds, wave(f, (k) => Math.exp((-k * f) / 1100) / k), [-7, 0, 6], 0.7, seed); };
const REED = [1, 0.75, 0.62, 0.5, 0.42, 0.24, 0.2, 0.12, 0.1, 0.06];
const concertina: Instrument = (pitch, seconds, seed) => { const f = hz(pitch); return choir(f, seconds, wave(f, (k) => (REED[k - 1] ?? 0) * Math.exp((-k * f) / 5000)), [-6, 7], 0.05, seed); };

// the drums do not care about pitch
const hiss = (seconds: number, die: number, seed: number, rise: number, ...filters: ((x: number) => number)[]) => { const r = seeded(seed); return sound(seconds, (t) => { let v = (r() * 2 - 1) * Math.min(1, t / rise) * Math.exp(-t / die); for (const f of filters) v = f(v); return v; }); };
const kick: Instrument = () => { let p = 0; return even(sound(0.4, (t) => { p += (TAU * (52 + 85 * Math.exp(-t / 0.03))) / RATE; return Math.min(1, t / 0.002) * Math.exp(-t / 0.13) * Math.sin(p); })); };
const brush: Instrument = (_, _s, seed) => { const skin = hiss(0.3, 0.075, seed, 0.004, filter('band', 1900, 0.5), filter('high', 350)); return even(skin.map((v, i) => v + 0.22 * Math.sin((TAU * 185 * i) / RATE) * Math.exp(-i / RATE / 0.05))); };
const hat: Instrument = (_, _s, seed) => even(hiss(0.12, 0.022, seed, 0.001, filter('high', 7000), filter('high', 6000)));
const shaker: Instrument = (_, _s, seed) => even(hiss(0.16, 0.03, seed, 0.028, filter('band', 6200, 0.9)));
/** A spanner that taps on something in the workshop. */
const spanner: Instrument = () => even(sound(0.7, (t) => Math.min(1, t / 0.0006) * [[2093, 0.16, 1], [3322, 0.1, 0.6], [5274, 0.05, 0.5], [7040, 0.02, 0.4]].reduce((v, [f, die, a]) => v + a * Math.exp(-t / die) * Math.sin(TAU * f * t), 0)));

// ---------------------------------------------------------------- the studio
/** beat, pitch, beats, loudness */
type Note = [number, number, number, number?];
interface Place { loud: number; side?: number; hall?: number; /** How long a note takes to die away once it is let go, in seconds. */ release?: number }

/** How many bars there are, and over how many of the last ones both pieces fade out. */
const BARS = 36, FADE = 4;

class Studio {
  private n: number;
  private left: Float32Array;
  private right: Float32Array;
  private hall: Float32Array;
  private random = seeded(48);
  private known = new Map<Instrument, Map<string, Float32Array>>();
  private beat: number;
  private swing: number;

  /** swing: how far the second half of a beat comes late, in beats. */
  constructor(perMinute: number, swing = 0) {
    this.beat = 60 / perMinute; this.swing = swing;
    this.n = Math.round(BARS * 4 * this.beat * RATE);
    this.left = new Float32Array(this.n); this.right = new Float32Array(this.n); this.hall = new Float32Array(this.n);
  }

  /** Every note comes a hair later or softer than written, as with people. Soft notes are darker too. */
  play(who: Instrument, notes: Note[], { loud, side = 0, hall = 0.2, release = 0.12 }: Place) {
    const { n, random } = this, l = Math.cos(((side + 1) * Math.PI) / 4), r = Math.sin(((side + 1) * Math.PI) / 4);
    const known = this.known.get(who) ?? new Map<string, Float32Array>();
    this.known.set(who, known);
    for (const [at, pitch, beats, strong = 1] of notes) {
      const half = at % 1, late = half < 0.5 ? half * 2 * this.swing : (1 - half) * 2 * this.swing, hold = beats * this.beat;
      const long = Math.ceil((hold + release) * 4) / 4, turn = Math.floor(random() * 3), name = `${pitch} ${long} ${turn}`;
      let s = known.get(name);
      if (!s) known.set(name, (s = who(pitch, long, 1000 + pitch * 10 + turn * 3)));
      const start = Math.round(((at + late) * this.beat + random() * 0.009) * RATE), g = loud * strong * (0.92 + 0.16 * random()), held = Math.round(hold * RATE), fall = Math.round(release * RATE), end = Math.min(s.length, held + fall, n - start), open = Math.min(1, 0.2 + strong);
      for (let i = 0, soft = 0; i < end; i++) {
        soft += open * (s[i] - soft);
        const v = soft * g * (i < held ? 1 : 1 - (i - held) / fall) * Math.min(1, (end - i) / 64), k = start + i;
        this.left[k] += v * l; this.right[k] += v * r; this.hall[k] += v * hall;
      }
    }
  }

  /** Adds the room, rings: seconds until its echo is gone, sets the loudness, and fades out at the end. */
  finish(rings: number, loud: number): Sample {
    const { n } = this;
    const channels = [this.left, this.right].map((dry, ear) => {
      const comb = [0.0297, 0.0371, 0.0411, 0.0437, 0.0503].map((s) => { const long = Math.round((s + ear * 0.0007) * RATE); return { line: new Float32Array(long), p: 0, low: 0, keep: 10 ** ((-3 * long) / RATE / rings) }; });
      const spread = [0.0051, 0.0126].map((s) => ({ line: new Float32Array(Math.round((s + ear * 0.0004) * RATE)), p: 0 })), clean = filter('high', 32), thin = filter('high', 180), out = new Float32Array(n), wait = Math.round(0.018 * RATE);
      for (let i = 0; i < n; i++) {
        const x = thin(i < wait ? 0 : this.hall[i - wait]);
        let v = 0;
        for (const c of comb) { const y = c.line[c.p]; v += y; c.low += 0.62 * (y - c.low); c.line[c.p] = x + c.keep * c.low; c.p = (c.p + 1) % c.line.length; }
        for (const a of spread) { const y = a.line[a.p], w = v + 0.5 * y; a.line[a.p] = w; v = y - 0.5 * w; a.p = (a.p + 1) % a.line.length; }
        out[i] = clean(dry[i] + 0.3 * v);
      }
      return out;
    });
    let e = 0;
    for (const c of channels) for (const v of c) e += v * v;
    // the few loudest moments are rounded off
    const k = loud / Math.sqrt(e / n / 2), last = (n * FADE) / BARS;
    for (const c of channels) for (let i = 0; i < n; i++) { const v = c[i] * k, a = Math.abs(v); c[i] = (a < 0.4 ? v : Math.sign(v) * (0.4 + 0.3 * Math.tanh((a - 0.4) / 0.3))) * Math.min(1, (n - 1 - i) / last) ** 2; }
    return { rate: RATE, channels };
  }
}

/** Writes notes down for a bar, counted from 0. */
const inBar = (bar: number, notes: Note[]): Note[] => notes.map(([at, ...rest]) => [bar * 4 + at, ...rest]);
/** Long notes tremble, as guitarists here like to play them. */
const tremble = (notes: Note[], long = 2): Note[] => notes.flatMap(([at, pitch, beats, loud = 1]) => {
  if (beats < long) return [[at, pitch, beats, loud] as Note];
  const times = Math.round((beats - 0.5) * 6), from = at + 0.5;
  return [[at, pitch, 0.5, loud] as Note, ...Array.from({ length: times }, (_, i) => [from + i / 6, pitch, i === times - 1 ? 0.6 : 1 / 6, loud * (0.34 + 0.24 * Math.sin((Math.PI * i) / times))] as Note)];
});

// ---------------------------------------------------------------- the two pieces
/** The chords of the title are plainer and brighter. other: the second note of the bass. */
const SUN: (Chord & { other: number })[] = (() => {
  const c = { bass: 36, other: 43, mid: [52, 55, 64] }, g7 = { bass: 43, other: 38, mid: [53, 59, 62] }, f = { bass: 41, other: 36, mid: [53, 57, 60] }, g = { bass: 43, other: 38, mid: [55, 59, 62] };
  return [c, g7, f, g, c, g7, f, g, c, g7, f, g, c, { ...g, bass: 38, other: 43 }, { ...g, bass: 38, other: 43 }, { bass: 40, other: 43, mid: [55, 60, 64] }];
})();
/** What the guitar sings in the second half of the title: it leaps like the theme, and dances around the beat. */
const SONG: Note[][] = [
  [[0, 79, 1.5], [1.5, 76, 0.5], [2, 79, 1.5], [3.5, 76, 0.5]], [[0, 77, 1.5], [1.5, 74, 0.5], [2, 71, 1.8]], [[0, 69, 1], [1, 72, 0.5], [1.5, 77, 2.4]], [[0, 74, 1.5], [1.5, 71, 0.5], [2, 74, 1], [3, 76, 0.5], [3.5, 77, 0.5]],
  [[0, 79, 1.5], [1.5, 83, 1.5], [3, 79, 1]], [[0, 77, 1.5], [1.5, 79, 0.5], [2, 74, 1.8]], [[0, 72, 1], [1, 77, 0.5], [1.5, 81, 2.4]], [[0, 79, 3], [3, 79, 0.5], [3.5, 81, 0.5]],
  [[0, 83, 1.5], [1.5, 79, 0.5], [2, 83, 1], [3, 79, 1]], [[0, 83, 1], [1, 77, 0.5], [1.5, 74, 2.4]], [[0, 81, 1.5], [1.5, 79, 0.5], [2, 77, 1], [3, 72, 1]], [[0, 71, 1], [1, 74, 0.5], [1.5, 79, 2.4]],
  [[0, 76, 1.5], [1.5, 79, 0.5], [2, 83, 1.8]], [[0, 79, 1.5], [1.5, 74, 2.4]], [[0, 74, 1], [1, 79, 0.5], [1.5, 83, 1.5], [3, 79, 1]], [[0, 76, 1], [1, 79, 2.8]],
];

/** A sunny evening on the quay: the theme as it was given, on a beat that sways between bass and guitar, then a melody of its own over it. */
function title(): Sample {
  const s = new Studio(120);
  for (let b = 0; b < BARS; b++) {
    const out = b >= 32, at = out ? b - 24 : b % 16, t = THEME[at], { bass: root, other, mid } = SUN[at], next = SUN[(at + 1) % 16].bass, sung = b >= 16, fill = b === 15 || b === 31;
    const theme: Note[] = inBar(b, [[0, t[0], 4, 1], [1, t[1], 3, 0.9], [2, t[2], 2, 0.95]]);
    s.play(guitarra, theme, { loud: sung ? 0.34 : 0.92, side: sung ? 0.4 : -0.1, hall: 0.35, release: 0.3 });
    // now and then the long note comes back from above
    if (b >= 4 && b < 16) s.play(guitarra, inBar(b, [[3, t[1] + 12, 0.5, 0.75], [3.5, t[2] + 12, 0.5, 0.85]]), { loud: 0.36, side: 0.5, hall: 0.5, release: 0.3 });
    if (sung) s.play(guitarra, tremble(inBar(b, SONG[at]), 2.5), { loud: 0.84, side: -0.1, hall: 0.4, release: 0.2 });
    // the second guitar answers the bass, one string just after the other
    s.play(viola, inBar(b, [0.5, 1.5, 2.5, 3.5].flatMap((beat, i) => mid.map((p, k): Note => [beat + k * 0.022, p, 0.32, i % 2 ? 1 : 0.8]))), { loud: 0.34, side: 0.35, hall: 0.22, release: 0.1 });
    if (b < 4) s.play(viola, inBar(b, [[0, root + 12, 0.9], [2, other + 12, 0.9, 0.85]]), { loud: 0.6, side: 0.2, hall: 0.2, release: 0.15 });
    else s.play(bass, inBar(b, [[0, root, 1.3], [1.5, root, 0.4, 0.65], [2, other, 1.3, 0.9], [3.5, next + (next > other ? -1 : 2), 0.45, 0.65]]), { loud: 0.78, hall: 0.03, release: 0.06 });
    if (b >= 8) for (const [i, p] of mid.entries()) if (p + 11 !== t[1]) s.play(strings, inBar(b, [[0, p + 12, 3.8]]), { loud: 0.1, side: i * 0.6 - 0.6, hall: 0.4, release: 0.5 });
    // the drums
    s.play(kick, inBar(b, [[0, 0, 0.5], [1, 0, 0.5, 0.6], [2, 0, 0.5, 0.95], [3, 0, 0.5, 0.6]]), { loud: b < 4 ? 0.5 : 0.7, hall: 0.04 });
    s.play(shaker, inBar(b, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((a): Note => [a, 0, 0.3, a % 1 ? 1 : 0.55])), { loud: 0.13, side: -0.4, hall: 0.15 });
    if (b >= 4) s.play(brush, inBar(b, fill ? [[1, 0, 0.5], [2.5, 0, 0.4, 0.6], [3, 0, 0.4, 0.8], [3.5, 0, 0.4, 1]] : [[1, 0, 0.5], [3, 0, 0.5]]), { loud: 0.3, side: 0.08, hall: 0.25 });
  }
  return s.finish(1.2, 0.12);
}

/** The middle of the garage piece, where the guitar has the tune. */
const RIDE: Note[][] = [
  [[0, 76, 1.5], [1.5, 74, 0.5], [2, 72, 1], [3, 69, 1]], [[0, 71, 1.5], [1.5, 74, 0.5], [2, 79, 1.8]], [[0, 81, 1], [1, 79, 0.5], [1.5, 77, 1.5], [3, 72, 1]], [[0, 74, 1.5], [1.5, 71, 0.5], [2, 74, 1.8]],
  [[0, 76, 1.5], [1.5, 79, 0.5], [2, 81, 1], [3, 79, 1]], [[0, 79, 1], [1, 76, 0.5], [1.5, 71, 1], [2.5, 74, 1.5]], [[0, 72, 0.5], [0.5, 74, 0.5], [1, 77, 1], [2, 81, 1.5], [3.5, 79, 0.5]], [[0, 79, 1.9], [2, 77, 0.5], [2.5, 74, 0.5], [3, 71, 1]],
];
/** What the concertina holds over the last eight bars. */
const HELD = [[76, 79], [74, 77], [72, 77], [71, 74], [76, 79], [74, 79], [74, 79], [71, 76]];

/** The workshop radio: the same theme off the beat, with bass, drums, electric piano, concertina and a spanner. */
function garage(): Sample {
  const s = new Studio(120, 0.07), middle = [AM, EM, F, G, AM, EM, F, G], ending = [0, 1, 2, 3, 12, 13, 14, 15, 0, 1, 2, 3]; // after the last break it goes on while it fades
  for (let b = 0; b < BARS; b++) {
    const ride = b >= 16 && b < 24, end = b >= 24, at = end ? ending[b - 24] : b % 16, t = THEME[at], chord = ride ? middle[b - 16] : CHORDS[at], next = ride ? middle[b - 15] ?? C : end ? CHORDS[ending[b - 23] ?? 0] : b === 15 ? AM : CHORDS[at + 1];
    const { bass: root, mid } = chord, stop = b === 15 || b === 31;
    // the theme, pushed off the beat
    const pushed: Note[] = inBar(b, [[0, t[0], 1.4, 1], [1.5, t[1], 1.4, 0.95], [3, t[2], 0.9, 0.85]]);
    if (b < 8) s.play(piano, pushed, { loud: 0.72, side: -0.2, hall: 0.3, release: 0.15 });
    if (b >= 4 && b < 8) s.play(guitarra, inBar(b, [[2.5, t[1] + 12, 0.5, 0.7], [3, t[2] + 12, 0.5, 0.8], [3.5, t[1] + 12, 0.5, 0.7]]), { loud: 0.36, side: 0.45, hall: 0.35 });
    if (b >= 8 && b < 16) s.play(concertina, inBar(b, [[0, t[0] + 12, 0.9], [1, t[1], 0.9], [2, t[2], stop ? 1 : 1.8]]), { loud: 0.42, side: 0.15, hall: 0.3, release: 0.08 });
    if (ride) s.play(guitarra, tremble(inBar(b, RIDE[b - 16])), { loud: 0.66, side: 0.15, hall: 0.35, release: 0.15 });
    if (end) {
      s.play(guitarra, pushed.map(([a, p, l, g]): Note => [a, p + 12, l, g]), { loud: 0.68, side: 0.2, hall: 0.35, release: 0.2 });
      for (const p of HELD[(b - 24) % 8]) s.play(concertina, inBar(b, [[0, p, stop ? 1.8 : 3.8]]), { loud: 0.14, side: -0.4, hall: 0.35, release: 0.1 });
    }
    // chords between the beats
    if (b >= 8) for (const p of mid) s.play(piano, inBar(b, stop ? [[0.5, p, 0.4], [1.5, p, 0.8]] : [[0.5, p, 0.35, 0.7], [1.5, p, 0.8, 1], [3, p, 0.35, 0.7], [3.5, p, 0.4, 0.6]]), { loud: 0.24, side: -0.35, hall: 0.25, release: 0.1 });
    const step = next.bass + (next.bass > root ? -1 : next.bass < root ? 2 : -5); // leads to the next bar
    s.play(bass, inBar(b, stop ? [[0, root, 0.9], [1.5, root, 1]] : [[0, root, 1.2], [1.5, root, 0.4, 0.8], [2.5, root + 7, 0.4, 0.75], [3, root + 12, 0.4, 0.8], [3.5, step, 0.45, 0.7]]), { loud: 0.86, hall: 0.03, release: 0.05 });
    // the drums come in one after the other
    s.play(kick, inBar(b, stop ? [[0, 0, 0.5], [1.5, 0, 0.5]] : [[0, 0, 0.5], [1.5, 0, 0.5, 0.5], [2.5, 0, 0.5, 0.85]]), { loud: 0.82, hall: 0.04 });
    if (b >= 4) s.play(brush, inBar(b, stop ? [[1, 0, 0.5]] : [[1, 0, 0.5], [3, 0, 0.5], ...(b % 4 === 3 ? [[3.75, 0, 0.3, 0.5] as Note] : [])]), { loud: ride ? 0.25 : 0.34, side: 0.08, hall: 0.25 });
    if (!stop) s.play(ride ? shaker : hat, inBar(b, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((a): Note => [a, 0, 0.2, a % 1 ? 1 : 0.6])), { loud: 0.12, side: 0.4, hall: 0.12 });
    s.play(spanner, inBar(b, stop ? [[2.5, 0, 1, 0.7], [3, 0, 1, 1], [3.5, 0, 1, 0.8]] : b % 2 ? [[3.5, 0, 1]] : []), { loud: 0.13, side: -0.6, hall: 0.5 });
  }
  return s.finish(0.9, 0.12);
}

export const TUNES = { title, garage } satisfies Record<string, () => Sample>;
export type TuneName = keyof typeof TUNES;
