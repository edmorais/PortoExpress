// How people walk and run: a foot on the ground stays where it is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANKLE, HEEL, HIP, KNEE, onward, pose, TOE, twoSteps } from '../src/people/gait.ts';

/** Turns a point around a joint, as the graphics card does in figures.ts: [height, how far back]. */
const swung = ([y, z]: number[], joint: number, a: number) => [joint + (y - joint) * Math.cos(a) - z * Math.sin(a), z * Math.cos(a) + (y - joint) * Math.sin(a)];
/** The tip and the heel of a shoe: how high, and how far behind the hips. */
const shoe = (legs: ArrayLike<number>, leg: number) => [TOE, HEEL].map((z) => {
  const [thigh, knee, foot] = [legs[leg * 4], legs[leg * 4 + 1], legs[leg * 4 + 2]], [y, back] = swung(swung(swung([0, z], ANKLE, foot), KNEE, -knee), HIP, thigh);
  return { y: y + legs[3], z: back };
});

test('feet on the ground do not slide, float or sink', () => {
  for (const speed of [-0.7, 0.2, 0.5, 0.8, 1.05, 1.3, 1.55, 2, 2.4, 3, 4.5, 6.8]) for (const size of [0.7, 1, 1.15]) {
    const legs = new Float32Array(8), dt = 1 / 240;
    let stride = 0, at = 0, slid = 0, low = 0, air = 0, frames = 0, jump = 0, before: { y: number; z: number }[][] = [];
    for (let t = 0; t < 6; t += dt) {
      stride = onward(stride, speed, size, dt); at -= speed * dt;
      pose(stride, speed / size, legs);
      const feet = [0, 1].map((leg) => shoe(legs, leg).map((p) => ({ y: p.y * size, z: at + p.z * size }))), all = feet.flat();
      let most = 0;
      for (const [i, foot] of feet.entries()) for (const [k, p] of foot.entries()) {
        const was = before[i]?.[k];
        if (!was) continue;
        jump = Math.max(jump, Math.hypot(p.z - was.z, p.y - was.y) / dt);
        if (p.y < 0.0015 && was.y < 0.0015) most = Math.max(most, Math.abs(p.z - was.z));
      }
      slid += most; low = Math.min(low, ...all.map((p) => p.y)); frames++;
      if (Math.min(...all.map((p) => p.y)) > 0.02) air++;
      before = feet;
    }
    const what = `${speed} m/s, size ${size}`;
    assert.ok(slid < 0.03 * Math.abs(at), `${what}: slides ${(slid / Math.abs(at) * 100).toFixed(1)}% of the way`);
    assert.ok(low > -0.006, `${what}: sinks ${(-low * 100).toFixed(1)} cm`);
    if (Math.abs(speed / size) < 1.9) assert.equal(air, 0, `${what}: floats for ${air} of ${frames} pictures`);
    assert.ok(jump < 4 * Math.abs(speed) + 3, `${what}: a foot jumps at ${jump.toFixed(1)} m/s`);
  }
});

test('people stand straight when they stop, and take normal steps when they walk', () => {
  const legs = new Float32Array(8).fill(1);
  pose(0.3, 0, legs);
  assert.deepEqual([...legs], [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(onward(0.3, 0, 1, 0.1), 0.3);
  pose(0.3, 0.03, legs);
  assert.ok(legs.every((a) => Math.abs(a) < 0.3), `almost still: ${[...legs].map((a) => a.toFixed(2))}`);
  for (const [v, least, most] of [[1.05, 1.6, 2.2], [1.3, 1.8, 2.3], [6, 3, 4]]) { const steps = (2 * v) / twoSteps(v); assert.ok(steps > least && steps < most, `${v} m/s: ${steps.toFixed(2)} steps per second`); }
});
