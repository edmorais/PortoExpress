// Which parts of the city are busy, and when, and that the people really are there.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dayAt } from '../src/city/day.ts';
import { seeded } from '../src/game/shift.ts';
import { LEVELS } from '../src/quality.ts';
import { sights } from '../src/people/bustle.ts';
import { People, type Driver } from '../src/people/people.ts';
import { Walks } from '../src/people/walks.ts';
import { position } from '../src/places.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { bustle, crossings, ground, limit, manifest, roads, walls, water, zones } from './city.ts';

const busy = bustle(), lanes = new Lanes(roads, limit, walls), walks = new Walks(lanes, ground, walls, water, limit, zones, crossings), crowds = sights(manifest.origin);
const SPOTS = {
  ribeira: [41.1409, -8.6131], galerias: [41.1471, -8.6141], santaCatarina: [41.1495, -8.6062], flores: [41.1436, -8.6127],
  polo: [41.175, -8.6038], isep: [41.1784, -8.609], economia: [41.1756, -8.6002], hospital: [41.1812, -8.6015],
  paranhos: [41.17, -8.605], bonfim: [41.153, -8.593], mill: [41.1424, -8.5741],
} as const;
type Spot = keyof typeof SPOTS;
const OUT: Spot[] = ['ribeira', 'galerias', 'santaCatarina', 'flores'], CAMPUS: Spot[] = ['polo', 'isep', 'economia', 'hospital'], QUIET: Spot[] = ['paranhos', 'bonfim', 'mill'];
/** Where a player could be: on the road, on a campus. The others are places for people only, or beside the street. */
const at = (s: Spot) => { const p = position({ lat: SPOTS[s][0], lon: SPOTS[s][1] }, manifest.origin), r = CAMPUS.includes(s) ? roads.nearest(p.x, p.z, 300, false)! : p; return { x: r.x, z: r.z }; };
const much = (s: Spot, hour: number) => { const { x, z } = at(s); return busy.at(x, z, hour); };
const driver = (s: Spot): Driver => { const { x, z } = at(s); return { x, z, y: roads.nearest(x, z, 300, true)!.y, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8, turn: 0, horn: false }; };
function crowd(s: Spot, hour: number, most = 110) {
  const people = new People(walks, ground, walls, crowds, seeded(4));
  Object.assign(people, { most, reach: 120, hour, busy: dayAt(hour).people, bustle: busy });
  people.fill(driver(s));
  return people;
}

test('cafés fill up in the evening, and campuses during the day', () => {
  for (const s of OUT) { assert.ok(much(s, 13) > 0.6, `${s} at lunch: ${much(s, 13).toFixed(2)}`); assert.ok(much(s, 22) > 0.6, `${s} at ten in the evening: ${much(s, 22).toFixed(2)}`); assert.ok(much(s, 5) < 0.2, `${s} at five in the morning: ${much(s, 5).toFixed(2)}`); }
  for (const s of CAMPUS) { assert.ok(much(s, 10) > 0.4, `${s} in the morning: ${much(s, 10).toFixed(2)}`); assert.ok(much(s, 23) < much(s, 10) / 2, `${s} at night: ${much(s, 23).toFixed(2)}`); }
  for (const s of QUIET) for (const hour of [8, 13, 18, 22]) assert.ok(much(s, hour) < 0.15, `${s} at ${hour}: ${much(s, hour).toFixed(2)}`);
  // everywhere, at any hour, a number from 0 to 1, also beyond the edge of the map
  for (let i = 0; i < 4000; i++) { const x = -9000 + (i * 7919) % 18000, z = -6000 + (i * 104729) % 12000, v = busy.at(x, z, i % 24); assert.ok(v >= 0 && v <= 1, `${v} at ${x}, ${z}`); }
});

test('many more people are out in busy places, and they are close by', () => {
  const lines: string[] = [], near = (p: People, s: Spot) => p.all.filter((o) => Math.hypot(o.x - at(s).x, o.z - at(s).z) < 60).length;
  for (const s of [...OUT, ...CAMPUS]) { const p = crowd(s, s === 'galerias' ? 22 : 10.5); lines.push(`${s}: ${p.all.length}, ${near(p, s)} within 60 m`); assert.ok(p.all.length > (OUT.includes(s) ? 150 : 90), lines.at(-1)); assert.ok(near(p, s) > 25, lines.at(-1)); assert.ok(p.range >= 75 && p.range < 118, `${s}: up to ${p.range.toFixed(0)} m away`); }
  for (const s of QUIET) { const p = crowd(s, 13); lines.push(`${s}: ${p.all.length}`); assert.ok(p.all.length > 5 && p.all.length < 70, lines.at(-1)); assert.ok(p.range > 110); }
  console.log(lines.join(' | '));
});

test('never more people than can be drawn, at any level of the graphics', () => {
  const room = Number(/const MOST = (\d+)/.exec(readFileSync(new URL('../src/people/figures.ts', import.meta.url), 'utf8'))![1]);
  let before = Infinity;
  for (const { people } of LEVELS) {
    const p = crowd('ribeira', 18.5, people), n = p.all.length + Math.round(people * 0.45 * 1.4); // and all the guests there may be
    assert.ok(n < room, `${n} people, but room for ${room}`);
    assert.ok(p.all.length <= before);
    before = p.all.length;
  }
});

test('people walk beside the small roads of a campus, on free and level ground', () => {
  let places = 0, wrong = 0;
  for (const s of CAMPUS) { const { x, z } = at(s); for (const e of roads.within(x - 150, z - 150, x + 150, z + 150)) if (!roads.kinds[e] && walks.open(e)) for (const side of [-1, 1]) for (const p of walks.side(e, side)) if (p) {
    places++;
    const road = roads.nearest(p.x, p.z, 12, false, p.y);
    if ((road && road.distance < roads.half[road.edge] / 10 - 0.05 && walls.firstHit(p.x, p.z, p.x + p.nx * 0.6, p.z + p.nz * 0.6, p.y + 0.6) === 1) || Math.abs(ground.surface(p.x, p.z, p.y + 1) - p.y) > 0.1) wrong++;
    if (p.room > 0.3) assert.equal(walls.firstHit(p.x, p.z, p.x + p.nx * p.room, p.z + p.nz * p.room, p.y + 0.6), 1, `a wall at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
  } }
  console.log(`${places} places beside service roads, ${wrong} of them on a road or off the ground`);
  assert.ok(places > 1500, `${places} places`);
  assert.ok(wrong <= places * 0.01, `${wrong} of ${places}`);
});

test('the crowd grows and shrinks without anybody vanishing before the eyes of the player', () => {
  // out of a quiet street, through Ribeira and back: whoever goes must be far away, or out of sight
  const people = crowd('bonfim', 18.5), car = driver('bonfim'), ways = [at('bonfim'), at('ribeira'), at('bonfim')];
  let gone = 0;
  for (let leg = 1; leg < ways.length; leg++) for (let f = 0; f < 1500; f++) {
    const [a, b] = [ways[leg - 1], ways[leg]], k = f / 1500, long = Math.hypot(b.x - a.x, b.z - a.z), v = long / 50;
    Object.assign(car, { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, y: 200, vx: ((b.x - a.x) / long) * v, vz: ((b.z - a.z) / long) * v });
    const before = new Map(people.all.map((p) => [p, Math.hypot(p.x - car.x, p.z - car.z)])), range = people.range;
    people.step(1 / 30, car, [], [], () => true);
    const now = new Set(people.all);
    for (const [p, d] of before) if (!now.has(p)) { gone++; assert.ok(p.lost > 2 || d > range - 4, `somebody vanished ${d.toFixed(0)} m away, with others up to ${range.toFixed(0)} m`); }
  }
  assert.ok(gone > 50, `only ${gone} left`);
});
