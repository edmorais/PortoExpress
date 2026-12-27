// Follows the car with every camera, through narrow streets, tunnels and below bridges, and checks that the car stays in view.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import { ground, manifest, roads, walls } from './city.ts';
import { CameraRig, VIEWS, type View } from '../src/camera.ts';
import { Autopilot } from '../src/car/autopilot.ts';
import { Car } from '../src/car/physics.ts';
import { PLACES, position } from '../src/places.ts';

const at = (id: string) => position(PLACES.find((p) => p.id === id)!, manifest.origin), DT = 1 / 60;
const ways = [['ribeira', 'aliados'], ['aliados', 'gaia'], ['foz', 'boavista'], ['antas', 'campanha'], ['matosinhos', 'foz']].map(([a, b]) => roads.route(at(a), at(b))!);
/** Along the VCI, below many bridges. */
const vci = roads.route({ x: -701, z: 989 }, { x: 4661, z: 1719 })!;

type Spot = { x: number; y: number; z: number };
/** Whether a wall or a ceiling is between the camera and the roof of the car. */
function hides(car: Spot, { x, y, z }: Spot) {
  if (walls.firstHit(car.x, car.z, x, z, car.y + 1.4, y) < 1) return true;
  for (let k = 1; k < 12; k++) { const f = k / 12; if (ground.surface(car.x + (x - car.x) * f, car.z + (z - car.z) * f, y) > car.y + 1.4 + (y - car.y - 1.4) * f + 0.1) return true; }
  return false;
}

function follow(view: View, route: [number, number][], cruise: number) {
  const cam = new PerspectiveCamera(58, 16 / 9), rig = new CameraRig(cam), car = new Car(), pilot = new Autopilot(route, cruise);
  car.place(...pilot.start, pilot.startYaw, roads.nearest(...pilot.start, 30)?.y);
  rig.view = view;
  rig.snap(car.yaw);
  let frames = 0, hidden = 0, longest = 0, now = 0, jumps = 0, high = 0, out = 0, last = [0, 0, 0], where = '';
  for (let t = 0; !pilot.done && t < 420; t += DT) {
    for (let k = 0; k < 2; k++) car.step(DT / 2, pilot.drive(car, DT / 2), walls, ground);
    rig.update(DT, car.x, car.y, car.z, car.slope, car.yaw, car.speed, 0, walls, ground);
    const { x, y, z } = cam.position, moved = Math.hypot(x - last[0] - car.vx * DT, z - last[2] - car.vz * DT);
    assert.ok(Number.isFinite(x + y + z), `${view}: the camera is nowhere`);
    if (frames++ && moved > 1.5) jumps++;
    last = [x, y, z];
    const blocked = hides(car, cam.position);
    now = blocked ? now + DT : 0;
    if (blocked) hidden++;
    if (now > longest) { longest = now; where = `${car.x.toFixed(0)},${car.z.toFixed(0)}`; }
    if (y - car.y > 25) high++;
    cam.updateMatrixWorld();
    const e = cam.matrixWorldInverse.elements, p = [0, 1, 2].map((i) => e[i] * car.x + e[i + 4] * (car.y + 0.7) + e[i + 8] * car.z + e[i + 12]), tall = Math.tan((cam.fov * Math.PI) / 360);
    if (p[2] > 0 || Math.abs(p[1] / p[2]) > tall * 0.95 || Math.abs(p[0] / p[2]) > tall * 1.6) out++;
  }
  assert.ok(pilot.done, `${view}: the car did not arrive`);
  return { frames, hidden: hidden / frames, longest, where, jumps, high: high / frames, out };
}

test('the key goes through all views and back to the first', () => {
  const rig = new CameraRig(new PerspectiveCamera()), seen = VIEWS.map(() => { rig.toggle(); return rig.view; });
  assert.deepEqual(seen, ['far', 'high', 'bonnet', 'chase']);
});

for (const view of ['chase', 'far', 'high'] as const) test(`the car stays in view: ${view}`, () => {
  for (const [i, route] of [...ways, vci].entries()) {
    const r = follow(view, route, i === ways.length ? 28 : 16);
    console.log(`${view} ${i}: hidden ${(100 * r.hidden).toFixed(2)}%, longest ${r.longest.toFixed(2)} s at ${r.where}, jumps ${r.jumps}, from above ${(100 * r.high).toFixed(0)}%, outside the picture ${r.out}`);
    assert.equal(r.out, 0, 'the car leaves the picture');
    assert.ok(r.hidden < 0.02 && r.longest < 1, `hidden for ${r.longest.toFixed(1)} s at ${r.where}`);
  }
});

test('houses do not hide the car in the narrow streets of the old town', () => {
  const n = roads.nodes;
  for (const view of ['chase', 'far', 'high'] as const) {
    let places = 0, hidden = 0;
    for (const e of roads.within(1500, 1500, 2500, 2500)) {
      const a = roads.edges[e * 2], b = roads.edges[e * 2 + 1], dx = n[b * 3] - n[a * 3], dz = n[b * 3 + 1] - n[a * 3 + 1];
      if (e % 3 || roads.covered[e] || Math.hypot(dx, dz) < 6) continue;
      for (const turn of [0, 0.7, -0.7, Math.PI]) { // also with the car across the street
        const x = n[a * 3] + dx / 2, z = n[a * 3 + 1] + dz / 2, y = ground.surface(x, z, (roads.y[a] + roads.y[b]) / 2 + 1), yaw = Math.atan2(-dx, -dz) + turn, cam = new PerspectiveCamera(58, 1.6), rig = new CameraRig(cam);
        rig.view = view;
        rig.snap(yaw);
        for (let k = 0; k < 60; k++) rig.update(DT, x, y, z, 0, yaw, 0, 0, walls, ground);
        places++;
        if (hides({ x, y, z }, cam.position)) hidden++;
      }
    }
    console.log(`${view}: hidden in ${hidden} of ${places} places`);
    assert.ok(places > 1000 && hidden < places * 0.01);
  }
});
