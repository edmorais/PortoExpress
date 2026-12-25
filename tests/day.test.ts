import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayAt, HOUR, onClock, pace, readHour, sunAt, TIMES, WORK, workingHour, type Day } from '../src/city/day.ts';
import { RULES } from '../src/game/shift.ts';

/** Every number that light, sound or crowds depend on, except where the light comes from. */
const numbers = (d: Day) => [
  ...[d.light, d.shade, d.floor].flatMap((t) => [...t.rgb, t.k]), ...d.low, ...d.high, ...d.glow, ...d.face, ...d.clouds, ...d.haze.map((v, i) => (i < 2 ? v / 2000 : v)),
  d.direct, d.shine, d.stars, d.lamps, d.windows, d.dark, d.people, d.cars, ...TIMES.map((t) => d.mix[t]),
];
const turn = (a: readonly number[], b: readonly number[]) => (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI;

test('nothing jumps at any moment of the day', () => {
  const step = 1 / 600; // six seconds of the day. Nothing may change completely in less than ten minutes, which are six seconds of a shift
  let was = dayAt(0);
  for (let i = 1; i <= 24 / step; i++) {
    const day = dayAt(i * step), now = numbers(day), before = numbers(was);
    assert.ok(now.every(Number.isFinite), `at ${day.hour}`);
    now.forEach((v, j) => assert.ok(Math.abs(v - before[j]) < 0.01, `number ${j} jumps from ${before[j]} to ${v} at ${day.hour.toFixed(2)}`));
    was = day;
  }
});

test('the sun and the moon only change places when neither can be seen nor throws a shadow', () => {
  const step = 1 / 600;
  let swaps = 0;
  for (let i = 0; i < 24 / step; i++) {
    const h = i * step, a = sunAt(h), b = sunAt(h + step);
    if (turn(a.disc, b.disc) < 0.2 && turn(a.from, b.from) < 0.2) continue;
    swaps++;
    for (const at of [h, h + step]) { const day = dayAt(at); assert.equal(day.direct, 0, `shadows at ${at}`); assert.equal(day.shine, 0, `a sun or a moon in the sky at ${at}`); }
  }
  assert.equal(swaps, 2);
});

test('light never comes from so low that shadows have no end', () => {
  for (let h = 0; h < 24; h += 0.05) {
    const { from, disc } = sunAt(h);
    assert.ok(Math.asin(from[1]) * 180 / Math.PI > 10.9, `at ${h}`);
    for (const v of [from, disc]) assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-9);
  }
});

test('by day no lamp is on, and at night all of them are', () => {
  for (let h = 8; h <= 17.7; h += 0.1) { const d = dayAt(h); assert.equal(d.lamps + d.windows + d.dark + d.stars, 0, `at ${h}`); }
  for (const h of [21, 23, 0, 3, 5]) { const d = dayAt(h); assert.deepEqual([d.lamps, d.dark], [1, 1], `at ${h}`); assert.ok(d.windows > 0); }
  for (const t of TIMES) assert.equal(dayAt(HOUR[t]).mix[t], 1);
  for (let h = 0; h < 24; h += 0.05) { const { mix } = dayAt(h); assert.ok(Math.abs(TIMES.reduce((sum, t) => sum + mix[t], 0) - 1) < 1e-9, `at ${h}`); }
});

test('a shift lasts from morning to night, whatever its length, and time goes on after it', () => {
  assert.deepEqual([workingHour(RULES.length, RULES.length), workingHour(0, RULES.length)], [...WORK]);
  assert.ok(workingHour(-30, RULES.length) > WORK[1]);
  let h = 10, seconds = 0;
  for (; seconds < 3600 && h < 34; seconds++) h += pace(onClock(h), RULES.length);
  assert.ok(seconds > 480 && seconds < 900, `a day of driving around takes ${seconds} seconds`);
});

test('an hour in the address of the page', () => {
  assert.equal(readHour('dusk'), HOUR.dusk);
  assert.equal(readHour('18:30'), 18.5);
  assert.equal(readHour('7'), 7);
  assert.equal(readHour('0'), 0);
  for (const odd of [null, '', 'tea', '24', '12:75', '-3']) assert.equal(readHour(odd), null, String(odd));
});
