/**
 * Cars parked along the kerb, half on the pavement as in most of the city. The same places are taken every time, because
 * they follow from the numbers of the streets. Junctions, driveways, lamps, pedestrian crossings and doors at the depot stay free.
 */
import type { Surface } from '../car/physics.ts';
import type { Crossings } from '../city/crossings.ts';
import type { Limit } from '../city/limit.ts';
import type { WallMap } from '../city/walls.ts';
import type { Lanes } from './lanes.ts';
import { KINDS, PAINTS, type Body } from './traffic.ts';

export interface ParkedCar extends Body { slope: number; kind: number; paint: number }

/** Trams need this much room beside the middle of a track. */
const RAILS = 1.6;
/** Metres between a car and the stripes of a crossing. */
const STRIPES = 2;
const PLACE = 5.7, FULL = [0.35, 0.5, 0.65, 0.8];
/** What sort of cars they are: KINDS in traffic.ts. */
const MIX = [0, 0, 1, 0, 1, 2, 0, 1];
/** In a car park only the cars on the floors around the player are there, in metres of height, and only from nearby. */
const FLOORS = 5, NEARBY = 110;

/** A number from 0 to 1 that is always the same for the same place. */
function chance(a: number, b: number, c: number) {
  let h = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b) ^ Math.imul(c + 3, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export class Parked {
  /** The ones around the player. */
  cars: ParkedCar[] = [];
  most = 200;
  reach = 200;
  private lanes: Lanes;
  private surface: Surface;
  private walls: WallMap;
  private limit: Limit;
  private keep: { x: number; z: number }[];
  private crossings?: Crossings;
  private streets = new Map<number, ParkedCar[]>();
  private at = { x: Infinity, z: 0, again: 0 };
  private inside: ParkedCar[];

  /** keep: places where nobody may park. inside: the cars in the car park, as x, y, z and direction. */
  constructor(lanes: Lanes, surface: Surface, walls: WallMap, limit: Limit, keep: { x: number; z: number }[], crossings?: Crossings, inside: [number, number, number, number][] = []) {
    this.lanes = lanes; this.surface = surface; this.walls = walls; this.limit = limit; this.keep = keep; this.crossings = crossings;
    this.inside = inside.map(([x, y, z, yaw], i) => { const kind = MIX[Math.floor(chance(i, 1, 2) * 8)], { long, wide } = KINDS[kind]; return { x, y, z, yaw, vx: 0, vz: 0, long, wide, kind, paint: Math.floor(chance(i, 3, 4) * PAINTS), slope: 0 }; });
  }

  /** The cars along one piece of road. Nobody parks where the street is closed. */
  street(e: number): ParkedCar[] {
    if (this.lanes.roads.closed.has(e)) return [];
    const known = this.streets.get(e);
    if (known) return known;
    const { lanes } = this, r = lanes.roads, n = r.nodes, rows = lanes.rows(e), out: ParkedCar[] = [], a = r.edges[e * 2], b = r.edges[e * 2 + 1], x = n[a * 3], z = n[a * 3 + 1], long = lanes.length(e * 2);
    if ((rows[0] || rows[1]) && !n[a * 3 + 2] && !n[b * 3 + 2] && !r.covered[e]) {
      const dx = (n[b * 3] - x) / long, dz = (n[b * 3 + 1] - z) / long, first = this.corner(e, a), last = long - this.corner(e, b), places = Math.floor((last - first) / PLACE);
      if (!this.walls.has(x, z) || !this.walls.has(n[b * 3], n[b * 3 + 1])) return out; // try again when the houses are there
      for (const side of [-1, 1]) {
        const kerb = rows[side < 0 ? 0 : 1];
        if (!kerb) continue;
        for (let i = 0; i < places; i++) {
          if (chance(e, i, side) > FULL[r.crowded(e)]) continue;
          const kind = MIX[Math.floor(chance(e, i, side + 5) * 8)], { long: half, wide } = KINDS[kind], s = first + ((last - first) * (i + 0.5)) / places + (chance(e, i, side + 9) - 0.5) * 0.7, off = (kerb - wide) * side;
          const px = x + dx * s - dz * off, pz = z + dz * s + dx * off, along = r.oneWay(e) ? 1 : side, fx = dx * along, fz = dz * along;
          const y = this.surface.surface(px, pz, r.y[a] + ((r.y[b] - r.y[a]) * s) / long + 1);
          const car: ParkedCar = { x: px, y, z: pz, yaw: Math.atan2(-fx, -fz), vx: 0, vz: 0, long: half, wide, kind, paint: Math.floor(chance(e, i, side + 13) * PAINTS), slope: (this.surface.surface(px + fx * 1.3, pz + fz * 1.3, y + 1) - this.surface.surface(px - fx * 1.3, pz - fz * 1.3, y + 1)) / 2.6 };
          if (Math.abs(car.slope) < 0.4 && this.fits(car, e, fx, fz)) out.push(car);
        }
      }
    }
    this.streets.set(e, out);
    return out;
  }

  /** Metres at the end of a street that stay free. */
  private corner(e: number, node: number): number {
    const r = this.lanes.roads, n = r.nodes, c = r.other(e, node) * 3, x = n[c] - n[node * 3], z = n[c + 1] - n[node * 3 + 1], l = Math.hypot(x, z) || 1, arms = r.at(node);
    if (arms.length < 2) return 3;
    if (arms.length === 2) { // on the inside of a bend there is less room
      const d = r.other(arms[0] === e ? arms[1] : arms[0], node) * 3, ex = n[d] - n[node * 3], ez = n[d + 1] - n[node * 3 + 1], m = Math.hypot(ex, ez) || 1, sin = Math.abs(x * ez - z * ex) / l / m, cos = -(x * ex + z * ez) / l / m;
      if (cos > 0.5) return sin < 0.02 ? 0 : (r.full[e] / 10) * (sin / (1 + cos)) + 0.3;
    }
    let most = 0;
    for (const o of arms) {
      if (o === e) continue;
      const d = r.other(o, node) * 3, ex = n[d] - n[node * 3], ez = n[d + 1] - n[node * 3 + 1], sin = Math.abs(x * ez - z * ex) / l / (Math.hypot(ex, ez) || 1);
      if (sin > 0.25) most = Math.max(most, (r.half[o] / 10) / sin + (r.kinds[o] ? 5 : 1.2));
      else if (arms.length > 2) most = Math.max(most, 5);
    }
    return Math.min(16, most);
  }

  private fits(c: ParkedCar, e: number, fx: number, fz: number): boolean {
    const r = this.lanes.roads, n = r.nodes;
    if (this.limit.distance(c.x, c.z) < 10 || !this.limit.inside(c.x, c.z)) return false;
    if (this.keep.some((k) => Math.hypot(k.x - c.x, k.z - c.z) < 25)) return false;
    if (this.crossings?.at(c.x, c.z, c.long + STRIPES, 2)) return false;
    let post = false;
    this.walls.poles?.(c.x, c.z, 4, (x, z) => { if (Math.abs((x - c.x) * fx + (z - c.z) * fz) < c.long + 0.25 && Math.abs((x - c.x) * fz - (z - c.z) * fx) < c.wide + 0.25) post = true; });
    if (post) return false;
    for (const d of [-1.3, 0, 1.3]) {
      const x = c.x + fx * d, z = c.z + fz * d;
      let free = true;
      this.walls.near(x, z, 1.2, (x0, z0, x1, z1, bottom, top) => {
        if (top < c.y + 0.1 || bottom > c.y + 2) return;
        const ex = x1 - x0, ez = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez || 1)));
        if (Math.hypot(x - x0 - ex * t, z - z0 - ez * t) < c.wide + 0.05) free = false;
      });
      if (!free || (r.tracks && r.tracks.distance(x, z, c.y) < c.wide + RAILS)) return false;
      // not on another street
      for (const o of r.within(x - 9, z - 9, x + 9, z + 9)) {
        if (o === e) continue;
        const a = r.edges[o * 2] * 3, b = r.edges[o * 2 + 1] * 3, ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], l = Math.hypot(ex, ez) || 1, t = Math.max(0, Math.min(1, ((x - n[a]) * ex + (z - n[a + 1]) * ez) / (l * l)));
        const away = Math.hypot(x - n[a] - ex * t, z - n[a + 1] - ez * t), same = Math.abs(ex * fx + ez * fz) > 0.9 * l;
        if (away < r.half[o] / 10 + (same ? -1.5 : 1)) return false;
        // two streets side by side: only one of them parks its cars on the strip between them
        if (same && o < e && t > 0 && t < 1 && away < r.half[o] / 10 + c.wide + 0.1 && a !== r.edges[e * 2] * 3 && a !== r.edges[e * 2 + 1] * 3 && b !== r.edges[e * 2] * 3 && b !== r.edges[e * 2 + 1] * 3 && this.lanes.rows(o).some((v) => v > 0)) return false;
      }
    }
    return true;
  }

  /** Other streets are closed now. */
  forget() { this.at.x = Infinity; }

  /** Finds the cars around the player again, once they have moved on a little. */
  update(x: number, z: number, tiles: number, y = -Infinity) {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 12 && this.at.again === tiles) return;
    this.at = { x, z, again: tiles };
    const near: [number, ParkedCar][] = [], { reach } = this;
    for (const e of this.lanes.roads.within(x - reach, z - reach, x + reach, z + reach)) for (const c of this.street(e)) { const d = Math.hypot(c.x - x, c.z - z); if (d < reach) near.push([d, c]); }
    for (const c of this.inside) { const d = Math.hypot(c.x - x, c.z - z); if (d < NEARBY && Math.abs(c.y - y) < FLOORS) near.push([d, c]); }
    this.cars = near.sort((a, b) => a[0] - b[0]).slice(0, this.most).map(([, c]) => c);
  }
}
