// What the game remembers between visits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOUR_IDS, inks } from '../src/car/colours.ts';
import { afterShift, colourOf, counts, NOTHING, paint, readProgress, writeProgress } from '../src/game/progress.ts';
import type { Result } from '../src/game/shift.ts';

const result = (left: number, condition: number, ruined = false) => ({ job: { to: {}, left, condition }, ruined, pay: 10, tip: 0 }) as unknown as Result;
const shift = { left: -4, money: 42.5, results: [result(10, 1), result(-5, 1), result(20, 0.4), result(9, 0, true)] };

test('a finished shift adds a day, its money and its packages', () => {
  const one = afterShift(NOTHING, shift);
  assert.deepEqual(one, { days: 1, savings: 42.5, best: 42.5, packages: 3, good: 1, upgrades: {}, regulars: {}, fame: {}, vehicle: 'hatch', fleet: [], paint: {}, specials: [] });
  const two = afterShift(one, { ...shift, money: 20.1 });
  assert.deepEqual([two.days, two.savings, two.best, two.packages], [2, 62.6, 42.5, 6]);
  assert.deepEqual(NOTHING.days, 0, 'nothing is changed in place');
});

test('a shift that is ended at once is not a day', () => {
  assert.equal(counts({ left: 400, results: [] }), false);
  assert.equal(afterShift(NOTHING, { left: 400, money: 0, results: [] }), NOTHING);
  assert.equal(counts({ left: 0, results: [] }), true);
  assert.equal(counts({ left: 400, results: [result(1, 1)] }), true);
});

test('what is saved can be read again, and rubbish counts as nothing', () => {
  const p = afterShift(NOTHING, shift);
  assert.deepEqual(readProgress(writeProgress(p)), p);
  for (const odd of [null, '', 'null', '7', '[]', '{', '{"version":99,"days":3}', '{"days":3}']) assert.deepEqual(readProgress(odd), NOTHING, String(odd));
  assert.deepEqual(readProgress('{"version":1,"days":-2,"savings":"x","best":1e999,"packages":2.7}'), { ...NOTHING, packages: 2 });
});

test('the chosen car and those that were bought are saved, and nobody gets one for nothing', () => {
  const p = { ...NOTHING, days: 3, vehicle: 'van' as const, fleet: ['van' as const] };
  assert.deepEqual(readProgress(writeProgress(p)), p);
  assert.deepEqual(readProgress(writeProgress({ ...NOTHING, vehicle: 'city' })).vehicle, 'city');
  const read = (words: string, version = 2) => { const { vehicle, fleet } = readProgress(`{"version":${version},"days":2,${words}}`); return [vehicle, fleet]; };
  assert.deepEqual(read('"savings":5'), ['hatch', []], 'saved before there was a choice');
  assert.deepEqual(read('"vehicle":"bigVan","fleet":["van"]'), ['hatch', ['van']]);
  assert.deepEqual(read('"vehicle":"rocket","fleet":["rocket","city","bigVan","bigVan"]'), ['hatch', ['bigVan']]);
  assert.deepEqual(read('"vehicle":"city","fleet":"van"'), ['city', []]);
  assert.deepEqual(read('"vehicle":"estate","fleet":[]'), ['hatch', []], 'the estate has a price');
  // before that, there was only a list of vans, and the estate was free
  assert.deepEqual(read('"vehicle":"bigVan","vans":["van"]', 1), ['hatch', ['van']]);
  assert.deepEqual(read('"vehicle":"estate","vans":"van"', 1), ['estate', ['estate']]);
});

test('every car and van keeps its own colour', () => {
  let p = paint(paint(NOTHING, 'hatch', 'blue'), 'van', 'yellow');
  assert.deepEqual([colourOf(p, 'hatch'), colourOf(p, 'van'), colourOf(p, 'city')], ['blue', 'yellow', 'red'], 'also a van that is still for sale');
  assert.deepEqual(readProgress(writeProgress(p)).paint, { hatch: 'blue', van: 'yellow' });
  p = paint(p, 'hatch', 'red');
  assert.deepEqual(p.paint, { van: 'yellow' }, 'back to the colour from the factory');
  assert.deepEqual(NOTHING.paint, {}, 'nothing is changed in place');
  for (const odd of ['"savings":5', '"paint":null', '"paint":"blue"', '"paint":["blue"]', '"paint":{"hatch":"plaid","rocket":"blue","city":7}']) assert.deepEqual(readProgress(`{"version":2,"days":2,${odd}}`).paint, {}, odd);
  assert.equal(new Set(COLOUR_IDS.map((c) => inks(c).body)).size, COLOUR_IDS.length);
  for (const c of COLOUR_IDS) for (const hex of Object.values(inks(c))) assert.match(hex, /^#[0-9a-f]{6}$/);
});

test('those who played before there were days keep their best shift', () => {
  assert.deepEqual(readProgress(null, '61.3'), { ...NOTHING, days: 1, savings: 61.3, best: 61.3 });
  assert.deepEqual(readProgress(null, 'x'), NOTHING);
  assert.deepEqual(readProgress(writeProgress(NOTHING), '61.3'), NOTHING, 'after starting again, it does not come back');
});
