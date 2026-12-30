// Drives over and under every place where a raised road crosses another road.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clear, follow, ground, limit, manifest, point, roads, terrain, walls } from './city.ts';
import { VEHICLES } from '../src/car/vehicles.ts';
import { Car } from '../src/car/physics.ts';
import { RULES } from '../src/game/shift.ts';
import { Autopilot } from '../src/car/autopilot.ts';

const { nodes, edges, kinds } = roads, DT = 1 / 120, count = kinds.length;
/** Drives through an edge from both ends. Returns what went wrong, if anything. */
function through(e: number, x: number, z: number, h: number) {
  const a = edges[e * 2], b = edges[e * 2 + 1];
  const path = [...follow(e, b, 90).reverse(), ...follow(e, a, 90)];
  for (let k = 0; k < 2; k++) { // a raised road that ends has a barrier there: stop before it
    const end = path[0];
    if (ends.has(end.join())) while (path.length > 3 && Math.hypot(path[0][0] - end[0], path[0][1] - end[1]) < 7) path.shift();
    path.reverse();
  }
  clear(path);
  const problems: string[] = [];
  for (const route of [path, [...path].reverse()]) {
    const pilot = new Autopilot(route, 14), car = new Car();
    car.place(...pilot.start, pilot.startYaw, heightAt(route[0]));
    let t = 0, near = 99, height = 0, hit = 0, where = '';
    while (!pilot.done && t < 60) {
      car.step(DT, pilot.drive(car, DT), walls, ground);
      // a soft landing after a hop is no hit: packages do not feel it either
      if (car.impact > (car.struck === 'ground' ? RULES.softest : 2) && car.impact > hit) { hit = car.impact; where = `${car.x.toFixed(0)},${car.z.toFixed(0)},${car.y.toFixed(1)}`; }
      const d = Math.hypot(car.x - x, car.z - z);
      if (d < near) { near = d; height = car.y; }
      t += DT;
    }
    if (hit) problems.push(`hit ${hit.toFixed(0)} m/s at ${where}`);
    if (!pilot.done) problems.push(`stuck at ${car.x.toFixed(0)},${car.z.toFixed(0)},${car.y.toFixed(1)}`);
    if (near < 6 && Math.abs(height - h) > 1) problems.push(`wrong level: ${height.toFixed(1)} instead of ${h.toFixed(1)}`);
  }
  return problems;
}
const heights = new Map<string, number>();
const links = new Uint8Array(nodes.length / 3), ends = new Set<string>();
for (const n of edges) links[n]++;
links.forEach((l, n) => { if (l === 1) ends.add(point(n).join()); });
for (let n = 0; n < nodes.length / 3; n++) heights.set(point(n).join(), roads.y[n]);
function heightAt(p: [number, number]) { return heights.get(p.join())!; }

// find the crossings from the exported roads alone
const cells = new Map<string, number[]>();
for (let e = 0; e < count; e++) {
  const [ax, az] = point(edges[e * 2]), [bx, bz] = point(edges[e * 2 + 1]);
  for (let cx = Math.floor(Math.min(ax, bx) / 40); cx <= Math.floor(Math.max(ax, bx) / 40); cx++)
    for (let cz = Math.floor(Math.min(az, bz) / 40); cz <= Math.floor(Math.max(az, bz) / 40); cz++) cells.set(`${cx},${cz}`, [...(cells.get(`${cx},${cz}`) ?? []), e]);
}
interface Crossing { upper: number; lower: number; x: number; z: number; high: number; low: number }
const crossings = new Map<string, Crossing>();
for (const list of cells.values()) for (const e of list) for (const f of list) {
  if (e >= f || (roads.carPark(e) && roads.carPark(f))) continue; // the floors of the car park are in silo.test.ts
  const ids = [edges[e * 2], edges[e * 2 + 1], edges[f * 2], edges[f * 2 + 1]];
  if (new Set(ids).size < 4) continue;
  const [[ax, az], [bx, bz], [cx, cz], [dx, dz]] = ids.map(point);
  const det = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (!det) continue;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / det, s = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / det;
  if (t <= 0 || t >= 1 || s <= 0 || s >= 1) continue;
  if (!limit.inside(ax, az)) continue;
  const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
  const height = (a: number, b: number, k: number) => // streets on the ground follow every bump between their points
    nodes[a * 3 + 2] || nodes[b * 3 + 2] ? roads.y[a] * (1 - k) + roads.y[b] * k : terrain.at(x, z);
  const he = height(ids[0], ids[1], t), hf = height(ids[2], ids[3], s);
  if (Math.abs(he - hf) < 3) continue;
  crossings.set(`${e},${f}`, he > hf ? { upper: e, lower: f, x, z, high: he, low: hf } : { upper: f, lower: e, x, z, high: hf, low: he });
}

const check = (list: Crossing[]) => list.map((c) => ({ c, over: through(c.upper, c.x, c.z, c.high), under: through(c.lower, c.x, c.z, c.low) }));
const say = (r: ReturnType<typeof check>[number]) => `${r.c.x.toFixed(0)},${r.c.z.toFixed(0)} ${manifest.classes[kinds[r.c.upper]]} over ${manifest.classes[kinds[r.c.lower]]} | over: ${r.over.join('; ') || 'ok'} | under: ${r.under.join('; ') || 'ok'}`;

test('VCI junction at Amial: over and under', () => {
  const list = [...crossings.values()].filter((c) => Math.hypot(c.x - 1900, c.z + 1330) < 160 && manifest.classes[kinds[c.upper]] === 'motorway');
  assert.ok(list.length > 3, `${list.length} crossings`);
  const bad = check(list).filter((r) => r.over.length || r.under.length);
  console.log(`Amial: ${list.length} crossings, ${bad.length} with problems`);
  assert.deepEqual(bad.map(say), []);
});

test('Avenida de Sidónio Pais is level where Rua de Pedro Hispano passes over it', () => {
  for (const line of [[[75, -146], [99, -136], [120, -126], [140, -119], [165, -108], [175, -104], [206, -90], [214, -84], [222, -77], [234, -68]], [[125, -135], [107, -141], [76, -152]]]) for (const [x, z] of line) {
    const p = roads.nearest(x, z, 4)!;
    assert.ok(Math.abs(p.y - terrain.at(p.x, p.z)) < 0.35, `${(p.y - terrain.at(p.x, p.z)).toFixed(1)} m above the ground at ${x},${z}`);
  }
  const over = [...crossings.values()].filter((c) => Math.hypot(c.x - 188, c.z + 99) < 12);
  assert.ok(over.length && over.every((c) => c.high - c.low > 4.3));
});

test('a kerb beside a steep road does not stop a long van', () => {
  // under the south end of Ponte da Arrábida: the nose is 20 cm higher than the middle of the van
  const way: [number, number][] = [[-328.3, 1914.9], [-278.7, 1896], [-263, 1892.8], [-231, 1883.4]];
  for (const vehicle of Object.values(VEHICLES)) for (const route of [way, [...way].reverse()]) {
    const pilot = new Autopilot(route, 14), car = new Car();
    car.vehicle = vehicle;
    car.place(...pilot.start, pilot.startYaw, ground.surface(...pilot.start, 40));
    for (let t = 0; !pilot.done && t < 40; t += DT) { car.step(DT, pilot.drive(car, DT), walls, ground); assert.ok(car.impact < 2, `${vehicle.id} hits something at ${car.x.toFixed(0)},${car.z.toFixed(0)}`); }
    assert.ok(pilot.done);
  }
});

test('all other overpasses', () => {
  const results = check([...crossings.values()]), bad = results.filter((r) => r.over.length || r.under.length);
  console.log(`all: ${results.length} crossings, ${bad.length} with problems (over ${bad.filter((r) => r.over.length).length}, under ${bad.filter((r) => r.under.length).length})`);
  if (process.env.VERBOSE) for (const r of bad) console.log('  ', say(r));
  assert.deepEqual(bad.map(say), []);
});

for (const [name, from, to] of [['Arrábida to Freixo', [-701, 989], [4661, 1719]], ['Freixo to Arrábida', [4674, 1731], [-708, 1004]]] as const) {
  test(`along the VCI, ${name}`, () => {
    const route = roads.route({ x: from[0], z: from[1] }, { x: to[0], z: to[1] })!;
    const pilot = new Autopilot(route), car = new Car();
    car.place(...pilot.start, pilot.startYaw, roads.nearest(from[0], from[1], 400, true)!.y);
    let t = 0, hits = 0, high = 0, up = 0, motorway = 0;
    while (!pilot.done && t < 900) {
      car.step(DT, pilot.drive(car, DT), walls, ground);
      if (car.impact > 2) hits++;
      const above = car.y - terrain.at(car.x, car.z);
      high = Math.max(high, above);
      if (above > 1) up++;
      if (manifest.classes[kinds[roads.nearest(car.x, car.z, 20, false, car.y)?.edge ?? 0]] === 'motorway') motorway++;
      t += DT;
    }
    const share = (n: number) => ((100 * n * DT) / t).toFixed(0);
    console.log(`VCI ${name}: ${(pilot.length / 1000).toFixed(1)} km, ${share(motorway)}% on motorway, ${share(up)}% raised, up to ${high.toFixed(1)} m, hits ${hits}`);
    assert.ok(pilot.done);
    assert.equal(hits, 0);
  });
}
