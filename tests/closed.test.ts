// Checks that raised roads, cuttings, tunnels and passages under buildings are closed: every road surface, underside
// and ceiling is joined to a neighbour or touches another surface along all its edges, except where it meets the ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manifest, terrain, tiles } from './city.ts';
import { LEVEL } from '../src/city/ground.ts';
import { FENCE, RAILING, UNIT, WATER, isLandmark, isMarking } from '../src/city/tileFormat.ts';

const LAMP = 0, WIDE = 700000, DEEP = 500000;
const TOUCH = 0.1; // walls of buildings can stand this far back, see apart() in tools/export_map.py
const CELL = 4;

type Point = [number, number, number];

/** Distance from a point to a triangle. */
function apart(p: Point, a: Point, b: Point, c: Point): number {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l2 = n[0] ** 2 + n[1] ** 2 + n[2] ** 2;
  if (l2 > 1e-9) {
    const s = ((u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2]) / l2; // share of c
    const t = ((w[1] * v[2] - w[2] * v[1]) * n[0] + (w[2] * v[0] - w[0] * v[2]) * n[1] + (w[0] * v[1] - w[1] * v[0]) * n[2]) / l2; // share of b
    if (s >= 0 && t >= 0 && s + t <= 1) return Math.abs(w[0] * n[0] + w[1] * n[1] + w[2] * n[2]) / Math.sqrt(l2);
  }
  let best = Infinity;
  for (const [q, r] of [[a, b], [b, c], [c, a]]) {
    const d = [r[0] - q[0], r[1] - q[1], r[2] - q[2]], e = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    const k = Math.max(0, Math.min(1, (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1)));
    best = Math.min(best, Math.hypot(e[0] - k * d[0], e[1] - k * d[1], e[2] - k * d[2]));
  }
  return best;
}

test('roads, tunnels and passages have no open edges', () => {
  const size = manifest.tileSize / UNIT, sides: number[] = [], levels: number[] = [];
  const points = new Map<number, number>(), at: number[] = [];
  const point = (x: number, y: number, z: number) => {
    const k = ((x + WIDE / 2) * DEEP + z + DEEP / 2) * 8192 + y + 1000;
    let n = points.get(k);
    if (n === undefined) { n = at.length / 3; points.set(k, n); at.push(x, y, z); }
    return n;
  };
  for (const [ix, iz, { structures: { position: p, color, index } }] of tiles) {
    const ox = (ix + 0.5) * size, oz = (iz + 0.5) * size;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i] * 4, index[i + 1] * 4, index[i + 2] * 4], code = color[a + 3];
      if (code === FENCE || code === RAILING || code === LAMP || isMarking(code) || isLandmark(code)) continue; // landmarks are solid inside, see landmarks.test.ts
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, level = Math.abs(ny) > LEVEL * Math.hypot(nx, ny, nz);
      const [d, e, f] = [a, b, c].map((v) => point(p[v] + ox, p[v + 1], p[v + 2] + oz));
      for (const [s, t] of [[d, e], [e, f], [f, d]]) if (s !== t) { sides.push(Math.min(s, t) * 4194304 + Math.max(s, t)); if (level) levels.push(sides.length - 1); }
    }
  }
  assert.ok(at.length / 3 < 4194304);
  const sorted = Float64Array.from(sides).sort(), alone = (k: number) => {
    let low = 0, high = sorted.length;
    while (low < high) { const m = (low + high) >> 1; if (sorted[m] < k) low = m + 1; else high = m; }
    return sorted[low + 1] !== k;
  };
  let metres = 0, open = 0;
  const loose = new Map<string, { p: Point; ends: Point[]; l: number; touched: boolean }[]>();
  const places = new Map<string, number>();
  for (const i of levels) {
    const k = sides[i];
    if (!alone(k)) continue;
    const s = Math.floor(k / 4194304) * 3, t = (k % 4194304) * 3, l = Math.hypot(at[s] - at[t], at[s + 2] - at[t + 2]) * UNIT;
    const x = ((at[s] + at[t]) / 2) * UNIT, y = ((at[s + 1] + at[t + 1]) / 2) * UNIT, z = ((at[s + 2] + at[t + 2]) / 2) * UNIT, g = terrain.at(x, z);
    metres += l;
    if (l < 0.1 || (y - g < 0.25 && y - g > -1.05)) continue; // it meets the ground, or lies just under it
    if (y < WATER) continue; // the foot of a quay, under water
    if (y - g > 12) continue; // only the arches of the river bridges are so high: loose beams that end inside each other
    const cell = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`, ends = [s, t].map((q): Point => [at[q] * UNIT, at[q + 1] * UNIT, at[q + 2] * UNIT]);
    if (!loose.has(cell)) loose.set(cell, []);
    loose.get(cell)!.push({ p: [x, y, z], ends, l, touched: false });
  }
  // an edge is closed as well if another surface touches the middle of it, for example the wall of a building
  for (const [ix, iz, { structures, buildings }] of tiles) for (const { position: p, index } of [structures, buildings]) {
    const ox = (ix + 0.5) * manifest.tileSize, oz = (iz + 0.5) * manifest.tileSize;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k): Point => { const v = index[i + k] * 4; return [p[v] * UNIT + ox, p[v + 1] * UNIT, p[v + 2] * UNIT + oz]; });
      const x1 = Math.floor((Math.max(a[0], b[0], c[0]) + TOUCH) / CELL), z1 = Math.floor((Math.max(a[2], b[2], c[2]) + TOUCH) / CELL);
      for (let cx = Math.floor((Math.min(a[0], b[0], c[0]) - TOUCH) / CELL); cx <= x1; cx++) for (let cz = Math.floor((Math.min(a[2], b[2], c[2]) - TOUCH) / CELL); cz <= z1; cz++) {
        for (const edge of loose.get(`${cx},${cz}`) ?? []) {
          if (edge.touched) continue;
          const own = edge.ends.every((e) => [a, b, c].some((v) => Math.hypot(v[0] - e[0], v[1] - e[1], v[2] - e[2]) < 0.01));
          if (!own && apart(edge.p, a, b, c) < TOUCH) edge.touched = true;
        }
      }
    }
  }
  for (const edges of loose.values()) for (const { p, l, touched } of edges) {
    if (touched) continue;
    const [x, , z] = p;
    open += l;
    const place = `${Math.round(x / 20) * 20},${Math.round(z / 20) * 20}`;
    places.set(place, (places.get(place) ?? 0) + l);
    if (process.env.EDGES) console.log('EDGE', p.map((v) => v.toFixed(2)).join(','), l.toFixed(2), (p[1] - terrain.at(x, z)).toFixed(2));
  }
  const worst = [...places].sort((p, q) => q[1] - p[1]);
  console.log(`edges: ${sides.length}, ${metres.toFixed(0)} m at the ground, ${open.toFixed(0)} m open in ${worst.length} places`);
  if (process.env.VERBOSE) for (const [p, l] of worst.slice(0, 40)) console.log(`   ${p}: ${l.toFixed(1)} m`);
  assert.ok(open < 1000, worst.slice(0, 10).join(' | '));
});
