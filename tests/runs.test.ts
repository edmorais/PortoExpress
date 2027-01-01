// The rules of the timed runs: the clock, the gates, the medals, what is saved, and the ghost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Trail } from '../src/game/ghost.ts';
import { COURSES, GATE, gateAt, medalOf, MEDALS, readBests, Run, writeBests, type Best, type Bests } from '../src/game/runs.ts';
import { Streets } from '../src/game/streets.ts';
import { en } from '../src/text/en.ts';
import { apart, racing, setLanguage } from '../src/text/index.ts';
import { pt } from '../src/text/pt.ts';
import { en as talkEn } from '../src/text/talk.en.ts';
import { pt as talkPt } from '../src/text/talk.pt.ts';
import { manifest, roads } from './city.ts';

const streets = new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes);
const STEP = 1 / 120, old = COURSES.find((c) => c.id === 'oldCity')!, gates = old.gates.map((g) => gateAt(g, roads, streets));
const at = (i: number, up = 0) => ({ x: gates[i].x, y: gates[i].y + up, z: gates[i].z });
/** Goes on for some seconds with the car in one place. */
function wait(run: Run, seconds: number, car: { x: number; y: number; z: number }) { for (let t = 0; t < seconds - 1e-9; t += STEP) run.update(STEP, car); return run.events.splice(0); }
/** Passes every gate after so many seconds each. */
function drive(best: Best | null, legs: number[]) {
  const run = new Run(old, gates, best);
  wait(run, GATE.count + STEP, at(0));
  const events = legs.flatMap((s, i) => [...wait(run, s, at(0)), ...wait(run, STEP, at(i + 1))]);
  return { run, events };
}

test('every course leads over roads that the player can reach, from the lowest medal to the highest', () => {
  for (const c of COURSES) {
    const g = c.gates.map((id) => gateAt(id, roads, streets));
    assert.ok(c.times[0] < c.times[1] && c.times[1] < c.times[2], c.id);
    const legs = g.slice(1).map((to, i) => roads.plan(g[i], to));
    console.log(`${c.id}: ${(legs.reduce((s, l) => s + l!.metres, 0) / 1000).toFixed(1)} km, heights ${g.map((p) => p.y.toFixed(0)).join(', ')}`);
    for (const [i, l] of legs.entries()) assert.ok(l && l.metres > 250, `${c.id}: ${c.gates[i]} to ${c.gates[i + 1]}`);
    for (const p of g) { const on = roads.nearest(p.x, p.z, GATE.reach - 3, true, p.y); assert.ok(on && Math.abs(on.y - p.y) < 1.5, `${c.id}: ${p.id} is not on a road`); }
  }
  assert.equal(new Set(COURSES.map((c) => c.id)).size, COURSES.length);
});

test('the clock starts after 3, 2, 1, and nobody starts early', () => {
  const run = new Run(old, gates, null), said = wait(run, GATE.count - 0.02, at(1));
  assert.deepEqual(said.map((e) => (e.type === 'count' ? e.left : e.type)), [3, 2, 1]);
  assert.equal(run.time, 0); assert.equal(run.free, false); assert.equal(run.at, 1);
  assert.deepEqual(wait(run, 0.04, at(0)).map((e) => e.type), ['go']);
  assert.equal(run.free, true);
});

test('gates count in their order, near their middle and at their own height', () => {
  const run = new Run(old, gates, null);
  wait(run, GATE.count + STEP, at(0));
  assert.equal(wait(run, 1, at(2)).length, 0, 'the second gate before the first one');
  assert.equal(wait(run, 1, at(3)).length, 0, 'the finish before the gates');
  assert.equal(wait(run, 1, at(1, 6)).length, 0, 'on a bridge above it');
  assert.equal(wait(run, 1, { ...at(1), x: gates[1].x + GATE.reach + 1 }).length, 0, 'beside it');
  assert.deepEqual(wait(run, 0.1, { ...at(1), x: gates[1].x + GATE.reach - 1 }).map((e) => e.type), ['gate']);
  assert.equal(run.at, 2);
});

test('after the finish the clock stands still, and the car goes on for a moment', () => {
  const { run, events } = drive(null, [50, 40, 50]);
  assert.deepEqual(events.map((e) => e.type), ['gate', 'gate', 'finish']);
  assert.ok(Math.abs(run.time - 140) < 0.1, `${run.time}`);
  assert.equal(run.finished, true); assert.equal(run.free, false); assert.equal(run.phase, 'rest');
  const time = run.time;
  wait(run, GATE.rest + 0.1, at(3));
  assert.equal(run.phase, 'over'); assert.equal(run.time, time); assert.ok(run.clock > time + 1.7);
});

test('medals, and what they are compared with', () => {
  for (const c of COURSES) for (const [i, m] of MEDALS.entries()) { assert.equal(medalOf(c, c.times[i]), m); assert.equal(medalOf(c, c.times[i] + 0.01), MEDALS[i + 1] ?? null); }
  const first = drive(null, [50, 40, 50]).run, best = first.result('hatch');
  assert.equal(first.record, true, 'the first one is always the best so far');
  const slower = drive(best, [49, 43, 50]), quicker = drive(best, [51, 38, 45]);
  assert.deepEqual(slower.events.map((e) => ('behind' in e ? Math.round(e.behind!) : null)), [-1, 2, 2]);
  assert.deepEqual(quicker.events.map((e) => ('behind' in e ? Math.round(e.behind!) : null)), [1, -1, -6]);
  assert.equal(slower.run.record, false); assert.equal(quicker.run.record, true);
  // while driving: the best medal that can still be had
  const run = new Run(old, gates, null);
  wait(run, GATE.count + STEP, at(0));
  assert.deepEqual(run.aim, { medal: 'gold', until: old.times[0] });
  wait(run, old.times[0] + 1, at(0));
  assert.deepEqual(run.aim, { medal: 'silver', until: old.times[1] });
  wait(run, old.times[2] - old.times[0], at(0));
  assert.equal(run.aim, null);
});

test('best times are saved, and nothing damaged comes back', () => {
  const best: Best = { time: 140.25, splits: [50, 90.5, 140.25], car: 'van' }, all: Bests = { oldCity: best, roof: { time: 110, splits: [110], car: 'city' } };
  assert.deepEqual(readBests(writeBests(all)), all);
  for (const bad of [null, '', 'x', '[]', 'null', '{"oldCity":null}', '{"oldCity":5}', '{"nowhere":{"time":1,"splits":[1],"car":"hatch"}}']) assert.deepEqual(readBests(bad), {}, `${bad}`);
  const wrong: Partial<Record<keyof Best, unknown>>[] = [{ splits: [50, 140.25] }, { splits: [90, 50, 140.25] }, { splits: [50, 90, null] }, { splits: [-1, 90, 140.25] }, { time: 100 }, { time: '140.25' }, { car: 'rocket' }];
  for (const w of wrong) assert.deepEqual(readBests(JSON.stringify({ oldCity: { ...best, ...w }, roof: all.roof })), { roof: all.roof }, JSON.stringify(w));
});

/** Drives round a bend and over a hill at 20 m/s. */
function bend(seconds: number) {
  const trail = new Trail('estate'), pose = (t: number) => ({ x: 1200 + 300 * Math.sin(t / 15), y: 40 + 5 * Math.sin(t / 8), z: -800 + 300 * Math.cos(t / 15), yaw: Math.atan2(-Math.cos(t / 15), Math.sin(t / 15)) });
  for (let i = 0; i <= seconds * 120; i++) trail.add(i / 120, pose(i / 120));
  return { trail, pose };
}
test('the ghost drives as the car did, also after it was saved', () => {
  const { trail, pose } = bend(600), words = trail.write(), again = Trail.read(words)!;
  console.log(`a ghost of ten minutes takes ${(words.length / 1000).toFixed(1)} thousand letters`);
  assert.ok(words.length < 40000);
  assert.equal(again.car, 'estate');
  assert.ok(Math.abs(again.length - 600) < 0.21);
  let worst = 0, turned = 0;
  for (let t = 0; t < 599; t += 0.0371) {
    const a = again.pose(t), b = pose(t);
    worst = Math.max(worst, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
    turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(a.yaw - b.yaw), Math.cos(a.yaw - b.yaw))));
    assert.ok(Math.abs(a.speed - 20) < 0.3, `${a.speed} m/s`);
    assert.ok(Math.abs(a.slope - (5 / 8) * Math.cos(t / 8) / 20) < 0.01, `slope ${a.slope} after ${t} s`);
  }
  console.log(`never more than ${(worst * 100).toFixed(1)} cm and ${((turned * 180) / Math.PI).toFixed(2)} degrees off`);
  assert.ok(worst < 0.05 && turned < 0.01);
});
test('a ghost can go back to the road from far away, and nothing damaged is read', () => {
  const trail = new Trail('hatch');
  for (let i = 0; i <= 1200; i++) trail.add(i / 120, i < 600 ? { x: i / 10, y: 5, z: 0, yaw: 3 } : { x: 900, y: 5, z: 400, yaw: -3 });
  const again = Trail.read(trail.write())!;
  for (const [t, x] of [[2, 24], [9, 900]]) assert.ok(Math.abs(again.pose(t).x - x) < 0.1, `${again.pose(t).x} after ${t} s`);
  // it never flies: it is always near one of the two places
  for (let t = 4; t < 7.5; t += 0.01) { const { x } = again.pose(t); assert.ok(x < 65 || again.pose(t).z > 380 || t < 6.2, `at ${x} after ${t} s`); }
  assert.equal(again.pose(99).x, again.pose(10).x);
  const good = bend(5).trail.write();
  for (const bad of [null, '', 'hatch', good.replace('estate', 'rocket'), good.slice(0, -3), `${good.slice(0, good.lastIndexOf(' '))} ???`, 'hatch 1 2 x AAAAAAAAAAA=']) assert.equal(Trail.read(bad), null, `${bad?.slice(0, 40)}`);
});

test('times are never shown better than they are', () => {
  setLanguage('en');
  assert.deepEqual([0, 0.04, 9.9, 59.96, 60, 115, 115.04, 754.31].map(racing), ['0:00.0', '0:00.1', '0:09.9', '1:00.0', '1:00.0', '1:55.0', '1:55.1', '12:34.4']);
  assert.deepEqual([-1.42, 0.3].map(apart), ['−1.4 s', '+0.3 s']);
  setLanguage('pt');
  assert.equal(racing(115.04), '1:55,1'); assert.equal(apart(-1.42), '−1,4 s');
  setLanguage('en');
});

test('there are words for all of it, in both languages', () => {
  for (const t of [en, pt]) for (const c of COURSES) {
    assert.ok(t.courses[c.id]);
    for (const g of c.gates) assert.ok(t.gates[g], `${g}`);
  }
  for (const k of [...MEDALS, 'none', 'slower'] as const) {
    assert.equal(talkEn.boss.runs[k].length, talkPt.boss.runs[k].length, k);
    for (const said of [...talkEn.boss.runs[k], ...talkPt.boss.runs[k]]) assert.ok(said.length <= 140, said);
  }
});
