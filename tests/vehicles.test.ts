// The player's cars and vans: the size the physics believe in, no holes, and what the workshop changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { CarModel } from '../src/car/model.ts';
import { body, DESIGNS, tuned, wheel } from '../src/car/shapes.ts';
import type { Shell } from '../src/car/shell.ts';
import { IDS, ratings, VEHICLES, type VehicleId } from '../src/car/vehicles.ts';

const points = (s: Shell) => [...s.parts.values()].flat();
const RAYS = Number(process.env.RAYS ?? 4000);
const everything = { tyres: 2, engine: 2, rack: 1 };

/** All triangles of the car that can be seen, wheels included. */
function triangles(id: VehicleId, engine: number, alloy: boolean) {
  const d = DESIGNS[id], at = d.wheel, out = [...points(body(d)), ...points(tuned(d, engine))], w = points(wheel(d, alloy));
  for (const side of [-1, 1]) for (const z of [-at.z, at.z]) for (let i = 0; i < w.length; i += 9) {
    // a mirrored triangle has to go around the other way
    for (const k of side > 0 ? [0, 3, 6] : [0, 6, 3]) out.push(side * (w[i + k] + at.x), w[i + k + 1] + at.radius, w[i + k + 2] + z);
  }
  return new Float64Array(out);
}

test('only the flat part of the roof can have a pattern, and it is one piece from side to side', () => {
  for (const id of IDS) {
    const { parts } = body(DESIGNS[id]), roof = parts.get('roof')!;
    let size = 0, low = Infinity, wide = 0;
    for (let i = 0; i < roof.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = roof.slice(i, i + 9), ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, long = Math.hypot(nx, ny, nz);
      if (long < 1e-9) continue;
      assert.ok(ny / long > 0.8, `${id}: it looks up`);
      size += ny / 2; low = Math.min(low, ay, by, cy); wide = Math.max(wide, ax, bx, cx);
    }
    console.log(`${id}: ${size.toFixed(1)} m² of roof, from ${low.toFixed(2)} m up, ${(2 * wide).toFixed(2)} m wide`);
    assert.ok(size > 1.2 && low > VEHICLES[id].roof - 0.16 && low > Math.max(...DESIGNS[id].windows.flat().map((p) => p[1])) - 0.02, id);
  }
});

/** What a ray meets first: true for the outside of a surface, false for its back, null for nothing. */
function meets(t: Float64Array, o: number[], d: number[]) {
  let best = Infinity, front: boolean | null = null;
  for (let i = 0; i < t.length; i += 9) {
    const ax = t[i], ay = t[i + 1], az = t[i + 2], ux = t[i + 3] - ax, uy = t[i + 4] - ay, uz = t[i + 5] - az, vx = t[i + 6] - ax, vy = t[i + 7] - ay, vz = t[i + 8] - az;
    const px = d[1] * vz - d[2] * vy, py = d[2] * vx - d[0] * vz, pz = d[0] * vy - d[1] * vx, det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-12) continue;
    const sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, a = (sx * px + sy * py + sz * pz) / det;
    if (a < 0 || a > 1) continue;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, b = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (b < 0 || a + b > 1) continue;
    const far = (vx * qx + vy * qy + vz * qz) / det;
    if (far > 0 && far < best) { best = far; front = det > 0; }
  }
  return front;
}

test('each one is as big as the physics believe', () => {
  for (const id of IDS) {
    const p = points(body(DESIGNS[id])), { body: [wide, long], roof, circles, radius, wheelbase } = VEHICLES[id], belt = DESIGNS[id].mirror[1] - 0.08;
    assert.ok(p.every(Number.isFinite), id);
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < p.length; i += 3) {
      if (p[i + 1] < belt) x = Math.max(x, Math.abs(p[i])); // below the mirrors
      if (Math.abs(p[i]) > 0.3) y = Math.max(y, p[i + 1]); // without the aerial
      z = Math.max(z, Math.abs(p[i + 2]));
    }
    assert.ok(Math.abs(x - wide) < 0.05, `${id}, half the width: ${x}`);
    assert.ok(Math.abs(z - long) < 0.07, `${id}, half the length: ${z}`);
    assert.ok(Math.abs(y - roof) < 0.06, `${id}, the height: ${y}`);
    assert.ok(Math.abs(Math.max(...circles) + radius - long) < 0.08 && Math.abs(radius - wide) < 0.01, `${id}: the circles fill the body`);
    for (const [i, c] of circles.entries()) if (i) assert.ok(c - circles[i - 1] < 1.5 * radius, `${id}: no gap between the circles`);
    assert.ok(Math.abs(2 * DESIGNS[id].wheel.z - wheelbase) < 0.01, `${id}: the wheels are where the steering expects them`);
  }
});

test('nobody can look inside through a hole', () => {
  for (const id of IDS) for (const [engine, alloy] of [[0, false], [2, true]] as const) {
    const t = triangles(id, engine, alloy), bad: string[] = [], { body: [wide, long], roof } = VEHICLES[id];
    let seen = 0;
    for (let i = 0; i < RAYS; i++) {
      // from all around, level with the bumpers up to steeply from above, towards places all over it
      const turn = i * 2.39996, up = 0.02 + 1.3 * ((i * 0.618034) % 1), d = [-Math.cos(turn) * Math.cos(up), -Math.sin(up), -Math.sin(turn) * Math.cos(up)];
      const at = [(((i * 0.7548777) % 1) * 2 - 1) * wide, 0.25 + ((i * 0.5698403) % 1) * (roof - 0.34), (((i * 0.3819660) % 1) * 2 - 1) * (long - 0.05)];
      const hit = meets(t, at.map((v, k) => v - d[k] * 6), d);
      if (hit !== null) seen++;
      if (hit === false) bad.push(at.map((v) => v.toFixed(5)).join(' ') + ' from ' + d.map((v) => (-v).toFixed(5)).join(' '));
    }
    assert.ok(seen > RAYS * 0.8, `only ${seen} rays met it`);
    assert.deepEqual(bad.slice(0, 12), [], `${id}: ${bad.length} of ${seen}`);
  }
});

test('the workshop changes the look of all of them', () => {
  const m = new CarModel(), shown = (o: Object3D): Mesh[] => (o.visible ? [...(o instanceof Mesh ? [o] : []), ...o.children.flatMap(shown)] : []);
  const top = () => { m.root.updateMatrixWorld(true); const b = new Box3(), v = new Vector3(); for (const k of shown(m.root)) { const p = k.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) b.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(k.matrixWorld)); } return b; };
  const faces = () => shown(m.root).reduce((n, k) => n + (k.geometry.index?.count ?? k.geometry.getAttribute('position').count) / 3, 0);
  for (const id of IDS) {
    const { roof, inside } = VEHICLES[id], rack = roof + 0.17;
    m.change(id); m.fit({});
    m.carry(inside + 1);
    const plain = top(), bare = shown(m.root).length;
    assert.ok(Math.abs(plain.min.y) < 0.01, `${id}: the wheels stand on the road: ${plain.min.y}`);
    assert.ok(plain.max.y < roof + 0.36, `${id}: no packages on the roof without a rack: ${plain.max.y}`);
    m.fit(everything);
    m.carry(inside + 3);
    assert.ok(top().max.y > rack + 0.24, `${id}: packages on the rack: ${top().max.y}`);
    assert.ok(shown(m.root).length > bare);
    assert.ok(shown(m.root).length < 48 && faces() < 5400, `${id}: ${shown(m.root).length} pieces, ${faces()} triangles`);
    m.carry(inside);
    const count = shown(m.root).length;
    m.carry(0);
    assert.equal(shown(m.root).length, count, `${id}: what fits inside does not travel on the roof`);
    // bought and sold again many times, it stays the same
    for (let i = 0; i < 3; i++) { m.change('city'); m.change(id); m.fit({}); m.fit(everything); m.carry(0); }
    assert.equal(shown(m.root).length, count);
  }
});

test('they differ where a driver feels it', () => {
  const marks = IDS.map((id) => Object.values(ratings(VEHICLES[id])).join(' '));
  assert.ok(marks.every((m) => m.split(' ').every((n) => +n >= 1 && +n <= 5)), marks.join(', '));
  assert.equal(new Set(marks).size, IDS.length, marks.join(', '));
  assert.deepEqual(IDS.filter((id) => !VEHICLES[id].price), ['city', 'hatch']);
});

test('at low quality only the soft patch is under the car', () => {
  const m = new CarModel(), casting = () => { let n = 0; m.root.traverse((o) => { if (o.castShadow) n++; }); return n; };
  assert.ok(casting() > 0);
  m.setLowDetail(true);
  m.change('van');
  m.fit(everything);
  assert.equal(casting(), 0);
  m.setLowDetail(false);
  assert.ok(casting() > 0);
});
