// Checks that there is a strip of pavement between buildings and the asphalt of a road.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manifest, terrain, tiles } from './city.ts';
import { UNIT } from '../src/city/tileFormat.ts';

const size = manifest.tileSize, CELL = 5, OUT = 0.45, STEP = 1.5;
/** Asphalt is the only dark grey on the ground. */
const asphalt = (r: number, g: number, b: number) => Math.max(r, g, b) < 40 && Math.max(r, g, b) - Math.min(r, g, b) < 12;

/** Triangles seen from above, in a grid for quick searches. Lower numbers come first. */
class Flat {
  private cells = new Map<number, number[]>();
  private p: Int16Array;
  private index: ArrayLike<number>;
  constructor(p: Int16Array, index: ArrayLike<number>, triangles: number[]) {
    this.p = p;
    this.index = index;
    for (const i of triangles) {
      const x = [0, 1, 2].map((k) => p[index[i + k] * 4] * UNIT), z = [0, 1, 2].map((k) => p[index[i + k] * 4 + 2] * UNIT);
      for (let a = Math.floor(Math.min(...x) / CELL); a <= Math.floor(Math.max(...x) / CELL); a++)
        for (let b = Math.floor(Math.min(...z) / CELL); b <= Math.floor(Math.max(...z) / CELL); b++) {
          const key = (a + 500) * 1000 + b + 500, l = this.cells.get(key);
          if (l) l.push(i); else this.cells.set(key, [i]);
        }
    }
  }
  /** The first triangle at a point, or -1. */
  first(x: number, z: number) {
    const { p, index } = this;
    for (const i of this.cells.get((Math.floor(x / CELL) + 500) * 1000 + Math.floor(z / CELL) + 500) ?? []) {
      let low = 0, high = 0;
      for (let k = 0; k < 3; k++) {
        const a = index[i + k] * 4, b = index[i + ((k + 1) % 3)] * 4;
        const side = (p[b] - p[a]) * (z / UNIT - p[a + 2]) - (p[b + 2] - p[a + 2]) * (x / UNIT - p[a]);
        if (side < -1) low++; else if (side > 1) high++;
      }
      if (!low || !high) return i;
    }
    return -1;
  }
}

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
