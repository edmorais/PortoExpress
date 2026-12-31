// Rain, fog and roadworks: when they come, what they change, and that every address can still be reached. Needs public/city (npm run map).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Car } from '../src/car/physics.ts';
import { dayAt } from '../src/city/day.ts';
import { Roadworks, WORKS } from '../src/city/roadworks.ts';
import { fogAt, inWeather, WET } from '../src/city/weather.ts';
import { KINDS, kindOf, timesBefore } from '../src/game/days.ts';
import { seeded } from '../src/game/shift.ts';
import { Streets } from '../src/game/streets.ts';
import { worker } from '../src/people/looks.ts';
import { People, type Driver } from '../src/people/people.ts';
import { Walks } from '../src/people/walks.ts';
import { DEPOTS, depotOf, position } from '../src/places.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Parked } from '../src/traffic/parked.ts';
import { Traffic } from '../src/traffic/traffic.ts';
import { crossings, ground, limit, manifest, roads, terrain, walls, water } from './city.ts';

const DT = 1 / 60, lanes = new Lanes(roads, limit, walls);
const streets = new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes);
const depots = DEPOTS.map((d) => position(d, manifest.origin)), works = new Roadworks(lanes, limit, (x, z) => terrain.at(x, z), [...depots, ...streets.landmarks, ...streets.regulars, ...streets.shops], crossings);
const from = (day: number) => position(depotOf(day), manifest.origin);
const DAYS = Array.from({ length: 27 }, (_, i) => i + 1), DIGS = DAYS.filter((d) => kindOf(d) === 'works');
/** Metres from the middle of a piece of road. */
function away(e: number, x: number, z: number) {
  const n = roads.nodes, a = roads.edges[e * 2] * 3, b = roads.edges[e * 2 + 1] * 3, ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], u = Math.max(0, Math.min(1, ((x - n[a]) * ex + (z - n[a + 1]) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(x - n[a] - ex * u, z - n[a + 1] - ez * u);
}
const where = () => works.sites.map((s) => s.edges.join()).sort().join(' ');

test('the first days are for learning, and then each kind comes now and then', () => {
  assert.deepEqual([kindOf(1), kindOf(2)], ['fair', 'fair']);
  for (const k of KINDS) assert.ok(DAYS.filter((d) => kindOf(d) === k).length >= 3, k);
  for (let d = 1; d < 60; d++) if (kindOf(d) !== 'fair') assert.notEqual(kindOf(d), kindOf(d + 1), `day ${d}`);
  assert.deepEqual([3, 4, 10, 15].map((d) => timesBefore(d, 'rain')), [0, 1, 1, 2]);
  for (const d of DAYS) if (kindOf(d) === 'fog') { const { x, z } = from(d); assert.ok(terrain.at(x, z) < 20, `on day ${d} the fog is where the player starts`); }
});

test('wet streets are slippery, and fog lies by the river', () => {
  const stop = (wet: boolean) => {
    const car = new Car(), flat = { surface: () => 0 }, open = { near() {} }, c = { throttle: 0, brake: 1, steer: 0, handbrake: false };
    if (wet) Object.assign(car.tune, WET);
    car.place(0, 0, 0); car.vz = -15;
    for (let i = 0; i < 600 && car.vz < -0.1; i++) car.step(1 / 120, c, open as never, flat as never);
    return -car.z;
  };
  const dry = stop(false), wet = stop(true);
  console.log(`from 54 km/h: ${dry.toFixed(1)} m on dry streets, ${wet.toFixed(1)} m in the rain`);
  assert.ok(wet > dry * 1.25 && wet < dry * 1.7);
  assert.ok(fogAt(2) > 0.85 && fogAt(41) < 0.25 && fogAt(84) < 0.05, 'thick in Ribeira, thin at the Aliados, none in Antas');
  for (const hour of [8, 13, 20, 23]) {
    const plain = dayAt(hour), rain = inWeather(plain, 'rain', 40), low = inWeather(plain, 'fog', 2), high = inWeather(plain, 'fog', 84);
    assert.deepEqual(inWeather(plain, 'fair', 2), plain);
    assert.ok(rain.wet === 1 && rain.direct <= plain.direct && !low.wet, `${hour} h`);
    assert.ok(low.mist > high.mist * 0.99 && plain.mist === 0, `${hour} h`);
  }
});

test('the same day has the same roadworks, and other days have others', () => {
  const all = new Set<string>();
  for (const day of DIGS) {
    works.dig(day, from(day), streets.stops);
    const first = where();
    assert.ok(works.sites.length >= 12, `day ${day}: ${works.sites.length}`);
    works.dig(day + 1, from(day), streets.stops);
    assert.notEqual(where(), first);
    works.dig(day, from(day), streets.stops);
    assert.equal(where(), first, `day ${day} again`);
    all.add(first);
  }
  assert.equal(all.size, DIGS.length);
  works.end();
  assert.equal(roads.closed.size, 0);
  const fresh = new Lanes(roads, limit, walls);
  assert.deepEqual(lanes.open, fresh.open, 'everything is open again');
});

test('every address can still be reached, and nobody goes through a closed street', () => {
  const way = (a: { x: number; z: number }, b: { x: number; z: number }) => roads.plan(a, b);
  let routes = 0, met = 0;
  const longer: number[] = [];
  for (const day of DIGS) {
    const start = from(day), random = seeded(day), stops = [...streets.landmarks, ...streets.regulars, ...Array.from({ length: 60 }, () => streets.stops[Math.floor(random() * streets.stops.length)])].filter((s) => Math.hypot(s.x - start.x, s.z - start.z) < 4000);
    works.end();
    const before = stops.map((s) => way(start, s));
    works.dig(day, start, streets.stops);
    for (const s of [...depots, ...streets.landmarks, ...streets.regulars]) assert.ok(!works.blocks({ ...s, y: undefined }), 'depots, landmarks and customers stay free');
    stops.forEach((s, i) => {
      if (works.blocks(s) || !before[i]) return;
      const r = way(start, s);
      assert.ok(r, `day ${day}: nobody can get to ${s.x},${s.z}`);
      assert.ok(!r.edges.some((e) => roads.closed.has(e)), `day ${day}: through a closed street to ${s.x},${s.z}`);
      routes++;
      if (before[i].edges.some((e) => roads.closed.has(e))) { met++; longer.push(r.seconds - before[i].seconds); }
    });
  }
  longer.sort((a, b) => a - b);
  console.log(`${met} of ${routes} routes have to go another way, ${longer[longer.length >> 1]?.toFixed(0)} s longer in the middle, ${longer.at(-1)?.toFixed(0)} s at most`);
  assert.ok(met > 10 && longer.at(-1)! < 2.5 * WORKS.around);
});

test('barriers stand on the street from side to side, and everything else is behind them', () => {
  let things = 0, high = 0;
  for (const day of DIGS) {
    works.dig(day, from(day), streets.stops);
    for (const s of works.sites) {
      const rows = new Map<string, typeof s.things>();
      for (const t of s.things) if (t.make === 'barrier') { const k = `${t.dx.toFixed(2)},${t.dz.toFixed(2)}`; rows.set(k, [...(rows.get(k) ?? []), t]); }
      assert.equal(s.things.filter((t) => t.shape === 'closed').length, 2, 'one sign at each end');
      for (const row of rows.values()) {
        const p = roads.nearest(row[0].x, row[0].z, 12, false, row[0].y)!, half = roads.half[p.edge] / 10, at = row.map((t) => (t.x - row[0].x) * t.dz - (t.z - row[0].z) * t.dx).sort((a, b) => a - b);
        for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] < 1.5, `a gap of ${(at[i] - at[i - 1]).toFixed(1)} m at ${row[0].x | 0},${row[0].z | 0}`);
        assert.ok(at.at(-1)! - at[0] > 2 * half - 1.6, `room beside the barriers at ${row[0].x | 0},${row[0].z | 0}`);
      }
      for (const t of [...s.things, ...s.still]) {
        things++;
        const name = `a ${t.shape} at ${t.x | 0},${t.z | 0}`, reach = (closed: boolean) => { let far = -9; for (const e of roads.within(t.x - 9, t.z - 9, t.x + 9, t.z + 9)) if (roads.closed.has(e) === closed && roads.connected(e)) far = Math.max(far, roads.half[e] / 10 - away(e, t.x, t.z)); return far; };
        assert.ok(reach(true) > 0.2, `${name} is beside the street`);
        if ('make' in t && t.make === 'barrier') assert.ok(reach(false) < 0, `${name} is in an open street`);
        if (Math.abs(ground.surface(t.x, t.z, t.y + 1.5) - t.y) > 0.12) high++;
      }
    }
  }
  console.log(`${things} things, ${high} of them more than 12 cm above or below the street`);
  assert.ok(high / things < 0.01);
});

test('traffic and parked cars keep out of closed streets, and nothing jams there', () => {
  let cars = 0, stuck = 0, moving = 0, samples = 0;
  for (const day of DIGS.slice(0, 3)) {
    works.dig(day, from(day), streets.stops);
    const parked = new Parked(lanes, ground, walls, limit, [], crossings);
    for (const s of works.sites) for (const e of s.edges) assert.equal(parked.street(e).length, 0);
    for (const s of works.sites.filter((_, i) => i % 5 === 1)) {
      const random = seeded(day), t = new Traffic(lanes, ground, random), me = { x: s.x, y: terrain.at(s.x, s.z) - 50, z: s.z, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8 }, jam = new Set<unknown>();
      t.most = 45; t.crossings = crossings;
      t.fill(me);
      for (let f = 0; f < 60 * 30; f++) {
        t.step(1 / 30, me, (x, _, z) => Math.hypot(x - s.x, z - s.z) < 200);
        if (f % 30) continue;
        for (const c of t.cars) {
          samples++; if (c.speed > 1) moving++;
          if (c.stuck > 25) jam.add(c);
          const p = roads.nearest(c.x, c.z, 4, true, c.y);
          assert.ok(!p || p.distance > 1.2 || !roads.closed.has(p.edge) || roads.nearest(c.x, c.z, 9, true, c.y, true)!.distance < 7, `somebody drives in a closed street at ${c.x | 0},${c.z | 0}`);
        }
      }
      cars += t.cars.length; stuck += jam.size;
    }
  }
  console.log(`${cars} cars, ${((100 * moving) / samples).toFixed(0)}% moving, ${stuck} stuck`);
  assert.ok(stuck <= cars * 0.03, `${stuck} of ${cars} stuck`);
});

test('those who dig stand at their place, and jump aside', () => {
  works.dig(DIGS[0], from(DIGS[0]), streets.stops);
  let posts = 0, there = 0, ran = 0;
  for (const s of works.sites.filter((o) => o.posts.length).slice(0, 5)) {
    const walks = new Walks(lanes, ground, walls, water, limit), people = new People(walks, ground, walls, [], seeded(3)), car: Driver = { x: s.x, y: s.posts[0].y - 30, z: s.z, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8, turn: 0, horn: false };
    people.most = 20; people.posts = s.posts;
    people.fill(car);
    const crew = people.all.filter((p) => p.post), step = (seconds: number) => { for (let t = 0; t < seconds; t += DT) people.step(DT, car, [], [], () => true); };
    posts += s.posts.length; there += crew.length;
    step(5);
    for (const p of crew) { assert.ok(p.look >= worker(0) && Math.hypot(p.x - p.post!.x, p.z - p.post!.z) < 0.6, 'at work'); }
    const p = crew[0];
    if (!p) continue;
    Object.assign(car, { x: p.x, z: p.z + 16, y: p.y, vz: -11 });
    let least = 9;
    for (let t = 0; t < 2.4; t += DT) { car.z += car.vz * DT; people.step(DT, car, [], [], () => true); least = Math.min(least, Math.max(Math.abs(p.x - car.x) - car.wide, Math.abs(p.z - car.z) - car.long)); }
    if (least > -0.05) ran++;
  }
  assert.ok(there >= posts * 0.9, `${there} of ${posts}`);
  assert.ok(ran >= 4, `only ${ran} got away`);
  works.end();
});
