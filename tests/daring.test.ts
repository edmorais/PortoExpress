// Tips for daring driving: close passes, long slides and jumps, and what happens to the money.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Car, FLAT, type Controls, type Surface } from '../src/car/physics.ts';
import { VEHICLES } from '../src/car/vehicles.ts';
import type { WallMap } from '../src/city/walls.ts';
import { apart, DARING, Daring, worthOf, type Move } from '../src/game/daring.ts';
import { RULES, seeded, Shift, type World } from '../src/game/shift.ts';
import type { Stop } from '../src/game/streets.ts';
import { LANDMARKS, PLACES, position } from '../src/places.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Traffic, type Body } from '../src/traffic/traffic.ts';
import { crossings, ground, limit, manifest, roads, walls } from './city.ts';

const STEP = 1 / 120, open = { near() {}, poles() {}, firstHit: () => 1 } as unknown as WallMap;
const GO: Controls = { throttle: 1, brake: 0, steer: 0, handbrake: false }, COAST: Controls = { ...GO, throttle: 0 };
const body = (x: number, z: number, yaw: number, speed: number, wide = 0.8, long = 1.95): Body => ({ x, y: 0, z, yaw, vx: -Math.sin(yaw) * speed, vz: -Math.cos(yaw) * speed, long, wide });

test('how far two cars are apart', () => {
  const me = body(0, 0, 0, 0);
  assert.ok(Math.abs(apart(me, body(2.1, 1, 0, 0)) - 0.5) < 1e-9, 'side by side');
  assert.ok(Math.abs(apart(me, body(2.1, 1, Math.PI, 0)) - 0.5) < 1e-9, 'the other way round');
  assert.ok(Math.abs(apart(me, body(0, -5, 0, 0)) - 1.1) < 1e-9, 'one behind the other');
  assert.ok(Math.abs(apart(me, body(0, -3.25, Math.PI / 2, 0)) - 0.5) < 1e-9, 'across the road');
  assert.ok(apart(me, body(1, 1, 0.4, 0)) < 0);
});

/** Two cars drive for a few seconds. Returns what counted. rate: pictures in a second. */
function meet(daring: Daring, me: Body, other: Body, seconds = 3, rate = 60, touch = false) {
  const car = new Car();
  for (let t = 0; t < seconds; t += 1 / rate) {
    for (const o of [me, other]) { o.x += o.vx / rate; o.z += o.vz / rate; }
    Object.assign(car, { x: me.x, z: me.z, vx: 0, vz: 0, impact: touch && Math.abs(me.z - other.z) < 1 ? 1 : 0, struck: 'car' });
    daring.move(1 / rate, car);
    daring.pass(me, [[other, other]]);
  }
  return daring.done.splice(0);
}

test('a close pass counts, once, and only when it is close and fast and nothing is touched', () => {
  const past = (gap: number, mine: number, theirs: number, yaw = Math.PI, rate = 60, touch = false) => meet(new Daring(), body(0, 0, 0, mine), body(1.6 + gap, theirs < 0 || yaw ? -40 : -20, yaw, Math.abs(theirs)), 4, rate, touch);
  for (const rate of [20, 30, 60, 144]) { const all = past(0.3, 16, 12, Math.PI, rate); assert.equal(all.length, 1, `${rate} pictures a second`); assert.ok(Math.abs(all[0].size - 0.3) < 0.01); assert.ok(all[0].worth >= 0.5); }
  assert.equal(past(0.9, 16, 12).length, 0, 'an ordinary pass');
  assert.equal(past(0.3, 8, 12).length, 0, 'at walking pace anybody can do it');
  assert.equal(past(0.3, 20, 9, 0).length, 1, 'overtaking');
  assert.equal(past(0.3, 14, 10, 0).length, 0, 'only a little faster than the other one');
  assert.equal(past(0.3, 16, 12, Math.PI, 60, true).length, 0, 'it was touched');
  assert.ok(past(0.1, 20, 12)[0].worth > past(0.6, 20, 12)[0].worth);
  // braking right behind somebody is not a pass
  const daring = new Daring(), me = body(0, 0, 0, 20), other = body(0, -30, 0, 10);
  let v = 20; const all: Move[] = [];
  for (let t = 0; t < 8; t += 1 / 60) { v = Math.max(10, v - (me.z - other.z < 11 ? 8 / 60 : 0)); me.vz = -v; all.push(...meet(daring, me, other, 1 / 60)); }
  assert.ok(me.z - other.z < 6 && me.z - other.z > 3.9, `${(me.z - other.z).toFixed(1)} m behind it`);
  assert.deepEqual(all, []);
  // the same car counts again only after a while
  const twice = new Daring(), o = body(1.9, -40, Math.PI, 12), again = () => { Object.assign(o, { z: -40 }); return meet(twice, body(0, 0, 0, 16), o, 3); };
  assert.deepEqual([again().length, again().length], [1, 0]);
  for (let t = 0; t < DARING.pass.again; t += 0.1) twice.move(0.1, new Car());
  assert.equal(again().length, 1);
});

/** Drives with the same controls for some seconds, then with others. */
function drive(car: Car, daring: Daring, seconds: number, controls: Controls, road: Surface = FLAT, watch = () => {}) {
  for (let t = 0; t < seconds; t += STEP) { car.step(STEP, controls, open, road); daring.move(STEP, car); watch(); }
}
const at = (speed: number, id: keyof typeof VEHICLES = 'hatch') => { const car = new Car(); car.vehicle = VEHICLES[id]; car.vz = -speed; return car; };

test('the handbrake makes a slide, and an ordinary bend does not', () => {
  for (const id of ['city', 'hatch', 'estate', 'van', 'bigVan'] as const) {
    const daring = new Daring(), car = at(20, id);
    drive(car, daring, 1.2, { throttle: 0, brake: 0, steer: 1, handbrake: true });
    assert.ok(daring.sliding > DARING.slide.least, 'it is shown while it goes on');
    drive(car, daring, 3, GO);
    assert.deepEqual(daring.done.map((m) => m.kind), ['slide'], id);
    assert.ok(daring.done[0].size > 12 && daring.done[0].size < 40, `${id}: ${daring.done[0].size.toFixed(0)} m`);
    for (const speed of [8, 14, 22]) { const calm = new Daring(), c = at(speed, id); for (let i = 0; i < 4; i++) { drive(c, calm, 1, { ...COAST, throttle: 0.3, steer: i % 2 ? -0.7 : 0.7 }); } assert.deepEqual(calm.done, [], `${id} in bends at ${speed} m/s`); }
  }
  // round and round in the same place
  const daring = new Daring();
  for (let i = 0; i < 4; i++) { const car = at(20); drive(car, daring, 1.2, { throttle: 0, brake: 0, steer: 1, handbrake: true }); drive(car, daring, 2, GO); }
  assert.equal(daring.done.length, 4);
  assert.ok(daring.done[0].worth > 0);
  assert.deepEqual(daring.done.slice(1).map((m) => m.worth), [0, 0, 0]);
  // against a wall it does not count
  const wall = new Daring(), car = at(20);
  drive(car, wall, 1.2, { throttle: 0, brake: 0, steer: 1, handbrake: true });
  Object.assign(car, { impact: 4, struck: 'wall' });
  wall.move(STEP, car);
  drive(car, wall, 1.5, { ...COAST, brake: 1 });
  assert.deepEqual(wall.done, []);
});

/** Up at one slope, and from the top down at another one. */
const hill = (up: number, down: number, top = -60): Surface => ({ surface: (_x, z) => (z > top ? (60 - (z + 60)) * up : 60 * up - (top - z) * down) });

test('cars jump over the top of a hill when they are fast, and stay on the road otherwise', () => {
  const over = (speed: number, road: Surface, id: keyof typeof VEHICLES = 'hatch') => {
    const daring = new Daring(), car = at(speed, id);
    car.y = road.surface(0, 0, 99); car.slope = (road.surface(0, -1, 99) - road.surface(0, 0, 99));
    let hit = 0, high = 0, sank = 0;
    drive(car, daring, 100 / speed, { ...COAST, throttle: 0.2 }, road, () => { hit = Math.max(hit, car.impact); const h = car.y - road.surface(car.x, car.z, 99); high = Math.max(high, h); sank = Math.min(sank, h); });
    assert.ok(sank > -0.01, 'never below the road');
    assert.equal(car.jumping, false, 'it has landed');
    return { moves: daring.done, hit, high };
  };
  const slow = over(6, hill(0.08, 0.04)), quick = over(18, hill(0.08, 0.04)), fast = over(28, hill(0.08, 0.04));
  assert.deepEqual(slow.moves, []);
  assert.ok(slow.high < 0.05);
  assert.deepEqual([quick.moves.map((m) => m.kind), fast.moves.map((m) => m.kind)], [['jump'], ['jump']]);
  assert.ok(fast.moves[0].size > quick.moves[0].size * 1.5 && fast.moves[0].worth > quick.moves[0].worth);
  assert.ok(fast.high < 2, `${fast.high.toFixed(1)} m high`);
  assert.ok(quick.hit < RULES.softest && fast.hit < RULES.landing, `landings of ${quick.hit.toFixed(1)} and ${fast.hit.toFixed(1)}`);
  for (const id of ['city', 'bigVan'] as const) assert.equal(over(20, hill(0.08, 0.04), id).moves.length, 1, id);
  // a level road, a gentle hill, and kerbs up and down
  assert.ok(over(30, { surface: () => 0 }).high < 1e-6);
  assert.deepEqual(over(20, hill(0.02, 0.01)).moves, []);
  assert.deepEqual(over(20, { surface: (_x, z) => (Math.floor(-z / 9) % 2 ? 0.14 : 0) }).moves, []);
  // down some stairs
  assert.deepEqual(over(14, { surface: (_x, z) => (z > -40 ? 4 : Math.max(0, 4 - Math.ceil((-40 - z) / 0.35) * 0.17)) }).moves.map((m) => m.kind), ['jump']);
});

const stops: Stop[] = [];
for (let x = -2000; x <= 2000; x += 100) for (let z = -2000; z <= 2000; z += 100) stops.push({ x, z, doorX: x, doorZ: z, street: 'Rua', number: 1 });
const world = (seed: number): World => ({ stops, landmarks: [], random: seeded(seed), plan: (a, b) => { const metres = Math.abs(a.x - b.x) + Math.abs(a.z - b.z); return { points: [[a.x, a.z], [b.x, b.z]], heights: [null, null], metres, seconds: metres / 8 }; } });
const arrive = (s: Shift) => { for (let t = 0; t < 1; t += 0.05) s.update(0.05, { x: s.target.x, z: s.target.z, speed: 0 }); };
const pass: Move = { kind: 'pass', size: 0.3, worth: 0.6 }, jump: Move = { kind: 'jump', size: 12, worth: 1.2 };

test('the next customer pays the tip, and a crash loses it', () => {
  const s = new Shift(world(1), { x: 0, z: 0 });
  assert.equal(s.dare(pass), 0.6);
  assert.equal(s.dare(jump), 1.2);
  assert.equal(s.money, 0, 'not yet');
  arrive(s);
  const [first] = s.results;
  assert.equal(first.daring, 1.8);
  assert.ok(Math.abs(s.money - first.pay - first.tip - 1.8) < 0.06);
  assert.deepEqual([s.pot, s.dared], [0, { pass: 1, slide: 0, jump: 1 }]);
  assert.equal(s.dare(pass), 0, 'nothing on board');
  arrive(s);
  assert.equal(s.phase, 'deliver');
  s.events.length = 0;
  s.dare(pass);
  s.hit(RULES.softest - 0.1);
  s.hit(RULES.landing - 0.5, true);
  assert.equal(s.pot, 0.6, 'a gentle touch, and a landing');
  s.hit(RULES.softest + 0.5);
  assert.equal(s.pot, 0);
  assert.deepEqual(s.events.filter((e) => e.type === 'tipLost'), [{ type: 'tipLost', lost: 0.6 }]);
  s.dare(jump);
  s.broke('sign');
  assert.equal(s.pot, 0, 'a sign is down');
  s.dare(jump);
  s.hit(RULES.landing + 1, true);
  assert.equal(s.pot, 0, 'that was too high');
  arrive(s);
  assert.equal(s.results[1].daring, 0);
  assert.deepEqual(s.dared, { pass: 1, slide: 0, jump: 1 }, 'only what was paid');
});

test('there is a most for every delivery, and it is less than most packages pay', () => {
  const s = new Shift(world(2), { x: 0, z: 0 });
  let sum = 0;
  for (let i = 0; i < 40; i++) sum += s.dare(jump);
  assert.ok(Math.abs(sum - RULES.daring) < 1e-9 && s.pot === RULES.daring);
  assert.equal(s.dare(pass), 0);
  for (const worth of [worthOf.pass(0.05, 60), worthOf.slide(90), worthOf.jump(60)]) assert.ok(worth <= 2, `${worth}`);
  for (const worth of [worthOf.pass(0.69, 8), worthOf.slide(10), worthOf.jump(5)]) assert.ok(worth >= 0.3, `${worth}`);
});

test('drivers who keep to their lanes earn nothing in the real traffic', () => {
  const lanes = new Lanes(roads, limit, walls), DT = 1 / 30;
  let km = 0, count = 0;
  for (const id of ['aliados', 'boavista', 'antas']) {
    const { x, z } = position([...PLACES, ...LANDMARKS].find((p) => p.id === id)!, manifest.origin), traffic = new Traffic(lanes, ground, seeded(3)), away = { x, z, y: roads.nearest(x, z, 300, true)!.y - 50, yaw: 0, vx: 0, vz: 0, long: 2, wide: 0.8, turn: 0, horn: false };
    traffic.most = 70; traffic.crossings = crossings;
    traffic.fill(away);
    const watched = new Map<object, Daring>(), still = new Car();
    for (let f = 0; f < 60 / DT; f++) {
      traffic.step(DT, away, () => false);
      for (const c of traffic.cars) {
        let d = watched.get(c);
        if (!d) watched.set(c, (d = new Daring()));
        km += (c.speed * DT) / 1000;
        d.move(DT, still);
        d.pass(c, traffic.cars.filter((o) => o !== c).map((o) => [o, o] as const));
        count += d.done.splice(0).length;
      }
    }
  }
  console.log(`${count} close passes in ${km.toFixed(0)} km`);
  assert.ok(km > 40 && count <= km / 40, `${count} in ${km.toFixed(0)} km`);
});

test('there are streets in the city where a fast car takes off, and it lands on the road', () => {
  // Rua de Manuel Pinto de Azevedo
  const p = roads.nearest(-727, -685, 20, true)!, results: string[] = [];
  let best = 0;
  for (const way of [1, -1]) {
    const daring = new Daring(), car = new Car(), back = 45, x = p.x - p.dx * way * back, z = p.z - p.dz * way * back;
    car.place(x, z, Math.atan2(-p.dx * way, -p.dz * way), roads.nearest(x, z, 20, true, p.y)!.y);
    car.vx = p.dx * way * 24; car.vz = p.dz * way * 24;
    let hit = 0;
    for (let t = 0; t < 3; t += STEP) { car.step(STEP, { ...COAST, throttle: 0.3 }, walls, ground); daring.move(STEP, car); if (car.struck === 'ground') hit = Math.max(hit, car.impact); }
    for (const m of daring.done) { best = Math.max(best, m.size); results.push(`${m.kind} ${m.size.toFixed(0)} m, landing ${hit.toFixed(1)}`); }
    assert.ok(hit < RULES.landing);
    assert.ok(Math.abs(ground.surface(car.x, car.z, car.y + 1) - car.y) < 0.3, 'back on the road');
  }
  console.log(results.join(' | '));
  assert.ok(best > 10, `${best.toFixed(0)} m`);
});
