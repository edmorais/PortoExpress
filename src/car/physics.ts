import type { WallMap } from '../city/walls.ts';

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
};

const approach = (v: number, target: number, step: number) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

/** Yaw 0 faces north (-z) and grows anticlockwise, as in Three.js. */
export class Car {
  x = 0; z = 0; yaw = 0;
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

  place(x: number, z: number, yaw: number) {
    Object.assign(this, { x, z, yaw, vx: 0, vz: 0, yawRate: 0, steer: 0, impact: 0 });
  }

  step(dt: number, input: Controls, walls: WallMap) {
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
  }

  private collide(walls: WallMap) {
    const { radius, circles, bounce } = TUNING;
    this.impact = 0;
    for (const offset of circles) {
      const ox = -Math.sin(this.yaw) * offset, oz = -Math.cos(this.yaw) * offset;
      walls.near(this.x + ox, this.z + oz, radius + 0.1, (x0, z0, x1, z1) => {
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
