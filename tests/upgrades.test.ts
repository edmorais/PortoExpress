// The workshop: what upgrades cost, what they do to the car, and the route of the GPS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Car } from '../src/car/physics.ts';
import { Gps } from '../src/game/gps.ts';
import { NOTHING, readProgress, writeProgress } from '../src/game/progress.ts';
import { seeded } from '../src/game/shift.ts';
import { Streets } from '../src/game/streets.ts';
import { IDS, VEHICLES, type VehicleId } from '../src/car/vehicles.ts';
import { buy, buyVan, canBuy, canBuyAny, canBuyVan, drive, fit, mayDrive, priceOf, readOwned, STANDARD, UPGRADES, type Owned } from '../src/game/upgrades.ts';
import { manifest, roads } from './city.ts';

test('an upgrade costs its price, once for each level', () => {
  let p = { ...NOTHING, savings: 205 };
  assert.equal(canBuy(p, 'rack'), false);
  assert.equal(buy(p, 'rack'), p, 'nothing happens without the money');
  p = buy(p, 'boxes');
  assert.deepEqual([p.savings, p.upgrades, priceOf(p.upgrades, 'boxes')], [145, { boxes: 1 }, 140]);
  p = buy(p, 'boxes');
  assert.deepEqual([p.savings, p.upgrades, priceOf(p.upgrades, 'boxes')], [5, { boxes: 2 }, null]);
  assert.equal(buy({ ...p, savings: 9999 }, 'boxes').savings, 9999, 'there is no third level');
  assert.deepEqual(NOTHING.upgrades, {});
});

test('the cars are free to choose, and a van has to be bought once', () => {
  let p = { ...NOTHING, savings: 300 };
  assert.deepEqual(IDS.filter((id) => mayDrive(p, id)), ['city', 'hatch', 'estate']);
  assert.equal(drive(p, 'estate').vehicle, 'estate');
  assert.equal(drive(p, 'van'), p, 'not without buying it');
  assert.equal(buyVan(p, 'bigVan'), p, 'nothing happens without the money');
  assert.equal(buyVan(p, 'city'), p);
  p = buyVan(p, 'van');
  assert.deepEqual([p.savings, p.vehicle, p.vans], [300 - VEHICLES.van.price, 'van', ['van']]);
  assert.equal(canBuyVan({ ...p, savings: 9999 }, 'van'), false, 'one is enough');
  p = drive(p, 'city');
  assert.equal(drive(p, 'van').vehicle, 'van', 'it stays in the garage');
  assert.deepEqual([NOTHING.vehicle, NOTHING.vans], ['hatch', []]);
  assert.equal(canBuyAny({ ...NOTHING, savings: 59 }), false);
  assert.equal(canBuyAny({ ...NOTHING, upgrades: readOwned('all'), savings: 280 }), true);
  assert.equal(canBuyAny({ ...NOTHING, upgrades: readOwned('all'), vans: ['van', 'bigVan'], savings: 9999 }), false);
});

test('what was bought works in every car and van', () => {
  for (const id of IDS) {
    const plain = fit({}, id), all = fit(readOwned('all'), id);
    assert.deepEqual([plain.care, plain.room, plain.space], [VEHICLES[id].care, VEHICLES[id].room, VEHICLES[id].space]);
    assert.ok(all.gps && all.care < plain.care && all.grip > plain.grip && all.braking > plain.braking && all.power > plain.power && all.topSpeed > plain.topSpeed && all.room === plain.room + 1, id);
  }
});

test('upgrades are saved, and levels that do not exist are not read', () => {
  const p = { ...NOTHING, days: 4, savings: 12.5, upgrades: { gps: 1, tyres: 2 } };
  assert.deepEqual(readProgress(writeProgress(p)), p);
  assert.deepEqual(readProgress('{"version":1,"days":2}').upgrades, {}, 'saved before there was a workshop');
  assert.deepEqual(readProgress('{"version":1,"upgrades":{"gps":7,"boxes":-1,"tyres":"x","engine":1.5,"wings":1}}').upgrades, { gps: 1, engine: 1 });
  assert.deepEqual(readOwned('all'), Object.fromEntries(UPGRADES.map((u) => [u.id, u.prices.length])));
  assert.deepEqual(readOwned('gps,tyres1,engine'), { gps: 1, tyres: 1, engine: 2 });
  assert.deepEqual(readOwned('none'), {});
});

const nothing = { near() {} } as never, go = { throttle: 1, brake: 0, steer: 0, handbrake: false };
function measure(owned: Owned, load = 0, id: VehicleId = 'hatch') {
  const f = fit(owned, id), car = new Car(), run = (seconds: number, c: Partial<typeof go>, until: () => boolean) => { let t = 0; for (; t < seconds && !until(); t += 1 / 120) car.step(1 / 120, { ...go, ...c }, nothing); return t; };
  Object.assign(car.tune, { power: f.power, topSpeed: f.topSpeed, grip: f.grip, braking: f.braking });
  car.load = load;
  car.vehicle = VEHICLES[id];
  const pull = run(20, {}, () => car.speed > 50 / 3.6), z = car.z;
  run(20, { throttle: 0, brake: 1 }, () => car.speed < 0.1);
  const stop = Math.abs(car.z - z);
  run(60, {}, () => false);
  const top = car.speed * 3.6;
  car.place(0, 0, 0); car.vz = -14;
  // a quarter turn at 50 km/h
  const from = { x: car.x, z: car.z };
  run(9, { throttle: 0.35, steer: 1 }, () => Math.abs(car.yaw) > Math.PI / 2);
  return { pull, stop, top, turn: Math.hypot(car.x - from.x, car.z - from.z) };
}

test('the car gets better, but stays the same small car', () => {
  const now = measure({}), tyres = measure({ tyres: 2 }), engine = measure({ engine: 2 }), full = measure({}, 1), fullBetter = measure({ engine: 2 }, 1), all = measure(readOwned('all'));
  const line = (m: typeof now) => `50 km/h in ${m.pull.toFixed(2)} s, stops in ${m.stop.toFixed(1)} m, turns in ${m.turn.toFixed(1)} m, top ${m.top.toFixed(0)} km/h`;
  console.log(['new ' + line(now), 'tyres ' + line(tyres), 'engine ' + line(engine), 'full ' + line(full), 'full, engine ' + line(fullBetter), 'all ' + line(all)].join('\n'));
  assert.ok(tyres.stop < now.stop * 0.88 && tyres.turn < now.turn * 0.92);
  assert.ok(engine.pull < now.pull * 0.82 && fullBetter.pull < full.pull * 0.82);
  assert.ok(all.top > now.top + 5 && all.top < now.top * 1.1);
  assert.deepEqual(measure({ gps: 1, boxes: 2, rack: 1 }), now, 'the others do not change how it drives');
  assert.deepEqual([STANDARD.care, STANDARD.room, STANDARD.gps], [1, 0, false]);
});

test('each car and van drives in its own way', () => {
  const m = Object.fromEntries(IDS.map((id) => [id, measure({}, 0, id)])) as Record<VehicleId, ReturnType<typeof measure>>;
  /** A full turn at walking pace: how wide a street has to be. */
  const wide = (id: VehicleId) => { const car = new Car(); car.vehicle = VEHICLES[id]; car.tune.grip = VEHICLES[id].grip; let least = Infinity, most = -Infinity; for (let i = 0; i < 6000 && Math.abs(car.yaw) < 7; i++) { car.step(1 / 120, { throttle: car.speed < 4 ? 0.3 : 0, brake: 0, steer: 1, handbrake: false }, nothing); if (Math.abs(car.yaw) > 0.7) { least = Math.min(least, car.x); most = Math.max(most, car.x); } } return most - least; };
  const turn = Object.fromEntries(IDS.map((id) => [id, wide(id)])) as Record<VehicleId, number>;
  console.log(IDS.map((id) => `${id}: 50 km/h in ${m[id].pull.toFixed(2)} s, stops in ${m[id].stop.toFixed(1)} m, turns in ${m[id].turn.toFixed(1)} m, top ${m[id].top.toFixed(0)} km/h, turning circle ${turn[id].toFixed(1)} m`).join('\n'));
  assert.ok(m.city.pull < m.hatch.pull && m.hatch.pull < m.estate.pull && m.estate.pull < m.van.pull && m.van.pull < m.bigVan.pull);
  assert.ok(m.city.stop < m.hatch.stop && m.bigVan.stop < m.hatch.stop * 1.2, 'the large van still stops in time');
  assert.ok(turn.city < turn.hatch * 0.85 && turn.hatch < turn.van && turn.van < turn.estate && turn.estate < turn.bigVan && turn.bigVan < 11);
  assert.ok(m.estate.top > m.hatch.top && m.bigVan.top > 120 && m.city.top > 120, 'fast enough for the motorway');
  // full: with everything that fits in, vans do not lose more than cars
  assert.ok(measure({ engine: 2 }, 1, 'bigVan').pull < measure({}, 1).pull * 1.15);
});

const streets = new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes);
/** Drives along a line, a metre at a time. */
function* along(line: [number, number][]) {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d < long; d++) yield { x: a[0] + ((b[0] - a[0]) * d) / long, z: a[1] + ((b[1] - a[1]) * d) / long };
  }
}
const length = (line: [number, number][]) => line.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0);

test('the GPS shows the way that is left, and finds another one for those who take a wrong turn', () => {
  const random = seeded(3), some = () => streets.stops[Math.floor(random() * streets.stops.length)];
  let searches = 0, slowest = 0, trips = 0, wrong = 0;
  const gps = new Gps((a, b) => { searches++; const began = performance.now(), p = roads.plan(a, b); slowest = Math.max(slowest, performance.now() - began); return p; });
  for (let i = 0; i < 80; i++) {
    const from = some(), to = some(), other = some(), route = roads.plan(from, to), away = roads.plan(from, other);
    if (!route || !away || route.metres > 5000) continue;
    trips++;
    searches = 0;
    let before = Infinity;
    for (const at of along(route.points)) {
      gps.update(1 / 15, at, to);
      const left = length(gps.path);
      assert.ok(left < before + 45, `${from.street} to ${to.street}: ${before.toFixed(0)} m were left, and then ${left.toFixed(0)}`);
      before = left;
    }
    assert.equal(searches, 1, 'nobody left the route');
    assert.ok(before < 25, `${before} m left at the end`);
    // now towards another place: every new route starts where the car is
    gps.update(1, from, null);
    let n = 0;
    for (const at of along(away.points)) { gps.update(1 / 15, at, to); if (++n > 700) break; const [x, z] = gps.path[0]; if (Math.hypot(x - at.x, z - at.z) > 60) wrong++; }
    gps.update(1, from, null);
    assert.deepEqual(gps.path, []);
  }
  console.log(`GPS: ${trips} trips, slowest search ${slowest.toFixed(1)} ms, ${wrong} m far from the route`);
  assert.ok(trips > 25);
  assert.equal(wrong, 0);
});
