/**
 * How busy every part of the city is, and when. The file is made by tools/busy.ts from OpenStreetMap: cafés and restaurants,
 * faculties, schools and hospitals, and stations and bus stops with the number of their lines.
 */
import { along, type Track } from '../city/day.ts';
import { LANDMARKS, PLACES, position, type LandmarkId } from '../places.ts';

/** Places that people go out to, where they come to study or work, and where they get on and off. */
export const SORTS = ['out', 'day', 'travel'] as const;
/** How much of its full life each of them has at an hour. Only cafés stay busy after dinner. */
const HOURS: Record<(typeof SORTS)[number], Track> = {
  out: [[2, 0.4], [4, 0.08], [7, 0.15], [10, 0.5], [12.5, 1], [15, 0.75], [18.5, 1], [22.5, 0.9]],
  day: [[5, 0], [7, 0.4], [8.5, 1], [18, 1], [20, 0.3], [23, 0.04]],
  travel: [[5.5, 0.05], [7.5, 1], [10, 0.7], [16, 0.75], [18, 1], [20, 0.6], [23, 0.2]],
};

export class Bustle {
  private wide: number; private high: number; private cell: number; private x0: number; private z0: number;
  private data: Uint8Array;

  constructor(buffer: ArrayBuffer) {
    [this.wide, this.high, this.cell, this.x0, this.z0] = new Int32Array(buffer, 0, 5);
    this.data = new Uint8Array(buffer, 20);
  }

  /** One of the SORTS at a place, 0 to 1. */
  of(sort: number, x: number, z: number): number {
    const { wide, high, data } = this, u = Math.max(0, Math.min(wide - 1.001, (x - this.x0) / this.cell)), v = Math.max(0, Math.min(high - 1.001, (z - this.z0) / this.cell)), i = Math.floor(u), k = Math.floor(v), a = u - i, b = v - k;
    const at = (p: number, q: number) => data[((k + q) * wide + i + p) * SORTS.length + sort];
    return ((at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b) / 255;
  }

  /** How busy a place is at an hour, 0 to 1. */
  at(x: number, z: number, hour: number): number {
    let quiet = 1;
    SORTS.forEach((s, i) => (quiet *= 1 - this.of(i, x, z) * along(HOURS[s], hour)));
    return 1 - quiet;
  }
}

/** Landmarks that few people come to see. */
const CALM = new Set<string>(['quartel', 'justice', 'burgo', 'planetarium', 'harmonia', 'military'] satisfies LandmarkId[]);
/** The sights, where more people are around at any time of the day. */
export const sights = (origin: [number, number]) => [...PLACES, ...LANDMARKS].map((p) => ({ ...position(p, origin), many: CALM.has(p.id) ? 0.25 : 1 }));
