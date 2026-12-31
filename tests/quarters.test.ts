// A name in every quarter: where the quarters are, what people say about the player, and what that brings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ITEMS } from '../src/game/items.ts';
import { afterShift, NOTHING, readProgress, writeProgress } from '../src/game/progress.ts';
import { allStars, famous, fameFrom, hear, missing, MOST_STARS, NAME, Quarters, QUARTER_IDS, QUARTERS, starsIn, starsOf, type Fame, type QuarterId } from '../src/game/quarters.ts';
import { REGULARS } from '../src/game/regulars.ts';
import { payFor, seeded, Shift, type World } from '../src/game/shift.ts';
import { goodsOf, SHOPS } from '../src/game/shops.ts';
import { Streets, type Stop } from '../src/game/streets.ts';
import { DEPOTS, depotOf, position } from '../src/places.ts';
import { en } from '../src/text/en.ts';
import { address, setLanguage } from '../src/text/index.ts';
import { pt } from '../src/text/pt.ts';
import { en as talkEn } from '../src/text/talk.en.ts';
import { pt as talkPt } from '../src/text/talk.pt.ts';
import { comments } from '../src/ui/talk.ts';
import { limit, manifest, roads } from './city.ts';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/city/${name}`, import.meta.url), 'utf8'));
const streets = new Streets(read('streets.json'), roads, manifest.origin, manifest.classes), quarters = new Quarters(read('quarters.json'));
quarters.mark(streets.stops, streets.regulars, streets.landmarks, streets.shops);
const world = (seed: number): World => ({ stops: streets.stops, landmarks: streets.landmarks, regulars: streets.regulars, shops: streets.shops, plan: (a, b) => roads.plan(a, b), random: seeded(seed) });
const depot = position(DEPOTS[0], manifest.origin);
const all = (n: number): Fame => Object.fromEntries(QUARTER_IDS.map((id) => [id, n]));
const [one, two, three] = NAME.stars;

test('the quarters are where they are in Porto', () => {
  const at = (lat: number, lon: number) => { const p = position({ lat, lon }, manifest.origin); return quarters.at(p.x, p.z); };
  // the cathedral, the Majestic, Rua de Miguel Bombarda, Campo 24 de Agosto, the Dragão, the university hospital, the Bessa, the botanical garden, Foz, Matosinhos market, Jardim do Morro
  const known: [QuarterId, number, number][] = [['ribeira', 41.1428, -8.6112], ['baixa', 41.147, -8.6067], ['cedofeita', 41.1502, -8.6215], ['bonfim', 41.1489, -8.5985], ['campanha', 41.1617, -8.5836], ['paranhos', 41.1812, -8.6013], ['ramalde', 41.1622, -8.6428], ['lordelo', 41.1535, -8.6425], ['foz', 41.153, -8.674], ['matosinhos', 41.1868, -8.6935], ['gaia', 41.1372, -8.6095]];
  assert.deepEqual(known.map(([, lat, lon]) => at(lat, lon)), known.map((k) => k[0]));
  assert.equal(at(41.05, -8.6), null);
});

test('nearly every address is in one of them, and each has work, a shop and a regular customer', () => {
  const none = streets.stops.filter((s) => !s.quarter).length;
  console.log(QUARTER_IDS.map((id) => `${id} ${streets.stops.filter((s) => s.quarter === id).length}`).join(', '), 'none', none);
  assert.ok(none < streets.stops.length * 0.08);
  for (const id of QUARTER_IDS) {
    assert.ok(streets.stops.filter((s) => s.quarter === id).length > 250, id);
    assert.ok(streets.regulars.some((s) => s.quarter === id), `${id}: a regular customer`);
    const [x, z] = quarters.data[id].middle;
    assert.equal(quarters.at(x, z), id, 'its name stands inside it');
  }
  assert.deepEqual(streets.shops.map((s) => s.shop), SHOPS.map((s) => s.id));
  assert.deepEqual(SHOPS.map((s) => s.id).sort(), [...QUARTER_IDS].sort());
  for (const s of streets.shops) {
    assert.equal(s.quarter, s.shop);
    assert.ok(limit.inside(s.x, s.z) && roads.plan(depot, s) && roads.plan(s, depot), `${s.street} can be reached and left`);
    const goods = goodsOf(s.shop!);
    assert.ok(goods.length && goods.every((g) => ITEMS.some((i) => i.id === g.id) || ['port', 'tins'].includes(g.id)), s.shop);
  }
});

test('good deliveries make a name, and regular customers tell more people', () => {
  const job = { left: 10, condition: 1, limit: 100, to: { quarter: 'bonfim' } as Stop } as Parameters<typeof hear>[1]['job'];
  const after = (change: object, ruined = false) => hear({ foz: 3 }, { job: { ...job, ...change }, ruined }, { foz: 3 });
  assert.deepEqual(after({}), { foz: 3, bonfim: 1 });
  assert.deepEqual(after({ to: { quarter: 'foz', regular: REGULARS[0].id } }), { foz: 3 + NAME.regular });
  for (const bad of [after({ left: -1 }), after({ condition: 0.98 }), after({ condition: 0.984 }), after({}, true), after({ to: {} })]) assert.deepEqual(bad, { foz: 3 }, 'nothing good is said, but nothing is forgotten either');
  assert.deepEqual(after({ condition: 0.986 }), { foz: 3, bonfim: 1 }, 'the screen shows 99%');
  assert.deepEqual([0, one - 1, one, two, three, 99].map((n) => starsOf(n)), [0, 0, 1, 2, 3, 3]);
  assert.deepEqual([0, one, two, three, 99].map((n) => missing(n)), [one, two - one, three - two, 0, 0]);
  assert.ok(!famous({ ...all(three), gaia: two }) && famous(all(three)));
  assert.equal(allStars(all(one)), QUARTER_IDS.length);
  assert.equal(starsIn(all(three), null), 0);
});

test('there is one new star a day, wherever it is, and the next ones wait until tomorrow', () => {
  const day = (morning: Fame, ...to: [QuarterId, boolean?][]) => to.reduce((fame, [quarter, regular]) => {
    const now = hear(fame, { job: { left: 10, condition: 1, to: { quarter, ...(regular && { regular: REGULARS[0].id }) } as Stop } as Parameters<typeof hear>[1]['job'], ruined: false }, morning);
    assert.ok(allStars(now) - allStars(morning) <= NAME.starsDay);
    return now;
  }, morning);
  const monday = day({}, ['bonfim'], ['foz'], ['bonfim', true], ['bonfim'], ['gaia', true]);
  assert.deepEqual(monday, { bonfim: two - 1 }, 'one word is missing for the second star, however many packages arrive');
  const tuesday = day(monday, ['foz'], ['bonfim'], ['gaia']);
  assert.deepEqual(tuesday, { bonfim: two - 1, foz: 1 });
  assert.deepEqual(day(tuesday, ['bonfim'], ['bonfim'], ['foz']), { bonfim: two + 1, foz: 2 }, 'between two stars all words count');
  assert.deepEqual(day({ foz: three }, ['foz'], ['gaia'], ['foz']), { foz: three + 2, gaia: 1 }, 'and after the last one too');
  // a whole city takes a day for each star at least
  let fame: Fame = {}, days = 0;
  while (!famous(fame) && days < 99) { days++; fame = day(fame, ...QUARTER_IDS.map((id): [QuarterId, boolean] => [id, true])); }
  assert.ok(days >= QUARTER_IDS.length * MOST_STARS && days < 40, `${days} days`);
});

/** One delivery at a place, with a good name there already. */
function deliver(to: Stop, fame: Fame, { left = 100, condition = 1 } = {}) {
  const s = new Shift(world(1), depot, 1, undefined, {}, [], fame), job = s.jobs[0];
  Object.assign(job, { to, left, condition, limit: 200, metres: 1000, visits: undefined, stars: starsIn(fame, to.quarter) });
  for (let i = 0; i < 20 && !s.results.length; i++) s.update(0.1, { x: to.x, z: to.z, speed: 0 });
  return { shift: s, result: s.results[0], events: s.events.splice(0) };
}
const at = (id: QuarterId) => streets.stops.find((s) => s.quarter === id)!;

test('stars bring tips, then a shop, then a present, and Dona Odete says so once', () => {
  setLanguage('en');
  const said = (d: ReturnType<typeof deliver>) => d.events.filter((e) => e.type === 'known').flatMap((e) => comments(e, d.shift, {})).map((l) => l.words()), { names } = talkEn.boss;
  const first = deliver(at('foz'), { foz: one - 1 });
  assert.deepEqual(first.events.find((e) => e.type === 'known'), { type: 'known', quarter: 'foz', stars: 1 });
  assert.deepEqual(said(first), [], 'the card is enough');
  assert.deepEqual(said(deliver(at('gaia'), { foz: two, gaia: one - 1 })), [names.first], 'in the second quarter');
  assert.deepEqual(said(deliver(at('gaia'), { foz: two, baixa: one, gaia: one - 1 })), [], 'she explains it only once');
  assert.deepEqual(said(deliver(at('foz'), { foz: two - 1 })), [names.shop, names.shops.foz]);
  assert.deepEqual(said(deliver(at('gaia'), { foz: two, gaia: two - 1 })), [names.shops.gaia]);
  const third = deliver(at('gaia'), { gaia: three - 1 }), before = deliver(at('gaia'), { gaia: two });
  assert.ok(names.third.includes(said(third)[0]));
  assert.equal(third.result.gift! - (before.result.gift ?? 0), NAME.gift, 'the present comes with the third star');
  assert.deepEqual(said(deliver(at('gaia'), { ...all(three), gaia: three - 1 })), [names.all]);
  assert.deepEqual(said(deliver(at('gaia'), { gaia: three })), [], 'and then no more');
  for (const how of [{ left: -5 }, { condition: 0.98 }]) assert.deepEqual(deliver(at('gaia'), { gaia: one - 1 }, how).events.filter((e) => e.type === 'known'), []);
  // what a star is worth
  const { job } = deliver(at('foz'), {}).result, tip = (stars: number, left = 100) => payFor({ ...job, stars, left }).tip;
  assert.ok(tip(1) > tip(0) && tip(2) > tip(1) && tip(3) > tip(2));
  assert.equal(tip(3, -5), tip(0, -5), 'not when it is late');
});

test('one shop a day sends what it sells, and only where the player has a good name', () => {
  // a name can also grow during the day, so what counts is what people say now
  const rounds = (fame: Fame, seed: number, days = 9, condition = 1) => {
    const from: (string | undefined)[][] = [];
    for (let day = 1; day <= days; day++) {
      const d = depotOf(day), car = { ...position(d, manifest.origin), y: 0 }, s = new Shift(world(seed * 100 + day), car, day, undefined, {}, [], fame), today: (string | undefined)[] = [];
      for (let turn = 0; turn < 5 && s.phase !== 'over'; turn++) {
        if (s.phase === 'collect') for (let i = 0; i < 30; i++) s.update(0.1, { ...car, speed: 9 });
        const shop = s.jobs[0].from?.shop;
        today.push(shop);
        if (shop) {
          const goods = goodsOf(shop).map((g) => g.id), { from: door } = s.jobs[0], plain = { ...s.jobs[0], from: null };
          for (const j of s.jobs) assert.ok(goods.includes(j.item.id) && !j.care && !j.to.regular, `${shop} sends ${j.item.id}`);
          assert.ok(starsIn(s.fame, shop) >= NAME.shop);
          assert.ok(Math.abs(payFor({ ...s.jobs[0], left: -5 }).pay / payFor({ ...plain, left: -5 }).pay - NAME.shopPay) < 0.05, 'and pays better');
          assert.ok(address(door!).startsWith(`${en.shops[shop].name}, `));
        }
        for (let n = 0; n < 8 && s.results.length < 40; n++) {
          const to = s.target;
          Object.assign(car, { x: to.x, z: to.z });
          const was = s.phase;
          for (const j of s.jobs) j.condition = condition;
          for (let i = 0; i < 12; i++) s.update(0.1, { ...car, speed: 0 });
          if (was === 'deliver' && s.phase === 'collect') break;
        }
      }
      from.push(today);
    }
    return from;
  };
  setLanguage('en');
  assert.ok(rounds({}, 1, 9, 0.5).flat().every((s) => !s), 'nobody sends anything with a stranger');
  const good = rounds(all(two), 3);
  console.log('shops by day:', good.map((d) => d.filter(Boolean).join('+') || '-').join(' '));
  assert.ok(good.every((d) => d.filter(Boolean).length <= 1), 'one a day');
  assert.ok(good.filter((d) => d.some(Boolean)).length >= 5, 'on most days');
});

test('packages go to every quarter in the end', () => {
  const many = new Map<QuarterId, number>();
  let p = NOTHING;
  for (let day = 1; day <= 27; day++) {
    const car = { ...position(depotOf(day), manifest.origin), y: 0 }, s = new Shift(world(500 + day), car, day, undefined, p.regulars, [], p.fame);
    for (let n = 0; n < 12 && s.phase !== 'over'; n++) {
      const to = s.target;
      for (let i = 0; i < 90; i++) s.update(0.5, { ...car, speed: 9 });
      Object.assign(car, { x: to.x, z: to.z });
      for (let i = 0; i < 12; i++) s.update(0.1, { ...car, speed: 0 });
    }
    for (const r of s.results) if (r.job.to.quarter) many.set(r.job.to.quarter, (many.get(r.job.to.quarter) ?? 0) + 1);
    p = afterShift(p, s);
    assert.deepEqual(p.fame, s.fame, 'what people said today is kept');
    assert.ok(allStars(s.fame) <= allStars(s.before) + NAME.starsDay, `day ${day}`);
  }
  console.log(QUARTER_IDS.map((id) => `${id} ${many.get(id) ?? 0}`).join(', '));
  for (const id of QUARTER_IDS) assert.ok((many.get(id) ?? 0) >= 2, id);
});

test('a name is saved, and damaged data counts as nothing', () => {
  const saved = readProgress(writeProgress({ ...NOTHING, fame: { foz: 4, gaia: 12 } }));
  assert.deepEqual(saved.fame, { foz: 4, gaia: 12 });
  assert.deepEqual(readProgress('{"version":2,"days":3}').fame, {}, 'games from before this have no name yet');
  assert.deepEqual(readProgress('{"version":2,"days":3,"fame":{"foz":-2,"gaia":"x","moon":7,"baixa":2.9}}').fame, { baixa: 2 });
  assert.deepEqual(fameFrom('5'), all(5));
  assert.deepEqual(fameFrom('bonfim9,foz2,moon3'), { bonfim: 9, foz: 2 });
});

test('all the words are there in both languages, and none is too long for its place', () => {
  for (const [t, talk] of [[en, talkEn], [pt, talkPt]] as const) {
    assert.equal(t.known.length, MOST_STARS + 1);
    for (const id of QUARTER_IDS) {
      assert.ok(t.quarters[id].length <= 11 && t.shops[id].name.length <= 20 && t.shops[id].what.length <= 21, id);
      assert.ok(talk.boss.names.shops[id].length <= 140);
      assert.ok(QUARTERS[id].length);
    }
    for (const d of DEPOTS) assert.ok(t.depots[d.id] && talk.boss.depots[d.id].length >= 2, d.id);
    assert.ok(t.toNext(1) !== t.toNext(2) && !/undefined|NaN/.test(t.nameHow('98%', '7%', '€25')));
  }
});
