import { Color } from 'three';
import type { Roads, Water } from './roads.ts';
import type { Terrain } from './terrain.ts';
import { EARTH as EARTHY, UNIT, VERGE, WATER, isLandmark, isMarking, type TileData } from './tileFormat.ts';

/** Surfaces that lean less than this can be driven on, others are walls. Also in tools/export_map.py. */
export const LEVEL = 0.35;
/** Triangles are looked up in squares of this size, in the units of the tile. */
const CELL = 4 / UNIT;
/** Triangles belong to the tile of their middle, and can reach this far into the next one. */
const MARGIN = 16;
/** Cracks up to about this wide between triangles do not matter. */
const CRACK = 0.02 / UNIT;

/** soft: the colour of the triangles that are grass or earth behind a kerb, by where they begin in corners. */
interface Drawn { corners: Int16Array; start: Uint32Array; items: Uint32Array; gone: Uint8Array; soft: Map<number, Color> }
type Shape = Pick<TileData, 'structures' | 'rim' | 'cut'>;
interface Tile { shape: Shape; paint: TileData['ground']; sorted?: Drawn }

/** Bare land, and the colours of tracks, sand and playgrounds. Everything else that is soft is some kind of green. From tools/export_map.py and greenery.py. */
const BARE = new Color(0xb09c80), EARTH = new Set([0xa08f70, 0xdccba2, 0xc9a36a].map((c) => { const { r, g, b } = new Color(c); return [r, g, b].map((v) => Math.round(v * 255)).join(); }));

/** Whether a colour of the painted ground is grass, earth or sand, and not asphalt or stone. */
export const isSoft = (red: number, green: number, blue: number) => blue < green * 0.46 || EARTH.has([red, green, blue].join());

/**
 * The surface you see is the surface you drive on: heights come from the drawn triangles of roads, ramps,
 * tunnels and land in the tiles that are loaded.
 */
export class Ground {
  private tiles = new Map<string, Tile>();
  private size: number;
  private squares: number;
  private side: number;
  private terrain: Terrain;
  private water: Water;
  private roads: Roads;

  constructor(tileSize: number, terrain: Terrain, water: Water, roads: Roads) {
    this.size = tileSize;
    this.squares = Math.round(tileSize / terrain.grid);
    this.side = Math.ceil((tileSize + 2 * MARGIN) / UNIT / CELL);
    this.terrain = terrain;
    this.water = water;
    this.roads = roads;
  }

  add(key: string, { structures, rim, cut, ground }: TileData) { this.tiles.set(key, { shape: { structures, rim, cut }, paint: ground }); }
  remove(key: string) { this.tiles.delete(key); }

  /** Height of the highest surface under a point, looking down from height y. */
  surface(x: number, z: number, y: number): number {
    let h = this.drawn(x, z, y);
    if (h > -Infinity) return h;
    if (this.water.at(x, z)) return WATER;
    for (const [dx, dz] of [[0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]]) h = Math.max(h, this.drawn(x + dx, z + dz, y));
    return h > -Infinity ? h : this.roads.surface(x, z, y);
  }

  /** The same, but -Infinity where nothing is drawn. */
  drawn(x: number, z: number, y: number): number {
    const { size } = this, ix = Math.floor(x / size), iz = Math.floor(z / size), u = x - ix * size, v = z - iz * size;
    let best = this.built(x, z, y);
    const land = this.terrain.at(x, z);
    if (land > best && land <= y) {
      const { grid } = this.terrain, c = Math.floor(u / grid), r = Math.floor(v / grid), gone = this.tiles.get(`${ix}_${iz}`)?.sorted?.gone;
      if (!gone?.[(r * this.squares + c) * 2 + (u - c * grid > v - r * grid ? 0 : 1)]) best = land;
    }
    return best;
  }

  /** Visits the tiles whose triangles can reach a point, until one says true. u, v: where the point is in the tile. */
  private around(x: number, z: number, visit: (tile: Tile, u: number, v: number) => boolean | void) {
    const { size } = this, ix = Math.floor(x / size), iz = Math.floor(z / size), u = x - ix * size, v = z - iz * size;
    for (let i = u < MARGIN ? -1 : 0; i <= (u > size - MARGIN ? 1 : 0); i++) {
      for (let j = v < MARGIN ? -1 : 0; j <= (v > size - MARGIN ? 1 : 0); j++) {
        const tile = this.tiles.get(`${ix + i}_${iz + j}`);
        if (tile && visit(tile, (u - (i + 0.5) * size) / UNIT, (v - (j + 0.5) * size) / UNIT)) return;
      }
    }
  }

  /** The same for raised roads, ramps and tunnels only. */
  built(x: number, z: number, y: number): number {
    let best = -Infinity;
    this.around(x, z, (tile, u, v) => { best = Math.max(best, highest((tile.sorted ??= this.sort(tile.shape)), this.side, u, v, y / UNIT) * UNIT); });
    return best;
  }

  /** The colour of the ground below a wheel at height y if it is grass, earth or sand, or null on asphalt, stone and concrete. */
  soft(x: number, z: number, y: number): Color | null {
    const land = this.terrain.at(x, z);
    // in a tunnel, or on a road that is not painted on the ground
    if (land > y + 1 || this.water.at(x, z)) return null;
    let road = -Infinity, found: Color | null = null;
    this.around(x, z, (tile, u, v) => { const sorted = (tile.sorted ??= this.sort(tile.shape)), h = highest(sorted, this.side, u, v, (y + 0.5) / UNIT) * UNIT; if (h > road) { road = h; found = sorted.soft.get(top) ?? null; } });
    if (road > land - 0.1) return found;
    found = BARE;
    this.around(x, z, ({ paint: { position: p, color, index } }, u, v) => { for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 4, b = index[i + 1] * 4, c = index[i + 2] * 4, ax = p[a] - u, bx = p[b] - u, cx = p[c] - u;
      if ((ax > 0 && bx > 0 && cx > 0) || (ax < 0 && bx < 0 && cx < 0)) continue;
      const az = p[a + 2] - v, bz = p[b + 2] - v, cz = p[c + 2] - v, k = ax * bz - bx * az, l = bx * cz - cx * bz, m = cx * az - ax * cz;
      if (!((k >= 0 && l >= 0 && m >= 0) || (k <= 0 && l <= 0 && m <= 0)) || !(k || l || m)) continue;
      // the first one is on top: see groundMaterial
      const [red, green, blue] = color.subarray(a, a + 3);
      found = isSoft(red, green, blue) ? new Color(red / 255, green / 255, blue / 255) : null;
      return true;
    } });
    return found;
  }

  /** Sorts the level triangles of a tile into squares. */
  private sort({ structures: { position: p, color, index }, rim, cut }: Shape): Drawn {
    const { side } = this, corners: number[] = [], soft = new Map<number, Color>(), half = this.size / 2 / UNIT + MARGIN / UNIT;
    const take = (q: Int16Array, a: number, b: number, c: number) => {
      const ux = q[b] - q[a], uy = q[b + 1] - q[a + 1], uz = q[b + 2] - q[a + 2], vx = q[c] - q[a], vy = q[c + 1] - q[a + 1], vz = q[c + 2] - q[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (Math.abs(ny) < 4 || Math.abs(ny) < LEVEL * Math.hypot(nx, ny, nz)) return;
      if (ny > 0) corners.push(q[a], q[a + 1], q[a + 2], q[b], q[b + 1], q[b + 2], q[c], q[c + 1], q[c + 2]);
      else corners.push(q[a], q[a + 1], q[a + 2], q[c], q[c + 1], q[c + 2], q[b], q[b + 1], q[b + 2]);
    };
    for (let i = 0; i < index.length; i += 3) {
      const code = color[index[i] * 4 + 3];
      if (isMarking(code) || isLandmark(code)) continue;
      const before = corners.length, c = index[i] * 4;
      take(p, c, index[i + 1] * 4, index[i + 2] * 4);
      if ((code === VERGE || code === EARTHY) && corners.length > before) soft.set(before, new Color(color[c] / 255, color[c + 1] / 255, color[c + 2] / 255));
    }
    for (let i = 0; i < rim.length; i += 12) take(rim, i, i + 4, i + 8);
    const cell = (v: number) => Math.max(0, Math.min(side - 1, Math.floor((v + half) / CELL)));
    const each = (visit: (cell: number, triangle: number) => void) => {
      for (let t = 0; t < corners.length; t += 9) {
        const x0 = cell(Math.min(corners[t], corners[t + 3], corners[t + 6]) - CRACK), x1 = cell(Math.max(corners[t], corners[t + 3], corners[t + 6]) + CRACK);
        const z0 = cell(Math.min(corners[t + 2], corners[t + 5], corners[t + 8]) - CRACK), z1 = cell(Math.max(corners[t + 2], corners[t + 5], corners[t + 8]) + CRACK);
        for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) visit(j * side + i, t);
      }
    };
    const start = new Uint32Array(side * side + 1);
    each((c) => { start[c + 1]++; });
    for (let c = 0; c < side * side; c++) start[c + 1] += start[c];
    const items = new Uint32Array(start[side * side]), fill = start.slice();
    each((c, t) => { items[fill[c]++] = t; });
    const gone = new Uint8Array(this.squares * this.squares * 2);
    for (const t of cut) gone[t] = 1;
    return { corners: Int16Array.from(corners), start, items, gone, soft };
  }
}

/** Which triangle the last call of highest found. */
let top = -1;
/** Height of the highest triangle at a point that is not above y, all in the units and position of the tile. */
function highest({ corners: c, start, items }: Drawn, side: number, x: number, z: number, y: number): number {
  const half = (side * CELL) / 2, cell = Math.floor((z + half) / CELL) * side + Math.floor((x + half) / CELL);
  let best = -Infinity;
  for (let k = start[cell]; k < start[cell + 1]; k++) {
    const t = items[k];
    const ax = c[t], az = c[t + 2], bx = c[t + 3], bz = c[t + 5], cx = c[t + 6], cz = c[t + 8];
    // twice the areas of the three triangles that the point makes with the edges
    const wc = (bz - az) * (x - ax) - (bx - ax) * (z - az), wa = (cz - bz) * (x - bx) - (cx - bx) * (z - bz), wb = (az - cz) * (x - cx) - (ax - cx) * (z - cz);
    if (wa < 0 && wa < -CRACK * Math.hypot(cx - bx, cz - bz)) continue;
    if (wb < 0 && wb < -CRACK * Math.hypot(ax - cx, az - cz)) continue;
    if (wc < 0 && wc < -CRACK * Math.hypot(bx - ax, bz - az)) continue;
    // a very thin triangle must not go on past its tip
    if (x < Math.min(ax, bx, cx) - CRACK || x > Math.max(ax, bx, cx) + CRACK || z < Math.min(az, bz, cz) - CRACK || z > Math.max(az, bz, cz) + CRACK) continue;
    const ay = c[t + 1], by = c[t + 4], cy = c[t + 7];
    const h = Math.max(Math.min(ay, by, cy), Math.min(Math.max(ay, by, cy), (wa * ay + wb * by + wc * cy) / (wa + wb + wc)));
    if (h > best && h <= y) { best = h; top = t; }
  }
  return best;
}
