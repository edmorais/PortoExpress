// Checks that what you see is what you drive on: no floating or buried roads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manifest, roads, terrain, tiles, water } from './city.ts';
import { UNIT, WATER, type MeshData } from '../src/city/tileFormat.ts';

const size = manifest.tileSize;

/** Calls visit with the middle of every triangle and the upward part of its normal. */
function middles(mesh: MeshData, ix: number, iz: number, visit: (x: number, y: number, z: number, up: number) => void) {
  const { position: p, index } = mesh, ox = (ix + 0.5) * size, oz = (iz + 0.5) * size;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 4, index[i + 1] * 4, index[i + 2] * 4], v = (k: number) => (p[a + k] + p[b + k] + p[c + k]) / 3 * UNIT;
    const e = [0, 1, 2].map((k) => p[b + k] - p[a + k]), f = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], length = Math.hypot(...n);
    if (length > 0) visit(ox + v(0), v(1), oz + v(2), Math.abs(n[1]) / length);
  }
}

test('painted streets lie on the ground', () => {
  let count = 0, worst = 0, wet = 0;
  for (const [ix, iz, tile] of tiles) {
    middles(tile.ground, ix, iz, (x, y, z) => {
      count++;
      if (y < WATER + 0.01) { wet++; return; }
      worst = Math.max(worst, Math.abs(y - terrain.at(x, z)));
    });
  }
  console.log(`water: ${wet} triangles`);
  assert.ok(wet > 1000);
  console.log(`ground: ${count} triangles, largest gap ${(worst * 100).toFixed(1)} cm`);
  assert.ok(worst < 0.06);
  const off: number[] = [];
  for (const [ix, iz, tile] of tiles) middles(tile.farGround, ix, iz, (x, y, z) => { if (y > -0.01) off.push(Math.abs(y - terrain.at(x, z))); });
  off.sort((a, b) => a - b);
  const most = off[Math.floor(off.length * 0.99)];
  console.log(`distant ground: ${off.length} triangles, 99% within ${most.toFixed(1)} m of the real one, worst ${off[off.length - 1].toFixed(1)} m`);
  assert.ok(most < 2);
});

test('raised roads are drawn where the car drives', () => {
  let count = 0, off = 0, worst = 0, where = '';
  for (const [ix, iz, tile] of tiles) {
    middles(tile.structures, ix, iz, (x, y, z, up) => {
      const p = roads.nearest(x, z, 12, false, y);
      // only the asphalt: not barriers, undersides or edges
      if (up < 0.95 || !p || p.distance > roads.half[p.edge] / 10 - 0.5 || Math.abs(p.y - y) > 0.7) return;
      const gap = Math.abs(roads.surface(x, z, y + 0.5) - y);
      count++;
      if (gap > 0.2) off++;
      if (gap > worst) { worst = gap; where = `${x.toFixed(0)},${z.toFixed(0)}`; }
    });
  }
  console.log(`raised roads: ${count} triangles, ${((100 * off) / count).toFixed(2)}% more than 20 cm off, worst ${worst.toFixed(2)} m at ${where}`);
  assert.ok(off / count < 0.01);
});

test('roads are level from side to side', () => {
  const { nodes, edges, kinds, half } = roads, lean: [number, number][] = [];
  let total = 0;
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, dx = nodes[b] - nodes[a], dz = nodes[b + 1] - nodes[a + 1], d = Math.hypot(dx, dz);
    if (nodes[a + 2] || nodes[b + 2] || !kinds[e]) continue; // raised, sunken, or a driveway
    const x = nodes[a] + dx / 2, z = nodes[a + 1] + dz / 2, r = half[e] / 10, nx = -dz / d * r, nz = dx / d * r;
    lean.push([Math.abs(terrain.at(x + nx, z + nz) - terrain.at(x - nx, z - nz)) / (2 * r), d]);
    total += d;
  }
  lean.sort((p, q) => p[0] - q[0]);
  let sum = 0;
  const [most, all] = [0.95, 0.99].map((share) => { sum = 0; return lean.find(([, d]) => (sum += d) >= share * total)![0]; });
  console.log(`sideways slope: under ${(most * 100).toFixed(1)}% on 95% of the streets, under ${(all * 100).toFixed(1)}% on 99%`);
  assert.ok(most < 0.02 && all < 0.04);
});

test('no street is in the water', () => {
  const { nodes, edges, kinds } = roads, bad: string[] = [];
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, x = (nodes[a] + nodes[b]) / 2, z = (nodes[a + 1] + nodes[b + 1]) / 2;
    if (!nodes[a + 2] && !nodes[b + 2] && water.at(x, z)) bad.push(`${x.toFixed(0)},${z.toFixed(0)}`);
  }
  assert.deepEqual(bad, []);
});

test('hills are gentle enough to drive', () => {
  const { nodes, edges, kinds } = roads;
  let count = 0, steep = 0, high = 0;
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2], b = edges[e * 2 + 1], d = Math.hypot(nodes[a * 3] - nodes[b * 3], nodes[a * 3 + 1] - nodes[b * 3 + 1]);
    high = Math.max(high, roads.y[a]);
    if (d < 5) continue;
    count++;
    if (Math.abs(roads.y[a] - roads.y[b]) / d > 0.25) steep++;
  }
  console.log(`slopes: ${steep} of ${count} stretches steeper than 25%, highest road ${high.toFixed(0)} m`);
  assert.ok(steep / count < 0.001);
});

test('streets lie at 60% of their real height', () => {
  // x, z and real height above the sea, from the survey of the Direção-Geral do Território
  const places: [string, number, number, number][] = [
    ['Rua de Alexandre Herculano', 2455, 1991, 88.5], ['Rua de Alexandre Herculano', 2714, 2107, 81.5], ['Passeio das Fontaínhas', 2572, 2261, 69.3],
    ['Rua de Dom Hugo', 2144, 2272, 71.8], ['Praça da Batalha', 2421, 1916, 90.3], ['Avenida dos Aliados', 2109, 1745, 60.5],
    ['Rua de Santa Catarina', 2661, 511, 138.1], ['Avenida da Boavista', -1590, 43, 60.5], ['Largo do Padre Baltazar Guedes', 3383, 2360, 72.1],
    ['Rua de São Victor', 3033, 2021, 88.3], ['Avenida da República', 2444, 3367, 79.8], ['Rua do Campo Alegre', 618, 1129, 66.3],
  ];
  for (const [name, x, z, real] of places) {
    const height = terrain.at(x, z);
    assert.ok(Math.abs(height - real * 0.6) < 3, `${name}: ${height.toFixed(1)} m instead of ${(real * 0.6).toFixed(1)} m`);
  }
});

test('bridges leave the streets at their ends on the ground', () => {
  const { nodes, edges, kinds, covered } = roads, lift = (n: number) => nodes[n * 3 + 2];
  let raised = 0, square = 0, points = 0;
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2], b = edges[e * 2 + 1], x = (nodes[a * 3] + nodes[b * 3]) / 2, z = (nodes[a * 3 + 1] + nodes[b * 3 + 1]) / 2;
    if (covered[e] || kinds[e] > 5) continue;
    if ((lift(a) + lift(b)) / 2 > 0.4) raised += Math.hypot(nodes[a * 3] - nodes[b * 3], nodes[a * 3 + 1] - nodes[b * 3 + 1]);
    if (x > 1900 && x < 2090 && z > 790 && z < 1070) { points++; square = Math.max(square, lift(a), lift(b)); }
  }
  console.log(`streets and their bridges more than 40 cm above the ground: ${(raised / 1000).toFixed(1)} km; around Praça da República at most ${(square * 100).toFixed(0)} cm`);
  assert.ok(points > 100 && square < 0.1, 'the viaduct lifts Praça da República');
  assert.ok(raised < 52_000);
});
