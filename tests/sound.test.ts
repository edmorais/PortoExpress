import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Lanes } from '../src/traffic/lanes.ts';
import { easyRpm, Gearbox, IDLE, REDLINE } from '../src/sound/gearbox.ts';
import { BANDS, RECIPES, type SoundName } from '../src/sound/recipes.ts';
import { Ambience } from '../src/sound/surroundings.ts';
import { limit, roads, walls, water } from './city.ts';

const DT = 1 / 60;

test('the gears change up and down once each, and never hunt', () => {
  for (const throttle of [0.35, 0.7, 1]) {
    const g = new Gearbox(), gears: number[] = [];
    let v = 0, lowest = Infinity;
    const run = (seconds: number, pedal: number, brake: number, pull: (v: number) => number) => {
      for (let t = 0; t < seconds; t += DT) {
        v = Math.max(0, v + pull(v) * DT);
        g.update(DT, v, pedal, brake);
        if (gears.at(-1) !== g.gear) gears.push(g.gear);
        assert.ok(g.rpm >= IDLE - 1 && g.rpm <= REDLINE + 1, `${g.rpm} rpm at ${v} m/s`);
        if (v > 8) lowest = Math.min(lowest, g.rpm);
      }
    };
    run(25, throttle, 0, (v) => 5 * throttle * (1 - v / 40));
    assert.deepEqual(gears, [0, 1, 2, 3, 4], `throttle ${throttle}`);
    run(6, 0, 1, () => -9);
    assert.equal(v, 0);
    assert.equal(g.gear, 0);
    assert.ok(g.changes <= 8, `${g.changes} changes`);
    assert.ok(lowest > 1000, `only ${lowest} rpm on the move`);
    // a steady speed, with the foot going up and down a little
    v = 14; g.reset();
    for (let t = 0; t < 4; t += DT) g.update(DT, v, 0.4, 0);
    const before = g.changes;
    for (let t = 0; t < 20; t += DT) g.update(DT, v + Math.sin(t) * 0.7, 0.35 + 0.25 * Math.sin(t * 2.3), 0);
    assert.ok(g.changes - before <= 1, `${g.changes - before} changes at a steady speed`);
  }
  for (let v = 0; v < 45; v += 0.5) { const r = easyRpm(v); assert.ok(r >= IDLE && r < 5600, `${r} rpm at ${v} m/s`); }
});

test('every sound is clean: no clicks, no distortion, equally loud loops', () => {
  const single = new Set<string>(['rooster', 'cluck', 'squelch', 'jangle', 'step0', 'step1', 'step2', 'man0', 'man1', 'man2', 'man3', 'woman0', 'woman1', 'woman2', 'woman3', 'thud', 'bump', 'crash', 'clang', 'clatter', 'gull0', 'gull1', 'gull2', 'bird0', 'bird1', 'bird2', 'bird3', 'bell', 'foghorn', 'start', 'collected', 'delivered', 'ruined', 'late', 'hurry', 'over']);
  for (const name of Object.keys(RECIPES) as SoundName[]) {
    for (const s of RECIPES[name]().channels) {
      let power = 0, top = 0, sum = 0, step = 0;
      s.forEach((v, i) => { power += v * v; sum += v; top = Math.max(top, Math.abs(v)); if (i) step = Math.max(step, Math.abs(v - s[i - 1])); });
      const rms = Math.sqrt(power / s.length);
      assert.ok(rms > 0.02 && Number.isFinite(rms), `${name} is silent or broken`);
      assert.ok(Math.abs(sum / s.length) < 0.05, `${name} is off centre`);
      if (single.has(name)) {
        assert.ok(top <= 0.91, `${name} peaks at ${top}`);
        assert.ok(Math.abs(s[0]) < 0.12 && Math.abs(s[s.length - 1]) < 0.01, `${name} starts or ends with a click`);
      } else {
        assert.ok(top < 1.6, `${name} peaks at ${top}`);
        assert.ok(Math.abs(s[0] - s[s.length - 1]) <= step * 1.01, `${name} clicks where it starts again`);
      }
    }
  }
});

test('the engine sounds at the pitch of its revolutions', () => {
  // four cylinders in two turns: two beats a turn, so the sound repeats after two turns at most
  BANDS.forEach((rpm, i) => {
    for (const name of [`pull${i}`, `roll${i}`] as SoundName[]) {
      const { rate, channels: [s] } = RECIPES[name](), like = (seconds: number) => { const d = Math.round(seconds * rate); let a = 0, b = 0; s.forEach((v, k) => { a += v * s[(k + d) % s.length]; b += v * v; }); return a / b; };
      assert.ok(like(60 / rpm) > 0.4, `${name}: ${like(60 / rpm)}`);
      assert.ok(like(60 / rpm) > like(45 / rpm) + 0.3, `${name} beats at another pitch`);
    }
  });
});

test('the places sound as they should', () => {
  const ambience = new Ambience(roads, water, () => 0), at = (x: number, z: number) => { const p = roads.nearest(x, z, 300, true)!; return { ...ambience.update(p.x, p.z, p.y) }; };
  const castle = at(-4527, -653), quay = at(2455, 2360), centre = at(2119, 1581);
  assert.ok(castle.sea > 0.1 && !castle.river, 'the sea at the Castelo do Queijo');
  assert.ok(quay.river > 0.3 && !quay.sea, 'the river at the Avenida Gustavo Eiffel');
  assert.ok(!centre.sea && !centre.river && centre.town > 0.4 && !centre.tunnel, 'the city at the Aliados');
});

test('nowhere does a car in its lane sound as if it had left the road', () => {
  const lanes = new Lanes(roads, limit, walls), ambience = new Ambience(roads, water, () => 0);
  let rough = 0, all = 0, dark = 0, hidden = 0;
  for (let e = 0; e < roads.kinds.length; e += 7) {
    if (!roads.connected(e)) continue;
    const a = roads.edges[e * 2], b = roads.edges[e * 2 + 1], { nodes } = roads, dx = nodes[b * 3] - nodes[a * 3], dz = nodes[b * 3 + 1] - nodes[a * 3 + 1], l = Math.hypot(dx, dz);
    if (l < 1) continue;
    const run = e * 2 + (roads.allows(e, a) ? 0 : 1), side = lanes.offset(run, lanes.lanes(run) - 1) * (run & 1 ? -1 : 1), x = (nodes[a * 3] + nodes[b * 3]) / 2 - (dz / l) * side, z = (nodes[a * 3 + 1] + nodes[b * 3 + 1]) / 2 + (dx / l) * side, s = ambience.update(x, z, (roads.y[a] + roads.y[b]) / 2);
    all++;
    if (s.rough > 0.3) rough++;
    if (roads.covered[e]) { hidden++; if (s.tunnel) dark++; }
  }
  assert.ok(rough / all < 0.002, `${rough} of ${all} places`);
  assert.ok(dark / hidden > 0.97, `the echo is missing in ${hidden - dark} of ${hidden} places in tunnels`);
});
