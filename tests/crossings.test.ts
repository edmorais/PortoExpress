// Pedestrian crossings: that the stripes are whole, on asphalt from kerb to kerb, and that nobody parks on them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { across, type Crossing } from '../src/city/crossings.ts';
import { SignPosts } from '../src/city/signPosts.ts';
import { seeded } from '../src/game/shift.ts';
import { sights } from '../src/people/bustle.ts';
import { People, Person, type Driver } from '../src/people/people.ts';
import { Walks } from '../src/people/walks.ts';
import { LANDMARKS, PLACES, position } from '../src/places.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Parked } from '../src/traffic/parked.ts';
import { Path } from '../src/traffic/path.ts';
import { Traffic, TURN, Vehicle, type Walker } from '../src/traffic/traffic.ts';
import { LINE, RAILS } from '../tools/tile-parts.ts';
import { bustle, crossings, ground, limit, manifest, roads, terrain, tiles, walls, water, zones } from './city.ts';
import { asphalt, painted } from './flat.ts';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/city/${name}.json`, import.meta.url), 'utf8'));
const { all } = crossings, lanes = new Lanes(roads, limit, walls), DT = 1 / 30, colour = painted(tiles, manifest.tileSize), line = LINE.join();
/** A point of a crossing: metres along the street from its middle, and to the right. */
const at = (c: Crossing, s: number, o: number): [number, number] => [c.x + c.dx * s - c.dz * o, c.z + c.dz * s + c.dx * o];
const what = (x: number, z: number) => { const c = colour(x, z); return !c ? 'land' : c.join() === line ? 'line' : RAILS.includes(c.join()) ? 'rail' : asphalt(...c) ? 'asphalt' : 'land'; };
const say = (c: Crossing) => `${c.x.toFixed(0)},${c.z.toFixed(0)}`;

test('the stripes of crossings are whole and lie on asphalt', () => {
  const off: string[] = [], broken: string[] = [], close: string[] = [];
  let stripes = 0;
  for (const c of all) {
    let bad = 0;
    for (const s of [-0.4, 0, 0.4]) {
      let first = NaN, many = 0, before = 'asphalt';
      for (let o = -c.left + 0.05; o < c.right - 0.05; o += 0.05) {
        const w = what(...at(c, s * c.long, o));
        if (w === 'land') bad++;
        if (w === 'rail') continue; // rails lie over the stripes
        if (w === 'line' && before !== 'line') { first = o; many++; }
        if (w !== 'line' && before === 'line' && Math.abs(o - first - 0.5) > 0.12) broken.push(`${say(c)} a stripe of ${(o - first).toFixed(2)} m`);
        before = w;
      }
      if (Math.abs(many - Math.floor(c.left + c.right)) > 1) broken.push(`${say(c)} ${many} stripes on ${(c.left + c.right).toFixed(1)} m`);
      if (!s) stripes += many;
    }
    if (bad > 2) off.push(say(c));
    for (let o = -c.left + 0.2; o < c.right - 0.2; o += 0.1) if ([-1, 1].some((k) => what(...at(c, k * (c.long / 2 + 0.4), o)) === 'line')) { close.push(say(c)); break; }
  }
  console.log(`${all.length} crossings with ${stripes} stripes: ${off.length} not on asphalt ${off.slice(0, 4).join(' ')}, ${broken.length} broken stripes ${broken.slice(0, 4).join(' | ')}, ${close.length} with another line right before them ${close.slice(0, 4).join(' ')}`);
  assert.ok(all.length > 4000);
  assert.ok(off.length < all.length * 0.002);
  assert.ok(broken.length < all.length * 0.01);
  assert.ok(close.length < all.length * 0.005);
});

test('crossings lead from pavement to pavement, across streets on the ground', () => {
  const open: string[] = [], wrong: string[] = [];
  for (const c of all) {
    if (!limit.inside(c.x, c.z)) wrong.push(`${say(c)} outside`);
    if (Math.abs(ground.surface(c.x, c.z, terrain.at(c.x, c.z) + 1) - terrain.at(c.x, c.z)) > 0.1) wrong.push(`${say(c)} below something`);
    // at both ends there is a kerb, or the other half of the street, in the same direction
    for (const o of [-c.left - 0.5, c.right + 0.5]) {
      const [x, z] = at(c, 0, o);
      if (what(x, z) === 'land') continue;
      const half = roads.within(x - 9, z - 9, x + 9, z + 9).some((e) => { const a = roads.edges[e * 2] * 3, b = roads.edges[e * 2 + 1] * 3, ex = roads.nodes[b] - roads.nodes[a], ez = roads.nodes[b + 1] - roads.nodes[a + 1]; return Math.abs(ex * c.dx + ez * c.dz) > 0.9 * Math.hypot(ex, ez); });
      if (!half) open.push(say(c));
    }
  }
  console.log(`${open.length} crossings end in a street ${open.slice(0, 5).join(' ')}, ${wrong.length} in a wrong place ${wrong.slice(0, 5).join(' | ')}`);
  assert.ok(open.length < all.length * 0.005);
  assert.deepEqual(wrong.slice(0, 10), []);
});

test('nobody parks on a crossing', () => {
  const before = new Parked(lanes, ground, walls, limit, []), after = new Parked(lanes, ground, walls, limit, [], crossings);
  let without = 0, cars = 0, on = 0;
  for (let e = 0; e < roads.kinds.length; e++) {
    for (const c of before.street(e)) if (crossings.at(c.x, c.z, c.long)) without++;
    for (const c of after.street(e)) { cars++; if (crossings.at(c.x, c.z, c.long + 1.5, 0.5)) on++; }
  }
  console.log(`${cars} parked cars, ${on} on a crossing or right before one (${without} if nobody cared)`);
  assert.ok(cars > 10000);
  assert.equal(on, 0);
});

test('the signs of crossings stand beside the stripes', () => {
  const signs = new SignPosts(read('signs')).all.filter((s) => s.kind === 'crossing'), lost = signs.filter((s) => !crossings.at(s.x, s.z, 7, 3));
  console.log(`${signs.length} signs, ${lost.length} without stripes`);
  assert.ok(signs.length > 200);
  assert.deepEqual(lost.map((s) => `${s.x.toFixed(0)},${s.z.toFixed(0)}`), []);
});

// ---------------------------------------------------------------- people and drivers
/** As many people as the game has at its best level, in the middle of the day. */
const busy = bustle(), full = (p: People) => Object.assign(p, { bustle: busy, most: 110, reach: 120, hour: 13 });
const crowds = sights(manifest.origin);
const still = (x: number, y: number, z: number): Driver => ({ x, y, z, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8, turn: 0, horn: false });

test('people can get from one pavement to the other on most crossings', () => {
  const walks = new Walks(lanes, ground, walls, water, limit, zones, crossings), used = new Set<Crossing>(), gates = new Set<unknown>(), wrong: string[] = [];
  for (const c of all) for (const s of [-1, 1]) {
    const [x, z] = at(c, 0, s > 0 ? c.right + 1 : -c.left - 1);
    for (const e of walks.within(x - 4, z - 4, x + 4, z + 4)) for (const side of [-1, 1]) for (const p of walks.side(e, side)) {
      const gate = p && walks.gate(p);
      if (!gate || gates.has(gate)) continue;
      gates.add(gate);
      const { to, stripes } = gate.over!;
      assert.equal(to.over!.to, gate);
      if (what(gate.x, gate.z) !== 'land') wrong.push(`${gate.x.toFixed(1)},${gate.z.toFixed(1)} ${what(gate.x, gate.z)}`);
      for (const o of stripes!) { used.add(o); if (across(o, gate.x, gate.z) * across(o, to.x, to.z) > 0) wrong.push(`${say(o)} not over the street`); }
    }
  }
  console.log(`${used.size} of ${all.length} crossings can be used; ${wrong.length} ends in a wrong place ${wrong.slice(0, 12).join(' | ')}`);
  assert.ok(used.size > all.length * 0.85);
  assert.ok(wrong.length < used.size * 0.01);
});

for (const some of [['aliados', 'marques'], ['bolhao', 'boavista'], ['matosinhos', 'ribeira']]) test(`people cross on the stripes and drivers let them: ${some.join(', ')}`, () => {
  let on = 0, elsewhere = 0, cut = 0, gave = 0, passed = 0, hits = 0, stands = 0, time = 0;
  const where: string[] = [];
  for (const id of some) {
    const { x, z } = position([...PLACES, ...LANDMARKS].find((p) => p.id === id)!, manifest.origin), away = still(x, roads.nearest(x, z, 300, true)!.y - 50, z), random = seeded(8);
    const walks = new Walks(lanes, ground, walls, water, limit, zones, crossings), traffic = new Traffic(lanes, ground, random), parked = new Parked(lanes, ground, walls, limit, [], crossings), people = full(new People(walks, ground, walls, crowds, random)), was = new Map<Person, string>(), over = new Map<Vehicle, Crossing | null>();
    traffic.most = 70; traffic.people = people.onRoad; traffic.walkers = people.atStripes; traffic.crossings = crossings;
    parked.update(x, z, 1); traffic.fill(away); people.fill(away);
    for (let f = 0; f < 80 / DT; f++) {
      traffic.step(DT, away, () => false); people.step(DT, away, traffic.cars, parked.cars, () => false);
      for (const p of people.all) {
        if (p.state === 'cross' && was.get(p) !== 'cross' && !p.friend) {
          if (p.stripes) on++;
          // a street with stripes nearby that people can use
          else if (walks.links(p.from).every((l) => l.to !== p.to)) { elsewhere++; where.push(`${p.x.toFixed(0)},${p.z.toFixed(0)}`); }
        }
        was.set(p, p.state);
      }
      for (const c of traffic.cars) {
        time++;
        // the nose of the car comes onto the stripes
        const nx = c.x - Math.sin(c.yaw) * c.long, nz = c.z - Math.cos(c.yaw) * c.long, now = c.speed > 0.5 && Math.abs(ground.surface(nx, nz, c.y + 1) - c.y) < 1.5 ? crossings.find(nx, nz) : null;
        if (c.speed < 0.3 && crossings.at(c.x, c.z, c.long - 0.3) && c.zebras.length) stands++;
        if (now && over.get(c) !== now) {
          passed++;
          for (const p of people.atStripes) if (p.steps && p.stripes!.includes(now)) {
            const o = across(now, p.x, p.z), left = (across(now, nx, nz) - o) * Math.sign(across(now, p.goal.x, p.goal.z) - o);
            if (left > -c.wide && left < c.wide + 1.5) { cut++; where.push(`${say(now)} ${c.speed.toFixed(1)} m/s ${left.toFixed(1)} m`); break; }
          }
        }
        over.set(c, now);
        if (c.gave > 0 && c.speed < 0.3) gave += DT;
        for (const p of people.atStripes) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z; if (Math.abs(dx * k - dz * s) < c.wide && Math.abs(dx * s + dz * k) < c.long && Math.abs(p.y - c.y) < 2) hits++; }
      }
    }
  }
  console.log(`${on} went over stripes, ${elsewhere} beside them; ${passed} times a car came onto stripes, ${cut} of them right in front of somebody; cars waited ${gave.toFixed(0)} s, and stood on stripes ${((100 * stands) / time).toFixed(1)}% of the time ${where.slice(0, 5).join(' | ')}`);
  assert.ok(on > 15, `only ${on} went over stripes`);
  assert.equal(elsewhere, 0);
  assert.equal(hits, 0);
  assert.ok(cut <= passed * 0.01 + 1, `${cut} of ${passed} cars cut somebody off`);
  assert.ok(gave > 5);
  assert.ok(stands / time < 0.03);
});

test('a car stops for somebody at the kerb, but not for ever, and a car on a bridge does not', () => {
  let stopped = 0, tried = 0, hard = 0;
  const times: number[] = [], levels: string[] = [];
  for (let i = 0; i < all.length; i += 3) {
    const c = all[i], traffic = new Traffic(lanes, ground, seeded(i)), run = roads.within(c.x - 2, c.z - 2, c.x + 2, c.z + 2).flatMap((e) => [e * 2, e * 2 + 1]).find((d) => { if (!lanes.open[d] || lanes.length(d) < 30) return false; const a = lanes.from(d) * 3, b = lanes.to(d) * 3, l = lanes.length(d), ex = (roads.nodes[b] - roads.nodes[a]) / l, ez = (roads.nodes[b + 1] - roads.nodes[a + 1]) / l, t = (c.x - roads.nodes[a]) * ex + (c.z - roads.nodes[a + 1]) * ez; return t > 22 && t < l && Math.abs(ex * c.dx + ez * c.dz) > 0.95; });
    traffic.crossings = crossings;
    const y = (traffic as unknown as { height(c: Crossing): number }).height(c);
    if (Math.abs(y - terrain.at(c.x, c.z)) > 1.2) levels.push(`${say(c)} ${y.toFixed(1)} instead of ${terrain.at(c.x, c.z).toFixed(1)}`);
    if (run === undefined) continue;
    const car = new Vehicle(0, 0, new Path(lanes, seeded(i), run, 0), 3, 1), [x, z] = at(c, 0, c.right + 0.3), [gx, gz] = at(c, 0, -c.left - 0.3);
    car.speed = 5;
    const walker: Walker = { x, y: car.y, z, yaw: 0, vx: 0, vz: 0, long: 0.25, wide: 0.25, stripes: [c], goal: { x: gx, z: gz }, steps: false }, far = still(x, car.y - 60, z);
    traffic.cars.push(car); traffic.most = 1; traffic.walkers = [walker];
    let waits = 0, over = false;
    for (let f = 0; f < 40 / DT && !over; f++) {
      const v = car.speed;
      traffic.step(DT, far, () => true);
      if ((v - car.speed) / DT > 5) hard++;
      if (car.gave > 0 && car.speed < 0.3) waits += DT;
      over = car.zebras.length > 0 && car.zebras[0].c === c && car.at > car.zebras[0].from;
    }
    if (!over) continue; // it went elsewhere
    tried++;
    if (waits > 1) { stopped++; times.push(waits); }
  }
  times.sort((a, b) => a - b);
  console.log(`${stopped} of ${tried} cars stopped, for ${times[0]?.toFixed(1)} to ${times[times.length - 1]?.toFixed(1)} s; ${hard} hard brakes; ${levels.length} crossings at a wrong height ${levels.slice(0, 4).join(' | ')}`);
  assert.ok(tried > 15 && stopped >= tried * 0.95);
  assert.ok(times[times.length - 1] < TURN + 2);
  assert.ok(hard === 0);
  assert.deepEqual(levels, []);
});

test('people wait for the player, and cross once the player has stopped', () => {
  const walks = new Walks(lanes, ground, walls, water, limit, zones, crossings);
  let tried = 0, early = 0, crossed = 0, fled = 0;
  for (let i = 5; i < all.length && tried < 60; i += 61) {
    const c = all[i], [x, z] = at(c, 0, c.right + 1), gate = walks.within(x - 4, z - 4, x + 4, z + 4).flatMap((e) => [-1, 1].flatMap((s) => walks.side(e, s))).map((p) => p && walks.gate(p)).find((g) => g && g.over!.stripes!.length === 1 && g.over!.stripes![0] === c);
    if (!gate) continue;
    tried++;
    const people = new People(walks, ground, walls, [], seeded(i)), p = new Person(gate, gate.over!.to, 1, 0.3, 1.2, 3), [sx, sz] = at(c, -c.long / 2 - 4 - 30, 0), car = still(sx, gate.y, sz);
    people.most = 0; Object.assign(p, { x: gate.x, y: gate.y, z: gate.z, state: 'wait', link: gate.over! });
    people.all.push(p);
    // the player comes at 36 km/h and stops 2 m before the stripes
    car.yaw = Math.atan2(-c.dx, -c.dz);
    let v = 10;
    for (let f = 0; f < 14 / DT; f++) {
      const gap = 30 - ((car.x - sx) * c.dx + (car.z - sz) * c.dz);
      v = Math.max(0, Math.min(10, Math.sqrt(Math.max(0, 2 * 5 * gap)))); if (gap < 0.02) v = 0;
      car.vx = c.dx * v; car.vz = c.dz * v; car.x += car.vx * DT; car.z += car.vz * DT;
      people.step(DT, car, [], [], () => true);
      if (p.state === 'cross' && v > 3 && f * DT < 3) early++;
      if (p.state === 'flee') { fled++; break; }
      if (across(c, p.x, p.z) < -c.left) { crossed++; break; }
    }
  }
  console.log(`${crossed} of ${tried} people crossed in front of the player who stopped, ${fled} had to jump, ${early ? 'some' : 'nobody'} stepped out before that`);
  assert.ok(tried > 40);
  assert.ok(crossed >= tried * 0.9 && fled <= tried * 0.05);
});
