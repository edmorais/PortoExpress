// What the bridges over the Douro look like: all six are there, houses stay below them, and nobody can get onto the two for trains.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roads, terrain, walls } from './city.ts';
import { triangles, type P } from './shapes.ts';
import { TUNING } from '../src/car/physics.ts';

type Line = [number, number, number][];   // x, z and height, from one bank to the other
// name, the top of the deck, how deep the bridge is there at least, and half its width. The arches are checked by hand, in pictures
const bridges: [string, Line, number, number][] = [
  ['Arrábida', [[-285, 1950, 40.8], [-335, 1712.5, 42], [-385, 1475, 41.3]], 1.8, 11],
  ['Infante', [[2924, 2520, 42], [2880, 2275, 45]], 4.4, 5],
  ['Freixo', [[4652, 2640, 19], [4640, 2070, 19.8]], 3.2, 10],
  ['Maria Pia', [[3131, 2654, 36.6], [3428, 2438, 36.6]], 3.1, 2],
  ['São João', [[3150, 2887.5, 42.5], [3238.5, 2811.5, 42.5], [3343, 2721.5, 42.5], [3522, 2563.5, 42.5], [3703, 2392, 41.9]], 4.1, 3],
];
const places = (line: Line, step: number) => line.slice(1).flatMap(([x1, z1, y1], i) => {
  const [x0, z0, y0] = line[i], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step);
  return Array.from({ length: n + 1 }, (_, k): P => [x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, z0 + ((z1 - z0) * k) / n]);
});
const box = (line: Line, room: number) => [Math.min(...line.map((p) => p[0])) - room, Math.min(...line.map((p) => p[1])) - room, Math.max(...line.map((p) => p[0])) + room, Math.max(...line.map((p) => p[1])) + room];
/** Height of a triangle at a place, or undefined beside it. */
function heightAt([ax, ay, az]: P, [bx, by, bz]: P, [cx, cy, cz]: P, x: number, z: number) {
  const d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
  if (Math.abs(d) < 1e-6) return undefined;
  const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / d, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / d;
  return u >= 0 && v >= 0 && u + v <= 1 ? ay + u * (by - ay) + v * (cy - ay) : undefined;
}
/** How far a place is from a triangle, seen from above. */
function away([ax, , az]: P, [bx, , bz]: P, [cx, , cz]: P, x: number, z: number) {
  if (Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) < 1e-3) return Infinity; // a line or a point: it would seem to be everywhere
  let best = Infinity, left = 0, right = 0;
  for (const [px, pz, qx, qz] of [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]]) {
    const ex = qx - px, ez = qz - pz, u = Math.max(0, Math.min(1, ((x - px) * ex + (z - pz) * ez) / (ex * ex + ez * ez || 1)));
    best = Math.min(best, Math.hypot(x - px - ex * u, z - pz - ez * u));
    if (ex * (z - pz) - ez * (x - px) > 0) left++; else right++;
  }
  return left === 3 || right === 3 ? 0 : best;
}

for (const [name, line, deep, wide] of bridges) {
  test(`${name}: the bridge is there, and no house sticks into it`, () => {
    const spots = places(line, 12), under = spots.map(() => Infinity), found: string[] = [];
    // something hangs at least this far below the deck everywhere
    triangles('structures', box(line, 60), (a, b, c) => {
      const low = Math.min(a[1], b[1], c[1]);
      for (const [i, [px, py, pz]] of spots.entries()) if (low < py - deep + 0.3 && low > py - 14 && away(a, b, c, px, pz) < 10) under[i] = Math.min(under[i], low);
    });
    // the beams of the Arrábida end on the banks, where the road is less than 6.5 m above the ground
    const missing = spots.filter(([x, y, z], i) => under[i] === Infinity && (name !== 'Arrábida' || y - terrain.at(x, z) > 6.5));
    const [ux, uz] = [line.at(-1)![0] - line[0][0], line.at(-1)![1] - line[0][1]], long = Math.hypot(ux, uz);
    const across = spots.flatMap(([x, y, z]) => [-1, -0.5, 0, 0.5, 1].map((o): P => [x - (uz / long) * wide * o, y, z + (ux / long) * wide * o]));
    triangles('buildings', box(line, 40), (a, b, c) => {
      for (const [x, y, z] of across) {
        const h = heightAt(a, b, c, x, z);
        if (h !== undefined && h > y - deep + 0.1 && h < y + 30) found.push(`${x.toFixed(0)},${z.toFixed(0)} ${h.toFixed(1)}`);
      }
    });
    console.log(`${name}: ${spots.length} places along it, ${missing.length} without a girder or beams, houses in it ${found.length} ${found.slice(0, 5).join('; ')}`);
    assert.equal(missing.length, 0);
    assert.equal(found.length, 0);
  });
}

test('the river is free between the two pillars of São João and below the arches', () => {
  // from the water up to where ships reach, in the middle of the river
  for (const [name, x, z, reach] of [['Arrábida', -331, 1737, 45], ['Infante', 2899, 2383, 60], ['Maria Pia', 3289.5, 2538.5, 45], ['São João', 3432, 2642, 95]] as const) {
    let low = 0;
    triangles('structures', [x - reach, z - reach, x + reach, z + reach], (a, b, c) => {
      if (away(a, b, c, x, z) < reach && Math.max(a[1], b[1], c[1]) > 3 && Math.min(a[1], b[1], c[1]) < 14) low++;
    });
    assert.equal(low, 0, `something stands in the river at ${name}`);
  }
});

// the whole line of the two bridges, from hill to hill
const rails: [string, Line, number][] = [
  ['Maria Pia', [[3090, 2685, 36.6], [3131, 2654, 36.6], [3428, 2438, 36.6], [3441, 2430.5, 36.6]], 2.4],
  ['São João', [[2858, 3116, 42.5], [2897, 3095, 42.5], [2922, 3074.5, 42.5], [3016.5, 3001.5, 42.5], [3150, 2887.5, 42.5], [3343, 2721.5, 42.5], [3522, 2563.5, 42.5], [3615.5, 2476.5, 42.5], [3703, 2392, 41.9], [3781.5, 2316, 40.7], [3800, 2299, 40.4]], 5.4],
];
test('a car cannot get onto the bridges for trains', () => {
  for (const [name, line, wide] of rails) {
    const open: string[] = [];
    /** Whether a car on the ground at a can roll onto the rails at b. */
    const cross = ([ax, az]: number[], [bx, bz]: number[], y: number) => {
      const land = Math.max(terrain.at(ax, az), terrain.at((ax + bx) / 2, (az + bz) / 2));
      if (land < y - 1.2) return; // too low to climb up
      // below a step of half a metre it stays on the ground, and the side of the bridge has to stop it
      const t = walls.firstHit(ax, az, bx, bz, (land < y - 0.5 ? land : Math.max(land, y)) + (TUNING.bodyLow + TUNING.bodyHigh) / 2);
      if (t >= 1) open.push(`${ax.toFixed(0)},${az.toFixed(0)} ground ${land.toFixed(1)} rails ${y}`);
    };
    for (const [k, [x1, z1, y1]] of line.entries()) {
      if (!k) continue;
      const [x0, z0, y0] = line[k - 1], long = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / long, dz = (z1 - z0) / long;
      for (let s = 0.5; s < long; s += 0.7) for (const m of [-1, 1]) {
        const x = x0 + dx * s, z = z0 + dz * s, o = m * (wide + 2.5), i = m * (wide - 1.4);
        cross([x - dz * o, z + dx * o], [x - dz * i, z + dx * i], y0 + ((y1 - y0) * s) / long);
      }
      for (const [end, m] of [[0, 1], [line.length - 1, -1]]) {   // and over the ends
        if (k !== Math.max(1, end)) continue;
        const [x, z, y] = line[end];
        for (let o = -wide + 0.4; o < wide; o += 0.6) cross([x - dz * o - dx * m * 3, z + dx * o - dz * m * 3], [x - dz * o + dx * m * 3, z + dx * o + dz * m * 3], y);
      }
      assert.ok(!roads.nearest(line[0][0], line[0][1], 4) && !roads.nearest(line.at(-1)![0], line.at(-1)![1], 4), `a road leads onto ${name}`);
    }
    assert.equal(open.length, 0, `${name} is open: ${open.slice(0, 12).join('; ')}`);
  }
});
