import type { Manifest } from './tileFormat.ts';

/** Fences and barriers do not follow every small bend of the line. */
const SLACK = 2;

/** Where the player has to stop: a line around the city, with barriers and fences along it (tools/limits.py). */
export class Limit {
  /** x and z of the corners, one after the other. */
  readonly line: number[];

  constructor({ limit, bounds: [x0, z0, x1, z1] }: Manifest) { this.line = limit ?? [x0, z0, x1, z0, x1, z1, x0, z1]; }

  inside(x: number, z: number): boolean {
    const l = this.line, n = l.length;
    let odd = false;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      if ((l[i + 1] > z) !== (l[j + 1] > z) && x < l[i] + ((z - l[i + 1]) * (l[j] - l[i])) / (l[j + 1] - l[i + 1])) odd = !odd;
    }
    return odd;
  }

  /** Metres to the line. */
  distance(x: number, z: number): number {
    const l = this.line, n = l.length;
    let best = Infinity;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ex = l[i] - l[j], ez = l[i + 1] - l[j + 1], t = Math.max(0, Math.min(1, ((x - l[j]) * ex + (z - l[j + 1]) * ez) / (ex * ex + ez * ez || 1)));
      best = Math.min(best, Math.hypot(x - l[j] - ex * t, z - l[j + 1] - ez * t));
    }
    return best;
  }

  /** Whether something has clearly got past the line. */
  passed(x: number, z: number): boolean { return !this.inside(x, z) && this.distance(x, z) > SLACK; }
}
