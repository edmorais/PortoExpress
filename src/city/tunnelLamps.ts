import type { Roads } from './roads.ts';
import type { Manifest } from './tileFormat.ts';
import { coneOf, LAMP_EVERY } from './tunnelPaint.ts';

/** Points of the roads that are in tunnels, and how far along the tunnel each is: number, metres, number, metres, … From tools/tunnels.ts. */
export interface TunnelData { along: number[] }

const CELL = 24, key = (i: number, j: number) => i * 65536 + j;

/** In the car park there is one after this many degrees, see tools/car_park.py. */
export const LAMP_TURN = 20;

/** Tells how brightly the lamps of a tunnel shine on cars. Lamps are at whole numbers of LAMP_EVERY along it. */
export class TunnelLamps {
  private cells = new Map<number, number[]>();
  private along = new Map<number, number>();
  private roads: Roads;
  private park: Manifest['carPark'];

  constructor(roads: Roads, data: TunnelData, park?: Manifest['carPark']) {
    this.roads = roads; this.park = park;
    for (let i = 0; i < data.along.length; i += 2) this.along.set(data.along[i], data.along[i + 1]);
    for (let e = 0; e < roads.covered.length; e++) if (roads.covered[e]) {
      const [a, b] = [roads.edges[e * 2] * 3, roads.edges[e * 2 + 1] * 3], n = roads.nodes, r = roads.full[e] / 10;
      for (let i = Math.floor((Math.min(n[a], n[b]) - r) / CELL); i <= Math.floor((Math.max(n[a], n[b]) + r) / CELL); i++) {
        for (let j = Math.floor((Math.min(n[a + 1], n[b + 1]) - r) / CELL); j <= Math.floor((Math.max(n[a + 1], n[b + 1]) + r) / CELL); j++) this.cells.set(key(i, j), [...(this.cells.get(key(i, j)) ?? []), e]);
      }
    }
  }

  /** How much further the next lamp is than halfway between two, turned into brightness. at: lamps are at whole numbers. */
  private below(at: number) { return 0.15 + 0.85 * coneOf(Math.abs((((at + 0.5) % 1) + 1) % 1 - 0.5) * LAMP_EVERY, 1); }

  /** 0 outside of tunnels, and up to 1 right below a lamp. */
  shine(x: number, z: number, y: number): number {
    const p = this.park;
    if (p && Math.hypot(x - p.x, z - p.z) < p.radius && y > p.floor - 1 && y < p.roof - 1) return this.below((Math.atan2(p.x - x, z - p.z) * 180) / Math.PI / LAMP_TURN - 0.5);
    const near = this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!near) return 0;
    const { nodes: n, edges, y: level, full } = this.roads;
    let best = Infinity, at = -1;
    for (const e of near) {
      const a = edges[e * 2], b = edges[e * 2 + 1], ex = n[b * 3] - n[a * 3], ez = n[b * 3 + 1] - n[a * 3 + 1], t = ((x - n[a * 3]) * ex + (z - n[a * 3 + 1]) * ez) / (ex * ex + ez * ez);
      if (t < -0.02 || t > 1.02 || Math.abs(level[a] + (level[b] - level[a]) * t - y) > 2.5) continue;
      const d = Math.hypot(x - n[a * 3] - ex * t, z - n[a * 3 + 1] - ez * t), from = this.along.get(a), to = this.along.get(b);
      if (d < best && d < full[e] / 10 + 0.5 && from !== undefined && to !== undefined) { best = d; at = from + (to - from) * t; }
    }
    return at < 0 ? 0 : this.below(at / LAMP_EVERY);
  }
}
