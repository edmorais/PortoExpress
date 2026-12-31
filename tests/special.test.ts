// Special packages, each with a rule of its own. On an invented flat city: needs no map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Car } from '../src/car/physics.ts';
import { IDS, VEHICLES } from '../src/car/vehicles.ts';
import { ITEMS, SPECIALS, type SpecialId } from '../src/game/items.ts';
import { afterShift, NOTHING, readProgress, writeProgress } from '../src/game/progress.ts';
import { RULES, Shift, seeded, type Job, type World } from '../src/game/shift.ts';
import { Care, RULE, type Happening } from '../src/game/special.ts';
import type { Stop } from '../src/game/streets.ts';
import { setLanguage, talk, text } from '../src/text/index.ts';
import { comments, goodMorning } from '../src/ui/talk.ts';

const stops: Stop[] = [];
for (let x = -2000; x <= 2000; x += 100) for (let z = -2000; z <= 2000; z += 100) stops.push({ x, z, doorX: x, doorZ: z, street: 'Rua', number: 1 });
const world = (seed: number): World => ({
  stops, landmarks: [], regulars: stops.filter((_, i) => i % 97 === 5).slice(0, 14).map((s, i) => ({ ...s, regular: (['graca', 'baltasar', 'tome', 'helena', 'quintela', 'bia', 'salgado', 'zulmira', 'leonor', 'fonseca', 'ingrid', 'valdemar', 'rosario', 'martim'] as const)[i] })),
  random: seeded(seed),
  plan: (a, b) => { const metres = Math.abs(a.x - b.x) + Math.abs(a.z - b.z); return { points: [[a.x, a.z], [b.x, b.z]], heights: [null, null], metres, seconds: metres / 8 }; },
});
const run = (s: Shift, seconds: number, car: { x: number; z: number; speed: number; sideAcceleration?: number }) => { for (let t = 0; t < seconds; t += 0.05) s.update(0.05, car); };
const at = (s: Stop) => ({ x: s.x, z: s.z, speed: 0 });
const ALL = SPECIALS.map((s) => s.id);
const HATCH = { care: 1, room: 0, space: 1 }, VAN = { care: 1, room: 1, space: 2 };
/** The rounds that are collected on a day when everything is delivered at once. */
function rounds(seed: number, day: number, fittings = HATCH, known: SpecialId[] = ALL, most = 9) {
  const s = new Shift(world(seed), { x: 0, z: 0 }, day, fittings, {}, known), out: Job[][] = [];
  for (; s.phase !== 'over' && out.length < most;) {
    for (const j of [...s.jobs]) run(s, 1, at(j.to));
    if (s.phase !== 'collect') break;
    run(s, 1, at(s.target));
    out.push([...s.jobs]);
  }
  return { s, out };
}
const specials = (jobs: Job[]) => jobs.filter((j) => j.item.rule).map((j) => j.item.id);

test('from the second day on, one package of each round that is collected is special, up to two a day, or three in a van', () => {
  let alone = 0;
  const many = { car: 0, van: 0 };
  for (let seed = 1; seed < 14; seed++) {
    assert.deepEqual(rounds(seed, 1, HATCH, ALL, 3).out.flatMap(specials), [], 'not on the first day');
    assert.deepEqual(specials(new Shift(world(seed), { x: 0, z: 0 }, 5).jobs), [], 'nor among those that are in the car in the morning');
    for (const day of [2, 3, 7]) for (const fittings of [HATCH, { care: 1, room: 0, space: 0.8 }, { care: 1, room: 1, space: 1 }, VAN, { care: 1, room: 3, space: 3 }]) {
      const { out } = rounds(seed, day, fittings), all = out.flatMap(specials);
      assert.equal(new Set(all).size, all.length, 'never the same one twice on a day');
      const kind = fittings.space >= 2 ? 'van' : 'car';
      many[kind] = Math.max(many[kind], all.length);
      for (const [i, jobs] of out.entries()) {
        const found = specials(jobs), weight = jobs.reduce((sum, j) => sum + j.item.weight, 0);
        assert.ok(found.length <= 1);
        if (i === 0 && !found.length) alone++;
        if (found.length) assert.ok(weight <= fittings.space + 1e-9, `${jobs.map((j) => j.item.id)} fit into ${fittings.space}`);
        assert.equal(new Set(jobs.map((j) => j.item.id)).size, jobs.length, 'different things');
        for (const j of jobs) { assert.equal(!!j.care, !!j.item.rule); if (j.item.rule) assert.ok(!j.to.regular, 'the regular customers get what they ordered'); }
      }
    }
  }
  assert.deepEqual(many, { car: 2, van: 3 });
  assert.ok(alone <= 4, `${alone} first rounds without one`); // the washing machine fills the car
});

test('pianos need a van', () => {
  let pianos = 0;
  for (let seed = 1; seed < 20; seed++) {
    assert.ok(!rounds(seed, 3 + seed).out.flatMap(specials).includes('piano'));
    assert.ok(!rounds(seed, 3 + seed, { care: 1, room: 1, space: VEHICLES.estate.space }).out.flatMap(specials).includes('piano'), 'nor does it fit in the estate');
    pianos += Number(rounds(seed, 3 + seed, VAN).out.flatMap(specials).includes('piano'));
  }
  assert.ok(pianos > 8, `${pianos} days with a piano`);
  assert.deepEqual(IDS.filter((id) => new Shift(world(1), { x: 0, z: 0 }, 1, { care: 1, room: 0, space: VEHICLES[id].space }).takes('piano')), ['van', 'bigVan']);
});

test('new ones come first, one after another, and later all of them take turns', () => {
  let p = NOTHING;
  const seen: string[] = [];
  for (let day = 2; day < 6 && p.specials.length < 3; day++) {
    const { s, out } = rounds(day, day, HATCH, p.specials, 1);
    seen.push(...out.flatMap(specials));
    p = afterShift(p, Object.assign(s, { left: 0 }));
  }
  assert.deepEqual(seen, ['francesinha', 'weddingCake', 'rooster']);
  assert.deepEqual(p.specials, ['francesinha', 'weddingCake', 'rooster']);
  assert.deepEqual(rounds(3, 9, VAN, p.specials, 1).out.flatMap(specials), ['piano'], 'whoever buys a van gets one at once');
  assert.deepEqual(readProgress(writeProgress(p)), p);
  assert.deepEqual(readProgress('{"version":2,"days":3,"specials":["rooster","dragon",7]}').specials, ['rooster']);
  assert.deepEqual(readProgress('{"version":2,"days":3}').specials, [], 'from before there were any');
  const often: Record<string, number> = {};
  for (let day = 6; day < 66; day++) for (const id of rounds(day, day).out.slice(0, 1).flatMap(specials)) often[id] = (often[id] ?? 0) + 1;
  for (const id of ['francesinha', 'weddingCake', 'rooster']) assert.ok(often[id] >= 12, JSON.stringify(often));
});

test('the arrow points to the special one first', () => {
  for (let seed = 1; seed < 9; seed++) {
    const { s, out } = rounds(seed, 3, HATCH, ALL, 1), [special] = out[0].filter((j) => j.item.rule);
    assert.equal(s.job, special ?? s.jobs[0]);
    s.choose(1);
    assert.equal(s.job, s.jobs[0], 'but the player decides');
  }
});

/** Drives a special package around. how: speed and sideways acceleration at every moment. */
function ride(id: SpecialId, seconds: number, how: (t: number) => { speed: number; sideAcceleration?: number }, limit = 200, job = { condition: 1 }) {
  const care = new Care(SPECIALS.find((s) => s.id === id)!.rule, limit), news: (Happening & { at: number })[] = [];
  for (let i = 0; i < seconds * 120; i++) for (const n of care.step(1 / 120, job, how(i / 120))) news.push({ ...n, at: i / 120 });
  return { job, news, what: news.map((n) => n.what), care };
}
const near = (a: number, b: number, off = 0.01) => assert.ok(Math.abs(a - b) < off, `${a} instead of ${b}`);

test('a francesinha is hot for a while and then cools down, however one drives', () => {
  const soon = ride('francesinha', RULE.hot.keeps * 200 - 1, () => ({ speed: 9 }));
  assert.equal(soon.job.condition, 1); assert.deepEqual(soon.what, []);
  const late = ride('francesinha', 200, () => ({ speed: 0, sideAcceleration: 12 }));
  near(late.job.condition, RULE.hot.left); assert.deepEqual(late.what, ['cooling']);
  assert.equal(ride('francesinha', 900, () => ({ speed: 9 })).job.condition, RULE.least, 'even a cold one is worth something');
  assert.equal(late.care.hurt, false, 'nothing blinks all the time');
});

test('there is enough time to take a francesinha straight to its address', () => {
  let seen = 0;
  for (let seed = 1; seed < 30; seed++) for (const j of rounds(seed, 4, HATCH, ['weddingCake', 'rooster', 'piano']).out.flat()) {
    if (j.item.id !== 'francesinha') continue;
    const direct = j.metres / 8;
    seen++;
    assert.ok(j.limit >= direct * RULES.slack + 10 && j.limit <= direct * RULES.slack + 20, `${j.limit} s for ${direct.toFixed(0)} s`);
  }
  assert.ok(seen > 15);
});

test('a wedding cake suffers in fast corners only', () => {
  const gentle = ride('weddingCake', 60, (t) => ({ speed: 6, sideAcceleration: 7.4 * Math.sin(t) }));
  assert.equal(gentle.job.condition, 1); assert.deepEqual(gentle.what, []);
  // three hard corners, left and right
  const hard = ride('weddingCake', 15, (t) => ({ speed: 9, sideAcceleration: t % 5 < 1 ? (t % 10 < 5 ? 12 : -12) : 0 }));
  assert.deepEqual(hard.what, ['leaned', 'leaned', 'leaned'], 'each of them counts once');
  near(1 - hard.job.condition, 3 * (12 - RULE.corners.gentle) * RULE.corners.costs, 0.002);
  near(hard.news.reduce((sum, n) => sum + n.loss, 0), 1 - hard.job.condition, 1e-9);
  assert.equal(ride('weddingCake', 600, () => ({ speed: 9, sideAcceleration: 90 })).job.condition, RULE.least);
});

test('the corners of the real cars: slowly is gentle, and fast is not', () => {
  const walls = { near() {} } as never;
  for (const id of IDS) {
    const pull = (speed: number) => {
      const car = new Car();
      car.vehicle = VEHICLES[id]; Object.assign(car.tune, { grip: VEHICLES[id].grip });
      car.place(0, 0, 0); car.vz = -speed;
      let most = 0;
      for (let i = 0; i < 120; i++) { car.vx *= speed / Math.hypot(car.vx, car.vz); car.vz *= speed / Math.hypot(car.vx, car.vz); car.step(1 / 120, { throttle: 0.2, brake: 0, steer: 1, handbrake: false }, walls); most = Math.max(most, Math.abs(car.sideAcceleration)); }
      return most;
    };
    assert.ok(pull(16 / 3.6) < RULE.corners.gentle, `${id} at 16 km/h: ${pull(16 / 3.6).toFixed(1)}`);
    assert.ok(pull(34 / 3.6) > RULE.corners.gentle + 1.5, `${id} at 34 km/h: ${pull(34 / 3.6).toFixed(1)}`);
  }
});

test('the rooster sleeps while the car moves, and forgives short stops', () => {
  const { asleep } = RULE;
  assert.deepEqual(ride('rooster', 5, () => ({ speed: 0 })).what, ['waking'], 'there is time to set off');
  const errands = ride('rooster', 60, (t) => ({ speed: t % 9 < asleep.warn - 0.2 && t > 5 ? 0 : -8 })); // backwards counts too
  assert.equal(errands.job.condition, 1); assert.deepEqual(errands.what, []);
  const jam = ride('rooster', 30, (t) => ({ speed: t > 10 && t < 20 ? 1 : 10 }));
  assert.deepEqual(jam.what, ['waking', 'awake', 'woken']);
  near(jam.news[1].at, 10 + asleep.grace, 0.05);
  near(1 - jam.job.condition, (10 - asleep.grace) * asleep.costs, 0.003);
  assert.equal(jam.care.awake, false);
  assert.equal(ride('rooster', 5 + asleep.grace, () => ({ speed: 0 })).care.awake, true);
  assert.equal(ride('rooster', 300, () => ({ speed: 0 })).job.condition, RULE.least);
});

test('the rules never ruin anything, but a crash does', () => {
  const { s, out } = rounds(3, 3, HATCH, ALL, 1), job = out[0].find((j) => j.item.rule)!;
  Object.assign(job, { item: SPECIALS.find((i) => i.id === 'rooster'), care: new Care('asleep', job.limit), condition: 1 });
  s.events.length = 0;
  run(s, 60, { x: 9999, z: 9999, speed: 0 });
  assert.equal(job.condition, RULE.least);
  assert.deepEqual(s.events.map((e) => (e.type === 'special' ? e.what : e.type)), ['waking', 'awake']);
  s.hit(25);
  assert.ok(s.results.some((r) => r.job === job && r.ruined));
});

test('they pay better than most, and a piano best of all', () => {
  const usual = ITEMS.reduce((sum, i) => sum + i.pay, 0) / ITEMS.length;
  for (const s of SPECIALS) assert.ok(s.pay > usual * 1.2, s.id);
  assert.ok(SPECIALS.every((s) => s.id === 'piano' || s.pay < SPECIALS.find((p) => p.id === 'piano')!.pay));
});

test('the boss explains each of them once, and says how it went', () => {
  for (const language of ['en', 'pt'] as const) {
    setLanguage(language);
    for (const id of ALL) {
      const { on, good, bad } = talk().boss.special[id];
      for (const line of [...on, good, bad, talk().boss.noVan]) assert.ok(line.length <= 140, `${line.length}: ${line}`);
      assert.ok(text().rules[id] && text().states[id] && text().items[id] && text().arrived[id]('€1'));
      const lines = (known: SpecialId[]) => {
        const { s, out } = rounds(2, 4, VAN, known, 1), job = out[0].find((j) => j.item.rule)!;
        job.item = SPECIALS.find((i) => i.id === id)!;
        return comments({ type: 'collected', jobs: out[0] }, s, {}).map((l) => l.words());
      };
      assert.deepEqual(lines([]), [on[0]]);
      for (let i = 0; i < 4; i++) { const [line] = lines(ALL); assert.ok(on.indexOf(line) > 0, 'something else after the first time'); }
      const s = new Shift(world(1), { x: 0, z: 0 }, 4), say = (condition: number) => comments({ type: 'delivered', result: { job: { ...s.job, item: SPECIALS.find((i) => i.id === id)!, condition }, ruined: false, pay: 9, tip: 0, gift: 0, daring: 0 } }, s, {}).map((l) => l.words());
      assert.deepEqual([say(1), say(0.8), say(0.5)], [[good], [], [bad]]);
    }
    const morning = (day: number, fittings: typeof HATCH, known: SpecialId[] = []) => goodMorning(new Shift(world(1), { x: 0, z: 0 }, day, fittings, {}, known), [], 'office').map((l) => l.words());
    assert.ok(morning(4, HATCH).includes(talk().boss.noVan));
    assert.ok(![morning(4, VAN), morning(5, HATCH), morning(4, HATCH, ['piano'])].flat().includes(talk().boss.noVan));
  }
  setLanguage('en');
});
