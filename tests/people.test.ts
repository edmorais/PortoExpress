import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { seeded } from '../src/game/shift.ts';
import { REGULARS } from '../src/game/regulars.ts';
import { Streets } from '../src/game/streets.ts';
import { dress, lookOf, LOOKS } from '../src/people/looks.ts';
import { sights } from '../src/people/bustle.ts';
import { GREET, People, type Driver, type Person } from '../src/people/people.ts';
import { Walks, type Place } from '../src/people/walks.ts';
import { PLACES, position } from '../src/places.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Parked } from '../src/traffic/parked.ts';
import { Traffic, type Body } from '../src/traffic/traffic.ts';
import { bustle, crossings, ground, limit, manifest, roads, walls, water, zones } from './city.ts';

const DT = 1 / 30, lanes = new Lanes(roads, limit, walls), walks = new Walks(lanes, ground, walls, water, limit, zones, crossings);
/** As many people as the game has at its best level, in the middle of the day. */
const busy = bustle(), full = (p: People) => Object.assign(p, { bustle: busy, most: 110, reach: 120, hour: 13 });
const crowds = sights(manifest.origin), spots = PLACES.map((p) => ({ id: p.id, ...position(p, manifest.origin) }));
const driver = (x: number, z: number, y: number): Driver => ({ x, y, z, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8, turn: 0, horn: false });
const height = (x: number, z: number) => roads.nearest(x, z, 300, true)!.y;
/** Whether the middle of somebody is inside a car. */
const inside = (p: Person, c: Body) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z; return Math.abs(dx * k - dz * s) < c.wide && Math.abs(dx * s + dz * k) < c.long && Math.abs(p.y - c.y) < 2; };

test('most streets have a pavement to walk on, clear of the asphalt and of houses', () => {
  let places = 0, onRoad = 0, lonely = 0, streets = 0, open = 0, metres = 0, free = 0;
  for (let e = 0; e < roads.kinds.length; e += 23) {
    if (!walks.open(e) || !roads.kinds[e]) continue;
    const both = [walks.side(e, -1), walks.side(e, 1)], long = lanes.length(e * 2);
    const a = roads.edges[e * 2] * 3, b = roads.edges[e * 2 + 1] * 3;
    if (long < 6 || !limit.inside((roads.nodes[a] + roads.nodes[b]) / 2, (roads.nodes[a + 1] + roads.nodes[b + 1]) / 2)) continue; // bits of junctions, and beyond the edge of the map
    streets++;
    if (both.flat().some(Boolean)) open++;
    for (const list of both) {
      metres += long; free += (long * list.filter(Boolean).length) / Math.max(1, list.length);
      for (const p of list) if (p) { places++; const road = roads.nearest(p.x, p.z, 12, false, p.y); if (!road || road.distance >= roads.half[road.edge] / 10 - 0.05) continue;
        // only in old streets without a pavement, and there close along the houses
        onRoad++;
        assert.ok(road.edge === e, `a place on another road at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
        if (walls.firstHit(p.x, p.z, p.x + p.nx * 0.6, p.z + p.nz * 0.6, p.y + 0.6) === 1) lonely++; }
    }
  }
  assert.ok(places > 3000, `${places} places`);
  assert.ok(open / streets > 0.95, `only ${((100 * open) / streets).toFixed(0)}% of the streets can be walked along`);
  assert.ok(free / metres > 0.6, `only ${((100 * free) / metres).toFixed(0)}% of the pavements are free`);
  assert.ok(onRoad / places < 0.08, `${onRoad} of ${places} places are on the asphalt`);
  assert.ok(lonely <= onRoad * 0.02, `${lonely} places on the asphalt are away from the houses`);
});

for (const [name, some] of [['west', spots.slice(0, 4)], ['east', spots.slice(4)]] as const) test(`people live their lives among the traffic, in the ${name}`, () => {
  const shares: number[] = [];
  for (const { id, x, z } of some) {
    const random = seeded(5), traffic = new Traffic(lanes, ground, random), parked = new Parked(lanes, ground, walls, limit, [], crossings), people = full(new People(walks, ground, walls, crowds, random)), away = driver(x, z, height(x, z) - 50);
    traffic.most = 45; traffic.people = people.onRoad; traffic.walkers = people.atStripes; traffic.crossings = crossings;
    parked.update(x, z, 1); traffic.fill(away); people.fill(away);
    assert.ok(people.all.length > 25, `${id}: only ${people.all.length} people`);
    const before = new Map<Person, { x: number; z: number }>();
    let hits = 0, walls0 = 0, crossed = 0, walking = 0, seconds = 0, far = 0;
    for (let f = 0; f < 40 / DT; f++) {
      traffic.step(DT, away, () => false); people.step(DT, away, traffic.cars, parked.cars, () => false);
      for (const p of people.all) {
        assert.ok(Number.isFinite(p.x + p.y + p.z + p.yaw), `${id}: somebody is nowhere`);
        const o = before.get(p);
        if (o && p.state !== 'inside') { if (Math.hypot(p.x - o.x, p.z - o.z) > 1e-4 && walls.firstHit(o.x, o.z, p.x, p.z, p.y + 0.5) < 1) walls0++; }
        before.set(p, { x: p.x, z: p.z });
        seconds += DT;
        if (p.state === 'walk') walking += DT;
        if (p.state === 'cross') crossed += DT;
        if (f % 5 === 0) { for (const c of traffic.cars) if (inside(p, c)) hits++; if (Math.abs(ground.surface(p.x, p.z, p.y + 1) - p.y) > 0.7) far++; }
      }
    }
    assert.equal(hits, 0, `${id}: cars drove through people`);
    assert.ok(walls0 <= 8, `${id}: ${walls0} times through a wall`);
    assert.ok(far / (seconds / DT / 5) < 0.02, `${id}: ${far} times above or below the ground`);
    assert.ok(walking / seconds > 0.4 && crossed > 0, `${id}: walking ${(100 * walking / seconds).toFixed(0)}%, crossing for ${crossed.toFixed(0)} s`);
    shares.push(crossed / seconds);
  }
  // how many cross in 40 seconds is a matter of luck in one place, but not in all of them together. The liveliest one does not count
  shares.sort((a, b) => a - b).pop();
  const mean = shares.reduce((s, c) => s + c, 0) / shares.length;
  assert.ok(mean > 0.005, `crossing only ${(100 * mean).toFixed(1)}% of the time`);
});

test('the player never touches anybody, however they drive', () => {
  let jumped = 0;
  for (const dt of [1 / 60, 1 / 30]) for (const v of [3, 9, 16, 25, 36]) for (const { id, x, z } of spots.slice(0, 5)) {
    // along the pavements, swaying from side to side
    const random = seeded(11), people = full(new People(walks, ground, walls, crowds, seeded(3))), list = roads.within(x - 60, z - 60, x + 60, z + 60).flatMap((e) => [...walks.side(e, 1), ...walks.side(e, -1)]).filter((p) => p !== null);
    let at: Place = list[Math.floor(random() * list.length)], way = 1;
    const car = driver(at.x, at.z, at.y), fled = new Set<Person>();
    people.fill(car);
    for (let f = 0; f < 8 / dt; f++) {
      let next = walks.next(at, way);
      if (!next) { const links = walks.links(at); if (links.length) next = links[Math.floor(random() * links.length)].to; else { way = -way; next = walks.next(at, way) ?? at; } }
      const dx = next.x + next.nx * 0.5 - car.x, dz = next.z + next.nz * 0.5 - car.z;
      if (Math.hypot(dx, dz) < Math.max(1.5, v * dt * 1.5)) { if (next.edge !== at.edge) way = walks.next(next, way) ? way : -way; at = next; }
      let a = Math.atan2(-dx, -dz) + Math.sin(f * dt * 3) * 0.15 - car.yaw;
      a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
      car.turn = Math.max(-2.2, Math.min(2.2, a * 5));
      car.yaw += car.turn * dt; car.vx = -Math.sin(car.yaw) * v; car.vz = -Math.cos(car.yaw) * v;
      car.x += car.vx * dt; car.z += car.vz * dt; car.y = at.y;
      people.step(dt, car, [], [], () => false);
      people.cries.length = 0;
      for (const p of people.all) if (p.state !== 'inside') { assert.ok(!inside(p, car), `${id}: hit somebody at ${v} m/s who was in the state ${p.state}`); if (p.state === 'flee') fled.add(p); }
    }
    jumped += fled.size;
  }
  assert.ok(jumped > 200, `only ${jumped} had to jump`);
});

test('everybody runs away from angry bees, nobody is hit, and then life goes on', () => {
  let ran = 0, stayed = 0, back = 0;
  for (const v of [0, 7, 14]) for (const { id, x, z } of spots.slice(0, 5)) {
    const people = full(new People(walks, ground, walls, crowds, seeded(8))), road = roads.nearest(x, z, 300, true)!, car = driver(road.x, road.z, road.y);
    // along the middle of the street, and round the block
    const path = roads.plan(car, spots.find((s) => s.id !== id)!)!.points;
    let k = 0;
    people.fill(car);
    const go = (seconds: number) => {
      for (let t = 0; t < seconds; t += DT) {
        while (k < path.length - 1 && Math.hypot(path[k][0] - car.x, path[k][1] - car.z) < 2.5) k++;
        const dx = path[k][0] - car.x, dz = path[k][1] - car.z;
        if (v) { let a = Math.atan2(-dx, -dz) - car.yaw; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI; car.turn = Math.max(-2, Math.min(2, a * 4)); car.yaw += car.turn * DT; }
        car.vx = -Math.sin(car.yaw) * v; car.vz = -Math.cos(car.yaw) * v; car.x += car.vx * DT; car.z += car.vz * DT; car.y = ground.surface(car.x, car.z, car.y + 1);
        people.step(DT, car, [], [], () => false);
        people.cries.length = 0;
        for (const p of people.all) if (p.state !== 'inside') {
          assert.ok(!inside(p, car), `${id}: hit somebody at ${v} m/s who was in the state ${p.state}`);
          if (car.bees && Math.hypot(p.x - car.x, p.z - car.z) < 10 && Math.abs(p.y - car.y) < 2) { if (p.state === 'flee') ran++; else stayed++; }
        }
      }
    };
    go(1);
    car.bees = true; go(5);
    if (!v) assert.ok(people.all.every((p) => p.state === 'inside' || Math.abs(p.y - car.y) > 2 || Math.hypot(p.x - car.x, p.z - car.z) > 6), `${id}: somebody is still beside the bees`);
    car.bees = false; go(12);
    back += people.all.filter((p) => p.state === 'walk' || p.state === 'stand' || p.state === 'guest').length / people.all.length / 15;
  }
  console.log(`bees: ${ran} frames of running, ${stayed} of anything else, ${(back * 100).toFixed(0)}% are back to their lives`);
  assert.ok(ran > 2000 && stayed < ran * 0.02); assert.ok(back > 0.85);
});

test('regular customers wait at their door, jump aside like everybody else, and come back', () => {
  const streets = new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes), looks = new Set<string>();
  assert.equal(streets.regulars.length, REGULARS.length);
  for (const s of streets.regulars) {
    const people = full(new People(walks, ground, walls, crowds, seeded(4))), y = height(s.x, s.z), id = s.regular!, away = driver(s.x + 40, s.z, y);
    people.most = 0;
    const p = people.meet(lookOf(id), s.doorX, y, s.doorZ)!;
    assert.ok(p, `${id} has nowhere to stand`);
    assert.ok(Math.hypot(p.x - s.doorX, p.z - s.doorZ) < 7 && Math.hypot(p.x - s.x, p.z - s.z) < 9, `${id} waits ${Math.hypot(p.x - s.x, p.z - s.z).toFixed(1)} m from where the car stops`);
    looks.add(JSON.stringify(dress(p.look)));
    const home = { x: p.x, z: p.z }, step = (car: Driver, seconds: number) => { for (let t = 0; t < seconds; t += DT) { car.x += car.vx * DT; car.z += car.vz * DT; people.step(DT, car, [], [], () => true); assert.ok(!inside(p, car) || p.state === 'inside', `${id} was hit`); } };
    step(away, 3);
    assert.deepEqual([p.state, p.x, p.z], ['stand', home.x, home.z]);
    // straight at them along the street, and past
    const road = roads.nearest(s.x, s.z, 20, true)!, a = roads.edges[road.edge * 2] * 3, b = roads.edges[road.edge * 2 + 1] * 3, ex = roads.nodes[b] - roads.nodes[a], ez = roads.nodes[b + 1] - roads.nodes[a + 1], l = Math.hypot(ex, ez), car = driver(home.x - (ex / l) * 24, home.z - (ez / l) * 24, y);
    car.yaw = Math.atan2(-ex, -ez); car.vx = (ex / l) * 12; car.vz = (ez / l) * 12;
    step(car, 5);
    car.vx = car.vz = 0;
    step(car, 25);
    assert.ok(people.all.includes(p) && p.state === 'stand' && Math.hypot(p.x - home.x, p.z - home.z) < 12, `${id} did not come back: ${p.state}, ${Math.hypot(p.x - home.x, p.z - home.z).toFixed(1)} m`);
    people.part(p, 2);
    step(car, 12);
    assert.ok(!p.waits && Math.hypot(p.x - home.x, p.z - home.z) > 1.5, `${id} should walk away with the package`);
  }
  assert.equal(looks.size, REGULARS.length);
});

test('one star makes a few people wave, and every other star a few more', () => {
  const { x, z } = spots.find((s) => s.id === 'ribeira') ?? spots[0], people = full(new People(walks, ground, walls, crowds, seeded(6))), at = walks.side(roads.nearest(x, z, 300, true)!.edge, 1).find((p) => p) ?? null, car = driver(at?.x ?? x, at?.z ?? z, at?.y ?? height(x, z));
  people.fill(car);
  const share = [0, 1, 2, 3].map((stars) => {
    let saw = 0, waved = 0;
    people.known = stars;
    // everybody near the car is asked again and again
    for (let f = 0; f < 2000 && saw < 4000; f++) {
      people.step(DT, car, [], [], () => false);
      for (const p of people.all) { if (p.saw) { saw++; if (p.wave > 0) waved++; } p.saw = false; p.wave = 0; }
    }
    if (stars) assert.ok(saw > 1500, `${saw} people saw the car`);
    return waved / Math.max(1, saw);
  });
  console.log('people who wave:', share.map((s) => `${(s * 100).toFixed(1)}%`).join(', '));
  assert.deepEqual(GREET, [0, 0.08, 0.16, 0.24]);
  for (const [stars, s] of share.entries()) assert.ok(Math.abs(s - GREET[stars]) < 0.03, `${stars} stars: ${s}`);
});

test('people keep calm when the car stands, and look different', () => {
  const { x, z } = spots[0], people = full(new People(walks, ground, walls, crowds, seeded(4))), at = walks.side(roads.nearest(x, z, 300, true)!.edge, 1).find((p) => p) ?? null, car = driver(at?.x ?? x, at?.z ?? z, at?.y ?? height(x, z));
  people.fill(car);
  for (let f = 0; f < 20 / DT; f++) { people.step(DT, car, [], [], () => false); for (const p of people.all) { assert.notEqual(p.state, 'flee'); assert.ok(!inside(p, car)); } }
  const looks = Array.from({ length: LOOKS }, (_, i) => dress(i)), share = (f: (d: ReturnType<typeof dress>) => boolean) => looks.filter(f).length / LOOKS;
  assert.ok(Math.abs(share((d) => d.woman) - 0.5) < 0.06, `${share((d) => d.woman)} women`);
  assert.ok(share((d) => d.child) > 0.03 && share((d) => d.child) < 0.15, `${share((d) => d.child)} children`);
  assert.ok(looks.every((d) => d.tall > 0.55 && d.tall < 1.2));
  assert.ok(new Set(looks.map((d) => `${d.top} ${d.bottom} ${d.hair} ${d.skin}`)).size > 1200);
});
