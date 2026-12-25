/**
 * Where people walk: along both sides of the streets, between the kerb and the houses. Every few metres there is a place
 * to walk to. Places know the next ones around the corner and on the other side of the street. They are worked out when
 * somebody first comes by, because they depend on the houses, which load around the player.
 */
import type { Surface } from '../car/physics.ts';
import type { Limit } from '../city/limit.ts';
import type { Roads, Water } from '../city/roads.ts';
import type { WallMap } from '../city/walls.ts';
import type { Lanes } from '../traffic/lanes.ts';

/** A place on the pavement. x, z: at the kerb. nx, nz: from the street to the houses. room: how many metres one can walk
 *  further that way. */
export interface Place { edge: number; side: number; at: number; x: number; y: number; z: number; nx: number; nz: number; room: number; links?: Link[] }
/** Another place to go to. cross: metres of asphalt on the way. */
export interface Link { to: Place; long: number; cross: number }

const STEP = 3, BODY = 0.28;
/** Free room between people and the asphalt, walls and the outer edge of the pavement. */
const KERB = 0.22, WALL = 0.36, EDGE = 0.2;
/** Parked cars and the middle of a lane with traffic are at least this far away. */
const PARKED = 0.36, LANE = 1.3;
/** How far away the next place can be around a corner, and how wide a street people cross. */
const CORNER = 17, WIDEST = 15;
const FAST = 6, MOST = 9000;

export class Walks {
  readonly roads: Roads;
  private lanes: Lanes;
  private walls: WallMap;
  private water: Water;
  private limit: Limit;
  private surface: Surface;
  private sides = new Map<number, (Place | null)[]>();

  constructor(lanes: Lanes, surface: Surface, walls: WallMap, water: Water, limit: Limit) {
    this.roads = lanes.roads; this.lanes = lanes; this.surface = surface; this.walls = walls; this.water = water; this.limit = limit;
  }

  /** Whether people walk along a road at all. */
  open(e: number) { const r = this.roads; return r.kinds[e] < FAST && !r.covered[e] && !r.slipRoad(e); }

  /** The places along one side of a road, from its first point to its last. side: 1 to the right, -1 to the left. null: no room. */
  side(e: number, side: number): (Place | null)[] {
    const known = this.sides.get(e * 2 + (side > 0 ? 1 : 0));
    if (known) return known;
    const r = this.roads, n = r.nodes, a = r.edges[e * 2], b = r.edges[e * 2 + 1], x0 = n[a * 3], z0 = n[a * 3 + 1], long = this.lanes.length(e * 2), out: (Place | null)[] = [];
    if (!this.open(e) || long < 0.05) return out;
    const dx = (n[b * 3] - x0) / long, dz = (n[b * 3 + 1] - z0) / long, nx = -dz * side, nz = dx * side, count = Math.max(1, Math.round(long / STEP));
    if (!this.walls.has(x0, z0) || !this.walls.has(n[b * 3], n[b * 3 + 1])) return out; // try again when the houses are there
    // the middle of a roundabout, which lies to the left of the traffic
    const island = r.roundabout(e) && (side < 0) === r.allows(e, a);
    const others = island ? [] : r.within(Math.min(x0, n[b * 3]) - 14, Math.min(z0, n[b * 3 + 1]) - 14, Math.max(x0, n[b * 3]) + 14, Math.max(z0, n[b * 3 + 1]) + 14).filter((o) => o !== e && !r.covered[o]);
    for (let i = 0; i < count; i++) {
      const s = ((i + 0.5) * long) / count;
      out.push(island ? null : this.place(e, side, i, x0 + dx * s, r.y[a] + ((r.y[b] - r.y[a]) * s) / long, z0 + dz * s, nx, nz, others));
    }
    if (this.sides.size > MOST) this.sides.clear();
    this.sides.set(e * 2 + (side > 0 ? 1 : 0), out);
    return out;
  }

  /** One place, beside a point in the middle of the road. */
  private place(e: number, side: number, at: number, mx: number, my: number, mz: number, nx: number, nz: number, others: number[]): Place | null {
    const r = this.roads, half = r.half[e] / 10, full = r.full[e] / 10, reach = full + WALL, parked = this.lanes.rows(e)[side > 0 ? 1 : 0];
    let free = reach;
    for (const up of [0.35, 1.1]) free = Math.min(free, reach * this.walls.firstHit(mx, mz, mx + nx * reach, mz + nz * reach, my + up));
    let near = Math.max(half + KERB, parked ? parked + PARKED : 0), far = Math.min(free - WALL, Math.max(full - EDGE, near));
    if (far < near) {
      // an old street without pavement: along the wall, if the cars leave enough room
      if (parked || free >= reach || far < 1) return null;
      near = far;
    }
    if (near < half + 0.1) for (const back of [0, 1]) {
      const run = e * 2 + back;
      if (r.allows(e, r.edges[run])) for (let k = 0; k < this.lanes.lanes(run); k++) if (Math.abs(near * side - this.lanes.offset(run, k) * (back ? -1 : 1)) < LANE) return null;
    }
    const y = this.stands(mx + nx * near, my, mz + nz * near);
    if (y === null || !this.clear(mx + nx * near, y, mz + nz * near, others, nx, nz)) return null;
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
    const r = this.roads, node = r.edges[p.edge * 2 + (way > 0 ? 1 : 0)], arms = r.at(node);
    if (arms.length !== 2) return null;
    const e = arms[0] === p.edge ? arms[1] : arms[0], forth = r.edges[e * 2] === node, side = (way > 0) === forth ? p.side : -p.side, there = this.side(e, side), to = forth ? there[0] : there[there.length - 1];
    return to && this.walkable(p, to, true) ? to : null;
  }
  /** Which way the numbers go on after next(). */
  way(from: Place, to: Place, way: number): number {
    if (from.edge === to.edge) return way;
    const r = this.roads, node = r.edges[from.edge * 2 + (way > 0 ? 1 : 0)];
    return r.edges[to.edge * 2] === node ? 1 : -1;
  }

  /** wide: with room for the shoulder on the side of the houses. */
  private walkable(a: Place, b: Place, wide = false) {
    const y = Math.max(a.y, b.y) + 0.5, w = BODY * 0.8;
    return Math.abs(a.y - b.y) < 1.6 && this.walls.firstHit(a.x, a.z, b.x, b.z, y) === 1 && (!wide || this.walls.firstHit(a.x + a.nx * w, a.z + a.nz * w, b.x + b.nx * w, b.z + b.nz * w, y) === 1);
  }

  /** Where one can go at the end of a pavement: around corners and across streets. */
  links(p: Place): Link[] {
    if (p.links) return p.links;
    const r = this.roads, near = r.within(p.x - CORNER, p.z - CORNER, p.x + CORNER, p.z + CORNER).filter((e) => !r.covered[e] && this.lies(e, p, CORNER + 6)), found: Link[] = [], from = this.next(p, 1), back = this.next(p, -1);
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
      l.cross = this.asphalt(p, l.to, near);
      if (l.cross > WIDEST) continue;
      taken.push(l.to);
      out.push(l);
    }
    return (p.links = out);
  }

  /** Whether a piece of road comes near a place. */
  private lies(e: number, p: Place, reach: number) {
    const n = this.roads.nodes, a = this.roads.edges[e * 2] * 3, b = this.roads.edges[e * 2 + 1] * 3, ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], t = Math.max(0, Math.min(1, ((p.x - n[a]) * ex + (p.z - n[a + 1]) * ez) / (ex * ex + ez * ez || 1)));
    return Math.hypot(n[a] + ex * t - p.x, n[a + 1] + ez * t - p.z) < reach;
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
  forget() { this.sides.clear(); }
}
export { BODY };
