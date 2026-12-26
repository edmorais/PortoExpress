// The player cannot get to where the city ends: everything stops at the line in data/map-limit.json. Needs public/city (npm run map).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { edges, follow, ground, kinds, limit, links, manifest, nodes, point, roads, terrain, tiles, walls, water } from './city.ts';
import { UNIT, WATER } from '../src/city/tileFormat.ts';
import { Streets } from '../src/game/streets.ts';
import { LANDMARKS, PLACES, position } from '../src/places.ts';
import { Autopilot } from '../src/car/autopilot.ts';
import { Car, TUNING } from '../src/car/physics.ts';
import { IDS, VEHICLES } from '../src/car/vehicles.ts';
import { fit, readOwned } from '../src/game/upgrades.ts';

/** Everything from the workshop, in the fastest of them, the smallest and the largest. */
const CARS = (['estate', 'city', 'bigVan'] as const).map((id) => ({ vehicle: VEHICLES[id], tune: fit(readOwned('all'), id) }));
assert.equal(Math.max(...IDS.map((id) => VEHICLES[id].topSpeed)), VEHICLES.estate.topSpeed);

const line = limit.line, DT = 1 / 120;
const corners: [number, number][] = [];
for (let i = 0; i < line.length; i += 2) corners.push([line[i], line[i + 1]]);

const list = (l: string[]) => l.slice(0, 8).join(' | ');

test('the roads that are connected are the ones inside', () => {
  const out: string[] = [], lost: string[] = [];
  let inside = 0, km = 0;
  for (let e = 0; e < kinds.length; e++) {
    const [ax, az] = point(edges[e * 2]), [bx, bz] = point(edges[e * 2 + 1]), x = (ax + bx) / 2, z = (az + bz) / 2, length = Math.hypot(bx - ax, bz - az);
    if (limit.inside(x, z)) {
      inside += length;
      if (!roads.connected(e)) { km += length; if (length > 60) lost.push(`${manifest.classes[kinds[e]]} ${x.toFixed(0)},${z.toFixed(0)}`); }
    } else if (roads.connected(e) && limit.distance(x, z) > 1) out.push(`${manifest.classes[kinds[e]]} ${x.toFixed(0)},${z.toFixed(0)}`);
  }
  console.log(`roads inside: ${(inside / 1000).toFixed(0)} km, of which not connected ${(km / 1000).toFixed(1)} km: ${list(lost)}`);
  assert.equal(out.length, 0, `connected roads outside: ${list(out)}`);
  assert.ok(km / inside < 0.01, 'the line cuts off a part of the city');
});

test('every place, landmark and address is inside', () => {
  for (const p of [...PLACES, ...LANDMARKS]) { const { x, z } = position(p, manifest.origin); assert.ok(limit.inside(x, z), p.id); }
  const data = JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8'));
  const streets = new Streets(data, roads, manifest.origin, manifest.classes);
  assert.equal(streets.landmarks.length, LANDMARKS.length);
  for (const s of [...streets.stops, ...streets.landmarks]) assert.ok(limit.inside(s.x, s.z), `${s.street} ${s.number}`);
  console.log(`addresses: ${streets.stops.length} of ${data.stops.length / 6}`);
  assert.ok(streets.stops.length > 9000);
});

/** Where the roads end at the line. */
const ends = [...links].filter(([n, l]) => l.length === 1 && roads.connected(l[0]) && limit.distance(...point(n)) < 0.3);

test('no car gets through at the end of a road, however fast', () => {
  const through: string[] = [];
  let near = 0, runs = 0, steps = 0;
  for (const [n, [e]] of ends) {
    const back = [n, ...follow(e, n, 90)] as [number, ...[number, number][]], path = [point(n), ...back.slice(1) as [number, number][]].reverse();
    while (path.length > 2 && limit.distance(...path[0]) < 4) path.shift(); // the other end can be at a barrier too
    const [ax, az] = path[path.length - 2], [bx, bz] = path[path.length - 1], d = Math.hypot(bx - ax, bz - az) || 1;
    for (let k = 1; k < 8; k++) path.push([bx + ((bx - ax) / d) * 10 * k, bz + ((bz - az) / d) * 10 * k]);
    const height = roads.nearest(...path[0], 12)?.y;
    let least = Infinity;
    for (const [side, { vehicle, tune }] of [[-1, CARS[0]], [1, CARS[0]], [runs % 8 < 4 ? 1 : -1, CARS[1]], [runs % 8 < 4 ? -1 : 1, CARS[2]]] as const) {
      const pilot = new Autopilot(path, TUNING.topSpeed * tune.topSpeed), car = new Car();
      car.vehicle = vehicle;
      Object.assign(car.tune, tune);
      car.place(...pilot.start, pilot.startYaw, height);
      car.vx = -Math.sin(car.yaw) * 15; car.vz = -Math.cos(car.yaw) * 15;
      runs++;
      for (let t = 0, there = 0; t < 14 && there < 2.5; t += DT, steps++) {
        const away = Math.hypot(car.x - bx, car.z - bz);
        least = Math.min(least, away);
        if (away < 4 || there) there += DT;
        // at the barrier: along it, looking for a gap
        car.step(DT, there > 0.4 ? { throttle: 1, brake: 0, steer: side, handbrake: false } : pilot.drive(car, DT), walls, ground);
        if (water.at(car.x, car.z) && car.y < WATER + 1.2 && !roads.onRoad(car.x, car.z, 3)) break; // in the water, where the game puts it back on the road
        if (limit.passed(car.x, car.z) && !water.at(car.x, car.z)) { through.push(`${manifest.classes[kinds[e]]} ${bx.toFixed(0)},${bz.toFixed(0)} height ${nodes[n * 3 + 2].toFixed(1)}`); break; }
      }
    }
    if (least < 5) near++;
  }
  console.log(`road ends ${ends.length}, reached by the test car ${near}, runs ${runs}, steps ${steps}, through: ${through.length} ${list(through)}`);
  assert.ok(ends.length > 100);
  assert.ok(near > ends.length * 0.9);
  assert.equal(through.length, 0);
});

test('motorways turn back into the city', () => {
  const { turns } = JSON.parse(readFileSync(new URL('../data/map-limit.json', import.meta.url), 'utf8')) as { turns: { road: string }[] };
  const nearest = ([x, z]: [number, number]) => { let best = -1, least = 2; for (const n of links.keys()) { const d = Math.hypot(nodes[n * 3] - x, nodes[n * 3 + 1] - z); if (d < least) { least = d; best = n; } } return best; };
  assert.equal(manifest.turns.length, turns.length);
  for (const [i, { road }] of turns.entries()) {
    const points = manifest.turns[i]; // they moved a little together with the motorway
    const a = points[0], b = points[points.length - 1], m = points[points.length >> 1], ux = (a[0] + b[0]) / 2 - m[0], uz = (a[1] + b[1]) / 2 - m[1];
    const inward = (p: [number, number]) => {   // along the motorway, away from the line
      const n = nearest(p);
      assert.ok(n >= 0, `${road}: no road at ${p}`);
      const [x, z] = point(n), way = (e: number) => { const [u, v] = point(edges[e * 2] === n ? edges[e * 2 + 1] : edges[e * 2]); return ((u - x) * ux + (v - z) * uz) / Math.hypot(u - x, v - z); };
      return follow(links.get(n)!.reduce((p, q) => (way(q) > way(p) ? q : p)), n, 90);
    };
    const pilot = new Autopilot([...inward(a).reverse(), ...points, ...inward(b)], 25), car = new Car();
    car.place(...pilot.start, pilot.startYaw, roads.nearest(...pilot.start, 12)?.y);
    let t = 0, hit = 0;
    for (; t < 60 && !pilot.done; t += DT) { car.step(DT, pilot.drive(car, DT), walls, ground); hit = Math.max(hit, car.impact); car.impact = 0; }
    console.log(`turn ${road}: ${pilot.length.toFixed(0)} m in ${t.toFixed(0)} s, hardest hit ${hit.toFixed(1)}`);
    assert.ok(pilot.done && !pilot.recoveries && hit < 2, road);
  }
});

test('there is no way out between the roads either', () => {
  const cell = 0.4, size = manifest.tileSize, margin = 12, n = Math.round((size + 2 * margin) / cell), out: string[] = [];
  const near = new Set<string>();
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % corners.length], k = Math.ceil(Math.hypot(bx - ax, bz - az) / 20);
    for (let j = 0; j <= k; j++) near.add(`${Math.floor((ax + ((bx - ax) * j) / k) / size)}_${Math.floor((az + ((bz - az) * j) / k) / size)}`);
  });
  const shut = new Uint8Array(n * n), stack = new Int32Array(n * n);
  let reached = 0, areas = 0;
  for (const id of near) {
    const [ix, iz] = id.split('_').map(Number), x0 = ix * size - margin, z0 = iz * size - margin, side = n * cell;
    // 1: a wall that a car on the ground would touch
    shut.fill(0);
    for (const [tx, tz, tile] of tiles) {
      if (Math.abs(tx - ix) > 1 || Math.abs(tz - iz) > 1) continue;
      const w = tile.walls, ox = (tx + 0.5) * size - x0, oz = (tz + 0.5) * size - z0, r = VEHICLES.city.radius;
      for (let o = 0; o < w.length; o += 6) {
        const ax = ox + w[o] * UNIT, az = oz + w[o + 1] * UNIT, bx = ox + w[o + 2] * UNIT, bz = oz + w[o + 3] * UNIT;
        if (Math.max(ax, bx) < -r || Math.min(ax, bx) > side + r || Math.max(az, bz) < -r || Math.min(az, bz) > side + r) continue;
        const g = terrain.at((ax + bx) / 2 + x0, (az + bz) / 2 + z0);
        if (w[o + 4] * UNIT > g + TUNING.bodyHigh || w[o + 5] * UNIT < g + TUNING.bodyLow) continue;
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
        for (let j = Math.max(0, Math.floor((Math.min(az, bz) - r) / cell)); j <= Math.min(n - 1, (Math.max(az, bz) + r) / cell); j++)
          for (let i = Math.max(0, Math.floor((Math.min(ax, bx) - r) / cell)); i <= Math.min(n - 1, (Math.max(ax, bx) + r) / cell); i++) {
            const x = (i + 0.5) * cell - ax, z = (j + 0.5) * cell - az, t = Math.max(0, Math.min(1, (x * ex + z * ez) / l2));
            if ((x - ex * t) ** 2 + (z - ez * t) ** 2 < r * r) shut[j * n + i] = 1;
          }
      }
    }
    // from all roads inside, wherever a car can go on the ground
    let top = 0;
    const visit = (i: number, j: number) => {
      if (i < 0 || j < 0 || i >= n || j >= n || shut[j * n + i]) return;
      shut[j * n + i] = 1;
      if (water.at(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell)) return;
      stack[top++] = j * n + i;
    };
    for (const e of roads.within(x0, z0, x0 + side, z0 + side)) {
      const a = edges[e * 2], [ax, az] = point(a), [bx, bz] = point(edges[e * 2 + 1]), x = (ax + bx) / 2, z = (az + bz) / 2;
      if (roads.connected(e) && Math.abs(nodes[a * 3 + 2]) + Math.abs(nodes[edges[e * 2 + 1] * 3 + 2]) < 0.4 && limit.distance(x, z) > 1.5) visit(Math.floor((x - x0) / cell), Math.floor((z - z0) / cell));
    }
    let where = '';
    while (top) {
      const k = stack[--top], i = k % n, j = (k - i) / n;
      reached++;
      if (!where && limit.passed(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell)) where = `${(x0 + i * cell).toFixed(0)},${(z0 + j * cell).toFixed(0)}`;
      visit(i + 1, j); visit(i - 1, j); visit(i, j + 1); visit(i, j - 1);
    }
    areas++;
    if (where) out.push(where);
  }
  console.log(`looked for ways out in ${areas} squares, ${(reached * cell * cell / 1e6).toFixed(1)} km² within reach of a car, ways out: ${out.length} ${list(out)}`);
  assert.equal(out.length, 0);
});
