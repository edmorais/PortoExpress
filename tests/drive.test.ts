// Drives the real map without graphics. Needs public/city (npm run map).
import { test } from 'node:test';
import { readdirSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';
import { WallMap } from '../src/city/walls.ts';
import { ground, manifest, roads, walls, water } from './city.ts';
import { Car } from '../src/car/physics.ts';
import { Autopilot } from '../src/car/autopilot.ts';
import { PLACES, position } from '../src/places.ts';

const at = (id: string) => position(PLACES.find((p) => p.id === id)!, manifest.origin);
const DT = 1 / 120;
const none = { throttle: 0, brake: 0, steer: 0, handbrake: false };

test('fits the itch.io limits', () => {
  assert.ok(manifest.tiles.length < 900);
  const folder = new URL('../public/city/', import.meta.url), size = readdirSync(folder).reduce((s, name) => s + statSync(new URL(name, folder)).size, 0);
  console.log(`${manifest.tiles.length} tiles, ${(size / 1e6).toFixed(0)} MB with everything else in the folder`);
  assert.ok(size < 485e6); // the limit is 500 MB for the whole game, and its code, letters and pictures need a few of those
});

test('every place has a connected road nearby', () => {
  for (const p of PLACES) assert.ok(roads.nearest(...(Object.values(position(p, manifest.origin)) as [number, number]), 150, true), p.id);
});

test('the Douro is water and Aliados is not', () => {
  const river = position({ lat: 41.1464, lon: -8.6506 }, manifest.origin);
  assert.ok(water.at(river.x, river.z));
  assert.ok(!water.at(at('aliados').x, at('aliados').z));
});

test('the sea is there, and no road runs through it', () => {
  assert.ok(water.at(at('foz').x - 1000, at('foz').z));
  const { nodes, edges, kinds } = roads;
  const wet: string[] = [];
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, x = (nodes[a] + nodes[b]) / 2, z = (nodes[a + 1] + nodes[b + 1]) / 2;
    if (x < -2500 && nodes[a + 2] === 0 && nodes[b + 2] === 0 && water.at(x, z)) wet.push(`${manifest.classes[kinds[e]]} ${x.toFixed(0)},${z.toFixed(0)}`);
  }
  console.log(`road stretches in the sea or docks: ${wet.length}`, wet.slice(0, 12).join(' | '));
  assert.ok(wet.length < 5);
});

test('car handling: speed, braking, turning', () => {
  const empty = new WallMap(500), car = new Car();
  let t = 0;
  while (car.speed < 27.8 && t < 20) { car.step(DT, { ...none, throttle: 1 }, empty); t += DT; }
  assert.ok(t > 3 && t < 9, `0-100 km/h in ${t.toFixed(1)} s`);
  assert.ok(car.z < -10, 'yaw 0 drives north');
  const z = car.z;
  while (car.speed > 0.1) car.step(DT, { ...none, brake: 1 }, empty);
  assert.ok(z - car.z < 45, `stops in ${(z - car.z).toFixed(0)} m`);
  car.place(0, 0, 0);
  for (let i = 0; i < 240; i++) car.step(DT, { ...none, throttle: 0.4, steer: 1 }, empty);
  assert.ok(car.x > 1 && car.yaw < 0, 'steering right turns east');
});

test('a wall stops the car at top speed', () => {
  const wall = { near: (_x: number, _z: number, _r: number, visit: (...a: number[]) => void) => visit(-50, -100, 50, -100, 0, 5) } as unknown as WallMap;
  const car = new Car();
  car.vz = -42; car.z = -60;
  let worst = 0;
  for (let i = 0; i < 360; i++) { car.step(DT, none, wall); worst = Math.max(worst, car.impact); }
  assert.ok(car.z > -100 && worst > 35);
});

for (const [from, to] of [['foz', 'campanha'], ['aliados', 'matosinhos'], ['ribeira', 'antas'], ['boavista', 'ribeira']]) {
  test(`drives ${from} to ${to}`, () => {
    const route = roads.route(at(from), at(to));
    assert.ok(route, 'route exists');
    const pilot = new Autopilot(route), car = new Car();
    car.place(...pilot.start, pilot.startYaw, roads.nearest(...pilot.start, 20)!.y);
    let t = 0, hits = 0, hardest = 0, wet = 0, quiet = 0;
    while (!pilot.done && t < 1800) {
      car.step(DT, pilot.drive(car, DT), walls, ground);
      quiet -= DT;
      if (car.impact > 2 && quiet <= 0) { hits++; quiet = 1; hardest = Math.max(hardest, car.impact); if (process.env.VERBOSE) console.log('hit', car.x.toFixed(0), car.z.toFixed(0), car.impact.toFixed(1)); }
      if (car.y < 0.5 && water.at(car.x, car.z) && !roads.onRoad(car.x, car.z, 2)) wet++;
      t += DT;
    }
    console.log(`${from} -> ${to}: ${(pilot.length / 1000).toFixed(1)} km in ${(t / 60).toFixed(1)} min, hits ${hits} (max ${hardest.toFixed(1)} m/s), recoveries ${pilot.recoveries}, reached ${(pilot.progress * 100).toFixed(0)}%`);
    assert.ok(pilot.done, `stopped at ${car.x.toFixed(0)}, ${car.z.toFixed(0)}`);
    assert.equal(wet, 0, 'never in the water');
  });
}

test('a wall without any length does not make the car vanish', () => {
  // the map has a few of those, where a fence ends in a point
  const point = { near: (_x: number, _z: number, _r: number, visit: (...a: number[]) => void) => visit(0.3, 0, 0.3, 0, 0, 2) } as unknown as WallMap, car = new Car();
  car.place(0, 5, 0); car.vz = -14;
  let hit = 0;
  for (let i = 0; i < 1 / DT; i++) { car.step(DT, none, point); hit = Math.max(hit, car.impact); }
  assert.ok(Number.isFinite(car.x + car.y + car.z + car.speed + car.yaw), `${car.x}, ${car.z}`);
  assert.ok(hit > 1, `hit ${hit.toFixed(1)}`);
});
