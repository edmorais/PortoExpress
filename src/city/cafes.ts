/**
 * Café tables and vending carts, from cafes.json (tools/cafes.ts). They come in sets: a table with its chairs and
 * perhaps a parasol, or a cart. How they look is in furniture.ts, and who sits there in people/people.ts.
 */
import { MAKES, type Breakable, type Make } from './breakable.ts';
import type { PostFinder } from './walls.ts';

export const SETS = ['two', 'four', 'shade', 'chestnuts', 'ice', 'flowers'] as const;
export type SetKind = (typeof SETS)[number];
export const isCart = (kind: SetKind) => SETS.indexOf(kind) > 2;
/** Half the room that a set takes, with the people at it: to its sides, and to its front and back. */
export const HALF: Record<SetKind, [number, number]> = { two: [0.98, 0.42], four: [0.98, 0.98], shade: [0.98, 0.98], chestnuts: [0.85, 1.3], ice: [0.85, 1.3], flowers: [0.85, 1.3] };

/** A set as the file has it. dx, dz: where its front points. slope, bank: how the ground rises to its front and to its right. */
export interface Setting { kind: SetKind; tint: number; x: number; y: number; z: number; dx: number; dz: number; slope: number; bank: number }
/** Somewhere to sit, or to stand at a cart. on: what has to stand for that. luck: from 0 to 1, always the same: whoever comes sits down where it is low. */
export interface Seat { x: number; y: number; z: number; yaw: number; sits: boolean; sells: boolean; luck: number; on: Breakable[]; set: CafeSet; taken: boolean }
export interface CafeSet extends Setting { things: Breakable[]; seats: Seat[]; luck: number }
/** Nine whole numbers for each set: see pack. */
export interface CafeData { sets: number[] }

const EACH = 9, CELL = 50, CHAIR = 0.66;
export const pack = (s: Setting): number[] => [SETS.indexOf(s.kind), s.tint, s.x * 100, s.y * 100, s.z * 100, ((Math.atan2(s.dz, s.dx) * 180) / Math.PI + 360) % 360, s.slope * 1000, s.bank * 1000, 0].map(Math.round);
const key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
/** A number from 0 to 1 that is always the same for the same place. */
const luck = (x: number, z: number) => { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Metres from a set to the closest point of a line from a to b. 0: the line goes through it. */
export function gap(s: Setting, ax: number, az: number, bx = ax, bz = az): number {
  const [wide, deep] = HALF[s.kind], off = (t: number) => {
    const x = ax + (bx - ax) * t - s.x, z = az + (bz - az) * t - s.z;
    return Math.hypot(Math.max(0, Math.abs(z * s.dx - x * s.dz) - wide), Math.max(0, Math.abs(x * s.dx + z * s.dz) - deep));
  };
  let lo = 0, hi = 1; // the distance only falls and then rises along the line
  for (let i = 0; i < 24 && (ax !== bx || az !== bz); i++) { const p = lo + (hi - lo) / 3, q = hi - (hi - lo) / 3; if (off(p) <= off(q)) hi = q; else lo = p; }
  return Math.min(off(0), off(1), off((lo + hi) / 2));
}

export class Cafes {
  readonly all: CafeSet[] = [];
  private grid = new Map<number, CafeSet[]>();

  constructor({ sets: n }: CafeData) {
    for (let i = 0; i < n.length; i += EACH) {
      const a = (n[i + 5] * Math.PI) / 180, s: CafeSet = { kind: SETS[n[i]], tint: n[i + 1], x: n[i + 2] / 100, y: n[i + 3] / 100, z: n[i + 4] / 100, dx: Math.cos(a), dz: Math.sin(a), slope: n[i + 6] / 1000, bank: n[i + 7] / 1000, things: [], seats: [], luck: 0 };
      s.luck = luck(s.x, s.z);
      this.furnish(s);
      this.all.push(s);
      const k = key(s.x, s.z), l = this.grid.get(k);
      if (l) l.push(s); else this.grid.set(k, [s]);
    }
  }

  private furnish(s: CafeSet) {
    const { x, y, z, dx, dz } = s, base = Math.atan2(-dx, -dz);
    /** right and front: metres from the middle. turn: how much further to the left it looks than the set. */
    const at = (right: number, front: number, turn = 0) => ({ x: x - dz * right + dx * front, y: y + s.slope * front + s.bank * right, z: z + dx * right + dz * front, yaw: base + turn });
    const put = (make: Make, right: number, front: number, turn = 0) => { const { yaw, ...p } = at(right, front, turn), t: Breakable = { make, ...p, dx: -Math.sin(yaw), dz: -Math.cos(yaw), down: false }; s.things.push(t); return t; };
    const seat = (right: number, front: number, turn: number, on: Breakable[], sits = true, sells = false) => { const p = at(right, front, turn); s.seats.push({ ...p, sits, sells, on, set: s, luck: luck(p.z, p.x), taken: false }); };
    if (isCart(s.kind)) {
      const cart = put('cart', 0, 0);
      seat(0.1, -0.82, 0, [cart], false, true);
      seat(-0.3, 0.92, Math.PI, [cart], false); seat(0.42, 1.05, Math.PI - 0.35, [cart], false);
      return;
    }
    const table = put('table', 0, 0);
    if (s.kind === 'shade') put('parasol', 0, 0);
    for (const [right, front, turn] of s.kind === 'two' ? [[1, 0, 1], [-1, 0, -1]] : [[1, 0, 1], [-1, 0, -1], [0, 1, 2], [0, -1, 0]]) {
      // nobody puts chairs down quite straight
      const askew = (luck(x + right, z + front) - 0.5) * 0.5, chair = put('chair', right * CHAIR, front * CHAIR, (turn * Math.PI) / 2 + askew);
      seat(right * CHAIR, front * CHAIR, (turn * Math.PI) / 2 + askew, [table, chair]);
    }
  }

  within(x: number, z: number, reach: number): CafeSet[] {
    const out: CafeSet[] = [];
    for (let cx = Math.floor((x - reach) / CELL); cx <= Math.floor((x + reach) / CELL); cx++) for (let cz = Math.floor((z - reach) / CELL); cz <= Math.floor((z + reach) / CELL); cz++)
      for (const s of this.grid.get(cx * 65536 + cz) ?? []) if (Math.abs(s.x - x) <= reach && Math.abs(s.z - z) <= reach) out.push(s);
    return out;
  }

  /** Everything near a point that a car can run into. */
  near: PostFinder = (x, z, reach, visit) => {
    for (const s of this.within(x, z, reach + 1)) for (const t of s.things) if (!t.down && Math.abs(t.x - x) <= reach && Math.abs(t.z - z) <= reach) visit(t.x, t.z, t.y, t.y + MAKES[t.make].tall, t);
  };

  /** Whether a set is in the way from a to b, for somebody who needs so much room. */
  between(ax: number, az: number, bx: number, bz: number, room: number): boolean {
    const reach = Math.max(Math.abs(bx - ax), Math.abs(bz - az)) / 2 + 2 + room;
    return this.within((ax + bx) / 2, (az + bz) / 2, reach).some((s) => gap(s, ax, az, bx, bz) < room);
  }
}
