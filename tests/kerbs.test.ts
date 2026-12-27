import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UNIT } from '../src/city/tileFormat.ts';
import { edges, ground, kinds, limit, links, manifest, nodes, roads, tiles } from './city.ts';

/** Every third piece of street on the ground that is long enough: where it starts, its direction and its length. */
const streets: { e: number; x: number; z: number; dx: number; dz: number; long: number; y0: number; y1: number }[] = [];
for (let e = 0; e < kinds.length; e += 3) {
  const a = edges[e * 2], b = edges[e * 2 + 1], x = nodes[a * 3], z = nodes[a * 3 + 1], long = Math.hypot(nodes[b * 3] - x, nodes[b * 3 + 1] - z);
  if (long < 12 || roads.covered[e] || Math.max(Math.abs(nodes[a * 3 + 2]), Math.abs(nodes[b * 3 + 2])) > 0.3 || !limit.inside(x, z) || manifest.classes[kinds[e]] === 'service') continue;
  streets.push({ e, x, z, dx: (nodes[b * 3] - x) / long, dz: (nodes[b * 3 + 1] - z) / long, long, y0: roads.y[a], y1: roads.y[b] });
}

test('pavements run as smoothly as their streets', () => {
  // the height of the kerb and of the outer edge of the pavement, compared with places 5 m before and after
  let all = 0;
  const uneven = [0, 0];
  for (const { e, x, z, dx, dz, long, y0, y1 } of streets) {
    const height = (d: number, o: number) => ground.surface(x + dx * d - dz * o, z + dz * d + dx * o, y0 + ((y1 - y0) * d) / long + 1.5), bend = (d: number, o: number) => height(d, o) - (height(d - 5, o) + height(d + 5, o)) / 2;
    for (let d = 5; d <= long - 5; d += 5) {
      const middle = bend(d, 0);
      for (const side of [-1, 1]) {
        all++;
        [roads.half[e] / 10, roads.full[e] / 10].forEach((o, i) => { if (Math.abs(bend(d, o * side) - middle) > 0.1) uneven[i]++; });
      }
    }
  }
  assert.ok(all > 20000, `${all} places`);
  assert.ok(uneven[0] / all < 0.002, `${((uneven[0] / all) * 100).toFixed(2)}% of the kerbs are uneven`);
  assert.ok(uneven[1] / all < 0.006, `${((uneven[1] / all) * 100).toFixed(2)}% of the pavements are uneven`);
});

test('streets do not zigzag', () => {
  // places where a street turns one way and soon back again, by a few degrees
  let zigzags = 0;
  const turn = (a: number, b: number, c: number) => {
    const [ux, uz, vx, vz] = [nodes[b * 3] - nodes[a * 3], nodes[b * 3 + 1] - nodes[a * 3 + 1], nodes[c * 3] - nodes[b * 3], nodes[c * 3 + 1] - nodes[b * 3 + 1]];
    return (Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz) * 180) / Math.PI;
  };
  const next = (n: number, e: number) => { const l = links.get(n)!; return l.length === 2 ? l.find((o) => o !== e) : undefined; }, far = (e: number, n: number) => edges[e * 2] === n ? edges[e * 2 + 1] : edges[e * 2];
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2], b = edges[e * 2 + 1], before = next(a, e), after = next(b, e);
    if (before === undefined || after === undefined || roads.covered[e] || manifest.classes[kinds[e]] === 'service' || Math.hypot(nodes[b * 3] - nodes[a * 3], nodes[b * 3 + 1] - nodes[a * 3 + 1]) > 30) continue;
    const one = turn(far(before, a), a, b), two = turn(a, b, far(after, b));
    if (one * two < 0 && Math.min(Math.abs(one), Math.abs(two)) > 6 && Math.max(Math.abs(one), Math.abs(two)) < 38) zigzags++;
  }
  assert.ok(zigzags < 150, `${zigzags} zigzags`);
});

test('no slivers of ground hang over a road in a cutting', () => {
  // two openings in the ground that do not quite meet leave a strip a few millimetres wide, and a car hops over it
  const found: string[] = [], n = roads.nodes, size = manifest.tileSize;
  for (const [ix, iz, { rim }] of tiles) for (let i = 0; i < rim.length; i += 12) {
    const v = [0, 4, 8].map((k) => [(ix + 0.5) * size + rim[i + k] * UNIT, rim[i + k + 1] * UNIT, (iz + 0.5) * size + rim[i + k + 2] * UNIT]), [x, y, z] = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3);
    const twice = Math.abs((v[1][0] - v[0][0]) * (v[2][2] - v[0][2]) - (v[1][2] - v[0][2]) * (v[2][0] - v[0][0])), long = Math.max(...v.map((p, k) => Math.hypot(p[0] - v[(k + 1) % 3][0], p[2] - v[(k + 1) % 3][2])));
    if (twice / long > 0.06 || !limit.inside(x, z)) continue;
    const above = roads.within(x - 1, z - 1, x + 1, z + 1).some((e) => {
      const a = roads.edges[e * 2], b = roads.edges[e * 2 + 1], dx = n[b * 3] - n[a * 3], dz = n[b * 3 + 1] - n[a * 3 + 1], t = Math.max(0, Math.min(1, ((x - n[a * 3]) * dx + (z - n[a * 3 + 1]) * dz) / (dx * dx + dz * dz || 1))), h = y - roads.y[a] - (roads.y[b] - roads.y[a]) * t;
      return !roads.covered[e] && h > 0.2 && h < 1.2 && Math.hypot(n[a * 3] + dx * t - x, n[a * 3 + 1] + dz * t - z) < roads.half[e] / 10 - 0.3;
    });
    // and the road goes on below it on both sides
    if (above && [0, 1, 2, 3].filter((k) => y - ground.surface(x + 0.9 * Math.cos((k * Math.PI) / 2), z + 0.9 * Math.sin((k * Math.PI) / 2), y + 0.3) > 0.2).length >= 3) found.push(`${x.toFixed(0)},${z.toFixed(0)}`);
  }
  console.log(`slivers above a road: ${found.length}: ${found.slice(0, 12).join(' | ')}`);
  assert.ok(found.length <= 2);
});
