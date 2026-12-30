/** The insides of tunnels: walls with a design, lamps at even distances, lines beside the lanes, and a beam over every mouth. See tools/tunnels.ts. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { limit, manifest, roads, tiles } from './city.ts';
import { TUNNEL_CEILING, TUNNEL_WALL, UNIT } from '../src/city/tileFormat.ts';
import { TunnelLamps, type TunnelData } from '../src/city/tunnelLamps.ts';
import { ALONG, HIGH, LAMP_EVERY, PAINTS, STYLES } from '../src/city/tunnelPaint.ts';
import { linear } from '../tools/tile-parts.ts';

const data = JSON.parse(readFileSync(new URL('../public/city/tunnels.json', import.meta.url), 'utf8')) as TunnelData, lamps = new TunnelLamps(roads, data);
const { nodes: n, edges, covered, y: level } = roads, size = manifest.tileSize, MARKING_INSIDE = 120, OUTSIDE = 255;
const spot = (x: number, z: number) => `(${x.toFixed(0)}, ${z.toFixed(0)})`;
/** Places in the tunnels, one for about every 3 m of road, and the way the road goes. */
const places: { x: number; z: number; y: number; dx: number; dz: number; half: number; e: number }[] = [];
for (let e = 0; e < covered.length; e++) if (covered[e]) {
  const a = edges[e * 2], b = edges[e * 2 + 1], ex = n[b * 3] - n[a * 3], ez = n[b * 3 + 1] - n[a * 3 + 1], l = Math.hypot(ex, ez), many = Math.max(1, Math.round(l / 3));
  if (l > 0.1) for (let i = 0; i < many; i++) { const t = (i + 0.5) / many; places.push({ x: n[a * 3] + ex * t, z: n[a * 3 + 1] + ez * t, y: level[a] + (level[b] - level[a]) * t, dx: ex / l, dz: ez / l, half: roads.half[e] / 10, e }); }
}
/** Triangles seen from above, by squares of 4 m: x, z of the corners and the height. */
type Flat = [number, number, number, number, number, number, number];
const shelf = () => { const cells = new Map<string, Flat[]>(); return {
  add(t: Flat) { for (let i = Math.floor(Math.min(t[0], t[2], t[4]) / 4); i <= Math.floor(Math.max(t[0], t[2], t[4]) / 4); i++) for (let j = Math.floor(Math.min(t[1], t[3], t[5]) / 4); j <= Math.floor(Math.max(t[1], t[3], t[5]) / 4); j++) { const k = `${i},${j}`; if (!cells.has(k)) cells.set(k, []); cells.get(k)!.push(t); } },
  at(x: number, z: number, low: number, high: number) { return (cells.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []).some(([ax, az, bx, bz, cx, cz, y]) => {
    if (y < low || y > high) return false;
    const u = (bx - ax) * (z - az) - (bz - az) * (x - ax), v = (cx - bx) * (z - bz) - (cz - bz) * (x - bx), w = (ax - cx) * (z - cz) - (az - cz) * (x - cx);
    return (u > 0 && v > 0 && w > 0) || (u < 0 && v < 0 && w < 0);
  }); },
}; };
const lines = shelf(), beams = shelf(), paints = new Set(Object.values(PAINTS).map((p) => linear(p[0]).join()));
const walls = { all: 0, height: [] as string[], design: [] as string[], along: [] as string[] };
for (const [ix, iz, { structures: { position: p, color: c, index: q } }] of tiles) for (let i = 0; i < q.length; i += 3) {
  const v = [0, 1, 2].map((k) => q[i + k] * 4), code = c[v[0] + 3], x = v.map((k) => p[k] * UNIT + (ix + 0.5) * size), z = v.map((k) => p[k + 2] * UNIT + (iz + 0.5) * size), y = v.map((k) => p[k + 1] * UNIT);
  if (code === MARKING_INSIDE) lines.add([x[0], z[0], x[1], z[1], x[2], z[2], y[0]]);
  if (code === OUTSIDE && paints.has(c.subarray(v[0], v[0] + 3).join())) beams.add([x[0], z[0], x[1], z[1], x[2], z[2], y[0]]);
  if (code !== TUNNEL_WALL || !p[v[0] + 3]) continue; // those of the metro stay plain
  walls.all++;
  const up = v.map((k) => (c[k] / 255) * HIGH), s = v.map((k) => p[k + 3] * ALONG), where = spot(x[0], z[0]);
  if (up.some((h) => Math.min(Math.abs(h), Math.abs(h - 0.9), Math.abs(h - 2.6), h > 2.7 ? 0 : 9) > 0.08)) walls.height.push(where);
  if (v.some((k) => (c[k + 1] >> 3) >= STYLES.length || (c[k + 1] & 7) >= Object.keys(PAINTS).length || c[k + 1] !== c[v[0] + 1])) walls.design.push(where);
  if (s.some((w) => w < 0.5)) walls.along.push(where);
}

test('walls have a design, and know how high and how far along they are', () => {
  console.log(`${walls.all} pieces of wall; wrong height ${walls.height.length}, no design ${walls.design.length}, before the start ${walls.along.length}`, walls.height.slice(0, 5).join(' '));
  assert.ok(walls.all > 10000);
  assert.deepEqual([walls.height, walls.design, walls.along], [[], [], []]);
});

test('lamps shine on cars at even distances', () => {
  const along = new Map<number, number>();
  for (let i = 0; i < data.along.length; i += 2) along.set(data.along[i], data.along[i + 1]);
  assert.ok(Math.min(...along.values()) >= 0.5 && Math.max(...along.values()) < 32767 * ALONG);
  let dark = 0, bright = 0;
  for (const { x, z, y, e } of places) {
    const light = lamps.shine(x, z, y), a = along.get(edges[e * 2]), b = along.get(edges[e * 2 + 1]);
    assert.ok(a !== undefined && b !== undefined, `no distance at ${spot(x, z)}`);
    assert.ok(light >= 0.15 && light <= 1, `light ${light} at ${spot(x, z)}`);
    if (light > 0.9) bright++; else if (light < 0.2) dark++;
  }
  console.log(`${places.length} places in tunnels: ${bright} right below a lamp, ${dark} between two; lamps every ${LAMP_EVERY} m`);
  assert.ok(bright > places.length * 0.15 && dark > places.length * 0.15);
  assert.equal(lamps.shine(0, 0, roads.nearest(0, 0, 50)?.y ?? 0), 0);
});

test('the road has lines at both sides', () => {
  let sides = 0, without = 0;
  const at: string[] = [];
  for (const { x, z, y, dx, dz, half, e } of places) {
    if (manifest.classes[roads.kinds[e]] === 'motorway' || !limit.inside(x, z)) continue;
    for (const side of [-1, 1]) {
      sides++;
      let found = false;
      for (let d = half - 1; d < half + 0.6 && !found; d += 0.04) found = lines.at(x - dz * side * d, z + dx * side * d, y - 0.4, y + 0.6);
      if (!found) { without++; at.push(spot(x, z)); }
    }
  }
  console.log(`${sides} sides of the road, ${without} without a line`, at.filter((_, i) => i % Math.ceil(at.length / 8) === 0).join(' '));
  assert.ok(sides > 1000 && without < sides * 0.1); // at junctions there are none
});

test('there is a coloured beam over every mouth', () => {
  let mouths = 0;
  const bare: string[] = [];
  for (let a = 0; a < n.length / 3; a++) {
    const all = [...roads.at(a)], inside = all.filter((e) => covered[e]);
    if (all.length !== 2 || inside.length !== 1 || !limit.inside(n[a * 3], n[a * 3 + 1])) continue;
    const e = inside[0], b = roads.other(e, a), x = n[a * 3], z = n[a * 3 + 1], l = Math.hypot(n[b * 3] - x, n[b * 3 + 1] - z), dx = (n[b * 3] - x) / l, dz = (n[b * 3 + 1] - z) / l, half = roads.half[e] / 10;
    mouths++;
    for (const across of [-0.6, -0.3, 0.05, 0.3, 0.6]) {
      let found = false;
      for (let d = -7; d < 7 && !found; d += 0.05) found = beams.at(x + dx * d - dz * across * half, z + dz * d + dx * across * half, level[a] + 3.5, level[a] + 7);
      if (!found) { bare.push(`${spot(x, z)} at ${across}`); }
    }
  }
  console.log(`${mouths} mouths, ${bare.length} of ${mouths * 5} places without a beam:`, bare.slice(0, 10).join(' '));
  assert.ok(mouths > 60);
  assert.ok(bare.length <= 2); // at two sharp corners the beam, or the way this looks for it, stops short
});

test('every ceiling of a road tunnel is marked as one', () => {
  let ceilings = 0;
  for (const [, , { structures: { color: c, position: p, index: q } }] of tiles) for (let i = 0; i < q.length; i += 3) if (c[q[i] * 4 + 3] === TUNNEL_CEILING) { ceilings++; assert.ok(p[q[i] * 4 + 3] > 0); }
  console.log(`${ceilings} pieces of ceiling`);
  assert.ok(ceilings > 5000);
});
