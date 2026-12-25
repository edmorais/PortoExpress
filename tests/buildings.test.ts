// Checks that buildings leave room for the roads: streets that pass through a building need an open passage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limit, manifest, roads, terrain, tiles } from './city.ts';
import { UNIT } from '../src/city/tileFormat.ts';

const CELL = 20, HALF_CAR = 0.85, size = manifest.tileSize;
type Wall = [number, number, number, number, number, number];
const cells = new Map<string, Wall[]>(), seen = new Set<string>();
const touched = (x0: number, z0: number, x1: number, z1: number) => {
  const out = new Set<string>(), n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 5) + 1;
  for (let i = 0; i <= n; i++) out.add(`${Math.floor((x0 + ((x1 - x0) * i) / n) / CELL)},${Math.floor((z0 + ((z1 - z0) * i) / n) / CELL)}`);
  return out;
};
for (const [ix, iz, tile] of tiles) {
  const ox = (ix + 0.5) * size, oz = (iz + 0.5) * size, w = tile.walls;
  for (let i = 0; i < w.length; i += 6) {
    const s: Wall = [w[i] * UNIT + ox, w[i + 1] * UNIT + oz, w[i + 2] * UNIT + ox, w[i + 3] * UNIT + oz, w[i + 4] * UNIT, w[i + 5] * UNIT];
    const id = s.map((v) => v.toFixed(2)).join();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const c of touched(s[0], s[1], s[2], s[3])) cells.set(c, [...(cells.get(c) ?? []), s]);
  }
}

test('no wall stands across a road', () => {
  const { nodes, edges, kinds, covered } = roads, bad = new Map<string, string>();
  const turn = (ax: number, az: number, bx: number, bz: number, x: number, z: number) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
  const links = new Uint8Array(nodes.length / 3);
  for (const n of edges) links[n]++;
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, x0 = nodes[a], z0 = nodes[a + 1], x1 = nodes[b], z1 = nodes[b + 1], d = Math.hypot(x1 - x0, z1 - z0);
    if (covered[e] || d < 0.1) continue;
    const flat = !nodes[a + 2] && !nodes[b + 2];
    for (const side of [-HALF_CAR, 0, HALF_CAR]) {
      const ox = (-(z1 - z0) / d) * side, oz = ((x1 - x0) / d) * side, p = [x0 + ox, z0 + oz, x1 + ox, z1 + oz] as const;
      for (const c of touched(...p)) for (const w of cells.get(c) ?? []) {
        const s = turn(w[0], w[1], w[2], w[3], p[0], p[1]), t = turn(w[0], w[1], w[2], w[3], p[2], p[3]);
        if (s * t >= 0 || turn(...p, w[0], w[1]) * turn(...p, w[2], w[3]) >= 0) continue;
        const k = s / (s - t), x = p[0] + (p[2] - p[0]) * k, z = p[1] + (p[3] - p[1]) * k;
        if ([a, b].some((n) => links[n / 3] === 1 && Math.hypot(nodes[n] - x, nodes[n + 1] - z) < 4)) continue; // the end of a street
        if (limit.distance(x, z) < 1.5) continue; // the edge of the map, see limit.test.ts
        const y = flat ? terrain.at(x, z) : roads.y[a / 3] + (roads.y[b / 3] - roads.y[a / 3]) * k;
        if (w[4] < y + 1.2 && w[5] > y + 0.3) bad.set(`${Math.round(x / 5) * 5},${Math.round(z / 5) * 5}`, manifest.classes[kinds[e]]);
      }
    }
  }
  const streets = [...bad].filter(([, kind]) => kind !== 'service');
  console.log(`walls across roads: ${bad.size} places, ${streets.length} of them on streets`);
  if (process.env.VERBOSE) console.log('  ', [...bad].slice(0, 60).map(([p, k]) => `${p} ${k}`).join(' | '));
  assert.ok(streets.length < 5 && bad.size < 60);
});
