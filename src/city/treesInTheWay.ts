/** Finds the tree that hides the player's car from the camera. It is not drawn until its place is out of the picture, so that it neither flickers nor comes back in view. */
import { Frustum, Matrix4, Sphere, type PerspectiveCamera } from 'three';
import { UNIT } from './tileFormat.ts';
import type { Grove } from './trees.ts';

type P3 = [number, number, number];
/** What the camera has to see. body: half its width and half its length. */
export interface Seen { x: number; y: number; z: number; yaw: number; body: readonly [number, number]; roof: number }
/** Where a tree stands, and its sizes: see treeForms.ts. radius: of the egg that fits its crown best. thick: the radius of its trunk. lean: how far the crown is to the side, in metres. */
export interface Stands { root: P3; trunk: number; radius: number; height: number; thick: number; lean: [number, number] }

/** A tree is in the way if it hides this share of the car. */
export const MUCH = 0.2;
/** Trees further than this from the line between the camera and the car are not looked at. */
const REACH = 10;

/** Nine places on the back and the roof of a car. */
export function places({ x, y, z, yaw, body: [w, l], roof }: Seen): P3[] {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return [[0.35, 1], [0.95, 0.5], [0.95, -0.3]].flatMap(([up, back]) => [-0.85, 0, 0.85].map((side): P3 => [x + c * side * w + s * back * l, y + up * roof, z - s * side * w + c * back * l]));
}

/** Whether a tree stands between two places. Its crown counts as an egg, and its trunk as a post. */
function between(eye: P3, to: P3, { root, trunk, radius, height, thick, lean }: Stands): boolean {
  const way = [to[0] - eye[0], to[1] - eye[1], to[2] - eye[2]], tall = height * 0.46;
  const wx = way[0] / radius, wy = way[1] / tall, wz = way[2] / radius, cx = (root[0] + lean[0] - eye[0]) / radius, cy = (root[1] + trunk + 0.46 * height - eye[1]) / tall, cz = (root[2] + lean[1] - eye[2]) / radius;
  let t = Math.max(0, Math.min(1, (cx * wx + cy * wy + cz * wz) / (wx * wx + wy * wy + wz * wz)));
  if ((cx - wx * t) ** 2 + (cy - wy * t) ** 2 + (cz - wz * t) ** 2 < 1) return true;
  const x = root[0] - eye[0], z = root[2] - eye[2];
  t = Math.max(0, Math.min(1, (x * way[0] + z * way[2]) / (way[0] ** 2 + way[2] ** 2)));
  const y = eye[1] + way[1] * t;
  return y > root[1] && y < root[1] + trunk + 0.3 * height && Math.hypot(x - way[0] * t, z - way[2] * t) < thick;
}
/** How much of the car a tree hides, 0 to 1. */
export const hides = (eye: P3, car: P3[], tree: Stands) => car.reduce((n, p) => n + +between(eye, p, tree), 0) / car.length;

export class TreesInTheWay {
  readonly gone: { grove: Grove; i: number }[] = [];
  private frustum = new Frustum();
  private view = new Matrix4();
  private ball = new Sphere();

  /** Before every picture. near: the trees around the car. car: what has to be seen, or null for nothing. */
  look(near: Iterable<Grove>, camera: PerspectiveCamera, car: Seen | null) {
    if (!car) { for (const { grove, i } of this.gone.splice(0)) grove.hide(i, false); return; }
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let k = this.gone.length - 1; k >= 0; k--) {
      const { grove, i } = this.gone[k], { root, trunk, radius, height } = grove.stands(i), tall = trunk + height;
      this.ball.center.set(root[0], root[1] + tall / 2, root[2]); this.ball.radius = tall / 2 + radius * 1.5;
      if (!this.frustum.intersectsSphere(this.ball)) { grove.hide(i, false); this.gone.splice(k, 1); }
    }
    const { x, y, z } = camera.position, eye: P3 = [x, y, z], car9 = places(car);
    const x0 = Math.min(x, car.x) - REACH, x1 = Math.max(x, car.x) + REACH, z0 = Math.min(z, car.z) - REACH, z1 = Math.max(z, car.z) + REACH;
    for (const grove of near) {
      const { plants } = grove, [ox, oz] = grove.origin, a = (x0 - ox) / UNIT, b = (x1 - ox) / UNIT, c = (z0 - oz) / UNIT, d = (z1 - oz) / UNIT;
      for (let i = 0; i < plants.length; i += 4) {
        if (plants[i] < a || plants[i] > b || plants[i + 2] < c || plants[i + 2] > d || grove.hidden(i / 4) || hides(eye, car9, grove.stands(i / 4)) < MUCH) continue;
        grove.hide(i / 4, true);
        this.gone.push({ grove, i: i / 4 });
      }
    }
  }
}
