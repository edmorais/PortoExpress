// The rules of a shift, on an invented flat city. Needs no map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS } from '../src/game/items.ts';
import { RULES, Shift, payFor, seeded, type World } from '../src/game/shift.ts';
import type { Stop } from '../src/game/streets.ts';
import { address, clock, distance, firstLanguage, money, setLanguage } from '../src/text/index.ts';
import { en } from '../src/text/en.ts';
import { pt } from '../src/text/pt.ts';

const stops: Stop[] = [];
for (let x = -2000; x <= 2000; x += 100) for (let z = -2000; z <= 2000; z += 100) stops.push({ x, z, doorX: x, doorZ: z, street: 'Rua', number: 1 });
const world = (seed: number): World => ({
  stops, landmarks: [], random: seeded(seed),
  plan: (a, b) => { const metres = Math.abs(a.x - b.x) + Math.abs(a.z - b.z); return { points: [[a.x, a.z], [b.x, b.z]], metres, seconds: metres / 8 }; },
});
const start = (seed = 1) => new Shift(world(seed), { x: 0, z: 0 });
const far = { x: 9999, z: 9999, speed: 10 };
const parked = (s: Shift) => ({ x: s.target.x, z: s.target.z, speed: 0 });
const run = (s: Shift, seconds: number, car = far) => { for (let t = 0; t < seconds; t += 0.05) s.update(0.05, car); };

test('starts with a package in the car, then collects and delivers', () => {
  const s = start();
  assert.equal(s.phase, 'deliver');
  assert.equal(s.job.from, null);
  run(s, 1, parked(s));
  assert.equal(s.results.length, 1);
  assert.equal(s.phase, 'collect');
  assert.ok(s.money > 0);
  assert.equal(s.load, 0, 'the car is empty on the way to a package');
  const left = s.job.left;
  run(s, 5);
  assert.equal(s.job.left, left, 'the delivery time starts when the package is on board');
  run(s, 1, parked(s));
  assert.equal(s.phase, 'deliver');
  assert.equal(s.load, s.job.item.weight);
  assert.deepEqual(s.events.map((e) => e.type), ['delivered', 'collected']);
});

test('driving through the ring is not enough', () => {
  const s = start();
  run(s, 3, { ...parked(s), speed: 6 });
  assert.equal(s.results.length, 0);
  run(s, RULES.hold / 2, parked(s));
  run(s, 0.1);
  run(s, RULES.hold / 2, parked(s));
  assert.equal(s.results.length, 0, 'the car has to stay');
});

test('speed earns a tip, lateness and damage cost money', () => {
  const s = start(), job = s.job, at = (left: number, condition = 1) => payFor({ ...job, left, condition });
  assert.ok(at(job.limit).tip > at(job.limit * 0.1).tip);
  assert.equal(at(-1).tip, 0);
  assert.ok(at(-60).pay < at(-20).pay && at(-20).pay < at(0).pay);
  assert.ok(Math.abs(at(-500).pay - at(0).pay * RULES.latePay) < 0.11, 'never less than the minimum');
  assert.ok(Math.abs(at(0, 0.5).pay - at(0).pay / 2) < 0.11);
});

test('one crash counts once, and fragile things break sooner', () => {
  const s = start();
  s.job.item = ITEMS.find((i) => i.id === 'crockery')!;
  for (let i = 0; i < 30; i++) { s.hit(8); s.update(1 / 120, far); }
  const once = 1 - s.job.condition;
  assert.ok(Math.abs(once - (8 - RULES.softest) * RULES.damage * 1.8) < 1e-9);
  run(s, 1);
  s.hit(2);
  assert.equal(1 - s.job.condition, once, 'a soft touch does nothing');
  const t = start();
  t.job.item = ITEMS.find((i) => i.id === 'papers')!;
  t.hit(8);
  assert.ok(1 - t.job.condition < once / 5);
});

test('a ruined package pays nothing and the shift goes on', () => {
  const s = start();
  s.job.item = ITEMS.find((i) => i.id === 'cake')!;
  s.hit(40);
  assert.equal(s.money, 0);
  assert.equal(s.results[0].ruined, true);
  assert.equal(s.phase, 'collect');
});

test('the last package can still be delivered after the shift, but not forever', () => {
  const s = start();
  s.job.left = s.job.limit = RULES.length + 20;
  run(s, RULES.length + 5);
  assert.equal(s.phase, 'deliver');
  run(s, 1, parked(s));
  assert.equal(s.phase, 'over');
  assert.equal(s.results.length, 1);
  const t = start();
  run(t, RULES.length + t.job.limit + RULES.overtime + 5);
  assert.equal(t.phase, 'over');
  assert.equal(t.money, 0);
  assert.deepEqual(t.events.map((e) => e.type).sort(), ['lastMinute', 'late', 'over', 'overtime']);
  assert.equal(t.events.at(-1)!.type, 'over');
});

test('the shift ends at once when there is no package in the car', () => {
  const s = start();
  run(s, 1, parked(s));
  run(s, RULES.length);
  assert.equal(s.phase, 'over');
});

test('the same seed gives the same shift', () => {
  assert.deepEqual(start(7).job.to, start(7).job.to);
  assert.notDeepEqual([start(7).job.to, start(7).job.item], [start(8).job.to, start(8).job.item]);
});

test('both languages have all the words', () => {
  const shape = (o: object): unknown => Object.entries(o).map(([k, v]) => (Array.isArray(v) ? [k, v.length] : v && typeof v === 'object' ? [k, shape(v)] : [k, typeof v]));
  assert.deepEqual(shape(pt), shape(en));
  assert.equal(firstLanguage(null, ['fr-FR', 'pt-BR', 'en-US']), 'pt');
  assert.equal(firstLanguage('en', ['pt-PT']), 'en');
  assert.equal(firstLanguage(null, ['de']), 'en');
});

test('numbers are written the local way', () => {
  setLanguage('pt');
  assert.match(money(12.4), /^12,40\s€$/);
  assert.equal(distance(1240), '1,2 km');
  setLanguage('en');
  assert.equal(money(12.4), '€12.40');
  assert.equal(distance(432), '430 m');
  assert.equal(distance(998), '1.0 km');
  assert.equal(clock(125), '2:05');
  assert.equal(clock(-3.2), '0:04');
  assert.equal(address({ ...stops[0], number: 12 }), 'Rua, 12');
});
