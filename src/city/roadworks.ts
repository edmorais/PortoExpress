/**
 * Streets that are closed for a day because somebody digs there. Which ones follows from the number of the day: whole
 * stretches between two junctions that the routes of that day would use, but only where there is a short way around.
 * No main roads, no bridges, no tunnels, and none that buses or trams use. How it looks is in worksKit.ts.
 */
import { seeded } from '../game/shift.ts';
import type { Post } from '../people/people.ts';
import type { Lanes } from '../traffic/lanes.ts';
import { MAKES, type Breakable } from './breakable.ts';
import type { Crossings } from './crossings.ts';
import type { Limit } from './limit.ts';
import type { Place } from './roads.ts';
import type { PostFinder } from './walls.ts';

/** How many streets there are, how far apart, and how far from where the day starts. Metres. */
export const WORKS = {
  many: 24, apart: 130, near: 130, far: 2600,
  /** The lower this is, the more it depends on chance which streets come first, and not on how many routes use them. */
  luck: 0.5,
  /** How long a closed stretch is, and how far it stays from the edge of the map. */
  long: [45, 260], edge: 50,
  /** The way around takes this many seconds at most. */
  around: 130,
};
/** The largest class of road that is ever closed: see classes in the manifest. */
const LARGEST = 4;
/** Routes that are tried to find out which streets matter: this many times from the start, and so many addresses one after the other. */
const TOURS = 10, LEGS = 9;
/** Metres from one barrier to the next, less than a car is wide. */
const EVERY = 1.35;
/** So much room there has to be between the barriers. */
const LEAST = 9;

/** closed, digging: barriers with a sign. */
export type WorksShape = 'barrier' | 'closed' | 'digging' | 'cone' | 'digger' | 'sand' | 'pipes' | 'earth';
/** dx, dz: where its front points. slope: how the ground rises that way. */
export interface Piece { shape: WorksShape; x: number; y: number; z: number; dx: number; dz: number; slope?: number }
export type Fence = Piece & Breakable;
/** Something that no car can move: see knock in traffic.ts. */
export interface Solid { x: number; y: number; z: number; yaw: number; vx: number; vz: number; long: number; wide: number }
export interface Site {
  edges: number[];
  /** Its middle, and how far it reaches from there. */
  x: number; z: number; reach: number;
  things: Fence[]; still: Piece[]; solids: Solid[];
  /** Where people work, and which way they look. */
  posts: Post[];
}
/** runs: see lanes.ts. They go from one junction to the other. */
interface Stretch {
  runs: number[]; x: number; z: number; long: number;
  /** Where the barriers are, in metres from its beginning. */
  first: number; last: number;
}

/** Half the length and width of what is solid. */
const SOLID: Partial<Record<WorksShape, [number, number]>> = { digger: [2.1, 0.95], sand: [1, 0.95], pipes: [1.2, 0.55] };

export class Roadworks {
  sites: Site[] = [];
  private lanes: Lanes;
  private limit: Limit;
  private crossings?: Crossings;
  private ground: (x: number, z: number) => number;
  /** Pieces of road that never close, because of who lives there. */
  private kept: Set<number>;
  private stretches = new Map<number, Stretch | null>();

  /** keep: places that a car has to reach every day. */
  constructor(lanes: Lanes, limit: Limit, ground: (x: number, z: number) => number, keep: Place[], crossings?: Crossings) {
    this.lanes = lanes; this.limit = limit; this.ground = ground; this.crossings = crossings;
    this.kept = new Set(keep.flatMap((k) => lanes.roads.nearest(k.x, k.z, 30, true, k.y)?.edge ?? []));
  }

  /** Closes the streets of a day that starts at a place. stops: where packages go. */
  dig(day: number, from: Place, stops: readonly Place[]) {
    this.end();
    const { lanes } = this, random = seeded(day * 7919 + 17), found = this.used(from, stops, random), chosen: Stretch[] = [];
    // those that many routes use come first, most of the time
    const order = [...found].map(([s, many]) => ({ s, luck: many * (WORKS.luck + random()) })).sort((a, b) => b.luck - a.luck);
    for (const { s } of order) {
      if (chosen.length === WORKS.many) break;
      if (chosen.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < WORKS.apart)) continue;
      const all = [...chosen, s];
      lanes.close(all.flatMap((o) => o.runs.map((d) => d >> 1)));
      // the way around another one may have led through here
      if (all.every((o) => Math.hypot(o.x - s.x, o.z - s.z) > 1500 || this.passable(o))) chosen.push(s);
    }
    lanes.close(chosen.flatMap((s) => s.runs.map((d) => d >> 1)));
    this.sites = chosen.map((s) => this.build(s, random));
  }
  /** Opens all streets again. */
  end() { this.lanes.close([]); this.sites = []; }

  /** Whether an address is in a street that is closed. */
  blocks(s: Place): boolean {
    if (!this.sites.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < o.reach + 12)) return false;
    const p = this.lanes.roads.nearest(s.x, s.z, 12, true, s.y);
    return !!p && this.lanes.roads.closed.has(p.edge);
  }

  within(x: number, z: number, reach: number): Site[] { return this.sites.filter((s) => Math.hypot(s.x - x, s.z - z) < reach + s.reach); }
  /** Everything near a point that a car can knock over. */
  near: PostFinder = (x, z, reach, visit) => {
    for (const s of this.sites) if (Math.abs(s.x - x) < s.reach + reach && Math.abs(s.z - z) < s.reach + reach) for (const t of s.things) if (!t.down && Math.abs(t.x - x) <= reach && Math.abs(t.z - z) <= reach) visit(t.x, t.z, t.y, t.y + MAKES[t.make].tall, t);
  };

  // ---------------------------------------------------------------- which streets
  /** Every stretch that could be closed on the way between some addresses, and how often one comes past. */
  private used(from: Place, stops: readonly Place[], random: () => number): Map<Stretch, number> {
    const { roads } = this.lanes, out = new Map<Stretch, number>();
    for (let tour = 0; tour < TOURS; tour++) {
      let at = from;
      for (let leg = 0; leg < LEGS; leg++) {
        const near = stops.filter((s) => { const d = Math.hypot(s.x - at.x, s.z - at.z); return d > 350 && d < 1300; }), to = near[Math.floor(random() * near.length)], route = to && roads.plan(at, to);
        if (!route) break;
        for (const s of new Set(route.edges.map((e) => this.stretch(e)))) if (s) {
          const d = Math.hypot(s.x - from.x, s.z - from.z);
          if (d > WORKS.near && d < WORKS.far) out.set(s, (out.get(s) ?? 0) + 1);
        }
        at = to;
      }
    }
    return out;
  }

  /** The whole street between two junctions that a piece of road belongs to. Null if it has to stay open. */
  private stretch(e: number): Stretch | null {
    const known = this.stretches.get(e);
    if (known !== undefined) return known;
    const { lanes } = this, r = lanes.roads, runs = [e * 2];
    for (const back of [true, false]) while (runs.length < 60) { // on to the junction at one end, and then at the other
      const last = back ? runs[0] : runs[runs.length - 1], node = back ? lanes.from(last) : lanes.to(last), arms = [...r.at(node)].filter((o) => r.kinds[o] > 0);
      if (arms.length !== 2) break;
      const o = arms[0] === last >> 1 ? arms[1] : arms[0];
      if (runs.some((d) => d >> 1 === o)) break;
      const away = o * 2 + (r.edges[o * 2] === node ? 0 : 1);
      if (back) runs.unshift(away ^ 1); else runs.push(away);
    }
    const long = runs.reduce((sum, d) => sum + lanes.length(d), 0), { x, z } = this.along(runs, long / 2), s = { runs, x, z, long, first: 0, last: 0 };
    let fine = long > WORKS.long[0] && long < WORKS.long[1] && runs.every((d) => this.closes(d >> 1));
    if (fine) {
      const first = this.row(runs, long, 1), last = this.row(runs, long, -1);
      if (first === null || last === null || last - first < LEAST) fine = false; else { s.first = first; s.last = last; }
    }
    for (const d of runs) this.stretches.set(d >> 1, fine ? s : null);
    return fine ? s : null;
  }

  private closes(e: number): boolean {
    const { lanes, limit } = this, r = lanes.roads, n = r.nodes, a = r.edges[e * 2], b = r.edges[e * 2 + 1], half = r.half[e] / 10;
    if (!(lanes.open[e * 2] || lanes.open[e * 2 + 1]) || r.kinds[e] > LARGEST || half < 2 || r.lanes(e) > 1 || r.buses(e) || r.roundabout(e) || r.slipRoad(e) || r.carPark(e) || r.covered[e] || this.kept.has(e) || n[a * 3 + 2] || n[b * 3 + 2]) return false;
    const steps = Math.ceil(lanes.length(e * 2) / 6);
    for (let i = 0; i <= steps; i++) {
      const x = n[a * 3] + ((n[b * 3] - n[a * 3]) * i) / steps, z = n[a * 3 + 1] + ((n[b * 3 + 1] - n[a * 3 + 1]) * i) / steps;
      if (!limit.inside(x, z) || limit.distance(x, z) < WORKS.edge || (r.tracks && r.tracks.distance(x, z, this.ground(x, z)) < half + 1.5)) return false;
    }
    return true;
  }

  /** Whether traffic goes on without a stretch that has just been closed: nobody ends up in a dead end, and the way around is short. */
  private passable({ runs }: Stretch): boolean {
    const { lanes } = this, r = lanes.roads, first = lanes.from(runs[0]), last = lanes.to(runs[runs.length - 1]);
    for (const node of [first, last]) {
      const away = [...r.at(node)].map((e) => e * 2 + (r.edges[e * 2] === node ? 0 : 1)), alone = (d: number, all: number[]) => lanes.open[d] && !all.some((o) => o >> 1 !== d >> 1 && lanes.open[o]);
      if (away.every((d) => !lanes.open[d]) || away.some((d) => alone(d, away.map((o) => o ^ 1)) || alone(d ^ 1, away))) return false;
    }
    const legal = (list: number[]) => list.every((d) => r.allows(d >> 1, lanes.from(d)));
    return (!legal(runs) || this.leads(first, last)) && (!legal(runs.map((d) => d ^ 1)) || this.leads(last, first));
  }

  /** Whether there is a short way from one junction to another for those who keep to the rules. */
  private leads(from: number, to: number): boolean {
    const { lanes } = this, r = lanes.roads, cost = new Map([[from, 0]]), rings: number[][] = [[from]]; // ring i: nodes that are i to i + 1 seconds away
    for (let i = 0; i < WORKS.around; i++) for (const node of rings[i] ?? []) {
      const c = cost.get(node)!;
      if (node === to) return true;
      if (Math.floor(c) < i) continue;
      for (const e of r.at(node)) {
        const d = e * 2 + (r.edges[e * 2] === node ? 0 : 1), next = lanes.to(d), then = c + lanes.length(d) / r.typicalSpeed(e);
        if (!lanes.open[d] || then >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, then);
        (rings[Math.floor(then)] ??= []).push(next);
      }
    }
    return false;
  }

  /** The point some metres after the beginning of a row of runs, which way it goes on from there, and which run it is on. */
  private along(runs: number[], metres: number) {
    const { lanes } = this, n = lanes.roads.nodes;
    let i = 0;
    while (i < runs.length - 1 && metres > lanes.length(runs[i])) metres -= lanes.length(runs[i++]);
    const a = lanes.from(runs[i]) * 3, b = lanes.to(runs[i]) * 3, long = lanes.length(runs[i]) || 1, dx = (n[b] - n[a]) / long, dz = (n[b + 1] - n[a + 1]) / long;
    return { x: n[a] + dx * metres, z: n[a + 1] + dz * metres, dx, dz, edge: runs[i] >> 1 };
  }

  // ---------------------------------------------------------------- what stands there
  /** Whether a point is on the asphalt of another street, or on the stripes of a crossing. */
  private taken(runs: number[], x: number, z: number, least = 0): boolean {
    const r = this.lanes.roads, n = r.nodes;
    for (const e of r.within(x - 9, z - 9, x + 9, z + 9)) {
      if (r.kinds[e] < least || !r.connected(e) || runs.some((d) => d >> 1 === e)) continue;
      const a = r.edges[e * 2] * 3, b = r.edges[e * 2 + 1] * 3, ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], u = Math.max(0, Math.min(1, ((x - n[a]) * ex + (z - n[a + 1]) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.hypot(x - n[a] - ex * u, z - n[a + 1] - ez * u) < r.half[e] / 10 + 0.15) return true;
    }
    return false;
  }
  /** Metres to the right of the middle of the street for each barrier of a row. */
  private across(runs: number[], s: number): number[] {
    const wide = this.lanes.roads.half[this.along(runs, s).edge] / 10, many = Math.ceil((2 * wide) / EVERY);
    return Array.from({ length: many }, (_, i) => ((i + 0.5) / many) * 2 * wide - wide);
  }
  /** Where a row of barriers goes at the beginning (way 1) or at the end: where the junction is over, and behind the stripes of a crossing. Nothing if there is no such place. */
  private row(runs: number[], long: number, way: 1 | -1): number | null {
    const end = way > 0 ? 0 : long, start = this.lanes.mouth(way > 0 ? runs[0] ^ 1 : runs[runs.length - 1]) + 0.8;
    for (let far = start; far < Math.min(start + 25, long); far += 0.5) {
      const s = end + way * far, p = this.along(runs, s);
      if (!this.crossings?.at(p.x, p.z, 1.2, this.lanes.roads.half[p.edge] / 10) && this.across(runs, s).every((right) => !this.taken(runs, p.x - p.dz * right, p.z + p.dx * right))) return s;
    }
    return null;
  }

  private build({ runs, x, z, long, first, last }: Stretch, random: () => number): Site {
    const { lanes, crossings } = this, half = Math.min(...runs.map((d) => lanes.roads.half[d >> 1])) / 10;
    const site: Site = { edges: runs.map((d) => d >> 1), x, z, reach: long / 2 + 8, things: [], still: [], solids: [], posts: [] };
    /** right: metres to the right of the middle of the street. way: 1 looks along it, -1 back. */
    const at = (s: number, right: number, way = 1) => { const p = this.along(runs, s), px = p.x - p.dz * right, pz = p.z + p.dx * right; return { x: px, y: this.ground(px, pz), z: pz, dx: p.dx * way, dz: p.dz * way }; };
    const fence = (shape: WorksShape, make: 'barrier' | 'cone', s: number, right: number, way = 1) => { site.things.push({ shape, make, ...at(s, right, way), down: false }); };
    const lay = (shape: WorksShape, s: number, right: number, reach: number, way = 1) => {
      const p = at(s, right, way), front = this.ground(p.x + p.dx * reach, p.z + p.dz * reach), back = this.ground(p.x - p.dx * reach, p.z - p.dz * reach);
      site.still.push({ shape, ...p, y: (front + back) / 2, slope: (front - back) / 2 / reach });
      const size = SOLID[shape];
      if (size) site.solids.push({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(-p.dx, -p.dz), vx: 0, vz: 0, long: size[0], wide: size[1] });
    };
    const free = (s: number) => { const p = this.along(runs, s); return !crossings?.at(p.x, p.z, 1.2, half); }, room = last - first;
    for (const [s, way] of [[first, -1], [last, 1]]) {
      const places = this.across(runs, s), middle = places.length >> 1;
      places.forEach((right, i) => fence(i === middle ? 'closed' : i === middle - 1 ? 'digging' : 'barrier', 'barrier', s, right, way));
    }
    // The hole is on one side, with the digger at its end and what belongs in it or came out of it behind that
    for (let part = 0, parts = room > 110 ? 2 : 1; part < parts; part++) {
      const side = random() < 0.5 ? -1 : 1, off = side * (half - 1.25), from = first + (room * part) / parts + 5, to = first + (room * (part + 1)) / parts - 5, way = random() < 0.5 ? 1 : -1;
      const s = (from + to) / 2 - way * Math.min(6, (to - from) / 6), inside = (q: number, reach: number) => q - reach > from - 2 && q + reach < to + 2 && free(q - reach) && free(q) && free(q + reach);
      if (inside(s, 2.2)) {
        lay('digger', s, off, 1.6, way);
        site.posts.push(this.stand(at(s + way * 3.4, off - side * 1.7, -way), side * way));
      }
      for (let q = s + way * 4.2, i = 0; i < 7 && inside(q, 1.2); q += way * 2.3, i++) { lay('earth', q, off, 1.2, way); if (i % 2 === 0) fence('cone', 'cone', q, off - side * 1.35); }
      if (inside(s - way * 5, 1.2)) { lay('sand', s - way * 5, off, 1, way); site.posts.push(this.stand(at(s - way * 6.6, off, way), 0)); }
      if (inside(s - way * 9.5, 1.3)) { lay('pipes', s - way * 9.5, off - side * 0.2, 1.1, way); fence('cone', 'cone', s - way * 11.3, off, 1); }
    }
    return site;
  }
  /** Somebody who works there. turn: a little to one side. */
  private stand(p: { x: number; y: number; z: number; dx: number; dz: number }, turn: number) { return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(-p.dx, -p.dz) + turn * 0.6 }; }
}
