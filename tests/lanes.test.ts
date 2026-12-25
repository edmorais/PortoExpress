// Every lane of the city: it leads on, stays on the asphalt, and does not run through walls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lanes } from '../src/traffic/lanes.ts';
import { Path } from '../src/traffic/path.ts';
import { seeded } from '../src/game/shift.ts';
import { limit, manifest, nodes, roads, walls } from './city.ts';

const began = performance.now(), lanes = new Lanes(roads, limit, walls), took = performance.now() - began, open: number[] = [];
for (let d = 0; d < lanes.open.length; d++) if (lanes.open[d]) open.push(d);

test('traffic never ends up in a dead end, and finds its way everywhere', () => {
  let km = 0, all = 0;
  for (let e = 0; e < roads.kinds.length; e++) {
    if (!roads.kinds[e] || !roads.connected(e) || !limit.inside(nodes[roads.edges[e * 2] * 3], nodes[roads.edges[e * 2] * 3 + 1])) continue;
    const long = lanes.length(e * 2) / 1000;
    all += long;
    if (lanes.open[e * 2] || lanes.open[e * 2 + 1]) km += long;
  }
  assert.ok(open.every((d) => lanes.next(d).length > 0));
  const junctions = new Set(lanes.junction).size - 1;
  console.log(`traffic on ${km.toFixed(0)} of ${all.toFixed(0)} km of streets, ${junctions} junctions, worked out in ${took.toFixed(0)} ms`);
  assert.ok(km / all > 0.75);
});

test('cars on their way stay on the asphalt and away from walls', () => {
  const random = seeded(4), bad: string[] = [], off: string[] = [], wrong: number[] = [];
  let metres = 0, points = 0, shakes = 0;
  for (let i = 0; i < 1500; i++) {
    const run = open[Math.floor(random() * open.length)], path = new Path(lanes, random, run, Math.floor(random() * lanes.lanes(run)));
    path.reach(400);
    for (const c of path.corners) if (!roads.allows(c.run >> 1, lanes.from(c.run))) wrong.push(c.run);
    let px = 0, pz = 0;
    for (let at = 2; at < 395; at += 2) {
      const p = path.spot(at), k = path.corners[path.index(at)];
      points++; metres += 2;
      if (at > 2 && Math.hypot(p.x - px, p.z - pz) > 2.6) shakes++;
      px = p.x; pz = p.z;
      let near = 9;
      walls.near(p.x, p.z, 1.2, (x0, z0, x1, z1, bottom, top) => {
        if (top < p.y + 0.6 || bottom > p.y + 1.3) return;
        const ex = x1 - x0, ez = z1 - z0, t = Math.max(0, Math.min(1, ((p.x - x0) * ex + (p.z - z0) * ez) / (ex * ex + ez * ez || 1)));
        near = Math.min(near, Math.hypot(p.x - x0 - ex * t, p.z - z0 - ez * t));
      });
      if (near < 0.75) bad.push(`${p.x.toFixed(0)},${p.z.toFixed(0)} ${manifest.classes[roads.kinds[k.run >> 1]]}`);
      let on = false;
      for (const e of roads.within(p.x - 8, p.z - 8, p.x + 8, p.z + 8)) {
        const a = roads.edges[e * 2] * 3, b = roads.edges[e * 2 + 1] * 3, ex = nodes[b] - nodes[a], ez = nodes[b + 1] - nodes[a + 1], t = Math.max(0, Math.min(1, ((p.x - nodes[a]) * ex + (p.z - nodes[a + 1]) * ez) / (ex * ex + ez * ez)));
        if (Math.hypot(p.x - nodes[a] - ex * t, p.z - nodes[a + 1] - ez * t) < roads.half[e] / 10 - 0.6) { on = true; break; }
      }
      if (!on) off.push(`${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    }
  }
  const places = (l: string[]) => [...new Set(l)];
  console.log(`${(metres / 1000).toFixed(0)} km driven | too close to a wall: ${bad.length} points, ${places(bad).slice(0, 12).join(' | ')} | off the asphalt: ${off.length} points, ${places(off).slice(0, 12).join(' | ')} | jumps ${shakes}`);
  assert.equal(wrong.length, 0, 'nobody drives the wrong way');
  assert.ok(bad.length / points < 0.001, `${bad.length} points too close to a wall`);
  assert.ok(off.length / points < 0.002, `${off.length} points off the asphalt`);
  assert.ok(shakes === 0, `${shakes} jumps`);
});
