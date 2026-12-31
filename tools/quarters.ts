/**
 * Joins the parishes of data/porto-parishes.json into the quarters where the player can make a name: public/city/quarters.json,
 * read by src/game/quarters.ts. The borders stay as they are in OpenStreetMap. Those between two parishes of one quarter go away.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Streets, type StreetData } from '../src/game/streets.ts';
import { QUARTERS, QUARTER_IDS, Quarters, type QuarterData } from '../src/game/quarters.ts';
import { manifest, roads } from '../tests/city.ts';
import { project } from './osm-streets.ts';

type Ring = [number, number][];
const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')) as T;
const { parishes } = read<{ parishes: { name: string; outer: Ring[]; inner: Ring[] }[] }>('../data/porto-parishes.json');

/** Everything within some parishes: only the pieces of border that one of them has alone are left. */
function join(names: readonly string[]): number[][] {
  const pieces = new Map<string, [string, string]>(), points = new Map<string, [number, number]>();
  for (const name of names) {
    const p = parishes.find((q) => q.name === name);
    if (!p) throw new Error(`no parish ${name}`);
    for (const ring of [...p.outer, ...p.inner]) for (let i = 0; i + 1 < ring.length; i++) {
      const [a, b] = [ring[i], ring[i + 1]].map((at) => { const k = at.join(); points.set(k, at); return k; }), key = a < b ? `${a} ${b}` : `${b} ${a}`;
      if (a !== b && !pieces.delete(key)) pieces.set(key, [a, b]);
    }
  }
  const from = new Map<string, string[]>(), rings: number[][] = [];
  for (const [a, b] of pieces.values()) { from.set(a, [...(from.get(a) ?? []), b]); from.set(b, [...(from.get(b) ?? []), a]); }
  const cut = (a: string, b: string) => { const l = from.get(a)!; l.splice(l.indexOf(b), 1); if (!l.length) from.delete(a); };
  while (from.size) {
    const first = from.keys().next().value!, ring: number[] = [];
    let at = first;
    do {
      ring.push(...project(points.get(at)!).map(Math.round));
      const next = from.get(at)?.[0];
      if (!next) throw new Error(`the border of ${names.join(', ')} has a gap`);
      cut(at, next); cut(next, at);
      at = next;
    } while (at !== first);
    rings.push(ring);
  }
  return rings;
}

const data = Object.fromEntries(QUARTER_IDS.map((id) => [id, { middle: [0, 0], rings: join(QUARTERS[id]) }])) as QuarterData, quarters = new Quarters(data);
const { stops } = new Streets(read<StreetData>('../public/city/streets.json'), roads, manifest.origin, manifest.classes);
quarters.mark(stops);
const half = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1];
for (const id of QUARTER_IDS) {
  const own = stops.filter((s) => s.quarter === id);
  data[id].middle = [Math.round(half(own.map((s) => s.x))), Math.round(half(own.map((s) => s.z)))];
  console.log(`${id}: ${own.length} addresses, ${data[id].rings.map((r) => r.length / 2).join(' + ')} points`);
}
console.log(`${stops.filter((s) => !s.quarter).length} addresses are in none`);
writeFileSync(new URL('../public/city/quarters.json', import.meta.url), JSON.stringify(data));
