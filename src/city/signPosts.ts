/** Where traffic signs stand, from signs.json (tools/signs.ts). How they look is in signs.ts. */
import { MAKES, type Breakable } from './breakable.ts';
import type { PostFinder } from './walls.ts';

export const KINDS = ['stop', 'giveWay', 'noEntry', 'oneWay', 'crossing', 'roundabout', 'speed'] as const;
export type SignKind = (typeof KINDS)[number];
/** dx, dz: where the drivers go who are meant to see it. value: the speed on it. */
export interface Sign { kind: SignKind; value: number; x: number; y: number; z: number; dx: number; dz: number }
/** One that stands in the city, and can be knocked over. */
export type StandingSign = Sign & Breakable;
/** Six whole numbers for each sign: kind, value, x in dm, height in cm, z in dm, direction in degrees. */
export interface SignData { signs: number[] }

/** Height of the pole in metres. */
export const POLE = MAKES.sign.tall;
const CELL = 50;
const key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);

export const pack = (s: Sign): number[] => [KINDS.indexOf(s.kind), s.value, Math.round(s.x * 10), Math.round(s.y * 100), Math.round(s.z * 10), (Math.round((Math.atan2(s.dz, s.dx) * 180) / Math.PI) + 360) % 360];

export class SignPosts {
  readonly all: StandingSign[] = [];
  private grid = new Map<number, StandingSign[]>();

  constructor({ signs: n }: SignData) {
    for (let i = 0; i < n.length; i += 6) {
      const a = (n[i + 5] * Math.PI) / 180, s: StandingSign = { make: 'sign', down: false, kind: KINDS[n[i]], value: n[i + 1], x: n[i + 2] / 10, y: n[i + 3] / 100, z: n[i + 4] / 10, dx: Math.cos(a), dz: Math.sin(a) };
      this.all.push(s);
      const k = key(s.x, s.z), l = this.grid.get(k);
      if (l) l.push(s); else this.grid.set(k, [s]);
    }
  }

  within(x: number, z: number, reach: number): StandingSign[] {
    const out: StandingSign[] = [];
    for (let cx = Math.floor((x - reach) / CELL); cx <= Math.floor((x + reach) / CELL); cx++) for (let cz = Math.floor((z - reach) / CELL); cz <= Math.floor((z + reach) / CELL); cz++)
      for (const s of this.grid.get(cx * 65536 + cz) ?? []) if (Math.abs(s.x - x) <= reach && Math.abs(s.z - z) <= reach) out.push(s);
    return out;
  }

  /** The poles near a point, for the car to run into. */
  near: PostFinder = (x, z, reach, visit) => { for (const s of this.within(x, z, reach)) if (!s.down) visit(s.x, s.z, s.y, s.y + POLE, s); };
}
