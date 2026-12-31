// The lost tiles: where they hang, how they are found, what is saved, the paints that they are worth, and the words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Autopilot } from '../src/car/autopilot.ts';
import { COLOUR_IDS, inks, SPECIAL } from '../src/car/colours.ts';
import { Car } from '../src/car/physics.ts';
import { cloth, swatch } from '../src/car/patterns.ts';
import { VEHICLES } from '../src/car/vehicles.ts';
import { gift, NOTHING, paint, readProgress, writeProgress } from '../src/game/progress.ts';
import { Streets } from '../src/game/streets.ts';
import { AREAS, circleOf, complete, HUNT, reached, readFound, spots, TILES, tilesOf, writeFound, type TileId } from '../src/game/tiles.ts';
import { en } from '../src/text/en.ts';
import { pt } from '../src/text/pt.ts';
import { en as talkEn } from '../src/text/talk.en.ts';
import { pt as talkPt } from '../src/text/talk.pt.ts';
import { DEPOTS, position } from '../src/places.ts';
import { tilePicture } from '../src/ui/tilePictures.ts';
import { ground, limit, manifest, roads, walls } from './city.ts';

const streets = new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes);
const all = spots(roads, manifest.origin), ids = TILES.map((t) => t.id as TileId);

test('24 tiles, six in each part of the city, each on a road that the player can get to', () => {
  assert.equal(all.length, 24);
  assert.equal(new Set(ids).size, 24);
  for (const area of AREAS) assert.equal(tilesOf(area).length, 6, area);
  const from = position(DEPOTS[0], manifest.origin);
  for (const s of all) {
    const on = roads.nearest(s.x, s.z, 4, true, s.y), way = roads.plan(from, s);
    assert.ok(on && Math.abs(on.y - s.y) < 1.5, `${s.id} is not on a road`);
    assert.ok(limit.inside(s.x, s.z) && limit.distance(s.x, s.z) > 20, `${s.id} is too close to the end of the map`);
    assert.ok(way && way.metres > 200, `${s.id}: no way there`);
    assert.ok(streets.of(on.edge), `${s.id}: a street without a name`);
    // a car can stand below it without touching a wall
    const car = new Car();
    car.place(s.x, s.z, Math.atan2(-on.dx, -on.dz), s.y);
    for (let i = 0; i < 60; i++) car.step(1 / 120, { throttle: 0, brake: 1, handbrake: true, steer: 0 } as Parameters<Car['step']>[1], walls, ground);
    assert.ok(Math.hypot(car.x - s.x, car.z - s.z) < 1.5, `${s.id}: pushed away by ${Math.hypot(car.x - s.x, car.z - s.z).toFixed(1)} m`);
    assert.equal(reached(all, [], car)?.id, s.id, `${s.id}: ${(car.y - s.y).toFixed(1)} m too high`);
  }
  // far enough apart that nobody finds two at once
  for (const a of all) for (const b of all) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 100, `${a.id} and ${b.id}`);
});

test('driving to a tile is enough to find it, with a small car and with the biggest van', () => {
  for (const [i, s] of all.entries()) {
    const from = roads.plan(position(DEPOTS[i % DEPOTS.length], manifest.origin), s)!, points = from.points as [number, number][];
    let k = points.length - 1;
    for (let metres = 0; k > 0 && metres < 260; k--) metres += Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
    // on past the tile: the computer brakes before the end of its way
    const [a, b] = points.slice(-2), long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, on = [b[0] + ((b[0] - a[0]) / long) * 5, b[1] + ((b[1] - a[1]) / long) * 5] as [number, number];
    const pilot = new Autopilot([...points.slice(k), on], 8), car = new Car();
    car.vehicle = VEHICLES[i % 2 ? 'bigVan' : 'hatch'];
    car.place(...pilot.start, pilot.startYaw, from.heights[k] ?? undefined);
    let found: string | undefined, seconds = 0;
    for (; seconds < 150 && !found; seconds += 1 / 120) { car.step(1 / 120, pilot.drive(car, 1 / 120), walls, ground); found = reached(all, [], car)?.id; }
    assert.equal(found, s.id, `${s.id}: ${Math.hypot(car.x - s.x, car.z - s.z).toFixed(1)} m away after ${seconds.toFixed(0)} s`);
  }
});

test('a tile is found once, and not from another storey', () => {
  const s = all.find((t) => t.id === 'snail')!;
  assert.equal(reached(all, [], s)?.id, 'snail');
  assert.equal(reached(all, ['snail'], s), undefined);
  assert.equal(reached(all, [], { ...s, y: s.y - HUNT.high - 0.5 }), undefined, 'below the roof');
  assert.equal(reached(all, [], { ...s, x: s.x + HUNT.near + 0.1 }), undefined);
});

test('what was found is saved, and damaged data counts as nothing', () => {
  const some: TileId[] = ['sunset', 'cat', 'boat'];
  assert.deepEqual(readFound(writeFound(some)), some);
  for (const bad of [null, '', '{', '{}', '3', 'null', '["dragon"]']) assert.deepEqual(readFound(bad), [], String(bad));
  assert.deepEqual(readFound('["cat","cat",7,"dragon"]'), ['cat']);
  assert.ok(!complete(tilesOf('old').slice(1), 'old') && complete(tilesOf('old'), 'old') && !complete(tilesOf('old'), 'gaia'));
  // money for a tile, also before the first day of work
  const p = readProgress(writeProgress(gift(gift(NOTHING, HUNT.fee), 0.1)));
  assert.equal(p.savings, HUNT.fee + 0.1);
  assert.equal(p.days, 0);
});

test('the circle on the map has the tile in it, but never in the middle', () => {
  for (const s of all) {
    const c = circleOf(s), away = Math.hypot(c.x - s.x, c.z - s.z);
    assert.ok(away < c.radius * 0.8 && away > c.radius * 0.3, `${s.id}: ${away.toFixed(0)} m`);
    assert.deepEqual(circleOf(s), c);
  }
});

test('every part of the city is worth a paint of its own', () => {
  const special = COLOUR_IDS.filter((c) => SPECIAL[c]);
  assert.deepEqual(special.flatMap((c) => SPECIAL[c]!.area ?? []).sort(), [...AREAS].sort());
  assert.deepEqual(special.filter((c) => !SPECIAL[c]!.area), ['filigree'], 'and one is for a name in the whole city');
  assert.equal(new Set(special.map((c) => SPECIAL[c]!.number)).size, special.length);
  for (const c of special) {
    const { fill, defs } = cloth(c);
    assert.match(fill, /^url\(#cloth\d+\)$/);
    assert.ok(defs.includes(fill.slice(5, -1)) && cloth(c).fill !== fill, 'a name of its own');
    assert.match(swatch(c), /data:image\/svg/);
    assert.equal(readProgress(writeProgress(paint(NOTHING, 'hatch', c))).paint.hatch, c, 'the paint is saved');
  }
  assert.equal(cloth('red').fill, inks('red').body);
  assert.equal(swatch('red'), inks('red').body);
});

test('a picture for each of them', () => {
  for (const id of ids) { const p = tilePicture(id); assert.match(p, /^<svg [^>]*xmlns=/, id); assert.ok(!/NaN|undefined/.test(p) && p.endsWith('</svg>'), id); }
  assert.equal(new Set(ids.map(tilePicture)).size, ids.length);
});

test('all the words are there in both languages, and none is too long for its place', () => {
  for (const [t, talk] of [[en, talkEn], [pt, talkPt]] as const) {
    assert.deepEqual(Object.keys(t.lost).sort(), [...ids].sort());
    assert.equal(new Set(ids.map((id) => t.lost[id].name)).size, ids.length);
    for (const id of ids) { const { name, clue } = t.lost[id]; assert.ok(name.length <= 22 && clue.length > 40 && clue.length <= 140, `${id}: ${clue.length}`); }
    const { none, first, areas, all: last } = talk.boss.tiles;
    for (const words of [none, first, last, ...Object.values(areas)]) assert.ok(words.length > 40 && words.length <= 140, words);
    for (const a of AREAS) assert.ok(areas[a] && t.areas[a]);
  }
  for (const id of ids) assert.notEqual(en.lost[id].clue, pt.lost[id].clue);
});
