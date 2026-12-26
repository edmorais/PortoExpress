/**
 * Where people walk away from the streets with cars: pedestrian streets, squares, and paths in parks. The file is made by
 * tools/walks.py. Everything is in pieces between two points, like the roads.
 */
import type { Terrain } from '../city/terrain.ts';

const STEP = 0.25, CELL = 50;
/** How far from the middle people walk in pedestrian streets, on squares and on paths, unless a house is closer. These are
 *  the kinds of pieces. */
export const WIDE = [6, 2.8, 0.9];

export class Zones {
  /** x and z of every point, and how high the ground is there. */
  readonly points: Float32Array;
  readonly y: Float32Array;
  readonly pieces: Uint32Array;
  readonly kinds: Uint8Array;
  private grid = new Map<number, number[]>();
  private arms: number[][];

  constructor(buffer: ArrayBuffer, terrain: Pick<Terrain, 'at'>) {
    const [n, m] = new Uint32Array(buffer, 0, 2);
    this.points = Float32Array.from(new Int16Array(buffer, 8, n * 2), (v) => v * STEP);
    this.pieces = new Uint32Array(buffer, 8 + n * 4, m * 2);
    this.kinds = new Uint8Array(buffer, 8 + n * 4 + m * 8, m);
    this.y = Float32Array.from({ length: n }, (_, i) => terrain.at(this.points[i * 2], this.points[i * 2 + 1]));
    this.arms = Array.from({ length: n }, () => []);
    for (let e = 0; e < m; e++) {
      const a = this.pieces[e * 2], b = this.pieces[e * 2 + 1], p = this.points;
      this.arms[a].push(e); this.arms[b].push(e);
      for (let cx = Math.floor(Math.min(p[a * 2], p[b * 2]) / CELL); cx <= Math.floor(Math.max(p[a * 2], p[b * 2]) / CELL); cx++)
        for (let cz = Math.floor(Math.min(p[a * 2 + 1], p[b * 2 + 1]) / CELL); cz <= Math.floor(Math.max(p[a * 2 + 1], p[b * 2 + 1]) / CELL); cz++) {
          const k = cx * 4096 + cz, list = this.grid.get(k);
          if (list) list.push(e); else this.grid.set(k, [e]);
        }
    }
  }

  /** The pieces that meet at a point. */
  at(point: number): readonly number[] { return this.arms[point]; }

  /** Every piece that comes near a rectangle. */
  within(x0: number, z0: number, x1: number, z1: number): Set<number> {
    const found = new Set<number>();
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++)
      for (const e of this.grid.get(cx * 4096 + cz) ?? []) found.add(e);
    return found;
  }
}
