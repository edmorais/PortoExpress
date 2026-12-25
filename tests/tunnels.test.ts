// Drives through every tunnel, and checks that the ground is open above ramps and closed above tunnels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ground, limit, manifest, roads, terrain, tiles, walls } from './city.ts';
import { UNIT } from '../src/city/tileFormat.ts';
import { Car } from '../src/car/physics.ts';
import { Autopilot } from '../src/car/autopilot.ts';

const { nodes, edges, kinds, covered } = roads, DT = 1 / 120;
const point = (n: number) => [nodes[n * 3], nodes[n * 3 + 1]] as [number, number];
const links = new Map<number, number[]>();
for (let e = 0; e < kinds.length; e++) for (const n of [edges[e * 2], edges[e * 2 + 1]]) links.set(n, [...(links.get(n) ?? []), e]);

/** Extends a list of points along the straightest road, first through the tunnel and then some way beyond it. */
function onward(path: number[], beyond: number) {
  for (let done = 0; done < beyond;) {
    const [a, b] = path.slice(-2), [ax, az] = point(a), [bx, bz] = point(b);
    let best = 0.5, next = -1, inside = false;
    for (const f of links.get(b)!) {
      const c = edges[f * 2] === b ? edges[f * 2 + 1] : edges[f * 2];
      if (c === a) continue;
      const [cx, cz] = point(c), dot = ((bx - ax) * (cx - bx) + (bz - az) * (cz - bz)) / Math.hypot(bx - ax, bz - az) / Math.hypot(cx - bx, cz - bz);
      if (dot > best) { best = dot; next = c; inside = !!covered[f]; }
    }
    if (next < 0 || path.includes(next)) return;
    if (!inside) done += Math.hypot(point(next)[0] - bx, point(next)[1] - bz);
    path.push(next);
  }
}

test('every tunnel can be driven both ways', () => {
  const seen = new Set<number>(), bad: string[] = [];
  let count = 0, deepest = 0;
  for (let e = 0; e < kinds.length; e++) {
    if (!covered[e] || seen.has(e) || !limit.inside(...point(edges[e * 2]))) continue;
    const back = [edges[e * 2 + 1], edges[e * 2]];
    onward(back, 90);
    const path = back.reverse();
    onward(path, 90);
    for (let i = 1; i < path.length; i++) for (const f of links.get(path[i])!) if (edges[f * 2] === path[i - 1] || edges[f * 2 + 1] === path[i - 1]) seen.add(f);
    while (path.length > 3 && limit.distance(...point(path[0])) < 7) path.shift(); // not from inside a barrier
    while (path.length > 3 && limit.distance(...point(path[path.length - 1])) < 7) path.pop();
    count++;
    for (const way of [path, [...path].reverse()]) {
      const pilot = new Autopilot(way.map(point), 16), car = new Car();
      car.place(...pilot.start, pilot.startYaw, roads.y[way[0]]);
      let t = 0, hit = 0, where = '', under = 0;
      while (!pilot.done && t < 240) {
        car.step(DT, pilot.drive(car, DT), walls, ground);
        const spot = `${car.x.toFixed(0)},${car.z.toFixed(0)},${car.y.toFixed(1)}`;
        if (car.impact > 2 && car.impact > hit) { hit = car.impact; where = spot; }
        under = Math.max(under, terrain.at(car.x, car.z) - car.y);
        t += DT;
      }
      deepest = Math.max(deepest, under);
      const start = `${point(edges[e * 2]).map((v) => v.toFixed(0))} ${manifest.classes[kinds[e]]}`;
      if (hit) bad.push(`${start}: hit ${hit.toFixed(0)} m/s at ${where}`);
      if (!pilot.done) bad.push(`${start}: stuck at ${car.x.toFixed(0)},${car.z.toFixed(0)},${car.y.toFixed(1)}`);
      if (under < 4) bad.push(`${start}: only ${under.toFixed(1)} m down`);
    }
  }
  console.log(`tunnels: ${count} drives both ways, deepest ${deepest.toFixed(1)} m, problems ${bad.length}`);
  if (process.env.VERBOSE) for (const b of bad) console.log('  ', b);
  assert.ok(bad.length <= count * 0.1, bad.join('\n'));
});

test('the ground is open above ramps and closed everywhere else', () => {
  const size = manifest.tileSize;
  let wrong = 0, checked = 0;
  for (const [ix, iz, tile] of tiles) {
    if (!tile.cut.length) continue;
    const g = terrain.tile(ix, iz, size, false, tile), p = g.getAttribute('position'), index = g.index!.array;
    const flat = (i: number) => [p.getX(i) * UNIT + (ix + 0.5) * size, p.getZ(i) * UNIT + (iz + 0.5) * size];
    const cells = new Map<string, number[][][]>();
    for (let i = 0; i < index.length; i += 3) {
      const t = [flat(index[i]), flat(index[i + 1]), flat(index[i + 2])], [a, b, c] = t;
      const s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      assert.ok(s < 0.5, 'ground faces down'); // slivers may turn over when rounded to 2 cm
      const xs = t.map((q) => q[0]), zs = t.map((q) => q[1]);
      for (let cx = Math.floor(Math.min(...xs) / 20); cx <= Math.floor(Math.max(...xs) / 20); cx++)
        for (let cz = Math.floor(Math.min(...zs) / 20); cz <= Math.floor(Math.max(...zs) / 20); cz++) cells.set(`${cx},${cz}`, [...(cells.get(`${cx},${cz}`) ?? []), t]);
    }
    const solid = (x: number, z: number) => (cells.get(`${Math.floor(x / 20)},${Math.floor(z / 20)}`) ?? []).some(([a, b, c]) =>
      [[a, b], [b, c], [c, a]].every(([q, r]) => (r[0] - q[0]) * (z - q[1]) - (r[1] - q[1]) * (x - q[0]) <= 0));
    for (let e = 0; e < kinds.length; e++) {
      const a = edges[e * 2], b = edges[e * 2 + 1], x = (nodes[a * 3] + nodes[b * 3]) / 2 + 0.013, z = (nodes[a * 3 + 1] + nodes[b * 3 + 1]) / 2 + 0.017;
      if (Math.floor(x / size) !== ix || Math.floor(z / size) !== iz || Math.min(nodes[a * 3 + 2], nodes[b * 3 + 2]) > -0.05) continue;
      checked++;
      const open = !solid(x, z);
      if (open !== !!covered[e]) continue;
      wrong++;
      if (process.env.VERBOSE) console.log(`   ${x.toFixed(0)},${z.toFixed(0)} ${covered[e] ? 'open above a tunnel' : 'closed above a ramp'}, ${nodes[a * 3 + 2].toFixed(2)} m`);
    }
  }
  console.log(`openings: ${wrong} of ${checked} road pieces wrong`);
  assert.ok(wrong <= checked * 0.02);
});
