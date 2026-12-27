// Which button the arrow keys and the d-pad go to next.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { next, type Box } from '../src/ui/steps.ts';

const box = (left: number, top: number, wide: number, high = 40): Box => ({ left, top, right: left + wide, bottom: top + high });
/** Presses arrow keys one after the other, and says where that leads. */
function walk(all: Record<string, Box>, from: string, keys: string) {
  const names = Object.keys(all);
  let at = from;
  for (const k of keys) {
    const rest = names.filter((n) => n !== at), i = next(all[at], rest.map((n) => all[n]), k === 'r' ? 1 : k === 'l' ? -1 : 0, k === 'd' ? 1 : k === 'u' ? -1 : 0);
    if (i >= 0) at = rest[i];
  }
  return at;
}

const title = { play: box(64, 422, 203, 60), customers: box(64, 489, 103), how: box(64, 544, 113), credits: box(64, 599, 77), sound: box(64, 671, 82, 28), language: box(166, 671, 80, 28), reset: box(266, 671, 153, 28) };
test('one step at a time through the title screen', () => {
  assert.equal(walk(title, 'play', 'd'), 'customers');
  assert.equal(walk(title, 'play', 'dddd'), 'sound');
  assert.equal(walk(title, 'play', 'ddddrr'), 'reset');
  assert.equal(walk(title, 'language', 'u'), 'credits');
  assert.equal(walk(title, 'language', 'uuuu'), 'play');
  assert.equal(walk(title, 'play', 'u'), 'sound', 'from the first one to the last');
  assert.equal(walk(title, 'sound', 'd'), 'play', 'and the other way round');
  assert.equal(walk(title, 'play', 'l'), 'play', 'there is nothing beside it');
  assert.equal(walk(title, 'reset', 'r'), 'reset');
});

test('through the garage: cars side by side, colours in a row, and upgrades one below the other', () => {
  const garage: Record<string, Box> = { start: box(887, 610, 358, 50), free: box(887, 668, 175), back: box(1070, 668, 175) };
  for (let i = 0; i < 5; i++) garage[`car${i}`] = box(20 + i * 167, 578, 159, 126);
  for (let i = 0; i < 10; i++) garage[`colour${i}`] = box(887 + i * 36, 193, 31, 31);
  for (let i = 0; i < 5; i++) garage[`upgrade${i}`] = box(1157, 281 + i * 63, 88);
  assert.equal(walk(garage, 'start', 'u'), 'upgrade4');
  assert.equal(walk(garage, 'start', 'uuuuu'), 'upgrade0');
  assert.match(walk(garage, 'start', 'uuuuuu'), /^colour[789]$/);
  assert.equal(walk(garage, 'colour9', 'lll'), 'colour6');
  assert.equal(walk(garage, 'start', 'l'), 'car4');
  assert.equal(walk(garage, 'car4', 'llll'), 'car0');
  assert.match(walk(garage, 'car4', 'r'), /^(start|free)$/);
  assert.equal(walk(garage, 'start', 'd'), 'free');
  assert.equal(walk(garage, 'free', 'r'), 'back');
  // everything can be reached
  const seen = new Set(['start']), all = [...seen];
  for (const at of all) for (const k of 'udlr') { const to = walk(garage, at, k); if (!seen.has(to)) { seen.add(to); all.push(to); } }
  assert.deepEqual([...seen].sort(), Object.keys(garage).sort());
});
