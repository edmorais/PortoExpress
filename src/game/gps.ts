import type { Plan } from '../city/roads.ts';

interface Point { x: number; z: number; y?: number }

/** Suggests a route to one place, and a new one when the driver goes another way. */
export class Gps {
  /** From the car to the goal. Empty when there is nothing to show. */
  path: [number, number][] = [];
  private whole: [number, number][] = [];
  private heights: (number | null)[] = [];
  private goal: Point | null = null;
  private at = 0;
  private wait = 0;
  private off = 0;
  private plan: (from: Point, to: Point) => Plan | null;

  constructor(plan: (from: Point, to: Point) => Plan | null) { this.plan = plan; }

  update(dt: number, car: Point, goal: Point | null) {
    if (!goal) { this.path = this.whole = []; this.goal = null; return; }
    this.wait -= dt;
    if (goal !== this.goal) this.search(car, goal);
    else if (this.wait > 0) return;
    this.wait = 0.1;
    let near = this.nearest(car);
    // a little time off the route is a wide corner or a car in the way
    this.off = near.away > 22 ? this.off + 0.1 : 0;
    if (this.off > 0.8) { this.search(car, goal); near = this.nearest(car); }
    this.at = near.at;
    this.path = this.whole.length ? [[near.x, near.z], ...this.whole.slice(near.at + 1)] : [];
  }

  private search(car: Point, goal: Point) {
    this.goal = goal;
    const found = this.plan(car, goal);
    this.whole = found?.points ?? [];
    this.heights = found?.heights ?? [];
    this.at = this.off = 0;
  }

  /** The place on the route where the car is: not far behind the last one, and at most 300 m further on, because a route can pass a street twice. In a car park it has to be on the same floor. */
  private nearest(car: Point) {
    const w = this.whole, h = this.heights, best = { away: Infinity, at: 0, x: car.x, z: car.z };
    for (let i = Math.max(0, this.at - 1), way = 0; i < w.length - 1 && way < 300; i++) {
      const [ax, az] = w[i], ex = w[i + 1][0] - ax, ez = w[i + 1][1] - az, long = ex * ex + ez * ez, t = long ? Math.max(0, Math.min(1, ((car.x - ax) * ex + (car.z - az) * ez) / long)) : 0;
      const from = h[i], to = h[i + 1], off = car.y === undefined || from === null || to === null ? 0 : Math.abs(from + (to - from) * t - car.y);
      const x = ax + ex * t, z = az + ez * t, away = Math.hypot(x - car.x, z - car.z) + 3 * off;
      if (away < best.away) Object.assign(best, { away, at: i, x, z });
      if (i > this.at) way += Math.sqrt(long);
    }
    return best;
  }
}
