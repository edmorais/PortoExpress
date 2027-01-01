// The boss and the regular customers: where they live, how their stories go on, and what they say.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { requestOf } from '../src/game/boss.ts';
import { ITEMS } from '../src/game/items.ts';
import { afterShift, NOTHING, readProgress, writeProgress } from '../src/game/progress.ts';
import { PARTS, readFriends, REGULARS, type Friends, type RegularId } from '../src/game/regulars.ts';
import { payFor, RULES, seeded, Shift, type Result, type ShiftEvent, type World } from '../src/game/shift.ts';
import { Streets, type Stop } from '../src/game/streets.ts';
import { DEPOTS, depotOf, position } from '../src/places.ts';
import { setLanguage } from '../src/text/index.ts';
import { en } from '../src/text/talk.en.ts';
import { pt } from '../src/text/talk.pt.ts';
import { comments, goodMorning } from '../src/ui/talk.ts';
import { limit, manifest, roads } from './city.ts';

const streets = new Streets(JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), roads, manifest.origin, manifest.classes);
const depots = DEPOTS.map((d) => ({ ...position(d, manifest.origin), id: d.id })), depot = depots[0];
const world = (seed: number): World => ({ stops: streets.stops, landmarks: streets.landmarks, regulars: streets.regulars, plan: (a, b) => roads.plan(a, b), random: seeded(seed) });

test('every regular customer has a home on the right street, and nobody else lives there', () => {
  assert.deepEqual(streets.regulars.map((s) => s.regular), REGULARS.map((r) => r.id));
  for (const [i, s] of streets.regulars.entries()) {
    const at = position(REGULARS[i], manifest.origin);
    assert.equal(s.street, REGULARS[i].street);
    assert.ok(Math.hypot(s.x - at.x, s.z - at.z) < 250 && limit.inside(s.x, s.z), s.street);
    assert.ok(roads.plan(depot, s) && roads.plan(s, depot), `${s.street} can be reached and left`);
    assert.ok(!streets.stops.includes(s));
  }
  for (const r of REGULARS) { assert.equal(r.items.length, PARTS); for (const i of r.items) assert.ok(ITEMS.some((o) => o.id === i), i); }
});

test('days start in different places, and regular customers live near all of them', () => {
  assert.equal(depotOf(1).id, 'office');
  assert.deepEqual(DEPOTS.map((_, i) => depotOf(i + 2).id), [...DEPOTS.slice(1), DEPOTS[0]].map((d) => d.id), 'one after the other');
  for (const d of depots) {
    const p = roads.nearest(d.x, d.z, 60, true);
    assert.ok(p && limit.inside(p.x, p.z), `${d.id}: a road to start on`);
    const near = streets.regulars.filter((s) => { const w = Math.hypot(s.x - d.x, s.z - d.z), plan = roads.plan(d, s); return w > RULES.first[0] && w < RULES.first[1] * 1.3 && plan && plan.metres < RULES.longest && plan.seconds < RULES.slowest; });
    console.log(`${d.id}: ${near.map((s) => s.regular).join(', ')}`);
    assert.ok(near.length, d.id);
    for (const [day, seed] of [[1, 1], [2, 2], [3, 3], [9, 4]]) {
      const s = new Shift(world(seed), d, day);
      assert.ok(s.jobs.length >= Math.min(day, 2) && s.jobs.every((j) => j.metres >= RULES.apart[0] && j.metres < RULES.longest * 1.7 && j.limit > 30), `${d.id}: packages for day ${day}`);
    }
  }
});

const home = (id: RegularId): Stop => streets.regulars.find((s) => s.regular === id)!;
/** One delivery to a regular customer. */
function deliver(id: RegularId, friends: Friends, { left = 100, condition = 1, seed = 1 } = {}) {
  const s = new Shift(world(seed), depot, 1, undefined, friends), job = s.jobs[0], to = home(id);
  Object.assign(job, { to, visits: friends[id] ?? 0, left, condition, limit: 200, metres: 1000 });
  for (let i = 0; i < 20 && !s.results.length; i++) s.update(0.1, { x: to.x, z: to.z, speed: 0 });
  return { shift: s, result: s.results[0], events: s.events.splice(0) };
}

test('a story goes on with every good delivery, and ends with a present', () => {
  let p = NOTHING;
  for (let n = 1; n <= PARTS + 2; n++) {
    const { shift, result } = deliver('graca', p.regulars);
    assert.equal(result.gift, n === PARTS ? RULES.gift : 0);
    assert.ok(Math.abs(shift.money - result.pay - result.tip - result.gift) < 1e-9);
    p = afterShift(p, shift);
    assert.equal(p.regulars.graca, n);
  }
  assert.deepEqual(readProgress(writeProgress(p)), p);
  assert.deepEqual(afterShift(p, deliver('graca', p.regulars, { left: -5 }).shift).regulars, p.regulars, 'not when it is late');
  assert.deepEqual(afterShift(p, deliver('graca', p.regulars, { condition: 0.6 }).shift).regulars, p.regulars, 'nor when it is damaged');
  assert.equal(afterShift(NOTHING, deliver('quintela', {}, { condition: 0.85 }).shift).regulars.quintela, undefined, 'some notice every scratch');
  assert.equal(afterShift(NOTHING, deliver('tome', {}, { condition: 0.85 }).shift).regulars.tome, 1);
});

test('regular customers tip better the longer they know you', () => {
  const tip = (visits: number, left = 200) => payFor({ ...deliver('helena', {}).result.job, visits, left, item: ITEMS[0], condition: 1 }).tip;
  assert.ok(tip(1) > tip(0) && tip(5) > tip(4));
  assert.equal(tip(9), tip(5), 'up to a limit');
  assert.equal(tip(5, -1), 0, 'and not for late ones');
});

test('what was saved about customers is checked', () => {
  assert.deepEqual(readProgress('{"version":1,"days":2}').regulars, {}, 'saved before there were any');
  assert.deepEqual(readProgress('{"version":1,"regulars":{"graca":2,"bia":-1,"tome":"x","helena":1.7,"nobody":3}}').regulars, { graca: 2, helena: 1 });
  assert.deepEqual(readFriends('graca2,bia5'), { graca: 2, bia: 5 });
  assert.equal(Object.values(readFriends('4')).filter((n) => n === 4).length, REGULARS.length);
  assert.deepEqual(readFriends(''), {});
});

test('they come up often enough, once a day at most, and what they get is what their story needs', () => {
  let met = 0, days = 0;
  const seen = new Set<string>();
  for (let seed = 1; seed <= 42; seed++) {
    const friends: Friends = { graca: 2, baltasar: 1, quintela: 1 }, s = new Shift(world(seed), depots[seed % depots.length], 1 + (seed % 4), undefined, friends), today: string[] = [];
    assert.ok(seed % 4 || !s.jobs.some((j) => j.to.regular), 'the very first package is an ordinary one');
    const over = () => (s.phase as string) === 'over';
    for (let i = 0; i < 40 && !over(); i++) {
      const to = s.stopOf(s.job);
      if (s.phase === 'deliver') for (const j of s.jobs) {
        if (!j.to.regular || today.includes(j.to.regular)) continue;
        today.push(j.to.regular); seen.add(j.to.regular);
        const r = REGULARS.find((o) => o.id === j.to.regular)!;
        assert.equal(j.visits, friends[r.id] ?? 0);
        assert.equal(j.item.id, r.items[j.visits!]);
      }
      const before = s.jobs.length + s.phase, seconds = 45;
      for (let t = 0; t < seconds && !over(); t++) s.update(1, { x: to.x + 40, z: to.z, speed: 9 });
      for (let t = 0; t < 20 && s.jobs.length + s.phase === before; t++) s.update(0.1, { x: to.x, z: to.z, speed: 0 });
      const all = s.results.map((r) => r.job.to.regular).filter(Boolean);
      assert.equal(new Set(all).size, all.length, 'nobody twice');
    }
    met += today.length; days++;
  }
  console.log(`regular customers: ${(met / days).toFixed(1)} a day, ${seen.size} different ones in ${days} days`);
  assert.ok(met / days > 1.5 && met / days < 3.5);
  assert.ok(seen.size >= REGULARS.length - 2);
});

test('the boss asks for something every day, and pays once', () => {
  assert.equal(requestOf(1), null);
  assert.deepEqual([2, 3, 4, 5, 6].map((d) => requestOf(d)!.kind), ['onTime', 'packages', 'perfect', 'money', 'onTime']);
  assert.ok(requestOf(3, 1)!.many > requestOf(3)!.many, 'more with a roof rack');
  const s = new Shift(world(3), depot, 4), paid: ShiftEvent[] = [];
  assert.equal(s.request!.kind, 'perfect');
  for (let i = 0; i < 60 && s.phase !== 'over'; i++) {
    const to = s.stopOf(s.job);
    if (s.results.length === 1 && s.phase === 'deliver') s.jobs[0].condition = 0.98; // one with a scratch does not count
    for (let t = 0; t < 20; t++) s.update(0.1, { x: to.x, z: to.z, speed: 0 });
    paid.push(...s.events.splice(0).filter((e) => e.type === 'request'));
    if (s.results.length > 9) break;
  }
  const { bonus } = s.request!, sum = s.results.reduce((n, r) => n + r.pay + r.tip + r.gift, 0);
  assert.equal(paid.length, 1);
  assert.ok(s.requested && s.asked < s.results.length && Math.abs(s.money - sum - bonus) < 1e-6);
});

/** Every line of somebody, with the place where it is. */
const lines = (o: unknown, at = ''): [string, string][] => (typeof o === 'string' ? [[at, o]] : typeof o === 'function' ? [[at, o('5', '€12')]] : Object.entries(o as object).flatMap(([k, v]) => lines(v, `${at}/${k}`)));

test('both languages have the same lines, short enough to read while driving', () => {
  assert.deepEqual(lines(pt).map((l) => l[0]), lines(en).map((l) => l[0]));
  for (const t of [en, pt]) {
    for (const [at, words] of lines(t)) { assert.ok(words.trim() && words.length <= 140, `${at}: ${words.length} letters`); if (/requests/.test(at)) assert.ok(words.includes('5') && words.includes('€12'), at); }
    for (const c of Object.values(t.regulars)) assert.equal(c.story.length, PARTS);
    assert.equal(new Set(lines(t).map((l) => l[1])).size, lines(t).length, 'nobody says the same thing twice');
  }
});

test('the right person says the right thing', () => {
  setLanguage('pt');
  const said = (d: ReturnType<typeof deliver>, before: Friends) => d.events.flatMap((e) => comments(e, d.shift, before)).map((l) => [l.who, l.words()]);
  const { graca, bia, quintela } = pt.regulars, { boss } = pt;
  assert.deepEqual(said(deliver('graca', {}), {}), [['graca', graca.story[0]], ['boss', boss.regulars]], 'the boss explains the first one');
  assert.deepEqual(said(deliver('graca', { graca: 2 }), { graca: 2 }), [['graca', graca.story[2]]]);
  assert.deepEqual(said(deliver('bia', { bia: 2 }, { left: -3 }), { bia: 2 }), [['bia', bia.late]]);
  assert.deepEqual(said(deliver('quintela', { bia: 2 }, { condition: 0.8 }), { bia: 2 }), [['quintela', quintela.battered]]);
  assert.deepEqual(said(deliver('bia', { bia: 6 }), { bia: 6 }), [['bia', bia.later[1]]]);
  const all = readFriends('5');
  assert.deepEqual(said(deliver('bia', { ...all, bia: 4 }), { ...all, bia: 4 }), [['bia', bia.story[4]], ['boss', boss.everyone]], 'when the last story ends');
  const ruined = { ...deliver('bia', {}).result, ruined: true } as Result;
  assert.equal(comments({ type: 'ruined', result: ruined }, deliver('bia', {}).shift, {})[0].who, 'boss');
  const morning = (day: number, bought: Parameters<typeof goodMorning>[1] = []) => goodMorning(new Shift(world(1), depot, day), bought, depotOf(day).id).map((l) => l.words());
  assert.deepEqual(morning(1), [boss.mornings[0]]);
  assert.deepEqual(morning(2).slice(0, 2), [boss.mornings[1], boss.depots.campanha[0]]);
  assert.equal(morning(2).length, 3);
  // everywhere once, and then again
  const again = DEPOTS.length + 2;
  assert.equal(morning(again).length, 2);
  assert.equal(morning(again)[0], boss.depots.campanha[1], 'something else the second time');
  assert.equal(morning(again - 1)[0], boss.depots.office[0]);
  const gps = [1, 2, 3, 4].map((times) => morning(9, [{ what: 'gps', times }])[1]);
  assert.deepEqual(gps, [...boss.upgrades.gps, boss.upgrades.gps[0]], 'something else for the next car');
  assert.deepEqual(morning(9, [{ what: 'gps', times: 1 }, { what: 'bigVan', times: 1 }])[1], boss.upgrades.bigVan[0], 'the last thing that was bought');
  setLanguage('en');
});
