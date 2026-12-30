// The cabin of the funicular goes all the way up and down on its rails, stands still at both ends, never jumps, and stays
// clear of the ground and of the station.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manifest, terrain } from './city.ts';
import { Funicular } from '../src/city/funicular.ts';

const line = manifest.funicular!, DT = 1 / 60;

test('the rails of the funicular lie on the slope', () => {
  assert.ok(line.length > 10);
  let deep = 0, high = 0;
  for (let i = 1; i < line.length; i++) {
    assert.ok(line[i][1] > line[i - 1][1], 'they always go up');
    for (let k = 0; k < 6; k++) {
      const [x, y, z] = [0, 1, 2].map((j) => line[i - 1][j] + ((line[i][j] - line[i - 1][j]) * k) / 6), over = y - terrain.at(x, z);
      if (i < line.length - 1) deep = Math.min(deep, over);
      high = Math.max(high, over);
    }
  }
  console.log(`up from ${line[0][1]} to ${line.at(-1)![1]} m, ${high.toFixed(1)} m above the ground at most and ${(-deep).toFixed(1)} m below it`);
  assert.ok(deep > -0.05 && high < 4);
});

test('the cabin goes up and down', () => {
  const f = new Funicular(line), c = f.cabin, ends = [0, 0];
  let still = 0, fastest = 0, last = { ...c };
  for (let t = 0; t < 300; t += DT) {
    f.step(DT);
    const moved = Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z) / DT;
    fastest = Math.max(fastest, moved);
    assert.ok(moved < 8, `it jumps at ${f.at.toFixed(1)} m`);
    if (moved === 0) still += DT;
    if (f.at === 0 && last.y !== c.y) ends[0]++;
    if (f.at === f.length && last.y !== c.y) ends[1]++;
    // the frame under it never reaches its floor
    assert.ok(c.y - f.frame.y > 0.45 + Math.abs(f.frame.slope) * 1.7);
    last = { ...c };
  }
  console.log(`${f.length.toFixed(0)} m, ${fastest.toFixed(1)} m/s at most, ${ends[0]} times at the bottom, ${ends[1]} at the top, ${still.toFixed(0)} of 300 s standing`);
  assert.ok(ends[0] >= 2 && ends[1] >= 2 && still > 30 && still < 150);
});
