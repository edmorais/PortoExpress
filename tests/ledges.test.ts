// Looks along every street of the city for ledges: places where the road climbs or falls as steeply as a bank within a few metres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ground, limit, manifest, roads } from './city.ts';

/** Metres: no street climbs or falls more than STEP within ALONG. That is a slope of 30%: a few old streets really are that steep. */
const STEP = 0.46, ALONG = 1.5, EVERY = 0.5;

test('no street has a ledge that a car bumps into or jumps from', () => {
  const { nodes: n, edges, kinds } = roads, found: { x: number; z: number; step: number; kind: string }[] = [], back = ALONG / EVERY;
  let metres = 0;
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, kind = manifest.classes[kinds[e]];
    if (!roads.connected(e) || kind === 'service') continue;
    const x0 = n[a], z0 = n[a + 1], long = Math.hypot(n[b] - x0, n[b + 1] - z0), dx = (n[b] - x0) / long, dz = (n[b + 1] - z0) / long;
    if (long < 1 || !limit.inside(x0, z0) || !limit.inside(n[b], n[b + 1])) continue;
    metres += long;
    const level = roads.nearest(x0 + dx * 0.3, z0 + dz * 0.3, 3, true)?.y ?? 0;
    for (const side of [-1.5, 1.5]) {
      const heights: number[] = [];
      for (let d = 0, y = level + 0.3; d <= long; d += EVERY) {
        y = ground.surface(x0 + dx * d - dz * side, z0 + dz * d + dx * side, y + 0.5);
        heights.push(y);
        const i = heights.length - 1, step = Math.abs(y - heights[i - back]);
        if (step > STEP) found.push({ x: x0 + dx * d, z: z0 + dz * d, step, kind });
      }
    }
  }
  const places = found.sort((p, q) => q.step - p.step).filter((p, i) => !found.slice(0, i).some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 12));
  console.log(`${Math.round(metres / 1000)} km of street, ${places.length} ledges`);
  assert.ok(metres > 900_000);
  assert.deepEqual(places.map((p) => `${p.x.toFixed(0)},${p.z.toFixed(0)} (${p.kind}): ${p.step.toFixed(2)} m`), []);
});
