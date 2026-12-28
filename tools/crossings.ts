/**
 * Paints the stripes of pedestrian crossings on the finished map, where OpenStreetMap has them (data/porto-signs.json, see
 * fetch-signs.mjs), and lists them in public/city/crossings.json: nobody parks there, and signs.ts puts up signs beside them.
 * Streets are not exactly where OpenStreetMap has them, so a crossing moves a little along its street, until there is
 * pavement at both ends. npm run map runs this once, between finish-map.ts and signs.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ground, limit, manifest, roads, terrain, tiles, walls } from '../tests/city.ts';
import { asphalt, painted } from '../tests/flat.ts';
import { pack, type Crossing } from '../src/city/crossings.ts';
import { kindOf, on, real, street } from './osm-streets.ts';
import { LINE, RAILS, half, repaint, type Patch } from './tile-parts.ts';

/** Metres: stripes and the gaps between them, and from the kerb to the first one. */
const STRIPE = 0.5, GAP = 0.5, KERB = 0.25;
/** How long the stripes are, in large and in small streets. */
const LONG = 4, SHORT = 3;
/** The other lines of the road stop this far before them, and scraps of lines up to this far away disappear. */
const CLEAR = 0.8, SCRAPS = 2.2;
/** How far a crossing may move along its street, and how much wider than the street the asphalt may be there. */
const MOVES = Array.from({ length: 23 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2)), MORE = 1.3;

const folder = new URL('../public/city/', import.meta.url), { tileSize } = manifest;
if ((manifest as { crossed?: boolean }).crossed) { console.log('This map has its crossings already.'); process.exit(); }
const { nodes: n, edges } = roads, lengthOf = (e: number) => Math.hypot(n[edges[e * 2 + 1] * 3] - n[edges[e * 2] * 3], n[edges[e * 2 + 1] * 3 + 1] - n[edges[e * 2] * 3 + 1]);
const refused: Record<string, number> = {}, no = (why: string) => { refused[why] = (refused[why] ?? 0) + 1; return null; };

// ---------------------------------------------------------------- what is on the ground
const files = new Set(tiles.map(([ix, iz]) => `${ix}_${iz}`)), OVER = new Set([LINE.join(), ...RAILS]), colour = painted(tiles, tileSize);
/** Whether the ground is asphalt at a point, or a line or a rail on it. */
const paved = (x: number, z: number) => { const c = colour(x, z); return !!c && (asphalt(...c) || OVER.has(c.join())); };

// ---------------------------------------------------------------- where the crossings are
interface Step { x: number; z: number; dx: number; dz: number; e: number }
/** Goes along a street from a point of edge e, straight on at junctions. */
function go(e: number, at: number, by: number): Step | null {
  let way = 1, s = at + by, back = 1;
  for (let steps = 0; steps < 12; steps++) {
    const long = lengthOf(e), a = edges[e * 2 + (way > 0 ? 0 : 1)] * 3, b = edges[e * 2 + (way > 0 ? 1 : 0)] * 3, dx = (n[b] - n[a]) / long, dz = (n[b + 1] - n[a + 1]) / long;
    if (s >= 0 && s <= long) return { x: n[a] + dx * s, z: n[a + 1] + dz * s, dx: dx * back, dz: dz * back, e };
    // to the next piece: leaves this one at its end, or at its beginning
    const node = (s > long ? b : a) / 3, left = s > long ? s - long : -s, ox = s > long ? dx : -dx, oz = s > long ? dz : -dz;
    if (!steps && s < 0) back = -1;
    let next = -1, best = 0.92;
    for (const o of roads.at(node)) {
      if (o === e || kindOf(o) !== kindOf(e) || lengthOf(o) < 0.01) continue;
      const c = roads.other(o, node) * 3, cos = ((n[c] - n[node * 3]) * ox + (n[c + 1] - n[node * 3 + 1]) * oz) / lengthOf(o);
      if (cos > best) { best = cos; next = o; }
    }
    if (next < 0) return null;
    e = next; way = edges[e * 2] === node ? 1 : -1; s = left;
  }
  return null;
}
/** Another street beside this one, in the same direction. */
const beside = (x: number, z: number, dx: number, dz: number, own: Set<number>) => roads.within(x - 12, z - 12, x + 12, z + 12).some((o) => {
  if (own.has(o) || roads.covered[o]) return false;
  const a = edges[o * 2] * 3, b = edges[o * 2 + 1] * 3, ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], l = Math.hypot(ex, ez) || 1, t = ((x - n[a]) * ex + (z - n[a + 1]) * ez) / (l * l);
  return Math.abs(ex * dx + ez * dz) > 0.95 * l && t > -0.05 && t < 1.05 && Math.hypot(x - n[a] - ex * t, z - n[a + 1] - ez * t) < roads.half[o] / 10 + 0.5;
});

function look(e: number, at: number, long: number, lights: boolean): Crossing | null {
  const c = go(e, at, 0), p = go(e, at, -long / 2 - 0.3), q = go(e, at, long / 2 + 0.3);
  if (!c || !p || !q) return no('at the end of a street');
  if (limit.distance(c.x, c.z) < 5 || !limit.inside(c.x, c.z)) return no('outside');
  const own = new Set([c.e, p.e, q.e]);
  for (const o of own) if (roads.covered[o] || n[edges[o * 2] * 3 + 2] > 0.05 || n[edges[o * 2 + 1] * 3 + 2] > 0.05) return no('on a bridge');
  const l = Math.hypot(q.x - p.x, q.z - p.z), dx = (q.x - p.x) / l, dz = (q.z - p.z) / l;
  if (Math.abs((c.x - p.x) * dz - (c.z - p.z) * dx) > 0.12 || Math.abs(p.dx * q.dx + p.dz * q.dz) < 0.985) return no('in a bend');
  const wide = roads.half[c.e] / 10, room = [Infinity, Infinity], most = [0, 0];
  for (const f of [-0.5, -0.25, 0, 0.25, 0.5]) for (const side of [0, 1]) {
    const mx = c.x + dx * f * (long + 0.4), mz = c.z + dz * f * (long + 0.4), sx = side ? -dz : dz, sz = side ? dx : -dx;
    let w = 0;
    while (w < wide + MORE + 0.3 && paved(mx + sx * w, mz + sz * w)) w += 0.1;
    w -= 0.1; // the last point that is still on asphalt
    if (w > wide + MORE) { if (beside(mx + sx * (wide + 0.8), mz + sz * (wide + 0.8), dx, dz, own)) w = wide; else return no('open at the side'); }
    room[side] = Math.min(room[side], w); most[side] = Math.max(most[side], w);
  }
  if (most[0] - room[0] > 0.6 || most[1] - room[1] > 0.6) return no('uneven');
  const [left, right] = room;
  if (left < 1 || right < 1 || left + right < 3) return no('too narrow');
  const y = terrain.at(c.x, c.z);
  for (const s of [-long / 2, 0, long / 2]) for (const o of [-left, 0, right]) {
    const x = c.x + dx * s - dz * o, z = c.z + dz * s + dx * o, g = terrain.at(x, z);
    if (Math.abs(ground.surface(x, z, y + 1) - g) > 0.08) return no('below something');
  }
  if (walls.firstHit(c.x + dz * left, c.z - dx * left, c.x - dz * right, c.z + dx * right, y + 0.4) < 1) return no('a wall across');
  return { x: c.x, z: c.z, dx, dz, left, right, long, lights };
}

const placed: Crossing[] = [], outline = (c: Crossing, more = 0): [number, number][] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, o]) => {
  const a = s * (c.long / 2 + more), b = o < 0 ? -c.left : c.right;
  return [c.x + c.dx * a - c.dz * b, c.z + c.dz * a + c.dx * b];
});
/** Whether two crossings have less than so many metres between them. */
function together(a: Crossing, b: Crossing, least: number): boolean {
  const [p, q] = [outline(a, least), outline(b)];
  return [[a.dx, a.dz], [-a.dz, a.dx], [b.dx, b.dz], [-b.dz, b.dx]].every(([x, z]) => { const [s, t] = [p, q].map((o) => o.map((v) => v[0] * x + v[1] * z)); return Math.max(...s) > Math.min(...t) + 0.05 && Math.max(...t) > Math.min(...s) + 0.05; });
}

const LARGE = ['primary', 'secondary', 'tertiary'], base = (e: number) => kindOf(e).replace('_link', '');
const wanted: { e: number; at: number; lights: boolean; order: number }[] = [];
let known = 0;
for (const s of real.signs) {
  if (s.kind !== 'crossing') continue;
  const marks = s.tags['crossing:markings'], kind = s.tags.crossing;
  if (marks === 'no' || kind === 'unmarked' || kind === 'no') continue;
  const [w, k] = on.get(s.id)?.[0] ?? [], at = w && street(w, k!);
  if (!at) { no('no street'); continue; }
  // where OpenStreetMap says nothing about stripes, only large streets have them
  if (!marks && !kind && !LARGE.includes(base(at.e))) { no('not known'); continue; }
  known++;
  wanted.push({ e: at.e, at: at.at, lights: kind === 'traffic_signals' || s.tags['crossing:signals'] === 'yes', order: LARGE.indexOf(base(at.e)) < 0 ? 3 : LARGE.indexOf(base(at.e)) });
}
let moved = 0;
for (const { e, at, lights, order } of wanted.sort((a, b) => a.order - b.order)) for (const by of MOVES) {
  const c = look(e, at + by, order < 3 ? LONG : SHORT, lights);
  if (!c) continue;
  if (placed.some((o) => Math.abs(o.x - c.x) < 40 && Math.abs(o.z - c.z) < 40 && together(c, o, Math.abs(o.dx * c.dx + o.dz * c.dz) > 0.9 ? 5 : 0.4))) { no('another one is close'); if (!by) break; continue; }
  placed.push(c); moved += Math.abs(by);
  break;
}

// ---------------------------------------------------------------- the paint
const paint = new Map<string, { patches: Patch[]; without: { ring: [number, number][]; around: [number, number][] }[] }>();
const touched = (ring: [number, number][]) => { const [a, b] = [0, 1].map((k) => ring.map((p) => Math.floor(p[k] / tileSize))), out = new Set<string>(); for (const x of a) for (const z of b) out.add(`${x}_${z}`); return [...out].filter((k) => files.has(k)); };
const of = (key: string) => { let p = paint.get(key); if (!p) paint.set(key, (p = { patches: [], without: [] })); return p; };
let stripes = 0;
for (const c of placed) {
  const room = c.left + c.right - 2 * KERB, many = Math.floor((room + GAP) / (STRIPE + GAP)), first = -c.left + KERB + (room - many * (STRIPE + GAP) + GAP) / 2;
  for (const key of touched(outline(c, SCRAPS))) of(key).without.push({ ring: outline(c, CLEAR), around: outline(c, SCRAPS) });
  for (let i = 0; i < many; i++, stripes++) {
    const from = first + i * (STRIPE + GAP), ring = outline({ ...c, left: -from, right: from + STRIPE });
    for (const key of touched(ring)) {
      const [ix, iz] = key.split('_').map(Number), part = [(p: number[]) => p[0] - ix * tileSize, (p: number[]) => (ix + 1) * tileSize - p[0], (p: number[]) => p[1] - iz * tileSize, (p: number[]) => (iz + 1) * tileSize - p[1]].reduce(half, ring);
      if (part.length > 2) of(key).patches.push({ colour: LINE, ring: part });
    }
  }
}
let more = 0;
const sizes = new Map(manifest.tiles.map((t) => [`${t[0]}_${t[1]}`, t]));
for (const [key, { patches, without }] of paint) {
  const [ix, iz] = key.split('_').map(Number), name = new URL(`${key}.bin`, folder), b = readFileSync(name), out = repaint(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, tileSize, ix, iz, patches, terrain, without);
  writeFileSync(name, out); more += out.length - b.length; sizes.get(key)![2] = out.length;
}
placed.sort((a, b) => a.x - b.x || a.z - b.z);
writeFileSync(new URL('crossings.json', folder), JSON.stringify({ crossings: placed.flatMap(pack) }));
writeFileSync(new URL('manifest.json', folder), JSON.stringify({ ...manifest, crossed: true }));
console.log(`crossings: ${placed.length} of ${known} with ${stripes} stripes, moved ${(moved / placed.length).toFixed(1)} m on average, ${(more / 1e6).toFixed(1)} MB more | places not used: ${Object.entries(refused).map(([k, c]) => `${k} ${c}`).join(', ')}`);
