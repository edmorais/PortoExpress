import type { WallMap } from '../city/walls.ts';

/** Anything that knows how high the road is under a point, looking down from height y. */
export interface Surface { surface(x: number, z: number, y: number): number }
export const FLAT: Surface = { surface: () => 0 };

export interface Controls { throttle: number; brake: number; steer: number; handbrake: boolean }

/** Arcade handling values. Metres, seconds, radians. */
export const TUNING = {
  wheelbase: 2.4,
  radius: 0.8, // three circles of this size stand in for the 3.9 m body
  circles: [-1.15, 0, 1.15],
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
  maxSteer: 0.62,
  steerSpeed: 4.5,
  yawResponse: 11,
  bounce: 0.15,
  stepUp: 0.5, // highest edge the car can climb
  gravity: 16,
  hillPull: 6,
  bodyLow: 0.35, // walls between these heights above the road stop the car
  bodyHigh: 1.3,
};

const approach = (v: number, target: number, step: number) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

/** Yaw 0 faces north (-z) and grows anticlockwise, as in Three.js. */
export class Car {
  x = 0; y = 0; z = 0; yaw = 0;
  /** Slope of the road along the car, positive uphill. */
  slope = 0;
  vy = 0;
  vx = 0; vz = 0; yawRate = 0;
  steer = 0; // front wheel angle, positive to the right
  /** 0 is empty, 1 is fully loaded: slower to pull away, stop and turn. */
  load = 0;
  /** Change in speed from the hardest hit in the last step, in m/s. */
  impact = 0;
  forwardAcceleration = 0;
  sideAcceleration = 0;
  sliding = false;

  get speed() { return -this.vx * Math.sin(this.yaw) - this.vz * Math.cos(this.yaw); }

  place(x: number, z: number, yaw: number, y = 0) {
    Object.assign(this, { x, y, z, yaw, vy: 0, slope: 0, vx: 0, vz: 0, yawRate: 0, steer: 0, impact: 0 });
  }

  step(dt: number, input: Controls, walls: WallMap, road: Surface = FLAT) {
    const T = TUNING, heavy = 1 - 0.3 * this.load;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = -fz, rz = fx;
    let forward = this.vx * fx + this.vz * fz;
    let side = this.vx * rx + this.vz * rz;
    const speed = Math.abs(forward), before = forward;

    // engine, brakes and drag
    if (input.throttle > 0) {
      if (forward < -0.3) forward = Math.min(0, forward + T.braking * heavy * input.throttle * dt);
      else forward += T.acceleration * heavy * input.throttle * Math.max(0, 1 - (forward / T.topSpeed) ** 2) * dt;
    }
    if (input.brake > 0) {
      if (forward > 0.3) forward = Math.max(0, forward - T.braking * heavy * input.brake * dt);
      else forward = Math.max(-T.reverseSpeed, forward - T.reverseAcceleration * heavy * input.brake * dt);
    }
    const idle = input.throttle === 0 && input.brake === 0;
    forward = approach(forward, 0, (T.rolling + (idle ? T.coasting : 0) + (input.handbrake ? T.handbrakeDrag : 0)) * dt);

    if (speed > 0.3 || !idle) forward -= T.hillPull * this.slope * dt;

    // steering: the faster you go, the less the wheels turn
    const grip = input.handbrake ? T.handbrakeGrip : T.grip;
    const limit = Math.min(T.maxSteer, Math.atan((T.wheelbase * T.grip * 1.15) / Math.max(1, speed * speed)));
    this.steer = approach(this.steer, input.steer * limit, T.steerSpeed * limit * dt);
    const wanted = (-forward / T.wheelbase) * Math.tan(this.steer) * (input.handbrake ? 1.5 : 1);
    this.yawRate += (wanted - this.yawRate) * Math.min(1, T.yawResponse * heavy * dt);

    // tyres resist sliding sideways, up to their grip
    const slip = Math.abs(side);
    side = approach(side, 0, grip * dt);
    this.sliding = slip > 1.5;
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

  /** Keeps the car on the road surface, or lets it fall. */
  private follow(dt: number, road: Surface) {
    const T = TUNING, reach = this.y + T.stepUp;
    const ground = road.surface(this.x, this.z, reach);
    const grounded = this.vy === 0 && this.y - ground < 0.2;
    if (!grounded) this.vy -= T.gravity * dt;
    if (grounded || this.y + this.vy * dt <= ground) {
      if (this.vy < -3) this.impact = Math.max(this.impact, -this.vy * 0.6);
      this.y = ground;
      this.vy = 0;
    } else this.y += this.vy * dt;
    const fx = -Math.sin(this.yaw) * 1.3, fz = -Math.cos(this.yaw) * 1.3;
    const front = road.surface(this.x + fx, this.z + fz, reach), back = road.surface(this.x - fx, this.z - fz, reach);
    const slope = this.vy === 0 && Math.abs(front - back) < 1.2 ? (front - back) / 2.6 : 0;
    this.slope += (slope - this.slope) * Math.min(1, 12 * dt);
  }

  private collide(walls: WallMap) {
    const { radius, circles, bounce, bodyLow, bodyHigh } = TUNING;
    this.impact = 0;
    for (const offset of circles) {
      const ox = -Math.sin(this.yaw) * offset, oz = -Math.cos(this.yaw) * offset;
      walls.near(this.x + ox, this.z + oz, radius + 0.1, (x0, z0, x1, z1, bottom, top) => {
        if (top < this.y + bodyLow || bottom > this.y + bodyHigh) return;
        const cx = this.x + ox, cz = this.z + oz, ex = x1 - x0, ez = z1 - z0;
        const t = Math.max(0, Math.min(1, ((cx - x0) * ex + (cz - z0) * ez) / (ex * ex + ez * ez)));
        let nx = cx - (x0 + ex * t), nz = cz - (z0 + ez * t);
        const d = Math.hypot(nx, nz);
        if (d >= radius || d < 1e-6) return;
        nx /= d; nz /= d;
        this.x += nx * (radius - d);
        this.z += nz * (radius - d);
        // speed of this part of the car into the wall, including rotation
        const vn = (this.vx + this.yawRate * oz) * nx + (this.vz - this.yawRate * ox) * nz;
        if (vn >= 0) return;
        const arm = oz * nx - ox * nz;
        const j = (-(1 + bounce) * vn) / (1 + (arm * arm) / 1.6);
        this.vx += nx * j; this.vz += nz * j;
        this.yawRate += (arm * j) / 1.6;
        const scrape = 1 - Math.min(0.25, 0.03 * j); // rubbing along a wall costs a little speed
        this.vx *= scrape; this.vz *= scrape;
        this.impact = Math.max(this.impact, -vn);
      });
    }
  }
}
