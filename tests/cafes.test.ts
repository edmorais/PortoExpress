// Café tables and vending carts: where they stand, that people can still pass, and that the guests get away from the car. Needs public/city (npm run map).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MAKES } from '../src/city/breakable.ts';
import { Cafes, gap, HALF, isCart, pack, type CafeSet } from '../src/city/cafes.ts';
import type { InstancedMesh, Scene } from 'three';
import { cafeKit, Furniture, sizes } from '../src/city/furniture.ts';
import { SignPosts } from '../src/city/signPosts.ts';
import { Wrecks } from '../src/city/wrecks.ts';
import { seeded } from '../src/game/shift.ts';
import { People, type Driver, type Person } from '../src/people/people.ts';
import { Walks } from '../src/people/walks.ts';
import { DEPOTS, position } from '../src/places.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { crossings, ground, inLandmark, kinds, limit, manifest, roads, tracks, walls, water, zones } from './city.ts';

const data = JSON.parse(readFileSync(new URL('../public/city/cafes.json', import.meta.url), 'utf8')), cafes = new Cafes(data), carts = cafes.all.filter((s) => isCart(s.kind)), lanes = new Lanes(roads, limit, walls);
const at = (s: { x: number; z: number }) => `${s.x.toFixed(0)},${s.z.toFixed(0)}`;
/** Points all over the room that a set takes. */
const spread = (s: CafeSet, visit: (x: number, z: number, edge: boolean) => void) => { const [w, d] = HALF[s.kind]; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) visit(s.x + (-s.dz * a * w + s.dx * b * d) / 4, s.z + (s.dx * a * w + s.dz * b * d) / 4, Math.abs(a) === 4 || Math.abs(b) === 4); };

test('there are some tables and a few carts, and everything stays inside its set', () => {
  const tables = cafes.all.length - carts.length;
  console.log(`${tables} tables and ${carts.length} carts`);
  assert.ok(tables > 900 && tables < 2200 && carts.length > 60 && carts.length < 130);
  for (const [i, c] of carts.entries()) for (const o of carts.slice(i + 1)) assert.ok(Math.hypot(c.x - o.x, c.z - o.z) > 250, `two carts close together at ${at(c)}`);
  assert.deepEqual(new Cafes({ sets: cafes.all.flatMap(pack) }).all.map(at), cafes.all.map(at));
  for (const s of cafes.all) {
    const [w, d] = HALF[s.kind];
    for (const t of s.things) { const x = t.x - s.x, z = t.z - s.z, r = t.make === 'parasol' ? 0 : MAKES[t.make].thick; assert.ok(Math.abs(z * s.dx - x * s.dz) + r < w + 0.06 && Math.abs(x * s.dx + z * s.dz) + r < d + 0.06, `a ${t.make} outside its set at ${at(s)}`); }
    assert.equal(s.seats.length, isCart(s.kind) ? 3 : s.kind === 'two' ? 2 : 4);
  }
  const cloth = sizes().parasol; // no wider than a set and the air around it
  assert.ok(Math.max(cloth.max.x, -cloth.min.x) < HALF.shade[0] + 0.1 && Math.max(cloth.max.z, -cloth.min.z) < HALF.shade[1] + 0.1, `a parasol reaches ${cloth.max.x.toFixed(2)} m`);
  for (const [name, b] of Object.entries(sizes())) { assert.ok(b.min.y > -0.01 && b.triangles < 1500, name); assert.ok(b.max.y >= b.tall - 0.02, `${name} is lower than ${b.tall} m`); }
});

test('they stand where there is room: clear of streets, walls, posts, rails and each other, on level ground', () => {
  const wrong: Record<string, string[]> = {}, bad = (what: string, s: CafeSet) => (wrong[what] ??= []).push(at(s)), signs = new SignPosts(JSON.parse(readFileSync(new URL('../public/city/signs.json', import.meta.url), 'utf8')));
  const depots = DEPOTS.map((d) => position(d, manifest.origin));
  let least = Infinity;
  for (const s of cafes.all) {
    let high = 0, wet = false, out = false, rails = false, inHouse = false, close = Infinity;
    spread(s, (x, z, edge) => {
      if (water.at(x, z)) wet = true;
      if (!limit.inside(x, z) || limit.passed(x, z)) out = true;
      if (tracks.distance(x, z) < 1.9) rails = true;
      if (edge && walls.firstHit(s.x, s.z, x, z, s.y + 0.6) < 1) inHouse = true;
      const [right, front] = [(z - s.z) * s.dx - (x - s.x) * s.dz, (x - s.x) * s.dx + (z - s.z) * s.dz];
      high = Math.max(high, Math.abs(ground.surface(x, z, s.y + 0.9) - s.y - s.slope * front - s.bank * right));
      const e = roads.nearest(x, z, 20, true, s.y);
      if (e && !roads.covered[e.edge]) close = Math.min(close, e.distance - roads.half[e.edge] / 10);
    });
    least = Math.min(least, close);
    if (wet) bad('in the water', s); if (out) bad('beyond the edge', s); if (rails) bad('on rails', s); if (inHouse) bad('through a wall', s);
    if (high > 0.09) bad('above or below the ground', s);
    if (close < 0.35) bad('on the street', s);
    if (inLandmark(s.x, s.z)) bad('in a landmark', s);
    let post = false;
    walls.poles(s.x, s.z, 2, (x, z) => { if (gap(s, x, z) < 0.2) post = true; });
    if (post || signs.within(s.x, s.z, 2).some((p) => gap(s, p.x, p.z) < 0.2)) bad('at a post', s);
    if (crossings.at(s.x, s.z, 1.5, 2.5)) bad('at a crossing', s);
    if (depots.some((d) => Math.hypot(d.x - s.x, d.z - s.z) < 13)) bad('at a depot', s);
    for (const o of cafes.within(s.x, s.z, 3)) if (o !== s) spread(o, (x, z) => { if (gap(s, x, z) < 0.05 && !wrong['in another set']?.includes(at(s))) bad('in another set', s); });
  }
  console.log(`at least ${least.toFixed(2)} m to the asphalt; ${Object.entries(wrong).map(([k, v]) => `${v.length} ${k}: ${v.slice(0, 5).join(' ')}`).join(' | ') || 'nothing in the way'}`);
  assert.deepEqual(wrong, {});
});

test('everything close to the player is drawn, standing or lying there', () => {
  const meshes: InstancedMesh[] = [], furniture = new Furniture({ add: (m: InstancedMesh) => meshes.push(m) } as unknown as Scene, cafeKit(cafes)), wrecks = new Wrecks(ground, walls, seeded(2));
  const drawn = (x: number, z: number, reach: number) => { let n = 0; for (const m of meshes) if (m.visible) for (let i = 0; i < m.count; i++) if (Math.hypot(m.instanceMatrix.array[i * 16 + 12] - x, m.instanceMatrix.array[i * 16 + 14] - z) < reach) n++; return n; };
  for (const low of [false, true]) {
    furniture.setLowDetail(low);
    for (const s of [...carts, ...cafes.all.filter((_, i) => i % 20 === 0)]) {
      const things = cafes.within(s.x, s.z, 45).flatMap((q) => q.things).filter((t) => Math.hypot(t.x - s.x, t.z - s.z) < 40);
      furniture.draw(s.x, s.z, wrecks);
      assert.equal(drawn(s.x, s.z, 40), things.length, `at ${at(s)}`);
      for (const t of s.things) wrecks.add(t, 5, 0);
      furniture.draw(s.x, s.z, wrecks);
      assert.equal(drawn(s.x, s.z, 40), things.length, `at ${at(s)}, after a hit`);
      wrecks.clear();
    }
  }
});

test('people can still walk past them', () => {
  const before = new Walks(lanes, ground, walls, water, limit, zones, crossings), after = new Walks(lanes, ground, walls, water, limit, zones, crossings, cafes);
  let places = 0, lost = 0, streets = 0, shut = 0, links = 0, cut = 0, inside = 0, moved = 0, was = 0;
  const some = new Set(cafes.all.flatMap((s) => [...roads.within(s.x - 9, s.z - 9, s.x + 9, s.z + 9)]));
  for (const e of some) {
    if (!before.open(e) || !kinds[e]) continue;
    for (const side of [1, -1] as const) {
      const a = before.side(e, side), b = after.side(e, side);
      if (!a.some(Boolean)) continue;
      streets++; if (!b.some(Boolean)) shut++;
      a.forEach((p, i) => {
        if (!p) return;
        places++; if (!b[i]) { lost++; return; }
        const q = b[i]!, in0 = (o: typeof q) => [0, 0.5, 1].some((share) => { const t = { x: o.x + o.nx * o.room * share, z: o.z + o.nz * o.room * share }; return cafes.within(t.x, t.z, 2).some((s) => gap(s, t.x, t.z) < 0.15); });
        if (in0(q)) inside++; if (in0(p)) was++; if (q.room < p.room - 0.01) moved++;
        for (const way of [1, -1]) if (before.next(p, way)) { links++; if (!after.next(q, way)) cut++; }
      });
    }
  }
  console.log(`${streets} pavements with tables or carts: ${shut} closed, ${lost} of ${places} places lost, ${cut} of ${links} steps, ${was} places led through a table before and ${inside} do now, ${moved} are narrower`);
  assert.ok(streets > 300 && shut <= streets * 0.02, `${shut} of ${streets} pavements are closed`);
  assert.ok(lost < places * 0.04 && cut < links * 0.04);
  assert.equal(inside, 0);
  assert.ok(moved > 100 && was > 20); // or the tables have no effect at all
});

const walks = new Walks(lanes, ground, walls, water, limit, zones, crossings, cafes);
const driver = (x: number, z: number, y: number): Driver => ({ x, y, z, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8, turn: 0, horn: false });
const hit = (p: Person, c: Driver) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z; return Math.abs(dx * k - dz * s) < c.wide && Math.abs(dx * s + dz * k) < c.long && Math.abs(p.y - c.y) < 2; };
/** Whatever the car touches falls, as in the game. */
const smash = (c: Driver) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), down: { down: boolean }[] = []; cafes.near(c.x, c.z, 3, (x, z, _b, _t, t) => { const dx = x - c.x, dz = z - c.z, r = MAKES[t!.make].thick; if (Math.abs(dx * k - dz * s) < c.wide + r && Math.abs(dx * s + dz * k) < c.long + r) { t!.down = true; down.push(t!); } }); return down; };
const meet = (x: number, z: number, y: number, seed: number) => { const people = new People(walks, ground, walls, [], seeded(seed), cafes); people.most = 40; people.guests = 40; people.fill(driver(x, z, y)); return people; };

test('guests sit at some of the tables, and somebody stands at most carts', () => {
  let tables = 0, taken = 0, seats = 0, guests = 0, alone = 0, sellers = 0;
  for (let i = 0; i < cafes.all.length; i += 90) {
    const s = cafes.all[i], people = meet(s.x, s.z, s.y - 40, i), here = people.all.filter((p) => p.seat);
    assert.ok(here.every((p) => Math.abs(p.y - s.y + 40) < 26), 'nobody comes to a table far above or below'); // the car is on another level
    const real = meet(s.x, s.z, s.y, i), sitting = real.all.filter((p) => p.seat);
    assert.ok(sitting.length <= 40 && real.all.length - sitting.length <= 41);
    const sets = cafes.within(s.x, s.z, 40).filter((q) => !isCart(q.kind)), at = new Set(sitting.map((p) => p.seat!.set));
    if (sitting.length < 38) { tables += sets.length; taken += sets.filter((q) => at.has(q)).length; }
    for (const p of sitting) { assert.equal(p.state, 'guest'); assert.equal(p.sit, p.seat!.sits ? 1 : 0); assert.ok(p.seat!.taken && Math.hypot(p.x - p.seat!.x, p.z - p.seat!.z) < 0.01); }
    assert.equal(new Set(sitting.map((p) => p.seat)).size, sitting.length, 'two on one chair');
    seats += sets.filter((q) => at.has(q)).reduce((n, q) => n + q.seats.length, 0); guests += sitting.filter((p) => sets.includes(p.seat!.set)).length;
    // nothing changes while the car stands somewhere else
    for (let t = 0; t < 3; t += 1 / 30) real.step(1 / 30, driver(s.x + 30, s.z, s.y - 9), [], [], () => true);
    assert.ok(sitting.every((p) => p.state === 'guest'));
  }
  for (const s of carts) { const p = meet(s.x, s.z, s.y, 1); if (p.all.some((q) => q.seat?.set === s && q.seat.sells)) sellers++; if (!p.all.some((q) => q.seat?.set === s && !q.seat.sells)) alone++; }
  console.log(`somebody at ${taken} of ${tables} tables, on ${guests} of ${seats} chairs there; ${sellers} of ${carts.length} carts are open, ${alone} without customers`);
  assert.ok(taken / tables > 0.4 && taken / tables < 0.85 && guests / seats > 0.45);
  assert.equal(sellers, carts.length);
});

test('nobody walks through tables, chairs and carts', () => {
  const dt = 1 / 30, through: string[] = [];
  let steps = 0, inside = 0, close = 0, stuck = 0, people0 = 0;
  for (let i = 40; i < cafes.all.length; i += 45) {
    const s = cafes.all[i], people = meet(s.x, s.z, s.y, i), car = driver(s.x, s.z, s.y - 5), was = new Map<Person, { x: number; z: number }>();
    for (let t = 0; t < 25; t += dt) {
      people.step(dt, car, [], [], () => false);
      for (const p of people.all) if (!p.seat && p.state !== 'inside') {
        steps++;
        cafes.near(p.x, p.z, 1.5, (x, z, _b, _t, thing) => { const d = Math.hypot(p.x - x, p.z - z); if (d < 2) close++; if (d < MAKES[thing!.make].thick + 0.02) { inside++; if (through.length < 5) through.push(`${at(p)} ${p.state}`); } });
      }
      if (Math.abs(t - 12) < dt / 2) for (const p of people.all) was.set(p, { x: p.x, z: p.z });
    }
    for (const [p, o] of was) if (!p.seat && people.all.includes(p) && p.state === 'walk') { people0++; if (Math.hypot(p.x - o.x, p.z - o.z) < 1.5) stuck++; }
  }
  console.log(`people passed close to furniture ${close} times in ${steps} steps, and stood in it ${inside} times ${through.join(' | ')}; ${stuck} of ${people0} got nowhere`);
  assert.ok(close > 1000 && inside < close * 0.01, `${inside} of ${close}`);
  assert.ok(stuck < people0 * 0.05, `${stuck} of ${people0} are stuck`);
});

test('everybody at a table gets away from the car, and comes back if the table still stands', () => {
  const random = seeded(8);
  let drives = 0, fled = 0, back = 0, left = 0, idle = 0, late = 0, sat = 0;
  for (const v of [2, 5, 10, 16, 24, 33]) for (const dt of [1 / 60, 1 / 30]) for (let n = 0; n < 14; n++) {
    const s = cafes.all[Math.floor(random() * cafes.all.length)], people = meet(s.x, s.z, s.y, n + 1);
    if (!people.all.some((p) => p.seat?.set === s)) continue;
    // from anywhere, through the table or close by
    let a = 0, way = 0;
    const off = (random() - 0.5) * 3, back0 = Math.max(12, v * 2.2);
    for (let k = 0; k < 12; k++) { const b = random() * 2 * Math.PI, f = walls.firstHit(s.x, s.z, s.x - Math.cos(b) * back0, s.z - Math.sin(b) * back0, s.y + 0.6); if (f > way) { way = f; a = b; } }
    const dx = Math.cos(a), dz = Math.sin(a), from = Math.max(3.5, back0 * way - 2), car = driver(s.x - dx * from - dz * off, s.z - dz * from + dx * off, s.y), down: { down: boolean }[] = [];
    for (const p of people.all) if (hit(p, car)) p.x += 50; // they would have been in the way before
    car.yaw = Math.atan2(-dx, -dz);
    const guests = people.all.filter((p) => p.seat), chairs = new Map(guests.map((p) => [p, p.seat!])), ran = new Set<Person>();
    // it takes time to get faster
    let speed = Math.min(v, 5 + from);
    for (let t = 0; t < (from + 14) / speed; t += dt) {
      car.vx = dx * speed; car.vz = dz * speed; car.x += car.vx * dt; car.z += car.vz * dt;
      down.push(...smash(car));
      people.step(dt, car, [], [], () => true);
      for (const p of people.all) if (p.state !== 'inside') { if (hit(p, car)) late++; assert.ok(!hit(p, car), `hit somebody at ${speed} m/s, ${at(s)}, who was in the state ${p.state}`); if (p.state === 'flee' && guests.includes(p)) ran.add(p); }
    }
    drives++; fled += ran.size;
    if (dt > 0.03 && n < 11) {
      // the car goes away and comes no more
      car.x += 60; car.z += 60; car.vx = car.vz = 0; car.y -= 1;
      for (let t = 0; t < 30; t += dt) people.step(dt, car, [], [], () => true);
      for (const p of ran) if (people.all.includes(p)) {
        const seat = chairs.get(p)!;
        if (p.seat) { assert.equal(p.seat, seat); assert.ok(seat.on.every((t) => !t.down)); if (p.state === 'guest') { back++; if (seat.sits && p.sit > 0.95) sat++; assert.ok(Math.hypot(p.x - seat.x, p.z - seat.z) < 0.1); } } else { left++; if (seat.on.every((t) => !t.down)) idle++; }
      }
    }
    for (const t of down) t.down = false;
  }
  console.log(`${drives} drives at tables and carts: ${fled} guests jumped up, none was touched (${late}); of those watched ${back} came back (${sat} sit again) and ${left} walked away, ${idle} of them from a table that still stands`);
  assert.ok(drives > 80 && fled > 150 && back > 15 && left > 15);
});
