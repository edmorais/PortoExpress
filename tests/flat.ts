import { UNIT, type TileData } from '../src/city/tileFormat.ts';

const CELL = 5;
/** Asphalt is the only dark grey on the ground. */
export const asphalt = (r: number, g: number, b: number) => Math.max(r, g, b) < 40 && Math.max(r, g, b) - Math.min(r, g, b) < 12;

/** Triangles seen from above, in a grid for quick searches. Lower numbers come first. */
export class Flat {
  private cells = new Map<number, number[]>();
  private p: Int16Array;
  private index: ArrayLike<number>;
  constructor(p: Int16Array, index: ArrayLike<number>, triangles: number[]) {
    this.p = p;
    this.index = index;
    for (const i of triangles) {
      const x = [0, 1, 2].map((k) => p[index[i + k] * 4] * UNIT), z = [0, 1, 2].map((k) => p[index[i + k] * 4 + 2] * UNIT);
      for (let a = Math.floor(Math.min(...x) / CELL); a <= Math.floor(Math.max(...x) / CELL); a++)
        for (let b = Math.floor(Math.min(...z) / CELL); b <= Math.floor(Math.max(...z) / CELL); b++) {
          const key = (a + 500) * 1000 + b + 500, l = this.cells.get(key);
          if (l) l.push(i); else this.cells.set(key, [i]);
        }
    }
  }
  /** The first triangle at a point, or -1. */
  first(x: number, z: number) {
    const { p, index } = this;
    for (const i of this.cells.get((Math.floor(x / CELL) + 500) * 1000 + Math.floor(z / CELL) + 500) ?? []) {
      let low = 0, high = 0;
      for (let k = 0; k < 3; k++) {
        const a = index[i + k] * 4, b = index[i + ((k + 1) % 3)] * 4;
        const side = (p[b] - p[a]) * (z / UNIT - p[a + 2]) - (p[b + 2] - p[a + 2]) * (x / UNIT - p[a]);
        if (side < -1) low++; else if (side > 1) high++;
      }
      if (!low || !high) return i;
    }
    return -1;
  }
}

/** Tells what is painted on the ground at a point: its colour, or null on bare land. */
export function painted(tiles: readonly (readonly [number, number, TileData])[], tileSize: number): (x: number, z: number) => [r: number, g: number, b: number] | null {
  const files = new Map(tiles.map(([ix, iz, t]) => [`${ix}_${iz}`, t.ground])), flats = new Map<string, Flat>();
  return (x, z) => {
    const ix = Math.floor(x / tileSize), iz = Math.floor(z / tileSize), key = `${ix}_${iz}`, g = files.get(key);
    if (!g) return null;
    let flat = flats.get(key);
    if (!flat) flats.set(key, (flat = new Flat(g.position, g.index, Array.from({ length: g.index.length / 3 }, (_, i) => i * 3))));
    const i = flat.first(x - (ix + 0.5) * tileSize, z - (iz + 0.5) * tileSize), c = i < 0 ? 0 : g.index[i] * 4;
    return i < 0 ? null : [g.color[c], g.color[c + 1], g.color[c + 2]];
  };
}
