// The metro, the old trams and the buses: tracks are free, nobody waits for ever, and nobody drives through anybody.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HALF, type Rail } from '../src/city/tracks.ts';
import { Car } from '../src/car/physics.ts';
import { seeded } from '../src/game/shift.ts';
import { People, type Driver } from '../src/people/people.ts';
import { Walks } from '../src/people/walks.ts';
import { BUS } from '../src/traffic/kinds.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Path } from '../src/traffic/path.ts';
import { TRAFFIC, Traffic, knock, type Body, type Vehicle } from '../src/traffic/traffic.ts';
import { Trams, type Tram } from '../src/traffic/trams.ts';
import { busStops, crossings, ground, limit, roads, tracks, walls, water, zones } from './city.ts';

const lanes = new Lanes(roads, limit, walls), far: Body = { x: 1e5, y: 0, z: 1e5, yaw: 0, vx: 0, vz: 0, long: 2, wide: 0.8 };
lanes.addStops(busStops);
const walks = new Walks(lanes, ground, walls, water, limit, zones, crossings);
const rail = (): Rail => ({ x: 0, y: 0, z: 0, wire: 0, dx: 0, dz: 0 }), name = (t: Tram) => tracks.runs[t.run].name;

/** How deep two bodies are inside each other, in metres. */
function overlap(a: Body, b: Body) {
  if (Math.abs(a.y - b.y) > 2 || Math.hypot(a.x - b.x, a.z - b.z) > a.long + b.long) return 0;
  let least = Infinity;
  for (const yaw of [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2]) {
    const nx = Math.sin(yaw), nz = Math.cos(yaw), size = (o: Body) => Math.abs(Math.cos(o.yaw - yaw)) * o.long + Math.abs(Math.sin(o.yaw - yaw)) * o.wide;
    least = Math.min(least, size(a) + size(b) - Math.abs((a.x - b.x) * nx + (a.z - b.z) * nz));
  }
  return Math.max(0, least);
}

test('nothing stands on the tracks, and they lie on the ground', () => {
  const blocked: string[] = [], floating: string[] = [], steep: string[] = [];
  let metres = 0, worst = 0;
  for (const run of tracks.runs) {
    const wide = HALF[run.kind] + 0.05;
    let was = -99, bad = -99;
    for (let s = 1; s < run.length - 1; s += 1) {
      const p = run.at(s, rail()), next = run.at(s + 1, rail()), inside = limit.inside(p.x, p.z) && limit.distance(p.x, p.z) > 3 && !run.isDark(s) && !run.isDark(s + 1);
      if (!inside || Math.hypot(next.x - p.x, next.z - p.z) > 1.5) continue;
      metres++;
      const where = `${run.name} ${s} (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`;
      for (const off of [-wide, 0, wide]) for (const up of [1, 1.6]) if (s - was > 12 && walls.firstHit(p.x - p.dz * off, p.z + p.dx * off, next.x - next.dz * off, next.z + next.dx * off, p.y + up) < 1) { was = s; blocked.push(`${where} at ${off.toFixed(1)} m, ${up} m up`); }
      const high = ground.surface(p.x, p.z, p.y + 0.6) - p.y;
      if (Math.abs(high) > 0.2 && s - bad > 12) { bad = s; floating.push(`${where} ${high.toFixed(2)}`); }
      worst = Math.max(worst, Math.abs(next.y - p.y));
      if (Math.abs(next.y - p.y) > 0.14) steep.push(`${where} ${(next.y - p.y).toFixed(2)}`);
    }
  }
  console.log(`${metres} m of track above ground\n  blocked: ${blocked.length} ${blocked.slice(0, 24).join(' | ')}\n  off the ground: ${floating.length} ${floating.slice(0, 24).join(' | ')}\n  steep: ${steep.length} ${steep.slice(0, 12).join(' | ')}`);
  assert.ok(metres > 20000);
  assert.deepEqual(blocked, []);
  assert.ok(floating.length <= 5, `${floating.length} places where the track is not on the ground`);
  assert.ok(steep.length / metres < 0.004 && worst < 0.26, `${steep.length} steep metres, the worst ${(worst * 100).toFixed(0)}%`); // where the ground beside a steep street is as steep as the street
});

test('for an hour, no tram waits long for another one', () => {
  const trams = new Trams(tracks, null), still = new Map<Tram, number>(), worst = new Map<string, number>(), DT = 0.1;
  let close = 0;
  for (let i = 0; i < 3600 / DT; i++) {
    trams.step(DT, far, []);
    for (const t of trams.all) { const w = t.speed < 0.05 ? (still.get(t) ?? 0) + DT : 0; still.set(t, w); worst.set(name(t), Math.max(worst.get(name(t)) ?? 0, w)); }
    if (i % 10) continue;
    for (const a of trams.all) for (const b of trams.all) if (a !== b && Math.abs(a.x - b.x) < 80 && Math.abs(a.z - b.z) < 80) for (const p of a.parts) for (const q of b.parts) if (!p.hidden && !q.hidden && overlap(p, q) > 0.15) close++;
  }
  console.log(`${trams.all.length} trams; longest waits: ${[...worst].map(([k, v]) => `${k} ${v.toFixed(0)} s`).join(', ')}`);
  assert.equal(close, 0, 'trams touch each other');
  for (const [k, v] of worst) assert.ok(v < 240, `${k}: somebody waited ${v.toFixed(0)} s`);
});

test('trams and cars get along', () => {
  // in the streets of Matosinhos, on the avenue in Gaia, by the river, and up in the old town
  const places: [string, number, number][] = [['Brito Capelo', 0, 0], ['Matosinhos', 0, 0], ['Gaia', 0, 0], ['Massarelos', 0, 0], ['Carmo', 0, 0], ['Batalha', 0, 0], ['Foz', 0, 0]], on: [number, number][] = [[0, 0.08], [0, 0.2], [5, 0.45], [6, 0.7], [10, 0.3], [10, 0.8], [6, 0.12]], DT = 1 / 30, notes: string[] = [];
  let deep = 0, samples = 0, moving = 0, all = 0, stuck = 0;
  places.forEach((p, i) => { const run = tracks.runs[on[i][0]]; let s = on[i][1] * run.length; while (run.isDark(s)) s += 5; const at = run.at(s, rail()); p[1] = at.x; p[2] = at.z; });
  for (const [what, x, z] of places) {
    const y = roads.nearest(x, z, 300, true)!.y - 50, me: Body = { x, y, z, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8 }, traffic = new Traffic(lanes, ground, seeded(3)), trams = new Trams(tracks, lanes);
    traffic.most = Math.max(...TRAFFIC); traffic.trams = trams.near; traffic.crossings = crossings;
    for (let i = 0; i < 600; i++) trams.step(0.1, me, []);
    traffic.fill(me);
    const passed = new Set<Tram>(), waits = new Map<Tram, number>(), run = new Map<Tram, number>(), seen = new Set<Vehicle>();
    let here = 0, touch = 0, longest = 0, go = 0, count = 0;
    for (let f = 0; f < 240 / DT; f++) {
      trams.step(DT, me, traffic.cars); trams.rings.length = 0; traffic.step(DT, me, (px, _, pz) => Math.hypot(px - x, pz - z) < 120);
      for (const t of trams.near) { passed.add(t); run.set(t, (run.get(t) ?? 0) + t.speed * DT); const w = t.speed < 0.1 && t.wait <= 0 && t.why !== 'single' && t.why !== 'tram' ? (waits.get(t) ?? 0) + DT : 0; waits.set(t, w); longest = Math.max(longest, w); }
      if (f % 6) continue;
      for (const c of traffic.cars) {
        count++; if (c.speed > 1) go++;
        if (c.stuck > 30 && !seen.has(c)) { seen.add(c); stuck++; }
        for (const t of trams.near) for (const p of t.parts) if (!p.hidden) { const d = overlap(c, p); if (d > 0.1) touch++; if (d > 0.5) { here++; if (notes.length < 14) notes.push(`${what} ${c.x.toFixed(0)},${c.z.toFixed(0)} ${d.toFixed(1)} m, car ${c.speed.toFixed(1)} m/s, ${name(t)} ${t.speed.toFixed(1)} m/s`); } }
      }
    }
    deep += here; samples += count; moving += go; all += passed.size;
    console.log(`${what.padEnd(13)} ${passed.size} trams, ${([...run.values()].reduce((a, b) => a + b, 0) / 1000).toFixed(1)} km, longest wait for cars ${longest.toFixed(0)} s | ${traffic.cars.length} cars, ${((100 * go) / count).toFixed(0)}% moving, ${seen.size} stuck, touching ${touch}, deep ${here} of ${count}`);
    assert.ok(longest < 60, `${what}: a tram waited ${longest.toFixed(0)} s for cars`);
  }
  console.log('  ' + notes.join('\n  '));
  assert.ok(all > 8, 'trams pass');
  assert.ok(deep / samples < 0.0003, 'cars and trams drive through each other');
  assert.ok(moving / samples > 0.6, 'most cars are on their way');
});

test('buses keep to their streets and stop where people wait', () => {
  let buses = 0, stops = 0, off = 0, samples = 0, km = 0, wall = 0, stuck = 0;
  const halted = new Set<string>(), bad: string[] = [];
  for (const [x, z] of [[-1500, -700], [250, -400], [900, -1500], [-3900, -1400], [600, 2300], [2200, 100]] as const) {
    const near = roads.nearest(x, z, 600, true)!, me: Body = { x, y: near.y - 50, z, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8 }, t = new Traffic(lanes, ground, seeded(9));
    t.most = Math.max(...TRAFFIC); t.crossings = crossings; t.fill(me);
    for (let f = 0; f < 120 * 30; f++) {
      t.step(1 / 30, me, (px, _, pz) => Math.hypot(px - x, pz - z) < 200);
      if (f % 15) continue;
      const some = t.cars.filter((c) => c.kind === BUS);
      buses = Math.max(buses, some.length);
      for (const c of some) {
        samples++; km += c.speed / 2000;
        if (c.stuck > 20) stuck++;
        if (c.halt && c.path.stops.length) halted.add(`${x} ${c.x.toFixed(0)} ${c.z.toFixed(0)}`);
        const run = c.path.corners.find((k) => k.at > c.at)?.run ?? c.path.corners[0].run;
        if (!roads.buses(run >> 1)) off++;
        let hit = false;
        walls.near(c.x, c.z, 6, (x0, z0, x1, z1, bottom, top) => {
          if (hit || top < c.y + 0.6 || bottom > c.y + 2.6) return;
          for (let k = 0; k <= 4 && !hit; k++) { const w: Body = { x: x0 + ((x1 - x0) * k) / 4, z: z0 + ((z1 - z0) * k) / 4, y: c.y, yaw: 0, vx: 0, vz: 0, long: 0.01, wide: 0.01 }; if (overlap(c, w) > 0.25) hit = true; }
        });
        if (hit) { wall++; if (bad.length < 12) bad.push(`${c.x.toFixed(0)},${c.z.toFixed(0)}`); }
      }
    }
  }
  stops = halted.size;
  console.log(`up to ${buses} buses at once, ${km.toFixed(1)} km, ${stops} stops made, ${((100 * off) / samples).toFixed(1)}% on other streets, ${((100 * stuck) / samples).toFixed(1)}% stuck, in walls ${((100 * wall) / samples).toFixed(2)}% ${bad.join(' | ')}`);
  assert.ok(buses >= 4 && stops / km > 0.45, `${buses} buses, ${stops} stops in ${km.toFixed(1)} km`);
  assert.ok(off / samples < 0.03, 'buses leave their streets');
  assert.ok(wall / samples < 0.01, 'buses drive into houses');
});

test('bus stops lie on streets with buses, and paths of buses are gentle', () => {
  let bad = 0;
  for (const run of lanes.stops.keys()) if (!roads.buses(run >> 1)) bad++;
  assert.ok(lanes.stops.size > 800, `${lanes.stops.size} stretches with a stop`);
  assert.ok(bad / lanes.stops.size < 0.02, `${bad} stops on other streets`);
  const runs = [...lanes.stops.keys()].filter((r) => lanes.open[r] && !lanes.fast(r) && lanes.suits(r) === 1), random = seeded(4);
  let on = 0, all = 0;
  for (let i = 0; i < 300; i++) {
    const path = new Path(lanes, random, runs[Math.floor(random() * runs.length)], 0, true);
    path.reach(600);
    for (const c of path.corners) { all++; if (roads.buses(c.run >> 1)) on++; }
  }
  console.log(`paths of buses: ${((100 * on) / all).toFixed(1)}% on their streets`);
  assert.ok(on / all > 0.93);
});

test('people keep off the tracks when a tram comes', () => {
  let people = 0, under = 0, passed = 0, waited = 0;
  for (const [r, share] of [[4, 0.35], [6, 0.93], [10, 0.45], [0, 0.17]] as const) {
    const run = tracks.runs[r]; let s = share * run.length; while (run.isDark(s)) s += 5;
    const { x, z } = run.at(s, rail()), y = roads.nearest(x, z, 300, true)!.y - 50, me: Driver = { x, y, z, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8, turn: 0, horn: false }, trams = new Trams(tracks, lanes), folk = new People(walks, ground, walls, [{ x, z, many: 1 }], seeded(5));
    folk.trams = trams.near; folk.fill(me);
    const near = new Set<Tram>();
    for (let f = 0; f < 220 * 30; f++) {
      trams.step(1 / 30, me, []); trams.rings.length = 0; folk.step(1 / 30, me, [], [], () => false);
      if (f % 4) continue;
      for (const t of trams.near) for (const p of t.parts) if (!p.hidden) for (const w of folk.all) {
        const s = Math.sin(p.yaw), k = Math.cos(p.yaw), dx = w.x - p.x, dz = w.z - p.z;
        if (Math.abs(w.y - p.y) > 2 || Math.abs(dx * s + dz * k) > p.long || w.state === 'inside') continue;
        const side = Math.abs(dx * k - dz * s);
        if (side < p.wide + 4) near.add(t);
        if (side < p.wide - 0.1) under++; else if (side < p.wide + 1.5 && t.speed > 1) waited++;
      }
    }
    people += folk.all.length; passed += near.size;
  }
  console.log(`${people} people, ${passed} trams close to them, ${under} moments under a tram, ${waited} right beside one`);
  assert.ok(people > 60 && passed > 3);
  assert.ok(under < 4, `${under} moments with somebody under a tram`);
});

test('a tram is too heavy to be pushed, and never drives through the player', () => {
  const still = { throttle: 0, brake: 0, steer: 0, handbrake: false }, size = (c: Car): Body => ({ x: c.x, y: c.y, z: c.z, yaw: c.yaw, vx: 0, vz: 0, long: 1.95, wide: 0.78 });
  // the player's speed, from which side, and how far beside the front of the tram; the last ones stand on the track, much too close for it to stop
  for (const [r, share] of [[0, 0.17], [6, 0.5]] as const) for (const [speed, angle, back, rolls] of [[14, Math.PI / 2, 4, 0], [20, -Math.PI / 2, 5, 6], [12, 0.6, 1, 0], [0, Math.PI / 2, -5, 8], [0, 0.3, -4, 6]] as const) {
    const trams = new Trams(tracks, lanes), run = tracks.runs[r], t = trams.all.find((o) => o.run === r)!, car = new Car();
    for (const o of trams.all) if (o !== t) o.at = o.long + 1;
    t.at = share * run.length; while (run.isDark(t.at) || run.isDark(t.at - 40) || run.isDark(t.at + 40)) t.at += 10;
    t.speed = t.wait = 0; t.next = run.stops.filter(([at]) => at <= t.at + 40).length;
    const p = run.at(t.at - back, rail()), yaw = Math.atan2(-p.dx, -p.dz) + angle, from = speed ? 7 : 0;
    car.place(p.x + Math.sin(yaw) * from, p.z + Math.cos(yaw) * from, yaw, p.y); car.vx = -Math.sin(yaw) * speed; car.vz = -Math.cos(yaw) * speed; trams.step(1e-6, size(car), []); t.speed = rolls; t.wait = rolls ? 0 : 60;
    const at = t.at; let hit = 0, deepest = 0, inside = 0;
    for (let i = 0; i < 480; i++) {
      if (i % 2 === 0) trams.step(1 / 60, { ...size(car), vx: car.vx, vz: car.vz }, []);
      car.step(1 / 120, still, { near() {} } as never, { surface: () => p.y });
      for (const part of t.parts) if (!part.hidden) knock(car, part);
      hit = Math.max(hit, car.impact);
      const deep = Math.max(...t.parts.filter((q) => !q.hidden).map((q) => overlap(size(car), q)));
      deepest = Math.max(deepest, deep); inside = i > 440 ? Math.max(inside, deep) : 0;
    }
    const what = `${run.name}: ${speed} m/s from ${((angle * 180) / Math.PI).toFixed(0)} degrees, tram at ${rolls} m/s: hit ${hit.toFixed(1)}, the tram went ${(t.at - at).toFixed(1)} m, the car ends ${Math.hypot(car.x - p.x, car.z - p.z).toFixed(1)} m from there, deepest ${deepest.toFixed(2)} m, at last ${inside.toFixed(2)} m`;
    console.log(what);
    assert.ok(speed ? hit > speed * 0.3 : true, what);
    assert.ok(rolls || t.at === at, what);
    assert.ok(deepest < 0.6 && inside < 0.1, what);
  }
});
