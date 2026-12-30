import type { PerspectiveCamera } from 'three';
import { FIRST, VEHICLES } from './car/vehicles.ts';
import type { Ground } from './city/ground.ts';
import type { WallMap } from './city/walls.ts';

/** In the order in which the key goes through them. far: further back. high: from above the houses. */
export const VIEWS = ['chase', 'far', 'high', 'bonnet'] as const;
export type View = (typeof VIEWS)[number];

/** The view from further back: how many times as far and as high as the usual one. */
const FAR = { back: 2.35, up: 2.3 };
/** The view from above: metres behind and above the car, and how much more at full speed. */
const HIGH = { back: 12, up: 37, faster: 9 };
/** How high the camera wants to be: 0 behind the car, 1 further back, 2 above the houses. */
const LIFT: Record<View, number> = { chase: 0, far: 1, high: 2, bonnet: 0 };
/** Something this far above the road is a ceiling. */
const CEILING = 2.8;
/** And if it is no higher than this, the camera has to bend down. */
const LOW = 4;

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class CameraRig {
  view: View = 'chase';
  /** From where to look at what the player drives. */
  seat = VEHICLES[FIRST].view;
  private yaw = 0;
  private distance = 6;
  private height = 0;
  /** Where between the views the camera is, see LIFT. null: there at once. */
  private lift: number | null = null;
  /** Seconds since there was last something above the road. */
  private open = 1;
  /** Seen from above: how much of the way back is left, so that no house is in between. */
  private back = 1;
  private camera: PerspectiveCamera;

  constructor(camera: PerspectiveCamera) { this.camera = camera; }

  toggle() { this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]; }
  snap(yaw: number) { this.yaw = yaw; this.distance = this.seat.far * (this.view === 'far' ? FAR.back : 1) + 0.4; this.lift = null; this.back = 1; }

  /** look: -1 to 1, turns the view to the side for as long as it is held. */
  update(dt: number, x: number, y: number, z: number, slope: number, yaw: number, speed: number, look: number, walls: WallMap, ground: Ground) {
    this.height += (y - this.height) * (Math.abs(y - this.height) > 4 ? 1 : ease(9, dt));
    const cam = this.camera, { far, up, eye: [ahead, eyes] } = this.seat, h = this.height, fast = Math.min(1, Math.abs(speed) / 40);
    const fov = (this.view === 'bonnet' ? 66 : 58) + 14 * fast;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, 4 * dt); cam.updateProjectionMatrix(); }

    if (this.view === 'bonnet') {
      this.yaw = yaw;
      this.lift = 0;
      const a = yaw - look * 1.6;
      cam.position.set(x - Math.sin(yaw) * ahead, y + eyes + slope * ahead, z - Math.cos(yaw) * ahead);
      cam.lookAt(cam.position.x - Math.sin(a) * 10, y + eyes - 0.22 + slope * (10 + ahead), cam.position.z - Math.cos(a) * 10);
      return;
    }
    const turn = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += turn * ease(mix(5, 3, Math.min(1, (this.lift ?? 0) / 2)), dt); // from above, the whole city turns
    const a = this.yaw - look * 2.6, sx = Math.sin(a), sz = Math.cos(a);

    // in tunnels and below bridges, only the usual view shows the car: down in time, and up again when all of it is behind
    let lift = LIFT[this.view];
    const start = this.lift === null;
    if (lift || this.lift) {
      const covered = this.covered(x, y, z, sx, sz, far * FAR.back + 3, ground) || this.covered(x, y, z, -Math.sin(yaw), -Math.cos(yaw), 6 + Math.max(0, speed) * 0.8, ground);
      this.open = covered ? 0 : this.open + dt;
      if (covered || (this.open < 0.3 && !start)) lift = 0;
    }
    if (this.lift === null || Math.abs(lift - this.lift) < 0.002) this.lift = lift;
    else this.lift += (lift - this.lift) * ease(lift < this.lift ? 6 : 2.5, dt);
    const low = Math.min(1, this.lift), high = Math.max(0, this.lift - 1);

    const full = mix(far + 1.6 * fast, far * FAR.back + 3 * fast, low), above = up * mix(1, FAR.up, low);
    // come closer when a building is in the way, and ease back out afterwards
    let clear = 1;
    for (const side of [-0.35, 0, 0.35]) {
      clear = Math.min(clear, walls.firstHit(x, z, x + sx * (full + 0.5) + sz * side, z + sz * (full + 0.5) - sx * side, h + up - 0.15, h + above - 0.15));
    }
    const room = Math.max(1.6, clear * (full + 0.5) - 0.5);
    // at once when a wall is in between, because walls cannot be seen from inside
    this.distance = room < full - 0.01 && room < this.distance && high < 0.5 ? room : this.distance + (room - this.distance) * ease(3, dt);
    const near = Math.max(0, 1 - (this.distance - 1.6) / (full - 1.6));
    let back = this.distance, rise = above + Math.max(0.4, 3.25 - up) * near - slope * this.distance * 0.7;
    if (high) {
      // further over the car when a house is in the way
      const top = HIGH.up + HIGH.faster * fast, behind = HIGH.back + HIGH.faster * 0.3 * fast;
      let most = 1;
      while (most > 0.1 && walls.firstHit(x, z, x + sx * behind * most, z + sz * behind * most, h + 1.5, h + top) < 1) most -= 0.2;
      this.back += (most - this.back) * (start ? 1 : ease(most < this.back ? 6 : 1.5, dt));
      back = mix(back, behind * this.back, high);
      rise = mix(rise, top, high);
    }
    cam.position.set(x + sx * back, h + rise, z + sz * back);
    cam.position.y = Math.max(cam.position.y, ground.surface(cam.position.x, cam.position.z, low > 0.5 ? cam.position.y + 2 : y + 1.5) + 0.9);
    // and below a low ceiling, as in a car park. What is found first can be the floor on top of it
    const { x: cx, z: cz } = cam.position;
    if (ground.drawn(x, z, y + LOW) > y + 2) for (let k = 0, floor = ground.drawn(cx, cz, y + 1.5); k < 2; k++) {
      const top = ground.drawn(cx, cz, cam.position.y + 0.3);
      if (top > floor + 2) cam.position.y = Math.min(cam.position.y, top - 0.35);
    }
    const front = mix(mix(3, 5, low), 7 + 9 * fast, high);
    cam.lookAt(x - sx * front, h + 1 + (up - 2.35) * 0.55 * (1 - high) + slope * mix(2, front, high), z - sz * front);
  }

  /** Whether there is a ceiling over the road, from the car up to so many metres in a direction. */
  private covered(x: number, y: number, z: number, dx: number, dz: number, reach: number, ground: Ground): boolean {
    let floor = y;
    for (let d = 0; d <= reach; d += 3) {
      const h = ground.drawn(x + dx * d, z + dz * d, floor + 1.5);
      if (h < floor - 3) return false; // over the edge, or a wall of rock: no road goes on here
      floor = h;
      if (ground.drawn(x + dx * d, z + dz * d, floor + 60) > floor + CEILING) return true;
    }
    return false;
  }
}
