/**
 * Where traffic drives. Every piece of road has one or two directions, called runs: run 2e goes from the first point of
 * edge e to the second, run 2e + 1 goes back. People drive on the right.
 */
import type { Limit } from '../city/limit.ts';
import type { Roads } from '../city/roads.ts';
import type { WallMap } from '../city/walls.ts';

/** Width of a row of parked cars, and how much of that may be on the pavement. Cars keep this far from walls. */
const PARKED = 1.95, PARKED_OUT = 0.45, WALL = 0.3;
/** Who makes room on the right drives this far over the kerb, where no lamp posts stand yet, and keeps this far from parked cars. */
const ONTO = 0.2, BESIDE = 0.25;
/** Junctions this close together are one: cars do not stop between them. */
const CLOSE = 14, LARGEST = 42;
/** Traffic turns off this far before the barriers at the edge of the map. */
const BARRIER = 8;
/** How much traffic a road has, by class: from service roads to motorways. */
const BUSY = [0, 1, 1.5, 3, 5, 6, 6, 6];
/** Where two cars hardly get past each other, or nobody gets past a slow one, there is little traffic. Metres for each lane: with the
 *  first number, this share of the usual traffic is left, and from the second one on all of it. */
const TIGHT = { both: [2.4, 3.4, 0.05], one: [3, 4.5, 0.15] };
/** Buses may use a one-way street with a single lane only for this many metres, on their way to a junction. And they need lanes this wide. */
const BUS_SHORT = 45, BUS_LANE = 2.6;
/** Classes from here on are fast roads. */
const FAST = 6;

export class Lanes {
  readonly roads: Roads;
  /** 1 for runs that always lead on to other streets, so nobody ends up in a dead end or at the edge of the map. */
  readonly open: Uint8Array;
  /** The junction every node belongs to, or -1. */
  readonly junction: Int32Array;
  private limit: Limit;
  private walls: WallMap;
  /** Which runs are open when no street is closed. */
  private always: Uint8Array;
  /** Where buses stop: metres from the beginning of a run. */
  readonly stops = new Map<number, number[]>();
  /** For runs that suit a bus, and lead on to others that do: never a one-way street with a single lane, where nobody gets past. 2: bus lines use them too. */
  buses: Uint8Array;
  private single: Uint8Array;
  /** Free metres to the left and right of the middle of a road, up to a little more than the asphalt. */
  private rooms = new Map<number, [number, number]>();
  private kerbs = new Map<number, [number, number]>();
  private minor = new Map<number, boolean>();
  private calm = new Map<number, number>();

  constructor(roads: Roads, limit: Limit, walls: WallMap) {
    this.roads = roads; this.limit = limit; this.walls = walls;
    this.open = this.lead();
    this.always = this.open.slice();
    this.junction = this.group();
    this.single = this.singles();
    this.buses = this.forBuses();
  }

  /** Closes these pieces of road to all traffic, and opens those that were closed before. */
  close(edges: Iterable<number>) {
    const { roads: { closed }, open, always } = this;
    for (const e of closed) for (const d of [e * 2, e * 2 + 1]) open[d] = always[d];
    closed.clear();
    for (const e of edges) { closed.add(e); open[e * 2] = open[e * 2 + 1] = 0; }
    this.minor.clear();
    this.buses = this.forBuses();
  }

  from(run: number) { return this.roads.edges[run]; }
  to(run: number) { return this.roads.edges[run ^ 1]; }
  /** How much traffic there is, compared with other streets. */
  busy(run: number) { return BUSY[this.roads.kinds[run >> 1]] * (this.roads.slipRoad(run >> 1) ? 0.4 : 1) * this.share(run); }
  /** How much of the usual traffic fits a street: 1, or less if it is narrow. */
  share(run: number): number {
    const r = this.roads, e = run >> 1, known = this.calm.get(e);
    if (known !== undefined) return known;
    if (r.lanes(e) > 1 || r.roundabout(e) || r.slipRoad(e)) return 1;
    const [from, to, least] = r.oneWay(e) ? TIGHT.one : TIGHT.both, part = least + (1 - least) * Math.max(0, Math.min(1, (this.wide(run) - from) / (to - from)));
    if (this.rooms.has(e)) this.calm.set(e, part);
    return part;
  }
  fast(run: number) { return this.roads.kinds[run >> 1] >= FAST; }

  length(run: number) {
    const n = this.roads.nodes, a = this.from(run) * 3, b = this.to(run) * 3;
    return Math.hypot(n[b] - n[a], n[b + 1] - n[a + 1]);
  }

  /** Runs that begin where this one ends. */
  next(run: number): number[] {
    const out: number[] = [], node = this.to(run);
    for (const e of this.roads.at(node)) {
      const d = e * 2 + (this.roads.edges[e * 2] === node ? 0 : 1);
      if (e !== run >> 1 && this.open[d]) out.push(d);
    }
    return out;
  }

  /** In old streets, houses can stand closer than the asphalt is wide. */
  private room(e: number): [number, number] {
    const known = this.rooms.get(e);
    if (known) return known;
    const r = this.roads, n = r.nodes, a = r.edges[e * 2], b = r.edges[e * 2 + 1], x = n[a * 3], z = n[a * 3 + 1], ex = n[b * 3] - x, ez = n[b * 3 + 1] - z, long = Math.hypot(ex, ez), most = r.half[e] / 10 + PARKED_OUT + WALL;
    const free: [number, number] = [most, most], steps = Math.max(1, Math.ceil(long / 4)), dx = ex / long, dz = ez / long;
    let loaded = true;
    for (let i = 0; i <= steps; i++) {
      const px = x + (ex * i) / steps, pz = z + (ez * i) / steps, y = r.y[a] + ((r.y[b] - r.y[a]) * i) / steps;
      loaded &&= this.walls.has(px, pz);
      this.walls.near(px, pz, most + 0.5, (x0, z0, x1, z1, bottom, top) => {
        if (top < y + 0.5 || bottom > y + 1.5) return;
        // the part of the wall beside this piece of road
        const u0 = (x0 - x) * dx + (z0 - z) * dz, u1 = (x1 - x) * dx + (z1 - z) * dz, v0 = (z0 - z) * dx - (x0 - x) * dz, v1 = (z1 - z) * dx - (x1 - x) * dz;
        const lo = Math.max(0, Math.min(u0, u1)), hi = Math.min(long, Math.max(u0, u1));
        if (lo > hi) return;
        for (const u of [lo, hi]) {
          const v = Math.abs(u1 - u0) < 0.01 ? (Math.abs(v0) < Math.abs(v1) ? v0 : v1) : v0 + ((v1 - v0) * (u - u0)) / (u1 - u0), side = v > 0 ? 1 : 0;
          if (Math.abs(v) > 0.6) free[side] = Math.min(free[side], Math.abs(v)); // closer ones cross the road, such as gates
        }
      });
    }
    if (loaded) this.rooms.set(e, free);
    return free;
  }

  /** Rows of parked cars that have room beside an edge: how far their outer side is from the middle of the road, on the
   *  left and on the right. 0: nobody parks there. They stand half on the pavement, if there is one. */
  rows(e: number): [number, number] {
    const known = this.kerbs.get(e);
    if (known) return known;
    const r = this.roads, all = r.parked(e), out: [number, number] = [0, 0];
    if (!all) return out;
    const free = this.room(e), half = r.half[e] / 10, need = r.oneWay(e) ? 3 : 5.2;
    let left = Math.min(half, free[0] - WALL) + Math.min(half, free[1] - WALL);
    for (const side of [0, 1]) {
      const edge = Math.min(half + PARKED_OUT, free[side] - 0.2), takes = Math.min(half, free[side] - WALL) - (edge - PARKED);
      if (!(all & (side + 1)) || left - takes < need) continue;
      out[side] = edge;
      left -= takes;
    }
    if (this.rooms.has(e)) this.kerbs.set(e, out);
    return out;
  }

  /** Bus stops from the map: piece of road, metres from its first point, and whether buses go from there to the second. */
  addStops(list: number[]) {
    for (let i = 0; i < list.length; i += 3) {
      const run = list[i] * 2 + (list[i + 2] ? 0 : 1), at = list[i + 2] ? list[i + 1] : Math.max(0, this.length(run) - list[i + 1]), known = this.stops.get(run);
      if (known) { known.push(at); known.sort((a, b) => a - b); } else this.stops.set(run, [at]);
    }
  }

  /** Metres from the middle of the road to the middle of a lane, to the right. Lane 0 is the leftmost. */
  offset(run: number, lane: number): number { const { left, wide } = this.across(run); return left + wide * (lane + 0.5); }
  /** How wide the lanes of a run are. */
  wide(run: number): number { return this.across(run).wide; }
  /** Where its first lane begins, to the right of the middle of the road, and the width of all of them. */
  private across(run: number): { left: number; wide: number } {
    const r = this.roads, e = run >> 1, half = r.half[e] / 10, rows = this.rows(e), n = r.lanes(e), back = run & 1, free = this.room(e);
    const side = (k: number) => (rows[k] ? rows[k] - PARKED : Math.min(half, free[k] - WALL)), left = -side(back), right = side(1 - back);
    if (!r.oneWay(e)) {
      const middle = r.middleLane(e) ? 1 : 0, wide = (right - left) / (2 * n + middle);
      return { left: (left + right) / 2 + (wide * middle) / 2, wide };
    }
    const edge = this.fast(run) || r.slipRoad(e) ? Math.max(0, (2 * half - 3.5 * n) / 2) : 0;
    return { left: left + edge, wide: (right - left - 2 * edge) / n };
  }
  lanes(run: number) { return this.roads.lanes(run >> 1); }
  /** Free metres from the middle of a lane to the right: up to the kerb and a little over it, or to the parked cars. */
  verge(run: number, lane: number): number {
    const e = run >> 1, half = this.roads.half[e] / 10, k = run & 1 ? 0 : 1, row = this.rows(e)[k], free = this.room(e)[k] - WALL;
    return (row ? row - PARKED - BESIDE : Math.min(half + ONTO, free)) - this.offset(run, lane);
  }

  /** Who goes first where roads meet: the higher number. */
  rank(run: number): number {
    const r = this.roads, e = run >> 1;
    return r.roundabout(e) ? 100 : r.kinds[e] * 10 - (r.slipRoad(e) ? 15 : 0);
  }

  /** Whether cars at the end of a run may have to wait for others: streets of the same or a higher rank meet it there. */
  yields(run: number): boolean {
    const known = this.minor.get(run);
    if (known !== undefined) return known;
    const r = this.roads, j = this.junction[this.to(run)], rank = this.rank(run), nodes = [this.to(run)];
    let gives = false;
    for (let i = 0; i < nodes.length && !gives; i++) for (const e of r.at(nodes[i])) {
      const other = r.other(e, nodes[i]), d = e * 2 + (r.edges[e * 2] === other ? 0 : 1);
      if (j >= 0 && this.junction[other] === j) { if (!nodes.includes(other)) nodes.push(other); }
      else if (e !== run >> 1 && this.open[d] && this.rank(d) >= rank) { gives = true; break; }
    }
    this.minor.set(run, gives);
    return gives;
  }

  /** Metres before the end of a run where a car waits for others: the wider the crossing street and the narrower the angle, the more. */
  mouth(run: number): number {
    const r = this.roads, n = r.nodes, node = this.to(run), a = this.from(run) * 3, b = node * 3, l = this.length(run), dx = (n[b] - n[a]) / l, dz = (n[b + 1] - n[a + 1]) / l;
    let most = 2;
    for (const e of r.at(node)) {
      if (e === run >> 1 || !r.kinds[e]) continue;
      const c = r.other(e, node) * 3, ex = n[c] - n[b], ez = n[c + 1] - n[b + 1], sin = Math.abs(dx * ez - dz * ex) / (Math.hypot(ex, ez) || 1);
      if (sin > 0.1) most = Math.max(most, Math.min(20, (r.half[e] / 10 + 1.6) / sin));
    }
    return most;
  }

  /** Takes away runs that end somewhere, again and again, until every run that is left leads on to another. */
  private lead(): Uint8Array {
    const { roads: r, limit } = this, count = r.kinds.length * 2, open = new Uint8Array(count);
    const n = r.nodes, squares = new Map<number, number>(), size = 100, far = size * 0.71 + BARRIER;
    const inside = (x: number, z: number, room: number) => limit.inside(x, z) && limit.distance(x, z) > room;
    // most squares of the map lie completely on one side of the line: 1 inside, 0 outside, -1 on the line
    const fine = (node: number) => {
      const x = n[node * 3], z = n[node * 3 + 1], cx = Math.floor(x / size), cz = Math.floor(z / size), key = cx * 4096 + cz;
      let all = squares.get(key);
      if (all === undefined) {
        const mx = (cx + 0.5) * size, mz = (cz + 0.5) * size;
        squares.set(key, (all = limit.distance(mx, mz) < far ? -1 : limit.inside(mx, mz) ? 1 : 0));
      }
      return all < 0 ? inside(x, z, BARRIER) : all === 1;
    };
    for (let d = 0; d < count; d++) {
      const e = d >> 1;
      if (r.kinds[e] > 0 && r.connected(e) && r.allows(e, this.from(d)) && this.length(d) > 0.01 && fine(this.from(d)) && fine(this.to(d))) open[d] = 1;
    }
    return this.trim(open);
  }

  private trim(open: Uint8Array): Uint8Array {
    const r = this.roads, count = open.length, ways = new Uint16Array(count), start = (e: number, node: number) => e * 2 + (r.edges[e * 2] === node ? 0 : 1), closed: number[] = [];
    for (let d = 0; d < count; d++) {
      if (!open[d]) continue;
      for (const e of r.at(this.to(d))) if (e !== d >> 1 && open[start(e, this.to(d))]) ways[d]++;
      if (!ways[d]) closed.push(d);
    }
    while (closed.length) {
      const d = closed.pop()!, node = this.from(d);
      open[d] = 0;
      for (const e of r.at(node)) {
        const before = start(e, node) ^ 1;
        if (e !== d >> 1 && open[before] && --ways[before] === 0) closed.push(before);
      }
    }
    return open;
  }

  /** Edges of one-way streets with a single lane. Short ones do not count: the two sides of a street just before a roundabout, for example. */
  private singles(): Uint8Array {
    const { roads: r, open } = this, count = r.kinds.length, out = new Uint8Array(count), line = Int32Array.from({ length: count }, (_, e) => e), long = new Float64Array(count);
    const top = (e: number): number => (line[e] === e ? e : (line[e] = top(line[e])));
    const is = (e: number) => r.oneWay(e) && r.lanes(e) === 1 && !r.roundabout(e) && !r.slipRoad(e), run = (e: number) => e * 2 + (r.allows(e, r.edges[e * 2]) ? 0 : 1), n = r.nodes;
    for (let e = 0; e < count; e++) {
      const d = run(e);
      if (!is(e) || !open[d]) continue;
      const a = this.from(d) * 3, b = this.to(d) * 3, l = this.length(d);
      for (const f of r.at(this.to(d))) {
        const g = run(f), c = this.to(g) * 3;
        // the same street goes on
        if (f !== e && is(f) && open[g] && this.from(g) === this.to(d) && ((n[b] - n[a]) * (n[c] - n[b]) + (n[b + 1] - n[a + 1]) * (n[c + 1] - n[b + 1])) / l / this.length(g) > 0.5) line[top(f)] = top(e);
      }
    }
    for (let e = 0; e < count; e++) if (is(e)) long[top(e)] += this.length(e * 2);
    for (let e = 0; e < count; e++) if (is(e) && long[top(e)] > BUS_SHORT) out[e] = 1;
    return out;
  }

  private forBuses(): Uint8Array {
    const { roads: r, open, single } = this;
    const fit = this.trim(Uint8Array.from(open, (ok, d) => { const e = d >> 1; return ok && !single[e] && r.half[e] / 5 / (r.oneWay(e) ? r.lanes(e) : 2 * r.lanes(e) + +r.middleLane(e)) > BUS_LANE ? 1 : 0; })), line = this.trim(fit.map((ok, d) => (ok && r.buses(d >> 1) ? 1 : 0)));
    return fit.map((ok, d) => ok + line[d]);
  }
  /** How well a street suits a bus: 1 if bus lines use it and it is wide enough between its houses and parked cars. */
  suits(run: number) { return this.buses[run] ? (this.buses[run] > 1 && this.wide(run) > BUS_LANE ? 1 : 0.001) : 0; }

  /** Finds the nodes where streets meet, and puts those that are close together in one junction. */
  private group(): Int32Array {
    const { roads: r, open } = this, count = r.y.length, own = new Int32Array(count).fill(-1), n = r.nodes, box = new Map<number, number[]>();
    for (let a = 0; a < count; a++) {
      let arms = 0;
      for (const e of r.at(a)) if (open[e * 2] || open[e * 2 + 1]) arms++;
      if (arms > 2) { own[a] = a; box.set(a, [n[a * 3], n[a * 3 + 1], n[a * 3], n[a * 3 + 1]]); }
    }
    const top = (a: number): number => (own[a] === a ? a : (own[a] = top(own[a])));
    for (let e = 0; e < r.kinds.length; e++) {
      const a = r.edges[e * 2], b = r.edges[e * 2 + 1];
      if (own[a] < 0 || own[b] < 0 || !(open[e * 2] || open[e * 2 + 1]) || this.fast(e * 2) || this.length(e * 2) > CLOSE) continue;
      const p = top(a), q = top(b), u = box.get(p)!, v = box.get(q)!;
      const all = [Math.min(u[0], v[0]), Math.min(u[1], v[1]), Math.max(u[2], v[2]), Math.max(u[3], v[3])];
      if (p === q || Math.max(all[2] - all[0], all[3] - all[1]) > LARGEST) continue;
      own[q] = p;
      box.set(p, all);
    }
    for (let a = 0; a < count; a++) if (own[a] >= 0) own[a] = top(a);
    return own;
  }
}
