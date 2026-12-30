import type { Roads } from './roads.ts';
import { coneOf, LAMP_EVERY } from './tunnelPaint.ts';

/** Points of the roads that are in tunnels, and how far along the tunnel each is: number, metres, number, metres, … From tools/tunnels.ts. */
export interface TunnelData { along: number[] }

const CELL = 24, key = (i: number, j: number) => i * 65536 + j;

/** Tells how brightly the lamps of a tunnel shine on cars. Lamps are at whole numbers of LAMP_EVERY along it. */
export class TunnelLamps {
  private cells = new Map<number, number[]>();
  private along = new Map<number, number>();
  private roads: Roads;

  constructor(roads: Roads, data: TunnelData) {
    this.roads = roads;
    for (let i = 0; i < data.along.length; i += 2) this.along.set(data.along[i], data.along[i + 1]);
    for (let e = 0; e < roads.covered.length; e++) if (roads.covered[e]) {
      const [a, b] = [roads.edges[e * 2] * 3, roads.edges[e * 2 + 1] * 3], n = roads.nodes, r = roads.full[e] / 10;
      for (let i = Math.floor((Math.min(n[a], n[b]) - r) / CELL); i <= Math.floor((Math.max(n[a], n[b]) + r) / CELL); i++) {
        for (let j = Math.floor((Math.min(n[a + 1], n[b + 1]) - r) / CELL); j <= Math.floor((Math.max(n[a + 1], n[b + 1]) + r) / CELL); j++) this.cells.set(key(i, j), [...(this.cells.get(key(i, j)) ?? []), e]);
      }
    }
  }

  /** 0 outside of tunnels, and up to 1 right below a lamp. */
  shine(x: number, z: number, y: number): number {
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
    return at < 0 ? 0 : 0.15 + 0.85 * coneOf(Math.abs(((at / LAMP_EVERY + 0.5) % 1) - 0.5) * LAMP_EVERY, 1);
  }
}
