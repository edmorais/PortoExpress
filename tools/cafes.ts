/**
 * Puts out café tables and vending carts, the last step of the map: public/city/cafes.json.
 *  - Tables stand in front of real cafés, restaurants and bars, or on their terraces, where OpenStreetMap has them
 *    (data/porto-cafes.json, see fetch-cafes.mjs). Not all of them have tables outside: those that are said to, and some of the others.
 *  - Nobody has counted carts, which come and go. They stand on squares, in pedestrian streets and in parks, far from each other.
 * Everything keeps clear of walls, doors, trees, posts and rails, stands on nearly level ground, and leaves room for people to pass.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { busStops, crossings, edges, ground, inLandmark, kinds, limit, manifest, nodes as n, roads, terrain, tiles, tracks, walls, water, zones } from '../tests/city.ts';
import { gap, HALF, pack, type SetKind, type Setting } from '../src/city/cafes.ts';
import { SignPosts } from '../src/city/signPosts.ts';
import { UNIT } from '../src/city/tileFormat.ts';
import { DEPOTS, LANDMARKS, PLACES, position } from '../src/places.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { project } from './osm-streets.ts';

/** Metres of pavement that stay free between a set and the asphalt, or parked cars. */
const PASS = 1.3, PASS_PARKED = 1.1;
/** Metres from the middle of pedestrian streets, of the lines that people walk over squares, and of paths. */
const LANE = [1.7, 0.95, 1.15];
/** Metres to walls, to the middle of doors, to trees and posts, to the middle of a track, and to the next set. */
const WALL = 0.1, DOOR = 0.95, POST = 0.3, RAILS = 2.3, NEXT = 0.3;
/** How much the ground may lean, and how uneven it may be, in metres. */
const LEAN = 0.075, UNEVEN = 0.05;
/** Tables stand at most this far from the point on the map, and those of one café this close to its first one. */
const FAR = 13, ROW = 9;
/** Metres between two carts, and how many sets there are at most within 45 m. */
const APART = 260, CROWD = 16;

const lanes = new Lanes(roads, limit, walls), signs = new SignPosts(JSON.parse(readFileSync(new URL('../public/city/signs.json', import.meta.url), 'utf8')));
interface Cafe { id: string; kind: string; at: [number, number]; tags: Record<string, string>; area?: [number, number][] }
const { cafes }: { cafes: Cafe[] } = JSON.parse(readFileSync(new URL('../data/porto-cafes.json', import.meta.url), 'utf8'));
const chance = (x: number, z: number, k = 0) => { const v = Math.sin(Math.round(x * 10) * 12.9898 + Math.round(z * 10) * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };

// ---------------------------------------------------------------- doors, as the walls are painted (see tests/facades.test.ts)
const DOORS = 8, doors = new Map<number, [number, number][]>(), cellAt = (i: number, j: number) => i * 65536 + j;
for (const [ix, iz, { buildings: { position: p, index, grid, door, lines } }] of tiles) {
  const ox = (ix + 0.5) * manifest.tileSize, oz = (iz + 0.5) * manifest.tileSize;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 4, index[i + 1] * 4, index[i + 2] * 4], first = door[a], repeat = door[a + 1] || 256;
    if (first === 255 || grid[a + 3] === 5 || grid[a + 3] === 6 || grid[a + 3] > 9) continue; // blank walls, awnings and details
    const [au, av, bu, bv, cu, cv] = [a, b, c].flatMap((k) => [p[k + 3] * UNIT, p[k + 1] * UNIT]), area = (bu - au) * (cv - av) - (cu - au) * (bv - av);
    if (Math.abs(area) < 0.01) continue;
    for (let k = first % repeat; k < grid[a + 1]; k += repeat) {
      const left = lines[a + 2] * UNIT, u = (k + 0.5) * grid[a] * 0.05, v = left + ((lines[a + 3] * UNIT - left) * (k + 0.5)) / grid[a + 1] - (k === first ? (door[a + 3] >> 3) * 0.1 : 0) + 1;
      const s = ((u - au) * (cv - av) - (cu - au) * (v - av)) / area, t = ((bu - au) * (v - av) - (u - au) * (bv - av)) / area;
      if (s < 0 || t < 0 || s + t > 1) continue; // on another triangle of this wall
      const at = (q: number) => p[a + q] + (p[b + q] - p[a + q]) * s + (p[c + q] - p[a + q]) * t, x = at(0) * UNIT + ox, z = at(2) * UNIT + oz, cell = cellAt(Math.floor(x / DOORS), Math.floor(z / DOORS)), l = doors.get(cell);
      if (l) l.push([x, z]); else doors.set(cell, [[x, z]]);
    }
  }
}

// ---------------------------------------------------------------- whether a set fits
const placed: Setting[] = [], refused: Record<string, number> = {}, no = (why: string) => { refused[why] = (refused[why] ?? 0) + 1; return null; };
const depots = DEPOTS.map((d) => position(d, manifest.origin));
const stops = Array.from({ length: busStops.length / 3 }, (_, i) => { const e = busStops[i * 3], a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, t = busStops[i * 3 + 1] / (Math.hypot(n[b] - n[a], n[b + 1] - n[a + 1]) || 1); return [n[a] + (n[b] - n[a]) * t, n[a + 1] + (n[b + 1] - n[a + 1]) * t]; });
const reachOf = (kind: SetKind) => Math.hypot(...HALF[kind]);

/** The ends of a piece of road, and of a line that people walk along without cars. */
const road = (e: number) => { const a = edges[e * 2], b = edges[e * 2 + 1]; return [n[a * 3], n[a * 3 + 1], n[b * 3], n[b * 3 + 1], (roads.y[a] + roads.y[b]) / 2] as const; };
const line = (e: number) => { const a = zones.pieces[e * 2], b = zones.pieces[e * 2 + 1], p = zones.points; return [p[a * 2], p[a * 2 + 1], p[b * 2], p[b * 2 + 1], (zones.y[a] + zones.y[b]) / 2] as const; };

/** Whether a place is outdoors where people walk: a street, a square or a path is close, with nothing in between. */
function outside(x: number, z: number, y: number): boolean {
  const k = cellAt(Math.floor(x * 2), Math.floor(z * 2)), known = open.get(k);
  if (known !== undefined) return known;
  const is = reached(x, z, y);
  open.set(k, is);
  return is;
}
const open = new Map<number, boolean>();
function reached(x: number, z: number, y: number): boolean {
  const reach = 15, ways = [...roads.within(x - reach, z - reach, x + reach, z + reach)].filter((e) => !roads.covered[e] && kinds[e]).map(road).concat([...zones.within(x - reach, z - reach, x + reach, z + reach)].map(line));
  return ways.some(([ax, az, bx, bz, h]) => {
    const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), px = ax + ex * t, pz = az + ez * t;
    return Math.abs(h - y) < 2.5 && Math.hypot(px - x, pz - z) < reach && walls.firstHit(px, pz, x, z, y + 0.5) === 1 && walls.firstHit(px, pz, x, z, y + 1.6) === 1;
  });
}

/** Whether the edge of the map is far from the square of 50 m around a place. */
const deep = new Map<number, boolean>(), central = (x: number, z: number) => { const i = Math.floor(x / 50), j = Math.floor(z / 50), k = cellAt(i, j); let v = deep.get(k); if (v === undefined) deep.set(k, (v = limit.inside((i + 0.5) * 50, (j + 0.5) * 50) && limit.distance((i + 0.5) * 50, (j + 0.5) * 50) > 45)); return v; };

/** A set at a place, if there is room. dx, dz: where its front points. */
function fit(kind: SetKind, x: number, z: number, dx: number, dz: number): Setting | null {
  const [wide, deep] = HALF[kind], reach = reachOf(kind);
  if (!central(x, z) && (!limit.inside(x, z) || limit.distance(x, z) < 6)) return no('outside the map');
  const base = terrain.at(x, z), s: Setting = { kind, tint: 0, x, y: base, z, dx, dz, slope: 0, bank: 0 }, high = (right: number, front: number) => { const px = x - dz * right + dx * front, pz = z + dx * right + dz * front; return water.at(px, pz) ? NaN : ground.surface(px, pz, base + 0.9); };
  if (!outside(x, z, base)) return no('indoors or a yard');
  for (const e of roads.within(x - 16, z - 16, x + 16, z + 16)) {
    if (roads.covered[e]) continue;
    const [ax, az, bx, bz, h] = road(e), d = gap(s, ax, az, bx, bz);
    if (d > 16 || Math.abs(h - base) > 3) continue;
    const side = (z - az) * (bx - ax) - (x - ax) * (bz - az) > 0 ? 1 : 0, row = lanes.rows(e)[side];
    if (d < Math.max(roads.half[e] / 10 + (kinds[e] ? PASS : 0.4), row ? row + PASS_PARKED : 0)) return no('street');
  }
  for (const e of zones.within(x - 4, z - 4, x + 4, z + 4)) { const [ax, az, bx, bz] = line(e); if (gap(s, ax, az, bx, bz) < LANE[zones.kinds[e]]) return no('walkway'); }
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (tracks.distance(x - dz * a * wide + dx * b * deep, z + dx * a * wide + dz * b * deep) < RAILS) return no('tracks');
  // the ground: a plane through the middle, and how far its corners and sides are from that
  s.y = high(0, 0); s.slope = (high(0, deep) - high(0, -deep)) / (2 * deep); s.bank = (high(wide, 0) - high(-wide, 0)) / (2 * wide);
  let uneven = 0;
  for (const a of [-1, -0.5, 0, 0.5, 1]) for (const b of [-1, 0, 1]) uneven = Math.max(uneven, Math.abs(high(a * wide, b * deep) - s.y - s.slope * b * deep - s.bank * a * wide));
  if (!(uneven < UNEVEN && Math.abs(s.slope) < LEAN && Math.abs(s.bank) < LEAN) || Math.abs(s.y - base) > 0.5) return no('ground');
  let near = false;
  walls.near(x, z, reach + 0.5, (x0, z0, x1, z1, bottom, top) => { if (bottom < s.y + 2.5 && top > s.y + 0.12 && gap(s, x0, z0, x1, z1) < WALL) near = true; });
  if (near) return no('wall');
  walls.poles(x, z, reach + 0.6, (px, pz) => { if (gap(s, px, pz) < POST) near = true; });
  if (near || signs.within(x, z, reach + 0.6).some((o) => gap(s, o.x, o.z) < POST)) return no('post');
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [px, pz] of doors.get(cellAt(Math.floor(x / DOORS) + i, Math.floor(z / DOORS) + j)) ?? []) if (gap(s, px, pz) < DOOR) return no('door');
  if (crossings.at(x, z, 2 + wide, 3 + wide) || stops.some(([px, pz]) => Math.hypot(px - x, pz - z) < 9) || depots.some((d) => Math.hypot(d.x - x, d.z - z) < 14)) return no('crossing, stop or depot');
  let crowd = 0;
  for (const o of placed) {
    if (Math.abs(o.x - x) > 45 || Math.abs(o.z - z) > 45) continue;
    crowd++;
    const [w, d] = HALF[o.kind], corner = (a: number, b: number) => [o.x - o.dz * a * w + o.dx * b * d, o.z + o.dx * a * w + o.dz * b * d] as const, all = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    if (all.some((c, i) => gap(s, ...c, ...all[(i + 1) % 4]) < NEXT) || gap(o, x, z) < 0.1) return no('another set');
  }
  if (crowd >= CROWD) return no('enough here');
  return inLandmark(x, z) ? no('indoors or a yard') : s;
}

// ---------------------------------------------------------------- tables
interface Spot { x: number; z: number; dx: number; dz: number; d: number }
/** Places along the walls around a point, the nearest first. deep: half the depth of the set. */
function along(x: number, z: number, deep: number): Spot[] {
  const out: Spot[] = [], y = terrain.at(x, z), seen = new Set<string>();
  walls.near(x, z, FAR + 2, (x0, z0, x1, z1, bottom, top) => {
    const long = Math.hypot(x1 - x0, z1 - z0), name = `${x0} ${z0} ${x1} ${z1}`;
    if (long < 1.6 || top < y + 2.6 || bottom > y + 1.5 || seen.has(name)) return;
    seen.add(name);
    for (const s of [1, -1]) for (let t = 0.9; t < long - 0.8; t += 0.45) {
      const dx = (-(z1 - z0) / long) * s, dz = ((x1 - x0) / long) * s, px = x0 + ((x1 - x0) * t) / long + dx * (deep + WALL + 0.06), pz = z0 + ((z1 - z0) * t) / long + dz * (deep + WALL + 0.06), d = Math.hypot(px - x, pz - z);
      if (d < FAR) out.push({ x: px, z: pz, dx, dz, d });
    }
  });
  return out.sort((a, b) => a.d - b.d);
}
/** Places on open ground around a point, looking the way the nearest street or walkway runs. */
function around(x: number, z: number, from: number, to: number): Spot[] {
  const out: Spot[] = [];
  let best: readonly number[] | null = null, least = 30;
  for (const e of zones.within(x - 25, z - 25, x + 25, z + 25)) { const l = line(e), d = Math.hypot((l[0] + l[2]) / 2 - x, (l[1] + l[3]) / 2 - z); if (d < least) { least = d; best = l; } }
  const a = best ? Math.atan2(best[3] - best[1], best[2] - best[0]) : chance(x, z, 5) * 6.28, dx = Math.cos(a), dz = Math.sin(a);
  for (let i = -Math.ceil(to / 0.8); i <= to / 0.8; i++) for (let j = -Math.ceil(to / 0.8); j <= to / 0.8; j++) {
    const px = i * 0.8, pz = j * 0.8, d = Math.hypot(px, pz);
    if (d >= from && d < to) out.push({ x: x + dx * px - dz * pz, z: z + dz * px + dx * pz, dx, dz, d });
  }
  return out.sort((p, q) => p.d - q.d);
}
/** Puts out up to so many sets of a café: the first at the first place where one fits, and the others in line with it. */
function serve(spots: (kind: SetKind) => Spot[], many: number, likes: SetKind[], tint: number, row = ROW): number {
  for (const kind of likes) {
    let first: Setting | null = null, count = 0;
    for (const p of spots(kind)) {
      if (first && (Math.hypot(p.x - first.x, p.z - first.z) > row || p.dx * first.dx + p.dz * first.dz < 0.97)) continue;
      const s = fit(kind, p.x, p.z, p.dx, p.dz);
      if (!s) continue;
      s.tint = tint; first ??= s; placed.push(s);
      if (++count >= many) break;
    }
    if (count) return count;
  }
  return 0;
}

/** How likely a café has tables outside if nobody has said so, and how many at most. */
const LIKELY: Record<string, [number, number]> = { cafe: [0.4, 3], pastry: [0.4, 2], ice_cream: [0.45, 2], bar: [0.35, 3], pub: [0.35, 3], restaurant: [0.22, 3], fast_food: [0.15, 2], bakery: [0.15, 1], biergarten: [1, 5], kiosk: [0.6, 3] };
const TINTS = 7, report: Record<string, [number, number]> = {}, told = (what: string, sets: number) => { const r = (report[what] ??= [0, 0]); if (sets) { r[0]++; r[1] += sets; } };
let left = 0;
// real terraces first, then cafés that are said to have tables outside, then the others
const rank = (c: Cafe) => (c.kind === 'terrace' ? 0 : c.tags.outdoor_seating && c.tags.outdoor_seating !== 'no' ? 1 : 2);
for (const c of [...cafes].sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1))) {
  const [x, z] = project(c.at), r = rank(c), [likely, most] = LIKELY[c.kind] ?? [0, 0];
  if (!limit.inside(x, z) || c.tags.outdoor_seating === 'no' || (r === 2 && (c.tags.indoor || (c.tags.level && !/^0\b/.test(c.tags.level)) || Number(c.tags.layer) < 0 || chance(x, z, 1) > likely))) continue;
  const tint = Math.floor(chance(x, z, 2) * TINTS), sun = chance(x, z, 3) < 0.55, large: SetKind = sun ? 'shade' : 'four', many = r === 1 ? 2 + Math.floor(chance(x, z, 4) * 3.4) : 1 + Math.floor(chance(x, z, 4) * most);
  let sets = 0;
  if (r === 0) {
    const area = c.area?.map((p) => project(p)), inside = (px: number, pz: number) => !area || area.reduce((hit, [ax, az], i) => { const [bx, bz] = area[(i + 1) % area.length]; return az > pz !== bz > pz && px < ((bx - ax) * (pz - az)) / (bz - az) + ax ? !hit : hit; }, false);
    const wide = area ? Math.min(20, Math.max(...area.map(([px, pz]) => Math.hypot(px - x, pz - z)))) : 7;
    sets = serve(() => around(x, z, 0, wide).filter((p) => inside(p.x, p.z)), 8, [large, 'two'], tint, 25) || serve((k) => along(x, z, HALF[k][1]), 4, [large, 'two'], tint);
  } else if (c.kind === 'kiosk' || c.tags.building === 'kiosk') sets = serve(() => around(x, z, 2.4, 10), many, [large, 'two'], tint, 7);
  else {
    // small tables along the wall in narrow streets, large ones where there is room
    sets = serve((k) => along(x, z, HALF[k][1]), many, chance(x, z, 6) < 0.6 ? [large, 'two'] : ['two', large], tint);
    if (!sets && r === 1) sets = serve(() => around(x, z, 3, 16), many, [large, 'two'], tint, 7); // on the square before it
  }
  told(['terraces', 'cafés with tables outside', 'other cafés'][r], sets);
  if (!sets) left++;
}

// ---------------------------------------------------------------- carts
const famous = [...LANDMARKS, ...PLACES].map((p) => position(p, manifest.origin)), COAST = -3300, tables = placed.length;
/** Metres from a well-known place within which carts stand: in streets and on squares without cars, and on paths. By the sea they stand everywhere. */
const FAMOUS = [600, 500, 260];
const ways: { e: number; order: number }[] = [];
zones.kinds.forEach((kind, e) => {
  const [ax, az, bx, bz] = line(e), x = (ax + bx) / 2, z = (az + bz) / 2, away = Math.min(...famous.map((f) => Math.hypot(f.x - x, f.z - z)));
  if (away < FAMOUS[kind] || (x < COAST && kind < 2)) ways.push({ e, order: chance(x, z, 7) + away / 800 + (kind === 2 ? 0.3 : 0) }); // the closest first, more or less
});
const carts: Setting[] = [];
for (const { e } of ways.sort((a, b) => a.order - b.order)) {
  const [ax, az, bx, bz] = line(e), long = Math.hypot(bx - ax, bz - az), x = (ax + bx) / 2, z = (az + bz) / 2;
  if (long < 1 || carts.some((c) => Math.hypot(c.x - x, c.z - z) < APART)) continue;
  const wet = [-60, 60, 0].some((dx) => [-60, 60, 0].some((dz) => water.at(x + dx, z + dz))), r = chance(x, z, 8);
  const kind: SetKind = x < COAST || wet ? (r < 0.75 ? 'ice' : 'chestnuts') : r < 0.4 ? 'chestnuts' : r < 0.7 ? 'flowers' : 'ice';
  for (const side of chance(x, z, 9) < 0.5 ? [1, -1] : [-1, 1]) {
    // its front towards those who come by
    const dx = ((bz - az) / long) * side, dz = (-(bx - ax) / long) * side;
    const s = [0.1, 0.6, 1.2, 2].map((more) => LANE[zones.kinds[e]] + HALF[kind][1] + more).reduce<Setting | null>((hit, off) => hit ?? fit(kind, x - dx * off, z - dz * off, dx, dz), null);
    if (!s) continue;
    s.tint = Math.floor(r * 97) % TINTS;
    placed.push(s); carts.push(s);
    break;
  }
}

placed.sort((a, b) => a.x - b.x || a.z - b.z);
writeFileSync(new URL('../public/city/cafes.json', import.meta.url), JSON.stringify({ sets: placed.flatMap(pack) }));
const count = (k: SetKind) => placed.filter((s) => s.kind === k).length;
console.log(`café tables: ${tables} (${(['two', 'four', 'shade'] as const).map((k) => `${k} ${count(k)}`).join(', ')}) at ${Object.entries(report).map(([k, [c, s]]) => `${c} ${k} (${s})`).join(', ')}, no room at ${left} | carts: ${carts.length} (${(['chestnuts', 'ice', 'flowers'] as const).map((k) => `${k} ${count(k)}`).join(', ')}) | places not used: ${Object.entries(refused).map(([k, c]) => `${k} ${c}`).join(', ')}`);
