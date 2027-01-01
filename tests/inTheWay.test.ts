// Nothing may hide the player's car from the camera: not even a bus that stops right behind it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrontSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { CameraRig, type View } from '../src/camera.ts';
import { IDS, VEHICLES, type VehicleId } from '../src/car/vehicles.ts';
import { shapes } from '../src/traffic/cars.ts';
import { between, InTheWay, TALL } from '../src/traffic/inTheWay.ts';
import { BUS, KINDS, OLD } from '../src/traffic/kinds.ts';

const NAMES = [...KINDS.map((k) => k.name), 'front of the metro', 'middle of the metro', 'back of the metro', 'old tram'];
const meshes = shapes().slice(0, TALL.length).map((g) => new Mesh(g, new MeshBasicMaterial({ side: FrontSide })));
const size = meshes.map((m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!; });
const long = (kind: number) => KINDS[kind]?.long ?? size[kind].max.z, wide = (kind: number) => KINDS[kind]?.wide ?? 1.33;
/** One that points north, like the player at (0, 0). */
const at = (kind: number, x: number, z: number, more = {}) => ({ kind, x, y: 0, z, yaw: 0, vx: 0, vz: 0, slope: 0, long: long(kind), wide: wide(kind), ...more });

const open = { firstHit: () => 1 } as never, flat = { surface: () => 0, drawn: () => 0 } as never;
/** Where the camera is behind a car that drives north on a wide, flat road. */
function eye(id: VehicleId, view: View, look = 0) {
  const cam = new PerspectiveCamera(), rig = new CameraRig(cam);
  rig.seat = VEHICLES[id].view; rig.view = view; rig.snap(0);
  for (let i = 0; i < 90; i++) rig.update(1 / 30, 0, 0, 0, 0, 0, 0, look, open, flat);
  return cam.position.clone();
}
const target = (id: VehicleId) => new Vector3(0, VEHICLES[id].roof * 0.6, 0);

/** Which part of the back and the roof of the player's car something hides, from 0 to 1. */
const ray = new Raycaster();
function hidden(id: VehicleId, from: Vector3, c: ReturnType<typeof at>) {
  const { body: [w, l], roof } = VEHICLES[id], m = meshes[c.kind];
  m.position.set(c.x, c.y, c.z); m.rotation.y = c.yaw; m.updateMatrixWorld();
  let n = 0, no = 0;
  for (const x of [-0.7, 0, 0.7]) for (const [y, z] of [[0.35, l], [0.6, l], [0.85, l * 0.9], [1, l * 0.6], [1, 0]]) {
    const p = new Vector3(x * w, y * roof, z), d = p.clone().sub(from);
    ray.set(from, d.clone().normalize()); ray.far = d.length() - 0.05; ray.near = 0.25;
    n++; if (ray.intersectObject(m).length) no++;
  }
  return no / n;
}

test('the sizes are those of the shapes that are drawn', () => {
  for (const [kind, { high, ahead }] of TALL.entries()) {
    const p = meshes[kind].geometry.getAttribute('position');
    assert.ok(high <= size[kind].max.y + 0.01 && high > size[kind].max.y - 0.45, `${NAMES[kind]}: ${size[kind].max.y.toFixed(2)} m high`);
    let bonnet = 0;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < -ahead - 0.15) bonnet = Math.max(bonnet, p.getY(i));
    assert.ok(bonnet < high * 0.85, `${NAMES[kind]}: ${bonnet.toFixed(2)} m high in front of that`);
  }
});

/** With the camera inside or in the roof, its frame and its lamps are all over the picture, even where they do not hide the car. */
const inside = (c: ReturnType<typeof at>, p: Vector3) => between(c, p, p, 0.3);

test('whatever stands around the player, the car can be seen', () => {
  const worst = NAMES.map(() => 0), least = NAMES.map(() => 1), gone = NAMES.map(() => 0);
  for (const id of IDS) for (const view of ['chase', 'far', 'high'] as const) for (const look of view === 'high' ? [0] : [0, 0.5]) {
    const from = eye(id, view, look), car = target(id);
    for (const kind of NAMES.keys()) for (const side of [0, 0.8, 3]) for (const gap of [0.4, 1, 1.8, 3, 5, 8]) for (const ahead of [false, true]) {
      const c = at(kind, side, (VEHICLES[id].body[1] + gap + long(kind)) * (ahead ? -1 : 1)), much = hidden(id, from, c);
      if (between(c, car, from)) { gone[kind]++; if (!inside(c, from)) least[kind] = Math.min(least[kind], much); } else worst[kind] = Math.max(worst[kind], much);
    }
  }
  console.log(NAMES.map((n, i) => `${n}: not drawn ${gone[i]} times${gone[i] ? `, when it hid at least ${(least[i] * 100).toFixed(0)}%` : ''}; otherwise it hides at most ${(worst[i] * 100).toFixed(0)}%`).join('\n'));
  assert.ok(gone[BUS] > 20 && gone[OLD] > 20);
  for (const [i, n] of NAMES.entries()) { assert.ok(worst[i] <= 0.6, `${n} hides ${worst[i]}`); assert.ok(!gone[i] || least[i] >= 0.12, `${n} is gone, but only hid ${least[i]}`); }
});

test('a bus behind the car goes, and one beside it, ahead of it or further back stays', () => {
  const car = target('hatch'), from = eye('hatch', 'chase'), look = (c: ReturnType<typeof at>) => between(c, car, from);
  assert.ok(look(at(BUS, 0, 1.95 + 1.8 + 5.6)));
  assert.ok(look(at(BUS, 0, 1.95 + 1.8 + 5.6, { yaw: Math.PI })), 'whichever way it points');
  assert.ok(look(at(BUS, 0, 1.95 + 1.8 + 5.6, { slope: 0.08, y: -0.75 })), 'on a hill');
  assert.ok(!look(at(BUS, 0, -1.95 - 1.8 - 5.6)), 'ahead');
  assert.ok(!look(at(BUS, 3.2, 2)), 'beside');
  assert.ok(!look(at(BUS, 0, 14)), 'behind the camera');
  for (const kind of [0, 1, 3]) assert.ok(!look(at(kind, 0, 1.95 + 1.8 + long(kind))), 'the camera looks over a car');
});

test('it does not flicker, and nothing goes when nobody looks', () => {
  const car = target('hatch'), from = eye('hatch', 'far'), way = new InTheWay(), bus = at(BUS, 0, 30);
  const picture = (z: number, seen: typeof car | null = car) => { way.look(from, seen); bus.z = z; return way.hides(bus); };
  // comes closer, stops, and rolls to and fro a little
  let z = 30;
  while (!picture(z)) z -= 0.05;
  assert.ok(z > 1.95 + 5.6 + 1.8, `gone at ${z.toFixed(2)} m`);
  for (let i = 0; i < 60; i++) assert.ok(picture(z + Math.sin(i) * 0.2), 'stays away');
  assert.equal(picture(z + 3), false, 'the player has left');
  assert.equal(picture(z + 0.2), false);
  assert.equal(picture(z - 1), true);
  assert.equal(picture(z - 1, null), false, 'from behind the windscreen, and on the title screen');
});
