/** Remembers how a car drove, so that it can be seen again as a ghost. */
import { IDS, type VehicleId } from '../car/vehicles.ts';

/** Seconds between two places, and how many are kept at most: after 20 minutes nobody wants to see it again. */
const EVERY = 0.2, MOST = 6000;
export interface Pose { x: number; y: number; z: number; yaw: number; slope: number; speed: number }

export class Trail {
  readonly car: VehicleId;
  /** x, y, z and direction, again and again. */
  private at: number[] = [];

  constructor(car: VehicleId) { this.car = car; }

  /** Seconds from the first place to the last one. */
  get length() { return Math.max(0, this.at.length / 4 - 1) * EVERY; }

  /** Call after every step. It keeps a place whenever it is time for one. */
  add(time: number, car: { x: number; y: number; z: number; yaw: number }) {
    if (this.at.length < MOST * 4 && time >= (this.at.length / 4) * EVERY - 1e-4) this.at.push(car.x, car.y, car.z, car.yaw);
  }

  /** Where it was at a moment: on a smooth curve through the places. */
  pose(time: number): Pose {
    const last = this.at.length / 4 - 1, t = Math.max(0, Math.min(last, time / EVERY)), i = Math.min(Math.max(0, last - 1), Math.floor(t)), f = t - i;
    const p = (k: number, n: number) => this.at[Math.max(0, Math.min(last, i + n)) * 4 + k];
    // back on the road after a bath in the river: it does not fly there
    const jump = Math.hypot(p(0, 1) - p(0, 0), p(2, 1) - p(2, 0)) > 25;
    const on = (k: number) => {
      // before the first place and after the last one it would have gone straight on
      const b = p(k, 0), c = p(k, 1), a = i > 0 ? p(k, -1) : 2 * b - c, d = i + 2 <= last ? p(k, 2) : 2 * c - b;
      return jump || Math.abs(d - c) > 25 || Math.abs(b - a) > 25 ? (jump ? (f < 0.5 ? b : c) : b + (c - b) * f) : b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
    };
    const far = Math.hypot(p(0, 1) - p(0, 0), p(2, 1) - p(2, 0)), turn = p(3, 1) - p(3, 0), forward = Math.cos(p(3, 0)) * (p(2, 0) - p(2, 1)) + Math.sin(p(3, 0)) * (p(0, 0) - p(0, 1)) < 0 ? -1 : 1;
    return {
      x: on(0), y: on(1), z: on(2), yaw: p(3, 0) + Math.atan2(Math.sin(turn), Math.cos(turn)) * (jump ? Math.round(f) : f),
      slope: !jump && far > 0.3 ? (forward * (p(1, 1) - p(1, 0))) / far : 0, speed: jump ? 0 : (forward * far) / EVERY,
    };
  }

  /** As letters: the car, where it began, and how far it moved each time, in centimetres. Ten minutes take about 32 000 letters. */
  write(): string {
    const n = this.at.length, steps = new Int16Array(n), sum = [0, 0, 0];
    // the first place is a long way from zero, and so is the road after a bath in the river: that takes several steps
    const start = this.at.slice(0, 3).map(Math.round);
    for (let i = 0; i < n; i += 4) {
      for (let k = 0; k < 3; k++) {
        const step = Math.max(-32767, Math.min(32767, Math.round((this.at[i + k] - start[k]) * 100) - sum[k]));
        steps[i + k] = step; sum[k] += step;
      }
      steps[i + 3] = Math.round((Math.atan2(Math.sin(this.at[i + 3]), Math.cos(this.at[i + 3])) / Math.PI) * 32767);
    }
    const bytes = new Uint8Array(steps.buffer);
    let letters = '';
    for (let i = 0; i < bytes.length; i += 4096) letters += String.fromCharCode(...bytes.subarray(i, i + 4096));
    return [this.car, ...start, btoa(letters)].join(' ');
  }

  /** null for anything that write() did not make. */
  static read(words: string | null): Trail | null {
    try {
      const [car, x, y, z, letters] = (words ?? '').split(' '), id = IDS.find((v) => v === car), start = [x, y, z].map(Number);
      if (!id || !letters || !start.every(Number.isFinite)) return null;
      const bytes = Uint8Array.from(atob(letters), (c) => c.charCodeAt(0));
      if (!bytes.length || bytes.length % 8) return null;
      const steps = new Int16Array(bytes.buffer), trail = new Trail(id), sum = [0, 0, 0];
      for (let i = 0; i < steps.length; i += 4) {
        for (let k = 0; k < 3; k++) trail.at.push(start[k] + (sum[k] += steps[i + k]) / 100);
        trail.at.push((steps[i + 3] / 32767) * Math.PI);
      }
      return trail;
    } catch { return null; }
  }
}
