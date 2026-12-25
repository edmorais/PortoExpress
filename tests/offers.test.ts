// Packages offered from addresses all over the city: always possible, never far away, and quick to choose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES, Shift, seeded, type World } from '../src/game/shift.ts';
import { Streets } from '../src/game/streets.ts';
import { address } from '../src/text/index.ts';
import { manifest, roads } from './city.ts';

const all = () => new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes);

test('three packages go to places that make a good round', () => {
  const s = all(), random = seeded(5), tours: number[] = [], longer: number[] = [], limits: number[] = [], late: string[] = [];
  const world: World = { stops: s.stops, landmarks: s.landmarks, plan: (a, b) => roads.plan(a, b), random };
  let slowest = 0;
  for (let i = 0; i < 120; i++) {
    const start = s.stops[Math.floor(random() * s.stops.length)], shift = new Shift(world, start, 3);
    for (const j of [...shift.jobs]) for (let t = 0; shift.jobs.includes(j) && t < 200; t++) { const began = performance.now(); shift.update(0.1, { x: j.to.x, z: j.to.z, speed: 0 }); slowest = Math.max(slowest, performance.now() - began); }
    const { jobs } = shift, from = jobs[0].from!;
    assert.equal(jobs.length, 3);
    for (const [k, j] of jobs.entries()) for (const o of [from, ...jobs.slice(k + 1).map((q) => q.to)]) assert.ok(Math.hypot(o.x - j.to.x, o.z - j.to.z) > 2 * RULES.radius + 20, 'two rings in one place');
    const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map((order) => {
      let t = 0, at: { x: number; z: number } = from;
      const arrive = order.map((k) => { t += roads.plan(at, jobs[k].to)!.seconds; at = jobs[k].to; return t; });
      return { order, arrive, t };
    }).sort((a, b) => a.t - b.t);
    tours.push(orders[0].t); longer.push(orders[5].t / orders[0].t); limits.push(...jobs.map((j) => j.limit));
    // in the best order, at typical speeds and with a few seconds at every door, everything arrives in time
    for (const [n, k] of orders[0].order.entries()) if (orders[0].arrive[n] + 4 * n > jobs[k].limit) late.push(`${address(from)}: ${(orders[0].arrive[n] + 4 * n).toFixed(0)} of ${jobs[k].limit} s`);
  }
  const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
  console.log(`rounds of three: way ${q(tours, .5).toFixed(0)} s, 95% ${q(tours, .95).toFixed(0)}, longest ${q(tours, 1).toFixed(0)} | worst order ${q(longer, .5).toFixed(2)} times as long | limits ${q(limits, 0)} to ${q(limits, 1)} s | slowest step ${slowest.toFixed(0)} ms | late: ${late.length} ${late.slice(0, 4).join(', ')}`);
  assert.deepEqual(late, []);
  assert.ok(q(longer, 0.5) > 1.2, 'the order should matter');
  assert.ok(q(tours, 0.95) < RULES.length * 0.75);
});

test('there is a sensible next package from anywhere', () => {
  const s = all(), random = seeded(9), times: number[] = [], collect: number[] = [], limits: number[] = [], far: string[] = [];
  const world: World = { stops: s.stops, landmarks: s.landmarks, plan: (a, b) => roads.plan(a, b), random };
  for (let i = 0; i < 600; i++) {
    const shift = new Shift(world, s.stops[Math.floor(random() * s.stops.length)]);
    const at = shift.target;
    const began = performance.now();
    for (let t = 0; shift.phase === 'deliver' && t < 200; t++) shift.update(0.01, { x: at.x, z: at.z, speed: 0 });
    times.push(performance.now() - began);
    const { from, limit } = shift.job, metres = roads.plan(at, from!)!.metres;
    collect.push(metres); limits.push(limit);
    // a few addresses at the edge of the map have hardly any others near them
    if (metres > 1600 || limit > RULES.length) far.push(`${address(at)} -> ${address(from!)}: ${metres.toFixed(0)} m, then ${limit} s`);
  }
  const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))].toFixed(0);
  console.log(`offers: choosing ${q(times, .5)} ms, 95% ${q(times, .95)}, worst ${q(times, 1)} | drive to collect ${q(collect, .5)} m, 95% ${q(collect, .95)}, worst ${q(collect, 1)} | limit ${q(limits, 0)} to ${q(limits, 1)} s, middle ${q(limits, .5)} | too far: ${far.length}\n   ${far.slice(0, 8).join('\n   ')}`);
  assert.ok(far.length === 0, `${far.length} packages too far away`);
});
