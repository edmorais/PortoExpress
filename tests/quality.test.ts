import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QualityPicker } from '../src/quality.ts';

const settle = (cost: number[]) => {
  const q = new QualityPicker();
  for (let i = 0; i < 10; i++) q.measure(cost[q.level]);
  return q.level;
};

test('a fast computer keeps full quality', () => assert.equal(settle([8, 6, 5, 4]), 0));
test('a 30 Hz screen keeps full quality', () => assert.equal(settle([33, 33, 33, 33]), 0));
test('a weak computer gets the best level that is smooth', () => assert.equal(settle([60, 25, 17, 14]), 2));
test('a very weak computer stays on the lightest level', () => assert.equal(settle([130, 80, 60, 40]), 3));

test('a level that the player chooses stays, and automatic looks for the best one again', () => {
  const q = new QualityPicker();
  q.choose(1);
  for (let i = 0; i < 10; i++) assert.equal(q.measure(200), false);
  assert.equal(q.level, 1);
  q.choose(null);
  assert.equal(q.level, 0);
  for (let i = 0; i < 10; i++) q.measure([60, 25, 17, 14][q.level]);
  assert.equal(q.level, 2);
  assert.equal(new QualityPicker(3, true).measure(200), false);
});
