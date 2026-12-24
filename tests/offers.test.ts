// Packages offered from addresses all over the city: always possible, never far away, and quick to choose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES, Shift, seeded, type World } from '../src/game/shift.ts';
import { Streets } from '../src/game/streets.ts';
import { address } from '../src/text/index.ts';
import { manifest, roads } from './city.ts';

test('there is a sensible next package from anywhere', () => {
  const s = new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes);
  const random = seeded(9), times: number[] = [], collect: number[] = [], limits: number[] = [], far: string[] = [];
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
