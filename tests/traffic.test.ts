// Minutes of traffic at busy places: it flows, and cars do not drive through each other, through walls or on their side.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLACES, position } from '../src/places.ts';
import { seeded } from '../src/game/shift.ts';
import { Car } from '../src/car/physics.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Parked, type ParkedCar } from '../src/traffic/parked.ts';
import { Path } from '../src/traffic/path.ts';
import { knock, TRAFFIC, Traffic, Vehicle, type Body } from '../src/traffic/traffic.ts';
import { crossings, ground, limit, manifest, nodes, roads, walls } from './city.ts';

const lanes = new Lanes(roads, limit, walls), DT = 1 / 30;
const player = (x: number, z: number): Body => ({ x, z, y: roads.nearest(x, z, 300, true)!.y, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8 });

/** How deep two cars are inside each other, in metres. */
export function overlap(a: Body, b: Body) {
  if (Math.abs(a.y - b.y) > 1.5 || Math.hypot(a.x - b.x, a.z - b.z) > a.long + b.long) return 0;
  let least = Infinity;
  for (const yaw of [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2]) {
    const nx = Math.sin(yaw), nz = Math.cos(yaw), size = (o: Body) => Math.abs(Math.cos(o.yaw - yaw)) * o.long + Math.abs(Math.sin(o.yaw - yaw)) * o.wide;
    least = Math.min(least, size(a) + size(b) - Math.abs((a.x - b.x) * nx + (a.z - b.z) * nz));
  }
  return Math.max(0, least);
}

const total = { cars: 0, moving: 0, km: 0, touch: 0, deep: 0, wall: 0, samples: 0, ms: 0, frames: 0, worst: 0 }, notes: string[] = [], stuckAt = new Map<string, number>();
function run(name: string, x: number, z: number, seconds: number) {
  const random = seeded(7), t = new Traffic(lanes, ground, random), me = player(x, z), seen = (px: number, _: number, pz: number) => Math.hypot(px - x, pz - z) < 200;
  me.y -= 50; // nobody has to drive around the player here
  t.most = Math.max(...TRAFFIC); t.crossings = crossings;
  t.fill(me);
  const start = t.cars.length, was = new Map<Vehicle, number>(), pairs = new Set<Vehicle>();
  let km = 0, moving = 0, samples = 0, touch = 0, deep = 0, wall = 0, stuck = 0;
  for (let f = 0; f < seconds / DT; f++) {
    const began = performance.now();
    t.step(DT, me, seen);
    const ms = performance.now() - began;
    total.ms += ms; total.frames++; total.worst = Math.max(total.worst, ms);
    if (f % 15) continue;
    for (const c of t.cars) {
      samples++; km += (c.speed * DT * 15) / 1000; if (c.speed > 1) moving++;
      if (c.stuck > 15 && !was.has(c)) { was.set(c, f); stuck++; const k = `${name} ${c.x.toFixed(0)},${c.z.toFixed(0)}`; stuckAt.set(k, (stuckAt.get(k) ?? 0) + 1); }
      assert.ok(Number.isFinite(c.x + c.z + c.y + c.yaw + c.speed), 'numbers stay sane');
      for (const o of t.cars) if (o !== c) { const d = overlap(c, o); if (d > 0.1) touch++; if (d > 0.5) { deep++; if (o.x > c.x && notes.length < 24 && !pairs.has(c)) { pairs.add(c); notes.push(`${name} ${c.x.toFixed(0)},${c.z.toFixed(0)} ${d.toFixed(1)} m, ${c.speed.toFixed(1)} and ${o.speed.toFixed(1)} m/s, turned ${(((o.yaw - c.yaw) * 180) / Math.PI).toFixed(0)}, waits ${c.stuck.toFixed(0)} and ${o.stuck.toFixed(0)} s`); } } }
      let hit = false;
      walls.near(c.x, c.z, 0.6, (x0, z0, x1, z1, bottom, top) => {
        if (top < c.y + 0.6 || bottom > c.y + 1.3) return;
        const ex = x1 - x0, ez = z1 - z0, u = Math.max(0, Math.min(1, ((c.x - x0) * ex + (c.z - z0) * ez) / (ex * ex + ez * ez || 1)));
        if (Math.hypot(c.x - x0 - ex * u, c.z - z0 - ez * u) < 0.55) hit = true;
      });
      if (hit) wall++;
    }
  }
  console.log(`${name.padEnd(12)} ${start} cars at first, ${t.cars.length} at the end, ${((km * 3600) / (samples * DT * 15)).toFixed(0)} km/h, ${((100 * moving) / samples).toFixed(0)}% moving, ${stuck} waited over 15 s | touching ${((100 * touch) / samples).toFixed(2)}%, deep ${((100 * deep) / samples).toFixed(2)}%, in a wall ${((100 * wall) / samples).toFixed(2)}%`);
  total.cars += t.cars.length; total.km += km; total.moving += moving; total.samples += samples; total.touch += touch; total.deep += deep; total.wall += wall;
}

test('traffic flows without crashes', () => {
  const vci = [[3650, -1700], [1200, -1230], [4650, 2200]] as const;
  for (const p of PLACES) { const { x, z } = position(p, manifest.origin); run(p.id, x, z, 60); }
  vci.forEach(([x, z], i) => run(`vci ${i + 1}`, x, z, 60));
  console.log(`${total.km.toFixed(0)} km in all, a frame takes ${(total.ms / total.frames).toFixed(2)} ms, worst ${total.worst.toFixed(1)}\n  ${notes.join('\n  ')}\n  longest waits: ${[...stuckAt].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${k} x${n}`).join(' | ')}`);
  assert.ok(total.moving / total.samples > 0.8, 'most cars are on their way');
  assert.ok(total.deep / total.samples < 0.002, 'cars do not drive through each other');
  assert.ok(total.wall / total.samples < 0.002, 'cars do not drive through walls');
});

/** Runs that traffic uses, picked at random all over the city. */
function somewhere(count: number, seed: number) {
  const random = seeded(seed), out: number[] = [];
  while (out.length < count) { const d = Math.floor(random() * lanes.open.length); if (lanes.open[d] && lanes.length(d) > 4) out.push(d); }
  return out;
}

test('traffic flows everywhere, also around a player who stands in the way', () => {
  let touched = 0, samples = 0, moving = 0, deep = 0, queue = 0;
  const bad: string[] = [];
  for (const run of somewhere(36, 21)) {
    const lane = lanes.lanes(run) - 1, p = new Path(lanes, seeded(1), run, lane).spot(lanes.length(run) / 2), a = lanes.from(run) * 3, b = lanes.to(run) * 3;
    const me: Body = { x: p.x, z: p.z, y: p.y, yaw: Math.atan2(nodes[a] - nodes[b], nodes[a + 1] - nodes[b + 1]), vx: 0, vz: 0, long: 1.95, wide: 0.8 }, t = new Traffic(lanes, ground, seeded(run));
    t.most = Math.max(...TRAFFIC); t.crossings = crossings;
    t.fill(me);
    let here = 0;
    for (let f = 0; f < 25 / DT; f++) {
      t.step(DT, me, (x, _, z) => Math.hypot(x - me.x, z - me.z) < 130);
      if (f % 15) continue;
      for (const c of t.cars) {
        samples++; if (c.speed > 1) moving++;
        if (c.behind === me && c.speed < 0.3) queue++;
        if (overlap(c, me) > 0.05) { here++; if (here === 1) bad.push(`${me.x.toFixed(0)},${me.z.toFixed(0)} ${overlap(c, me).toFixed(2)} m, turned ${(((c.yaw - me.yaw) * 180) / Math.PI).toFixed(0)}, ${c.speed.toFixed(1)} m/s`); }
        for (const o of t.cars) if (o !== c && overlap(c, o) > 0.5) deep++;
      }
    }
    if (here) touched++;
  }
  console.log(`36 places: ${((100 * moving) / samples).toFixed(0)}% moving, deep in another car ${((100 * deep) / samples).toFixed(2)}%, ${queue} times somebody waited behind the player, who was touched at ${touched} places\n  ${bad.slice(0, 10).join('\n  ')}`);
  assert.ok(queue > 50, 'cars stop behind the player');
  assert.ok(touched <= 2, `${touched} places where cars drove into the player`);
  assert.ok(moving / samples > 0.75 && deep / samples < 0.003);
});

test('cars that wait for each other in a ring get out again', () => {
  // cars nose to tail in a circle. The first one waits at a junction for room behind the second one
  const circle = (n: number) => {
    const t = new Traffic(lanes, ground, seeded(1)), r = (n * 6) / (2 * Math.PI);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI, c: Vehicle = Object.assign(Object.create(Vehicle.prototype), { x: r * Math.cos(a), z: r * Math.sin(a), y: 0, yaw: Math.PI - a, vx: 0, vz: 0, long: 2.25, wide: 0.86, speed: 0, stuck: 10, bold: 0, tried: 0, turns: 0, past: new Set(), blocker: null, behind: null, known: 12, ahead: new Float32Array(24) });
      for (let k = 0; k < 12; k++) { const b = a + (k * 2) / r; c.ahead[k * 2] = r * Math.cos(b); c.ahead[k * 2 + 1] = r * Math.sin(b); }
      t.cars.push(c);
    }
    t.cars.forEach((c, i) => (c.behind = t.cars[(i + 1) % n]));
    t.cars[0].behind = 7; t.cars[0].blocker = t.cars[1];
    return t;
  };
  const seconds = (t: Traffic, done: () => boolean) => { for (let s = 0; s < 60; s += DT) { (t as unknown as { rings(dt: number): void }).rings(DT); if (done()) return s; for (const c of t.cars) c.stuck += DT; } return Infinity; };
  // a small one, and all around a roundabout
  for (const n of [5, 18]) { const t = circle(n); assert.ok(seconds(t, () => t.cars[0].bold > 0) < 5, `${n} cars: nobody goes first`); }
  // somebody else still creeps on a little
  const creeps = circle(18);
  creeps.cars[9].stuck = 0;
  assert.ok(seconds(creeps, () => creeps.cars[0].bold > 0) < 1, 'nobody goes first as long as somebody creeps');
  // the first one has had its turn, and the others have no room
  const again = circle(5);
  again.cars[0].turns = 1;
  assert.ok(seconds(again, () => again.cars[0].bold > 0) < 5, 'after its turn, nobody else goes');
  // nobody waits at a junction, and nobody has room
  const full = circle(5);
  full.cars[0].behind = full.cars[1];
  assert.ok(seconds(full, () => full.cars.some((c) => c.past.size > 0)) < 15, 'nobody squeezes through');
});

test('crashes push both cars, and parked cars stay where they are', () => {
  const run = somewhere(1, 3)[0], still = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  for (const [angle, speed] of [[0, 14], [0.5, 10], [Math.PI / 2, 14], [Math.PI, 20], [2.4, 8]]) for (const isParked of [false, true]) {
    const path = new Path(lanes, seeded(2), run, 0);
    path.reach(80);
    const v = new Vehicle(0, 0, path, 30, 1), car = new Car(), at = { x: v.x, z: v.z };
    // from this side, straight at its middle
    car.place(v.x + Math.sin(v.yaw + angle) * 7, v.z + Math.cos(v.yaw + angle) * 7, v.yaw + angle, v.y);
    car.vx = -Math.sin(car.yaw) * speed; car.vz = -Math.cos(car.yaw) * speed;
    let hit = 0, deepest = 0;
    for (let i = 0; i < 240; i++) {
      car.step(1 / 120, still, { near() {} } as never, { surface: () => v.y });
      knock(car, v, isParked ? undefined : v);
      if (!isParked) v.move(1 / 120, v.stunned > 0 ? -9 : 0);
      hit = Math.max(hit, car.impact); deepest = Math.max(deepest, overlap({ x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: 0, vz: 0, long: 1.95, wide: 0.78 }, v));
    }
    const moved = Math.hypot(v.x - at.x, v.z - at.z), what = `${speed} m/s from ${((angle * 180) / Math.PI).toFixed(0)} degrees into a ${isParked ? 'parked' : 'driving'} car: hit ${hit.toFixed(1)}, it moved ${moved.toFixed(1)} m, afterwards ${car.speed.toFixed(1)} m/s, deepest ${deepest.toFixed(2)} m`;
    console.log(what);
    assert.ok(hit > speed * 0.3 && hit < speed * 1.2, what);
    assert.ok(car.speed < speed * 0.6 && Math.hypot(car.vx, car.vz) < speed, what);
    assert.ok(isParked ? moved === 0 : moved > 0.3 && moved < 8, what);
    assert.ok(deepest < 0.5, what);
  }
});

test('parked cars leave room for everybody', () => {
  const all: [number, ParkedCar][] = [];
  const parked = new Parked(lanes, ground, walls, limit, []);
  for (let e = 0; e < roads.kinds.length; e++) for (const c of parked.street(e)) all.push([e, c]);
  let near = 0, tight = 0, inside = 0;
  const cells = new Map<string, ParkedCar[]>(), bad: string[] = [];
  for (const [e, c] of all) {
    // the lanes of its own street and of those around it
    for (const o of roads.within(c.x - 12, c.z - 12, c.x + 12, c.z + 12)) for (const run of [o * 2, o * 2 + 1]) if (lanes.open[run]) for (let k = 0; k < lanes.lanes(run); k++) {
      const a = lanes.from(run) * 3, b = lanes.to(run) * 3, l = lanes.length(run), dx = (nodes[b] - nodes[a]) / l, dz = (nodes[b + 1] - nodes[a + 1]) / l, u = (c.x - nodes[a]) * dx + (c.z - nodes[a + 1]) * dz, v = (c.z - nodes[a + 1]) * dx - (c.x - nodes[a]) * dz - lanes.offset(run, k);
      if (u > 0 && u < l && Math.abs(v) < c.wide + 0.85) { near++; if (o === e) tight++; if (bad.length < 8) bad.push(`${c.x.toFixed(0)},${c.z.toFixed(0)} ${Math.abs(v).toFixed(1)} m ${o === e}`); }
    }
    const key = `${Math.floor(c.x / 8)},${Math.floor(c.z / 8)}`;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of cells.get(`${Math.floor(c.x / 8) + i},${Math.floor(c.z / 8) + j}`) ?? []) if (overlap(c, o) > 0.05) inside++;
    cells.set(key, [...(cells.get(key) ?? []), c]);
  }
  console.log(`${all.length} parked cars, ${near} in somebody's lane (${tight} in their own street), ${inside} inside each other\n  ${bad.join('\n  ')}`);
  assert.ok(all.length > 10000);
  assert.ok(near / all.length < 0.004, `${near} in a lane`);
  assert.ok(inside < 15, `${inside} inside each other`);
});
