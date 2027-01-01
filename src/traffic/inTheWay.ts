/** Finds the vehicles that hide the player's car from the camera, such as a bus that stops right behind it. */
import { KINDS } from './kinds.ts';
import type { Body } from './traffic.ts';

interface Point { x: number; y: number; z: number }
type Shape = Body & { kind: number; slope: number };

/** The same for the kinds that are on rails: the three pieces of the metro, and the old tram. */
export const TALL: { high: number; ahead: number }[] = [
  ...KINDS, { high: 3.15, ahead: 3.1 }, { high: 3.15, ahead: 4.7 }, { high: 3.15, ahead: 4.15 }, { high: 2.78, ahead: 4.25 },
];
/** How near it has to be to the line from the camera to the car, in metres, and how far from it before it can be seen again. */
const NEAR = 0.05, CLEAR = 0.7;

/** Whether something stands on the line between two places. Being inside of it counts too. */
export function between(c: Shape, a: Point, b: Point, near = NEAR): boolean {
  const { high, ahead } = TALL[c.kind], s = Math.sin(c.yaw), k = Math.cos(c.yaw);
  // seen from the vehicle: to the right, above the road and to the back
  const from = [0, 0, 0], way = [0, 0, 0];
  for (const [p, out] of [[a, from], [b, way]] as const) {
    const x = p.x - c.x, z = p.z - c.z;
    out[2] = x * s + z * k; out[0] = x * k - z * s; out[1] = p.y - c.y + out[2] * c.slope;
  }
  let enter = 0, leave = 1;
  for (const [i, low, top] of [[0, -c.wide, c.wide], [1, 0, high], [2, -ahead, c.long]] as const) {
    const d = way[i] - from[i], l = low - near - from[i], t = top + near - from[i];
    if (Math.abs(d) < 1e-6) { if (l > 0 || t < 0) return false; continue; }
    enter = Math.max(enter, Math.min(l / d, t / d)); leave = Math.min(leave, Math.max(l / d, t / d));
  }
  return enter <= leave;
}

export class InTheWay {
  private gone = new Set<Body>();
  private before = new Set<Body>();
  private eye: Point = { x: 0, y: 0, z: 0 };
  private car: Point | null = null;
  private far = 0;

  /** Before every picture. eye: where the camera is. car: what it has to see, or null for nothing. */
  look(eye: Point, car: Point | null) {
    [this.before, this.gone] = [this.gone, this.before];
    this.gone.clear();
    this.eye = eye; this.car = car;
    if (car) this.far = Math.hypot(eye.x - car.x, eye.z - car.z) + 8;
  }
  /** Asked once for each vehicle. */
  hides(c: Shape): boolean {
    const { car, eye } = this;
    if (!car || Math.abs(c.x - car.x) > this.far || Math.abs(c.z - car.z) > this.far || !between(c, car, eye, this.before.has(c) ? CLEAR : NEAR)) return false;
    this.gone.add(c);
    return true;
  }
}
