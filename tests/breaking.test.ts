// Lamp posts, signs, café tables and carts give way when a car is fast enough, tumble away, and stand again later. Needs public/city (npm run map).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Car } from '../src/car/physics.ts';
import { IDS, VEHICLES } from '../src/car/vehicles.ts';
import { enough, MAKES, type Breakable, type Make } from '../src/city/breakable.ts';
import { Cafes } from '../src/city/cafes.ts';
import { SignPosts } from '../src/city/signPosts.ts';
import type { WallMap } from '../src/city/walls.ts';
import { Wrecks } from '../src/city/wrecks.ts';
import { RULES, seeded, Shift, type World } from '../src/game/shift.ts';
import { ground, lamps, tiles, walls } from './city.ts';

const DT = 1 / 120, rolling = { throttle: 0, brake: 0, steer: 0, handbrake: false }, MADE = Object.keys(MAKES) as Make[];
const thing = (make: Make, x = 0, y = 0, z = 0, dx = 0, dz = 1): Breakable => ({ make, x, y, z, dx, dz, down: false });
/** Only this one thing, on an empty plain. */
const alone = (t: Breakable) => ({ near() {}, poles: (_x: number, _z: number, _r: number, visit: (x: number, z: number, bottom: number, top: number, t: Breakable) => void) => { if (!t.down) visit(t.x, t.z, t.y, t.y + MAKES[t.make].tall, t); } }) as unknown as WallMap;

test('a fast car goes through, a slow one is stopped, and a heavy one needs less speed', () => {
  const speeds: Record<string, number[]> = {};
  for (const make of MADE) for (const id of IDS) {
    const need = enough(make, VEHICLES[id].weight);
    (speeds[make] ??= []).push(need);
    for (const share of [0.9, 1.1, 2.5]) for (const aside of [0, 0.5]) {
      const t = thing(make), car = new Car(), what = `${id} into a ${make} at ${share} of the speed`;
      car.vehicle = VEHICLES[id];
      const start = VEHICLES[id].body[1] + MAKES[make].thick + 0.03;
      car.place(aside, start, 0);
      car.vz = -need * share - 0.1;
      // the same drive with nothing in the way
      const free = new Car(), empty = { ...t, down: true };
      free.vehicle = VEHICLES[id]; free.place(aside, start, 0); free.vz = car.vz;
      let impact = 0;
      for (let i = 0, after = 0; i < 60 && after < 5; i++) { if (t.down) after++; car.step(DT, rolling, alone(t)); free.step(DT, rolling, alone(empty)); impact = Math.max(impact, car.impact); }
      assert.equal(t.down, share > 1, what);
      assert.equal(car.broke.length, share > 1 ? 1 : 0, what);
      if (share < 1) assert.ok(car.speed < 0.3 * need, `${what}: still ${car.speed.toFixed(1)} m/s`);
      else { assert.ok(car.speed > free.speed - 0.45 * need && car.speed < free.speed - 0.2 * need, `${what}: ${car.speed.toFixed(1)} m/s left of ${free.speed.toFixed(1)}`); assert.ok(impact < 0.5 * need && Math.abs(car.yaw) < 0.35, `${what}: ${impact.toFixed(1)} m/s, turned ${car.yaw.toFixed(2)}`); }
    }
  }
  for (const make of MADE) console.log(`${make}: ${IDS.map((id, i) => `${id} ${(speeds[make][i] * 3.6).toFixed(0)}`).join(', ')} km/h`);
  for (const make of MADE) for (const [a, b] of [['city', 'hatch'], ['hatch', 'estate'], ['estate', 'van'], ['van', 'bigVan']] as const) assert.ok(enough(make, VEHICLES[a].weight) > enough(make, VEHICLES[b].weight));
  // a glancing blow along the side does not count as a hit
  const t = thing('sign'), car = new Car();
  car.place(0.86, 4, 0); car.vz = -20;
  for (let i = 0; i < 60; i++) car.step(DT, rolling, alone(t));
  assert.equal(t.down, false, 'brushed by');
});

test('real posts and signs in the whole city give way at 60 km/h, and stop the car at 14', () => {
  const posts = new SignPosts(JSON.parse(readFileSync(new URL('../public/city/signs.json', import.meta.url), 'utf8')));
  const solid = walls.posts; // these never give way, see city.ts
  walls.posts = (x, z, reach, visit) => { lamps.near(x, z, reach, visit); posts.near(x, z, reach, visit); };
  const some: Breakable[] = posts.all.filter((_, i) => i % 3 === 0), tried: Record<string, number> = { lamp: 0, sign: 0 }, wrong: string[] = [];
  for (const [ix, iz] of tiles) lamps.tile(ix, iz).forEach((l, i) => { lamps.check(l); if (i % 20 === 0 && !l.onWall && !l.gone) some.push(l); });
  for (const t of some) for (const way of [1, -1]) {
    // along the street, where nothing else stands in front of it
    const dx = -t.dz * way, dz = t.dx * way, x = t.x - dx * 5, z = t.z - dz * 5;
    let clear = Math.abs(ground.surface(x, z, t.y + 1) - t.y) < 0.4;
    for (const side of [-1, 0, 1]) if (walls.firstHit(x + dz * side, z - dx * side, t.x + dx * 2 + dz * side, t.z + dz * 2 - dx * side, t.y + 0.8) < 1) clear = false;
    walls.near(x, z, 2.4, (_a, _b, _c, _d, bottom, top) => { if (top > t.y + 0.2 && bottom < t.y + 1.6) clear = false; }); // room for the car itself
    walls.poles(t.x - dx * 2, t.z - dz * 2, 5.5, (_x, _z, _bottom, _top, thing) => { if (thing !== t) clear = false; });
    if (!clear) continue;
    tried[t.make]++;
    for (const [speed, falls] of [[60 / 3.6, true], [13.5 / 3.6, false]] as const) {
      const car = new Car();
      car.place(x, z, Math.atan2(-dx, -dz), t.y);
      car.vx = dx * speed; car.vz = dz * speed;
      for (let k = 0; k < (falls ? 60 : 180); k++) car.step(DT, rolling, walls, ground);
      if (t.down !== falls) wrong.push(`${t.make} ${t.x.toFixed(0)},${t.z.toFixed(0)} at ${(speed * 3.6).toFixed(0)} km/h`);
      for (const b of car.broke) b.thing.down = false; // also what stood behind it
    }
  }
  walls.posts = solid;
  console.log(`${tried.lamp} lamp posts and ${tried.sign} signs hit at two speeds, ${wrong.length} wrong ${wrong.slice(0, 8).join(' | ')}`);
  assert.ok(tried.lamp > 500 && tried.sign > 100);
  assert.deepEqual(wrong, []);
});

test('in the whole city they fall onto the ground, and never through a wall', () => {
  const posts = new SignPosts(JSON.parse(readFileSync(new URL('../public/city/signs.json', import.meta.url), 'utf8'))), random = seeded(4), all: Breakable[] = posts.all.filter((_, i) => i % 12 === 0);
  for (const [ix, iz] of tiles) lamps.tile(ix, iz).forEach((l, i) => { lamps.check(l); if (i % 60 === 0 && !l.onWall && !l.gone) all.push(l); });
  const wrecks = new Wrecks(ground, walls, random), odd: string[] = [], where: string[] = [];
  let far = 0, longest = 0, through = 0, high = 0, fast = 0, flew = 0;
  for (const t of all) {
    // across the pavement or along the street, slow and fast
    const v = 6 + 30 * random(), a = random() * 2 * Math.PI, w = wrecks.add(t, Math.cos(a) * v, Math.sin(a) * v), was = { x: t.x, z: t.z }, at = `${t.x.toFixed(0)},${t.z.toFixed(0)} at ${v.toFixed(0)} m/s`;
    let seconds = 0, up = 0;
    while (!w.still && seconds < 12) {
      const px = w.foot.x, py = w.foot.y, pz = w.foot.z;
      w.step(1 / 60, ground, walls);
      seconds += 1 / 60;
      up = Math.max(up, w.foot.y - t.y);
      if (Math.hypot(px - w.foot.x, pz - w.foot.z) > 0.01 && walls.firstHit(px, pz, w.foot.x, w.foot.z, py, w.foot.y) < 1) { through++; where.push(at); }
    }
    high = Math.max(high, up);
    if (v > 16) { fast++; if (up > 0.7) flew++; }
    const long = Math.hypot(w.top.x - w.foot.x, w.top.y - w.foot.y, w.top.z - w.foot.z), off = [w.foot, w.top].map((e) => e.y - ground.surface(e.x, e.z, e.y + 0.5));
    far = Math.max(far, Math.hypot(w.foot.x - was.x, w.foot.z - was.z)); longest = Math.max(longest, seconds);
    if (!Number.isFinite(long) || Math.abs(long - MAKES[t.make].tall) > 0.25 || Math.min(...off) < -0.1 || Math.min(...off) > 0.35 || seconds > 9) odd.push(`${t.make} ${at}: ${long.toFixed(2)} m long, ends ${off.map((o) => o.toFixed(2)).join(' and ')} m up, ${seconds.toFixed(1)} s`);
  }
  console.log(`${all.length} knocked over: up to ${far.toFixed(0)} m away and ${high.toFixed(1)} m high, ${flew} of ${fast} fast ones flew, still after ${longest.toFixed(1)} s at most, ${through} times through a wall ${where.slice(0, 5).join(' | ')}, odd ${odd.length} ${odd.slice(0, 8).join(' | ')}`);
  assert.ok(all.length > 400);
  assert.ok(odd.length < all.length * 0.02, `${odd.length} lie strangely`);
  assert.equal(through, 0);
  assert.ok(far < 45 && high < 7, `${far} m away, ${high} m high`);
  assert.ok(flew > fast * 0.8, `only ${flew} of ${fast} flew`);
  wrecks.clear();
  assert.ok(all.every((t) => !t.down), 'everything stands again');
});

test('what lies in the street is in nobody\'s way, and stands again when nobody looks', () => {
  const t = lamps.tile(...(tiles.find(([ix, iz]) => lamps.tile(ix, iz).some((l) => { lamps.check(l); return !l.onWall && !l.gone; }))!.slice(0, 2) as [number, number])).find((l) => !l.onWall && !l.gone)!;
  const wrecks = new Wrecks(ground, walls, seeded(1)), found = () => { let n = 0; lamps.near(t.x, t.z, 0.5, () => n++); return n; }, run = (seconds: number, x: number, seen: boolean) => { for (let s = 0; s < seconds; s += 0.1) wrecks.step(0.1, x, t.z, () => seen); };
  assert.equal(found(), 1);
  wrecks.add(t, 12, 0);
  assert.equal(found(), 0);
  run(60, t.x + 100, true); assert.equal(found(), 0, 'somebody looks');
  run(5, t.x + 20, false); assert.equal(found(), 0, 'the player is too close');
  run(1, t.x + 100, false); assert.equal(found(), 1);
  wrecks.add(t, 12, 0); run(1, t.x + 500, true); assert.equal(found(), 1, 'far away');
  // never too many at once
  const many = Array.from({ length: 100 }, (_, i) => thing('sign', t.x, t.y, t.z + i * 0.1));
  for (const m of many) wrecks.add(m, 8, 0);
  assert.ok(wrecks.all.length <= 70 && many.filter((m) => m.down).length === wrecks.all.length);
});

test('in the whole city tables, chairs and carts are knocked over by a fast car, and only carts stop a slow one', () => {
  const cafes = new Cafes(JSON.parse(readFileSync(new URL('../public/city/cafes.json', import.meta.url), 'utf8'))), solid = walls.posts, wrecks = new Wrecks(ground, walls, seeded(6)), stay: string[] = [], odd: string[] = [];
  walls.posts = cafes.near;
  let hit = 0, things = 0, slow = 0, stopped = 0, far = 0, longest = 0, upright = 0;
  for (const [i, s] of cafes.all.entries()) {
    if (i % 4 && s.kind !== 'ice' && s.kind !== 'chestnuts' && s.kind !== 'flowers') continue;
    // from the front, where there is room for people to come
    for (const speed of [45 / 3.6, 8 / 3.6]) {
      const car = new Car();
      car.place(s.x + s.dx * 5.5, s.z + s.dz * 5.5, Math.atan2(s.dx, s.dz), s.y);
      if (walls.firstHit(car.x, car.z, s.x, s.z, s.y + 0.6) < 1) continue;
      car.vx = -s.dx * speed; car.vz = -s.dz * speed;
      let clear = true;
      for (let k = 0; k < (speed > 5 ? 50 : 260); k++) { car.step(DT, { ...rolling, throttle: speed > 5 ? 0 : 0.12 }, walls, ground); if (car.impact > 3 && !(speed < 5 && car.struck === 'post')) clear = false; if (speed < 5 && car.speed > 9 / 3.6) { car.vx *= 0.98; car.vz *= 0.98; } }
      if (Math.abs((car.x - s.x) * s.dz - (car.z - s.z) * s.dx) > 0.5) clear = false; // no room for a car there, so it was pushed aside
      const main = s.things[0], at = `${s.kind} ${s.x.toFixed(0)},${s.z.toFixed(0)}`;
      if (clear && speed > 5) { hit++; if (!main.down) stay.push(at); }
      if (clear && speed < 5 && main.make === 'cart') { slow++; if (!main.down) stopped++; }
      const down = car.broke.splice(0);
      for (const { thing: t, vx, vz } of down) {
        const w = wrecks.add(t, vx, vz);
        let seconds = 0;
        while (!w.still && seconds < 12) { w.step(1 / 60, ground, walls); seconds += 1 / 60; }
        things++; longest = Math.max(longest, seconds);
        far = Math.max(far, Math.hypot(w.foot.x - t.x, w.foot.z - t.z));
        const off = Math.min(...[w.foot, w.top].map((e) => e.y - ground.surface(e.x, e.z, e.y + 0.5)));
        if ((w.top.y - w.foot.y) / MAKES[t.make].tall > 0.7) { upright++; if (upright < 5) odd.push(`${t.make} at ${at} still upright`); }
        if (off < -0.1 || off > 0.6 || seconds > 9) odd.push(`${t.make} at ${at}: ${off.toFixed(2)} m up, ${seconds.toFixed(1)} s`);
      }
      wrecks.clear();
    }
  }
  walls.posts = solid;
  console.log(`${hit} sets hit at 45 km/h, ${stay.length} still stand ${stay.slice(0, 6).join(' | ')}; ${stopped} of ${slow} carts stop a car at 8 km/h; ${things} things flew up to ${far.toFixed(0)} m, still after ${longest.toFixed(1)} s, ${upright} upright, odd ${odd.length} ${odd.slice(0, 6).join(' | ')}`);
  assert.ok(hit > 180 && stay.length <= hit * 0.02);
  assert.ok(slow > 40 && stopped >= slow * 0.95);
  assert.ok(odd.length < things * 0.02 && upright < things * 0.01 && far < 40);
});

test('there is a bill for the damage, but never a large one', () => {
  const stop = (x: number, z: number) => ({ x, z, doorX: x, doorZ: z, street: 'Rua', number: 1 });
  const world = { stops: Array.from({ length: 400 }, (_, i) => stop((i % 20) * 90 - 900, Math.floor(i / 20) * 90 - 900)), landmarks: [], plan: (a: { x: number; z: number }, b: { x: number; z: number }) => { const metres = 1.3 * Math.hypot(a.x - b.x, a.z - b.z); return { metres, seconds: metres / 9 }; }, random: seeded(3) } as unknown as World;
  const day = (money: number, lampPosts: number, signs: number) => {
    const s = new Shift(world, { x: 0, z: 0 }, 3);
    s.money = money;
    for (let i = 0; i < lampPosts; i++) s.broke('lamp');
    for (let i = 0; i < signs; i++) s.broke('sign');
    const events = s.events.filter((e) => e.type === 'broke');
    assert.deepEqual(events.map((e) => e.type === 'broke' && e.first), events.map((_, i) => i === 0));
    s.settle(); s.settle();
    return [s.bill, s.money];
  };
  // a café has a first time of its own, and chairs come free with the table
  const cafe = new Shift(world, { x: 0, z: 0 }, 3);
  cafe.money = 60;
  for (const make of ['sign', 'chair', 'table', 'chair', 'parasol', 'cart', 'lamp'] as const) cafe.broke(make);
  assert.deepEqual(cafe.events.flatMap((e) => (e.type === 'broke' ? [`${e.make} ${e.cost} ${e.first}`] : [])), ['sign 0.5 true', 'table 0.5 true', 'parasol 0.5 false', 'cart 3 false', 'lamp 1 false']);
  cafe.settle();
  assert.equal(cafe.bill, 5.5);
  assert.deepEqual(day(60, 0, 0), [0, 60]);
  assert.deepEqual(day(60, 3, 2), [4, 56]);
  assert.deepEqual(day(60, 50, 0), [RULES.billMost, 60 - RULES.billMost]);
  assert.deepEqual(day(8, 9, 0), [2, 6]);
  assert.deepEqual(day(0, 9, 0), [0, 0]);
});
