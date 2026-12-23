// Drives over and under every place where a raised road crosses another road.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manifest, roads, walls } from './city.ts';
import { Car } from '../src/car/physics.ts';
import { Autopilot } from '../src/car/autopilot.ts';

const { nodes, edges, kinds } = roads, DT = 1 / 120, count = kinds.length;
const point = (n: number) => [nodes[n * 3], nodes[n * 3 + 1]] as [number, number];
const links = new Map<number, number[]>();
for (let e = 0; e < count; e++) for (const n of [edges[e * 2], edges[e * 2 + 1]]) links.set(n, [...(links.get(n) ?? []), e]);

/** Follows the straightest road from an edge, in one direction. */
function follow(e: number, from: number, length: number) {
  const path: [number, number][] = [];
  let edge = e, a = from, b = edges[e * 2] === from ? edges[e * 2 + 1] : edges[e * 2], done = 0;
  while (done < length) {
    path.push(point(b));
    const [ax, az] = point(a), [bx, bz] = point(b), d = Math.hypot(bx - ax, bz - az);
    done += d;
    let best = 0.6, next = -1, to = -1;
    for (const f of links.get(b)!) {
      if (f === edge) continue;
      const c = edges[f * 2] === b ? edges[f * 2 + 1] : edges[f * 2], [cx, cz] = point(c);
      const dot = ((bx - ax) * (cx - bx) + (bz - az) * (cz - bz)) / d / Math.hypot(cx - bx, cz - bz) + (kinds[f] === kinds[edge] ? 0.05 : 0);
      if (dot > best) { best = dot; next = f; to = c; }
    }
    if (next < 0) break;
    edge = next; a = b; b = to;
  }
  return path;
}

/** Drives through an edge from both ends. Returns what went wrong, if anything. */
function through(e: number, x: number, z: number, h: number) {
  const a = edges[e * 2], b = edges[e * 2 + 1];
  const path = [...follow(e, b, 90).reverse(), ...follow(e, a, 90)];
  const problems: string[] = [];
  for (const route of [path, [...path].reverse()]) {
    const pilot = new Autopilot(route, 14), car = new Car();
    car.place(...pilot.start, pilot.startYaw, heightAt(route[0]));
    let t = 0, near = 99, height = 0, hit = 0, where = '';
    while (!pilot.done && t < 60) {
      car.step(DT, pilot.drive(car, DT), walls, roads);
      if (car.impact > 2 && car.impact > hit) { hit = car.impact; where = `${car.x.toFixed(0)},${car.z.toFixed(0)},${car.y.toFixed(1)}`; }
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
for (let n = 0; n < nodes.length / 3; n++) heights.set(point(n).join(), nodes[n * 3 + 2]);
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
  if (e >= f) continue;
  const ids = [edges[e * 2], edges[e * 2 + 1], edges[f * 2], edges[f * 2 + 1]];
  if (new Set(ids).size < 4) continue;
  const [[ax, az], [bx, bz], [cx, cz], [dx, dz]] = ids.map(point);
  const det = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (!det) continue;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / det, s = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / det;
  if (t <= 0 || t >= 1 || s <= 0 || s >= 1) continue;
  const he = nodes[ids[0] * 3 + 2] * (1 - t) + nodes[ids[1] * 3 + 2] * t, hf = nodes[ids[2] * 3 + 2] * (1 - s) + nodes[ids[3] * 3 + 2] * s;
  if (Math.abs(he - hf) < 3) continue;
  const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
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

test('all other overpasses', () => {
  const results = check([...crossings.values()]), bad = results.filter((r) => r.over.length || r.under.length);
  console.log(`all: ${results.length} crossings, ${bad.length} with problems (over ${bad.filter((r) => r.over.length).length}, under ${bad.filter((r) => r.under.length).length})`);
  if (process.env.VERBOSE) for (const r of bad) console.log('  ', say(r));
  assert.ok(bad.length / results.length < 0.05);
});

for (const [name, from, to] of [['Arrábida to Freixo', [-760, 1000], [4650, 1700]], ['Freixo to Arrábida', [4650, 1700], [-760, 1000]]] as const) {
  test(`along the VCI, ${name}`, () => {
    const pilot = new Autopilot(roads.route({ x: from[0], z: from[1] }, { x: to[0], z: to[1] })!), car = new Car();
    car.place(...pilot.start, pilot.startYaw, heightAt(pilot.start));
    let t = 0, hits = 0, high = 0, up = 0, motorway = 0;
    while (!pilot.done && t < 900) {
      car.step(DT, pilot.drive(car, DT), walls, roads);
      if (car.impact > 2) hits++;
      high = Math.max(high, car.y);
      if (car.y > 1) up++;
      if (manifest.classes[kinds[roads.nearest(car.x, car.z, 20, false, car.y)?.edge ?? 0]] === 'motorway') motorway++;
      t += DT;
    }
    const share = (n: number) => ((100 * n * DT) / t).toFixed(0);
    console.log(`VCI ${name}: ${(pilot.length / 1000).toFixed(1)} km, ${share(motorway)}% on motorway, ${share(up)}% raised, up to ${high.toFixed(1)} m, hits ${hits}`);
    assert.ok(pilot.done);
    assert.equal(hits, 0);
  });
}
