import type { PerspectiveCamera } from 'three';
import type { WallMap } from './city/walls.ts';

export type View = 'chase' | 'bonnet';

export class CameraRig {
  view: View = 'chase';
  private yaw = 0;
  private distance = 6;
  private height = 0;
  private camera: PerspectiveCamera;

  constructor(camera: PerspectiveCamera) { this.camera = camera; }

  toggle() { this.view = this.view === 'chase' ? 'bonnet' : 'chase'; }
  snap(yaw: number) { this.yaw = yaw; this.distance = 6; }

  /** look: -1 to 1, turns the view to the side for as long as it is held. */
  update(dt: number, x: number, y: number, z: number, slope: number, yaw: number, speed: number, look: number, walls: WallMap, ground: (x: number, z: number) => number) {
    this.height += (y - this.height) * (Math.abs(y - this.height) > 4 ? 1 : 1 - Math.exp(-9 * dt));
    const cam = this.camera, h = this.height, fast = Math.min(1, Math.abs(speed) / 40);
    const fov = (this.view === 'chase' ? 58 : 66) + 14 * fast;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, 4 * dt); cam.updateProjectionMatrix(); }

    if (this.view === 'bonnet') {
      this.yaw = yaw;
      const a = yaw - look * 1.6;
      cam.position.set(x - Math.sin(yaw) * 0.55, y + 1.22, z - Math.cos(yaw) * 0.55);
      cam.lookAt(cam.position.x - Math.sin(a) * 10, y + 1.0 + slope * 10, cam.position.z - Math.cos(a) * 10);
      return;
    }
    const turn = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += turn * (1 - Math.exp(-5 * dt));
    const a = this.yaw - look * 2.6, sx = Math.sin(a), sz = Math.cos(a), full = 5.6 + 1.6 * fast;
    // come closer when a building is in the way, and ease back out afterwards
    let clear = 1;
    for (const side of [-0.35, 0, 0.35]) {
      clear = Math.min(clear, walls.firstHit(x, z, x + sx * (full + 0.5) + sz * side, z + sz * (full + 0.5) - sx * side, h + 2.2));
    }
    const room = Math.max(1.6, clear * (full + 0.5) - 0.5);
    // at once when a wall is in between, because walls cannot be seen from inside
    this.distance = room < full - 0.01 && room < this.distance ? room : this.distance + (room - this.distance) * (1 - Math.exp(-3 * dt));
    const near = 1 - (this.distance - 1.6) / (full - 1.6);
    cam.position.set(x + sx * this.distance, h + 2.35 + 0.9 * Math.max(0, near) - slope * this.distance * 0.7, z + sz * this.distance);
    cam.position.y = Math.max(cam.position.y, ground(cam.position.x, cam.position.z) + 0.9);
    cam.lookAt(x - sx * 3, h + 1.0 + slope * 2, z - sz * 3);
  }
}
