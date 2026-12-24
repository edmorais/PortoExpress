// The computer works whole shifts in the real city, with the real car.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Autopilot } from '../src/car/autopilot.ts';
import { Car } from '../src/car/physics.ts';
import { Shift, seeded, type World } from '../src/game/shift.ts';
import { Streets } from '../src/game/streets.ts';
import { DEPOT, LANDMARKS, position } from '../src/places.ts';
import { address } from '../src/text/index.ts';
import { ground, manifest, roads, walls } from './city.ts';

const streets = new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes);
const world = (seed: number): World => ({ stops: streets.stops, landmarks: streets.landmarks, plan: (a, b) => roads.plan(a, b), random: seeded(seed) });

test('every address is beside its own street, on roads that lead everywhere', () => {
  assert.ok(streets.stops.length > 5000, `${streets.stops.length} addresses`);
  assert.equal(streets.landmarks.length, LANDMARKS.length);
  const wrong = streets.stops.filter((s) => !roads.nearest(s.x, s.z, 9, true));
  console.log(`addresses: ${streets.stops.length}, not reachable: ${wrong.length} ${wrong.slice(0, 5).map(address).join(' | ')}`);
  for (const l of streets.landmarks) console.log(`  ${address(l)}: ${l.street}, ${Math.hypot(l.x - l.doorX, l.z - l.doorZ).toFixed(0)} m away`);
  assert.equal(wrong.length, 0);
});

test('the computer can work a shift', () => {
  const lines: string[] = [], bad: number[] = [];
  for (const [seed, cruise] of [[1, 14], [2, 14], [3, 14], [4, 19], [5, 19], [6, 11]]) {
    const car = new Car(), depot = position(DEPOT, manifest.origin), p = roads.nearest(depot.x, depot.z, 60, true)!;
    car.place(p.x, p.z, Math.atan2(-p.dx, -p.dz), p.y);
    const shift = new Shift(world(seed), car);
    let pilot: Autopilot | null = null, target = null, slowest = 0, since = 0, distance = 0, longest = 0;
    for (let t = 0; shift.phase !== 'over' && t < 1200; t += 1 / 120) {
      if (shift.target !== target) {
        target = shift.target; car.load = shift.load;
        const began = performance.now(), route = roads.route(car, target)!;
        slowest = Math.max(slowest, performance.now() - began);
        pilot = new Autopilot(route, cruise); since = t;
      }
      car.step(1 / 120, pilot!.drive(car, 1 / 120), walls, ground);
      if (car.impact > 2) shift.hit(car.impact);
      const began = performance.now();
      shift.update(1 / 120, car);
      longest = Math.max(longest, performance.now() - began);
      distance += Math.abs(car.speed) / 120;
      if (t - since > 400) { lines.push(`  stuck at ${car.x.toFixed(0)},${car.z.toFixed(0)} on the way to ${address(target)} (${target.x},${target.z})`); break; }
    }
    lines.push(`shift ${seed}, up to ${(cruise * 3.6).toFixed(0)} km/h: €${shift.money.toFixed(2)}, ${shift.results.length} packages, ${(distance / 1000).toFixed(1)} km, choosing a package ${longest.toFixed(0)} ms, route ${slowest.toFixed(0)} ms`);
    for (const { job, pay, tip } of shift.results) lines.push(`    ${job.item.id} to ${address(job.to)}: ${(job.metres / 1000).toFixed(1)} km, ${job.left.toFixed(0)} of ${job.limit} s left, ${(job.condition * 100).toFixed(0)}%, €${pay.toFixed(2)} + ${tip.toFixed(2)}`);
    if (shift.phase !== 'over' || shift.results.length < 2) bad.push(seed);
  }
  console.log(lines.join('\n'));
  assert.deepEqual(bad, []);
});
