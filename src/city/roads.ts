import type { Terrain } from './terrain.ts';
import { WATER, type Manifest } from './tileFormat.ts';
import type { Tracks } from './tracks.ts';

const CELL = 50;
const DECK_CELL = 12;
const key = (cx: number, cz: number) => cx * 4096 + cz;

export interface RoadPoint { x: number; y: number; z: number; distance: number; edge: number; dx: number; dz: number }

/** heights: of the points that are in a car park, where the floors lie above each other. null: on a street. */
export interface Plan { points: [number, number][]; heights: (number | null)[]; metres: number; seconds: number }
/** edges: every piece of road on the way. */
export interface Route extends Plan { edges: number[] }
/** y: the height, where it matters which floor of a car park it is. */
export interface Place { x: number; z: number; y?: number }

/** Typical speeds in m/s, used to pick sensible routes. */
const SPEED: Record<string, number> = {
  motorway: 25, trunk: 20, primary: 14, secondary: 12, tertiary: 10, unclassified: 8, residential: 7, service: 3,
};

/** Routes only go against the traffic if there is no other way: it counts as this many times the distance. But nobody has to go
 *  around the block for a door that is only so many metres behind the car. */
const AGAINST = 100, BEHIND = 15;
/** The same in a street that nobody can leave, or reach, in any other way. */
const TRAPPED = 4;
/** And through a street that is closed because of roadworks only if one is in there already. */
const SHUT = 1000;
/** Up and down the ramps of a car park, in m/s. */
const RAMP = 6;

/** Goes smoothly from 0 to 1. */
const ease = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };

/** The drivable road network of the whole city. */
export class Roads {
  readonly nodes: Float32Array; // x, z, height above the ground, negative in tunnels and cuttings
  /** Height of every node above the river. */
  readonly y: Float32Array;
  /** The trams, which share many streets with the cars. */
  readonly tracks: Tracks | null;
  private terrain: Terrain;
  private water: Water;
  readonly edges: Uint32Array;
  readonly kinds: Uint8Array;
  /** Half the asphalt and half of everything including pavements, per edge, in decimetres. */
  readonly half: Uint8Array;
  readonly full: Uint8Array;
  /** 1 for tunnels, which have the street surface above them. */
  readonly covered: Uint8Array;
  /** Width left and right at both ends of an edge that has another road right beside it, in 5 cm steps. 255: full width. */
  private limit: Uint8Array;
  private raised = new Map<number, number[]>();
  /** How level the road is at each node: 0 leans with the ground, 1 is as level as a bridge. */
  private firm: Float32Array;
  /** Pieces of road that are closed today because of roadworks. Changed by Lanes.close. */
  readonly closed = new Set<number>();
  /** One-way streets, lanes, roundabouts and slip roads, and rows of parked cars. Network.traffic in tools/road_network.py. */
  private flow: Uint8Array;
  private rows: Uint8Array;
  private speed: number[];
  private grid = new Map<number, number[]>();
  private firstLink: Uint32Array;
  private links: Uint32Array;
  /** True for nodes in the largest connected part of the network. */
  private main: Uint8Array;

  constructor(buffer: ArrayBuffer, classes: Manifest['classes'], terrain: Terrain, water: Water, tracks: Tracks | null = null) {
    this.tracks = tracks;
    this.water = water;
    this.terrain = terrain;
    const [nNodes, nEdges] = new Uint32Array(buffer, 0, 2);
    this.nodes = new Float32Array(buffer, 8, nNodes * 3);
    this.edges = new Uint32Array(buffer, 8 + nNodes * 12, nEdges * 2);
    const at = 8 + nNodes * 12 + nEdges * 8;
    this.kinds = new Uint8Array(buffer, at, nEdges);
    this.half = new Uint8Array(buffer, at + nEdges, nEdges);
    this.full = new Uint8Array(buffer, at + nEdges * 2, nEdges);
    this.covered = new Uint8Array(buffer, at + nEdges * 3, nEdges);
    this.limit = new Uint8Array(buffer, at + nEdges * 4, nEdges * 4);
    this.speed = classes.map((c) => SPEED[c] ?? 5);
    this.flow = new Uint8Array(buffer, at + nEdges * 8, nEdges);
    this.rows = new Uint8Array(buffer, at + nEdges * 9, nEdges);

    const { nodes, edges } = this;
    this.y = Float32Array.from({ length: nNodes }, (_, i) => terrain.at(nodes[i * 3], nodes[i * 3 + 1]) + nodes[i * 3 + 2]);
    const high = Float32Array.from({ length: nNodes }, (_, i) => nodes[i * 3 + 2]);
    for (let e = 0; e < nEdges; e++) {
      const a = edges[e * 2], b = edges[e * 2 + 1];
      high[a] = Math.max(high[a], nodes[b * 3 + 2]);
      high[b] = Math.max(high[b], nodes[a * 3 + 2]);
    }
    this.firm = high.map((h) => ease(h / 3));
    this.firstLink = new Uint32Array(nNodes + 1);
    for (let i = 0; i < edges.length; i++) this.firstLink[edges[i] + 1]++;
    for (let i = 0; i < nNodes; i++) this.firstLink[i + 1] += this.firstLink[i];
    this.links = new Uint32Array(edges.length);
    const fill = this.firstLink.slice();
    for (let e = 0; e < nEdges; e++) {
      const a = edges[e * 2], b = edges[e * 2 + 1];
      this.links[fill[a]++] = e;
      this.links[fill[b]++] = e;
      const x0 = nodes[a * 3], z0 = nodes[a * 3 + 1], x1 = nodes[b * 3], z1 = nodes[b * 3 + 1];
      if (nodes[a * 3 + 2] || nodes[b * 3 + 2]) {
        const r = this.full[e] / 10 + 0.5;
        for (let cx = Math.floor((Math.min(x0, x1) - r) / DECK_CELL); cx <= Math.floor((Math.max(x0, x1) + r) / DECK_CELL); cx++) {
          for (let cz = Math.floor((Math.min(z0, z1) - r) / DECK_CELL); cz <= Math.floor((Math.max(z0, z1) + r) / DECK_CELL); cz++) {
            const k = key(cx, cz), list = this.raised.get(k);
            if (list) list.push(e); else this.raised.set(k, [e]);
          }
        }
      }
      for (let cx = Math.floor(Math.min(x0, x1) / CELL); cx <= Math.floor(Math.max(x0, x1) / CELL); cx++) {
        for (let cz = Math.floor(Math.min(z0, z1) / CELL); cz <= Math.floor(Math.max(z0, z1) / CELL); cz++) {
          const k = key(cx, cz), list = this.grid.get(k);
          if (list) list.push(e); else this.grid.set(k, [e]);
        }
      }
    }
    this.main = this.largestPart(nNodes);
  }

  /** Whether a piece of road belongs to the main network, from which you can get everywhere. */
  connected(edge: number) { return !!this.main[this.edges[edge * 2]]; }

  /** Whether a ramp, bridge or tunnel begins at a node. */
  ramp(node: number): boolean {
    for (let i = this.firstLink[node]; i < this.firstLink[node + 1]; i++) if (this.nodes[this.other(this.links[i], node) * 3 + 2]) return true;
    return false;
  }

  /** Whether traffic may enter an edge at a node. */
  allows(edge: number, from: number) {
    const way = this.flow[edge] & 3;
    return !way || (way === 1) === (this.edges[edge * 2] === from);
  }
  oneWay(edge: number) { return (this.flow[edge] & 3) > 0; }
  /** Lanes in each direction. */
  lanes(edge: number) { return (this.flow[edge] >> 2) & 7; }
  /** Whether a two-way street has a lane in the middle that belongs to neither direction. */
  middleLane(edge: number) { return (this.flow[edge] & 128) > 0; }
  roundabout(edge: number) { return (this.flow[edge] & 32) > 0; }
  slipRoad(edge: number) { return (this.flow[edge] & 64) > 0; }
  /** Parked cars beside an edge, seen from its first point: 1 on the left, 2 on the right, 3 on both sides. */
  parked(edge: number) { return this.rows[edge] & 3; }
  /** How many of the places in that row are taken, from 0 to 3. */
  crowded(edge: number) { return (this.rows[edge] >> 2) & 3; }
  /** Whether buses use a street. */
  buses(edge: number) { return (this.rows[edge] & 16) > 0; }
  /** Whether it is a ramp or a floor of a car park, and whether there is a ceiling above it. */
  carPark(edge: number) { return (this.rows[edge] & 32) > 0; }
  indoors(edge: number) { return (this.rows[edge] & 64) > 0; }
  typicalSpeed(edge: number) { return this.carPark(edge) ? RAMP : this.speed[this.kinds[edge]]; }
  /** Every piece of road that meets a node. */
  at(node: number) { return this.links.subarray(this.firstLink[node], this.firstLink[node + 1]); }

  other(edge: number, node: number) {
    const a = this.edges[edge * 2];
    return a === node ? this.edges[edge * 2 + 1] : a;
  }

  private largestPart(n: number): Uint8Array {
    const part = new Int32Array(n).fill(-1);
    let best = 0, bestSize = 0, parts = 0;
    for (let s = 0; s < n; s++) {
      if (part[s] >= 0) continue;
      const stack = [s];
      part[s] = parts;
      let size = 0;
      while (stack.length) {
        const a = stack.pop()!;
        size++;
        for (let i = this.firstLink[a]; i < this.firstLink[a + 1]; i++) {
          const b = this.other(this.links[i], a);
          if (part[b] < 0) { part[b] = parts; stack.push(b); }
        }
      }
      if (size > bestSize) { bestSize = size; best = parts; }
      parts++;
    }
    return Uint8Array.from(part, (p) => (p === best ? 1 : 0));
  }

  /**
   * Height of the road surface under a point, looking down from height y. Away from raised roads
   * this is the ground, unless a cutting is open there. Low ramps lean with the ground and slope down to it at the sides, high decks are level from side to side.
   * Where roads overlap, their heights blend: the nearer a road's middle, the more it counts.
   * tools/road_network.py (blended) shapes the visible roads with the same formula.
   */
  surface(x: number, z: number, y: number): number {
    const found: number[] = [], g = this.terrain.at(x, z);
    let top = -Infinity, open = false;
    for (const e of this.raised.get(key(Math.floor(x / DECK_CELL), Math.floor(z / DECK_CELL))) ?? []) {
      const na = this.edges[e * 2], nb = this.edges[e * 2 + 1], a = na * 3, b = nb * 3, n = this.nodes;
      const ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], len2 = ex * ex + ez * ez;
      const t = ((x - n[a]) * ex + (z - n[a + 1]) * ez) / len2, inside = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - n[a] - ex * inside, z - n[a + 1] - ez * inside), reach = this.full[e] / 10 + 0.2;
      if (d > reach) continue;
      if (this.beyondLimit(e, t, ((z - n[a + 1]) * ex - (x - n[a]) * ez) / Math.sqrt(len2))) continue;
      const beyond = Math.abs(t - inside) * Math.sqrt(len2);
      const s = beyond < 1.2 ? t : inside, flat = Math.min(this.half[e], this.full[e] - 12) / 10; // SHOULDER
      const low = Math.min(n[a + 2], n[b + 2]), high = Math.max(n[a + 2], n[b + 2]);
      let r = n[a + 2] + (n[b + 2] - n[a + 2]) * s;
      if (low >= 0 ? r < 0 : high <= 0 && r > 0) r = 0; // just past its end, a ramp does not go on through the ground
      const k = r > 0 ? Math.max(0, Math.min(1, this.firm[na] + (this.firm[nb] - this.firm[na]) * s)) : ease(-r / 3);
      if (r > 0) r *= k + (1 - k) * Math.min(1, (reach - d) / (reach - flat));
      let h = g + r + k * (this.y[na] + (this.y[nb] - this.y[na]) * s - g - r);
      h = r > 0 ? Math.max(g, h) : Math.min(g, h);
      if (!this.covered[e] && (beyond === 0 || g - h < 0.6)) open = true;
      if (h > y) continue;
      found.push(h, (1 - d / reach) ** 2 * (beyond < 1.2 ? 1 : 0.02) + 1e-5);
      top = Math.max(top, h);
    }
    if (!open && found.length && g <= y && top < g - 1.5) return g; // on the street above a tunnel
    if (!open && !found.length && this.water.at(x, z)) return WATER;
    let sum = 0, weight = 0;
    for (let i = 0; i < found.length; i += 2) {
      if (top - found[i] > 1.5) continue; // a road further down
      sum += found[i] * found[i + 1];
      weight += found[i + 1];
    }
    return weight ? sum / weight : g;
  }

  /** Whether a point near an edge belongs to it, and not to a road right beside it. */
  owns(e: number, x: number, z: number): boolean {
    const a = this.edges[e * 2] * 3, b = this.edges[e * 2 + 1] * 3, n = this.nodes, ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], len2 = ex * ex + ez * ez;
    return !this.beyondLimit(e, ((x - n[a]) * ex + (z - n[a + 1]) * ez) / len2, ((z - n[a + 1]) * ex - (x - n[a]) * ez) / Math.sqrt(len2));
  }

  /** Whether a point beside an edge, off metres to its right, belongs to the road next to it. */
  private beyondLimit(e: number, t: number, off: number): boolean {
    const side = off > 0 ? 1 : 0, a = this.limit[e * 4 + side], b = this.limit[e * 4 + 2 + side];
    if (a === 255 && b === 255) return false;
    const full = this.full[e] / 10, p = a === 255 ? full : a / 20, q = b === 255 ? full : b / 20;
    return Math.abs(off) > p + (q - p) * Math.max(0, Math.min(1, t)) + 0.02;
  }

  /** Closest point on a road, preferring roads near height y. With connected set, only roads
   *  you can reach the rest of the city from. Car parks are among them if there is a height, which tells their floors apart.
   *  open: none that is closed because of roadworks. */
  nearest(x: number, z: number, reach: number, connected = false, y?: number, open = false): RoadPoint | null {
    let best: RoadPoint | null = null, bestD = reach;
    for (let cx = Math.floor((x - reach) / CELL); cx <= Math.floor((x + reach) / CELL); cx++) {
      for (let cz = Math.floor((z - reach) / CELL); cz <= Math.floor((z + reach) / CELL); cz++) {
        for (const e of this.grid.get(key(cx, cz)) ?? []) {
          const a = this.edges[e * 2], b = this.edges[e * 2 + 1];
          if (connected && (!this.main[a] || (this.speed[this.kinds[e]] < 5 && !(y !== undefined && this.carPark(e))))) continue;
          if (open && this.closed.has(e)) continue;
          const x0 = this.nodes[a * 3], z0 = this.nodes[a * 3 + 1];
          const raised = this.nodes[a * 3 + 2] !== 0 || this.nodes[b * 3 + 2] !== 0;
          const ex = this.nodes[b * 3] - x0, ez = this.nodes[b * 3 + 1] - z0, len2 = ex * ex + ez * ez;
          const t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / len2));
          const px = x0 + ex * t, pz = z0 + ez * t, d = Math.hypot(x - px, z - pz);
          const py = raised ? this.y[a] + (this.y[b] - this.y[a]) * t : this.terrain.at(px, pz), score = d + (y === undefined ? 0 : 3 * Math.abs(py - y));
          if (score < bestD) {
            const len = Math.sqrt(len2);
            bestD = score;
            best = { x: px, y: py, z: pz, distance: d, edge: e, dx: ex / len, dz: ez / len };
          }
        }
      }
    }
    return best;
  }

  onRoad(x: number, z: number, margin = 0): boolean {
    const p = this.nearest(x, z, 8 + margin);
    return !!p && p.distance <= this.half[p.edge] / 10 + margin;
  }

  /** Every piece of road that touches a rectangle. */
  within(x0: number, z0: number, x1: number, z1: number): number[] {
    const found = new Set<number>();
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        for (const e of this.grid.get(key(cx, cz)) ?? []) found.add(e);
      }
    }
    return [...found];
  }

  /** Quickest route as a list of points, or null. */
  route(from: Place, to: Place): [number, number][] | null {
    return this.plan(from, to)?.points ?? null;
  }

  /** Which places the traffic can get to from the main roads, and from which it can get back to them. Worked out once. */
  private trapped: { into: Uint8Array; outOf: Uint8Array } | null = null;
  private traps() {
    const count = this.nodes.length / 3, reached = (start: number, back: boolean) => {
      const seen = new Uint8Array(count), list = [start];
      seen[start] = 1;
      for (let i = 0; i < list.length; i++) for (const e of this.at(list[i])) {
        const b = this.other(e, list[i]);
        if (!seen[b] && this.allows(e, back ? b : list[i])) { seen[b] = 1; list.push(b); }
      }
      return { seen, many: list.length };
    };
    // from any place that most others can be reached from, and that most can reach
    for (let n = 0; ; n = (n + 7919) % count) {
      const into = reached(n, false), outOf = into.many > count / 2 && reached(n, true);
      if (outOf && outOf.many > count / 2) return { into: into.seen, outOf: outOf.seen };
    }
  }

  /** Quickest route (A* search), with its length and the time it takes at typical speeds. */
  plan(from: Place, to: Place): Route | null {
    const start = this.nearest(from.x, from.z, 400, true, from.y), goal = this.nearest(to.x, to.z, 400, true, to.y);
    if (!start || !goal) return null;
    const { nodes, edges } = this, gx = goal.x, gz = goal.z;
    /** Seconds along an edge for each metre, when it is left at a node. */
    const { into, outOf } = (this.trapped ??= this.traps());
    const slow = (e: number, n: number) => {
      const from = this.other(e, n);
      return ((this.allows(e, from) ? 1 : into[n] && outOf[from] ? AGAINST : TRAPPED) * (this.closed.has(e) ? SHUT : 1)) / this.typicalSpeed(e);
    };
    const reach = (p: RoadPoint, n: number, leave: number) => Math.hypot(nodes[n * 3] - p.x, nodes[n * 3 + 1] - p.z) * slow(p.edge, leave);
    // both on the same piece of road
    const metres = start.edge === goal.edge ? Math.hypot(gx - start.x, gz - start.z) : Infinity, towards = edges[start.edge * 2 + ((gx - start.x) * start.dx + (gz - start.z) * start.dz > 0 ? 1 : 0)];
    const straight = metres * slow(start.edge, towards), direct = () => ({ points: [[start.x, start.z], [gx, gz]], heights: this.carPark(goal.edge) ? [start.y, goal.y] : [null, null], metres, seconds: metres / this.typicalSpeed(start.edge), edges: [start.edge] }) as Route;
    if (metres < BEHIND || (metres < Infinity && this.allows(start.edge, this.other(start.edge, towards)))) return direct();
    const cost = new Float64Array(nodes.length / 3).fill(Infinity);
    const came = new Int32Array(nodes.length / 3).fill(-1), via = new Int32Array(nodes.length / 3).fill(-1);
    const heap: [number, number][] = [];
    const guess = (n: number) => Math.hypot(nodes[n * 3] - gx, nodes[n * 3 + 1] - gz) / 25;
    for (const n of [edges[start.edge * 2], edges[start.edge * 2 + 1]]) { cost[n] = reach(start, n, n); push(heap, [cost[n] + guess(n), n]); }
    const ends = [edges[goal.edge * 2], edges[goal.edge * 2 + 1]];
    let least = metres < Infinity ? straight : Infinity, last = -1;
    while (heap.length) {
      const [score, a] = pop(heap);
      if (score >= least) break;
      if (score > cost[a] + guess(a) + 1e-6) continue;
      if (ends.includes(a)) {
        const total = cost[a] + reach(goal, a, this.other(goal.edge, a));
        if (total < least) { least = total; last = a; }
      }
      for (let i = this.firstLink[a]; i < this.firstLink[a + 1]; i++) {
        const e = this.links[i], b = this.other(e, a);
        const d = Math.hypot(nodes[a * 3] - nodes[b * 3], nodes[a * 3 + 1] - nodes[b * 3 + 1]);
        const c = cost[a] + d * slow(e, b);
        if (c < cost[b]) { cost[b] = c; came[b] = a; via[b] = e; push(heap, [c + guess(b), b]); }
      }
    }
    if (last < 0) return metres < Infinity ? direct() : null;
    const points: [number, number][] = [[gx, gz]];
    const levels = [goal.y];
    for (let n = last; n >= 0; n = came[n]) { points.push([nodes[n * 3], nodes[n * 3 + 1]]); levels.push(this.y[n]); }
    points.push([start.x, start.z]); levels.push(start.y);
    points.reverse(); levels.reverse();
    // the time it really takes: a wrong-way street is a poor choice, but not a slow one
    const used = [goal.edge];
    for (let n = last; via[n] >= 0; n = came[n]) used.push(via[n]);
    used.push(start.edge);
    used.reverse();
    let long = 0, seconds = 0;
    for (let i = 1; i < points.length; i++) {
      const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      long += d;
      seconds += d / this.typicalSpeed(used[i - 1]);
    }
    const inside = used.map((e) => this.carPark(e)), heights = levels.map((y, i) => (inside[i - 1] || inside[i] ? y : null));
    return { points, heights, metres: long, seconds, edges: used };
  }
}

function push(h: [number, number][], item: [number, number]) {
  let i = h.push(item) - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (h[p][0] <= h[i][0]) break;
    [h[p], h[i]] = [h[i], h[p]];
    i = p;
  }
}

function pop(h: [number, number][]): [number, number] {
  const top = h[0], last = h.pop()!;
  if (h.length) {
    h[0] = last;
    for (let i = 0; ;) {
      let m = i;
      for (const c of [2 * i + 1, 2 * i + 2]) if (c < h.length && h[c][0] < h[m][0]) m = c;
      if (m === i) break;
      [h[m], h[i]] = [h[i], h[m]];
      i = m;
    }
  }
  return top;
}

/** Where the rivers, lakes and docks are. */
export class Water {
  private bits: Uint8Array;
  private cell: number;
  private bounds: Manifest['bounds'];
  private cols: number;

  constructor(buffer: ArrayBuffer, manifest: Manifest) {
    this.bits = new Uint8Array(buffer);
    this.cell = manifest.waterCell;
    this.bounds = manifest.bounds;
    this.cols = (manifest.bounds[2] - manifest.bounds[0]) / manifest.waterCell;
  }

  /** The river and the sea, which lie below the land. */
  at(x: number, z: number): boolean { return this.has(x, z, 0); }

  /** Ponds and streams, which are only painted on the ground. */
  pond(x: number, z: number): boolean { return this.has(x, z, this.bits.length * 4); }

  private has(x: number, z: number, first: number): boolean {
    const [x0, z0, x1, z1] = this.bounds;
    if (x < x0 || z < z0 || x >= x1 || z >= z1) return false;
    const i = first + Math.floor((z - z0) / this.cell) * this.cols + Math.floor((x - x0) / this.cell);
    return ((this.bits[i >> 3] >> (i & 7)) & 1) === 1;
  }
}
