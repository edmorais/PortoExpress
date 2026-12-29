// Old Gaia is low, with rows of tiled roofs, and what stands on or hangs over the water is in its place: the wine boats, the
// cable car, and the frames of the bridge at the harbour of Leixões.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ground, limit, roads, terrain, walls, water } from './city.ts';
import { flat, triangles } from './shapes.ts';
import { isLandmark } from '../src/city/tileFormat.ts';
import { Car, TUNING } from '../src/car/physics.ts';

test('old Gaia has low roofs, most of them tiled and sloping', () => {
  let all = 0, high = 0, sloping = 0;
  triangles('buildings', [1300, 2780, 2200, 3040], (a, b, c) => {
    const { area, slope } = flat(a, b, c);
    if (area < 0.5) return;
    const above = Math.min(a[1], b[1], c[1]) - terrain.at((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3);
    if (above < 2) return;
    all += area; if (above > 15) high += area; if (slope > 0.15 && slope < 1) sloping += area;
  });
  console.log(`old Gaia: ${(all / 1e4).toFixed(1)} ha of roofs, ${((high / all) * 100).toFixed(0)}% higher than 15 m, ${((sloping / all) * 100).toFixed(0)}% sloping`);
  assert.ok(all > 5e4 && high / all < 0.15 && sloping / all > 0.6);
});

test('the houses along the whole old bank are low, with tiled roofs', () => {
  // from the ferry at Afurada to the start of the lodges, and below the monastery
  for (const [name, box] of [['opposite Massarelos', [780, 2210, 1300, 2700]], ['opposite Miragaia', [1300, 2640, 1900, 2800]], ['below the monastery', [2110, 2700, 2300, 2960]]] as const) {
    let all = 0, high = 0, sloping = 0;
    triangles('buildings', [...box], (a, b, c) => {
      const { area, slope } = flat(a, b, c), above = Math.min(a[1], b[1], c[1]) - terrain.at((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3);
      if (area < 0.5 || above < 2) return;
      all += area; if (above > 15) high += area; if (slope > 0.15 && slope < 1) sloping += area;
    });
    console.log(`${name}: ${(all / 1e4).toFixed(1)} ha of roofs, ${((high / all) * 100).toFixed(0)}% higher than 15 m, ${((sloping / all) * 100).toFixed(0)}% sloping`);
    assert.ok(all > 3000 && high / all < 0.2 && sloping / all > 0.5, name);
  }
});

test('the wine boats float on the river', () => {
  let count = 0, dry = 0, low = Infinity, top = -Infinity;
  triangles('structures', [1860, 2660, 2060, 2760], (a, b, c, code) => {
    const x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3, y = Math.max(a[1], b[1], c[1]);
    if (!isLandmark(code) || y > 12) return; // the cable car passes above them
    count++; if (!water.at(x, z)) dry++;
    low = Math.min(low, a[1], b[1], c[1]); top = Math.max(top, y);
  });
  console.log(`wine boats: ${count} triangles from ${low.toFixed(1)} to ${top.toFixed(1)} m, ${dry} of them not over water`);
  assert.ok(count > 3000 && dry === 0 && low < -2 && top > 5);
});

test('the cable car hangs above the roofs and streets', () => {
  // each rope as short thin triangles: how far they are above the ground, away from the stations and the masts
  let count = 0, least = Infinity;
  const posts = [[1696, 2822], [1702, 2813], [1824, 2799], [2216, 2755], [2232, 2748]];
  triangles('structures', [1700, 2735, 2230, 2830], (a, b, c, code) => {
    if (!isLandmark(code)) return;
    const long = Math.max(Math.hypot(a[0] - b[0], a[2] - b[2]), Math.hypot(b[0] - c[0], b[2] - c[2]));
    const [x, y, z] = [(a[0] + b[0] + c[0]) / 3, Math.min(a[1], b[1], c[1]), (a[2] + b[2] + c[2]) / 3];
    if (long < 8 || y < terrain.at(x, z) + 1 || posts.some(([px, pz]) => Math.hypot(x - px, z - pz) < 16)) return;
    count++; least = Math.min(least, y - terrain.at(x, z));
  });
  console.log(`cable car: ${count} long triangles, the lowest is ${least.toFixed(1)} m above the ground`);
  assert.ok(count > 40 && least > 9);
});

test('the bridge at the harbour has two frames beside the road, and no pillar where ships pass', () => {
  const s = [-4826, -2867], n = [-4893, -2944];
  for (const [x, z] of [s, n]) {
    let top = -Infinity;
    triangles('structures', [x - 12, z - 12, x + 12, z + 12], (a, _b, _c, code) => { if (isLandmark(code)) top = Math.max(top, a[1]); });
    assert.ok(top > 30 && top < 38, `a frame is ${top.toFixed(1)} m high`);
    const road = roads.nearest(x, z, 12, false, 7)!;
    // the lanes are free, and the legs stop a car beside them
    const [ux, uz] = [(n[0] - s[0]) / 102, (n[1] - s[1]) / 102], hit = (o: number) => {
      let found = false; const px = road.x - uz * o, pz = road.z + ux * o;
      walls.near(px, pz, 1, (ax, az, bx, bz, bottom, up) => {
        const ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez)));
        if (up > road.y + TUNING.bodyLow && bottom < road.y + TUNING.bodyHigh && Math.hypot(px - ax - ex * u, pz - az - ez * u) < 1) found = true;
      });
      return found;
    };
    for (const o of [-3, -1.5, 0, 1.5, 3]) assert.ok(!hit(o), `something stands on the road at ${o} m`);
  }
  let below = 0;
  triangles('structures', [-4884, -2936, -4836, -2876], (a, b, c, code) => { if (!isLandmark(code) && Math.min(a[1], b[1], c[1]) < 0 && Math.max(a[1], b[1], c[1]) > 4) below++; });
  assert.equal(below, 0, 'a pillar in the channel');
});

test('a car can climb to the terrace of Serra do Pilar, and not fall from it', () => {
  // up the ramp along the wall. Then from the terrace against its edge, every few metres: tools/terraces.py
  const drive = (car: Car, tx: number, tz: number, seconds: number, speed: number) => {
    for (let t = 0; t < seconds && Math.hypot(tx - car.x, tz - car.z) > 2; t += 1 / 60) {
      const want = Math.atan2(car.x - tx, car.z - tz), off = Math.atan2(Math.sin(want - car.yaw), Math.cos(want - car.yaw));
      car.step(1 / 60, { throttle: car.speed < speed ? 1 : 0, brake: car.speed > speed + 2 ? 1 : 0, steer: Math.max(-1, Math.min(1, -off * 3)), handbrake: false }, walls, ground);
    }
    return Math.hypot(tx - car.x, tz - car.z);
  };
  const way = [[2367, 2919], [2362.6, 2903.4], [2358.8, 2883], [2356.7, 2860], [2354.6, 2838], [2352.2, 2822], [2348.5, 2802], [2343.5, 2785], [2338, 2766], [2334, 2745], [2330, 2720]];
  const car = new Car();
  car.place(2373.5, 2936, Math.atan2(2373.5 - 2367, 2936 - 2919), terrain.at(2373.5, 2936));
  for (const [x, z] of way) { assert.ok(limit.inside(x, z), `${x},${z} is outside the limit`); const left = drive(car, x, z, 8, 8); assert.ok(left < 2.5, `stuck at ${car.x.toFixed(1)},${car.y.toFixed(1)},${car.z.toFixed(1)}, ${left.toFixed(1)} m before ${x},${z}`); }
  assert.ok(Math.abs(car.y - 50.4) < 0.3, `the terrace is at ${car.y.toFixed(1)} m`);
  // the junction at the foot of the ramp stays level, and so does the avenue below the wall
  for (const [x, z] of [[2345, 2932], [2355, 2922], [2338, 2925], [2366, 2935], [2330, 2915], [2330, 2895]]) assert.ok(Math.abs(terrain.at(x, z) - 38.2) < 1.6, `the street at ${x},${z} is at ${terrain.at(x, z).toFixed(1)} m`);
  for (let z = 2765; z < 2890; z += 5) assert.ok(Math.abs(terrain.at(2331, z) - terrain.at(2318, z)) < 1, `a mound or a hole beside the avenue at ${z}`);
  const edge = [[2340, 2690], [2318, 2697], [2305, 2706], [2309, 2725], [2314, 2748], [2322, 2762], [2328, 2775], [2333, 2790], [2340, 2815], [2344, 2840], [2347, 2865]];
  const from = [[2334, 2712], [2330, 2716], [2326, 2720], [2326, 2728], [2328, 2740], [2333, 2748], [2340, 2776], [2345.6, 2792], [2351, 2817], [2354.8, 2840], [2357, 2865]];
  edge.forEach(([x, z], k) => {
    const c = new Car(), [fx, fz] = from[k], y = ground.surface(fx, fz, 60);
    c.place(fx, fz, Math.atan2(fx - x, fz - z), y);
    drive(c, x, z, 4, 14);
    assert.ok(c.y > y - 1.6, `fell from ${fx},${fz} to ${c.x.toFixed(1)},${c.y.toFixed(1)},${c.z.toFixed(1)}`);
  });
  console.log(`up the ramp to ${car.y.toFixed(1)} m, ${edge.length} attempts at the edge`);
});
