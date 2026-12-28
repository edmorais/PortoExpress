/**
 * Puts up the traffic signs, the last step of the map: public/city/signs.json.
 *  - Stop and give-way signs and speed limits stand where OpenStreetMap has them (data/porto-signs.json, see fetch-signs.mjs),
 *    those of pedestrian crossings beside the stripes (crossings.ts), except at traffic lights.
 *  - No-entry and one-way signs and those before roundabouts follow from the streets.
 * There are fewer than in reality: only the first of several signs that would stand close together is put up.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ground, lamps, limit, manifest, roads, terrain, tracks, walls, water } from '../tests/city.ts';
import { Crossings } from '../src/city/crossings.ts';
import { pack, type Sign, type SignKind } from '../src/city/signPosts.ts';
import { kindOf, on, osm, real, street, toJunction, type Way } from './osm-streets.ts';

/** Metres from the asphalt to the pole. */
const KERB = 0.5;
/** Metres between two signs, whatever they show, and how many there are at most within 60 m. */
const APART = 9, CROWD = 4;
/** Metres between two signs that show the same to drivers in about the same direction. */
const SAME: Record<SignKind, number> = { stop: 9, giveWay: 9, roundabout: 24, noEntry: 300, crossing: 420, speed: 320, oneWay: 600 };
const { nodes: n, edges, kinds } = roads;

const placed: Sign[] = [], refused: Record<string, number> = {};
const no = (why: string) => { refused[why] = (refused[why] ?? 0) + 1; return false; };

/** Whether a pole can stand at a point beside edge e. */
function free(x: number, z: number, y: number, from: [number, number]): boolean {
  if (limit.passed(x, z) || water.at(x, z)) return no('outside');
  if (tracks.distance(x, z) < 2.1) return no('tracks');
  for (const o of roads.within(x - 14, z - 14, x + 14, z + 14)) {
    if (roads.covered[o]) continue;
    const a = edges[o * 2] * 3, b = edges[o * 2 + 1] * 3, ux = n[b] - n[a], uz = n[b + 1] - n[a + 1], t = Math.max(0, Math.min(1, ((x - n[a]) * ux + (z - n[a + 1]) * uz) / (ux * ux + uz * uz || 1)));
    if (Math.hypot(x - n[a] - ux * t, z - n[a + 1] - uz * t) < roads.half[o] / 10 + 0.3) return no('street');
  }
  if (Math.abs(ground.surface(x, z, y + 1) - y) > 0.6) return no('slope');
  let near = false;
  walls.near(x, z, 0.5, (x0, z0, x1, z1, bottom, top) => {
    const ex = x1 - x0, ez = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez || 1)));
    if (bottom < y + 2.8 && top > y - 0.2 && Math.hypot(x - x0 - ex * t, z - z0 - ez * t) < 0.42) near = true;
  });
  if (near || walls.firstHit(...from, x, z, y + 1.6) < 1 || walls.firstHit(...from, x, z, y + 0.5) < 1) return no('wall');
  walls.poles(x, z, 0.9, () => { near = true; });
  return near ? no('pole') : true;
}

/** Puts up a sign beside edge e, for drivers who go along dx, dz. at: metres from its first point. shifts: other places, against the traffic. */
function put(kind: SignKind, e: number, at: number, along: 1 | -1, value = 0, shifts = [0, 2, 4, 6, -2, 9]): boolean {
  const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, long = Math.hypot(n[b] - n[a], n[b + 1] - n[a + 1]);
  if (long < 0.5 || roads.covered[e] || Math.abs(n[a + 2]) > 0.3 || Math.abs(n[b + 2]) > 0.3) return no('raised');
  const ux = (n[b] - n[a]) / long, uz = (n[b + 1] - n[a + 1]) / long, dx = ux * along, dz = uz * along, off = roads.half[e] / 10 + KERB;
  for (const shift of shifts) {
    const s = at - shift * along;
    if (s < 0 || s > long) continue;
    const mx = n[a] + ux * s, mz = n[a + 1] + uz * s, y = terrain.at(mx, mz);
    for (const side of roads.oneWay(e) && kind !== 'speed' ? [1, -1] : [1]) {
      const x = mx - dz * off * side, z = mz + dx * off * side;
      const close = placed.filter((o) => Math.abs(o.x - x) < 600 && Math.abs(o.z - z) < 600).map((o) => ({ o, d: Math.hypot(o.x - x, o.z - z) }));
      if (close.some(({ o, d }) => d < APART || (o.kind === kind && o.value === value && d < SAME[kind] && o.dx * dx + o.dz * dz > 0.3)) || close.filter(({ d }) => d < 60).length >= CROWD) { no('enough'); continue; }
      if (!free(x, z, y, [mx - dz * (off - 1) * side, mz + dx * (off - 1) * side])) continue;
      placed.push({ kind, value, x, y: ground.surface(x, z, y + 1), z, dx, dz });
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- signs that are on the map
const flows = (e: number, along: 1 | -1) => roads.allows(e, edges[e * 2 + (along > 0 ? 0 : 1)]);

for (const kind of ['stop', 'giveWay'] as const) for (const s of real.signs) {
  if (s.kind !== (kind === 'stop' ? 'stop' : 'give_way')) continue;
  const [w, k] = on.get(s.id)?.[0] ?? [];
  const at = w && street(w, k!);
  if (!at) { no('no street'); continue; }
  const said = s.tags.direction === 'forward' ? 1 : s.tags.direction === 'backward' ? -1 : 0, ahead = said || (toJunction(w, k!, 1) <= toJunction(w, k!, -1) ? 1 : -1);
  let along = (ahead * at.same) as 1 | -1;
  if (!flows(at.e, along)) along = -along as 1 | -1;
  put(kind, at.e, at.at, along);
}

// ---------------------------------------------------------------- signs that follow from the streets
const STREETS = new Set(['residential', 'unclassified', 'tertiary', 'secondary', 'primary']);
const order = Array.from({ length: kinds.length }, (_, e) => e).filter((e) => STREETS.has(kindOf(e))).sort((p, q) => kinds[q] - kinds[p] || p - q);
const lengthOf = (e: number) => Math.hypot(n[edges[e * 2] * 3] - n[edges[e * 2 + 1] * 3], n[edges[e * 2] * 3 + 1] - n[edges[e * 2 + 1] * 3 + 1]);
/** Goes back from a node along the street that arrives there with edge e, until there is a place for a sign, at least so many metres away. */
function before(kind: SignKind, e: number, node: number, least: number, towards: boolean): boolean {
  let gone = 0;
  for (let steps = 0; steps < 6; steps++) {
    const long = lengthOf(e), first = edges[e * 2] === node;
    for (let s = Math.max(0, least - gone); s < long; s += 1.5) if (put(kind, e, first ? s : long - s, first !== towards ? 1 : -1, 0, [0])) return true;
    gone += long;
    if (gone > 16) return false;
    node = roads.other(e, node);
    const next: number[] = [...roads.at(node)].filter((o) => o !== e);
    if (next.length !== 1) return false;
    e = next[0];
  }
  return false;
}
for (const e of order) if (!roads.roundabout(e)) for (const node of [edges[e * 2], edges[e * 2 + 1]]) {
  const others = [...roads.at(node)].filter((o) => o !== e);
  // drivers come to a roundabout
  if (others.some((o) => roads.roundabout(o)) && flows(e, edges[e * 2 + 1] === node ? 1 : -1)) before('roundabout', e, node, 5, true);
}
for (const kind of ['noEntry', 'oneWay'] as const) for (const e of order) {
  if (!roads.oneWay(e) || roads.roundabout(e) || roads.slipRoad(e) || (kind === 'oneWay' && kindOf(e) !== 'residential')) continue;
  const out = edges[e * 2 + (flows(e, 1) ? 1 : 0)], node = kind === 'noEntry' ? out : roads.other(e, out), others = [...roads.at(node)].filter((o) => o !== e && !roads.slipRoad(o));
  if (others.length < 2 || others.some((o) => roads.roundabout(o)) || others.every((o) => roads.oneWay(o) && kindOf(o) === kindOf(e))) continue;
  before(kind, e, node, 3, false);
}

/** The piece of street that goes through a crossing, and metres along it. */
function below({ x, z, dx, dz }: { x: number; z: number; dx: number; dz: number }): { e: number; at: number } | null {
  let best: { e: number; at: number } | null = null, least = 1;
  for (const e of roads.within(x - 2, z - 2, x + 2, z + 2)) {
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], long = Math.hypot(ex, ez) || 1, t = Math.max(0, Math.min(1, ((x - n[a]) * ex + (z - n[a + 1]) * ez) / (long * long))), d = Math.hypot(x - n[a] - ex * t, z - n[a + 1] - ez * t);
    if (!roads.covered[e] && Math.abs(ex * dx + ez * dz) > 0.95 * long && d < least) { least = d; best = { e, at: t * long }; }
  }
  return best;
}
const { all: crossings } = new Crossings(JSON.parse(readFileSync(new URL('../public/city/crossings.json', import.meta.url), 'utf8')));
for (const highway of ['primary', 'secondary', 'tertiary']) for (const c of crossings) {
  const at = c.lights ? null : below(c);
  if (at && kindOf(at.e) === highway) for (const along of [1, -1] as const) if (flows(at.e, along)) put('crossing', at.e, at.at, along, 0, [0.7, 1.7, 3, 4.5, 6].map((s) => s + c.long / 2));
}

const SPEEDS = new Set([20, 30, 40, 50, 60, 70, 80, 90, 100, 120]);
const speedAt = (id: number, except: Way) => (on.get(id) ?? []).filter(([o]) => o !== except && o.tags.highway === except.tags.highway).map(([o]) => real.speeds[o.id]);
for (const w of osm.ways) {
  const said = real.speeds[w.id], v = Number(said);
  if (!SPEEDS.has(v) || w.tags.highway === 'service') continue;
  for (const step of w.tags.oneway === 'yes' || w.tags.highway === 'motorway' ? [1] as const : [1, -1] as const) {
    const k = step > 0 ? 0 : w.nodes.length - 1;
    if (speedAt(w.nodes[k], w).includes(said)) continue; // nothing changes here
    const at = street(w, k), along = at && ((step * at.same) as 1 | -1);
    if (at && along && flows(at.e, along)) put('speed', at.e, at.at, along, v, [0, -3, -6, -10, -15, -20, 3, 6]);
  }
}

placed.sort((a, b) => a.x - b.x || a.z - b.z);
writeFileSync(new URL('../public/city/signs.json', import.meta.url), JSON.stringify({ signs: placed.flatMap(pack) }));
const count = (k: SignKind) => placed.filter((s) => s.kind === k).length;
console.log(`traffic signs: ${placed.length}: ${(['stop', 'giveWay', 'noEntry', 'oneWay', 'crossing', 'roundabout', 'speed'] as const).map((k) => `${k} ${count(k)}`).join(', ')} | places not used: ${Object.entries(refused).map(([k, c]) => `${k} ${c}`).join(', ')}`);
void lamps;
