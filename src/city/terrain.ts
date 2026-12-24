import { Color, BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute } from 'three';
import type { Water } from './roads.ts';
import { POND, UNIT, WATER, type Manifest, type TileData } from './tileFormat.ts';

/** Linear colours of bare ground and water, as in materials.ts and tools/export_map.py. */
const BARE = new Color(0xb09c80), WET = new Color(0x3f7f96);
/** The ground carries on level this far beyond the map. */
const BEYOND = 6000;

/**
 * Height of the ground. Between grid points it is made of flat triangles, split from the north-west
 * to the south-east corner of every square, exactly as in tools/terrain.py.
 */
export class Terrain {
  readonly heights: Int16Array;
  readonly grid: number;
  private cols: number;
  private rows: number;
  private x0: number;
  private z0: number;
  private perTile: number;
  private farStep: number;
  private indexes = new Map<number, BufferAttribute>();
  private water: Water;

  constructor(buffer: ArrayBuffer, manifest: Manifest, water: Water) {
    this.water = water;
    const [x0, z0, x1, z1] = manifest.bounds;
    this.heights = new Int16Array(buffer);
    this.grid = manifest.terrainGrid;
    this.farStep = manifest.terrainFar;
    this.cols = Math.round((x1 - x0) / this.grid) + 1;
    this.rows = Math.round((z1 - z0) / this.grid) + 1;
    this.x0 = x0;
    this.z0 = z0;
    this.perTile = Math.round(manifest.tileSize / this.grid);
    if (this.heights.length !== this.cols * this.rows) throw new Error('terrain.bin does not match the manifest');
  }

  at(x: number, z: number): number {
    const u = Math.max(0, Math.min(this.cols - 1.001, (x - this.x0) / this.grid)), v = Math.max(0, Math.min(this.rows - 1.001, (z - this.z0) / this.grid));
    const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, h = this.heights, k = j * this.cols + i;
    const a = h[k], d = h[k + this.cols + 1];
    return UNIT * (s > t ? a + s * (h[k + 1] - a) + t * (d - h[k + 1]) : a + t * (h[k + this.cols] - a) + s * (d - h[k + this.cols]));
  }

  /** Whether a grid point is in the water. */
  private wet(c: number, r: number): boolean {
    return this.water.at(this.x0 + Math.min(c * this.grid, (this.cols - 1) * this.grid - 0.1), this.z0 + Math.min(r * this.grid, (this.rows - 1) * this.grid - 0.1));
  }

  /** Height of a grid point in distant ground, which has no room for quays: it slopes down to the water. */
  private rough(c: number, r: number): number {
    const h = this.heights[r * this.cols + c];
    return h * UNIT < POND && this.wet(c, r) ? WATER / UNIT : h;
  }

  /** Slope at a grid point, measured over some grid steps and packed as in tools/terrain.py. */
  private leaning(c: number, r: number, s: number): number {
    const h = (i: number, j: number) => {
      i = Math.max(0, Math.min(this.cols - 1, i)); j = Math.max(0, Math.min(this.rows - 1, j));
      return s > 1 ? this.rough(i, j) : this.heights[j * this.cols + i];
    };
    const pack = (d: number) => Math.max(-127, Math.min(127, Math.round((d * UNIT * 200) / (2 * s * this.grid))));
    return pack(h(c + s, r) - h(c - s, r)) * 256 + pack(h(c, r + s) - h(c, r - s));
  }

  /** Ground of one tile, in the units and position used by the other tile meshes. far: with fewer points,
   *  and without the openings for tunnel ramps. */
  tile(ix: number, iz: number, size: number, far: boolean, { cut, rim }: Pick<TileData, 'cut' | 'rim'>): BufferGeometry {
    const s = far ? this.farStep : 1, n = this.perTile / s, points = (n + 1) * (n + 1), open = !far && cut.length > 0;
    const p = new Int16Array(points * 4 + (open ? rim.length : 0)), step = (this.grid * s) / UNIT;
    const c = Math.round((ix * size - this.x0) / this.grid), r = Math.round((iz * size - this.z0) / this.grid);
    for (let j = 0, o = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++, o += 4) {
        p[o] = (i - n / 2) * step;
        p[o + 1] = far ? this.rough(c + i * s, r + j * s) : this.heights[(r + j * s) * this.cols + c + i * s];
        p[o + 2] = (j - n / 2) * step;
        p[o + 3] = this.leaning(c + i * s, r + j * s, s);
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

  /** Rough ground and sea of the whole map and its surroundings, seen where no tile is loaded. */
  far(): BufferGeometry {
    const nx = (this.cols - 1) / this.farStep, nz = (this.rows - 1) / this.farStep, p: number[] = [], colour: number[] = [];
    for (let j = -1; j <= nz + 1; j++) {
      for (let i = -1; i <= nx + 1; i++) {
        const c = Math.max(0, Math.min(nx, i)) * this.farStep, r = Math.max(0, Math.min(nz, j)) * this.farStep;
        p.push(this.x0 + c * this.grid + (i < 0 ? -BEYOND : i > nx ? BEYOND : 0), this.rough(c, r) * UNIT,
          this.z0 + r * this.grid + (j < 0 ? -BEYOND : j > nz ? BEYOND : 0));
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
