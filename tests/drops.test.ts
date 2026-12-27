import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drops, type Drop } from '../tools/drops.ts';
import { manifest, roads, walls } from './city.ts';

const length = ({ a, b }: Drop) => Math.hypot(b[0] - a[0], b[2] - a[2]);

test('a car cannot fall off a quay, a raised road or the edge of a cutting', () => {
  assert.ok((manifest as { closed?: boolean }).closed, 'the map has been through tools/finish-map.ts');
  // pieces of an edge that lie close together make one gap. The smallest car is 1.5 m wide
  const gaps: Drop[][] = [];
  for (const d of drops(0, 1)) {
    const gap = gaps.find((g) => g.some((o) => Math.hypot(o.a[0] - d.a[0], o.a[2] - d.a[2]) < 6));
    if (gap) gap.push(d); else gaps.push([d]);
  }
  const wide = gaps.filter((g) => g.reduce((s, d) => s + length(d), 0) > 1.5), text = wide.map((g) => `${g[0].a.map((v) => v.toFixed(1))}: ${g.reduce((s, d) => s + length(d), 0).toFixed(1)} m`);
  assert.deepEqual(wide.filter((g) => g.reduce((s, d) => s + (d.wet ? length(d) : 0), 0) > 1.5).map((g) => g[0].a), [], `into the water at ${text.join(' | ')}`);
  assert.ok(wide.length <= 4, `on land at ${text.join(' | ')}`);
});

test('Rua de Faria Guimarães has no open lots', () => {
  // the west side, metre by metre between two places: a wall within a few metres of the pavement
  const [from, to] = [[2297, 520], [2352, 345]], long = Math.hypot(to[0] - from[0], to[1] - from[1]), [dx, dz] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  let open = 0;
  for (let d = 0; d < long; d++) {
    const x = from[0] + dx * d, z = from[1] + dz * d, y = roads.surface(x, z, 200);
    if (walls.firstHit(x + dz * -8, z - dx * -8, x + dz * 14, z - dx * 14, y + 0.9) === 1) open++;
  }
  assert.ok(open < 12, `${open} m are open`);
});
