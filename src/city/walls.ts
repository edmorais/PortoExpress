import { CELL, UNIT, type TileData } from './tileFormat.ts';

export type WallVisitor = (x0: number, z0: number, x1: number, z1: number, bottom: number, top: number) => void;

/** Calls visit for every post within reach: where it stands, and its foot and top. */
export type PostFinder = (x: number, z: number, reach: number, visit: (x: number, z: number, bottom: number, top: number) => void) => void;

/** Building walls near a point, looked up from the tiles that are loaded. */
export class WallMap {
  /** Lamp posts. Only the car runs into them: they are too thin to block the view. */
  posts?: PostFinder;
  private tiles = new Map<string, TileData>();
  private tileSize: number;
  private cells: number;

  constructor(tileSize: number) {
    this.tileSize = tileSize;
    this.cells = tileSize / CELL;
  }

  add(key: string, tile: TileData) { this.tiles.set(key, tile); }
  /** Whether the buildings around a point are loaded. */
  has(x: number, z: number) { return this.tiles.has(`${Math.floor(x / this.tileSize)}_${Math.floor(z / this.tileSize)}`); }
  remove(key: string) { this.tiles.delete(key); }

  /** Calls visit for every wall in the cells within reach. A wall can be visited twice. */
  near(x: number, z: number, reach: number, visit: WallVisitor) {
    const cx1 = Math.floor((x + reach) / CELL), cz1 = Math.floor((z + reach) / CELL);
    for (let cz = Math.floor((z - reach) / CELL); cz <= cz1; cz++) {
      for (let cx = Math.floor((x - reach) / CELL); cx <= cx1; cx++) {
        const ix = Math.floor(cx / this.cells), iz = Math.floor(cz / this.cells);
        const tile = this.tiles.get(`${ix}_${iz}`);
        if (!tile) continue;
        const cell = (cz - iz * this.cells) * this.cells + (cx - ix * this.cells);
        const ox = (ix + 0.5) * this.tileSize, oz = (iz + 0.5) * this.tileSize, w = tile.walls;
        for (let i = tile.cellStart[cell]; i < tile.cellStart[cell + 1]; i++) {
          const o = tile.cellItems[i] * 6;
          visit(ox + w[o] * UNIT, oz + w[o + 1] * UNIT, ox + w[o + 2] * UNIT, oz + w[o + 3] * UNIT, w[o + 4] * UNIT, w[o + 5] * UNIT);
        }
      }
    }
  }

  /** How far along the line from a to b (0 to 1) the first wall at height y is. 1 means clear. end: the height at b, if it is another one. */
  firstHit(ax: number, az: number, bx: number, bz: number, y: number, end = y): number {
    let best = 1;
    const dx = bx - ax, dz = bz - az, low = Math.min(y, end), high = Math.max(y, end);
    this.near((ax + bx) / 2, (az + bz) / 2, Math.hypot(dx, dz) / 2, (x0, z0, x1, z1, bottom, top) => {
      if (high < bottom || low > top) return;
      const ex = x1 - x0, ez = z1 - z0, det = dx * ez - dz * ex;
      if (Math.abs(det) < 1e-9) return;
      const t = ((x0 - ax) * ez - (z0 - az) * ex) / det;
      const s = ((x0 - ax) * dz - (z0 - az) * dx) / det;
      if (t >= 0 && t < best && s >= 0 && s <= 1 && (low === high || (y + (end - y) * t >= bottom && y + (end - y) * t <= top))) best = t;
    });
    return best;
  }
}
