// Checks that trees stand on dry land, out of the way of cars, with their roots at ground level, that they are not all alike,
// and that those along the streets (tools/planting.ts) are where there is room for them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ground, lamps, limit, manifest, roads, terrain, tiles, walls } from './city.ts';
import { Car } from '../src/car/physics.ts';
import { UNIT, WATER } from '../src/city/tileFormat.ts';
import { BUSH, FORMS, POST, PRUNED, shapeOf } from '../src/city/treeForms.ts';

const CELL = 10, size = manifest.tileSize, { nodes, edges, kinds, half } = roads;
const key = (x: number, z: number) => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL);

test('trees leave the roads free', () => {
  const near = new Map<number, number[]>();
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, r = half[e] / 10 + 1;
    if (nodes[a + 2] < -2 && nodes[b + 2] < -2) continue; // tunnels: the trees are above them
    const x0 = Math.min(nodes[a], nodes[b]) - r, x1 = Math.max(nodes[a], nodes[b]) + r, z0 = Math.min(nodes[a + 1], nodes[b + 1]) - r, z1 = Math.max(nodes[a + 1], nodes[b + 1]) + r;
    for (let x = Math.floor(x0 / CELL) * CELL; x <= x1; x += CELL) for (let z = Math.floor(z0 / CELL) * CELL; z <= z1; z += CELL) {
      const list = near.get(key(x, z));
      if (list) list.push(e); else near.set(key(x, z), [e]);
    }
  }
  const onRoad: string[] = [], wet: string[] = [], floating: string[] = [];
  let count = 0;
  for (const [ix, iz, { trees }] of tiles) for (let i = 0; i < trees.length; i += 4) {
    const x = (ix + 0.5) * size + trees[i] * UNIT, y = trees[i + 1] * UNIT, z = (iz + 0.5) * size + trees[i + 2] * UNIT, at = `${x.toFixed(1)},${z.toFixed(1)}`;
    count++;
    if (y < WATER + 0.3) wet.push(at);
    if (Math.abs(terrain.at(x, z) - y) > 0.6) floating.push(`${at} by ${(y - terrain.at(x, z)).toFixed(1)}`);
    for (const e of near.get(key(x, z)) ?? []) {
      const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, ex = nodes[b] - nodes[a], ez = nodes[b + 1] - nodes[a + 1];
      const t = Math.max(0, Math.min(1, ((x - nodes[a]) * ex + (z - nodes[a + 1]) * ez) / (ex * ex + ez * ez)));
      if (Math.hypot(x - nodes[a] - ex * t, z - nodes[a + 1] - ez * t) < half[e] / 10 + 0.4) { // those along a street stand on its pavement
        onRoad.push(at); break; }
    }
  }
  console.log(`trees: ${count}, ${onRoad.length} on roads, ${wet.length} in the water, ${floating.length} off the ground`);
  assert.ok(count > 250000);
  assert.deepEqual(onRoad.slice(0, 10), []);
  assert.deepEqual(wet.slice(0, 10), []);
  assert.ok(floating.length < count * 0.001, floating.slice(0, 10).join('\n'));
});

const street = tiles.flatMap(([ix, iz, { trees }]) => Array.from({ length: trees.length / 4 }, (_, i) => ({ x: (ix + 0.5) * size + trees[i * 4] * UNIT, y: trees[i * 4 + 1] * UNIT, z: (iz + 0.5) * size + trees[i * 4 + 2] * UNIT, code: trees[i * 4 + 3] })))
  .filter((t) => (t.code & (POST + PRUNED)) === POST + PRUNED);
const toWall = (x: number, z: number, low: number, high: number) => {
  let d = 9;
  walls.near(x, z, 8, (x0, z0, x1, z1, bottom, top) => { if (top < low || bottom > high) return; const ex = x1 - x0, ez = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x0 + ex * t - x, z0 + ez * t - z)); });
  return d;
};

test('trees along the streets leave room for people, houses and traffic', () => {
  const tight: string[] = [], inside: string[] = [], over: string[] = [], lamp: string[] = [];
  for (const t of street) {
    const at = `${t.x.toFixed(1)},${t.z.toFixed(1)}`, { radius } = shapeOf(t.code);
    if (toWall(t.x, t.z, t.y + 1.5, t.y + 2) < 0.8) tight.push(at); // the kerbs of the trams are lower
    if (radius > toWall(t.x, t.z, t.y + 3.2, t.y + 8)) inside.push(at);
    const road = Math.min(9, ...roads.within(t.x - 9, t.z - 9, t.x + 9, t.z + 9).filter((e) => !roads.covered[e]).map((e) => {
      const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, ex = nodes[b] - nodes[a], ez = nodes[b + 1] - nodes[a + 1], k = Math.max(0, Math.min(1, ((t.x - nodes[a]) * ex + (t.z - nodes[a + 1]) * ez) / (ex * ex + ez * ez || 1)));
      return Math.hypot(t.x - nodes[a] - ex * k, t.z - nodes[a + 1] - ez * k) - roads.half[e] / 10;
    }));
    if (road < 0.4 || radius > road + 1.6) over.push(at);
    lamps.near(t.x, t.z, 1.5, (x, z) => { if (Math.hypot(x - t.x, z - t.z) < 1.5) lamp.push(at); });
  }
  console.log(`${street.length} along streets: ${tight.length} too close to a wall, ${inside.length} with leaves in a house, ${over.length} too far over the road, ${lamp.length} beside a lamp post`, [tight, inside, over, lamp].map((l) => l.slice(0, 4).join(' ')));
  assert.ok(street.length > 12000 && street.length < 32000);
  assert.deepEqual([tight, inside, over, lamp].map((l) => l.length), [0, 0, 0, 0]);
});

/** A place on the map: the same projection as in tools/planting.ts. */
function project(lat: number, lon: number): [x: number, z: number] {
  const [lat0, lon0] = (manifest as unknown as { origin: [number, number] }).origin, rad = Math.PI / 180, radius = 6378137, l = (lon - lon0) * rad, b = Math.sin(l) * Math.cos(lat * rad);
  return [0.5 * radius * Math.log((1 + b) / (1 - b)), -radius * (Math.atan(Math.tan(lat * rad) / Math.cos(l)) - lat0 * rad)];
}
const data = (name: string) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
/** All places where a tree is known to stand, from the city and from OpenStreetMap, by squares of 10 m. */
const known = new Map<number, [number, number][]>();
{
  const put = (x: number, z: number) => { const l = known.get(key(x, z)); if (l) l.push([x, z]); else known.set(key(x, z), [[x, z]]); };
  const green: { trees: [number, number][]; things: { tags: Record<string, string>; outer: [number, number][][] }[] } = data('porto-green');
  for (const [lat, lon] of [...data('porto-trees').trees, ...green.trees]) put(...project(lat, lon));
  for (const { tags, outer } of green.things) if (tags.natural === 'tree_row') for (const line of outer) for (let i = 1; i < line.length; i++) {
    const [ax, az] = project(...line[i - 1]), [bx, bz] = project(...line[i]), n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3);
    for (let k = 0; k <= n; k++) put(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
  }
}
const isKnown = (x: number, z: number, d: number) => [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => (known.get(key(x + i * CELL, z + j * CELL)) ?? []).some(([px, pz]) => Math.hypot(px - x, pz - z) < d)));

test('gardens and parks have their trees', () => {
  // in every garden the city has counted, most of those trees stand; and no larger one is without any
  const green: { things: { tags: Record<string, string>; outer: [number, number][][] }[] } = data('porto-green'), poor: string[] = [], bare: string[] = [];
  const counted = (data('porto-trees').trees as [number, number][]).map(([lat, lon]) => project(lat, lon)), every = tiles.flatMap(([ix, iz, { trees }]) => Array.from({ length: trees.length / 4 }, (_, i): [number, number] => [(ix + 0.5) * manifest.tileSize + trees[i * 4] * UNIT, (iz + 0.5) * manifest.tileSize + trees[i * 4 + 2] * UNIT]));
  const squares = (list: [number, number][]) => { const m = new Map<string, [number, number][]>(); for (const t of list) { const k = `${Math.floor(t[0] / 50)} ${Math.floor(t[1] / 50)}`; if (m.has(k)) m.get(k)!.push(t); else m.set(k, [t]); } return m; };
  const there = squares(every), city = squares(counted);
  let gardens = 0;
  for (const { tags, outer } of green.things) if (tags.leisure === 'garden' || tags.leisure === 'park') for (const line of outer.map((l) => l.map(([lat, lon]) => project(lat, lon)))) {
    const xs = line.map((p) => p[0]), zs = line.map((p) => p[1]), [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    const area = Math.abs(line.reduce((s, [ax, az], i) => { const [bx, bz] = line[(i + 1) % line.length]; return s + ax * bz - az * bx; }, 0)) / 2;
    if (area < 1000 || !limit.inside(x, z)) continue;
    const inside = (px: number, pz: number) => line.reduce((hit, [ax, az], i) => { const [bx, bz] = line[(i + 1) % line.length]; return az > pz !== bz > pz && px < ((bx - ax) * (pz - az)) / (bz - az) + ax ? !hit : hit; }, false);
    const count = (m: Map<string, [number, number][]>) => { let n = 0; for (let i = Math.floor(x0 / 50); i <= x1 / 50; i++) for (let j = Math.floor(z0 / 50); j <= z1 / 50; j++) for (const [px, pz] of m.get(`${i} ${j}`) ?? []) if (inside(px, pz)) n++; return n; };
    const now = count(there), real = count(city), name = `${tags.name ?? tags.leisure} ${Math.round(x)},${Math.round(z)}: ${now} of ${real}, ${Math.round(area)} m²`;
    gardens++;
    if (now < real * 0.6) poor.push(name);
    if (!now) bare.push(name);
  }
  console.log(`${gardens} larger gardens and parks, ${poor.length} with too few of their trees: ${poor.join(' | ')}, ${bare.length} without any: ${bare.join(' | ')}`);
  assert.ok(gardens > 300);
  assert.ok(poor.length <= 3 && bare.length <= gardens * 0.03);
});

test('only streets that really have trees have them', () => {
  const raw: { names: string[]; edges: number[] } = JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), byStreet = new Map<string, number>(), nameOf = new Int32Array(kinds.length), made: string[] = [];
  for (let i = 0, at = 0; i < raw.edges.length; i += 2) nameOf.fill(raw.edges[i], at, at += raw.edges[i + 1]);
  let pavement = 0;
  for (const [ix, iz, { trees }] of tiles) for (let i = 0; i < trees.length; i += 4) if ((trees[i + 3] & 3) !== BUSH) {
    const x = (ix + 0.5) * size + trees[i] * UNIT, y = trees[i + 1] * UNIT, z = (iz + 0.5) * size + trees[i + 2] * UNIT;
    let gap = 5, own = -1, cx = 0, cz = 0;
    for (const e of roads.within(x - 14, z - 14, x + 14, z + 14)) {
      const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, ex = nodes[b] - nodes[a], ez = nodes[b + 1] - nodes[a + 1], t = Math.max(0, Math.min(1, ((x - nodes[a]) * ex + (z - nodes[a + 1]) * ez) / (ex * ex + ez * ez || 1))), px = nodes[a] + ex * t, pz = nodes[a + 1] + ez * t, d = Math.hypot(px - x, pz - z) - half[e] / 10;
      if (!roads.covered[e] && d < gap) { gap = d; own = e; cx = px; cz = pz; }
    }
    if (own < 0 || walls.firstHit(cx, cz, x, z, y + 0.5) < 1) continue; // behind a wall or a fence it is in a garden
    pavement++;
    const name = raw.names[nameOf[own]];
    byStreet.set(name, (byStreet.get(name) ?? 0) + 1);
    if (!isKnown(x, z, 7.5)) made.push(`${x.toFixed(0)},${z.toFixed(0)}`);
  }
  const at = (name: string) => byStreet.get(name) ?? 0, some = ['Avenida dos Combatentes da Grande Guerra', 'Avenida de Fernão de Magalhães', 'Avenida da Boavista', 'Rua de Sá da Bandeira', 'Avenida dos Aliados'], none = ['Rua de Santa Catarina', 'Rua de Cedofeita', 'Rua de João Pedro Ribeiro', 'Rua de Alexandre Herculano'];
  console.log(`${pavement} trees beside streets, ${made.length} of them made up ${made.slice(0, 12).join(' | ')}\n`, [...some, ...none].map((n) => `${n} ${at(n)}`).join(', '), `| ${[...byStreet.values()].filter((n) => n > 4).length} streets with 5 or more`);
  assert.ok(at(some[0]) > 80 && at(some[1]) > 250);
  for (const n of none) assert.ok(at(n) < 4, `${n}: ${at(n)}`);
  assert.ok(made.length < 0.005 * pavement);
});

test('trees come in many shapes and sizes', () => {
  const forms = new Map<string, number>(), sizes = new Array(16).fill(0), high: number[] = [];
  for (const [, , { trees }] of tiles) for (let i = 3; i < trees.length; i += 4) {
    const s = shapeOf(trees[i]);
    forms.set(s.form.name, (forms.get(s.form.name) ?? 0) + 1);
    if (s.kind !== BUSH) { sizes[(trees[i] >> 2) & 15]++; high.push(s.trunk + s.height); }
  }
  high.sort((a, b) => a - b);
  const at = (k: number) => high[Math.floor(high.length * k)];
  console.log([...forms].map(([k, v]) => `${k} ${v}`).join(', '), `| height ${[0.05, 0.25, 0.5, 0.75, 0.95].map((k) => at(k).toFixed(1)).join(' ')} m`);
  assert.equal(forms.size, FORMS.flat().length);
  assert.ok(Math.max(...sizes) < 0.2 * high.length);
  assert.ok(at(0.95) > 2.2 * at(0.05));
});

test('a tree stops the car', () => {
  const rolling = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  let tried = 0, hit = 0;
  for (let i = 0; i < street.length; i += Math.floor(street.length / 400)) {
    const t = street[i], p = roads.nearest(t.x, t.z, 14);
    if (!p) continue;
    const l = Math.hypot(p.x - t.x, p.z - t.z), dx = (p.x - t.x) / l, dz = (p.z - t.z) / l, car = new Car();
    if (walls.firstHit(t.x + dx * 6, t.z + dz * 6, t.x - dx * 0.5, t.z - dz * 0.5, t.y + 0.8) < 1) continue;
    car.place(t.x + dx * 6, t.z + dz * 6, Math.atan2(dx, dz), t.y); car.vx = -dx * 14; car.vz = -dz * 14;
    let most = 0;
    for (let k = 0; k < 90; k++) { car.step(1 / 120, rolling, walls, ground); most = Math.max(most, car.impact); }
    tried++;
    if (most > 3) hit++;
  }
  console.log(`${hit} of ${tried} trees stop the car`);
  assert.ok(tried > 200 && hit === tried);
});
