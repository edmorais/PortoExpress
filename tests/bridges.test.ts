// Drives over every road bridge across the Douro, and the ones at Leça and Cais das Pedras, both ways.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { follow, ground, roads, walls } from './city.ts';
import { Car } from '../src/car/physics.ts';
import { Autopilot } from '../src/car/autopilot.ts';

const DT = 1 / 120;
// a point on the bridge over the river, how far to drive on each side, and the lowest and highest road level allowed
const bridges: [string, number, number, number, number, number, boolean][] = [
  ['Arrábida, southbound', -336, 1737, 900, 39, 42, false],
  ['Arrábida, northbound', -326, 1730, 900, 39, 42, false],
  ['Infante, eastern side', 2904, 2393, 500, 42, 45, false],
  ['Infante, western side', 2892, 2365, 500, 42, 45, false],
  ['Freixo, southbound', 4637, 2327, 700, 19, 21, false],
  ['Freixo, northbound', 4657, 2391, 700, 19, 21, false],
  ['Luís I, lower deck', 2252, 2532, 200, 4, 7, true],
  ['Luís I, upper deck', 2245, 2503, 600, 36, 39, true],
  ['Cais das Pedras viaduct', 617, 1986, 300, 4, 7, true],
  ['Leça movable bridge', -4857, -2904, 300, 4, 7, true],
];

for (const [name, x, z, length, low, high, twoWay] of bridges) {
  test(`over the water: ${name}`, () => {
    const spot = roads.nearest(x, z, 8, false, (low + high) / 2)!;
    assert.ok(spot && Math.abs(spot.y - (low + high) / 2) < 3, 'no bridge here');
    const a = roads.edges[spot.edge * 2], b = roads.edges[spot.edge * 2 + 1];
    const path = [...follow(spot.edge, b, length).reverse(), ...follow(spot.edge, a, length)];
    for (const route of twoWay ? [path, [...path].reverse()] : [path]) {
      const pilot = new Autopilot(route), car = new Car();
      const [sx, sz] = pilot.start;
      car.place(sx, sz, pilot.startYaw, roads.nearest(sx, sz, 2)!.y);
      let t = 0, worst = 0, where = '', near = 99, level = 0, jolt = 0, bump = '', before = 0;
      while (!pilot.done && t < 400) {
        const y = car.y;
        car.step(DT, pilot.drive(car, DT), walls, ground);
        const climb = (car.y - y) / DT, at = `${car.x.toFixed(0)},${car.z.toFixed(0)},${car.y.toFixed(1)}`;
        if (t > 1 && Math.abs(climb - before) > jolt) { jolt = Math.abs(climb - before); bump = at; }
        before = climb;
        if (car.impact > worst) { worst = car.impact; where = at; }
        const d = Math.hypot(car.x - x, car.z - z);
        if (d < near) { near = d; level = car.y; }
        t += DT;
      }
      console.log(`bridge ${name}: ${(pilot.length / 1000).toFixed(1)} km in ${t.toFixed(0)} s, ${level.toFixed(1)} m above the river, largest step ${(jolt * DT * 100).toFixed(1)} cm at ${bump}, hits ${worst > 2 ? `${worst.toFixed(0)} m/s at ${where}` : 0}`);
      assert.ok(pilot.done, `stuck at ${car.x.toFixed(0)},${car.z.toFixed(0)},${car.y.toFixed(1)}`);
      assert.ok(pilot.length > length, `the route is only ${pilot.length.toFixed(0)} m long`);
      assert.ok(level > low && level < high, `${level.toFixed(1)} m above the river`);
      assert.ok(worst <= 2, `hit ${worst.toFixed(0)} m/s at ${where}`);
    }
  });
}
