// The player's horn: some of the cars in front move over to the right where there is room, others hurry, and nobody gets hurt.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLACES, position } from '../src/places.ts';
import { seeded } from '../src/game/shift.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { BUS } from '../src/traffic/kinds.ts';
import { Parked } from '../src/traffic/parked.ts';
import { Path } from '../src/traffic/path.ts';
import { Traffic, TRAFFIC, type Body, type Vehicle } from '../src/traffic/traffic.ts';
import { crossings, ground, lamps, limit, manifest, roads, walls } from './city.ts';

const lanes = new Lanes(roads, limit, walls), DT = 1 / 30, parked = new Parked(lanes, ground, walls, limit, []);
/** How deep two cars are inside each other, in metres. */
function overlap(a: { x: number; z: number; yaw: number; long: number; wide: number }, b: typeof a) {
  let least = Infinity;
  for (const yaw of [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2]) {
    const nx = Math.sin(yaw), nz = Math.cos(yaw), size = (o: typeof a) => Math.abs(Math.cos(o.yaw - yaw)) * o.long + Math.abs(Math.sin(o.yaw - yaw)) * o.wide;
    least = Math.min(least, size(a) + size(b) - Math.abs((a.x - b.x) * nx + (a.z - b.z) * nz));
  }
  return Math.max(0, least);
}

/** Drives behind one car after another for some time, and blows the horn at each or keeps quiet. */
function follow(x: number, z: number, seconds: number, blow: boolean, total: Record<string, number>, notes: string[], seed = 11) {
  const random = seeded(seed), t = new Traffic(lanes, ground, random), me: Body & { horn?: boolean } = { x, z, y: roads.nearest(x, z, 300, true)!.y, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8 };
  t.most = Math.max(...TRAFFIC); t.crossings = crossings;
  t.fill(me);
  let front: Vehicle | null = null, since = 0, trail: { x: number; y: number; z: number; yaw: number }[] = [], most = 0, hurried = false;
  const been = new Set<Vehicle>();
  for (let f = 0; f < seconds / DT; f++) {
    if (!front || since > 14 || !t.cars.includes(front)) {
      if (front && since > 14) { total.followed++; if (most > 0.4) { total.aside++; total.metres += most; } else if (hurried) total.hurried++; }
      front = t.cars.filter((c) => c.kind !== BUS && c.speed > 5 && !been.has(c)).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0] ?? null;
      since = 0; trail = []; most = 0; hurried = false;
      if (front) been.add(front);
    }
    if (front) {
      since += DT;
      trail.push({ x: front.x, y: front.y, z: front.z, yaw: front.yaw });
      // 11 metres behind it, where it has been before
      while (trail.length > 1 && Math.hypot(trail[1].x - front.x, trail[1].z - front.z) > 11) trail.shift();
      const p = trail[0], away = Math.hypot(p.x - front.x, p.z - front.z) > 9;
      if (away) Object.assign(me, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, vx: front.vx, vz: front.vz });
      me.horn = blow && away && since > 4 && since < 4.6;
      most = Math.max(most, front.aside); hurried ||= front.hurry > 0;
    }
    t.step(DT, me, (px, _, pz) => Math.hypot(px - me.x, pz - me.z) < 150);
    if (f % 5) continue;
    for (const c of t.cars) {
      total.samples++;
      if (!c.aside) continue;
      total.over++;
      assert.ok(c.aside > 0 && c.aside < 3.3, `${c.aside} m aside`);
      const at = `${c.x.toFixed(0)},${c.z.toFixed(0)} ${c.aside.toFixed(1)} m aside`, note = (what: string) => { total[what]++; if (notes.length < 14) notes.push(`${what}: ${at}`); };
      if (t.cars.some((o) => o !== c && Math.abs(o.y - c.y) < 1.5 && overlap(c, o) > 0.15)) note('cars');
      if (parked.street(c.path.corners[c.path.index(c.at)].run >> 1).some((o) => overlap(c, o) > 0.1)) note('parked');
      lamps.near(c.x, c.z, 3, (lx, lz, bottom) => { if (Math.abs(bottom - c.y) < 2 && overlap(c, { x: lx, z: lz, yaw: 0, long: 0.1, wide: 0.1 }) > 0.05) note('posts'); });
      let hit = false;
      walls.near(c.x, c.z, 0.7, (x0, z0, x1, z1, bottom, top) => {
        if (top < c.y + 0.6 || bottom > c.y + 1.3) return;
        const ex = x1 - x0, ez = z1 - z0, u = Math.max(0, Math.min(1, ((c.x - x0) * ex + (c.z - z0) * ez) / (ex * ex + ez * ez || 1)));
        if (Math.hypot(c.x - x0 - ex * u, c.z - z0 - ez * u) < 0.6) hit = true;
      });
      if (hit) note('walls');
    }
  }
}
const fresh = () => ({ followed: 0, aside: 0, metres: 0, hurried: 0, samples: 0, over: 0, cars: 0, parked: 0, posts: 0, walls: 0 });

test('some drivers in front of the horn make room, and hit nothing', () => {
  const total = fresh(), quiet = fresh(), notes: string[] = [];
  // five times each: with only 40 cars, how many listen is mostly luck
  for (const seed of [11, 12, 13, 14, 15]) for (const p of PLACES) { const { x, z } = position(p, manifest.origin); follow(x, z, 90, true, total, notes, seed); }
  console.log(`${total.followed} cars followed: ${total.aside} moved over, by ${(total.metres / total.aside).toFixed(1)} m, ${total.hurried} hurried | ${total.over} moments aside, inside cars ${total.cars}, parked cars ${total.parked}, posts ${total.posts}, walls ${total.walls}\n  ${notes.join('\n  ')}`);
  assert.ok(total.followed > 120);
  const share = total.aside / total.followed, heeded = share + total.hurried / total.followed;
  assert.ok(share > 0.2, `only ${(share * 100).toFixed(0)}% moved over`);
  assert.ok(heeded > 0.4 && heeded < 0.95, `${(heeded * 100).toFixed(0)}% heard it`);
  for (const what of ['cars', 'parked', 'posts', 'walls'] as const) assert.ok(total[what] <= total.over * 0.01, `${total[what]} times inside ${what}`);
  // nobody moves over without a horn
  for (const p of PLACES.slice(0, 3)) { const { x, z } = position(p, manifest.origin); follow(x, z, 60, false, quiet, notes); }
  assert.equal(quiet.over + quiet.hurried, 0);
});

test('where there is no room, they hurry instead', () => {
  const random = seeded(5), total = fresh(), notes: string[] = [];
  for (let tries = 0; total.hurried < 2 && tries < 25; tries++) {
    let run = 0;
    do run = Math.floor(random() * lanes.open.length); while (!lanes.open[run] || lanes.length(run) < 90 || lanes.verge(run, 0) > 1.2);
    const path = new Path(lanes, random, run, 0), { x, z } = path.spot(lanes.length(run) / 2);
    follow(x, z, 45, true, total, notes);
  }
  console.log(`narrow streets: ${total.followed} cars followed, ${total.aside} moved over, ${total.hurried} hurried ${notes.join(' | ')}`);
  assert.ok(total.hurried >= 2);
});
