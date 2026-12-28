/** Finds the streets of the game for points and ways of OpenStreetMap. Used by crossings.ts and signs.ts. */
import { readFileSync } from 'node:fs';
import { manifest, roads } from '../tests/city.ts';

export interface Way { id: number; nodes: number[]; tags: Record<string, string> }
const read = (name: string) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
export const real: { signs: { id: number; at: [number, number]; kind: string; tags: Record<string, string> }[]; speeds: Record<string, string> } = read('porto-signs');
export const osm: { nodes: Record<string, [number, number]>; ways: Way[] } = read('porto-roads');

const [lat0, lon0] = (manifest as unknown as { origin: [number, number] }).origin;
/** A place on the map: the same projection as in road_network.py. */
export function project([lat, lon]: [number, number]): [x: number, z: number] {
  const rad = Math.PI / 180, radius = 6378137, l = (lon - lon0) * rad, b = Math.sin(l) * Math.cos(lat * rad);
  return [0.5 * radius * Math.log((1 + b) / (1 - b)), -radius * (Math.atan(Math.tan(lat * rad) / Math.cos(l)) - lat0 * rad)];
}

const { nodes: n, edges, kinds } = roads;
export const kindOf = (e: number) => manifest.classes[kinds[e]];

/** The ways through each point, with its place in them. */
export const on = new Map<number, [Way, number][]>(), arms = new Map<number, number>();
for (const w of osm.ways) w.nodes.forEach((id, k) => {
  const l = on.get(id);
  if (l) l.push([w, k]); else on.set(id, [[w, k]]);
  arms.set(id, (arms.get(id) ?? 0) + (k > 0 ? 1 : 0) + (k < w.nodes.length - 1 ? 1 : 0));
});
const places = new Map<number, [number, number]>(), place = (id: number) => { let p = places.get(id); if (!p) places.set(id, (p = project(osm.nodes[id]))); return p; };
/** Metres from a point of a way to the next junction. */
export function toJunction(w: Way, k: number, step: 1 | -1): number {
  let s = 0;
  while (w.nodes[k + step] !== undefined) {
    const [p, q] = [place(w.nodes[k]), place(w.nodes[k + step])];
    s += Math.hypot(p[0] - q[0], p[1] - q[1]); k += step;
    if (arms.get(w.nodes[k]) !== 2) return s;
  }
  return Infinity;
}
/** The street of the game at a point of a way: the piece, metres along it, and whether it goes the same way. */
export function street(w: Way, k: number, reach = 9): { e: number; at: number; same: 1 | -1 } | null {
  const [x, z] = place(w.nodes[k]), p = place(w.nodes[Math.max(0, k - 1)]), q = place(w.nodes[Math.min(w.nodes.length - 1, k + 1)]), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, wx = (q[0] - p[0]) / l, wz = (q[1] - p[1]) / l;
  let best: { e: number; at: number; same: 1 | -1 } | null = null, least = reach;
  for (const e of roads.within(x - reach, z - reach, x + reach, z + reach)) {
    if (roads.covered[e]) continue;
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], long = Math.hypot(ex, ez), same = (ex * wx + ez * wz) / (long || 1);
    if (Math.abs(same) < 0.8) continue;
    const t = Math.max(0, Math.min(1, ((x - n[a]) * ex + (z - n[a + 1]) * ez) / (long * long))), d = Math.hypot(x - n[a] - ex * t, z - n[a + 1] - ez * t) + (kindOf(e) === w.tags.highway.replace('_link', '') ? 0 : 2);
    if (d < least) { least = d; best = { e, at: t * long, same: same > 0 ? 1 : -1 }; }
  }
  return best;
}
