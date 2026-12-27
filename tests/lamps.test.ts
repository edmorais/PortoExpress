// Checks that no street lamp stands on a road, or on a narrow strip between two roads, and that posts stop the car.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ground, lamps, limit, manifest, roads, tiles, walls } from './city.ts';
import { asphalt, Flat } from './flat.ts';
import { Car } from '../src/car/physics.ts';
import type { WallMap } from '../src/city/walls.ts';
import { seeded } from '../src/game/shift.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Parked } from '../src/traffic/parked.ts';
import { Path } from '../src/traffic/path.ts';

const size = manifest.tileSize, rolling = { throttle: 0, brake: 0, steer: 0, handbrake: false };

test('street lamps stand beside the road', () => {
  const sheets = new Map(tiles.map(([ix, iz, { ground: g }]) => [`${ix}_${iz}`, { g, ix, iz, flat: new Flat(g.position, g.index, Array.from({ length: g.index.length / 3 }, (_, i) => i * 3)) }]));
  const road = (x: number, z: number) => {
    const t = sheets.get(`${Math.floor(x / size)}_${Math.floor(z / size)}`), i = t ? t.flat.first(x - (t.ix + 0.5) * size, z - (t.iz + 0.5) * size) : -1;
    if (i < 0) return false;
    const c = t!.g.index[i] * 4;
    return asphalt(t!.g.color[c], t!.g.color[c + 1], t!.g.color[c + 2]);
  };
  let n = 0, hanging = 0;
  const on: [number, number][] = [], between: [number, number][] = [];
  for (const [ix, iz] of tiles) for (const l of lamps.tile(ix, iz)) {
    lamps.check(l);
    n++;
    if (l.onWall) { hanging++; continue; }
    if (road(l.x, l.z)) on.push([l.x, l.z]);
    else if ([1, 2, 3].some((d) => road(l.x - l.dx * d, l.z - l.dz * d)) && road(l.x + l.dx, l.z + l.dz)) between.push([l.x, l.z]);
  }
  console.log(`${n} lamps, ${hanging} of them on walls, ${on.length} on asphalt, ${between.length} on a narrow strip with a road or driveway behind it`);
  if (process.env.VERBOSE) for (const l of [on, between]) console.log('  ', l.filter((_, i) => i % Math.ceil(l.length / 30) === 0).map((v) => v.map((c) => c.toFixed(0)).join()).join(' | '));
  assert.ok(on.length < n * 0.002 && between.length < n * 0.002);
});

test('a post stops the car from every side, and never sinks into it', () => {
  const lone = { near() {}, poles: (_x: number, _z: number, _r: number, visit: (...a: number[]) => void) => visit(0, 0, 0, 4.4) } as unknown as WallMap;
  /** Metres from the post to the car's outline, less than 0 inside. */
  const gap = (car: Car) => { const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw), right = Math.abs(-car.x * cos + car.z * sin) - 0.8, back = Math.abs(-car.x * sin - car.z * cos) - 1.95; return right > 0 && back > 0 ? Math.hypot(right, back) : Math.max(right, back); };
  // the car moves towards the post, while it points another way by this angle: 0 is head on, 90 sideways; aside: how far off its middle
  for (const angle of [0, 20, 45, 90, 135, 180]) for (const aside of [0, 0.55]) for (const speed of [5, 14, 40]) {
    const car = new Car(), a = (angle * Math.PI) / 180, what = `${speed} m/s, turned ${angle} degrees, ${aside} m aside`;
    car.place(aside, 4, a);
    while (gap(car) > 0.4) car.z -= 0.01; // close by, because the tyres soon turn it another way
    car.vz = -speed;
    let hit = 0, deepest = 0;
    for (let i = 0; i < 240; i++) {
      car.step(1 / 120, rolling, lone);
      hit = Math.max(hit, car.impact);
      deepest = Math.max(deepest, -gap(car));
    }
    assert.ok(hit > speed * 0.4 || angle % 180, `${what}: hit ${hit.toFixed(1)}`);
    assert.ok(hit > 1, `${what}: hit ${hit.toFixed(1)}`);
    assert.ok(deepest < 0.12, `${what}: ${deepest.toFixed(2)} m inside the car`);
  }
  // under a bridge or on top of one, a post is out of the way
  for (const y of [-6, 6]) { const car = new Car(); car.place(0, 5, 0, y); car.vz = -14; let hit = 0; for (let i = 0; i < 90; i++) { car.step(1 / 120, rolling, lone, { surface: () => y }); hit = Math.max(hit, car.impact); } assert.equal(hit, 0); }
});

test('posts are solid in the whole city, and stand in nobody\'s way', () => {
  let tried = 0, posts = 0, narrowest = 99;
  const missed: string[] = [], close = new Set<string>();
  for (const [ix, iz] of tiles) for (const [i, l] of lamps.tile(ix, iz).entries()) {
    lamps.check(l);
    if (l.onWall || l.gone) continue;
    posts++;
    // the street beside it, up to whatever stands on the far side of its middle
    const p = roads.nearest(l.x + l.dx, l.z + l.dz, 12), mid = p ? Math.hypot(p.x - l.x, p.z - l.z) : 0;
    const see = (x: number, z: number) => { const px = x - l.x, pz = z - l.z, across = px * l.dx + pz * l.dz; if (across > mid * 0.9 && Math.abs(px * l.dz - pz * l.dx) < across * 0.6) narrowest = Math.min(narrowest, Math.hypot(px, pz)); };
    walls.near(l.x + l.dx * 3, l.z + l.dz * 3, 4, (x0, z0, x1, z1, bottom, top) => { if (top > l.y + 0.45 && bottom < l.y + 1.3) for (let k = 0, n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.25) || 1; k <= n; k++) see(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n); });
    lamps.near(l.x + l.dx * 3, l.z + l.dz * 3, 5, (x, z, bottom) => { if (Math.abs(bottom - l.y) < 2) see(x, z); });
    // every 20th post, and all of those near the edge of a square, from the road at 50 km/h
    const edge = [l.x, l.z].some((v) => Math.abs(v / size - Math.round(v / size)) * size < 6);
    const dx = l.dx * 0.88 - l.dz * 0.48, dz = l.dx * 0.48 + l.dz * 0.88;
    if ((i % 20 && !edge) || walls.firstHit(l.x + dx * 6, l.z + dz * 6, l.x - dx * 2, l.z - dz * 2, l.y + 0.8) < 1) continue;
    const car = new Car();
    car.place(l.x + dx * 6, l.z + dz * 6, Math.atan2(dx, dz), l.y);
    car.vx = -dx * 14; car.vz = -dz * 14;
    let hit = 0;
    for (let k = 0; k < 90; k++) { car.step(1 / 120, rolling, walls, ground); hit = Math.max(hit, car.impact); }
    tried++;
    if (hit < 3) missed.push(`${l.x.toFixed(0)},${l.z.toFixed(0)}`);
  }
  const lanes = new Lanes(roads, limit, walls), random = seeded(9), open = [...lanes.open.keys()].filter((d) => lanes.open[d]), parked = new Parked(lanes, ground, walls, limit, []);
  for (let i = 0; i < 1500; i++) {
    const run = open[Math.floor(random() * open.length)], path = new Path(lanes, random, run, Math.floor(random() * lanes.lanes(run)));
    path.reach(300);
    for (let at = 1; at < 295; at++) { const p = path.spot(at); lamps.near(p.x, p.z, 1.1, (x, z, bottom, top) => { if (top > p.y + 0.45 && bottom < p.y + 1.3 && Math.hypot(x - p.x, z - p.z) < 1.1) close.add(`${x.toFixed(0)},${z.toFixed(0)}`); }); }
  }
  let inside = 0;
  for (let e = 0; e < roads.kinds.length; e++) for (const c of parked.street(e)) lamps.near(c.x, c.z, 3, (x, z) => { const sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), px = x - c.x, pz = z - c.z; if (Math.abs(px * cos - pz * sin) < c.wide + 0.1 && Math.abs(px * sin + pz * cos) < c.long + 0.1) inside++; });
  console.log(`${posts} posts, ${tried} of them hit at 50 km/h, ${missed.length} missed ${missed.slice(0, 8).join(' | ')} | narrowest street beside a post ${narrowest.toFixed(1)} m | in the way of traffic ${close.size} | inside parked cars ${inside}`);
  assert.ok(tried > 1000);
  assert.deepEqual(missed, []);
  assert.ok(narrowest > 3, `${narrowest} m`);
  assert.equal(close.size, 0);
  assert.equal(inside, 0);
});
