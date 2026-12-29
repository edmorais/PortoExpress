// Room on the streets of the whole city: no house stands in the asphalt, wide streets have their lanes and
// one width from junction to junction, and widths change slowly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Streets, type StreetData } from '../src/game/streets.ts';
import { limit, manifest, nodes, roads, terrain, walls } from './city.ts';

const data: StreetData = JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8'));
const streets = new Streets(data, roads, manifest.origin, manifest.classes), count = roads.kinds.length;
const inside: { e: number; x: number; z: number; dx: number; dz: number; long: number }[] = [];
for (let e = 0; e < count; e++) {
  const a = roads.edges[e * 2] * 3, b = roads.edges[e * 2 + 1] * 3, x = nodes[a], z = nodes[a + 1], ex = nodes[b] - x, ez = nodes[b + 1] - z, long = Math.hypot(ex, ez);
  if (long > 0.5 && !roads.covered[e] && roads.kinds[e] && limit.inside(x + ex / 2, z + ez / 2) && limit.distance(x + ex / 2, z + ez / 2) > 12) inside.push({ e, x, z, dx: ex / long, dz: ez / long, long });
}

test('no building stands in the asphalt', () => {
  /** Metres from the middle of a road to the first wall of a building, to one side. */
  const free = (x: number, z: number, nx: number, nz: number, most: number, y: number) => {
    let best = most;
    walls.near(x + (nx * most) / 2, z + (nz * most) / 2, most / 2 + 0.1, (x0, z0, x1, z1, bottom, top) => {
      const ex = x1 - x0, ez = z1 - z0, across = nx * ez - nz * ex;
      if (bottom > y + 1.6 || top < y + 0.6 || top - bottom < 2.2 || Math.hypot(ex, ez) < 0.4 || Math.abs(across) < 1e-9) return; // not barriers, fences and posts
      const t = ((x0 - x) * ez - (z0 - z) * ex) / across, s = ((x0 - x) * nz - (z0 - z) * nx) / across;
      if (t >= 0 && t < best && s >= 0 && s <= 1) best = t;
    });
    return best;
  };
  let metres = 0, bad = 0, deep = 0;
  const worst: [number, string][] = [];
  for (const { e, x, z, dx, dz, long } of inside) {
    const half = roads.half[e] / 10, a = roads.edges[e * 2], b = roads.edges[e * 2 + 1], raised = nodes[a * 3 + 2] || nodes[b * 3 + 2];
    for (let s = 0.75; s < long; s += 1.5) {
      const px = x + dx * s, pz = z + dz * s, y = raised ? roads.y[a] + ((roads.y[b] - roads.y[a]) * s) / long : terrain.at(px, pz);
      const into = half - Math.min(free(px, pz, dz, -dx, half, y), free(px, pz, -dz, dx, half, y));
      metres += 1.5;
      if (into > 0.3) bad += 1.5;
      if (into > 1) { deep += 1.5; worst.push([into, `${streets.of(e)} ${px.toFixed(0)},${pz.toFixed(0)}`]); }
    }
  }
  const named = [...new Set(worst.sort((p, q) => q[0] - p[0]).map((w) => w[1].replace(/ [-\d,]+$/, '')))];
  console.log(`${(metres / 1000).toFixed(0)} km of streets, walls more than 30 cm in the asphalt along ${bad.toFixed(0)} m, more than 1 m along ${deep.toFixed(0)} m: ${worst.slice(0, 8).map((w) => w[1]).join(' | ')} (${named.length} streets)`);
  assert.ok(bad / metres < 0.006, `${bad} m with walls in the asphalt`);
  assert.ok(deep / metres < 0.002, `${deep} m with walls deep in the asphalt`);
});

test('wide streets have their lanes', () => {
  for (const [name, least] of [['Rua de Damião de Góis', 380], ['Rua de João Pedro Ribeiro', 300], ['Avenida de Fernão de Magalhães', 2200]] as const) {
    let metres = 0, most = 0;
    for (const { e, long } of inside) {
      if (streets.of(e) !== name) continue;
      const lanes = roads.lanes(e) * (roads.oneWay(e) ? 1 : 2) + +roads.middleLane(e);
      if (lanes > 2) metres += long;
      most = Math.max(most, lanes);
      assert.ok(roads.half[e] / 5 >= lanes * 2.55 || lanes < 3, `${name}: ${lanes} lanes on ${roads.half[e] / 5} m`);
    }
    console.log(`${name}: three lanes or more along ${metres.toFixed(0)} m, at most ${most}`);
    assert.ok(metres > least, `${name}: ${metres.toFixed(0)} m`);
  }
});

test('streets get wider and narrower little by little', () => {
  const ends = new Map<number, number[]>(), steps: [number, string][] = [];
  for (const { e } of inside) if (roads.kinds[e] < 6 && !roads.slipRoad(e)) for (const n of [roads.edges[e * 2], roads.edges[e * 2 + 1]]) ends.set(n, [...(ends.get(n) ?? []), e]);
  for (const [n, own] of ends) {
    if (own.length !== 2 || roads.at(n).length !== 2 || roads.kinds[own[0]] !== roads.kinds[own[1]]) continue;
    const step = Math.abs(roads.half[own[0]] - roads.half[own[1]]) / 10;
    if (step > 1) steps.push([step, `${streets.of(own[0])} ${nodes[n * 3].toFixed(0)},${nodes[n * 3 + 1].toFixed(0)} ${step}`]);
  }
  console.log(`${steps.length} places where the width jumps by more than 1 m on a side: ${steps.sort((a, b) => b[0] - a[0]).slice(0, 8).map((s) => s[1]).join(' | ')}`);
  assert.ok(steps.length < 60, `${steps.length} jumps`);
});

test('wide streets keep one width and their lanes from junction to junction', () => {
  const ends = new Map<number, number[]>(), long = new Map(inside.map((i) => [i.e, i.long]));
  for (let e = 0; e < count; e++) if (roads.kinds[e]) for (const n of [roads.edges[e * 2], roads.edges[e * 2 + 1]]) ends.set(n, [...(ends.get(n) ?? []), e]);
  const lanes = (e: number) => roads.lanes(e) * (roads.oneWay(e) ? 1 : 2) + +roads.middleLane(e);
  const seen = new Set<number>(), found: [number, string][] = [];
  let metres = 0, uneven = 0, changing = 0;
  for (const { e: first } of inside) {
    if (seen.has(first) || roads.kinds[first] < 3 || roads.kinds[first] > 5 || roads.slipRoad(first)) continue;
    const row = [first];
    seen.add(first);
    for (const way of [1, 0]) for (let e = first, n = roads.edges[e * 2 + way]; ; ) {
      const next = ends.get(n)!.find((f) => f !== e);
      if (ends.get(n)!.length !== 2 || next === undefined || seen.has(next) || !long.has(next) || roads.oneWay(next) !== roads.oneWay(e)) break;
      seen.add(next);
      if (way) row.push(next); else row.unshift(next);
      n = roads.edges[next * 2] === n ? roads.edges[next * 2 + 1] : roads.edges[next * 2]; e = next;
    }
    // the first and the last metres belong to the junctions: a street may widen towards a wider one there
    const all = row.reduce((s, e) => s + long.get(e)!, 0);
    let s = 0;
    const own = row.filter((e) => { const from = s; s += long.get(e)!; return s > 14 && from < all - 14; });
    if (all < 40 || !own.length || (Math.max(...own.map(lanes)) < 3 && Math.max(...own.map((e) => roads.half[e])) < 38)) continue;
    metres += all;
    const wide = own.map((e) => roads.half[e] / 5), apart = Math.max(...wide) - Math.min(...wide);
    if (apart > 0.7) { uneven += all; found.push([all, `${streets.of(first)} ${nodes[roads.edges[row[row.length >> 1] * 2] * 3].toFixed(0)},${nodes[roads.edges[row[row.length >> 1] * 2] * 3 + 1].toFixed(0)} ${Math.min(...wide)}-${Math.max(...wide)} m`]); }
    if (new Set(own.map(lanes)).size > 1) changing += all;
  }
  console.log(`${(metres / 1000).toFixed(0)} km of wide streets, ${(uneven / 1000).toFixed(1)} km where the width changes between junctions, ${(changing / 1000).toFixed(1)} km where the lanes do: ${found.sort((a, b) => b[0] - a[0]).slice(0, 8).map((f) => f[1]).join(' | ')}`);
  assert.ok(uneven / metres < 0.05, `${uneven.toFixed(0)} m of ${metres.toFixed(0)}`);
  assert.ok(changing / metres < 0.02, `${changing.toFixed(0)} m of ${metres.toFixed(0)}`);
});
