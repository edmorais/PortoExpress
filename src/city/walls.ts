import type { Breakable } from './breakable.ts';
import { CELL, UNIT, type TileData } from './tileFormat.ts';
import { POST } from './treeForms.ts';

export type WallVisitor = (x0: number, z0: number, x1: number, z1: number, bottom: number, top: number) => void;

/** Calls visit for every post within reach: where it stands, and its foot and top. thing: if it can be knocked over. */
export type PostFinder = (x: number, z: number, reach: number, visit: (x: number, z: number, bottom: number, top: number, thing?: Breakable) => void) => void;

/** Height of the solid part of a tree. */
const TRUNK = 2.5;
const cellAt = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);

/** Building walls near a point, looked up from the tiles that are loaded. */
/** Metres that firstHit looks at in one go. */
const PIECE = 14;

export class WallMap {
  /** Lamp posts. */
  posts?: PostFinder;
  /** Trees that are not among the walls: x, z and height of each foot, by square. */
  private trunks = new Map<number, number[]>();
  private tiles = new Map<string, TileData>();
  private tileSize: number;
  private cells: number;

  constructor(tileSize: number) {
    this.tileSize = tileSize;
    this.cells = tileSize / CELL;
  }

  add(key: string, tile: TileData) {
    this.tiles.set(key, tile);
    this.eachTrunk(key, tile, (cell, ...foot) => { const list = this.trunks.get(cell); if (list) list.push(...foot); else this.trunks.set(cell, foot); });
  }
  /** Whether the buildings around a point are loaded. */
  has(x: number, z: number) { return this.tiles.has(`${Math.floor(x / this.tileSize)}_${Math.floor(z / this.tileSize)}`); }
  remove(key: string) {
    const tile = this.tiles.get(key);
    if (tile) this.eachTrunk(key, tile, (cell) => this.trunks.delete(cell)); // squares never reach into another tile
    this.tiles.delete(key);
  }
  private eachTrunk(key: string, { trees }: TileData, visit: (cell: number, x: number, z: number, y: number) => void) {
    if (!trees) return;
    const [ix, iz] = key.split('_').map(Number), ox = (ix + 0.5) * this.tileSize, oz = (iz + 0.5) * this.tileSize, end = this.tileSize / 2 - 0.01;
    for (let i = 0; i < trees.length; i += 4) if (trees[i + 3] & POST) {
      const x = ox + Math.max(-end, Math.min(end, trees[i] * UNIT)), z = oz + Math.max(-end, Math.min(end, trees[i + 2] * UNIT));
      visit(cellAt(x, z), x, z, trees[i + 1] * UNIT);
    }
  }

  /** Calls visit for every lamp post and tree within reach. Only the car runs into them: they are too thin to block the view. */
  poles: PostFinder = (x, z, reach, visit) => {
    this.posts?.(x, z, reach, visit);
    for (let cx = Math.floor((x - reach) / CELL); cx <= Math.floor((x + reach) / CELL); cx++) for (let cz = Math.floor((z - reach) / CELL); cz <= Math.floor((z + reach) / CELL); cz++) {
      const list = this.trunks.get(cellAt(cx * CELL, cz * CELL));
      if (list) for (let i = 0; i < list.length; i += 3) if (Math.abs(list[i] - x) <= reach && Math.abs(list[i + 1] - z) <= reach) visit(list[i], list[i + 1], list[i + 2], list[i + 2] + TRUNK);
    }
  };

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
    const long = Math.hypot(dx, dz), pieces = Math.max(1, Math.round(long / PIECE)), half = long / pieces / 2;
    // A long line goes piece by piece, so that it need not look at every house around it, and stops at the first hit
    for (let i = 0; i < pieces && best > i / pieces; i++) this.near(ax + (dx * (i + 0.5)) / pieces, az + (dz * (i + 0.5)) / pieces, half, (x0, z0, x1, z1, bottom, top) => {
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
