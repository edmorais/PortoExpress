// Pedestrian crossings: that the stripes are whole, on asphalt from kerb to kerb, and that nobody parks on them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Crossings, type Crossing } from '../src/city/crossings.ts';
import { SignPosts } from '../src/city/signPosts.ts';
import { Lanes } from '../src/traffic/lanes.ts';
import { Parked } from '../src/traffic/parked.ts';
import { LINE, RAILS } from '../tools/tile-parts.ts';
import { ground, limit, manifest, roads, terrain, tiles, walls } from './city.ts';
import { asphalt, painted } from './flat.ts';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/city/${name}.json`, import.meta.url), 'utf8'));
const crossings = new Crossings(read('crossings')), { all } = crossings, colour = painted(tiles, manifest.tileSize), line = LINE.join();
/** A point of a crossing: metres along the street from its middle, and to the right. */
const at = (c: Crossing, s: number, o: number): [number, number] => [c.x + c.dx * s - c.dz * o, c.z + c.dz * s + c.dx * o];
const what = (x: number, z: number) => { const c = colour(x, z); return !c ? 'land' : c.join() === line ? 'line' : RAILS.includes(c.join()) ? 'rail' : asphalt(...c) ? 'asphalt' : 'land'; };
const say = (c: Crossing) => `${c.x.toFixed(0)},${c.z.toFixed(0)}`;

test('the stripes of crossings are whole and lie on asphalt', () => {
  const off: string[] = [], broken: string[] = [], close: string[] = [];
  let stripes = 0;
  for (const c of all) {
    let bad = 0;
    for (const s of [-0.4, 0, 0.4]) {
      let first = NaN, many = 0, before = 'asphalt';
      for (let o = -c.left + 0.05; o < c.right - 0.05; o += 0.05) {
        const w = what(...at(c, s * c.long, o));
        if (w === 'land') bad++;
        if (w === 'rail') continue; // rails lie over the stripes
        if (w === 'line' && before !== 'line') { first = o; many++; }
        if (w !== 'line' && before === 'line' && Math.abs(o - first - 0.5) > 0.12) broken.push(`${say(c)} a stripe of ${(o - first).toFixed(2)} m`);
        before = w;
      }
      if (Math.abs(many - Math.floor(c.left + c.right)) > 1) broken.push(`${say(c)} ${many} stripes on ${(c.left + c.right).toFixed(1)} m`);
      if (!s) stripes += many;
    }
    if (bad > 2) off.push(say(c));
    for (let o = -c.left + 0.2; o < c.right - 0.2; o += 0.1) if ([-1, 1].some((k) => what(...at(c, k * (c.long / 2 + 0.4), o)) === 'line')) { close.push(say(c)); break; }
  }
  console.log(`${all.length} crossings with ${stripes} stripes: ${off.length} not on asphalt ${off.slice(0, 4).join(' ')}, ${broken.length} broken stripes ${broken.slice(0, 4).join(' | ')}, ${close.length} with another line right before them ${close.slice(0, 4).join(' ')}`);
  assert.ok(all.length > 4000);
  assert.ok(off.length < all.length * 0.002);
  assert.ok(broken.length < all.length * 0.01);
  assert.ok(close.length < all.length * 0.005);
});

test('crossings lead from pavement to pavement, across streets on the ground', () => {
  const open: string[] = [], wrong: string[] = [];
  for (const c of all) {
    if (!limit.inside(c.x, c.z)) wrong.push(`${say(c)} outside`);
    if (Math.abs(ground.surface(c.x, c.z, terrain.at(c.x, c.z) + 1) - terrain.at(c.x, c.z)) > 0.1) wrong.push(`${say(c)} below something`);
    // at both ends there is a kerb, or the other half of the street, in the same direction
    for (const o of [-c.left - 0.5, c.right + 0.5]) {
      const [x, z] = at(c, 0, o);
      if (what(x, z) === 'land') continue;
      const half = roads.within(x - 9, z - 9, x + 9, z + 9).some((e) => { const a = roads.edges[e * 2] * 3, b = roads.edges[e * 2 + 1] * 3, ex = roads.nodes[b] - roads.nodes[a], ez = roads.nodes[b + 1] - roads.nodes[a + 1]; return Math.abs(ex * c.dx + ez * c.dz) > 0.9 * Math.hypot(ex, ez); });
      if (!half) open.push(say(c));
    }
  }
  console.log(`${open.length} crossings end in a street ${open.slice(0, 5).join(' ')}, ${wrong.length} in a wrong place ${wrong.slice(0, 5).join(' | ')}`);
  assert.ok(open.length < all.length * 0.005);
  assert.deepEqual(wrong.slice(0, 10), []);
});

test('nobody parks on a crossing', () => {
  const lanes = new Lanes(roads, limit, walls), before = new Parked(lanes, ground, walls, limit, []), after = new Parked(lanes, ground, walls, limit, [], crossings);
  let without = 0, cars = 0, on = 0;
  for (let e = 0; e < roads.kinds.length; e++) {
    for (const c of before.street(e)) if (crossings.at(c.x, c.z, c.long)) without++;
    for (const c of after.street(e)) { cars++; if (crossings.at(c.x, c.z, c.long + 1.5, 0.5)) on++; }
  }
  console.log(`${cars} parked cars, ${on} on a crossing or right before one (${without} if nobody cared)`);
  assert.ok(cars > 10000);
  assert.equal(on, 0);
});

test('the signs of crossings stand beside the stripes', () => {
  const signs = new SignPosts(read('signs')).all.filter((s) => s.kind === 'crossing'), lost = signs.filter((s) => !crossings.at(s.x, s.z, 7, 3));
  console.log(`${signs.length} signs, ${lost.length} without stripes`);
  assert.ok(signs.length > 200);
  assert.deepEqual(lost.map((s) => `${s.x.toFixed(0)},${s.z.toFixed(0)}`), []);
});
