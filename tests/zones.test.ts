// People in pedestrian streets, on squares and on paths, and the plain blocks for bus stops and other small buildings.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UNIT } from '../src/city/tileFormat.ts';
import { seeded } from '../src/game/shift.ts';
import { sights } from '../src/people/bustle.ts';
import { People, type Driver, type Person } from '../src/people/people.ts';
import { Walks } from '../src/people/walks.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import type { Body } from '../src/traffic/traffic.ts';
import { bustle, crossings, ground, limit, manifest, roads, terrain, tiles, walls, water, zones } from './city.ts';

const DT = 1 / 30, walks = new Walks(new Lanes(roads, limit, walls), ground, walls, water, limit, zones, crossings), first = roads.kinds.length;
const driver = (x: number, z: number, y: number): Driver => ({ x, y, z, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8, turn: 0, horn: false });
const inside = (p: Person, c: Body) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z; return Math.abs(dx * k - dz * s) < c.wide && Math.abs(dx * s + dz * k) < c.long && Math.abs(p.y - c.y) < 2; };
const length = (e: number) => { const [x0, , z0, x1, , z1] = walks.ends(e); return Math.hypot(x1 - x0, z1 - z0); };
/** As many people as the game has at its best level, in the middle of the day. */
const busy = bustle(), full = (p: People) => Object.assign(p, { bustle: busy, most: 110, reach: 120, hour: 13 });
const crowds = sights(manifest.origin);
// where they are, and how many people there should be at least
const STREETS = [{ name: 'Rua de Cedofeita', x: 1608, z: 1350, many: 40 }, { name: 'Rua de Santa Catarina', x: 2564, z: 1360, many: 40 }, { name: 'Rua das Flores', x: 1994, z: 2050, many: 45 }, { name: 'Ribeira', x: 1952, z: 2446, many: 40 }];

test('pedestrian streets, squares and paths can be walked along', () => {
  const all = [0, 0, 0], free = [0, 0, 0];
  let places = 0, off = 0;
  for (let i = 0; i < zones.kinds.length; i += 7) {
    const e = first + i, [x0, , z0, x1, , z1] = walks.ends(e), long = length(e), kind = zones.kinds[i];
    if (long < 2 || !limit.inside((x0 + x1) / 2, (z0 + z1) / 2)) continue;
    const lists = [walks.side(e, 1), walks.side(e, -1)];
    all[kind] += long;
    if (lists.some((l) => l.some(Boolean))) free[kind] += long;
    for (const p of lists.flat()) if (p) { places++; if (Math.abs(ground.surface(p.x, p.z, p.y + 1) - p.y) > 0.2) off++; }
  }
  const share = all.map((a, k) => free[k] / a);
  console.log(`free: streets ${(share[0] * 100).toFixed(0)}%, squares ${(share[1] * 100).toFixed(0)}%, paths ${(share[2] * 100).toFixed(0)}%; ${off} of ${places} places are beside a ledge`);
  assert.ok(share[0] > 0.78 && share[1] > 0.9 && share[2] > 0.9);
  assert.ok(places > 5000 && off / places < 0.003);
});

for (const { name, x, z, many } of STREETS) test(`people are out and about in ${name}`, () => {
  const away = driver(x, z, terrain.at(x, z) - 50), TIMES = 12; // chance places the people, so one try says little
  let start = 0, end = 0, all = 0, through = 0, far = 0, seen = 0, went = 0;
  for (let time = 1; time <= TIMES; time++) {
    const people = full(new People(walks, ground, walls, crowds, seeded(time)));
    people.fill(away);
    const there = () => people.all.filter((p) => walks.zone(p.from.edge) === 0 || walks.zone(p.from.edge) === 1).length;
    const before = new Map<Person, [number, number]>();
    start += there() / TIMES;
    for (let f = 0; f < 30 / DT; f++) {
      people.step(DT, away, [], [], () => false);
      for (const p of people.all) {
        const o = before.get(p);
        if (o) { const d = Math.hypot(p.x - o[0], p.z - o[1]); went += d; if (d > 1e-4 && walls.firstHit(o[0], o[1], p.x, p.z, p.y + 0.5) < 1) through++; }
        before.set(p, [p.x, p.z]);
        if (f % 10 === 0) { seen++; if (Math.abs(ground.surface(p.x, p.z, p.y + 1) - p.y) > 0.7) far++; }
      }
    }
    end += there() / TIMES;
    all += people.all.length / TIMES;
  }
  console.log(`${name}: ${all.toFixed(0)} people, ${start.toFixed(1)} of them where no cars go, ${end.toFixed(1)} after half a minute; ${through} times through a wall in ${TIMES} tries, ${far} of ${seen} times off the ground`);
  assert.ok(Math.min(start, end) >= many, `only ${start} and ${end} people`);
  assert.ok(through / TIMES <= 4, `${through} times through a wall`);
  assert.ok(far / seen < 0.02, `${far} of ${seen} times above or below the ground`);
  assert.ok(went / TIMES / all > 10, 'they hardly walk');
});

test('nobody is hit when a car drives through a pedestrian street', () => {
  let fled = 0, metres = 0;
  for (const { name, x, z } of STREETS) for (const v of [4, 10, 18, 28]) {
    const random = seeded(v), people = full(new People(walks, ground, walls, crowds, seeded(3))), near = [...zones.within(x - 60, z - 60, x + 60, z + 60)].filter((i) => zones.kinds[i] === 0 && length(first + i) > 8);
    assert.ok(near.length, `no pedestrian street in ${name}`);
    // up and down along the pieces of the street, always on to one that begins where the last one ends
    let i = near[Math.floor(random() * near.length)], end = 1;
    const at = (n: number) => [zones.points[n * 2], zones.points[n * 2 + 1], zones.y[n]] as const, [sx, sz, sy] = at(zones.pieces[i * 2]), car = driver(sx, sz, sy), scared = new Set<Person>();
    people.fill(car);
    for (let f = 0; f < 10 / DT; f++) {
      const n = zones.pieces[i * 2 + end], [tx, tz] = at(n), dx = tx - car.x, dz = tz - car.z;
      if (Math.hypot(dx, dz) < Math.max(1.5, v * DT * 1.5)) { const on = zones.at(n).filter((k) => k !== i); if (on.length) i = on[Math.floor(random() * on.length)]; end = zones.pieces[i * 2] === n ? 1 : 0; }
      let a = Math.atan2(-dx, -dz) - car.yaw; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
      car.turn = Math.max(-2.2, Math.min(2.2, a * 5)); car.yaw += car.turn * DT; car.vx = -Math.sin(car.yaw) * v; car.vz = -Math.cos(car.yaw) * v;
      car.x += car.vx * DT; car.z += car.vz * DT; car.y = terrain.at(car.x, car.z); metres += v * DT;
      people.step(DT, car, [], [], () => false);
      people.cries.length = 0;
      for (const p of people.all) if (p.state !== 'inside') { assert.ok(!inside(p, car), `${name}: hit somebody at ${v} m/s who was in the state ${p.state}`); if (p.state === 'flee') scared.add(p); }
    }
    fled += scared.size;
  }
  console.log(`${metres.toFixed(0)} m driven, ${fled} people had to jump`);
  assert.ok(fled > 60, `only ${fled} had to jump`);
});

test('stops, kiosks and roofs on posts are low blocks without windows', () => {
  const BLANK = 5, CLOSED = 3;
  // the stops in the middle of Avenida da Boavista, a kiosk, and roofs of a petrol station and of railway platforms. Their
  // middle, how high they are at most, and how far away nothing else stands
  for (const [x, z, high, reach] of [[-1395, 81, 3.3, 10], [-726, 230, 3.3, 10], [-44, 382, 3.3, 10], [459, 491, 3.3, 10], [-1895, 230, 3.3, 6], [-1883, 213, 3.3, 6], [-2337, 461, 3.3, 6], [-2360, 461, 3.3, 6], [183, -89, 3.9, 4], [654, 750, 5.1, 8], [5147, -687, 5.1, 3]]) {
    let count = 0, top = -Infinity;
    for (const [ix, iz, { buildings: b }] of tiles) {
      const ox = (ix + 0.5) * manifest.tileSize, oz = (iz + 0.5) * manifest.tileSize;
      if (Math.max(Math.abs(ox - x), Math.abs(oz - z)) > manifest.tileSize / 2 + reach) continue;
      for (let i = 0; i < b.index.length; i += 3) {
        const c = [b.index[i], b.index[i + 1], b.index[i + 2]], p = c.map((k) => [ox + b.position[k * 4] * UNIT, b.position[k * 4 + 1] * UNIT, oz + b.position[k * 4 + 2] * UNIT]);
        const turn = p.map((a, k) => { const q = p[(k + 1) % 3]; return (q[0] - a[0]) * (z - a[2]) - (q[2] - a[2]) * (x - a[0]); });
        if (turn.every((t) => t > 0) || turn.every((t) => t < 0)) { count++; top = Math.max(top, ...p.map((q) => q[1])); } // the roof
        if (p.every((q) => Math.hypot(q[0] - x, q[2] - z) < reach)) for (const k of c) assert.ok(b.grid[k * 4 + 3] >= BLANK || (!b.grid[k * 4 + 2] && b.door[k * 4 + 2] === CLOSED), `a window at ${x}, ${z}`); // one floor, with a door at most
      }
    }
    assert.ok(count > 0, `nothing stands at ${x}, ${z}`);
    assert.ok(top - terrain.at(x, z) < high + 0.7, `${(top - terrain.at(x, z)).toFixed(1)} m high at ${x}, ${z}`);
  }
});
