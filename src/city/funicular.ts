/**
 * The funicular of Guindais. One cabin goes up and down the slope beside the old wall all day long. The rails, the
 * station and the roof over the upper end are a landmark: tools/landmarks_slope.py.
 */
import type { Body } from '../traffic/traffic.ts';

/** Metres per second on the slope, how fast it gets there, and how many seconds it stands at both ends. */
const TOP = 4.2, PULL = 0.5, WAIT = 13;
/** Half the length of the cabin and half its width. */
const LONG = 2.6, WIDE = 1.15;
/** Numbers of its shapes in cars.ts. */
export const CABIN = 11, FRAME = 12;

type Piece = Body & { kind: number; slope: number };

export class Funicular {
  /** The cabin always stays level. The frame below it follows the rails. */
  readonly cabin: Piece = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, long: LONG, wide: WIDE, kind: CABIN, slope: 0 };
  readonly frame: Piece = { ...this.cabin, kind: FRAME };
  /** Metres up the line. */
  at: number;
  /** Below 0 on the way down. */
  speed = 0;
  readonly length: number;
  private up = true;
  private wait = 4;
  private readonly line: readonly (readonly number[])[];
  /** Metres to each point, as seen from above. */
  private readonly along: number[] = [0];

  /** line: x, height of the rails and z of its points, from the bottom to the top. */
  constructor(line: readonly (readonly number[])[]) {
    this.line = line;
    for (let i = 1; i < line.length; i++) this.along.push(this.along[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][2] - line[i - 1][2]));
    this.length = this.along[line.length - 1];
    this.at = this.length * 0.55; // under way, so that whoever comes by at the start sees it
    this.wait = 0;
    this.stand();
  }

  step(dt: number) {
    if ((this.wait -= dt) > 0) return;
    const left = this.up ? this.length - this.at : this.at;
    const most = Math.min(TOP, Math.sqrt(2 * PULL * left) + 0.05), v = Math.min(most, Math.abs(this.speed) + PULL * dt);
    this.speed = this.up ? v : -v;
    this.at = Math.max(0, Math.min(this.length, this.at + this.speed * dt));
    if (left < 0.05) { this.at = this.up ? this.length : 0; this.speed = 0; this.up = !this.up; this.wait = WAIT; }
    this.stand();
  }

  private height(at: number) {
    let i = 1;
    while (i < this.line.length - 1 && this.along[i] < at) i++;
    const t = (at - this.along[i - 1]) / (this.along[i] - this.along[i - 1]);
    return { y: this.line[i - 1][1] + (this.line[i][1] - this.line[i - 1][1]) * t, t, i };
  }

  private stand() {
    const { cabin: c, frame: f } = this, { t, i } = this.height(this.at), [a, b] = [this.line[i - 1], this.line[i]];
    const above = this.height(this.at + 1.9).y, below = this.height(this.at - 1.9).y;
    c.x = f.x = a[0] + (b[0] - a[0]) * t; c.z = f.z = a[2] + (b[2] - a[2]) * t;
    c.yaw = f.yaw = Math.atan2(a[0] - b[0], a[2] - b[2]); // it looks up the hill
    f.y = (above + below) / 2; f.slope = (above - below) / 3.8;
    c.y = f.y + 0.5 + Math.abs(f.slope) * 1.75; // clear of the frame at its upper end
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    c.vx = f.vx = ((b[0] - a[0]) / l) * this.speed; c.vz = f.vz = ((b[2] - a[2]) / l) * this.speed;
  }
}
