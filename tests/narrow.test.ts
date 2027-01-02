// Narrow streets have little traffic, buses stay out of one-way streets with a single lane, and the GPS follows the way the traffic goes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seeded } from '../src/game/shift.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Path } from '../src/traffic/path.ts';
import { Traffic } from '../src/traffic/traffic.ts';
import { busStops, edges, ground, kinds, limit, nodes, roads, walls } from './city.ts';

const lanes = new Lanes(roads, limit, walls);
lanes.addStops(busStops);
const open = Array.from({ length: kinds.length * 2 }, (_, d) => d).filter((d) => lanes.open[d]);
const single = (e: number) => roads.oneWay(e) && roads.lanes(e) === 1, twoWay = (e: number) => !roads.oneWay(e) && roads.lanes(e) === 1;

test('there are few cars in narrow streets, and as many as ever in wide ones', () => {
  const random = seeded(6), spots = open.filter((d) => { const a = edges[d & ~1] * 3; return nodes[a] > -500 && nodes[a] < 4500 && nodes[a + 1] > 2600 && nodes[a + 1] < 4200 && twoWay(d >> 1) && lanes.wide(d) < 2.35 && lanes.length(d) > 12; });
  const sum = { tight: { metres: 0, cars: 0 }, wide: { metres: 0, cars: 0 } };
  for (let k = 0; k < 36; k++) {
    const d = spots[Math.floor(random() * spots.length)], a = lanes.from(d) * 3, me = { x: nodes[a], y: 0, z: nodes[a + 1], yaw: 0, vx: 0, vz: 0, long: 1.9, wide: 0.8 }, t = new Traffic(lanes, ground, seeded(k));
    me.y = -50; // nobody stops for it
    t.fill(me);
    for (let i = 0; i < 20 * 10; i++) t.step(0.1, me, (x, _, z) => Math.hypot(x - me.x, z - me.z) < 60);
    for (const e of roads.within(me.x - 190, me.z - 190, me.x + 190, me.z + 190)) for (const r of [e * 2, e * 2 + 1]) {
      const b = lanes.from(r) * 3;
      if (!lanes.open[r] || !twoWay(e) || Math.hypot(nodes[b] - me.x, nodes[b + 1] - me.z) > 170) continue;
      if (lanes.wide(r) < 2.35) sum.tight.metres += lanes.length(r); else if (lanes.wide(r) > 3.4) sum.wide.metres += lanes.length(r);
    }
    for (const c of t.cars) {
      const r = c.path.corners[c.path.index(c.at)].run;
      if (!twoWay(r >> 1) || Math.hypot(c.x - me.x, c.z - me.z) > 170) continue;
      if (lanes.wide(r) < 2.35) sum.tight.cars++; else if (lanes.wide(r) > 3.4) sum.wide.cars++;
    }
  }
  const every = (s: { metres: number; cars: number }) => s.metres / Math.max(1, s.cars);
  console.log(`Gaia: a car every ${every(sum.tight).toFixed(0)} m of lane in streets narrower than 4.7 m (${(sum.tight.metres / 1000).toFixed(1)} km looked at), and every ${every(sum.wide).toFixed(0)} m in wide ones (${(sum.wide.metres / 1000).toFixed(1)} km)`);
  assert.ok(sum.tight.metres > 2000 && every(sum.tight) > 400);
  assert.ok(every(sum.wide) < 110);
});

test('buses never turn into a one-way street with a single lane, except for a few metres at a junction', () => {
  const random = seeded(9), on = open.filter((d) => !lanes.fast(d) && lanes.suits(d) === 1);
  let metres = 0, single1 = 0, longest = 0, away = 0;
  for (let i = 0; i < 250; i++) {
    const p = new Path(lanes, random, on[Math.floor(random() * on.length)], 0, true);
    p.reach(1500);
    let now = 0;
    for (let k = 1; k < p.corners.length; k++) {
      const { at, run } = p.corners[k - 1], l = p.corners[k].at - at, e = run >> 1;
      metres += l;
      if (!roads.buses(e)) away += l;
      if (single(e) && !roads.roundabout(e) && !roads.slipRoad(e)) { single1 += l; now += l; longest = Math.max(longest, now); } else now = 0;
    }
  }
  console.log(`${(metres / 1000).toFixed(0)} km by bus: ${((single1 / metres) * 100).toFixed(1)}% in such streets, never more than ${longest.toFixed(0)} m at once, and ${((away / metres) * 100).toFixed(1)}% away from the bus lines`);
  assert.ok(metres > 200e3 && single1 / metres < 0.02 && longest < 90 && away / metres < 0.03);
});

/** Metres of a route that go against the traffic. */
function against(p: { points: [number, number][]; edges: number[] }) {
  return p.edges.reduce((m, e, i) => {
    const a = p.points[i], b = p.points[i + 1], u = edges[e * 2] * 3, v = edges[e * 2 + 1] * 3, along = (b[0] - a[0]) * (nodes[v] - nodes[u]) + (b[1] - a[1]) * (nodes[v + 1] - nodes[u + 1]);
    return m + (roads.oneWay(e) && !roads.allows(e, edges[e * 2 + (along >= 0 ? 0 : 1)]) ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0);
  }, 0);
}

test('the GPS goes the way of the traffic wherever there is one', () => {
  const random = seeded(12), place = () => { const d = open[Math.floor(random() * open.length)], a = lanes.from(d) * 3, b = lanes.to(d) * 3, t = random(); return { x: nodes[a] + (nodes[b] - nodes[a]) * t, z: nodes[a + 1] + (nodes[b + 1] - nodes[a + 1]) * t }; };
  // some streets have no way in or out at all but against the traffic
  const possible = (e: number, goal: number) => {
    const list = [edges[e * 2], edges[e * 2 + 1]].filter((n) => roads.allows(e, roads.other(e, n))), seen = new Set(list);
    for (const n of list) for (const f of roads.at(n)) {
      if (!roads.allows(f, n)) continue;
      if (f === goal) return true;
      const b = roads.other(f, n);
      if (!seen.has(b)) { seen.add(b); list.push(b); }
    }
    return false;
  };
  let wrong = 0, trips = 0, metres = 0, closed = 0, most = 0;
  while (trips < 900) {
    const a = place(), b = place(), far = Math.hypot(a.x - b.x, a.z - b.z);
    if (far < 200 || far > 2500) continue;
    const p = roads.plan(a, b)!, w = against(p);
    trips++; metres += p.metres;
    if (w > 16) { if (possible(p.edges[0], p.edges.at(-1)!)) { wrong++; most = Math.max(most, w); } else closed++; }
  }
  console.log(`${trips} trips of ${(metres / trips).toFixed(0)} m: ${closed} have no other way, and ${wrong} go 16 to ${most.toFixed(0)} m against the traffic, because the way around is very long`);
  assert.ok(closed <= trips * 0.02 && wrong <= trips * 0.01 && most < 60); // at most one short piece at the start and one at the end
});

test('a door further back in a one-way street means going around the block, but not one just behind the car', () => {
  let around = 0, all = 0;
  for (let e = 0; e < kinds.length; e += 23) {
    const d = [e * 2, e * 2 + 1].find((r) => lanes.open[r]);
    if (d === undefined || !roads.oneWay(e) || lanes.fast(d) || roads.covered[e] || lanes.length(d) < 60) continue;
    const a = lanes.from(d) * 3, b = lanes.to(d) * 3, l = lanes.length(d), at = (m: number) => ({ x: nodes[a] + ((nodes[b] - nodes[a]) * m) / l, z: nodes[a + 1] + ((nodes[b + 1] - nodes[a + 1]) * m) / l });
    const near = [at(45), at(15), at(35)].map((p) => roads.nearest(p.x, p.z, 5, true));
    if (near.some((p) => p?.edge !== e)) continue;
    all++;
    assert.ok(Math.abs(roads.plan(at(15), at(45))!.metres - 30) < 1, 'straight on');
    assert.ok(Math.abs(roads.plan(at(45), at(35))!.metres - 10) < 1, 'just behind');
    if (against(roads.plan(at(45), at(15))!) < 1) around++;
  }
  console.log(`${around} of ${all} go around the block`);
  assert.ok(all > 20 && around >= all * 0.95);
});
