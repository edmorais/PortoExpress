/**
 * What the player knocks over: it tumbles away, lies in the street, and stands again later, when nobody looks. Each thing
 * is a stick with a weight at both ends. How it looks is in debris.ts and furniture.ts.
 */
import { Quaternion, Vector3 } from 'three';
import type { Surface } from '../car/physics.ts';
import { MAKES, type Breakable } from './breakable.ts';

const GRAVITY = 15, DRAG = 11, STEP = 1 / 120;
/** The city puts things up again after this many seconds, if nobody sees it, or as soon as the player is this far away. */
const REPAIR = 45, NEAR = 60, FAR = 430;
/** The ground is as good as a wall where it rises by more than this at once, in metres. What hits a wall keeps this share of its speed. */
const STEEP = 0.35, BOUNCE = 0.3;
/** On a slope a wall can begin a little above the ground. Nothing slips through below it, because things are this thick, in metres. */
const THICK = [0, 0.2];
/** At most this many lie around: a few cafés full of chairs. */
const MOST = 70;

interface End { x: number; y: number; z: number; vx: number; vy: number; vz: number }
/** Whatever can stop a flying post. firstHit: see WallMap. */
interface Walls { firstHit(ax: number, az: number, bx: number, bz: number, y: number, end?: number): number }

export class Wreck {
  readonly thing: Breakable;
  readonly foot: End;
  readonly top: End;
  /** How it is turned, for the picture: it stood upright and looked along dx, dz. */
  readonly turn = new Quaternion();
  age = 0;
  /** It lies still. */
  still = false;
  private quiet = 0;
  private long: number;
  private lies: readonly [number, number];
  /** How high the ends lay, or would have lain, a moment ago: only a sudden rise from there is a wall. */
  private low: [number, number];
  private axis = new Vector3(0, 1, 0);

  /** vx, vz: how fast the car was. */
  constructor(thing: Breakable, vx: number, vz: number, random: () => number) {
    this.thing = thing;
    const make = MAKES[thing.make];
    this.long = make.tall; this.lies = make.lies;
    this.low = [thing.y + make.lies[0], thing.y + make.lies[1]];
    const { x, y, z, dx, dz } = thing, v = Math.hypot(vx, vz) || 1, flies = v > make.flies;
    // a little to one side, so that it is not always in the way
    const side = (random() < 0.5 ? -1 : 1) * (0.8 + 1.4 * random()), sx = (-vz / v) * side, sz = (vx / v) * side;
    const end = (share: number, up: number, high: number): End => ({ x, y: y + high, z, vx: vx * share + sx, vy: up, vz: vz * share + sz });
    this.foot = flies ? end(0.55, 3.2 + 0.11 * v, 0) : end(0.55, 1, 0);
    this.top = flies ? end(0.12, 3 + 0.05 * v, this.long) : end(1.15, 0.6, this.long);
    this.turn.setFromAxisAngle(this.axis, Math.atan2(-dx, -dz));
  }

  step(dt: number, ground: Surface, walls: Walls) {
    this.age += dt;
    for (let left = dt; !this.still && left > 1e-6; left -= STEP) this.move(Math.min(left, STEP), ground, walls);
  }

  private move(dt: number, ground: Surface, walls: Walls) {
    const { foot, top, long } = this, ends = [foot, top], was = ends.map((e) => [e.x, e.y, e.z]), fell = ends.map((e) => e.vy), floor = [0, 0];
    for (const e of ends) { e.vy -= GRAVITY * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; }
    ends.forEach((e, i) => { floor[i] = ground.surface(e.x, e.z, Math.max(was[i][1], e.y) + 0.6) + this.lies[i]; });
    // the ends stay above the ground and keep their distance
    for (let k = 0; k < 4; k++) {
      const ex = top.x - foot.x, ey = top.y - foot.y, ez = top.z - foot.z, l = Math.hypot(ex, ey, ez) || 1, pull = (l - long) / l / 2;
      foot.x += ex * pull; foot.y += ey * pull; foot.z += ez * pull; top.x -= ex * pull; top.y -= ey * pull; top.z -= ez * pull;
      ends.forEach((e, i) => { if (e.y < floor[i]) e.y = floor[i]; });
    }
    // At a wall, or where the ground rises like one, the whole post stays where it was and bounces back a little.
    if (ends.some((e, i) => THICK.some((up) => walls.firstHit(was[i][0], was[i][2], e.x, e.z, was[i][1] + up, e.y + up) < 1) || floor[i] - Math.max(was[i][1], this.low[i]) > STEEP)) {
      ends.forEach((e, i) => { [e.x, e.y, e.z] = was[i]; e.vx *= -BOUNCE; e.vz *= -BOUNCE; e.vy = Math.min(0, fell[i]) * BOUNCE; });
      this.quiet += dt;
      this.still = this.quiet > 1.2 || this.age > 8;
      return;
    }
    this.low = [floor[0], floor[1]];
    let fast = 0;
    ends.forEach((e, i) => {
      const down = e.vy;
      e.vx = (e.x - was[i][0]) / dt; e.vy = Math.min((e.y - was[i][1]) / dt, fell[i] + 1.5); e.vz = (e.z - was[i][2]) / dt; // a kerb must not throw it into the air
      if (e.y <= floor[i] + 0.06 && fell[i] < 2) { // faster than that upwards it has just been kicked
        const v = Math.hypot(e.vx, e.vz), slower = Math.max(0, 1 - (DRAG * dt) / Math.max(v, 1e-3));
        e.vx *= slower; e.vz *= slower;
        e.vy = Math.min(0, e.vy) + (e.vy - down > 1.5 ? 0.28 * (e.vy - down) : 0); // compared with the slope, which it may slide down
      }
      fast = Math.max(fast, Math.hypot(e.vx, e.vy, e.vz));
    });
    const now = new Vector3(top.x - foot.x, top.y - foot.y, top.z - foot.z).normalize();
    this.turn.premultiply(new Quaternion().setFromUnitVectors(this.axis, now)).normalize();
    this.axis.copy(now);
    this.quiet = fast < 0.35 ? this.quiet + dt : 0;
    this.still = this.quiet > 0.3 || this.age > 8;
  }
}

export class Wrecks {
  readonly all: Wreck[] = [];
  /** Goes up whenever something falls or stands again: the lamps and signs have to be drawn anew. */
  changes = 0;
  private ground: Surface;
  private walls: Walls;
  private random: () => number;

  constructor(ground: Surface, walls: Walls, random: () => number) { this.ground = ground; this.walls = walls; this.random = random; }

  /** Something has been hit by a car that was this fast. */
  add(thing: Breakable, vx: number, vz: number): Wreck {
    const w = new Wreck(thing, vx, vz, this.random);
    thing.down = true;
    this.all.push(w);
    this.changes++;
    if (this.all.length > MOST) this.mend(0);
    return w;
  }

  /** x, z: the player. seen: whether they see a place. */
  step(dt: number, x: number, z: number, seen: (x: number, y: number, z: number) => boolean) {
    for (let i = this.all.length - 1; i >= 0; i--) {
      const w = this.all[i], { thing } = w, d = Math.hypot(thing.x - x, thing.z - z);
      w.step(dt, this.ground, this.walls);
      if (d > FAR || (w.age > REPAIR && d > NEAR && !seen(thing.x, thing.y + 1, thing.z) && !seen(w.foot.x, w.foot.y, w.foot.z))) this.mend(i);
    }
  }

  /** Everything stands again, for example when the player starts somewhere else. */
  clear() { while (this.all.length) this.mend(this.all.length - 1); }

  private mend(i: number) { this.all[i].thing.down = false; this.all.splice(i, 1); this.changes++; }
}
