import type { Terrain } from './terrain.ts';
import { POND, WATER, type Manifest } from './tileFormat.ts';

const CELL = 50;
const DECK_CELL = 12;
const key = (cx: number, cz: number) => cx * 4096 + cz;

export interface RoadPoint { x: number; y: number; z: number; distance: number; edge: number; dx: number; dz: number }

/** Typical speeds in m/s, used to pick sensible routes. */
const SPEED: Record<string, number> = {
  motorway: 25, trunk: 20, primary: 14, secondary: 12, tertiary: 10, unclassified: 8, residential: 7, service: 3,
};

/** The drivable road network of the whole city. */
export class Roads {
  readonly nodes: Float32Array; // x, z, height above the ground, negative in tunnels and cuttings
  /** Height of every node above the river. */
  readonly y: Float32Array;
  private terrain: Terrain;
  private water: Water;
  readonly edges: Uint32Array;
  readonly kinds: Uint8Array;
  /** Half the asphalt and half of everything including pavements, per edge, in decimetres. */
  readonly half: Uint8Array;
  readonly full: Uint8Array;
  /** 1 for tunnels, which have the street surface above them. */
  readonly covered: Uint8Array;
  private raised = new Map<number, number[]>();
  private speed: number[];
  private grid = new Map<number, number[]>();
  private firstLink: Uint32Array;
  private links: Uint32Array;
  /** True for nodes in the largest connected part of the network. */
  private main: Uint8Array;

  constructor(buffer: ArrayBuffer, classes: Manifest['classes'], terrain: Terrain, water: Water) {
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
    this.speed = classes.map((c) => SPEED[c] ?? 5);

    const { nodes, edges } = this;
    this.y = Float32Array.from({ length: nNodes }, (_, i) => terrain.at(nodes[i * 3], nodes[i * 3 + 1]) + nodes[i * 3 + 2]);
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

  private other(edge: number, node: number) {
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
      const beyond = Math.abs(t - inside) * Math.sqrt(len2);
      const s = beyond < 1.2 ? t : inside, flat = Math.min(this.half[e], this.full[e] - 12) / 10; // SHOULDER
      let r = n[a + 2] + (n[b + 2] - n[a + 2]) * s, k = Math.min(1, Math.abs(r) / 3);
      k *= k * (3 - 2 * k);
      if (r > 0) r *= k + (1 - k) * Math.min(1, (reach - d) / (reach - flat));
      let h = g + r + k * (this.y[na] + (this.y[nb] - this.y[na]) * s - g - r);
      h = r > 0 ? Math.max(g, h) : Math.min(g, h);
      if (!this.covered[e] && (beyond === 0 || g - h < 0.6)) open = true;
      if (h > y) continue;
      found.push(h, (1 - d / reach) ** 2 * (beyond < 1.2 ? 1 : 0.02) + 1e-5);
      top = Math.max(top, h);
    }
    if (!open && found.length && g <= y && top < g - 1.5) return g; // on the street above a tunnel
    if (!open && !found.length && g < POND && this.water.at(x, z)) return WATER;
    let sum = 0, weight = 0;
    for (let i = 0; i < found.length; i += 2) {
      if (top - found[i] > 1.5) continue; // a road further down
      sum += found[i] * found[i + 1];
      weight += found[i + 1];
    }
    return weight ? sum / weight : g;
  }

  /** Closest point on a road, preferring roads near height y. With connected set, only roads
   *  you can reach the rest of the city from. */
  nearest(x: number, z: number, reach: number, connected = false, y?: number): RoadPoint | null {
    let best: RoadPoint | null = null, bestD = reach;
    for (let cx = Math.floor((x - reach) / CELL); cx <= Math.floor((x + reach) / CELL); cx++) {
      for (let cz = Math.floor((z - reach) / CELL); cz <= Math.floor((z + reach) / CELL); cz++) {
        for (const e of this.grid.get(key(cx, cz)) ?? []) {
          const a = this.edges[e * 2], b = this.edges[e * 2 + 1];
          if (connected && (!this.main[a] || this.speed[this.kinds[e]] < 5)) continue;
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

  /** Quickest route as a list of points (A* search), or null. */
  route(from: { x: number; z: number }, to: { x: number; z: number }): [number, number][] | null {
    const start = this.nearest(from.x, from.z, 400, true), goal = this.nearest(to.x, to.z, 400, true);
    if (!start || !goal) return null;
    const s = this.edges[start.edge * 2], g = this.edges[goal.edge * 2];
    const { nodes } = this, gx = nodes[g * 3], gz = nodes[g * 3 + 1];
    const cost = new Float64Array(nodes.length / 3).fill(Infinity);
    const came = new Int32Array(nodes.length / 3).fill(-1);
    const heap: [number, number][] = [[0, s]];
    cost[s] = 0;
    while (heap.length) {
      const [score, a] = pop(heap);
      if (a === g) break;
      const guess = (n: number) => Math.hypot(nodes[n * 3] - gx, nodes[n * 3 + 1] - gz) / 25;
      if (score > cost[a] + guess(a) + 1e-6) continue;
      for (let i = this.firstLink[a]; i < this.firstLink[a + 1]; i++) {
        const e = this.links[i], b = this.other(e, a);
        const d = Math.hypot(nodes[a * 3] - nodes[b * 3], nodes[a * 3 + 1] - nodes[b * 3 + 1]);
        const c = cost[a] + d / this.speed[this.kinds[e]];
        if (c < cost[b]) { cost[b] = c; came[b] = a; push(heap, [c + guess(b), b]); }
      }
    }
    if (cost[g] === Infinity) return null;
    const path: [number, number][] = [];
    for (let n = g; n >= 0; n = came[n]) path.push([nodes[n * 3], nodes[n * 3 + 1]]);
    return path.reverse();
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

  at(x: number, z: number): boolean {
    const [x0, z0, x1, z1] = this.bounds;
    if (x < x0 || z < z0 || x >= x1 || z >= z1) return false;
    const i = Math.floor((z - z0) / this.cell) * this.cols + Math.floor((x - x0) / this.cell);
    return ((this.bits[i >> 3] >> (i & 7)) & 1) === 1;
  }
}
