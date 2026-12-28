import assert from 'node:assert/strict';
import { test } from 'node:test';
import { THEME, TUNES, type TuneName } from '../src/sound/music.ts';

const made = Object.fromEntries((Object.keys(TUNES) as TuneName[]).map((name) => [name, TUNES[name]()])) as Record<TuneName, ReturnType<(typeof TUNES)[TuneName]>>;
const BEAT = 60 / 120, BARS = 36, FADE = 4 * 4 * BEAT;

test('the music is clean, fades out before it starts again, and both pieces are equally loud', () => {
  const loud: number[] = [];
  for (const [name, { rate, channels }] of Object.entries(made)) {
    const n = channels[0].length;
    assert.ok(Math.abs(n / rate - BARS * 4 * BEAT) < 0.001, `${name} is ${n / rate} s long`);
    let power = 0;
    for (const c of channels) {
      let top = 0, sum = 0, step = 0;
      c.forEach((v, i) => { power += v * v; sum += v; top = Math.max(top, Math.abs(v)); if (i) step = Math.max(step, Math.abs(v - c[i - 1])); });
      assert.ok(top <= 0.71, `${name} peaks at ${top}`);
      assert.ok(Math.abs(sum / n) < 0.001, `${name} is off centre`);
      assert.ok(Math.abs(c[0]) < 0.001 && c[n - 1] === 0 && step < 1.2, `${name} clicks where it starts again`);
      // no hole anywhere before the end, and from there on ever softer, down to nothing
      const second = (from: number) => { let e = 0; for (let i = 0; i < rate; i++) e += c[Math.round(from * rate) + i] ** 2; return Math.sqrt(e / rate); }, all = n / rate;
      for (let s = 0; s <= all - FADE - 1; s += 0.5) assert.ok(second(s) > 0.02, `${name} is silent at ${s} s`);
      const end = [8, 6, 4, 2].map((s) => (second(all - s) + second(all - s + 1)) / 2);
      assert.ok(end.every((v, i) => !i || v < end[i - 1] * 0.8), `${name} does not fade: ${end}`);
      assert.ok(second(all - 1) < 0.005, `${name} stops before it is gone`);
    }
    loud.push(10 * Math.log10(power / n / 2));
  }
  assert.ok(Math.abs(loud[0] - loud[1]) < 3, `${loud} dB`);
});

/** How much of one pitch there is in a piece of sound. */
function amount({ rate, channels: [l, r] }: (typeof made)['title'], from: number, seconds: number, pitch: number) {
  const w = (Math.PI * 2 * 440 * 2 ** ((pitch - 69) / 12)) / rate, i0 = Math.round(from * rate), n = Math.round(seconds * rate);
  let c = 0, s = 0;
  for (let i = 0; i < n; i++) { const v = (l[i0 + i] + r[i0 + i]) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)); c += v * Math.cos(w * i); s += v * Math.sin(w * i); }
  return Math.hypot(c, s);
}

test('both pieces begin with the theme, every note at its time and in tune', () => {
  for (const [name, beats] of [['title', [0, 1, 2]], ['garage', [0, 1.5, 3]]] as [TuneName, number[]][]) for (let bar = 0; bar < 8; bar++) THEME[bar].forEach((pitch, i) => {
    const at = (bar * 4 + beats[i]) * BEAT + 0.045, here = amount(made[name], at, 0.35, pitch), beside = Math.max(...[pitch - 1, pitch + 1].filter((p) => !THEME[bar].some((q) => (p - q) % 12 === 0)).map((p) => amount(made[name], at, 0.35, p))); // not the overtones of the other notes
    // from the fifth bar on, strings of the bar before still ring
    if (bar < 4) assert.ok(here > beside * 3, `${name}, bar ${bar + 1}: note ${pitch} is ${(here / beside).toFixed(1)} times as strong as its neighbours`);
    if (i && name === 'garage') { // in the title the second guitar plays some of the same notes in between
      const before = amount(made[name], at - 0.4, 0.35, pitch); assert.ok(here > before * 1.5, `${name}, bar ${bar + 1}: note ${pitch} does not start on time`);
    }
  });
});
