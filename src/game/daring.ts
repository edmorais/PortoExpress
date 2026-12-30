import type { Car } from '../car/physics.ts';
import type { Body } from '../traffic/traffic.ts';

/** Daring driving: it earns a tip, as long as nothing is hit. See Shift.dare for what happens to the money. */
export type MoveKind = 'pass' | 'slide' | 'jump';
/** size: metres between the two cars, or metres along the road or through the air. worth: euros. */
export interface Move { kind: MoveKind; size: number; worth: number }

/** Metres, seconds, m/s. */
export const DARING = {
  /** Closer than this to another car (cars that keep to their lanes pass each other at 0.9 m or more), while driving this fast, and this much faster
   *  than the other one or towards it. The same car counts again only after a while. */
  pass: { close: 0.7, fast: 11, meets: 8, again: 15 },
  /** Going sideways this fast begins a slide, and below the second number it is over. Flat out through a long bend gets there too, but only the handbrake makes it easy. */
  slide: { side: 3, until: 2, pause: 0.25, fast: 6, least: 10 },
  jump: { air: 0.28, least: 5 },
  /** A slide or a jump this close to the last ones is worth nothing for so long: nobody pays for going round in circles. */
  same: 60, soon: 45,
};
const upTo1 = (v: number) => Math.max(0, Math.min(1, v));
const round = (euros: number) => Math.round(euros * 10) / 10;
/** meets: how fast the two came past each other. */
export const worthOf = {
  pass: (gap: number, meets: number) => round(0.3 + 0.3 * upTo1(1 - gap / DARING.pass.close) + 0.3 * upTo1((meets - DARING.pass.meets) / 30)),
  slide: (metres: number) => round(0.3 + 0.7 * upTo1((metres - DARING.slide.least) / 30)),
  jump: (metres: number) => round(0.6 + 1.4 * upTo1((metres - DARING.jump.least) / 18)),
};

type Box = Pick<Body, 'x' | 'z' | 'yaw' | 'long' | 'wide'>;
/** Metres between two cars, seen from above, or below zero if they overlap. From corner to corner it is a little less than the real distance. */
export function apart(a: Box, b: Box) {
  const c = Math.abs(Math.cos(a.yaw - b.yaw)), s = Math.abs(Math.sin(a.yaw - b.yaw)), dx = b.x - a.x, dz = b.z - a.z;
  const from = (o: Box, p: Box) => {
    const sin = Math.sin(o.yaw), cos = Math.cos(o.yaw);
    return Math.max(Math.abs(dx * cos - dz * sin) - o.wide - c * p.wide - s * p.long, Math.abs(dx * sin + dz * cos) - o.long - s * p.wide - c * p.long);
  };
  return Math.max(from(a, b), from(b, a));
}

/** Watches how the player drives. */
export class Daring {
  /** What has just been done. Whoever looks at this takes things away from it. */
  readonly done: Move[] = [];
  private time = 0;
  private slide = 0; private calm = 0;
  private air = 0; private far = 0;
  /** The cars right beside the player: how close they were at most, and how fast they went past. */
  private near = new Map<Body, { whose: object; gap: number; meets: number; seen: number }>();
  /** When each car last counted, and where the last slides and jumps were. */
  private passed = new Map<object, number>();
  private places: { x: number; z: number; time: number }[] = [];
  private round = 0;

  /** Metres of the slide that is going on, once it is long enough to count. */
  get sliding() { return this.slide >= DARING.slide.least ? this.slide : 0; }

  /** After the car was put somewhere else. */
  clear() { this.slide = this.calm = this.air = this.far = 0; this.near.clear(); }

  /** Slides and jumps: once for every step of the car, after everything that it can run into. */
  move(dt: number, car: Car) {
    const { slide, jump } = DARING, v = Math.hypot(car.vx, car.vz), side = Math.abs(car.vx * Math.cos(car.yaw) - car.vz * Math.sin(car.yaw));
    this.time += dt;
    if (car.impact > 0.5 && car.struck !== 'ground') {
      this.slide = 0;
      for (const n of this.near.values()) n.gap = -1;
      if (car.impact > 2.5) this.air = this.far = 0;
    }
    if (car.jumping) { this.air += dt; this.far += v * dt; } else if (this.air) {
      if (this.air >= jump.air && this.far >= jump.least) this.add('jump', this.far, car);
      this.air = this.far = 0;
    }
    if (!car.jumping && v > slide.fast && side > (this.slide ? slide.until : slide.side)) { this.slide += v * dt; this.calm = 0; } else if (this.slide && (this.calm += dt) > slide.pause) {
      if (this.slide >= slide.least) this.add('slide', this.slide, car);
      this.slide = this.calm = 0;
    }
  }

  /** Close passes: once for every picture. others: everything on the road that moves by itself, and what it belongs to, because a tram has several parts. */
  pass(me: Body, others: Iterable<readonly [Body, object]>) {
    const { close, fast, meets, again } = DARING.pass;
    this.round++;
    for (const [o, whose] of others) {
      if (Math.abs(o.x - me.x) > 16 || Math.abs(o.z - me.z) > 16 || Math.abs(o.y - me.y) > 1.5) continue;
      const gap = apart(me, o), n = this.near.get(o);
      if (gap < close) {
        const now = Math.hypot(me.vx, me.vz) < fast ? 0 : Math.hypot(me.vx - o.vx, me.vz - o.vz);
        if (!n) this.near.set(o, { whose, gap, meets: now, seen: this.round });
        else { n.seen = this.round; if (gap < n.gap) { n.gap = gap; n.meets = now; } }
      } else if (n && gap < close + 0.4) n.seen = this.round;
    }
    for (const [o, n] of this.near) {
      if (n.seen === this.round) continue;
      this.near.delete(o);
      if (n.gap < 0.02 || n.meets < meets || this.time - (this.passed.get(n.whose) ?? -99) < again) continue;
      this.passed.set(n.whose, this.time);
      this.done.push({ kind: 'pass', size: n.gap, worth: worthOf.pass(n.gap, n.meets) });
    }
    for (const [who, when] of this.passed) if (this.time - when > again) this.passed.delete(who);
  }

  private add(kind: 'slide' | 'jump', size: number, { x, z }: Car) {
    this.places = this.places.filter((p) => this.time - p.time < DARING.soon);
    const old = this.places.some((p) => Math.hypot(p.x - x, p.z - z) < DARING.same);
    this.places.push({ x, z, time: this.time });
    this.done.push({ kind, size, worth: old ? 0 : worthOf[kind](size) });
  }
}
