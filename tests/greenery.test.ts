// Checks that trees stand on dry land, out of the way of cars, with their roots at ground level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manifest, roads, terrain, tiles } from './city.ts';
import { UNIT, WATER } from '../src/city/tileFormat.ts';

const CELL = 10, size = manifest.tileSize, { nodes, edges, kinds, full } = roads;
const key = (x: number, z: number) => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL);

test('trees leave the roads free', () => {
  const near = new Map<number, number[]>();
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, r = full[e] / 10 + 1;
    if (nodes[a + 2] < -2 && nodes[b + 2] < -2) continue; // tunnels: the trees are above them
    const x0 = Math.min(nodes[a], nodes[b]) - r, x1 = Math.max(nodes[a], nodes[b]) + r, z0 = Math.min(nodes[a + 1], nodes[b + 1]) - r, z1 = Math.max(nodes[a + 1], nodes[b + 1]) + r;
    for (let x = Math.floor(x0 / CELL) * CELL; x <= x1; x += CELL) for (let z = Math.floor(z0 / CELL) * CELL; z <= z1; z += CELL) {
      const list = near.get(key(x, z));
      if (list) list.push(e); else near.set(key(x, z), [e]);
    }
  }
  const onRoad: string[] = [], wet: string[] = [], floating: string[] = [];
  let count = 0;
  for (const [ix, iz, { trees }] of tiles) for (let i = 0; i < trees.length; i += 4) {
    const x = (ix + 0.5) * size + trees[i] * UNIT, y = trees[i + 1] * UNIT, z = (iz + 0.5) * size + trees[i + 2] * UNIT, at = `${x.toFixed(1)},${z.toFixed(1)}`;
    count++;
    if (y < WATER + 0.3) wet.push(at);
    if (Math.abs(terrain.at(x, z) - y) > 0.6) floating.push(`${at} by ${(y - terrain.at(x, z)).toFixed(1)}`);
    for (const e of near.get(key(x, z)) ?? []) {
      const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, ex = nodes[b] - nodes[a], ez = nodes[b + 1] - nodes[a + 1];
      const t = Math.max(0, Math.min(1, ((x - nodes[a]) * ex + (z - nodes[a + 1]) * ez) / (ex * ex + ez * ez)));
      if (Math.hypot(x - nodes[a] - ex * t, z - nodes[a + 1] - ez * t) < full[e] / 10) { onRoad.push(at); break; }
    }
  }
  console.log(`trees: ${count}, ${onRoad.length} on roads, ${wet.length} in the water, ${floating.length} off the ground`);
  assert.ok(count > 50000);
  assert.deepEqual(onRoad.slice(0, 10), []);
  assert.deepEqual(wet.slice(0, 10), []);
  assert.ok(floating.length < count * 0.001, floating.slice(0, 10).join('\n'));
});
