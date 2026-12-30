// The round car park: its floors lie one above the other, cars can drive up to the roof on both ramps, nobody falls out, and packages go up there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ground, manifest, point, roads, terrain, tiles, tracks, walls, zones, limit, water } from './city.ts';
import { Autopilot } from '../src/car/autopilot.ts';
import { Car } from '../src/car/physics.ts';
import { IDS, VEHICLES } from '../src/car/vehicles.ts';
import { UNIT } from '../src/city/tileFormat.ts';
import { TunnelLamps } from '../src/city/tunnelLamps.ts';
import { Gps } from '../src/game/gps.ts';
import { RULES, seeded, Shift, type World } from '../src/game/shift.ts';
import { Streets } from '../src/game/streets.ts';
import { Walks } from '../src/people/walks.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Parked } from '../src/traffic/parked.ts';
import { KINDS } from '../src/traffic/traffic.ts';

const park = manifest.carPark!, STOREY = 3.5, DT = 1 / 120;
const streets = new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes);
const roof = streets.landmarks.find((l) => l.landmark === 'silo')!;
const own = [...roads.kinds.keys()].filter((e) => roads.carPark(e));
/** Angles from the south over the west, as in tools/car_park.py. */
const on = (degrees: number, r: number) => { const a = (degrees * Math.PI) / 180; return [park.x - r * Math.sin(a), park.z + r * Math.cos(a)] as const; };
/** Streets on all sides of the building: below, and at both ends of the street where the ramp from above begins. */
const OUTSIDE = { below: { x: 2490, z: 1160 }, above: { x: 2530, z: 1025 }, west: { x: 2380, z: 1012 } };

test('the car park has a floor every 3.5 m, all around', () => {
  assert.equal(roof.y, park.roof);
  for (let a = 7; a < 360; a += 15) for (const r of [14.5, 24, 30]) {
    const [x, z] = on(a, r), levels: number[] = [];
    for (let y = park.roof + 1; y > park.floor - 1;) { const h = ground.drawn(x, z, y); if (h < park.floor - 0.1) break; levels.push(h); y = h - 1; }
    // the undersides of the floors are found as well: they are 30 cm below the next one, so y skips them
    if (r > 20) assert.equal(levels.length, 7, `${levels.map((v) => v.toFixed(1))} at ${a}°, ${r} m`);
    for (let i = 1; i < levels.length; i++) assert.ok(levels[i - 1] - levels[i] > 2.4 + 0.3, `room for a van at ${a}°, ${r} m, ${levels[i].toFixed(1)}`);
    assert.ok(Math.abs(levels.at(-1)! - park.floor) < STOREY + 0.1, `the ground floor at ${a}°, ${r} m`);
  }
});

test('the old block of flats and the hill are gone from inside', () => {
  let inside = 0;
  for (const [ix, iz, tile] of tiles) {
    if (Math.abs((ix + 0.5) * 500 - park.x) > 300 || Math.abs((iz + 0.5) * 500 - park.z) > 300) continue;
    const { position: p, index: q } = tile.buildings, ox = (ix + 0.5) * 500, oz = (iz + 0.5) * 500;
    for (let i = 0; i < q.length; i += 3) if ([0, 1, 2].every((k) => Math.hypot(p[q[i + k] * 4] * UNIT + ox - park.x, p[q[i + k] * 4 + 2] * UNIT + oz - park.z) < 32)) inside++;
    for (let i = 0; i < tile.trees.length; i += 4) assert.ok(Math.hypot(tile.trees[i] * UNIT + ox - park.x, tile.trees[i + 2] * UNIT + oz - park.z) > 33, 'no tree inside');
  }
  assert.equal(inside, 0);
  const [x, z] = on(150, 28);
  assert.ok(terrain.at(x, z) > park.floor + 5, 'the hill is high there');
  assert.ok(ground.surface(x, z, park.floor + 1) < park.floor + 0.1);
});

for (const id of IDS) test(`up to the roof and down again: ${id}`, () => {
  const found: string[] = [];
  for (const [name, street] of Object.entries(OUTSIDE)) for (const up of [true, false]) {
    const from = up ? { ...street, y: undefined } : roof, to = up ? roof : street, plan = roads.plan(from, to)!, pilot = new Autopilot(plan.points, 9), car = new Car();
    car.vehicle = VEHICLES[id];
    car.place(...pilot.start, pilot.startYaw, from.y ?? roads.nearest(...pilot.start, 20)!.y);
    let searches = 0, t = 0, hardest = 0, jump = 0, last = car.y;
    const gps = new Gps((a, b) => { searches++; return roads.plan(a, b); });
    while (!pilot.done && t < 200) {
      car.step(DT, pilot.drive(car, DT), walls, ground);
      t += DT;
      if (Math.hypot(car.x - park.x, car.z - park.z) < 50) { hardest = Math.max(hardest, car.impact); jump = Math.max(jump, Math.abs(car.y - last)); }
      last = car.y;
      if (Math.round(t / DT) % 12 === 0) gps.update(0.1, car, to);
    }
    found.push(`${up ? 'up' : 'down'} ${name} ${Math.round(plan.metres)} m in ${Math.round(t)} s`);
    assert.ok(pilot.done, `${name}, ${up}: ends at ${[car.x, car.y, car.z].map(Math.round)}`);
    assert.ok(up ? Math.abs(car.y - park.roof) < 0.1 : car.y < park.floor + 10, `height ${car.y.toFixed(1)}`);
    assert.ok(hardest < 1, `touches a wall at ${hardest.toFixed(1)} m/s, ${name}, ${up}`);
    assert.ok(jump < 0.06, `a step of ${jump.toFixed(2)} m`);
    assert.equal(searches, 1, 'the GPS keeps its route from floor to floor');
  }
  console.log(`${id}: ${found.join(', ')}`);
});

test('nobody drives out through a wall, on any floor', () => {
  let worst = 0, tries = 0;
  for (let y = park.floor; y <= park.roof; y += STOREY) for (let a = 5; a < 360; a += 24) {
    if (y < park.floor + 4 && (a < 40 || a > 345)) continue; // the doors
    const [x, z] = on(a, 26), h = ground.surface(x, z, y + STOREY - 0.6), out = Math.atan2(-(x - park.x), -(z - park.z));
    if (Math.abs(h - (park.floor + 10.5)) < 3 && a > 200 && a < 250) continue; // the ramp from the street above
    for (const id of ['city', 'bigVan'] as const) {
      const car = new Car();
      car.vehicle = VEHICLES[id];
      car.place(x, z, out + (tries % 3 - 1) * 0.5, h);
      car.vx = -Math.sin(car.yaw) * 14; car.vz = -Math.cos(car.yaw) * 14;
      for (let i = 0; i < 240; i++) car.step(DT, { throttle: 1, brake: 0, steer: 0, handbrake: false }, walls, ground);
      worst = Math.max(worst, Math.hypot(car.x - park.x, car.z - park.z)); tries++;
      assert.ok(Math.hypot(car.x - park.x, car.z - park.z) < park.radius && car.y > park.floor - 0.1, `${id} gets out at ${a}°, height ${h.toFixed(1)}`);
    }
  }
  console.log(`${tries} cars against the parapets, furthest ${worst.toFixed(1)} m from the middle`);
});

test('its roads belong to the network, but only the player uses them', () => {
  const lanes = new Lanes(roads, limit, walls), walks = new Walks(lanes, ground, walls, water, limit, zones);
  assert.ok(own.length > 200 && own.every((e) => roads.connected(e)));
  for (const e of own) { assert.ok(!lanes.open[e * 2] && !lanes.open[e * 2 + 1], 'no traffic'); assert.ok(!walks.open(e), 'nobody walks on the ramps'); assert.equal(streets.of(e), park.name); }
  assert.ok(own.every((e) => !tracks || tracks.distance(...point(roads.edges[e * 2])) > 3));
  // without a height, everything is as it was: the street in front
  const p = roads.nearest(park.x + 5, park.z, 400, true)!;
  assert.ok(!roads.carPark(p.edge));
  assert.ok(roads.carPark(roads.nearest(roof.x, roof.z, 400, true, roof.y)!.edge));
  assert.ok(Math.abs(roads.nearest(roof.x, roof.z, 400, true, roof.y)!.y - park.roof) < 0.1);
  // and nobody is sent through it on the way to somewhere else
  const through = roads.plan(OUTSIDE.above, OUTSIDE.below)!;
  assert.ok(through.heights.every((h) => h === null), 'the way around the block');
});

test('a package for the roof is delivered on the roof, and not below it', () => {
  const world: World = { stops: streets.stops, landmarks: streets.landmarks, plan: (a, b) => roads.plan(a, b), random: seeded(3) };
  const shift = new Shift(world, OUTSIDE.below, 1);
  shift.jobs = [shift.jobs[0]]; shift.jobs[0].to = roof; shift.job = shift.jobs[0];
  const stay = (y: number) => { for (let i = 0; i < 20; i++) shift.update(0.1, { x: roof.x, z: roof.z, y, speed: 0 }); return shift.results.length; };
  assert.equal(stay(park.floor), 0, 'on the ground floor');
  assert.equal(stay(park.roof - STOREY), 0, 'one floor too low');
  assert.equal(stay(park.roof), 1);
  // the ring lies flat on the open terrace
  for (let a = 0; a < 6.28; a += 0.5) assert.ok(Math.abs(ground.surface(roof.x + Math.cos(a) * (RULES.radius - 2), roof.z + Math.sin(a) * (RULES.radius - 2), park.roof + 1.5) - park.roof) < 0.1);
  assert.ok(walls.firstHit(roof.x, roof.z, roof.doorX, roof.doorZ, park.roof + 1.2) > 0.7, 'the door is close');
  let some = 0;
  for (let seed = 0; seed < 40 && !some; seed++) { const s = new Shift({ ...world, random: seeded(seed) }, OUTSIDE.below, 5); if (s.jobs.some((j) => j.to === roof)) some++; for (const j of s.jobs) assert.ok(j.to !== roof || j.metres > 200); }
  const far = streets.stops.find((s) => Math.hypot(s.x - roof.x, s.z - roof.z) > 700 && Math.hypot(s.x - roof.x, s.z - roof.z) < 900)!;
  const seconds = roads.plan(far, roof)!.seconds;
  assert.ok(seconds > 60 && seconds < RULES.slowest, `${seconds.toFixed(0)} s from ${far.street}`);
});

test('cars are parked in the lines, and only near the player\'s floor', () => {
  const parked = new Parked(new Lanes(roads, limit, walls), ground, walls, limit, [], undefined, park.places);
  const inside = () => parked.cars.filter((c) => Math.hypot(c.x - park.x, c.z - park.z) < park.radius);
  parked.update(park.x, park.z, 1);
  assert.equal(inside().length, 0, 'without a height there are none');
  parked.update(park.x, park.z, 2, park.floor + 12);
  const cars = inside();
  assert.ok(cars.length > 30 && cars.length < 130, `${cars.length} cars`);
  for (const c of cars) {
    assert.ok(Math.abs(c.y - park.floor - 12) < 5.1);
    assert.ok(Math.abs(ground.surface(c.x, c.z, c.y + 1) - c.y) < 0.12, 'on the floor');
    for (const o of cars) if (o !== c && Math.abs(o.y - c.y) < 1) assert.ok(Math.hypot(o.x - c.x, o.z - c.z) > KINDS[c.kind].wide + KINDS[o.kind].wide, 'beside each other');
    let free = true;
    for (const d of [-c.long, 0, c.long]) for (const s of [-c.wide, c.wide]) {
      const x = c.x - Math.sin(c.yaw) * d + Math.cos(c.yaw) * s, z = c.z - Math.cos(c.yaw) * d - Math.sin(c.yaw) * s;
      if (walls.firstHit(c.x, c.z, x, z, c.y + 0.6) < 1) free = false;
    }
    assert.ok(free, `a car stands in a wall at ${[c.x, c.y, c.z].map((v) => v.toFixed(1))}`);
  }
});

test('its lamps shine on the cars, and not on the roof', () => {
  const lamps = new TunnelLamps(roads, { along: [] }, park), at = (a: number, r: number, y: number) => lamps.shine(...on(a, r), y);
  assert.ok(at(10, 14.5, park.floor + 4) > 0.9 && at(20, 14.5, park.floor + 4) < 0.6, 'one after 20 degrees');
  assert.equal(at(10, 26, park.roof), 0);
  assert.equal(at(10, 40, park.floor), 0);
});
