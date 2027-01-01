// What the player's car leaves behind: tracks and spray in the rain, dust on soft ground. And trees that step aside.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Scene, type BufferAttribute, type Mesh } from 'three';
import { Wake, type Mover } from '../src/car/wake.ts';
import { asideOf, groves } from '../src/city/trees.ts';
import { shapeOf } from '../src/city/treeForms.ts';
import { UNIT } from '../src/city/tileFormat.ts';
import { seeded } from '../src/game/shift.ts';
import { edges, ground, kinds, nodes, roads, terrain, tiles } from './city.ts';

const GRASS = new Color(0x7f9a4f);
/** A car that drives north on a flat plane. soft: what the ground is there. */
function drive(soft: Color | null, seconds: number, speed: number, rain: number, change?: (car: Mover, t: number) => void) {
  const scene = new Scene(), wake = new Wake(scene, { surface: () => 0, soft: () => soft }), car: Mover = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: -speed, jumping: false, sliding: false, id: 'hatch' };
  let most = 0;
  for (let t = 0; t < seconds; t += 1 / 60) { car.z -= speed / 60; change?.(car, t); wake.draw(1 / 60, car, rain); most = Math.max(most, wake.puffs.length); }
  const mark = (scene.children[0] as Mesh).geometry.getAttribute('mark') as BufferAttribute, place = (scene.children[0] as Mesh).geometry.getAttribute('position');
  const pieces: { long: number; clear: number; mud: number }[] = [];
  for (let i = 0; i < mark.count; i += 4) if (mark.getZ(i)) pieces.push({ long: Math.hypot(place.getX(i) - place.getX(i + 2), place.getZ(i) - place.getZ(i + 2)), clear: mark.getZ(i), mud: mark.getW(i) });
  return { most, pieces, wake };
}

test('dust comes up on soft, dry ground, and only when the car is moving', () => {
  const grass = drive(GRASS, 3, 12, 0), road = drive(null, 3, 12, 0), slow = drive(GRASS, 3, 1.5, 0);
  console.log(`on grass up to ${grass.most} clouds at once, on a road ${road.most}, at a walking pace ${slow.most}`);
  assert.ok(grass.most > 30 && grass.most <= 260);
  assert.equal(road.most + slow.most, 0);
  assert.equal(grass.pieces.length + road.pieces.length, 0, 'no wet tracks');
  grass.wake.draw(5, { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, jumping: false, sliding: false, id: 'hatch' }, 0);
  assert.equal(grass.wake.puffs.length, 0, 'it settles');
});

test('in the rain there are tracks behind both wheels, with mud on soft ground', () => {
  const road = drive(null, 3, 14, 1), grass = drive(GRASS, 3, 14, 1), metres = road.pieces.reduce((s, p) => s + p.long, 0);
  console.log(`${metres.toFixed(0)} m of tracks after ${3 * 14} m, pieces up to ${Math.max(...road.pieces.map((p) => p.long)).toFixed(2)} m long, and up to ${road.most} drops`);
  assert.ok(metres > 2 * 3 * 14 * 0.9 && metres < 2 * 3 * 14 * 1.02);
  assert.ok(road.most > 10 && road.pieces.every((p) => p.mud === 0));
  assert.ok(grass.pieces.filter((p) => p.mud === 1).length > grass.pieces.length * 0.9);
});

test('a track ends where the car jumps or is put somewhere else, and goes on for a bit under a roof', () => {
  const far = drive(null, 2, 14, 1, (c, t) => { if (Math.abs(t - 1) < 1 / 120) c.x += 50; });
  assert.ok(far.pieces.every((p) => p.long < 2), 'no line across the city');
  const jump = drive(null, 2, 14, 1, (c, t) => { c.jumping = t > 0.8 && t < 1.3; }), metres = jump.pieces.reduce((s, p) => s + p.long, 0);
  assert.ok(metres < 2 * 1.55 * 14 && jump.pieces.every((p) => p.long < 2), `${metres} m`);
  const scene = new Scene(), wake = new Wake(scene, { surface: () => 0, soft: () => null }), car: Mover = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: -14, jumping: false, sliding: false, id: 'hatch' };
  const mark = (scene.children[0] as Mesh).geometry.getAttribute('mark') as BufferAttribute, clear = () => Math.min(...Array.from({ length: 256 }, (_, i) => mark.getZ(i * 4)).filter(Boolean));
  for (let t = 0; t < 60; t++) { car.z -= 14 / 60; wake.draw(1 / 60, car, 1); }
  assert.equal(clear(), 1);
  for (let t = 0; t < 240; t++) { car.z -= 14 / 60; wake.draw(1 / 60, car, 0); }
  assert.ok(clear() < 0.1, 'the wheels are dry again');
});

test('the ground knows where it is soft', () => {
  const soft = { road: 0, roads: 0, tunnel: 0, tunnels: 0 };
  for (let e = 0; e < kinds.length; e += 41) {
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, x = (nodes[a] + nodes[b]) / 2, z = (nodes[a + 1] + nodes[b + 1]) / 2, p = roads.nearest(x, z, 2, true);
    if (!p || p.edge !== e) continue;
    const y = ground.surface(x, z, p.y + 1), on = !!ground.soft(x, z, y);
    if (roads.covered[e]) { soft.tunnels++; soft.tunnel += +on; } else { soft.roads++; soft.road += +on; }
  }
  const park = Array.from({ length: 400 }, (_, i) => [-3496 + (i % 20) * 9, -597 + Math.floor(i / 20) * 9]).filter(([x, z]) => ground.soft(x, z, terrain.at(x, z))).length;
  console.log(`soft: ${soft.road} of ${soft.roads} places on roads, ${soft.tunnel} of ${soft.tunnels} in tunnels, ${park} of 400 in the city park`);
  assert.ok(soft.roads > 1000 && soft.road <= soft.roads * 0.01 && soft.tunnels > 5 && soft.tunnel === 0);
  assert.ok(park > 250);
});

test('no tree between the camera and the car is drawn, and trees beside it stay', () => {
  const random = seeded(5), codes = tiles.flatMap(([, , t]) => Array.from({ length: t.trees.length / 4 }, (_, i) => t.trees[i * 4 + 3])).filter((_, i) => i % 97 === 0);
  const eyes = [[6.5, 2.6], [15, 5.6], [12, 37]], between = [0, 0, 0], left = [0, 0, 0], beside = [0, 0, 0];
  for (let i = 0; i < 60000; i++) {
    const k = i % 3, [back, up] = eyes[k], { form, trunk, radius, height } = shapeOf(codes[Math.floor(random() * codes.length)]), root: [number, number, number] = [(random() - 0.5) * 24, 0, random() * (back + 4)];
    const tree = { trunk, radius, height, lobes: form.lobes, thick: 0.07 + 0.022 * (trunk + height) }, much = asideOf([0, up, back], [0, 0.85, 0], root, tree);
    // lines from the camera to the corners of the car
    let hit = false;
    for (const x of [-0.8, 0.8]) for (const y of [0.3, 1.4]) for (const z of [-1.9, 1.9]) for (let t = 0; t < 0.9 && !hit; t += 0.02) {
      const q = [x * t, up + (y - up) * t, back + (z - back) * t], a = Math.hypot(q[0] - root[0], q[2] - root[2]);
      hit = Math.hypot(a / radius, (q[1] - trunk - 0.46 * height) / (height * 0.54)) < 0.95 || (a < tree.thick && q[1] < trunk);
    }
    if (hit) { between[k]++; if (much > 0) left[k]++; } else if (Math.abs(root[0]) > radius * 1.3 + 4 && much < 1) beside[k]++;
  }
  console.log(`trees in the way from ${eyes.map(([b, u], k) => `${b} m behind and ${u} m up: ${between[k]}, still drawn ${left[k]}, gone beside it ${beside[k]}`).join('; from ')}`);
  for (const k of [0, 1, 2]) { assert.ok(between[k] > 300); assert.equal(left[k], 0); assert.equal(beside[k], 0); }
});

test('trees cast their shadow all the same', () => {
  const [grove] = groves(Int16Array.from([0, 0, 0, 0]), 0, 0, 500), shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '' };
  (grove.full.customDepthMaterial!.onBeforeCompile as (s: object) => void)(shader);
  assert.ok(!shader.vertexShader.includes('watched') && !shader.vertexShader.includes('#include <aside>') && UNIT > 0);
});
