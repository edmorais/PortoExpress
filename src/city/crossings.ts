/** Pedestrian crossings with stripes, from tools/crossings.ts. The stripes themselves are painted on the ground of the map. */

/** The middle of the crossing on the line of the street, the direction of the street, metres of asphalt to its left and right, and metres of stripes along the street. */
export interface Crossing { x: number; z: number; dx: number; dz: number; left: number; right: number; long: number; lights: boolean }

const EACH = 7, CELL = 40;
/** Numbers of the file for one crossing. */
export const pack = (c: Crossing) => [c.x * 100, c.z * 100, (Math.atan2(c.dz, c.dx) * 1800) / Math.PI, c.left * 100, c.right * 100, c.long * 10, Number(c.lights)].map(Math.round);

export class Crossings {
  readonly all: Crossing[] = [];
  private cells = new Map<number, Crossing[]>();

  constructor({ crossings: n }: { crossings: number[] }) {
    for (let i = 0; i < n.length; i += EACH) {
      const a = (n[i + 2] * Math.PI) / 1800, c = { x: n[i] / 100, z: n[i + 1] / 100, dx: Math.cos(a), dz: Math.sin(a), left: n[i + 3] / 100, right: n[i + 4] / 100, long: n[i + 5] / 10, lights: n[i + 6] > 0 }, k = this.cell(c.x, c.z), l = this.cells.get(k);
      this.all.push(c);
      if (l) l.push(c); else this.cells.set(k, [c]);
    }
  }
  private cell(x: number, z: number) { return (Math.floor(x / CELL) + 5000) * 10000 + Math.floor(z / CELL) + 5000; }

  /** Whether a place is on a crossing, or up to so many metres away from it, along the street and to its sides. */
  at(x: number, z: number, along = 0, aside = 0): boolean {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const c of this.cells.get(this.cell(x + i * CELL, z + j * CELL)) ?? []) {
      const s = (x - c.x) * c.dx + (z - c.z) * c.dz, o = (z - c.z) * c.dx - (x - c.x) * c.dz;
      if (Math.abs(s) < c.long / 2 + along && o > -c.left - aside && o < c.right + aside) return true;
    }
    return false;
  }
}
