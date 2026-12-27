// Motorways are even, have a barrier between their two directions, and slip roads that leave them gently. Needs public/city (npm run map).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { edges, ground, kinds, limit, links, manifest, point, roads, terrain, walls } from './city.ts';
import { position } from '../src/places.ts';
import { Car } from '../src/car/physics.ts';

const FAST = ['motorway', 'trunk'].map((c) => manifest.classes.indexOf(c));
const list = (l: string[]) => l.slice(0, 10).join(' | ');
const spot = (x: number, z: number) => `${x.toFixed(0)},${z.toFixed(0)}`;
const atTurn = (x: number, z: number, reach: number) => manifest.turns.some((t) => t.some((p) => Math.hypot(p[0] - x, p[1] - z) < reach));

/** Where a motorway ends and its two directions become one street. */
const joints = [...links].filter(([n, l]) => {
  const fast = l.filter((e) => FAST.includes(kinds[e])).map((e) => {
    const [ax, az] = point(edges[e * 2]), [bx, bz] = point(edges[e * 2 + 1]), d = Math.hypot(bx - ax, bz - az) || 1;
    return { in: edges[e * 2 + 1] === n, x: (bx - ax) / d, z: (bz - az) / d };
  });
  return fast.some((a) => a.in && fast.some((b) => !b.in && a.x * b.x + a.z * b.z < -0.8));
}).map(([n]) => point(n));
const joined = (x: number, z: number, reach: number) => joints.some((p) => Math.hypot(p[0] - x, p[1] - z) < reach);

/** The motorways of the original street data, every 10 m: position and direction of traffic. */
const data = JSON.parse(readFileSync(new URL('../data/porto-roads.json', import.meta.url), 'utf8')) as {
  nodes: Record<string, [number, number]>; ways: { nodes: number[]; tags: Record<string, string> }[] };
interface Spot { x: number; z: number; dx: number; dz: number; tunnel: boolean }
const spots: Spot[] = [], grid = new Map<string, Spot[]>();
for (const { nodes: line, tags } of data.ways) {
  if (!['motorway', 'trunk'].includes(tags.highway) || (tags.oneway ?? 'yes') !== 'yes') continue;
  const p = line.map((n) => position({ lat: data.nodes[n][0], lon: data.nodes[n][1] }, manifest.origin));
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z), n = Math.max(1, Math.round(d / 10));
    if (d < 0.5) continue;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, s = { x: p[i - 1].x + (p[i].x - p[i - 1].x) * t, z: p[i - 1].z + (p[i].z - p[i - 1].z) * t, dx: (p[i].x - p[i - 1].x) / d, dz: (p[i].z - p[i - 1].z) / d, tunnel: 'tunnel' in tags };
      if (!limit.inside(s.x, s.z) || limit.distance(s.x, s.z) < 15) continue;
      spots.push(s);
      const key = `${Math.floor(s.x / 40)}_${Math.floor(s.z / 40)}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key)!.push(s);
    }
  }
}

/** The motorway that is now where one was, in the same direction. */
function now(s: Spot) {
  let best = -1, least = 9, x = 0, z = 0, y = 0;
  for (const e of roads.within(s.x - 10, s.z - 10, s.x + 10, s.z + 10)) {
    if (!FAST.includes(kinds[e]) || roads.covered[e]) continue;
    const a = edges[e * 2], b = edges[e * 2 + 1], [ax, az] = point(a), [bx, bz] = point(b), ex = bx - ax, ez = bz - az, l = Math.hypot(ex, ez);
    if ((ex * s.dx + ez * s.dz) / l < 0.95) continue;
    const t = Math.max(0, Math.min(1, ((s.x - ax) * ex + (s.z - az) * ez) / l / l)), px = ax + ex * t, pz = az + ez * t, d = Math.hypot(s.x - px, s.z - pz) - roads.half[e] / 100;
    if (d < least) { least = d; best = e; x = px; z = pz; y = roads.y[a] + (roads.y[b] - roads.y[a]) * t; }
  }
  return best < 0 ? undefined : { e: best, x, z, y };
}

test('there is a barrier between the two directions of every motorway', () => {
  let pairs = 0;
  const open: string[] = [];
  for (const s of spots) {
    if (s.tunnel) continue;
    // the other direction, on the left
    let other: Spot | undefined, least = 32;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of grid.get(`${Math.floor(s.x / 40) + i}_${Math.floor(s.z / 40) + j}`) ?? []) {
      const x = o.x - s.x, z = o.z - s.z, left = x * s.dz - z * s.dx, along = x * s.dx + z * s.dz;
      if (o.dx * s.dx + o.dz * s.dz < -0.95 && left > 3 && left < least && Math.abs(along) < 6 && !o.tunnel) { least = left; other = o; }
    }
    if (!other) continue;
    const a = now(s), b = now(other);
    if (!a || !b || a.e === b.e || Math.abs(a.y - b.y) > 2.5 || atTurn(a.x, a.z, 28) || joined(a.x, a.z, 28)) continue;
    pairs++;
    if (walls.firstHit(a.x, a.z, b.x, b.z, Math.max(a.y, b.y) + 0.45) === 1) open.push(spot(a.x, a.z));
  }
  console.log(`motorways with two directions side by side: ${(pairs / 100).toFixed(1)} km counted once for each direction, open at ${open.length} places: ${list(open)}`);
  assert.ok(pairs > 3500);
  assert.ok(open.length < pairs * 0.004, 'gaps in the barrier');
});

test('no car gets across to the other direction', () => {
  let runs = 0;
  const across: string[] = [];
  for (let i = 0; i < spots.length; i += 23) {
    const a = now(spots[i]);
    if (!a || spots[i].tunnel || atTurn(a.x, a.z, 60) || joined(a.x, a.z, 60)) continue;
    const { dx, dz } = spots[i];
    // is the other direction there?
    let far: { x: number; z: number } | undefined;
    for (let d = 7; d < 26 && !far; d += 1.5) { const p = roads.nearest(a.x + dz * d, a.z - dx * d, 2); if (p && p.edge !== a.e && FAST.includes(kinds[p.edge]) && Math.abs(p.y - a.y) < 1 && p.dx * dx + p.dz * dz < -0.9) far = p; }
    if (!far) continue;
    runs++;
    const car = new Car();
    car.place(a.x, a.z, Math.atan2(-(dx + dz * 0.45), -(dz - dx * 0.45)), a.y);
    car.vx = (dx + dz * 0.45) * 22; car.vz = (dz - dx * 0.45) * 22;
    for (let t = 0; t < 2.5; t += 1 / 120) {
      car.step(1 / 120, { throttle: 1, brake: 0, steer: 0, handbrake: false }, walls, ground);
      const p = roads.nearest(car.x, car.z, 3);
      if (p && FAST.includes(kinds[p.edge]) && p.dx * dx + p.dz * dz < -0.9 && Math.abs(p.y - car.y) < 1 && p.distance < 1.5) { across.push(spot(a.x, a.z)); break; }
    }
  }
  console.log(`the directions join at ${joints.length} places: ${list(joints.map((p) => spot(...p)))}; drove into the barrier ${runs} times, across: ${across.length} ${list(across)}`);
  assert.ok(runs > 120 && joints.length < 20);
  assert.equal(across.length, 0);
});

test('fast roads are even: no jumps in width, no corners, no steps', () => {
  const wide: string[] = [], bent: string[] = [], steep: string[] = [];
  let joints = 0, metres = 0;
  for (const [n, l] of links) {
    const into = l.filter((e) => edges[e * 2 + 1] === n && FAST.includes(kinds[e])), out = l.filter((e) => edges[e * 2] === n && FAST.includes(kinds[e]));
    if (l.length !== 2 || into.length !== 1 || out.length !== 1) continue;
    const [x, z] = point(n), [ax, az] = point(edges[into[0] * 2]), [bx, bz] = point(edges[out[0] * 2 + 1]);
    if (!limit.inside(x, z) || atTurn(x, z, 3)) continue;
    joints++;
    const p = Math.hypot(x - ax, z - az), q = Math.hypot(bx - x, bz - z), turn = Math.acos(Math.min(1, ((x - ax) * (bx - x) + (z - az) * (bz - z)) / p / q));
    metres += p;
    if (Math.abs(roads.half[into[0]] - roads.half[out[0]]) > 6 + (p + q) * 0.3) wide.push(spot(x, z));
    if (turn > 0.2 && (p + q) / 2 / turn < 9) bent.push(spot(x, z));
    const s = (roads.y[n] - roads.y[edges[into[0] * 2]]) / p, t = (roads.y[edges[out[0] * 2 + 1]] - roads.y[n]) / q;
    if (Math.abs(t - s) > 0.16 && p > 1.5 && q > 1.5) steep.push(spot(x, z));
  }
  console.log(`${(metres / 1000).toFixed(0)} km of motorways and slip roads, ${joints} joints; width jumps ${wide.length}: ${list(wide)}; corners ${bent.length}: ${list(bent)}; sudden slopes ${steep.length}: ${list(steep)}`);
  assert.ok(joints > 4000);
  assert.ok(wide.length < 6 && bent.length < 6 && steep.length < 6);
});

test('nothing stands in the lanes of motorways and slip roads', () => {
  const blocked: string[] = [];
  let checked = 0;
  for (const [n, l] of links) for (const e of l) {
    if (edges[e * 2] !== n || !FAST.includes(kinds[e])) continue;
    const m = edges[e * 2 + 1], [ax, az] = point(n), [bx, bz] = point(m), d = Math.hypot(bx - ax, bz - az);
    if (d < 0.5 || !limit.inside(ax, az) || limit.distance(ax, az) < 30) continue;
    const dx = (bx - ax) / d, dz = (bz - az) / d, room = roads.half[e] / 10 - 1;
    checked++;
    for (const side of [-room, 0, room]) {
      const x = -dz * side, z = dx * side;
      const hit = walls.firstHit(ax + x, az + z, bx + x, bz + z, Math.max(roads.y[n], roads.y[m]) + 0.45);
      if (hit < 1) { blocked.push(spot(ax + dx * d * hit, az + dz * d * hit)); break; }
    }
  }
  const places = blocked.filter((b, i) => !blocked.slice(0, i).some((c) => Math.hypot(+c.split(',')[0] - +b.split(',')[0], +c.split(',')[1] - +b.split(',')[1]) < 40));
  console.log(`${checked} pieces of motorway and slip road, with something in a lane: ${blocked.length} in ${places.length} places: ${places.slice(0, 40).join(' | ')}`);
  assert.ok(places.length <= 4 && blocked.length <= 10);   // where a wall begins between two roads that part
});

test('what is painted between the directions lies on the ground', () => {
  // the strip is not lower or higher than the roads beside it, where both are on the ground
  let worst = 0, where = '';
  for (const s of spots) {
    const a = now(s);
    if (!a || Math.abs(a.y - terrain.at(a.x, a.z)) > 0.02 || atTurn(a.x, a.z, 30)) continue;
    const h = roads.half[a.e] / 10 + 0.4, d = Math.abs(terrain.at(a.x + s.dz * h, a.z - s.dx * h) - a.y);
    if (d > worst) { worst = d; where = spot(a.x, a.z); }
  }
  console.log(`ground at the inner edge of motorways: at most ${worst.toFixed(2)} m from the level of the road, at ${where}`);
  assert.ok(worst < 1.2);
});

test('no loose pieces of barrier stand on the asphalt', () => {
  // A slit between two outlines of a road gets a barrier on both sides. Such a ring of barriers is short, and there is road beside all of it.
  const at = new Map<string, number[]>(), parts: number[][] = [], corner = (x: number, z: number) => `${Math.round(x * 20)}_${Math.round(z * 20)}`;
  const seen = new Set<string>(), roadsNear = new Map<string, number[]>();
  for (let e = 0; e < kinds.length; e++) {
    const [ax, az] = point(edges[e * 2]), [bx, bz] = point(edges[e * 2 + 1]), x = (ax + bx) / 2, z = (az + bz) / 2;
    if (!limit.inside(x, z)) continue;
    const reach = Math.hypot(bx - ax, bz - az) / 2 + 12;
    for (let i = Math.floor((x - reach) / 20); i <= Math.floor((x + reach) / 20); i++) for (let j = Math.floor((z - reach) / 20); j <= Math.floor((z + reach) / 20); j++) {
      const k = `${i}_${j}`;
      if (!roadsNear.has(k)) roadsNear.set(k, []);
      roadsNear.get(k)!.push(e);
    }
    walls.near(x, z, Math.hypot(bx - ax, bz - az) / 2 + 8, (x0, z0, x1, z1, bottom, top) => {
      const key = `${corner(x0, z0)}_${corner(x1, z1)}_${bottom.toFixed(1)}`;
      if (seen.has(key) || top - bottom < 0.7 || top - bottom > 1.6) return;
      seen.add(key);
      for (const c of [corner(x0, z0), corner(x1, z1)]) at.set(c, [...(at.get(c) ?? []), parts.length]);
      parts.push([x0, z0, x1, z1, bottom, top]);
    });
  }
  /** Whether there is asphalt at a point, at about this height. */
  const onRoad = (x: number, z: number, y: number) => (roadsNear.get(`${Math.floor(x / 20)}_${Math.floor(z / 20)}`) ?? []).some((e) => {
    const a = edges[e * 2], b = edges[e * 2 + 1], [ax, az] = point(a), [bx, bz] = point(b), dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(ax + dx * t - x, az + dz * t - z) < roads.half[e] / 10 + 0.2 && Math.abs(roads.y[a] + (roads.y[b] - roads.y[a]) * t - y) < 1.6;
  });
  const done = new Set<number>(), alone: number[][] = [];
  let rings = 0;
  for (let i = 0; i < parts.length; i++) {
    if (done.has(i)) continue;
    const group: number[] = [], todo = [i];
    done.add(i);
    while (todo.length) {
      const j = todo.pop()!, [x0, z0, x1, z1, bottom] = parts[j];
      group.push(j);
      for (const c of [corner(x0, z0), corner(x1, z1)]) for (const k of at.get(c)!) if (!done.has(k) && Math.abs(parts[k][4] - bottom) < 1.5) { done.add(k); todo.push(k); }
    }
    const length = (j: number) => Math.hypot(parts[j][2] - parts[j][0], parts[j][3] - parts[j][1]);
    const total = group.reduce((s, j) => s + length(j), 0);
    if (total < 1.5 || total > 45) continue;
    rings++;
    let beside = 0;
    for (const j of group) {
      const [x0, z0, x1, z1, bottom, top] = parts[j], l = length(j) || 1, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
const road = (side: number) => {
        const px = x - ((z1 - z0) / l) * side, pz = z + ((x1 - x0) / l) * side;
        return Math.abs(ground.surface(px, pz, top + 0.3) - bottom) < 0.4 && onRoad(px, pz, bottom);
      };
      // one with a drop on one side stands where it should
      const level = (side: number) => ground.surface(x - ((z1 - z0) / l) * side, z + ((x1 - x0) / l) * side, top + 0.3);
      if (road(-1.1) && road(1.1) && Math.abs(level(-1.1) - level(1.1)) < 0.45) beside += length(j);
    }
    if (beside > total * 0.9) alone.push(group);
  }
  // the end of a longer wall, such as the first metres beside a ramp, is not loose
  const name = (w: number[]) => w.slice(0, 4).map((v) => v.toFixed(2)).join(), suspects = new Set(alone.flat().map((j) => name(parts[j])));
  const loose = alone.filter((group) => !group.some((j) => [[parts[j][0], parts[j][1]], [parts[j][2], parts[j][3]]].some(([x, z]) => {
    let held = false;
    walls.near(x, z, 1, (x0, z0, x1, z1, bottom, top) => {
      const dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x0 + dx * t - x, z0 + dz * t - z) < 0.7 && top > parts[j][4] + 0.3 && bottom < parts[j][5] && top - bottom > 0.5 && !suspects.has(name([x0, z0, x1, z1]))) held = true;
    });
    return held;
  }))).map((group) => spot(parts[group[0]][0], parts[group[0]][1]));
  console.log(`${parts.length} low walls near roads, ${rings} short groups, loose on the asphalt: ${loose.length}: ${loose.slice(0, 40).join(' | ')}`);
  assert.ok(loose.length <= 2);
});
