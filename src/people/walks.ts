/**
 * Where people walk: along both sides of the streets, between the kerb and the houses. Every few metres there is a place
 * to walk to. Places know the next ones around the corner and on the other side of the street. They are worked out when
 * somebody first comes by, because they depend on the houses, which load around the player.
 * Café tables and carts are in the way of the ones that walk close to the houses, so people pass between them and the kerb.
 * Crossings with stripes have a place at both ends. Where there is one, nobody crosses the street anywhere else.
 *
 * Pedestrian streets, squares and paths (zones.ts) work the same way, with both sides beginning in the middle. Their numbers
 * follow on those of the roads.
 */
import type { Surface } from '../car/physics.ts';
import { HALF as SET, type Cafes, type CafeSet } from '../city/cafes.ts';
import { across, kerb, type Crossing, type Crossings } from '../city/crossings.ts';
import type { Limit } from '../city/limit.ts';
import type { Roads, Water } from '../city/roads.ts';
import type { WallMap } from '../city/walls.ts';
import type { Lanes } from '../traffic/lanes.ts';
import { WIDE, type Zones } from './zones.ts';

/** A place on the pavement. x, z: at the kerb. nx, nz: from the street to the houses. room: how many metres one can walk
 *  further that way. gate: the end of a crossing with stripes that is closest to this place. over: only at such an end, the way to the other one. */
export interface Place { edge: number; side: number; at: number; x: number; y: number; z: number; nx: number; nz: number; room: number; links?: Link[]; gate?: Place | null; over?: Link }
/** Another place to go to. cross: metres of asphalt on the way. stripes: the crossings it leads over. */
export interface Link { to: Place; long: number; cross: number; stripes?: Crossing[] }

const STEP = 3, BODY = 0.28;
/** Free room between people and the asphalt, walls and the outer edge of the pavement. */
const KERB = 0.22, WALL = 0.36, EDGE = 0.2, TABLE = 0.3;
/** Parked cars and the middle of a lane with traffic are at least this far away. */
const PARKED = 0.36, LANE = 1.3;
/** Beside service roads, such as those of a campus, which have no pavement: how wide a strip people use there if it is free. */
const VERGE = 1.4;
/** Nobody walks closer to the middle of a tram track than this. */
const RAILS = 1.8;
/** How far away the next place can be around a corner, and how wide a street people cross. */
const CORNER = 17, WIDEST = 15;
const FAST = 6, MOST = 9000;
/** Whoever waits at a crossing stands at most this far from the kerb. The next place of the pavement is at most so far away. */
const FRONT = 0.8, BESIDE = 2.8;
/** The halves of a street with an island between them are at most this far apart. */
const ISLAND = 6;
/** Nobody crosses a street elsewhere if there are stripes this close. */
const DETOUR = 40;

export class Walks {
  readonly roads: Roads;
  private zones?: Zones;
  /** The number of the first piece that is no road. */
  private first: number;
  private lanes: Lanes;
  private walls: WallMap;
  private water: Water;
  private limit: Limit;
  private surface: Surface;
  private sides = new Map<number, (Place | null)[]>();
  private crossings?: Crossings;
  private cafes?: Cafes;
  /** Crossings that have been looked at, and whether people can use them. */
  private striped = new Map<Crossing, boolean>();

  constructor(lanes: Lanes, surface: Surface, walls: WallMap, water: Water, limit: Limit, zones?: Zones, crossings?: Crossings, cafes?: Cafes) {
    this.cafes = cafes;
    this.crossings = crossings;
    this.zones = zones; this.first = lanes.roads.kinds.length;
    this.roads = lanes.roads; this.lanes = lanes; this.surface = surface; this.walls = walls; this.water = water; this.limit = limit;
  }

  /** Whether people walk along a road at all. */
  open(e: number) { const r = this.roads; return e >= this.first || (r.kinds[e] < FAST && !r.covered[e] && !r.slipRoad(e) && !r.carPark(e)); }

  /** What sort of place for people only it is: see zones.ts. -1: a road. */
  zone(e: number) { return e < this.first ? -1 : this.zones!.kinds[e - this.first]; }
  /** Where a piece begins and ends: x, height, z. */
  ends(e: number): [number, number, number, number, number, number] {
    const r = this.roads, z = this.zones;
    if (e >= this.first && z) { const a = z.pieces[(e - this.first) * 2], b = z.pieces[(e - this.first) * 2 + 1], p = z.points; return [p[a * 2], z.y[a], p[a * 2 + 1], p[b * 2], z.y[b], p[b * 2 + 1]]; }
    const a = r.edges[e * 2], b = r.edges[e * 2 + 1], n = r.nodes;
    return [n[a * 3], r.y[a], n[a * 3 + 1], n[b * 3], r.y[b], n[b * 3 + 1]];
  }
  /** Everything to walk along that comes near a rectangle, roads first. */
  within(x0: number, z0: number, x1: number, z1: number): number[] {
    const out = this.roads.within(x0, z0, x1, z1);
    if (this.zones) for (const e of this.zones.within(x0, z0, x1, z1)) out.push(e + this.first);
    return out;
  }
  /** The point at the end of a piece, and the pieces that meet there. */
  private node(e: number, end: number) { return e < this.first ? this.roads.edges[e * 2 + end] : this.zones!.pieces[(e - this.first) * 2 + end]; }
  private at(e: number, node: number): ArrayLike<number> { return e < this.first ? this.roads.at(node) : this.zones!.at(node).map((p) => p + this.first); }

  /** The places along one side of a road, from its first point to its last. side: 1 to the right, -1 to the left. null: no room. */
  side(e: number, side: number): (Place | null)[] {
    const known = this.sides.get(e * 2 + (side > 0 ? 1 : 0));
    if (known) return known;
    const r = this.roads, [x0, y0, z0, x1, y1, z1] = this.ends(e), long = Math.hypot(x1 - x0, z1 - z0), out: (Place | null)[] = [];
    if (!this.open(e) || long < 0.05) return out;
    const dx = (x1 - x0) / long, dz = (z1 - z0) / long, nx = -dz * side, nz = dx * side, count = Math.max(1, Math.round(long / STEP));
    if (!this.walls.has(x0, z0) || !this.walls.has(x1, z1)) return out; // try again when the houses are there
    // the middle of a roundabout, which lies to the left of the traffic
    const island = e < this.first && r.roundabout(e) && (side < 0) === r.allows(e, r.edges[e * 2]);
    const others = island ? [] : r.within(Math.min(x0, x1) - 14, Math.min(z0, z1) - 14, Math.max(x0, x1) + 14, Math.max(z0, z1) + 14).filter((o) => o !== e && !r.covered[o]);
    const sets = this.cafes?.within((x0 + x1) / 2, (z0 + z1) / 2, long / 2 + 9) ?? [];
    for (let i = 0; i < count; i++) {
      const s = ((i + 0.5) * long) / count;
      out.push(island ? null : this.place(e, side, i, x0 + dx * s, y0 + ((y1 - y0) * s) / long, z0 + dz * s, nx, nz, others, sets, long / count / 2 + 0.2));
    }
    if (this.sides.size > MOST) this.forget();
    this.sides.set(e * 2 + (side > 0 ? 1 : 0), out);
    return out;
  }

  /** One place, beside a point in the middle of the road. */
  private place(e: number, side: number, at: number, mx: number, my: number, mz: number, nx: number, nz: number, others: number[], sets: CafeSet[], beside: number): Place | null {
    const r = this.roads, zone = this.zone(e), half = zone < 0 ? r.half[e] / 10 : 0, full = zone < 0 ? Math.max(r.full[e] / 10, r.kinds[e] ? 0 : half + VERGE) : WIDE[zone], reach = full + WALL, parked = zone < 0 ? this.lanes.rows(e)[side > 0 ? 1 : 0] : 0;
    let free = reach;
    for (const up of [0.35, 1.1]) free = Math.min(free, reach * this.walls.firstHit(mx, mz, mx + nx * reach, mz + nz * reach, my + up));
    let near = Math.max(half + KERB, parked ? parked + PARKED : 0), far = Math.min(free - WALL, Math.max(full - EDGE, near));
    if (far < near) {
      // an old street without pavement: along the wall, if the cars leave enough room
      if (zone >= 0 || parked || free >= reach || far < 1) return null;
      near = far;
    }
    if (zone < 0 && near < half + 0.1) for (const back of [0, 1]) {
      const run = e * 2 + back;
      if (r.allows(e, r.edges[run])) for (let k = 0; k < this.lanes.lanes(run); k++) if (Math.abs(near * side - this.lanes.offset(run, k) * (back ? -1 : 1)) < LANE) return null;
    }
    // up to the first set that stands beside this place or on the way to the next one
    for (const c of sets) {
      const ox = c.x - mx, oz = c.z - mz, [wide, deep] = SET[c.kind], over = Math.abs(c.dx * nx + c.dz * nz), along = Math.abs(c.dx * nz - c.dz * nx);
      if (Math.abs(ox * nz - oz * nx) > beside + wide * over + deep * along) continue;
      const from = ox * nx + oz * nz - wide * along - deep * over - TABLE, to = from + 2 * (wide * along + deep * over + TABLE);
      if (to > near && from < far) far = from;
    }
    if (far < near) return null;
    const y = this.stands(mx + nx * near, my, mz + nz * near);
    if (y === null || !(zone < 0 ? this.clear(mx + nx * near, y, mz + nz * near, others, nx, nz) : this.clear(mx + nx * near, y, mz + nz * near, others))) return null;
    if (r.tracks) { // beside the tracks, not on them
      const rails = (o: number) => r.tracks!.distance(mx + nx * o, mz + nz * o, y) < RAILS;
      while (rails(near)) if ((near += 0.25) > far) return null;
      for (let o = near; o <= far; o += 0.25) if (rails(o)) far = Math.max(near, o - 0.25);
    }
    while (far > near + 0.05 && (this.stands(mx + nx * far, my, mz + nz * far) === null || !this.clear(mx + nx * far, y, mz + nz * far, others))) far = Math.max(near, far - 0.4);
    return { edge: e, side, at, x: mx + nx * near, y, z: mz + nz * near, nx, nz, room: Math.max(0, far - near) };
  }

  /** The height of the ground, if somebody can stand there. */
  private stands(x: number, y: number, z: number): number | null {
    const h = this.surface.surface(x, z, y + 1);
    return Math.abs(h - y) > 0.8 || this.water.at(x, z) && h < -1 || !this.limit.inside(x, z) ? null : h;
  }

  /** Whether a point is on no other road. With a direction to the houses, also not between the two halves of one. */
  private clear(x: number, y: number, z: number, others: number[], nx = 0, nz = 0): boolean {
    const r = this.roads, n = r.nodes;
    for (const o of others) {
      const a = r.edges[o * 2], b = r.edges[o * 2 + 1], ax = n[a * 3], az = n[a * 3 + 1], ex = n[b * 3] - ax, ez = n[b * 3 + 1] - az, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      const px = ax + ex * t - x, pz = az + ez * t - z, d = Math.hypot(px, pz), half = r.half[o] / 10;
      if (d > half + 4.5 || Math.abs(r.y[a] + (r.y[b] - r.y[a]) * t - y) > 2.2) continue;
      if (d < half + (r.kinds[o] ? KERB : 0.05)) return false;
      if ((nx || nz) && r.kinds[o] && t > 0 && t < 1 && Math.abs(ex * nx + ez * nz) < 0.3 * Math.sqrt(l2) && (px * nx + pz * nz) / d > 0.9 && this.walls.firstHit(x, z, x + px, z + pz, y + 0.6) === 1) return false;
    }
    return true;
  }

  /** A point in a place: 0 at the kerb, 1 at the houses. */
  spot(p: Place, share: number, out: { x: number; z: number }) { const k = p.room * share; out.x = p.x + p.nx * k; out.z = p.z + p.nz * k; return out; }

  /** The next place along the same side, going up or down the numbers. Follows the street over its bends, but not over junctions. */
  next(p: Place, way: number): Place | null {
    const list = this.side(p.edge, p.side), beside = list[p.at + way];
    if (p.at + way >= 0 && p.at + way < list.length) return beside && this.walkable(p, beside, true) ? beside : null;
    const node = this.node(p.edge, way > 0 ? 1 : 0), arms = this.at(p.edge, node);
    if (arms.length !== 2) return null;
    const e = arms[0] === p.edge ? arms[1] : arms[0], forth = this.node(e, 0) === node, side = (way > 0) === forth ? p.side : -p.side, there = this.side(e, side), to = forth ? there[0] : there[there.length - 1];
    return to && this.walkable(p, to, true) ? to : null;
  }
  /** Which way the numbers go on after next(). */
  way(from: Place, to: Place, way: number): number {
    if (from.edge === to.edge) return way;
    return this.node(to.edge, 0) === this.node(from.edge, way > 0 ? 1 : 0) ? 1 : -1;
  }

  /** wide: with room for the shoulder on the side of the houses. */
  private walkable(a: Place, b: Place, wide = false) {
    const y = Math.max(a.y, b.y) + 0.5, w = BODY * 0.8;
    if (this.cafes?.between(a.x, a.z, b.x, b.z, BODY * 0.5)) return false;
    return Math.abs(a.y - b.y) < 1.6 && this.walls.firstHit(a.x, a.z, b.x, b.z, y) === 1 && (!wide || this.walls.firstHit(a.x + a.nx * w, a.z + a.nz * w, b.x + b.nx * w, b.z + b.nz * w, y) === 1);
  }

  /** Where one can go at the end of a pavement: around corners and across streets. */
  links(p: Place): Link[] {
    if (p.links) return p.links;
    const r = this.roads, near = this.within(p.x - CORNER, p.z - CORNER, p.x + CORNER, p.z + CORNER).filter((e) => !r.covered[e] && this.lies(e, p, CORNER + 6)), streets = near.filter((e) => e < this.first), found: Link[] = [], from = this.next(p, 1), back = this.next(p, -1);
    for (const e of near) for (const side of [-1, 1]) for (const to of this.side(e, side)) {
      if (!to || to === p || to === from || to === back) continue;
      const long = Math.hypot(to.x - p.x, to.z - p.z);
      if (long < CORNER && (e !== p.edge || side !== p.side)) found.push({ to, long, cross: 0 });
    }
    found.sort((a, b) => a.long - b.long);
    const out: Link[] = [], taken: Place[] = [from, back].filter((q) => q !== null);
    for (const l of found) {
      // not if another place lies on the way there
      if (taken.some((k) => Math.hypot(k.x - p.x, k.z - p.z) + Math.hypot(k.x - l.to.x, k.z - l.to.z) < l.long * 1.12 + 0.3)) continue;
      if (!this.walkable(p, l.to)) continue;
      l.cross = this.asphalt(p, l.to, streets);
      if (l.cross > WIDEST || (l.cross >= 0.8 && this.elsewhere(p, l.to))) continue;
      taken.push(l.to);
      out.push(l);
    }
    return (p.links = out);
  }

  // ---------------------------------------------------------------- crossings with stripes
  /** The end of a crossing right beside a place, if there is one. */
  gate(p: Place): Place | null {
    if (p.gate === undefined && this.crossings) {
      let known = true;
      for (const c of this.crossings.near(p.x, p.z, 24)) if (this.usable(c) === null) known = false;
      if (known) p.gate ??= null;
    }
    return p.gate ?? null;
  }

  /** Whether people can use a crossing: only if there is pavement at both ends. null: the houses are not there yet. */
  private usable(c: Crossing): boolean | null {
    const known = this.striped.get(c);
    if (known !== undefined) return known;
    // over an island there can be several in a row
    const row = [c], ends = [-1, 1].map((side) => {
      let last = c, s = side;
      for (let n = 0; n < 3; n++) {
        const [x, z] = kerb(last, s, KERB);
        if (!this.walls.has(x, z)) return null;
        const place = this.beside(x, z);
        if (place) return this.end(last, s, place);
        const next = this.crossings!.near(x, z, 30).flatMap((o) => (row.includes(o) || Math.abs(o.dx * last.dx + o.dz * last.dz) < 0.95 ? [] : [-1, 1].map((k) => ({ o, k, d: Math.hypot(kerb(o, k, KERB)[0] - x, kerb(o, k, KERB)[1] - z) })))).sort((a, b) => a.d - b.d)[0];
        if (!next || next.d > ISLAND) return undefined;
        row.push(next.o); last = next.o; s = -next.k;
      }
      return undefined;
    });
    if (ends.includes(null)) return null;
    const [a, b] = ends, long = a && b ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
    // the straight way has to stay on the stripes
    const good = !!a && !!b && long > 1 && this.walkable(a, b) && row.every((o) => [-1, 1].every((s) => { const [x, z] = kerb(o, s, 0); return Math.abs((x - a.x) * (b.z - a.z) - (z - a.z) * (b.x - a.x)) / long < o.long / 2 - 0.3; }));
    if (good) {
      const cross = row.reduce((sum, o) => sum + o.left + o.right, 0);
      a.over = { to: b, long, cross, stripes: row }; b.over = { to: a, long, cross, stripes: row };
      for (const e of [a, b]) this.side(e.edge, e.side)[e.at]!.gate ??= e;
    }
    for (const o of row) this.striped.set(o, good);
    return good;
  }
  /** The next place on the pavement. */
  private beside(x: number, z: number): Place | null {
    let best: Place | null = null, least = BESIDE;
    for (const e of this.within(x - 6, z - 6, x + 6, z + 6)) if (this.zone(e) < 0) for (const s of [-1, 1]) for (const q of this.side(e, s)) {
      const d = q ? Math.hypot(q.x - x, q.z - z) : Infinity;
      if (d < least) { least = d; best = q; }
    }
    return best;
  }
  /** The place at the end of a crossing. Beside tracks, it is a bit further from the kerb. */
  private end(c: Crossing, side: number, near: Place): Place | undefined {
    for (let behind = KERB; behind < 2.6; behind += 0.25) {
      const [x, z] = kerb(c, side, behind);
      if (this.roads.tracks && this.roads.tracks.distance(x, z, near.y) < RAILS) continue;
      const y = this.stands(x, near.y, z), end = { ...near, x, z, y: y ?? 0, room: Math.min(near.room, FRONT), links: undefined, gate: undefined };
      return y !== null && this.walkable(near, end) ? end : undefined;
    }
    return undefined;
  }
  /** Whether somebody would cross a street beside its stripes. */
  private elsewhere(a: Place, b: Place): boolean {
    return !!this.crossings?.near((a.x + b.x) / 2, (a.z + b.z) / 2, DETOUR).some((c) => across(c, a.x, a.z) * across(c, b.x, b.z) < 0 && this.usable(c));
  }

  /** Whether a piece of road comes near a place. */
  private lies(e: number, p: Place, reach: number) {
    const [x0, , z0, x1, , z1] = this.ends(e), ex = x1 - x0, ez = z1 - z0, t = Math.max(0, Math.min(1, ((p.x - x0) * ex + (p.z - z0) * ez) / (ex * ex + ez * ez || 1)));
    return Math.hypot(x0 + ex * t - p.x, z0 + ez * t - p.z) < reach;
  }

  /** Metres of asphalt on the straight way between two places. Infinity on fast roads. */
  private asphalt(a: Place, b: Place, near: number[]): number {
    const r = this.roads, n = r.nodes, long = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(long / 0.5);
    let on = 0;
    for (let i = 1; i < steps; i++) {
      const k = i / steps, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k, y = a.y + (b.y - a.y) * k;
      for (const e of near) {
        const p = r.edges[e * 2], q = r.edges[e * 2 + 1], ex = n[q * 3] - n[p * 3], ez = n[q * 3 + 1] - n[p * 3 + 1], t = Math.max(0, Math.min(1, ((x - n[p * 3]) * ex + (z - n[p * 3 + 1]) * ez) / (ex * ex + ez * ez || 1)));
        if (Math.hypot(n[p * 3] + ex * t - x, n[p * 3 + 1] + ez * t - z) > r.half[e] / 10 || Math.abs(r.y[p] + (r.y[q] - r.y[p]) * t - y) > 2.2) continue;
        if (r.kinds[e] >= FAST) return Infinity;
        on += long / steps;
        break;
      }
    }
    return on;
  }

  /** Forgets everything, for example when houses have been unloaded. */
  forget() { this.sides.clear(); this.striped.clear(); }
}
export { BODY };
