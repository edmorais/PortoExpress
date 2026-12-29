import type { Car, Controls } from './physics.ts';

const STEP = 3;

/** Follows a route using the same controls a player has. Used to test the city. */
export class Autopilot {
  private points: [number, number][];
  private limit: number[];
  private at = 0;
  private stuck = 0;
  private reversing = 0;
  private tries = 0; // how often it had to reverse without getting anywhere
  private from = [0, 0];
  private side = 0; // which way it is turning round
  private yaw = 0;
  recoveries = 0;

  constructor(route: [number, number][], cruise = 25) {
    this.points = resample(route);
    const p = this.points, n = p.length;
    this.limit = p.map((_, i) => {
      const a = p[Math.max(0, i - 2)], b = p[i], c = p[Math.min(n - 1, i + 2)];
      const h0 = Math.atan2(b[0] - a[0], b[1] - a[1]), h1 = Math.atan2(c[0] - b[0], c[1] - b[1]);
      const bend = Math.abs(Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0))) / (2 * STEP);
      return Math.min(cruise, Math.max(3.5, Math.sqrt(4.5 / Math.max(bend, 1e-4))));
    });
    this.limit[n - 1] = 0;
    for (let i = n - 2; i >= 0; i--) this.limit[i] = Math.min(this.limit[i], Math.sqrt(this.limit[i + 1] ** 2 + 2 * 6 * STEP));
  }

  get start() { return this.points[0]; }
  get startYaw() { const [a, b] = [this.points[0], this.points[2]]; return Math.atan2(a[0] - b[0], a[1] - b[1]); }
  get length() { return this.points.length * STEP; }
  get progress() { return this.at / (this.points.length - 1); }
  get done() { return this.at >= this.points.length - 3; }

  drive(car: Car, dt: number): Controls {
    const p = this.points;
    let best = Infinity;
    for (let i = this.at, end = Math.min(p.length, this.at + 12), from = this.at; i < end; i++) {
      const d = Math.hypot(p[i][0] - car.x, p[i][1] - car.z);
      if (d < best) { best = d; this.at = Math.max(from, i); }
    }
    const speed = car.speed, { wheelbase, maxSteer } = car.vehicle;
    const [tx, tz] = p[Math.min(p.length - 1, this.at + Math.ceil((3.5 + Math.abs(speed) * 0.35) / STEP))];
    const angle = Math.atan2(car.x - tx, car.z - tz) - car.yaw;
    const turn = -Math.atan2(Math.sin(angle), Math.cos(angle)); // positive to the right
    const ahead = Math.max(3, Math.hypot(tx - car.x, tz - car.z));
    // the route is behind the car: turn round, always to the same side
    this.side = Math.abs(turn) < 1.7 ? 0 : this.side || Math.sign(turn) || 1;
    const wheel = this.side ? this.side : Math.atan((2 * wheelbase * Math.sin(turn)) / ahead);
    const limit = Math.min(maxSteer, Math.atan((wheelbase * 11 * car.tune.grip * 1.15) / Math.max(1, speed * speed)));
    const steer = Math.max(-1, Math.min(1, wheel / limit));

    // also when it tries to turn round, but only slides along a wall
    const held = Math.abs(speed) < 0.5 || (this.side !== 0 && Math.abs(car.yaw - this.yaw) < 0.1 * dt);
    this.yaw = car.yaw;
    this.stuck = held && !this.done ? this.stuck + dt : 0;
    if (this.stuck > 1.5 && this.reversing <= 0) {
      const same = Math.hypot(car.x - this.from[0], car.z - this.from[1]) < 6;
      this.tries = same ? this.tries + 1 : 0; this.from = [car.x, car.z];
      this.reversing = 1.4 + 0.5 * (this.tries % 5); this.stuck = 0; this.recoveries++; // further back each time, or it hits the same wall for ever
    }
    if (this.reversing > 0) {
      this.reversing -= dt;
      return { throttle: 0, brake: 1, steer: -Math.sign(steer), handbrake: false };
    }
    const target = Math.min(this.limit[this.at], this.limit[Math.min(p.length - 1, this.at + 1)] + 1) * (Math.abs(turn) > 1 ? 0.4 : 1);
    return {
      throttle: speed < target ? Math.min(1, (target - speed) * 0.6 + 0.1) : 0,
      brake: speed > target + 0.5 ? Math.min(1, (speed - target) * 0.8) : 0,
      steer, handbrake: false,
    };
  }
}

function resample(route: [number, number][]): [number, number][] {
  const out: [number, number][] = [route[0]];
  let left = STEP;
  for (let i = 1; i < route.length; i++) {
    let [x0, z0] = route[i - 1];
    const [x1, z1] = route[i];
    let d = Math.hypot(x1 - x0, z1 - z0);
    while (d >= left) {
      x0 += ((x1 - x0) * left) / d; z0 += ((z1 - z0) * left) / d;
      out.push([x0, z0]);
      d = Math.hypot(x1 - x0, z1 - z0);
      left = STEP;
    }
    left -= d;
  }
  // round the corners slightly
  return out.map((p, i) => (i === 0 || i === out.length - 1 ? p
    : [(out[i - 1][0] + 2 * p[0] + out[i + 1][0]) / 4, (out[i - 1][1] + 2 * p[1] + out[i + 1][1]) / 4]));
}
