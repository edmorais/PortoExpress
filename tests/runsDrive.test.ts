// The computer drives all timed runs, with the first car of the game as it leaves the garage. The medal times come from here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Autopilot } from '../src/car/autopilot.ts';
import { Car } from '../src/car/physics.ts';
import { VEHICLES } from '../src/car/vehicles.ts';
import { COURSES, gateAt, medalOf, Run, type Course } from '../src/game/runs.ts';
import { Streets } from '../src/game/streets.ts';
import { fit } from '../src/game/upgrades.ts';
import { ground, manifest, roads, walls } from './city.ts';

const streets = new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes);

function drive(c: Course, cruise: number) {
  const gates = c.gates.map((g) => gateAt(g, roads, streets)), points = gates.slice(1).flatMap((g, i) => roads.plan(gates[i], g)!.points);
  // it brakes at the end of its route, so that has to be a little further on
  const [[ax, az], [bx, bz]] = [points[points.length - 2], points[points.length - 1]], l = Math.hypot(bx - ax, bz - az) || 1;
  const pilot = new Autopilot([...points, [bx + ((bx - ax) / l) * 40, bz + ((bz - az) / l) * 40]], cruise), car = new Car(), { power, topSpeed, grip, braking } = fit({}, 'hatch');
  car.vehicle = VEHICLES.hatch;
  Object.assign(car.tune, { power, topSpeed, grip, braking });
  car.place(...pilot.start, pilot.startYaw, roads.nearest(...pilot.start, 20, true, gates[0].y)!.y);
  const run = new Run(c, gates, null);
  for (let t = 0; !run.finished && t < 1200; t += 1 / 120) { if (run.free) car.step(1 / 120, pilot.drive(car, 1 / 120), walls, ground); run.update(1 / 120, car); }
  return run;
}

for (const c of COURSES) test(`${c.id}: gold for driving fast, bronze for driving calmly`, () => {
  // on the motorway only the engine sets a limit
  const quick = drive(c, c.id === 'ring' ? 36 : 24), calm = drive(c, c.id === 'ring' ? 22 : 14);
  console.log(`${c.id}: ${quick.time.toFixed(1)} s and ${calm.time.toFixed(1)} s, for ${c.times.join(', ')} s`);
  assert.ok(quick.finished && calm.finished);
  assert.equal(medalOf(c, quick.time), 'gold');
  assert.equal(medalOf(c, calm.time), 'bronze');
});
