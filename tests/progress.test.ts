// What the game remembers between visits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterShift, counts, NOTHING, readProgress, writeProgress } from '../src/game/progress.ts';
import type { Result } from '../src/game/shift.ts';

const result = (left: number, condition: number, ruined = false) => ({ job: { to: {}, left, condition }, ruined, pay: 10, tip: 0 }) as unknown as Result;
const shift = { left: -4, money: 42.5, results: [result(10, 1), result(-5, 1), result(20, 0.4), result(9, 0, true)] };

test('a finished shift adds a day, its money and its packages', () => {
  const one = afterShift(NOTHING, shift);
  assert.deepEqual(one, { days: 1, savings: 42.5, best: 42.5, packages: 3, good: 1, upgrades: {}, regulars: {} });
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

test('those who played before there were days keep their best shift', () => {
  assert.deepEqual(readProgress(null, '61.3'), { ...NOTHING, days: 1, savings: 61.3, best: 61.3 });
  assert.deepEqual(readProgress(null, 'x'), NOTHING);
  assert.deepEqual(readProgress(writeProgress(NOTHING), '61.3'), NOTHING, 'after starting again, it does not come back');
});
