// The kerbs of tools/kerbs.ts: stones along the roads that end a little above grass or earth, and the ground behind them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Car } from '../src/car/physics.ts';
import { EARTH, UNIT, VERGE } from '../src/city/tileFormat.ts';
import { linear } from '../tools/tile-parts.ts';
import { ground, manifest, roads, terrain, tiles, walls } from './city.ts';

type Point = [number, number, number];
const STONE = linear('#c9c4b8').join(), stones: Point[][] = [], behind: Point[][] = [];
for (const [ix, iz, { structures: { position: p, color, index } }] of tiles) for (let i = 0; i < index.length; i += 3) {
  const c = index[i] * 4, list = color[c + 3] === VERGE || color[c + 3] === EARTH ? behind : color[c + 3] === 255 && color.subarray(c, c + 3).join() === STONE ? stones : null;
  list?.push([0, 1, 2].map((k): Point => { const o = index[i + k] * 4; return [p[o] * UNIT + (ix + 0.5) * manifest.tileSize, p[o + 1] * UNIT, p[o + 2] * UNIT + (iz + 0.5) * manifest.tileSize]; }));
}
const middle = (t: Point[]) => [0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3) as Point;
const size = ([a, b, c]: Point[]) => Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2;

test('kerbs stand all over the city, and none of them on a road', () => {
  const metres = stones.reduce((s, t) => s + size(t), 0) / 0.29, places = new Set(stones.map((t) => `${Math.floor(t[0][0] / 1000)} ${Math.floor(t[0][2] / 1000)}`)), wrong: string[] = [];
  for (const t of [...stones, ...behind]) {
    const [x, y, z] = middle(t), n = roads.nodes;
    for (const e of roads.within(x - 6, z - 6, x + 6, z + 6)) {
      const a = roads.edges[e * 2], b = roads.edges[e * 2 + 1], ux = n[b * 3] - n[a * 3], uz = n[b * 3 + 1] - n[a * 3 + 1], s = Math.max(0, Math.min(1, ((x - n[a * 3]) * ux + (z - n[a * 3 + 1]) * uz) / (ux * ux + uz * uz || 1)));
      if (Math.abs(roads.y[a] + (roads.y[b] - roads.y[a]) * s - y) < 0.7 && Math.hypot(x - n[a * 3] - ux * s, z - n[a * 3 + 1] - uz * s) < (roads.half[e] / 10) * 0.75) { wrong.push(`${x.toFixed(1)},${z.toFixed(1)} ${manifest.classes[roads.kinds[e]]}`); break; }
    }
  }
  console.log(`${(metres / 1000).toFixed(1)} km of kerbs in ${places.size} squares of a kilometre, ${wrong.length} pieces of ${stones.length + behind.length} on a road`, wrong.slice(0, 9).join(' | '));
  assert.ok(metres > 25000 && places.size > 30);
  assert.ok(wrong.length < 12); // where they close the end of an aisle in a car park
});

test('the ground behind a kerb meets the land, and is soft', () => {
  let open = 0, hard = 0, all = 0;
  for (const t of behind) {
    const [x, y, z] = middle(t);
    if (size(t) < 0.05) continue;
    all++;
    if (Math.min(...t.map((p) => p[1] - terrain.at(p[0], p[2]))) > 0.03) open++; // nobody can see below it
    if (!ground.soft(x, z, y)) hard++;
  }
  console.log(`${all} pieces of ground, ${open} end above the land, ${hard} are hard`);
  assert.ok(all > 10000 && open < all * 0.002 && hard < all * 0.02);
});

test('a car gets over the kerbs, off the road and back on it', () => {
  const car = new Car();
  let tried = 0, off = 0, back = 0;
  for (let i = 0; i < stones.length; i += 31) {
    const t = stones[i], [x, y, z] = middle(t), sides = [0, 1, 2].map((k) => [t[(k + 1) % 3][0] - t[k][0], t[(k + 1) % 3][2] - t[k][2]]).sort((a, b) => Math.hypot(...b as [number, number]) - Math.hypot(...a as [number, number]));
    const l = Math.hypot(sides[0][0], sides[0][1]), at = (r: number, h = y) => ground.surface(x + nx * r, z + nz * r, h + 0.5);
    if (l < 1) continue;
    let nx = -sides[0][1] / l, nz = sides[0][0] / l;
    if (ground.soft(x - nx * 0.5, z - nz * 0.5, at(-0.5))) { nx = -nx; nz = -nz; } // towards the grass
    if (ground.soft(x - nx * 3, z - nz * 3, at(-3)) || Math.abs(at(-4) - y) > 0.4 || Math.abs(at(5) - y) > 1 || walls.firstHit(x - nx * 6, z - nz * 6, x + nx * 8, z + nz * 8, y + 0.6) < 1) continue;
    tried++;
    for (const way of [1, -1]) {
      car.place(x - nx * 4 * way, z - nz * 4 * way, Math.atan2(-nx * way, -nz * way), at(-4 * way));
      let far = -9;
      for (let k = 0; k < 360 && far < 3; k++) { car.step(1 / 120, { throttle: car.speed < 7 ? 0.6 : 0, brake: 0, steer: 0, handbrake: false }, walls, ground); far = Math.max(far, ((car.x - x) * nx + (car.z - z) * nz) * way); }
      if (far > 2) { if (way > 0) off++; else back++; }
    }
  }
  console.log(`${tried} kerbs: off the road over ${off}, back over ${back}`);
  assert.ok(tried > 150 && off > tried * 0.94 && back > tried * 0.94);
});
