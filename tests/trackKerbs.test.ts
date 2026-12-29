// Cars stay off the metro wherever it has a strip of its own, and may drive on the tracks of the old trams: tools/track-kerbs.ts. Needs public/city (npm run map).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Car } from '../src/car/physics.ts';
import { VEHICLES } from '../src/car/vehicles.ts';
import { ground, limit, roads, terrain, tracks, walls } from './city.ts';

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
/** Points of the metro on a strip of its own, by square. A few metres between two streets do not count. */
const own = new Map<string, [number, number, number][]>(), square = (x: number, z: number) => `${Math.floor(x / 4)} ${Math.floor(z / 4)}`;
for (const r of tracks.runs) {
  if (r.kind !== 'metro') continue;
  const off: boolean[] = [];
  for (let s = 0; s < r.length; s++) { const p = r.at(s); off.push(!r.isDark(s) && limit.inside(p.x, p.z) && Math.abs(p.y - terrain.at(p.x, p.z)) < 0.4 && toStreet(p.x, p.z, p.y) > 0.3); }
  off.forEach((_, s) => {
    for (let k = -5; k <= 5; k++) if (!off[s + k]) return;
    const p = r.at(s), key = square(p.x, p.z);
    if (!own.has(key)) own.set(key, []);
    own.get(key)!.push([p.x, p.z, p.y]);
  });
}
function toOwn(x: number, z: number, y: number) {
  let best = 9;
  for (const u of [-4, 0, 4]) for (const v of [-4, 0, 4]) for (const p of own.get(square(x + u, z + v)) ?? []) if (Math.abs(p[2] - y) < 1.5) best = Math.min(best, Math.hypot(p[0] - x, p[1] - z));
  return best;
}
/** Whether something low stands right beside a point: a kerb, or a platform. */
function tight(x: number, z: number, y: number) {
  let hit = false;
  walls.near(x, z, 1.8, (x0, z0, x1, z1, bottom, top) => {
    const ex = x1 - x0, ez = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez || 1)));
    if (top > y + 0.3 && bottom < y + 1 && Math.hypot(x - x0 - ex * t, z - z0 - ez * t) < 1.8) hit = true;
  });
  return hit;
}
const DT = 1 / 60, SMALL = VEHICLES.city;

/** Drives from a place towards another one for some seconds. Returns how close to the middle of a track the car came where that has its own strip. */
function push(x: number, z: number, y: number, tx: number, tz: number, turn: number) {
  const car = new Car();
  car.vehicle = SMALL;
  car.place(x, z, Math.atan2(x - tx, z - tz), y);
  let least = 9, where = '';
  for (let t = 0; t < 2.6; t += DT) {
    const want = Math.atan2(car.x - tx, car.z - tz), off = Math.atan2(Math.sin(want - car.yaw), Math.cos(want - car.yaw)), far = Math.hypot(tx - car.x, tz - car.z);
    car.step(DT, { throttle: car.speed < 7 ? 1 : 0, brake: 0, steer: far > 1.5 ? Math.max(-1, Math.min(1, -off * 3)) : turn, handbrake: false }, walls, ground);
    const d = toOwn(car.x, car.z, car.y);
    if (d < least && !limit.passed(car.x, car.z)) { least = d; where = `${car.x.toFixed(0)},${car.z.toFixed(0)}`; }
  }
  return { least, where };
}

test('no car gets onto a strip that belongs to the metro', () => {
  const found = new Map<string, string>();
  let runs = 0, strips = 0;
  for (const r of tracks.runs) for (let s = 4; s < r.length - 4; s += 9) {
    if (r.isDark(s) || r.kind !== 'metro') continue;
    const p = r.at(s), off = toStreet(p.x, p.z, p.y);
    if (off > 1.2 && toOwn(p.x, p.z, p.y) > 1) continue;
    if (!limit.inside(p.x, p.z) || limit.distance(p.x, p.z) < 6 || Math.abs(p.y - terrain.at(p.x, p.z)) > 0.4) continue;
    const go = (x: number, z: number, tx: number, tz: number) => {
      const y = ground.surface(x, z, p.y + 0.8);
      if (Math.abs(y - p.y) > 1 || tight(x, z, y) || (toStreet(x, z, y) > 3 && walls.firstHit(x, z, p.x, p.z, p.y + 1.1) < 1)) return; // behind a house
      runs++;
      const { least, where } = push(x, z, y, tx, tz, runs % 2 ? 1 : -1);
      if (least < 0.9) found.set(`${r.name} ${where}`, `${least.toFixed(1)}`);
    };
    if (off > 1.2) { // from both sides, across and at an angle
      strips++;
      for (const side of [-1, 1]) for (const slant of [0, 5]) {
        let at = 4.6; while (at < 9 && tracks.distance(p.x - p.dz * side * at, p.z + p.dx * side * at, p.y) < 4) at += 0.8; // outside the other track
        go(p.x - p.dz * side * at - p.dx * slant, p.z + p.dx * side * at - p.dz * slant, p.x + p.dx * slant, p.z + p.dz * slant);
      }
    } else if (off < -1.2) for (const way of [-1, 1]) go(p.x, p.z, p.x + p.dx * way * 14, p.z + p.dz * way * 14); // along the rails, from a street that crosses them
  }
  console.log(`${strips} places, ${runs} attempts, got onto the tracks: ${found.size} ${[...found].slice(0, 40).map((v) => v.join(' ')).join(' | ')}`);
  assert.ok(strips > 1500 && runs > 5000);
  assert.deepEqual([...found.keys()], []);
});

test('the player may drive on the tracks of the old trams', () => {
  let tried = 0, on = 0;
  const kept: string[] = [];
  for (const r of tracks.runs) for (let s = 4; s < r.length - 4; s += 12) {
    if (r.isDark(s) || r.kind !== 'old') continue;
    const p = r.at(s);
    if (toStreet(p.x, p.z, p.y) < 1.2 || !limit.inside(p.x, p.z) || limit.distance(p.x, p.z) < 6) continue;
    for (const side of [-1, 1]) {
      // from the asphalt beside the strip, if there is any
      let at = 2; while (at < 9 && toStreet(p.x - p.dz * side * at, p.z + p.dx * side * at, p.y) > -1.5) at += 0.5;
      const x = p.x - p.dz * side * at, z = p.z + p.dx * side * at;
      if (at >= 9 || walls.firstHit(x, z, p.x, p.z, p.y + 0.7) < 1) continue; // a lamp post, or a wall that was there before
      const car = new Car();
      car.vehicle = SMALL;
      car.place(x, z, Math.atan2(x - p.x, z - p.z), p.y);
      let least = 9;
      for (let t = 0; t < 2.5; t += DT) { car.step(DT, { throttle: car.speed < 5 ? 1 : 0, brake: 0, steer: 0, handbrake: false }, walls, ground); least = Math.min(least, Math.hypot(car.x - p.x, car.z - p.z)); }
      tried++;
      if (least < 1) on++; else kept.push(`${r.name} ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    }
  }
  console.log(`old trams: ${on} of ${tried} attempts to get onto the tracks worked. Not at ${kept.slice(0, 12).join(' | ')}`);
  assert.ok(tried > 100 && on / tried > 0.95, `${on} of ${tried}`);
});
