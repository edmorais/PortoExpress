// Checks that doors stand on the ground, and that places where packages are delivered have one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { manifest, terrain, tiles } from './city.ts';
import { UNIT } from '../src/city/tileFormat.ts';

const size = manifest.tileSize, BLANK = 5, AWNING = 6, GRAND = 9, CELL = 20; // ways to paint a wall: see tools/facades.py
interface Door { x: number; z: number; step: number }
const doors: Door[] = [], near = new Map<string, Door[]>();
let walls = 0, painted = 0;
/** Painted wall area in some places (x, z, from and to a distance), and how much of it is in one of the three styles of the old centre. */
const PLACES = { Ribeira: [1960, 2420, 0, 150], Aliados: [2110, 1620, 0, 200], 'at 1.2 km': [2080, 1900, 1000, 1400], 'at 2.5 km': [2080, 1900, 2200, 2800], 'beyond 4 km': [2080, 1900, 4000, 1e5] };
const old = new Map(Object.keys(PLACES).map((n) => [n, [0, 0]]));
/** Landmarks that are old, and stand further out, where the houses around them are mostly new. Not all of them: see OLD in tools/landmarks.py. */
const ANCIENT = ['lapa', 'bonfim', 'santa marinha', 'corpus christi', 'foz church', 'bom jesus church', 'quartel', 'biblioteca', 'old prison', 'rectorate', 'cedofeita church', 'military museum'];
const outlines = manifest.landmarks.filter((l) => ANCIENT.includes(l.name)).map((l) => l.outline);
/** Painted wall area that touches one of them, and how much of it looks old. */
const beside = [0, 0];
const touches = (x: number, z: number) => outlines.some((o) => {
  if (Math.hypot(o[0] - x, o[1] - z) > 200) return false;
  for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) {
    const ex = o[i] - o[j], ez = o[i + 1] - o[j + 1], u = Math.max(0, Math.min(1, ((x - o[j]) * ex + (z - o[j + 1]) * ez) / (ex * ex + ez * ez || 1)));
    if (Math.hypot(x - o[j] - ex * u, z - o[j + 1] - ez * u) < 0.8) return true;
  }
  return false;
});
for (const [ix, iz, { buildings: { position: p, index, grid, door, lines } }] of tiles) {
  const ox = (ix + 0.5) * size, oz = (iz + 0.5) * size;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 4, index[i + 1] * 4, index[i + 2] * 4], style = grid[a + 3];
    const flat = (k: number) => [p[k + 3] * UNIT, p[k + 1] * UNIT]; // along the wall, and up
    const [[au, av], [bu, bv], [cu, cv]] = [flat(a), flat(b), flat(c)], area = (bu - au) * (cv - av) - (cu - au) * (bv - av);
    if (style === AWNING || style > GRAND || Math.abs(area) < 0.01) continue;
    walls += Math.abs(area) / 2;
    if (style === BLANK) continue;
    painted += Math.abs(area) / 2;
    if ([a, b, c].some((k) => touches(p[k] * UNIT + ox, p[k + 2] * UNIT + oz))) { beside[0] += Math.abs(area) / 2; if (style > AWNING) beside[1] += Math.abs(area) / 2; }
    for (const [name, [x, z, from, to]] of Object.entries(PLACES)) {
      const d = Math.hypot(p[a] * UNIT + ox - x, p[a + 2] * UNIT + oz - z), o = old.get(name)!;
      if (d >= from && d < to) { o[0] += Math.abs(area) / 2; if (style > AWNING) o[1] += Math.abs(area) / 2; }
    }
    const bay = grid[a] * 0.05, bays = grid[a + 1], left = lines[a + 2] * UNIT, right = lines[a + 3] * UNIT, first = door[a], repeat = door[a + 1];
    if (first === 255) continue;
    for (let n = first % (repeat || 256); n < bays; n += repeat || 256) {
      const foot = left + ((right - left) * (n + 0.5)) / bays - (n === first ? (door[a + 3] >> 3) * 0.1 : 0), u = (n + 0.5) * bay, v = foot + 1;
      const s = ((u - au) * (cv - av) - (cu - au) * (v - av)) / area, t = ((bu - au) * (v - av) - (u - au) * (bv - av)) / area;
      if (s < 0 || t < 0 || s + t > 1) continue; // on another triangle of this wall
      const at = (k: number) => p[a + k] + (p[b + k] - p[a + k]) * s + (p[c + k] - p[a + k]) * t;
      const x = at(0) * UNIT + ox, z = at(2) * UNIT + oz;
      const nx = (p[b + 1] - p[a + 1]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c + 1] - p[a + 1]);
      const nz = (p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[a]), l = Math.hypot(nx, nz);
      const d = { x, z, step: foot - terrain.at(x + (nx / l) * 0.6, z + (nz / l) * 0.6) }, key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
      doors.push(d);
      near.set(key, [...(near.get(key) ?? []), d]);
    }
  }
}

test('most walls have windows, and doors stand on the ground', () => {
  const off = doors.map((d) => Math.abs(d.step)).sort((a, b) => a - b), high = off.filter((s) => s > 0.4).length / off.length;
  console.log(`${doors.length} doors, ${((painted / walls) * 100).toFixed(0)}% of the wall area with windows, half of the doors within ${(off[off.length >> 1] * 100).toFixed(0)} cm of the ground, ${(high * 100).toFixed(1)}% more than 40 cm off`);
  if (process.env.VERBOSE) console.log('  ', [...doors].sort((a, b) => Math.abs(b.step) - Math.abs(a.step)).slice(0, 25).map((d) => `${d.x.toFixed(0)},${d.z.toFixed(0)} ${d.step.toFixed(1)}`).join(' | '));
  assert.ok(doors.length > 30000 && high < 0.005);
});

test('the old centre looks old, and fewer buildings do further out', () => {
  const share = Object.fromEntries([...old].map(([name, [all, of]]) => [name, of / all]));
  console.log('share of old walls:', Object.entries(share).map(([n, s]) => `${n} ${(s * 100).toFixed(1)}%`).join(', '));
  assert.ok(share.Ribeira > 0.95 && share.Aliados > 0.95);
  assert.ok(share['at 1.2 km'] > 0.15 && share['at 1.2 km'] < 0.7 && share['at 2.5 km'] > 0.01 && share['at 2.5 km'] < 0.6 * share['at 1.2 km'] && share['beyond 4 km'] < 0.5 * share['at 2.5 km']);
});

test('houses that touch an old landmark look old too', () => {
  console.log(`${beside[0].toFixed(0)} m² of walls with windows touch an old church or palace, ${((beside[1] / beside[0]) * 100).toFixed(1)}% of them look old`);
  assert.equal(outlines.length >= ANCIENT.length, true);
  assert.ok(beside[0] > 500 && beside[1] > beside[0] * 0.97);
});

test('addresses have a door', () => {
  const stops: number[] = JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')).stops, far: [number, number, number][] = [];
  for (let i = 0; i < stops.length; i += 6) {
    const x = stops[i + 2] / 10, z = stops[i + 3] / 10;
    let best = 99;
    for (let dx = -1; dx < 2; dx++) for (let dz = -1; dz < 2; dz++) for (const d of near.get(`${Math.floor(x / CELL) + dx},${Math.floor(z / CELL) + dz}`) ?? []) best = Math.min(best, Math.hypot(d.x - x, d.z - z));
    if (best > 8) far.push([x, z, best]);
  }
  const n = stops.length / 6;
  console.log(`${n} addresses, ${far.length} without a door within 8 m`);
  if (process.env.VERBOSE) console.log('  ', far.slice(0, 40).map((f) => f.map((v) => v.toFixed(0)).join()).join(' | '));
  assert.ok(far.length < n * 0.05);
});
