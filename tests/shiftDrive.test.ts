// The computer works whole shifts in the real city, with the real car.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Autopilot } from '../src/car/autopilot.ts';
import { Car } from '../src/car/physics.ts';
import { VEHICLES, type VehicleId } from '../src/car/vehicles.ts';
import { fit } from '../src/game/upgrades.ts';
import { Shift, seeded, type World } from '../src/game/shift.ts';
import { Streets } from '../src/game/streets.ts';
import { DEPOTS, LANDMARKS, position } from '../src/places.ts';
import { address } from '../src/text/index.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Parked } from '../src/traffic/parked.ts';
import { knock, NORMAL_TRAFFIC, TRAFFIC, Traffic } from '../src/traffic/traffic.ts';
import { crossings, ground, limit, manifest, roads, walls } from './city.ts';

const streets = new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes);
const world = (seed: number): World => ({ stops: streets.stops, landmarks: streets.landmarks, plan: (a, b) => roads.plan(a, b), random: seeded(seed) });

/** A new car or van, as it leaves the garage. */
function take(id: VehicleId) {
  const car = new Car(), { power, topSpeed, grip, braking } = fit({}, id);
  car.vehicle = VEHICLES[id];
  Object.assign(car.tune, { power, topSpeed, grip, braking });
  return car;
}

test('every address is beside its own street, on roads that lead everywhere', () => {
  assert.ok(streets.stops.length > 5000, `${streets.stops.length} addresses`);
  assert.equal(streets.landmarks.length, LANDMARKS.length);
  const wrong = streets.stops.filter((s) => !roads.nearest(s.x, s.z, 9, true));
  console.log(`addresses: ${streets.stops.length}, not reachable: ${wrong.length} ${wrong.slice(0, 5).map(address).join(' | ')}`);
  for (const l of streets.landmarks) console.log(`  ${address(l)}: ${l.street}, ${Math.hypot(l.x - l.doorX, l.z - l.doorZ).toFixed(0)} m away`);
  assert.equal(wrong.length, 0);
});

test('the computer can work a shift, with every car and van', () => {
  const lines: string[] = [], bad: number[] = [];
  for (const [seed, cruise, id, day] of [[1, 14, 'hatch', 1], [2, 14, 'hatch', 1], [3, 14, 'hatch', 1], [4, 19, 'hatch', 1], [5, 19, 'hatch', 1], [6, 11, 'hatch', 1], [7, 17, 'city', 3], [8, 17, 'estate', 3], [9, 17, 'van', 3], [10, 17, 'bigVan', 3]] as const) {
    const car = take(id), from = DEPOTS[seed % DEPOTS.length], depot = position(from, manifest.origin), p = roads.nearest(depot.x, depot.z, 60, true)!;
    car.place(p.x, p.z, Math.atan2(-p.dx, -p.dz), p.y);
    const shift = new Shift(world(seed), car, day, fit({}, id));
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
    lines.push(`shift ${seed} from ${from.id}, ${id}, up to ${(cruise * 3.6).toFixed(0)} km/h: €${shift.money.toFixed(2)}, ${shift.results.length} packages, ${(distance / 1000).toFixed(1)} km, choosing a package ${longest.toFixed(0)} ms, route ${slowest.toFixed(0)} ms`);
    for (const { job, pay, tip } of shift.results) lines.push(`    ${job.item.id} to ${address(job.to)}: ${(job.metres / 1000).toFixed(1)} km, ${job.left.toFixed(0)} of ${job.limit} s left, ${(job.condition * 100).toFixed(0)}%, €${pay.toFixed(2)} + ${tip.toFixed(2)}`);
    if (shift.phase !== 'over' || shift.results.length < 2) bad.push(seed);
  }
  console.log(lines.join('\n'));
  assert.deepEqual(bad, []);
});

test('packages arrive in time through traffic, even without overtaking', () => {
  const lanes = new Lanes(roads, limit, walls), depots = DEPOTS.map((d) => position(d, manifest.origin));
  /** The route in the right-hand lane instead of the middle of the road. */
  const keepRight = (route: [number, number][]) => {
    const out: [number, number][] = [route[0]];
    for (let i = 1; i < route.length; i++) {
      const [a, b] = [route[i - 1], route[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 6), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
      for (let k = 0; k < n; k++) {
        const x = a[0] + (dx * l * (k + 0.5)) / n, z = a[1] + (dz * l * (k + 0.5)) / n, e = roads.nearest(x, z, 4)?.edge;
        if (e === undefined) { out.push([x, z]); continue; }
        const p = roads.nearest(x, z, 4)!, run = e * 2 + (p.dx * dx + p.dz * dz < 0 ? 1 : 0), off = lanes.offset(run, lanes.lanes(run) - 1);
        out.push([x - dz * off, z + dx * off]);
      }
    }
    return [...out, route[route.length - 1]];
  };
  const lines: string[] = [];
  let packages = 0, late = 0, whole = 0;
  for (const [seed, cruise, id, day] of [[1, 14, 'hatch', 1], [2, 14, 'hatch', 1], [3, 17, 'hatch', 1], [4, 17, 'hatch', 1], [5, 15, 'van', 3], [6, 15, 'bigVan', 3]] as const) {
    const car = take(id), depot = depots[seed % depots.length], p = roads.nearest(depot.x, depot.z, 60, true)!, random = seeded(seed);
    car.place(p.x, p.z, Math.atan2(-p.dx, -p.dz), p.y);
    const me = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, long: car.vehicle.body[1], wide: car.vehicle.body[0] }, look = () => Object.assign(me, { x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: car.vx, vz: car.vz });
    const shift = new Shift(world(seed), car, day, fit({}, id)), traffic = new Traffic(lanes, ground, random), parked = new Parked(lanes, ground, walls, limit, depots, crossings);
    traffic.most = TRAFFIC[NORMAL_TRAFFIC]; traffic.crossings = crossings; traffic.fill(look()); traffic.clear(car.x, car.z, 9);
    let pilot: Autopilot | null = null, target = null, hits = 0, was = 0, waited = 0, standing = 0, wedged = 0, rescued = 0, from = [car.x, car.z];
    for (let i = 0; shift.phase !== 'over' && i < 120 * 1000; i++) {
      if (shift.target !== target) { target = shift.target; car.load = shift.load; pilot = new Autopilot(keepRight(roads.route(car, target)!), cruise); }
      const fx = -Math.sin(car.yaw), fz = -Math.cos(car.yaw), need = 5.5 + car.speed * 0.6 + car.speed ** 2 / 14;
      // brakes for whatever is ahead, unless it has stood there for long: then it pushes on
      const blocked = traffic.cars.some((o) => { const u = (o.x - car.x) * fx + (o.z - car.z) * fz, v = (o.z - car.z) * fx - (o.x - car.x) * fz; return Math.abs(o.y - car.y) < 3 && u > 0 && u < need && Math.abs(v) < 1.9; });
      standing = blocked && Math.abs(car.speed) < 0.5 ? standing + 1 / 120 : Math.max(0, standing - 1 / 240);
      const waits = blocked && standing < 12, c = pilot!.drive(car, waits ? 0 : 1 / 120); // waiting is not being stuck
      if (waits) { c.throttle = 0; c.brake = car.speed > 0.3 ? 1 : 0; c.handbrake = car.speed <= 0.3; waited += 1 / 120; }
      // wedged into a corner, it does what a player does: back to the road
      if (Math.hypot(car.x - from[0], car.z - from[1]) > 8) { from = [car.x, car.z]; wedged = 0; } else if (!waits) wedged += 1 / 120;
      if (wedged > 15) {
        const p = roads.nearest(car.x, car.z, 60, true, car.y)!, ahead = -Math.sin(car.yaw) * p.dx - Math.cos(car.yaw) * p.dz < 0 ? -1 : 1;
        car.place(p.x, p.z, Math.atan2(-p.dx * ahead, -p.dz * ahead), p.y); wedged = 0; rescued++;
      }
      car.step(1 / 120, c, walls, ground);
      traffic.bump(car);
      for (const o of parked.cars) if (Math.abs(o.x - car.x) < 6 && Math.abs(o.z - car.z) < 6) knock(car, o);
      if (car.impact > 2) { shift.hit(car.impact); if (was <= 2) hits++; }
      was = car.impact;
      shift.update(1 / 120, car);
      if (i % 4 === 3) { traffic.step(1 / 30, look(), (x, _, z) => Math.hypot(x - car.x, z - car.z) < 130); parked.update(car.x, car.z, 1); }
    }
    lines.push(`shift ${seed} from ${DEPOTS[seed % depots.length].id}, ${id}, up to ${(cruise * 3.6).toFixed(0)} km/h: €${shift.money.toFixed(2)}, ${shift.results.length} packages, ${hits} bumps, ${rescued} times back to the road, ${waited.toFixed(0)} s behind others`);
    for (const { job } of shift.results) { packages++; if (job.left < 0) late++; whole += job.condition; lines.push(`    ${job.item.id}: ${(job.metres / 1000).toFixed(1)} km, ${job.left.toFixed(0)} of ${job.limit} s left, ${(job.condition * 100).toFixed(0)}%`); }
  }
  console.log(`${lines.join('\n')}\n${packages} packages, ${late} late, ${((100 * whole) / packages).toFixed(0)}% whole`);
  assert.ok(packages >= 8, `${packages} packages`);
  // this driver never overtakes: over 18 shifts about a third is late, and a few shifts can be off by a sixth either way
  assert.ok(late <= packages / 2, `${late} of ${packages} late`);
});
