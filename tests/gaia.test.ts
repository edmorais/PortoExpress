// Old Gaia is low, with rows of tiled roofs, and what stands on or hangs over the water is in its place: the wine boats, the
// cable car, and the frames of the bridge at the harbour of Leixões.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roads, terrain, walls, water } from './city.ts';
import { flat, triangles } from './shapes.ts';
import { isLandmark } from '../src/city/tileFormat.ts';
import { TUNING } from '../src/car/physics.ts';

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
