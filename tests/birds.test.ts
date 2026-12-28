// Pigeons and gulls: where they sit, that they get away from cars, and that they do not fly through houses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Birds, type Bird, type World } from '../src/birds/flocks.ts';
import { ground, limit, manifest, roads, tracks, walls, water, zones } from './city.ts';

const seeded = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const world: World = { roads, walls, water, limit, zones, surface: ground, classes: manifest.classes };
const DT = 1 / 60, PLACES: [string, number, number][] = [['Aliados', 2150, 1600], ['Ribeira', 2020, 2420], ['Foz', -3700, 1100], ['Cedofeita', 1300, 900], ['Matosinhos', -4300, -2300], ['Bonfim', 3400, 900], ['Gaia', 1977, 2760]];
const me = (x: number, z: number) => { const p = roads.nearest(x, z, 200, true)!; return { x: p.x, y: p.y, z: p.z, yaw: 0, vx: 0, vz: 0, horn: false }; };
const none = () => false;

test('birds sit in places that suit them', () => {
  const kinds = { pigeon: 0, gull: 0 }, wrong: string[] = [];
  for (const [name, x, z] of PLACES) {
    const car = me(x, z), birds = new Birds(world, seeded(x)), sat: Bird[] = [];
    birds.fill(car);
    for (let i = 0; i < 20 / DT; i++) birds.step(DT, car, [], [], none);
    for (const f of birds.flocks) {
      if (f.path) continue;
      kinds[f.kind]++;
      for (const b of f.birds) {
        sat.push(b);
        const say = (why: string) => wrong.push(`${name}: a ${b.kind} at ${b.x.toFixed(1)}, ${b.z.toFixed(1)}: ${why}`);
        if (Math.abs(ground.surface(b.x, b.z, b.y + 0.5) - b.y) > 0.13) say(`${(b.y - ground.surface(b.x, b.z, b.y + 0.5)).toFixed(2)} m above the ground`);
        if (water.at(b.x, b.z)) say('in the water');
        if (tracks.distance(b.x, b.z) < 1) say('on the tracks');
      }
    }
    console.log(`${name}: ${birds.flocks.length} flocks, ${sat.length} birds on the ground, ${birds.gliders.length} gulls in the air`);
    assert.ok(birds.flocks.length >= 3, `only ${birds.flocks.length} flocks at ${name}`);
  }
  assert.ok(kinds.gull >= 2 && kinds.pigeon > kinds.gull, `${kinds.pigeon} flocks of pigeons, ${kinds.gull} of gulls`);
  assert.deepEqual(wrong.slice(0, 6), [], `${wrong.length} birds sit wrong`);
});

test('birds fly away from a car in time, over the roofs, and land again', () => {
  let flights = 0, landed = 0, metres = 0, through = 0, hops = 0, close = Infinity, touched = 0, stuck = 0;
  for (const [, x, z] of PLACES) for (const v of [6, 14, 25]) {
    const car = me(x, z), birds = new Birds(world, seeded(x + v));
    birds.fill(car);
    for (let round = 0; round < 4; round++) {
      // straight at a flock, from 40 m away
      const f = birds.flocks.find((o) => !o.path);
      if (!f) { for (let i = 0; i < 3 / DT; i++) birds.step(DT, car, [], [], none); continue; }
      const a = round * 1.7 + v, dx = Math.cos(a), dz = Math.sin(a), was = new Map<Bird, [number, number, number]>();
      Object.assign(car, { x: f.x - dx * 40, z: f.z - dz * 40, vx: dx * v, vz: dz * v, yaw: Math.atan2(-dx, -dz) });
      for (let i = 0; i < 70 / v / DT; i++) {
        car.x += car.vx * DT; car.z += car.vz * DT; car.y = ground.surface(car.x, car.z, f.y + 2);
        const before = birds.hops;
        birds.step(DT, car, [], [], none);
        hops += birds.hops > before ? 1 : 0;
        for (const b of f.birds) {
          const [fx, fz] = [b.x - car.x, b.z - car.z], side = Math.abs(fx * dz - fz * dx), ahead = Math.abs(fx * dx + fz * dz);
          if (b.y < car.y + 1.5 && b.y > car.y - 1) { close = Math.min(close, Math.max(side - 0.8, ahead - 1.95)); if (side < 0.8 && ahead < 1.95) touched++; }
        }
      }
      if (f.path) flights++;
      // then the car stands, and they find a new place
      Object.assign(car, { vx: 0, vz: 0 });
      for (const o of birds.flocks) for (const b of o.birds) was.set(b, [b.x, b.y, b.z]);
      for (let i = 0; i < 25 / DT; i++) {
        birds.step(DT, car, [], [], none);
        if (i % 3) continue;
        for (const o of birds.flocks) for (const b of o.birds) {
          const p = was.get(b);
          if (p && o.path) { metres += Math.hypot(b.x - p[0], b.y - p[1], b.z - p[2]); if (b.high > 1 && walls.firstHit(p[0], p[2], b.x, b.z, p[1], b.y) < 1) through++; }
          was.set(b, [b.x, b.y, b.z]);
        }
      }
      if (birds.flocks.includes(f) && !f.path) landed++;
      if (f.path) assert.ok(f.birds.every((b) => Number.isFinite(b.x + b.y + b.z + b.yaw + b.roll)));
    }
    stuck += birds.stuck;
  }
  console.log(`${flights} flights, ${landed} landed within 25 s, ${metres.toFixed(0)} m flown by all, ${through} times through a wall, ${stuck} without a free way; nearest to the car ${close.toFixed(2)} m, ${hops} hops over it, ${touched} touched`);
  assert.equal(touched, 0, 'the car touched a bird');
  assert.ok(flights > 60 && landed > flights * 0.6, 'birds stay in the air');
  assert.ok(through / metres < 0.0015, `${through} times through a wall in ${metres.toFixed(0)} m`);
  assert.ok(hops < flights * 3, `${hops} hops`);
});

test('a horn scares birds, and a car that stands does not', () => {
  const car = me(2150, 1600), birds = new Birds(world, seeded(5));
  birds.fill(car);
  const f = birds.flocks.find((o) => !o.path)!;
  Object.assign(car, { x: f.x + 7, z: f.z });
  let flew = 0;
  for (let i = 0; i < 5 / DT; i++) { birds.step(DT, car, [], [], none); if (f.path) flew++; }
  assert.equal(flew, 0, 'they flew away from a car that stands 7 m away');
  car.horn = true;
  birds.step(DT, car, [], [], none);
  assert.ok(f.path, 'they do not mind the horn');
  assert.ok(birds.sounds.some((s) => s.what === 'wings'), 'nothing to hear');
});

test('birds cost little time', () => {
  const car = me(2020, 2420), birds = new Birds(world, seeded(9));
  birds.fill(car);
  const people = Array.from({ length: 80 }, (_, i) => ({ x: car.x + i, z: car.z - i, vx: 1, vz: 0 })), cars = Array.from({ length: 60 }, (_, i) => ({ x: car.x - i * 3, y: car.y, z: car.z + i, vx: 8, vz: 0 })), times: number[] = [];
  for (let i = 0; i < 3000; i++) { car.vx = 12; car.x += i % 600 < 300 ? 0.2 : -0.2; const t = performance.now(); birds.step(DT, car, cars, people, none); times.push(performance.now() - t); }
  times.sort((a, b) => a - b);
  console.log(`per frame: half the time ${times[1500].toFixed(3)} ms, 99 of 100 ${times[2970].toFixed(3)} ms, longest ${times[2999].toFixed(2)} ms`);
  assert.ok(times[1500] < 0.5 && times[2970] < 4, 'too slow');
});
