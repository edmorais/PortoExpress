// The player may drive on the tracks of the metro and the old trams, but not onto the upper deck of Luís I. Other cars keep off the metro. Needs public/city (npm run map).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Car } from '../src/car/physics.ts';
import { VEHICLES } from '../src/car/vehicles.ts';
import { seeded } from '../src/game/shift.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Traffic, TRAFFIC, type Body } from '../src/traffic/traffic.ts';
import { Trams } from '../src/traffic/trams.ts';
import { crossings, ground, limit, roads, terrain, tracks, walls } from './city.ts';

/** Metres from a point to the nearest asphalt at its height, less than 0 on it. */
function toStreet(x: number, z: number, y: number) {
  let best = 9;
  const { nodes: n, edges } = roads;
  for (const e of roads.within(x - 9, z - 9, x + 9, z + 9)) {
    const a = edges[e * 2], b = edges[e * 2 + 1], ex = n[b * 3] - n[a * 3], ez = n[b * 3 + 1] - n[a * 3 + 1], l2 = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((x - n[a * 3]) * ex + (z - n[a * 3 + 1]) * ez) / l2));
    if (Math.abs(roads.y[a] + (roads.y[b] - roads.y[a]) * t - y) < 1.5) best = Math.min(best, Math.hypot(x - n[a * 3] - ex * t, z - n[a * 3 + 1] - ez * t) - roads.half[e] / 10);
  }
  return best;
}
const DT = 1 / 60, SMALL = VEHICLES.city;
/** Drives towards a place for some seconds, or until done says so. */
function push(x: number, z: number, y: number, tx: number, tz: number, seconds: number, done: (car: Car) => boolean) {
  const car = new Car();
  car.vehicle = SMALL;
  car.place(x, z, Math.atan2(x - tx, z - tz), y);
  for (let t = 0; t < seconds; t += DT) {
    const want = Math.atan2(car.x - tx, car.z - tz), off = Math.atan2(Math.sin(want - car.yaw), Math.cos(want - car.yaw));
    car.step(DT, { throttle: car.speed < 8 ? 1 : 0, brake: 0, steer: Math.max(-1, Math.min(1, -off * 3)), handbrake: false }, walls, ground);
    if (done(car)) return true;
  }
  return false;
}

test('the player may drive on all tracks', () => {
  const beside = { metro: [0, 0], old: [0, 0] }, along = [0, 0], kept: string[] = [];
  for (const r of tracks.runs) for (let s = 4; s < r.length - 24; s += 12) {
    const p = r.at(s), off = toStreet(p.x, p.z, p.y);
    if (r.isDark(s) || !limit.inside(p.x, p.z) || limit.distance(p.x, p.z) < 6 || Math.abs(p.y - terrain.at(p.x, p.z)) > 0.4) continue;
    if (off > 1.2) for (const side of [-1, 1]) {
      // from the asphalt beside the strip, if there is any
      let at = 2; while (at < 9 && toStreet(p.x - p.dz * side * at, p.z + p.dx * side * at, p.y) > -1.5) at += 0.5;
      const x = p.x - p.dz * side * at, z = p.z + p.dx * side * at;
      if (at >= 9 || walls.firstHit(x, z, p.x, p.z, p.y + 0.7) < 1) continue; // a lamp post, a fence or a shelter
      const got = beside[r.kind];
      got[0]++;
      if (push(x, z, p.y, p.x, p.z, 2.5, (c) => Math.hypot(c.x - p.x, c.z - p.z) < 1)) got[1]++; else kept.push(`${r.name} ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    } else if (r.kind === 'metro' && off < -1.2) {
      // from a street that crosses the rails, along them
      const q = r.at(s + 16);
      if (r.isDark(s + 16) || toStreet(q.x, q.z, q.y) < 1.2 || walls.firstHit(p.x, p.z, q.x, q.z, p.y + 0.7) < 1) continue;
      along[0]++;
      if (push(p.x, p.z, p.y, q.x, q.z, 5, (c) => Math.hypot(c.x - q.x, c.z - q.z) < 1.5)) along[1]++; else kept.push(`${r.name} along ${q.x.toFixed(0)},${q.z.toFixed(0)}`);
    }
  }
  console.log(`from the side: metro ${beside.metro[1]} of ${beside.metro[0]}, old trams ${beside.old[1]} of ${beside.old[0]}; along the metro ${along[1]} of ${along[0]}. Not at ${kept.slice(0, 14).join(' | ')}`);
  for (const [tried, on] of [beside.metro, beside.old, along]) assert.ok(tried > 20 && on / tried > 0.95, `${on} of ${tried}`);
});

test('nobody gets onto the upper deck of Luís I', () => {
  // from every bit of asphalt and track near its ends that a car can get to
  const line = tracks.runs.find((r) => r.name === 'bridge')!, deck: { x: number; z: number; y: number }[] = [];
  for (let s = 0; s < line.length; s += 2) { const p = line.at(s); if (p.y - terrain.at(p.x, p.z) > 6) deck.push({ x: p.x, z: p.z, y: p.y }); }
  assert.ok(deck.length > 100);
  const onDeck = (c: Car) => deck.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 5 && Math.abs(p.y - c.y) < 1.5), starts: [number, number, number][] = [];
  for (const end of [deck[0], deck[deck.length - 1]]) {
    for (const e of roads.within(end.x - 190, end.z - 190, end.x + 190, end.z + 190)) {
      const a = roads.edges[e * 2] * 3, b = roads.edges[e * 2 + 1] * 3, n = roads.nodes;
      if (roads.connected(e) && Math.abs(roads.y[a / 3] - end.y) < 6) starts.push([(n[a] + n[b]) / 2, (n[a + 1] + n[b + 1]) / 2, roads.y[a / 3]]);
    }
  }
  for (let s = 0; s < line.length; s += 5) { const p = line.at(s); if (limit.inside(p.x, p.z) && p.z > deck[0].z + 25 && p.z < deck[0].z + 200) starts.push([p.x, p.z, p.y]); }
  let tries = 0;
  const found: string[] = [];
  for (const [x, z, y] of starts) {
    const end = Math.hypot(deck[0].x - x, deck[0].z - z) < Math.hypot(deck[deck.length - 1].x - x, deck[deck.length - 1].z - z) ? 0 : deck.length - 1, inner = end ? end - 12 : 12;
    for (const side of [-3, 0, 3]) {
      tries++;
      if (push(x, z, y, deck[inner].x + side, deck[inner].z, 22, onDeck)) found.push(`${x.toFixed(0)},${z.toFixed(0)}`);
    }
  }
  console.log(`${starts.length} places, ${tries} attempts, got onto the deck: ${found.length} ${found.slice(0, 12).join(' | ')}`);
  assert.ok(tries > 60);
  assert.deepEqual(found, []);
});

test('other cars cross the metro, but never drive along it', () => {
  // every metre of the metro above the ground
  type Piece = [x: number, z: number, y: number];
  const pieces = new Map<number, Piece[]>(), square = (x: number, z: number) => Math.floor(x / 5) * 8192 + Math.floor(z / 5), places: { x: number; y: number; z: number }[] = [];
  for (const r of tracks.runs) for (let s = 0; r.kind === 'metro' && s < r.length; s++) {
    if (r.isDark(s)) continue;
    const p = r.at(s), key = square(p.x, p.z);
    if (!pieces.has(key)) pieces.set(key, []);
    pieces.get(key)!.push([p.x, p.z, p.y]);
    if (s % 300 === 0 && limit.inside(p.x, p.z) && !places.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 200)) places.push({ x: p.x, y: p.y, z: p.z });
  }
  const onRails = (c: Body) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of pieces.get(square(c.x + i * 5, c.z + j * 5)) ?? []) if (Math.hypot(q[0] - c.x, q[1] - c.z) < 1.6 && Math.abs(q[2] - c.y) < 2) return true;
    return false;
  };
  const lanes = new Lanes(roads, limit, walls), step = 1 / 30, off = new Map<string, number>(), along = new Map<string, number>();
  let looks = 0, crossed = 0, longest = 0;
  places.forEach(({ x, y, z }, i) => {
    // at every second place the player stands in the street, so that cars have to get past
    const street = i % 2 ? roads.nearest(x, z, 60, true) : null, at = street ?? { x, y: y - 50, z };
    const me: Body = { x: at.x, y: at.y, z: at.z, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8 }, traffic = new Traffic(lanes, ground, seeded(5 + i)), trams = new Trams(tracks, lanes);
    traffic.most = Math.max(...TRAFFIC); traffic.trams = trams.near; traffic.crossings = crossings;
    for (let k = 0; k < 300; k++) trams.step(0.1, me, []);
    traffic.fill(me);
    const ridden = new Map<Body, number>();
    for (let f = 0; f < 30 / step; f++) {
      trams.step(step, me, traffic.cars); trams.rings.length = 0;
      traffic.step(step, me, (px, _, pz) => Math.hypot(px - x, pz - z) < 120);
      if (f % 5 === 0) for (const c of traffic.cars) {
        looks++;
        if (!onRails(c)) { ridden.delete(c); continue; }
        if (!ridden.has(c)) crossed++;
        const far = (ridden.get(c) ?? 0) + Math.hypot(c.vx, c.vz) * step * 5, name = `${Math.round(c.x / 20) * 20},${Math.round(c.z / 20) * 20}`;
        ridden.set(c, far); longest = Math.max(longest, far);
        // where the rails slant across a street, a car is on them for up to 20 m
        if (far > 30) along.set(name, Math.max(along.get(name) ?? 0, Math.round(far)));
        // buses cut a corner by up to 70 cm
        if (toStreet(c.x, c.z, c.y) > 1) off.set(name, (off.get(name) ?? 0) + 1);
      }
    }
  });
  const list = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${k} (${n})`).join(' | ') || 'nowhere';
  console.log(`${places.length} places, ${looks} looks: cars crossed the rails ${crossed} times and were on them for ${longest.toFixed(0)} m at most. Along the rails: ${list(along)}. Beside the street: ${list(off)}`);
  assert.ok(places.length > 30 && crossed > 100);
  assert.equal(along.size, 0, `along the rails at ${list(along)}`);
  assert.equal(off.size, 0, `on a strip of the metro at ${list(off)}`);
});
