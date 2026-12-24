import { Color, BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute } from 'three';
import type { Water } from './roads.ts';
import { UNIT, type Manifest, type TileData } from './tileFormat.ts';

/** Linear colours of bare ground and water, as in materials.ts and tools/export_map.py. */
const BARE = new Color(0xb09c80), WET = new Color(0x3f7f96);
/** The ground carries on level this far beyond the map. */
const BEYOND = 6000;

/** Heights on a square grid, row by row from the north-west. */
interface Level { h: Int16Array; grid: number; cols: number; rows: number }

/**
 * Height of the ground. Between grid points it is made of flat triangles, split from the north-west
 * to the south-east corner of every square, exactly as in tools/terrain.py.
 */
export class Terrain {
  readonly heights: Int16Array;
  /** The ground for tiles in the distance, which has less detail. */
  private distant: Level;
  private near: Level;
  private steep: Set<string>;
  readonly grid: number;
  private cols: number;
  private rows: number;
  private x0: number;
  private z0: number;
  private farStep: number;
  private indexes = new Map<number, BufferAttribute>();
  private water: Water;

  constructor(buffer: ArrayBuffer, distant: ArrayBuffer, manifest: Manifest, water: Water) {
    this.water = water;
    const [x0, z0, x1, z1] = manifest.bounds;
    this.heights = new Int16Array(buffer);
    this.steep = new Set(manifest.rough.map(String));
    this.grid = manifest.terrainGrid;
    this.farStep = manifest.terrainFar;
    this.cols = Math.round((x1 - x0) / this.grid) + 1;
    this.rows = Math.round((z1 - z0) / this.grid) + 1;
    this.x0 = x0;
    this.z0 = z0;
    const level = (h: Int16Array, grid: number): Level => ({ h, grid, cols: Math.round((x1 - x0) / grid) + 1, rows: Math.round((z1 - z0) / grid) + 1 });
    this.near = level(this.heights, this.grid);
    this.distant = level(new Int16Array(distant), manifest.distantGrid);
    if ([this.near, this.distant].some((l) => l.h.length !== l.cols * l.rows)) throw new Error('terrain.bin or distant.bin does not match the manifest');
  }

  at(x: number, z: number): number {
    const u = Math.max(0, Math.min(this.cols - 1.001, (x - this.x0) / this.grid)), v = Math.max(0, Math.min(this.rows - 1.001, (z - this.z0) / this.grid));
    const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, h = this.heights, k = j * this.cols + i;
    const a = h[k], d = h[k + this.cols + 1];
    return UNIT * (s > t ? a + s * (h[k + 1] - a) + t * (d - h[k + 1]) : a + t * (h[k + this.cols] - a) + s * (d - h[k + this.cols]));
  }

  /** Whether a point of the distant ground is in the water. */
  private wet(c: number, r: number): boolean {
    const { grid, cols, rows } = this.distant;
    return this.water.at(this.x0 + Math.min(c * grid, (cols - 1) * grid - 0.1), this.z0 + Math.min(r * grid, (rows - 1) * grid - 0.1));
  }

  /** Slope at a grid point, measured over some grid steps and packed as in tools/terrain.py. */
  private leaning({ h, grid, cols, rows }: Level, c: number, r: number, s: number): number {
    const at = (i: number, j: number) => h[Math.max(0, Math.min(rows - 1, j)) * cols + Math.max(0, Math.min(cols - 1, i))];
    const pack = (d: number) => Math.max(-127, Math.min(127, Math.round((d * UNIT * 200) / (2 * s * grid))));
    return pack(at(c + s, r) - at(c - s, r)) * 256 + pack(at(c, r + s) - at(c, r - s));
  }

  /** Ground of one tile, in the units and position used by the other tile meshes. far: with fewer points,
   *  and without the openings for tunnel ramps. */
  tile(ix: number, iz: number, size: number, far: boolean, { cut, rim }: Pick<TileData, 'cut' | 'rim'>): BufferGeometry {
    const level = far ? this.distant : this.near, { h, grid, cols } = level;
    const reach = far ? this.farStep : 1, s = this.steep.has(`${ix},${iz}`) ? 1 : reach, n = Math.round(size / grid / s), points = (n + 1) * (n + 1), open = !far && cut.length > 0;
    const p = new Int16Array(points * 4 + (open ? rim.length : 0)), step = (grid * s) / UNIT;
    const c = Math.round((ix * size - this.x0) / grid), r = Math.round((iz * size - this.z0) / grid);
    for (let j = 0, o = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++, o += 4) {
        p[o] = (i - n / 2) * step;
        p[o + 1] = h[(r + j * s) * cols + c + i * s];
        p[o + 2] = (j - n / 2) * step;
        p[o + 3] = this.leaning(level, c + i * s, r + j * s, reach);
      }
    }
    if (!this.indexes.has(n)) this.indexes.set(n, new BufferAttribute(new Uint16Array(squares(n, n)), 1));
    const g = new BufferGeometry();
    setPoints(g, p, 'normal');
    if (open) {
      p.set(rim, points * 4);
      const gone = new Set(cut), index = squares(n, n).filter((_, i) => !gone.has(Math.floor(i / 3)));
      for (let i = 0; i < rim.length / 4; i++) index.push(points + i);
      g.setIndex(index);
    } else g.setIndex(this.indexes.get(n)!);
    return g;
  }

  /** Lowest ground within one step of the distant grid. */
  private lowest(c: number, r: number): number {
    const { h, cols, rows } = this.distant;
    let low = Infinity;
    for (let j = Math.max(0, r - this.farStep); j <= Math.min(rows - 1, r + this.farStep); j++) {
      for (let i = Math.max(0, c - this.farStep); i <= Math.min(cols - 1, c + this.farStep); i++) low = Math.min(low, h[j * cols + i]);
    }
    return low;
  }

  /** Rough ground and sea of the whole map and its surroundings, seen where no tile is loaded.
   *  It is nowhere higher than the real ground, or it would show above cliffs and river banks. */
  far(): BufferGeometry {
    const { grid, cols, rows } = this.distant, nx = (cols - 1) / this.farStep, nz = (rows - 1) / this.farStep, p: number[] = [], colour: number[] = [];
    for (let j = -1; j <= nz + 1; j++) {
      for (let i = -1; i <= nx + 1; i++) {
        const c = Math.max(0, Math.min(nx, i)) * this.farStep, r = Math.max(0, Math.min(nz, j)) * this.farStep;
        p.push(this.x0 + c * grid + (i < 0 ? -BEYOND : i > nx ? BEYOND : 0), this.lowest(c, r) * UNIT,
          this.z0 + r * grid + (j < 0 ? -BEYOND : j > nz ? BEYOND : 0));
        colour.push(...(this.wet(c, r) ? WET : BARE).toArray());
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(colour), 3));
    g.setIndex(squares(nx + 2, nz + 2));
    g.computeVertexNormals();
    return g;
  }
}

/** Splits groups of four numbers into the position and one extra number, without copying. */
export function setPoints(g: BufferGeometry, points: Int16Array, extra: string) {
  const all = new InterleavedBuffer(points, 4);
  g.setAttribute('position', new InterleavedBufferAttribute(all, 3, 0));
  g.setAttribute(extra, new InterleavedBufferAttribute(all, 1, 3));
}

function squares(nx: number, nz: number): number[] {
  const out: number[] = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      out.push(a, d, b, a, c, d);
    }
  }
  return out;
}
