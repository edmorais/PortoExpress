/**
 * Works out how busy every part of the city is, the last step of the map: public/city/bustle.bin, read by src/people/bustle.ts.
 * Everything comes from the files of OpenStreetMap in data/:
 *  - cafés, restaurants and bars, where people go out (porto-cafes.json);
 *  - faculties, schools and hospitals. Many of the stops of buses and trams in front of them have their names (porto-buses.json,
 *    porto-rails.json), and some of the buildings say what they are (porto-buildings.json, porto-small.json);
 *  - stations, and bus stops by the number of their lines.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { SORTS } from '../src/people/bustle.ts';
import { manifest } from '../tests/city.ts';
import { project } from './osm-streets.ts';

/** Metres between two values. */
const CELL = 40;
/** How far around it something is felt, in metres, and how much of it makes a place as busy as two thirds of the most it can be. */
const REACH = { out: 85, day: 190, travel: 80 }, FULL = { out: 15, day: 1.4, travel: 9 };
/** A line of the metro or the railway brings as many people as this many bus lines. */
const RAIL = 3;

type Sort = (typeof SORTS)[number];
interface Stop { id: number; tags: Record<string, string> }
interface Lines { nodes: Record<string, [number, number]>; stops: Stop[]; routes: { tags: Record<string, string>; members: [string, number, string][] }[] }
const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8')) as T;
const found: { sort: Sort; x: number; z: number; much: number }[] = [], add = (sort: Sort, at: [number, number], much: number) => { const [x, z] = project(at); found.push({ sort, x, z, much }); };

for (const c of read<{ cafes: { kind: string; at: [number, number] }[] }>('porto-cafes').cafes) if (!['newsagent', 'travel_agency', 'fuel'].includes(c.kind)) add('out', c.at, c.kind === 'marketplace' ? 3 : 1);

const DAY: [RegExp, number][] = [[/^(faculdade|universidade|p[óo]lo universit|isep|campus|escola superior|instituto de onco)/i, 1], [/^hosp/i, 0.8], [/^escola/i, 0.45]];
/** Things with the same name close together count once: most stops are there twice, once on each side. */
const once = new Map<string, [number, number][]>();
const first = (name: string, at: [number, number], apart: number) => { const p = project(at), list = once.get(name) ?? []; if (list.some(([x, z]) => Math.hypot(x - p[0], z - p[1]) < apart)) return false; list.push(p); once.set(name, list); return true; };
for (const [file, each] of [['porto-buses', 1], ['porto-rails', RAIL]] as const) {
  const { nodes, stops, routes } = read<Lines>(file), lines = new Map<number, Set<string>>();
  for (const r of routes) for (const [what, id] of r.members) if (what === 'n') lines.set(id, (lines.get(id) ?? new Set()).add(r.tags.ref ?? r.tags.name));
  for (const { id, tags } of stops) {
    const at = nodes[id], many = lines.get(id)?.size ?? 0, name = (tags.name ?? '').replace(/ ?\(.*/, '');
    if (!at || (each > 1 && !['stop', 'station', 'halt', 'tram_stop'].includes(tags.railway))) continue;
    if (many) add('travel', at, many * each * 0.5);
    const kind = DAY.find(([n]) => n.test(name));
    if (kind && first(name.toLowerCase(), at, 260)) add('day', at, kind[1]);
  }
}
const KINDS: Record<string, number> = { university: 0.6, hospital: 0.3, school: 0.3 };
for (const b of read<{ buildings: { kind: string; outer: [number, number][][] }[] }>('porto-buildings').buildings) if (KINDS[b.kind]) add('day', b.outer[0][0], KINDS[b.kind]);
for (const b of read<{ small: { kind: string; at: [number, number] }[] }>('porto-small').small) if (KINDS[b.kind] && first(b.kind, b.at, 90)) add('day', b.at, KINDS[b.kind] * 0.5);

// ---------------------------------------------------------------- the grid
const size = manifest.tileSize, xs = manifest.tiles.map((t) => t[0]), zs = manifest.tiles.map((t) => t[1]), x0 = Math.min(...xs) * size, z0 = Math.min(...zs) * size;
const wide = Math.ceil(((Math.max(...xs) + 1) * size - x0) / CELL) + 1, high = Math.ceil(((Math.max(...zs) + 1) * size - z0) / CELL) + 1, sums = new Float32Array(wide * high * SORTS.length);
for (const { sort, x, z, much } of found) {
  const r = REACH[sort], s = SORTS.indexOf(sort), i0 = Math.max(0, Math.ceil((x - 3 * r - x0) / CELL)), i1 = Math.min(wide - 1, Math.floor((x + 3 * r - x0) / CELL)), k0 = Math.max(0, Math.ceil((z - 3 * r - z0) / CELL)), k1 = Math.min(high - 1, Math.floor((z + 3 * r - z0) / CELL));
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) sums[(k * wide + i) * SORTS.length + s] += much * Math.exp(-((x0 + i * CELL - x) ** 2 + (z0 + k * CELL - z) ** 2) / r ** 2);
}
const out = new ArrayBuffer(20 + sums.length), bytes = new Uint8Array(out, 20);
new Int32Array(out, 0, 5).set([wide, high, CELL, x0, z0]);
sums.forEach((v, i) => (bytes[i] = Math.round(255 * (1 - Math.exp(-v / FULL[SORTS[i % SORTS.length]])))));
writeFileSync(new URL('../public/city/bustle.bin', import.meta.url), new Uint8Array(out));
console.log(`busy places: ${SORTS.map((s) => `${found.filter((f) => f.sort === s).length} ${s}`).join(', ')}; a grid of ${wide} by ${high}, ${(out.byteLength / 1024).toFixed(0)} KB`);
