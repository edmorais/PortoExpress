// Checks that there is a strip of pavement between buildings and the asphalt of a road.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manifest, roads, terrain, tiles } from './city.ts';
import { asphalt, Flat } from './flat.ts';
import { UNIT } from '../src/city/tileFormat.ts';

const size = manifest.tileSize, OUT = 0.45, STEP = 1.5;

test('there is pavement between buildings and roads', () => {
  let n = 0;
  const bad: [number, number][] = [];
  for (const [ix, iz, { buildings: { position: p, index, plain }, ground: g }] of tiles) {
    const ox = (ix + 0.5) * size, oz = (iz + 0.5) * size, roofs: number[] = [], walls: [number, number, number, number][] = [];
    for (let i = 0; i < plain; i += 3) {
      const [a, b, c] = [index[i] * 4, index[i + 1] * 4, index[i + 2] * 4];
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
      if (Math.abs(ny) > 0.3 * l) { roofs.push(i); continue; }
      for (const [s, t] of [[a, b], [b, c], [c, a]]) { // the edge that stands on the ground
        const d = Math.hypot(p[t] - p[s], p[t + 2] - p[s + 2]) * UNIT;
        if (d < 0.5) continue;
        for (let k = STEP / 2; k < d - 0.3; k += STEP) {
          const x = (p[s] + ((p[t] - p[s]) * k) / d) * UNIT, z = (p[s + 2] + ((p[t + 2] - p[s + 2]) * k) / d) * UNIT, y = (p[s + 1] + ((p[t + 1] - p[s + 1]) * k) / d) * UNIT;
          const floor = terrain.at(x + ox, z + oz);
          if (y < floor + 0.3 && Math.max(p[a + 1], p[b + 1], p[c + 1]) * UNIT > floor + 1) walls.push([x, z, nx / Math.hypot(nx, nz), nz / Math.hypot(nx, nz)]);
        }
      }
    }
    if (!walls.length) continue;
    const under = new Flat(p, index, roofs), floor = new Flat(g.position, g.index, Array.from({ length: g.index.length / 3 }, (_, i) => i * 3));
    for (const [x, z, a, b] of walls) {
      const X = x + a * OUT, Z = z + b * OUT;
      if (under.first(X, Z) >= 0) continue; // a neighbour, or below something that sticks out
      const i = floor.first(X, Z);
      if (i < 0) continue;
      n++;
      const c = g.index[i] * 4;
      if (asphalt(g.color[c], g.color[c + 1], g.color[c + 2])) bad.push([X + ox, Z + oz]);
    }
  }
  console.log(`${n} places along walls, ${((100 * bad.length) / n).toFixed(2)}% right beside asphalt`);
  if (process.env.VERBOSE) console.log('  ', bad.filter((_, i) => i % Math.ceil(bad.length / 40) === 0).map((v) => v.map((c) => c.toFixed(0)).join()).join(' | '));
  assert.ok(bad.length < n * 0.002);
});

test('the pavement of a ramp does not lie across the lanes beside it', () => {
  const { nodes, edges, half, covered } = roads, places = new Map<string, number>();
  let total = 0;
  for (const [ix, iz, { structures: { position: p, index, color } }] of tiles) {
    const ox = (ix + 0.5) * size, oz = (iz + 0.5) * size;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i] * 4, index[i + 1] * 4, index[i + 2] * 4];
      if (color[a + 3] !== 255 || asphalt(color[a], color[a + 1], color[a + 2])) continue;
      const u = [0, 1, 2].map((k) => (p[b + k] - p[a + k]) * UNIT), v = [0, 1, 2].map((k) => (p[c + k] - p[a + k]) * UNIT);
      const up = Math.abs(u[2] * v[0] - u[0] * v[2]), l = Math.hypot(u[1] * v[2] - u[2] * v[1], up, u[0] * v[1] - u[1] * v[0]);
      if (l < 1e-4 || up < 0.95 * l) continue;
      const [x, y, z] = [0, 1, 2].map((k) => ((p[a + k] + p[b + k] + p[c + k]) / 3) * UNIT + [ox, 0, oz][k]), above = y - terrain.at(x, z);
      if (above < -0.1 || above > 0.5) continue; // only where it is nearly level with the street
      const over = roads.within(x - 6, z - 6, x + 6, z + 6).some((e: number) => {
        const m = edges[e * 2] * 3, n = edges[e * 2 + 1] * 3, dx = nodes[n] - nodes[m], dz = nodes[n + 1] - nodes[m + 1];
        if (covered[e] || nodes[m + 2] || nodes[n + 2]) return false;
        const t = Math.max(0, Math.min(1, ((x - nodes[m]) * dx + (z - nodes[m + 1]) * dz) / (dx * dx + dz * dz)));
        return Math.hypot(x - nodes[m] - dx * t, z - nodes[m + 1] - dz * t) < half[e] / 10 - 0.3;
      });
      if (!over) continue;
      const place = `${Math.round(x / 25) * 25},${Math.round(z / 25) * 25}`;
      total += l / 2;
      places.set(place, (places.get(place) ?? 0) + l / 2);
    }
  }
  const worst = [...places].sort((a, b) => b[1] - a[1]).slice(0, 3);
  console.log(`pavement on the asphalt of streets: ${total.toFixed(0)} m², most at ${worst.map(([at, m]) => `${at} (${m.toFixed(0)} m²)`).join(', ')}`);
  assert.ok(total < 350 && worst[0][1] < 30);
});
