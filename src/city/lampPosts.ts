/** Where street lamps stand: along the pavements, on alternate sides, and never on or between the lanes of a road. */
import { MAKES, type Breakable } from './breakable.ts';
import type { Roads } from './roads.ts';
import type { Terrain } from './terrain.ts';
import type { PostFinder, WallMap } from './walls.ts';

/** dx, dz points from the lamp to its road. behind: a wall this close behind it carries the lamp. */
export interface Lamp extends Breakable { behind: number; onWall: boolean; checked: boolean; gone?: boolean }

export const SIZE = 500;
/** Height of a post in metres. */
export const POST = MAKES.lamp.tall;
const APART = 26, KERB = 0.45, CLEAR = 1.6;
/** Metres from the middle of a track, so that trams get past. */
const RAILS = 1.9;
/** Lamps belong to the square of their road, and can stand this far outside it: more than half the widest road. */
const OUTSIDE = 10;
/** Between two roads that run side by side, such as the two directions of an avenue, there are no lamps unless there is more room than this. */
const STRIP = 14, BESIDE_LANE = 3.5;
/** Streets with less asphalt than this on each side of the middle keep their pavements free: lamps hang on the houses, up to this far behind the kerb. */
const NARROW = 2.9, BEHIND = [0.5, 1.9], ROOM = 3.2;
const CLASSES = new Set(['residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk']);

export class LampPosts {
  private tiles = new Map<string, Lamp[]>();
  private roads: Roads;
  private terrain: Terrain;
  private walls: WallMap;
  private classes: string[];

  constructor(roads: Roads, terrain: Terrain, walls: WallMap, classes: string[]) {
    this.roads = roads; this.terrain = terrain; this.walls = walls; this.classes = classes;
  }

  /** The lamps of a square of the city. */
  tile(ix: number, iz: number): Lamp[] {
    const id = `${ix}_${iz}`, known = this.tiles.get(id);
    if (known) return known;
    const { roads: r, terrain } = this, n = r.nodes, out: Lamp[] = [];
    const edges = r.within(ix * SIZE, iz * SIZE, (ix + 1) * SIZE - 0.01, (iz + 1) * SIZE - 0.01).sort((a, b) => r.kinds[b] - r.kinds[a] || a - b);
    for (const e of edges) {
      if (r.covered[e] || !CLASSES.has(this.classes[r.kinds[e]])) continue;
      const a = r.edges[e * 2] * 3, b = r.edges[e * 2 + 1] * 3, ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], long = Math.hypot(ex, ez);
      if (long < 0.5 || Math.min(n[a + 2], n[b + 2]) < -0.5) continue;
      const dx = ex / long, dz = ez / long, off = r.half[e] / 10 + KERB;
      for (let s = Math.min(4, long / 2); s < long; s += 5) {
        const mx = n[a] + dx * s, mz = n[a + 1] + dz * s;
        if (Math.floor(mx / SIZE) !== ix || Math.floor(mz / SIZE) !== iz) continue;
        if (out.some((l) => Math.hypot(l.x - mx, l.z - mz) < APART)) continue;
        for (const side of out.length % 2 ? [1, -1] : [-1, 1]) {
          const x = mx - dz * side * off, z = mz + dx * side * off;
          if (!this.free(x, z, e, dx, dz) || this.between(x, z, e, -dz * side, dx * side)) continue;
          const raised = n[a + 2] || n[b + 2], y = raised ? r.y[a / 3] + ((r.y[b / 3] - r.y[a / 3]) * s) / long : terrain.at(x, z);
          out.push({ make: 'lamp', down: false, x, y, z, dx: dz * side, dz: -dx * side, behind: BEHIND[r.half[e] / 10 < NARROW ? 1 : 0], onWall: false, checked: false });
          break;
        }
      }
    }
    this.tiles.set(id, out);
    return out;
  }

  /** The posts near a point, for the car to run into. Lamps on walls are in nobody's way. */
  near: PostFinder = (x, z, reach, visit) => {
    const far = reach + OUTSIDE;
    for (let ix = Math.floor((x - far) / SIZE); ix <= Math.floor((x + far) / SIZE); ix++) {
      for (let iz = Math.floor((z - far) / SIZE); iz <= Math.floor((z + far) / SIZE); iz++) {
        for (const l of this.tile(ix, iz)) {
          if (Math.abs(l.x - x) > reach || Math.abs(l.z - z) > reach) continue;
          this.check(l);
          if (!l.onWall && !l.gone && !l.down) visit(l.x, l.z, l.y, l.y + POST, l);
        }
      }
    }
  };

  /** Whether a point beside edge e, which runs along dx, dz, keeps clear of all other roads. Those of the next squares count too. */
  private free(x: number, z: number, e: number, dx: number, dz: number): boolean {
    const r = this.roads, n = r.nodes, a = r.edges[e * 2] * 3;
    if (r.tracks && r.tracks.distance(x, z) < RAILS) return false;
    return r.within(x - 12, z - 12, x + 12, z + 12).every((o) => {
      if (o === e || r.covered[o]) return true;
      const p = r.edges[o * 2] * 3, q = r.edges[o * 2 + 1] * 3, ux = n[q] - n[p], uz = n[q + 1] - n[p + 1], l = Math.hypot(ux, uz) || 1;
      const t = Math.max(0, Math.min(1, ((x - n[p]) * ux + (z - n[p + 1]) * uz) / (l * l)));
      // the next piece of the same road
      const same = Math.abs(ux * dx + uz * dz) > 0.9 * l && Math.abs((n[p] - n[a]) * dz - (n[p + 1] - n[a + 1]) * dx) < 2.5 && Math.abs((n[q] - n[a]) * dz - (n[q + 1] - n[a + 1]) * dx) < 2.5;
      return Math.hypot(x - n[p] - ux * t, z - n[p + 1] - uz * t) > r.half[o] / 10 + (same ? 0.3 : CLEAR);
    });
  }

  /** Whether another road runs along the back of a lamp beside edge e. bx, bz points away from its own road. */
  private between(x: number, z: number, e: number, bx: number, bz: number): boolean {
    const r = this.roads, n = r.nodes, reach = STRIP + 8;
    return r.within(x - reach, z - reach, x + reach, z + reach).some((o) => {
      if (o === e || r.covered[o]) return false;
      const p = r.edges[o * 2] * 3, q = r.edges[o * 2 + 1] * 3, ux = n[q] - n[p], uz = n[q + 1] - n[p + 1], l = Math.hypot(ux, uz) || 1;
      if (Math.abs(ux * bx + uz * bz) > 0.5 * l) return false; // it goes another way
      const det = bz * ux - bx * uz, px = n[p] - x, pz = n[p + 1] - z, away = (pz * ux - px * uz) / det, s = (pz * bx - px * bz) / det;
      return away > 0 && away < (this.classes[r.kinds[o]] === 'service' ? BESIDE_LANE : STRIP) + r.half[o] / 10 && s >= -0.05 && s <= 1.05;
    });
  }

  /** Where a building stands in the way, the lamp hangs on its wall. Where there is none and a post would leave too little of the street, there is no lamp. */
  check(l: Lamp) {
    if (l.checked || !this.walls.has(l.x, l.z)) return;
    l.checked = true;
    const back = 5, t = this.walls.firstHit(l.x + l.dx * back, l.z + l.dz * back, l.x - l.dx * l.behind, l.z - l.dz * l.behind, l.y + 3.5);
    if (t < 1) {
      const d = back - t * (back + l.behind) - 0.02;
      l.x += l.dx * d; l.z += l.dz * d;
      l.onWall = true;
    } else if (l.behind > BEHIND[0] && this.walls.firstHit(l.x, l.z, l.x + l.dx * ROOM, l.z + l.dz * ROOM, l.y + 0.8) < 1) l.gone = true;
  }
}
