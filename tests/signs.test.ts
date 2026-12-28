// Traffic signs: where they stand, and that they face the right drivers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, POLE, SignPosts } from '../src/city/signPosts.ts';
import { edges, ground, limit, nodes, roads, terrain, tracks, walls, water } from './city.ts';

const posts = new SignPosts(JSON.parse(readFileSync(new URL('../public/city/signs.json', import.meta.url), 'utf8')));

/** Which way a piece of street goes. */
const way = (e: number) => { const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, ex = nodes[b] - nodes[a], ez = nodes[b + 1] - nodes[a + 1], l = Math.hypot(ex, ez) || 1; return [ex / l, ez / l, l]; };
/** The streets above the ground around a point, and how far the edge of their asphalt is. */
const streets = (x: number, z: number) => roads.within(x - 12, z - 12, x + 12, z + 12).filter((e) => !roads.covered[e]).map((e) => {
  const a = edges[e * 2] * 3, [ex, ez, l] = way(e), t = Math.max(0, Math.min(l, (x - nodes[a]) * ex + (z - nodes[a + 1]) * ez));
  return { e, off: Math.hypot(x - nodes[a] - ex * t, z - nodes[a + 1] - ez * t) - roads.half[e] / 10 };
});

test('there are some traffic signs, not too many', () => {
  const count = KINDS.map((k) => posts.all.filter((s) => s.kind === k).length), near = posts.all.map((s) => posts.within(s.x, s.z, 60).filter((o) => Math.hypot(o.x - s.x, o.z - s.z) < 60).length).sort((a, b) => a - b);
  console.log(KINDS.map((k, i) => `${k} ${count[i]}`).join(', '), '| within 60 m of a sign, half the time', near[near.length >> 1], 'at most', near[near.length - 1]);
  assert.ok(posts.all.length > 1500 && posts.all.length < 3200, `${posts.all.length} signs`);
  assert.ok(count.every((c) => c > 100), 'a kind of sign is missing');
  assert.ok(near[near.length - 1] <= 8, 'too many signs in one place');
});

test('signs stand on the ground beside the streets, and in nobody\'s way', () => {
  const wrong: string[] = [];
  for (const s of posts.all) {
    const say = (why: string) => wrong.push(`${s.kind} at ${s.x.toFixed(0)}, ${s.z.toFixed(0)}: ${why}`);
    if (streets(s.x, s.z).some(({ off }) => off < 0.15)) say('on a street');
    if (tracks.distance(s.x, s.z) < 1.9) say('on the tracks');
    if (water.at(s.x, s.z) || limit.passed(s.x, s.z)) say('outside');
    if (Math.abs(ground.surface(s.x, s.z, s.y + 1) - s.y) > 0.1) say('not on the ground');
    if (Math.abs(terrain.at(s.x, s.z) - s.y) > 1) say('too high or too low');
    let near = 9;
    walls.near(s.x, s.z, 1, (x0, z0, x1, z1, bottom, top) => {
      const ex = x1 - x0, ez = z1 - z0, t = Math.max(0, Math.min(1, ((s.x - x0) * ex + (s.z - z0) * ez) / (ex * ex + ez * ez || 1)));
      if (bottom < s.y + POLE && top > s.y) near = Math.min(near, Math.hypot(s.x - x0 - ex * t, s.z - z0 - ez * t));
    });
    if (near < 0.35) say(`${near.toFixed(2)} m from a wall`);
  }
  assert.deepEqual(wrong.slice(0, 8), [], `${wrong.length} signs stand wrong`);
});

test('drivers see the front of the signs that are for them', () => {
  const wrong: string[] = [];
  for (const s of posts.all) {
    // a street right beside it, where cars may go the way it says, or for a no-entry sign where they may not
    const beside = streets(s.x, s.z).filter(({ e, off }) => { const [ex, ez] = way(e); return off < 1.2 && Math.abs(ex * s.dx + ez * s.dz) > 0.95; });
    if (!beside.length) wrong.push(`${s.kind} at ${s.x.toFixed(0)}, ${s.z.toFixed(0)}: no street`);
    else if (!beside.some(({ e }) => { const [ex, ez] = way(e); return roads.allows(e, edges[e * 2 + (ex * s.dx + ez * s.dz > 0 ? 0 : 1)]) !== (s.kind === 'noEntry'); })) wrong.push(`${s.kind} at ${s.x.toFixed(0)}, ${s.z.toFixed(0)}: for nobody`);
  }
  assert.deepEqual(wrong.slice(0, 8), [], `${wrong.length} signs are for nobody`);
});

test('the car runs into the pole of a sign', () => {
  const s = posts.all[posts.all.length >> 1], met: number[][] = [];
  posts.near(s.x + 1, s.z - 1, 1.5, (x, z, bottom, top) => met.push([x, z, bottom, top]));
  assert.deepEqual(met, [[s.x, s.z, s.y, s.y + POLE]]);
});
