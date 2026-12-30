// Checks the whole city for small flaws that no car notices: scraps in the paint of the ground, things that hang in the air,
// light lines across the roads, roads that fold back over themselves, light between the walls and the ceiling of a tunnel,
// buried trees, stubs of walls, and walls that stick out of houses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { edges, ground, kinds, limit, links, manifest, nodes, point, roads, terrain, tiles, tracks, water } from './city.ts';
import { TUNNEL_CEILING, TUNNEL_WALL, UNIT, WATER } from '../src/city/tileFormat.ts';
import { RAILS } from '../tools/tile-parts.ts';

const size = manifest.tileSize, WALL = 204, INSIDE = 128;

test('no scraps of pavement lie in the streets, and none of asphalt outside them', () => {
  // the tool that mends them looks at every fifth square again
  const { stdout, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL('../tools/ground-patches.ts', import.meta.url)), '--check'], { encoding: 'utf8' });
  assert.ok(stdout, stderr);
  const left = JSON.parse(stdout) as Record<string, number>, count = (name: string) => left[name] ?? 0;
  console.log('scraps left in a fifth of the city:', stdout.trim());
  assert.ok(count('strips in the asphalt') + count('specks in the asphalt') < 40);
  assert.ok(count('strips of asphalt') + count('loose asphalt') < 20);
  assert.ok(count('m² of lines under their road') < 3);
});

test('nothing is painted over the lines of the roads', () => {
  const LINE = '177,168,147', SEA = '13,54,78', bad: string[] = []; // the rails of trams belong on top of the lines
  let lines = 0;
  for (const [ix, iz, { ground: { color, index } }] of tiles) { // the first triangle that is drawn stays on top
    let first = true;
    for (let i = 0; i < index.length; i += 3) {
      const name = color.subarray(index[i] * 4, index[i] * 4 + 3).join();
      if (name === LINE) { lines++; if (!first) { bad.push(`${ix}_${iz}`); break; } } else if (name !== SEA && !RAILS.includes(name)) first = false;
    }
  }
  console.log(`${lines} triangles of painted lines, in ${bad.length} squares something is over them`);
  assert.ok(lines > 100000);
  assert.deepEqual(bad.slice(0, 10), []);
});

/** Everything that is built, as groups of parts that touch each other: a box around each, how far it is above the ground, and its code. */
interface Part { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; up: number; code: number }
const NEAR = 0.25;
const groups = (() => {
  const parts: Part[] = [];
  for (const [ix, iz, t] of tiles) for (const { position: p, index, color } of [t.buildings, t.structures]) {
    const ids = new Map<number, number>(), top: number[] = [], of = new Int32Array(p.length / 4), root = (i: number): number => { while (top[i] !== i) i = top[i] = top[top[i]]; return i; };
    for (let i = 0; i < of.length; i++) {
      const key = ((p[i * 4] + 32768) * 65536 + p[i * 4 + 1] + 32768) * 65536 + p[i * 4 + 2] + 32768;
      let id = ids.get(key);
      if (id === undefined) { ids.set(key, (id = top.length)); top.push(id); }
      of[i] = id;
    }
    for (let i = 0; i < index.length; i += 3) { const a = root(of[index[i]]); top[root(of[index[i + 1]])] = a; top[root(of[index[i + 2]])] = root(a); }
    const own = new Map<number, Part>();
    for (let i = 0; i < of.length; i++) {
      const r = root(of[i]), x = (ix + 0.5) * size + p[i * 4] * UNIT, y = p[i * 4 + 1] * UNIT, z = (iz + 0.5) * size + p[i * 4 + 2] * UNIT, b = own.get(r);
      if (!b) { own.set(r, { x0: x, y0: y, z0: z, x1: x, y1: y, z1: z, up: 0, code: color[i * 4 + 3] }); continue; }
      b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.z0 = Math.min(b.z0, z); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); b.z1 = Math.max(b.z1, z);
    }
    for (const b of own.values()) parts.push(b);
  }
  const CELL = 12, cells = new Map<number, number[]>(), top = Int32Array.from(parts, (_, i) => i), root = (i: number): number => { while (top[i] !== i) i = top[i] = top[top[i]]; return i; };
  parts.forEach((b, i) => {
    for (let x = Math.floor((b.x0 - NEAR) / CELL); x <= (b.x1 + NEAR) / CELL; x++) for (let z = Math.floor((b.z0 - NEAR) / CELL); z <= (b.z1 + NEAR) / CELL; z++) {
      const key = (x + 5000) * 10000 + z + 5000, list = cells.get(key);
      if (!list) { cells.set(key, [i]); continue; }
      for (const j of list) {
        const c = parts[j];
        if (b.x0 - NEAR < c.x1 && c.x0 - NEAR < b.x1 && b.z0 - NEAR < c.z1 && c.z0 - NEAR < b.z1 && b.y0 - NEAR < c.y1 && c.y0 - NEAR < b.y1) top[root(i)] = root(j);
      }
      list.push(i);
    }
    const under = (x: number, z: number) => (water.at(x, z) ? Math.min(terrain.at(x, z), WATER) : terrain.at(x, z));
    b.up = b.y0 - Math.max(under(b.x0, b.z0), under(b.x1, b.z0), under(b.x0, b.z1), under(b.x1, b.z1), under((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2));
  });
  const out = new Map<number, Part & { parts: number }>();
  parts.forEach((b, i) => {
    const r = root(i), g = out.get(r);
    if (!g) { out.set(r, { ...b, parts: 1 }); return; }
    g.x0 = Math.min(g.x0, b.x0); g.y0 = Math.min(g.y0, b.y0); g.z0 = Math.min(g.z0, b.z0); g.x1 = Math.max(g.x1, b.x1); g.y1 = Math.max(g.y1, b.y1); g.z1 = Math.max(g.z1, b.z1);
    g.up = Math.min(g.up, b.up); g.parts++;
  });
  return [...out.values()].filter((g) => limit.inside(g.x0, g.z0) || limit.distance(g.x0, g.z0) < 150);
})();
const spot = (x: number, z: number) => `${x.toFixed(0)},${z.toFixed(0)}`;
const where = (g: Part) => `${g.x0.toFixed(0)},${g.z0.toFixed(0)} ${(g.x1 - g.x0).toFixed(1)} × ${(g.y1 - g.y0).toFixed(1)} × ${(g.z1 - g.z0).toFixed(1)} m`;

test('nothing hangs in the air', () => {
  const bad = groups.filter((g) => g.up > 0.35);
  console.log(`${groups.length} groups of parts, ${bad.length} in the air`);
  assert.ok(groups.length > 5000);
  assert.deepEqual(bad.map((g) => `${where(g)}, ${g.up.toFixed(1)} m up`), []);
});

test('no stubs of walls stand alone', () => {
  const stubs = groups.filter((g) => g.code === WALL && Math.hypot(g.x1 - g.x0, g.z1 - g.z0) < 3.7);
  console.log(`${stubs.length} walls shorter than 3.7 m on their own`, stubs.slice(0, 5).map(where).join(' | '));
  assert.ok(stubs.length < 10, stubs.slice(0, 10).map(where).join('\n'));
});

test('no garden wall sticks out along the front of a house', () => {
  const TOP = '196,183,156', CELL = 5, cells = new Map<string, number[][]>(), corners = (p: Int16Array, i: number, ox: number, oz: number) => [p[i * 4] * UNIT + ox, p[i * 4 + 1] * UNIT, p[i * 4 + 2] * UNIT + oz];
  /** The longest side of a triangle, seen from above. */
  const side = (v: number[][]) => [[0, 1], [1, 2], [2, 0]].map(([i, j]) => ({ a: v[i], b: v[j], long: Math.hypot(v[i][0] - v[j][0], v[i][2] - v[j][2]) })).sort((p, q) => q.long - p.long)[0];
  for (const [ix, iz, { buildings: { position: p, index } }] of tiles) for (let i = 0; i < index.length; i += 3) {
    const v = [0, 1, 2].map((k) => corners(p, index[i + k], (ix + 0.5) * size, (iz + 0.5) * size)), [a, b, c] = v, low = Math.min(a[1], b[1], c[1]), high = Math.max(a[1], b[1], c[1]);
    if (Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) > 0.02) continue; // not upright
    const { a: m, b: n, long } = side(v);
    if (long < 0.3) continue;
    for (let x = Math.floor((Math.min(m[0], n[0]) - 0.2) / CELL); x <= (Math.max(m[0], n[0]) + 0.2) / CELL; x++) for (let z = Math.floor((Math.min(m[2], n[2]) - 0.2) / CELL); z <= (Math.max(m[2], n[2]) + 0.2) / CELL; z++) {
      const key = `${x},${z}`, list = cells.get(key), wall = [m[0], m[2], (n[0] - m[0]) / long, (n[2] - m[2]) / long, long, low, high];
      if (list) list.push(wall); else cells.set(key, [wall]);
    }
  }
  let all = 0, along = 0;
  const at: string[] = [];
  for (const [ix, iz, { structures: { position: p, color, index } }] of tiles) for (let i = 0; i < index.length; i += 3) {
    const q = index[i] * 4;
    if (color[q + 3] !== 255 || `${color[q]},${color[q + 1]},${color[q + 2]}` !== TOP) continue;
    const { a, b, long } = side([0, 1, 2].map((k) => corners(p, index[i + k], (ix + 0.5) * size, (iz + 0.5) * size))), n = Math.ceil(long * 4), dx = (b[0] - a[0]) / long, dz = (b[2] - a[2]) / long;
    if (long < 0.3 || !limit.inside(a[0], a[2])) continue;
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n) * long, x = a[0] + dx * t, z = a[2] + dz * t;
      all += long / n / 2; // a top is two triangles
      if (!cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.some(([x0, z0, ex, ez, l, low, high]) => {
        const s = (x - x0) * ex + (z - z0) * ez;
        return s > 0 && s < l && Math.abs((x - x0) * ez - (z - z0) * ex) < 0.2 && Math.abs(ex * dx + ez * dz) > 0.985 && a[1] > low - 0.1 && a[1] < high;
      })) continue;
      along += long / n / 2;
      if (at.length < 5 && Math.random() < 0.02) at.push(spot(x, z));
    }
  }
  console.log(`${(all / 1000).toFixed(0)} km of garden walls, ${along.toFixed(0)} m of them along the front of a house`, at.join(' '));
  assert.ok(all > 200000);
  assert.ok(along < 200);
});

test('no light line lies across a road where a ramp begins or ends', () => {
  const KERB = '115,100,79', places: { x: number; z: number; area: number }[] = [];
  let kerbs = 0, ends = 0;
  for (const [ix, iz, { structures: { position: p, color, index } }] of tiles) for (let i = 0; i < index.length; i += 3) {
    const q = index[i] * 4;
    if (`${color[q]},${color[q + 1]},${color[q + 2]}` !== KERB) continue;
    kerbs++;
    const [a, b, c] = [0, 1, 2].map((k) => index[i + k] * 4).map((n) => [p[n] * UNIT + (ix + 0.5) * size, p[n + 1] * UNIT, p[n + 2] * UNIT + (iz + 0.5) * size]);
    const area = Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2, [x, y, z] = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
    if (area < 0.02 || !limit.inside(x, z)) continue;
    const road = roads.nearest(x, z, 1.5, true, y); // where cars drive
    if (!road || Math.abs(road.y - y) > 0.3 || manifest.classes[kinds[road.edge]] === 'service') continue;
    // a street that joins no other one ends at a pavement
    if ([edges[road.edge * 2], edges[road.edge * 2 + 1]].some((n) => links.get(n)?.length === 1 && Math.hypot(point(n)[0] - x, point(n)[1] - z) < 6)) { ends++; continue; }
    const place = places.find((o) => Math.hypot(o.x - x, o.z - z) < 8);
    if (place) place.area += area; else places.push({ x, z, area });
  }
  console.log(`${kerbs} pieces of pavement on ramps and bridges, ${places.length} lines across a road, ${ends} pieces at the end of a street`);
  assert.ok(kerbs > 100_000);
  assert.deepEqual(places.map((o) => `${spot(o.x, o.z)}: ${o.area.toFixed(1)} m²`), []);
});

test('fast roads do not fold back', () => {
  const fast = ['motorway', 'trunk'].map((c) => manifest.classes.indexOf(c)), bad: string[] = [];
  for (const [n, l] of links) {
    if (l.length !== 2 || !l.every((e) => fast.includes(kinds[e]))) continue;
    const [x, z] = point(n), [a, b] = l.map((e) => point(edges[e * 2] === n ? edges[e * 2 + 1] : edges[e * 2]));
    if (!limit.inside(x, z)) continue;
    const turn = 180 - Math.acos(Math.max(-1, Math.min(1, ((a[0] - x) * (b[0] - x) + (a[1] - z) * (b[1] - z)) / (Math.hypot(a[0] - x, a[1] - z) * Math.hypot(b[0] - x, b[1] - z) || 1)))) * 180 / Math.PI;
    if (turn > 60) bad.push(`${x.toFixed(0)},${z.toFixed(0)} ${turn.toFixed(0)}°`);
  }
  assert.deepEqual(bad, []);
});

test('the walls of tunnels reach above the ceiling', () => {
  let walls = 0, low = 0;
  const at: string[] = [];
  for (const [ix, iz, { structures: { position: p, color, index } }] of tiles) {
    // the highest point of the ceiling and of the walls, wherever both have a corner
    const ceilings = new Map<string, number>(), sides = new Map<string, number>();
    for (const i of index) {
      const code = color[i * 4 + 3], list = code === TUNNEL_WALL ? sides : code === INSIDE || code === TUNNEL_CEILING ? ceilings : null, key = `${p[i * 4]},${p[i * 4 + 2]}`;
      list?.set(key, Math.max(list.get(key) ?? -Infinity, p[i * 4 + 1]));
    }
    for (const [key, top] of sides) {
      const over = (top - (ceilings.get(key) ?? Infinity)) * UNIT, [x, z] = key.split(',').map(Number);
      if (over < -0.15) continue; // the ceiling has no corner here, or belongs to a road above
      walls++;
      if (over < 0.035) { low++; at.push(spot((ix + 0.5) * size + x * UNIT, (iz + 0.5) * size + z * UNIT)); } // level pieces are drawn 2.5 cm higher
    }
  }
  console.log(`tunnels: ${walls} corners between wall and ceiling, ${low} too low`, at.slice(0, 5).join(' '));
  assert.ok(walls > 500);
  assert.equal(low, 0);
});

test('no tree is buried', () => {
  const buried: string[] = [];
  let count = 0;
  for (const [ix, iz, { trees }] of tiles) for (let i = 0; i < trees.length; i += 4) {
    const x = (ix + 0.5) * size + trees[i] * UNIT, y = trees[i + 1] * UNIT, z = (iz + 0.5) * size + trees[i + 2] * UNIT;
    if (!limit.inside(x, z)) continue;
    count++;
    const by = ground.surface(x, z, y + 2.5) - y;
    if (by > 0.6) buried.push(`${x.toFixed(0)},${z.toFixed(0)} by ${by.toFixed(1)}`);
  }
  console.log(`${count} trees inside the limit, ${buried.length} buried`, buried.slice(0, 5).join(' | '));
  assert.deepEqual(buried.slice(0, 10), []);
});

test('no trees grow on the tracks between two platforms', () => {
  const beside = (o: number[], x: number, z: number) => o.some((ax, i) => {
    if (i % 2) return false;
    const az = o[i + 1], j = (i + 2) % o.length, ex = o[j] - ax, ez = o[j + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
    return Math.hypot(ax + ex * t - x, az + ez * t - z) < 8;
  });
  const platforms = manifest.landmarks.filter((l) => l.name.endsWith('platforms')).map((l) => l.outline).filter((o) => Math.hypot(o[2] - o[0], o[3] - o[1]) > 40 || Math.hypot(o[4] - o[2], o[5] - o[3]) > 40), bad: string[] = [];
  assert.ok(platforms.length > 3);
  const xs = platforms.flat().filter((_, i) => i % 2 === 0), zs = platforms.flat().filter((_, i) => i % 2), box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  for (const [ix, iz, { trees }] of tiles) for (let i = 0; i < trees.length; i += 4) {
    const x = (ix + 0.5) * size + trees[i] * UNIT, z = (iz + 0.5) * size + trees[i + 2] * UNIT;
    if (x > box[0] && x < box[1] && z > box[2] && z < box[3] && platforms.filter((o) => beside(o, x, z)).length > 1) bad.push(spot(x, z));
  }
  assert.deepEqual(bad, []);
});

test('no house stands over a bridge or over the tracks', () => {
  // a lane beside the ring road that runs through a house, in a passage
  const known = [[4137, -741]], G = 4, cell = (x: number, z: number) => Math.floor(x / G) * 65536 + Math.floor(z / G), ways = new Map<number, [number, number, number][]>();
  const put = (x: number, z: number, y: number) => { if (known.some(([a, b]) => Math.hypot(a - x, b - z) < 20)) return; const k = cell(x, z); if (!ways.has(k)) ways.set(k, []); ways.get(k)!.push([x, z, y]); };
  for (let e = 0; e < roads.kinds.length; e++) {
    const a = edges[e * 2], b = edges[e * 2 + 1], ax = nodes[a * 3], az = nodes[a * 3 + 1], ex = nodes[b * 3] - ax, ez = nodes[b * 3 + 1] - az, n = Math.ceil(Math.hypot(ex, ez) / 2);
    if (roads.covered[e] || Math.min(nodes[a * 3 + 2], nodes[b * 3 + 2]) < 0.8) continue;
    for (let i = 0; i <= n; i++) if (!limit.passed(ax + (ex * i) / n, az + (ez * i) / n)) put(ax + (ex * i) / n, az + (ez * i) / n, roads.y[a] + ((roads.y[b] - roads.y[a]) * i) / n);
  }
  for (const r of tracks.runs) for (let s = 1; s < r.length; s += 2) if (!r.isDark(s)) { const p = r.at(s); put(p.x, p.z, p.y); }
  const over = new Set<string>();
  for (const [ix, iz, { buildings: b }] of tiles) {
    const at = (k: number) => [(ix + 0.5) * size + b.position[k * 4] * UNIT, b.position[k * 4 + 1] * UNIT, (iz + 0.5) * size + b.position[k * 4 + 2] * UNIT];
    for (let i = 0; i < b.index.length; i += 3) {
      const p = at(b.index[i]), q = at(b.index[i + 1]), r = at(b.index[i + 2]), det = (q[0] - p[0]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[0] - p[0]);
      if (Math.abs(det) < 0.05) continue; // a wall
      const x0 = Math.min(p[0], q[0], r[0]), x1 = Math.max(p[0], q[0], r[0]), z0 = Math.min(p[2], q[2], r[2]), z1 = Math.max(p[2], q[2], r[2]);
      for (let x = Math.floor(x0 / G) * G; x <= x1; x += G) for (let z = Math.floor(z0 / G) * G; z <= z1; z += G) for (const w of ways.get(cell(x, z)) ?? []) {
        const s = ((w[0] - p[0]) * (r[2] - p[2]) - (w[1] - p[2]) * (r[0] - p[0])) / det, t = ((q[0] - p[0]) * (w[1] - p[2]) - (q[2] - p[2]) * (w[0] - p[0])) / det;
        // a lane that ends right below the edge of a roof is not below it: 3 cm
        const inside = (part: number, a: number[], b: number[]) => (part * Math.abs(det)) / Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.03;
        if (inside(s, p, r) && inside(t, p, q) && inside(1 - s - t, q, r) && p[1] + (q[1] - p[1]) * s + (r[1] - p[1]) * t > w[2] + 0.5) over.add(spot(w[0], w[1]));
      }
    }
  }
  console.log(`${[...ways.values()].flat().length} places on bridges and tracks, ${over.size} below a house`, [...over].slice(0, 5).join(' | '));
  assert.deepEqual([...over].slice(0, 10), []);
});
