import { enough, MAKES, type Breakable } from '../city/breakable.ts';
import type { WallMap } from '../city/walls.ts';
import { FIRST, VEHICLES } from './vehicles.ts';

/** Anything that knows how high the road is under a point, looking down from height y. */
export interface Surface { surface(x: number, z: number, y: number): number }
export const FLAT: Surface = { surface: () => 0 };

export interface Controls { throttle: number; brake: number; steer: number; handbrake: boolean }

/** Arcade handling values. Metres, seconds, radians. What is different for each car or van is in vehicles.ts. */
export const TUNING = {
  corner: 0.3, // how round its corners are
  post: 0.1, // half the width of a lamp post
  smash: 0.35, // knocking something over takes this share of the speed that is needed for it
  topSpeed: 42,
  acceleration: 7.5,
  braking: 13,
  reverseSpeed: 9,
  reverseAcceleration: 5,
  rolling: 0.5,
  coasting: 1.6,
  grip: 11,
  handbrakeGrip: 4,
  handbrakeDrag: 5,
  steerSpeed: 4.5,
  yawResponse: 11,
  bounce: 0.15,
  stepUp: 0.5, // highest edge the car can climb
  gravity: 16,
  hop: 9, // the least speed for jumping off the top of a hill
  spring: 1.25, // its springs throw it up a little faster than the road goes up
  float: 9.8, // gravity after that: less, so that jumps are worth it
  clear: [0.1, 0.035], // it jumps if after this time, and after twice as long, the road is this far below its way through the air
  hillPull: 6,
  bodyLow: 0.45, // walls between these heights above the road stop a car; for the taller ones, see `roof` in vehicles.ts
  bodyHigh: 1.3,
};

const approach = (v: number, target: number, step: number) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

/** Yaw 0 faces north (-z) and grows anticlockwise, as in Three.js. */
export class Car {
  x = 0; y = 0; z = 0; yaw = 0;
  /** Slope of the road along the car, positive uphill. */
  slope = 0;
  /** Slope across the car, positive when its right side is higher. */
  bank = 0;
  /** What the suspension does with all that: body height above the wheels, slope and bank. Only for show. */
  lift = 0; bodySlope = 0; bodyBank = 0;
  vy = 0;
  /** It has jumped off the top of a hill or down some stairs, and is still in the air. */
  jumping = false;
  vx = 0; vz = 0; yawRate = 0;
  steer = 0; // front wheel angle, positive to the right
  /** 0 is empty, 1 is fully loaded: slower to pull away, stop and turn. */
  load = 0;
  /** What it is: a car or a van. */
  vehicle = VEHICLES[FIRST];
  /** How it goes, compared with a new hatchback: from what it is, and what the workshop did to it. */
  tune = { power: 1, topSpeed: 1, grip: 1, braking: 1 };
  /** Change in speed from the hardest hit in the last step, in m/s, and what it was. */
  impact = 0;
  struck: 'wall' | 'post' | 'car' | 'ground' = 'wall';
  /** What it has knocked over, and how fast it was. Whoever looks at this takes things away from it. */
  readonly broke: { thing: Breakable; vx: number; vz: number; hard: number }[] = [];
  forwardAcceleration = 0;
  sideAcceleration = 0;
  sliding = false;

  get speed() { return -this.vx * Math.sin(this.yaw) - this.vz * Math.cos(this.yaw); }

  place(x: number, z: number, yaw: number, y = 0) {
    Object.assign(this, { x, y, z, yaw, vy: 0, jumping: false, slope: 0, bank: 0, lift: 0, bodySlope: 0, bodyBank: 0, vx: 0, vz: 0, yawRate: 0, steer: 0, impact: 0 });
  }

  step(dt: number, input: Controls, walls: WallMap, road: Surface = FLAT) {
    const T = TUNING, { tune, vehicle } = this, heavy = 1 - 0.3 * this.load, brakes = T.braking * tune.braking * heavy, top = T.topSpeed * tune.topSpeed;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = -fz, rz = fx;
    let forward = this.vx * fx + this.vz * fz;
    let side = this.vx * rx + this.vz * rz;
    const speed = Math.abs(forward), before = forward, flying = this.jumping;

    // engine, brakes and drag
    if (flying) { /* the wheels turn, but there is nothing under them */ } else if (input.throttle > 0) {
      if (forward < -0.3) forward = Math.min(0, forward + brakes * input.throttle * dt);
      else forward += T.acceleration * tune.power * heavy * input.throttle * Math.max(0, 1 - (forward / top) ** 2) * dt;
    }
    if (flying) { /* the same */ } else if (input.brake > 0) {
      if (forward > 0.3) forward = Math.max(0, forward - brakes * input.brake * dt);
      else forward = Math.max(-T.reverseSpeed, forward - T.reverseAcceleration * heavy * input.brake * dt);
    }
    const idle = input.throttle === 0 && input.brake === 0;
    if (!flying) {
      forward = approach(forward, 0, (T.rolling + (idle ? T.coasting : 0) + (input.handbrake ? T.handbrakeDrag : 0)) * dt);
      if (speed > 0.3 || !idle) forward -= T.hillPull * this.slope * dt;
    }

    // steering: the faster you go, the less the wheels turn
    const grip = (input.handbrake ? T.handbrakeGrip : T.grip) * tune.grip;
    const limit = Math.min(vehicle.maxSteer, Math.atan((vehicle.wheelbase * T.grip * tune.grip * 1.15) / Math.max(1, speed * speed)));
    this.steer = approach(this.steer, input.steer * limit, T.steerSpeed * limit * dt);
    const wanted = (-forward / vehicle.wheelbase) * Math.tan(this.steer) * (input.handbrake ? 1.5 : 1);
    this.yawRate += (wanted * (flying ? 0.35 : 1) - this.yawRate) * Math.min(1, (flying ? 2 : T.yawResponse) * heavy * dt); // in the air it hardly listens

    // tyres resist sliding sideways, up to their grip
    const slip = Math.abs(side);
    if (!flying) side = approach(side, 0, grip * dt);
    this.sliding = slip > 1.5 && !flying;
    this.forwardAcceleration = (forward - before) / dt;
    this.sideAcceleration = -this.yawRate * forward;

    this.vx = fx * forward + rx * side;
    this.vz = fz * forward + rz * side;
    this.yaw += this.yawRate * dt;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.collide(walls);
    this.follow(dt, road);
  }

  /** Whether the road falls away from under the car faster than the car falls: at the top of a hill, or at the first of some stairs. rise: how fast it goes up. */
  private leaves(road: Surface, rise: number) {
    const { clear: [soon, room], float } = TUNING;
    return [soon, 2 * soon].every((t) => {
      const y = this.y + rise * t - (float / 2) * t * t - room;
      return road.surface(this.x + this.vx * t, this.z + this.vz * t, Math.max(this.y, y) + TUNING.stepUp) < y;
    });
  }

  /** Keeps the car on the road surface, or lets it fall or jump. */
  private follow(dt: number, road: Surface) {
    const T = TUNING, reach = this.y + T.stepUp, forward = this.speed;
    const ground = road.surface(this.x, this.z, reach), rise = this.slope * forward * (this.slope > 0 ? T.spring : 1);
    let grounded = this.vy === 0 && this.y - ground < 0.2;
    if (this.vy === 0 && forward > T.hop && ground < this.y + rise * dt && this.leaves(road, rise)) { grounded = false; this.jumping = true; this.vy = rise; }
    if (!grounded) this.vy -= (this.jumping ? T.float : T.gravity) * dt;
    if (grounded || this.y + this.vy * dt <= ground) {
      // a hill that goes down with the car lets it land softly
      const down = this.jumping ? this.vy - forward * this.tilt(road, reach) : this.vy;
      if (!grounded && down < -3 && -down * 0.6 > this.impact) { this.impact = -down * 0.6; this.struck = 'ground'; }
      if (this.jumping) this.lift = Math.max(-0.1, this.lift + down * 0.025);
      this.y = ground;
      this.vy = 0;
      this.jumping = false;
    } else this.y += this.vy * dt;
    const axle = this.vehicle.wheelbase / 2 + 0.1, ax = -Math.sin(this.yaw), az = -Math.cos(this.yaw), fx = ax * axle, fz = az * axle;
    const front = road.surface(this.x + fx, this.z + fz, reach), back = road.surface(this.x - fx, this.z - fz, reach);
    // in the air the nose follows the way of the car: first up, then down
    const slope = this.jumping ? Math.max(-0.25, Math.min(0.25, this.vy / Math.max(8, forward))) : this.vy === 0 && Math.abs(front - back) < 1.2 ? (front - back) / (2 * axle) : 0;
    this.slope += (slope - this.slope) * Math.min(1, (this.jumping ? 4 : 12) * dt);
    const right = road.surface(this.x - az * 0.715, this.z + ax * 0.715, reach), left = road.surface(this.x + az * 0.715, this.z - ax * 0.715, reach);
    const bank = this.vy === 0 && Math.abs(right - left) < 0.7 ? (right - left) / 1.43 : 0;
    this.bank += (bank - this.bank) * Math.min(1, 12 * dt);
  }

  /** How steep the road is under the car, along it. */
  private tilt(road: Surface, reach: number) {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), change = road.surface(this.x + fx, this.z + fz, reach) - road.surface(this.x - fx, this.z - fz, reach);
    return Math.abs(change) < 1.2 ? change / 2 : 0;
  }

  /**
   * Suspension, once per frame. The body follows the average road under and just ahead of and behind
   * the car, so it glides over small kinks while the wheels stay on the road.
   */
  suspend(dt: number, road: Surface) {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    let lift = 0, slope = 0, n = 0;
    if (this.vy === 0) {
      for (const d of [1.3, 2.6, 4]) {
        const reach = this.y + 0.5 + 0.3 * d, a = road.surface(this.x + fx * d, this.z + fz * d, reach), b = road.surface(this.x - fx * d, this.z - fz * d, reach);
        if (Math.max(Math.abs(a - this.y), Math.abs(b - this.y)) > 0.4 * d) break; // another road, or the edge of one
        lift += (a + b) / 2 - this.y; slope += (a - b) / (2 * d); n++;
      }
    }
    const ease = 1 - Math.exp(-10 * dt);
    this.lift += (Math.max(-0.1, Math.min(0.15, n ? lift / (n + 1) : 0)) - this.lift) * ease;
    this.bodySlope += ((n ? slope / n : this.slope) - this.bodySlope) * ease;
    this.bodyBank += (this.bank - this.bodyBank) * (1 - Math.exp(-6 * dt));
  }

  private collide(walls: WallMap) {
    const { bodyLow } = TUNING, { radius, circles, body, roof } = this.vehicle, bodyHigh = roof - 0.14;
    this.impact = 0;
    for (const offset of circles) {
      const ox = -Math.sin(this.yaw) * offset, oz = -Math.cos(this.yaw) * offset;
      const y = this.y + this.slope * offset; // on a hill the nose of a long van is higher or lower than its middle
      walls.near(this.x + ox, this.z + oz, radius + 0.1, (x0, z0, x1, z1, bottom, top) => {
        if (top < y + bodyLow || bottom > y + bodyHigh) return;
        const cx = this.x + ox, cz = this.z + oz, ex = x1 - x0, ez = z1 - z0;
        const t = Math.max(0, Math.min(1, ((cx - x0) * ex + (cz - z0) * ez) / (ex * ex + ez * ez || 1))); // a few walls have no length
        const nx = cx - (x0 + ex * t), nz = cz - (z0 + ez * t);
        const d = Math.hypot(nx, nz);
        if (d >= radius || d < 1e-6) return;
        this.push('wall', nx / d, nz / d, radius - d, ox, oz);
      });
    }
    walls.poles?.(this.x, this.z, body[1] + 0.95, (x, z, bottom, top, thing) => {
      const y = this.y - this.slope * ((x - this.x) * Math.sin(this.yaw) + (z - this.z) * Math.cos(this.yaw));
      if (top > y + bodyLow && bottom < y + bodyHigh) this.hitPost(x, z, thing);
    });
  }

  /** A post, or something else that is as good as round, against the outline of the car, a box with round corners. The circles would let it sink into the doors. */
  private hitPost(x: number, z: number, thing?: Breakable) {
    const { corner, post } = TUNING, { body: [wide, long] } = this.vehicle, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), ox = x - this.x, oz = z - this.z;
    // where it is, seen from the car: to the right and to the back
    const right = ox * cos - oz * sin, back = ox * sin + oz * cos, w = wide - corner, l = long - corner;
    let nr = Math.max(-w, Math.min(w, right)) - right, nb = Math.max(-l, Math.min(l, back)) - back;
    const d = Math.hypot(nr, nb);
    let deep = corner + (thing ? MAKES[thing.make].thick : post) - d;
    if (deep <= 0) return;
    if (d > 1e-4) { nr /= d; nb /= d; } else if (w - Math.abs(right) < l - Math.abs(back)) { // well inside: out through the nearest side
      nr = -Math.sign(right) || 1; nb = 0; deep += w - Math.abs(right);
    } else { nr = 0; nb = -Math.sign(back) || 1; deep += l - Math.abs(back); }
    const nx = nr * cos + nb * sin, nz = nb * cos - nr * sin, into = -(this.vx + this.yawRate * oz) * nx - (this.vz - this.yawRate * ox) * nz;
    if (thing && into >= enough(thing.make, this.vehicle.weight)) this.smash(thing, nx, nz, into, ox, oz); else this.push('post', nx, nz, deep, ox, oz);
  }

  /** Drives through something, and loses a little speed. */
  private smash(thing: Breakable, nx: number, nz: number, into: number, ox: number, oz: number) {
    const { inertia, weight } = this.vehicle, slower = TUNING.smash * enough(thing.make, weight);
    thing.down = true;
    this.broke.push({ thing, vx: this.vx, vz: this.vz, hard: into });
    this.vx += nx * slower; this.vz += nz * slower;
    this.yawRate += (0.5 * (oz * nx - ox * nz) * slower) / inertia;
    if (slower > this.impact) { this.impact = slower; this.struck = 'post'; }
  }

  /** Something solid touches the car at ox, oz from its middle. Moves the car out of it, along nx, nz, and turns it. */
  private push(what: 'wall' | 'post', nx: number, nz: number, deep: number, ox: number, oz: number) {
    this.x += nx * deep;
    this.z += nz * deep;
    // speed of this part of the car into it, including rotation
    const vn = (this.vx + this.yawRate * oz) * nx + (this.vz - this.yawRate * ox) * nz;
    if (vn >= 0) return;
    const arm = oz * nx - ox * nz;
    const { inertia } = this.vehicle, j = (-(1 + TUNING.bounce) * vn) / (1 + (arm * arm) / inertia);
    this.vx += nx * j; this.vz += nz * j;
    this.yawRate += (arm * j) / inertia;
    const scrape = 1 - Math.min(0.25, 0.03 * j); // rubbing along a wall costs a little speed
    this.vx *= scrape; this.vz *= scrape;
    if (-vn > this.impact) { this.impact = -vn; this.struck = what; }
  }
}
