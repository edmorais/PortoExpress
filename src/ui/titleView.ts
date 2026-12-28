/** What is behind the title: the riverside of Gaia with the car on it, and the Dom Luís I bridge and Ribeira across the river. */
import type { PerspectiveCamera } from 'three';

/** Where the camera stands, in metres east and south on the map, and where it looks: degrees from the north to the east. */
const STAND = [1977, 2751.5], LOOKS = (39 * Math.PI) / 180;
/** A place seen from there. ahead, aside: metres forward, and to the right. */
const spot = (ahead: number, aside: number) => ({ x: STAND[0] + Math.sin(LOOKS) * ahead + Math.cos(LOOKS) * aside, z: STAND[1] - Math.cos(LOOKS) * ahead + Math.sin(LOOKS) * aside });

/** Where the car stands: on the wide pavement, half turned towards the camera. high: just above the ground there. */
export const PARKED = { ...spot(15.4, 5.6), yaw: (98 * Math.PI) / 180, high: 3 };
/** Gulls that circle in the picture: where, how high above the pavement and how wide. */
export const GULLS = [{ ...spot(23, 5.5), high: 9.4, round: 4 }, { ...spot(32, 12), high: 11.5, round: 5 }, { ...spot(44, 7), high: 10.5, round: 8 }, { ...spot(70, 2), high: 14, round: 12 }];
/** The evening light suits the city best. */
export const EVENING = 18.6;

/** The view is made for a screen of this shape. On a narrower one, everything is as wide as here, with more sky and pavement. */
const SHAPE = 16 / 9, UP = 41;

/** Moves the camera a little all the time. time: seconds since the title appeared. ground: how high the pavement is. x, y: the mouse, from -1 to 1. */
export function titleView(camera: PerspectiveCamera, time: number, ground: number, x = 0, y = 0, calm = false) {
  const drift = calm ? 0 : 1, near = calm ? 0 : Math.exp(-time * 0.55), aspect = camera.aspect;
  const from = spot(-2.6 * near + drift * 0.3 * Math.sin(time * 0.13), drift * (0.5 * Math.sin(time * 0.17) + x * 0.25)), to = spot(100, drift * (1.2 * Math.sin(time * 0.11) + x * 1.6));
  camera.fov = (2 * Math.atan(Math.tan((UP * Math.PI) / 360) * Math.max(1, SHAPE / aspect)) * 180) / Math.PI;
  camera.updateProjectionMatrix();
  camera.position.set(from.x, ground + 3.6 + drift * (0.16 * Math.sin(time * 0.21) - y * 0.15) + near * 0.9, from.z);
  camera.lookAt(to.x, ground + 8 + near * 3, to.z);
}
