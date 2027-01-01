// The shapes of the other cars: no two parts in the same plane, because the graphics card cannot tell which one is in front, and they flicker.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BufferGeometry } from 'three';
import { shapes } from '../src/traffic/cars.ts';
import { KINDS } from '../src/traffic/kinds.ts';

type Point = [number, number, number];
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The smallest distance between two parts that face the same way, in metres, and where that is. Only looks at `reach`. */
function closest(g: BufferGeometry, reach = 0.03) {
  const p = g.getAttribute('position'), part = g.getAttribute('part'), flats: { v: Point[]; n: Point; part: number }[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const v = [0, 1, 2].map((k): Point => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]), n = cross(minus(v[1], v[0]), minus(v[2], v[0])), long = Math.hypot(...n);
    if (long > 1e-6) flats.push({ v, n: [n[0] / long, n[1] / long, n[2] / long], part: part.getX(i) });
  }
  let gap = reach, where = '';
  for (const a of flats) for (const b of flats) {
    if (a.part >= b.part || dot(a.n, b.n) < 0.97) continue;
    for (let s = 0; s < 16; s++) for (let t = 0; t < 16 - s; t++) {
      const u = (s + 0.33) / 16, w = (t + 0.33) / 16, q = [0, 1, 2].map((k) => a.v[0][k] + (a.v[1][k] - a.v[0][k]) * u + (a.v[2][k] - a.v[0][k]) * w) as Point;
      const off = dot(b.n, minus(q, b.v[0])) / dot(a.n, b.n);
      if (Math.abs(off) >= gap) continue;
      const on = q.map((c, k) => c - a.n[k] * off) as Point;
      if (b.v.every((c, k) => dot(cross(minus(b.v[(k + 1) % 3], c), minus(on, c)), b.n) > -1e-9)) { gap = Math.abs(off); where = `parts ${a.part} and ${b.part} at ${q.map((c) => c.toFixed(2))}`; }
    }
  }
  return { gap, where };
}

test('they are as large as the traffic thinks', () => {
  for (const [i, { name, long, wide }] of KINDS.entries()) {
    const p = shapes()[i].getAttribute('position');
    let z = 0, x = 0;
    for (let k = 0; k < p.count; k++) { z = Math.max(z, Math.abs(p.getZ(k))); if (p.getY(k) < 0.85) x = Math.max(x, Math.abs(p.getX(k))); } // above that are mirrors
    console.log(`${name}: ${(2 * z).toFixed(2)} m long, ${(2 * x).toFixed(2)} m wide, ${p.count / 3} triangles`);
    assert.ok(Math.abs(z - long) < 0.1 && Math.abs(x - wide) < 0.08, name);
  }
});

test('no two parts of a car lie in the same plane', () => {
  const close: string[] = [];
  for (const [i, g] of shapes().entries()) {
    const { gap, where } = closest(g), name = [...KINDS.map((k) => k.name), 'front of the metro', 'middle of the metro', 'back of the metro', 'old tram', 'pantograph', 'pole', 'cabin of the funicular', 'frame of the funicular'][i];
    console.log(`${name}: ${(gap * 1000).toFixed(1)} mm, ${where}`);
    if (gap <= 0.012) close.push(`${name}: ${where} are ${(gap * 1000).toFixed(1)} mm apart`);
  }
  assert.deepEqual(close, []);
});
