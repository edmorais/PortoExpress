// The tree that hides the player's car from the camera is not drawn, and all the others are.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BufferAttribute, BufferGeometry, FrontSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { CameraRig, type View } from '../src/camera.ts';
import { VEHICLES } from '../src/car/vehicles.ts';
import { UNIT } from '../src/city/tileFormat.ts';
import { groves, type Grove } from '../src/city/trees.ts';
import { MUCH, TreesInTheWay, type Seen } from '../src/city/treesInTheWay.ts';
import { seeded } from '../src/game/shift.ts';
import { ground, manifest, roads, terrain, tiles, walls } from './city.ts';

const VIEWS: View[] = ['chase', 'far', 'high'], { body, roof, view } = VEHICLES.hatch, size = manifest.tileSize;
const fract = (v: number) => v - Math.floor(v), mix = (a: number, b: number, k: number) => a + (b - a) * k, smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A tree as the graphics card shapes it: SHAPE in trees.ts. */
function drawn({ full, plants, origin }: Grove, i: number): Mesh {
  const g = full.geometry, [fx, fy, fz, fw] = [0, 1, 2, 3].map((k) => g.getAttribute('form').getComponent(i, k)), [lx, ly, lz, lw] = [0, 1, 2, 3].map((k) => g.getAttribute('look').getComponent(i, k));
  const from = g.getAttribute('position'), part = g.getAttribute('part'), [x, y, z, code] = plants.subarray(i * 4, i * 4 + 4), seed = fract(x * 0.0137 + z * 0.0271 + code * 0.00071), c = Math.cos(seed * 6.2832), s = Math.sin(seed * 6.2832), out = new Float32Array(from.count * 3);
  for (let v = 0; v < from.count; v++) {
    const own = [[12.9898, 91.7], [78.233, 47.3]].map(([a, b]) => fract(Math.sin(a * (v + 1) + seed * b) * 4375.85)), k = part.getX(v);
    let p = [from.getX(v) * fw, from.getY(v) * (fx + 0.3 * fz), from.getZ(v) * fw];
    if (k > 0.5) {
      const a = k * 2.6 + seed * 9, small = k > 1.5 ? (lz > 0 ? 0.5 + 0.22 * fract(seed * k * 5) : 0) : 1, at = k > 1.5 ? [Math.cos(a) * fy * 0.62 * lz, k > 2.5 ? 0.62 : 0.34, Math.sin(a) * fy * 0.62 * lz] : [0, 0.46, 0];
      const wide = [fy, fz * 0.54, fy * (0.86 + 0.28 * fract(seed * 7))], share = mix(lx, ly, smooth(-0.5, 0.5, from.getY(v))), q = [from.getX(v) * share, from.getY(v), from.getZ(v) * share].map((n) => n * (0.86 + 0.28 * own[0]));
      q[1] += (own[1] - 0.5) * 0.2;
      p = [q[0] * wide[0] * small + at[0], q[1] * wide[1] * small + fx + at[1] * fz, q[2] * wide[2] * small + at[2]];
    }
    p[0] += lw * p[1];
    out.set([origin[0] + x * UNIT + c * p[0] - s * p[2], y * UNIT + p[1], origin[1] + z * UNIT + s * p[0] + c * p[2]], v * 3);
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(out, 3)); shape.setIndex(g.index);
  return new Mesh(shape, new MeshBasicMaterial({ side: FrontSide }));
}
const ray = new Raycaster();
/** Which part of the back and the roof of the car these trees really hide, 0 to 1. */
function covered(eye: Vector3, car: Seen, trees: Mesh[]) {
  let n = 0, no = 0;
  for (const side of [-0.8, -0.4, 0, 0.4, 0.8]) for (const [up, back] of [[0.3, 1], [0.6, 1], [0.95, 0.7], [1, 0.2], [1, -0.4]]) {
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw), w = side * body[0], l = back * body[1], to = new Vector3(car.x + c * w + s * l, car.y + up * roof, car.z - s * w + c * l), way = to.clone().sub(eye);
    ray.set(eye, way.clone().normalize()); ray.far = way.length(); ray.near = 0.1;
    n++; if (trees.some((m) => ray.intersectObject(m).length)) no++;
  }
  return no / n;
}
const open = { firstHit: () => 1 } as never, flat = { surface: () => 0, drawn: () => 0 } as never;

test('a tree that hides the car is not drawn, and one that does not stays', () => {
  const random = seeded(5), codes = tiles.flatMap(([, , t]) => Array.from({ length: t.trees.length / 4 }, (_, i) => t.trees[i * 4 + 3])).filter((_, i) => i % 97 === 0), lines: string[] = [];
  for (const name of VIEWS) {
    const camera = new PerspectiveCamera(58, 1.7, 0.1, 3000), rig = new CameraRig(camera), car: Seen = { x: 0, y: 0, z: 0, yaw: 0, body, roof };
    rig.seat = view; rig.view = name; rig.snap(0);
    for (let i = 0; i < 90; i++) rig.update(1 / 30, 0, 0, 0, 0, 0, 0, 0, open, flat);
    let gone = 0, needless = 0, missed = 0, some = 0;
    for (let i = 0; i < 9000; i++) {
      const [grove] = groves(Int16Array.from([(random() - 0.5) * 14 / UNIT, 0, (random() * (camera.position.z + 3)) / UNIT, codes[Math.floor(random() * codes.length)]]), 0, 0, size), much = covered(camera.position, car, [drawn(grove, 0)]);
      new TreesInTheWay().look([grove], camera, car);
      if (much > 0) some++;
      // from inside a crown one sees through it, so that does not count
      const { root, trunk, height, radius, lean } = grove.stands(0), inside = Math.hypot(root[0] + lean[0] - camera.position.x, root[2] + lean[1] - camera.position.z) < radius * 1.3 && camera.position.y > trunk - 0.5 && camera.position.y < trunk + height;
      if (grove.hidden(0)) { gone++; if (much < 0.08 && !inside) needless++; } else if (much > 0.45) missed++;
    }
    lines.push(`${name}: ${some} of 9000 trees hide some of the car, ${gone} not drawn, ${needless} of them for no good reason, and ${missed} of the others hide nearly half of it`);
    assert.ok(gone > 100 && needless <= gone * 0.06 && missed <= gone * 0.01, lines.at(-1));
  }
  console.log(lines.join('\n'));
});

test('on real streets hardly any tree goes, the car can always be seen, and none comes back while one looks', () => {
  const made = new Map<string, Grove[]>(), lines: string[] = [], all = tiles.map(([ix, iz, t]) => ({ key: `${ix}_${iz}`, x: (ix + 0.5) * size, z: (iz + 0.5) * size, t }));
  const near = (x: number, z: number) => all.filter((t) => Math.abs(t.x - x) < size / 2 + 40 && Math.abs(t.z - z) < size / 2 + 40).flatMap((t) => { if (!made.has(t.key)) made.set(t.key, groves(t.t.trees, t.x, t.z, size)); return made.get(t.key)!; });
  const at = (lat: number, lon: number) => ({ x: (lon - manifest.origin[1]) * Math.cos((lat * Math.PI) / 180) * 111320, z: -(lat - manifest.origin[0]) * 111130 });
  /** A route along the right side of the road, as close to the kerb as a car can be. */
  const kerb = (points: [number, number][]) => points.slice(1).flatMap((b, k): [number, number][] => {
    const a = points[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, n = Math.ceil(l / 12);
    return Array.from({ length: n }, (_, i) => { const x = a[0] + dx * l * (i / n), z = a[1] + dz * l * (i / n); let off = 0; while (off < 9 && roads.onRoad(x - dz * (off + 1.2), z + dx * (off + 1.2), 0)) off += 0.5; return [x - dz * off, z + dx * off]; });
  });
  // Combatentes and Marquês, Boavista, Foz, and then across the grass of the city park
  const trips: [number, number][][] = [[at(41.1716, -8.5935), at(41.1607, -8.6047)], [at(41.1585, -8.6330), at(41.1625, -8.6600)], [at(41.1660, -8.6880), at(41.1690, -8.6650)]].map(([a, b]) => kerb(roads.plan(a, b)!.points));
  trips.push(...[[-3600, -640, -3250, -560], [-3250, -500, -3600, -700], [-3450, -450, -3380, -760]].map(([a, b, c, d]): [number, number][] => [[a, b], [c, d]]));
  for (const name of VIEWS) {
    const camera = new PerspectiveCamera(58, 1.7, 0.1, 3000), rig = new CameraRig(camera), way = new TreesInTheWay(), seen = new Map<string, number>();
    let metres = 0, most = 0, frames = 0, hid = 0, twice = 0, trees = 0, clock = 0, poor = 0, bad = 0, slow = 0;
    rig.seat = view; rig.view = name;
    for (const points of trips) {
      let yaw = 0, before = new Set<string>();
      points.slice(1).forEach((b, k) => {
        const a = points[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), to = Math.atan2(a[0] - b[0], a[1] - b[1]);
        if (!k) { yaw = to; rig.snap(yaw); }
        for (let d = 0; d < l; d += 14 / 30, clock += 1 / 30) {
          const x = a[0] + ((b[0] - a[0]) * d) / l, z = a[1] + ((b[1] - a[1]) * d) / l, y = ground.surface(x, z, (roads.nearest(x, z, 15, true)?.y ?? terrain.at(x, z)) + 1);
          yaw += Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * 0.12; metres += 14 / 30;
          rig.update(1 / 30, x, y, z, 0, yaw, 14, 0, walls, ground);
          const car: Seen = { x, y, z, yaw, body, roof }, around = near(x, z), t = performance.now();
          way.look(around, camera, car);
          slow += performance.now() - t; frames++; most = Math.max(most, way.gone.length);
          const now = new Set(way.gone.map(({ grove, i }) => `${grove.origin}/${grove.x}/${grove.z}/${i}`));
          for (const g of now) if (!before.has(g)) { hid++; if (clock - (seen.get(g) ?? -99) < 3) twice++; }
          for (const g of before) if (!now.has(g)) seen.set(g, clock);
          before = now;
          if (frames % 12 === 0) {
            const left = around.flatMap((g) => Array.from({ length: g.plants.length / 4 }, (_, i) => i).filter((i) => !g.hidden(i) && Math.hypot(g.stands(i).root[0] - x, g.stands(i).root[2] - z) < 22).map((i) => drawn(g, i)));
            trees += left.length; if (covered(camera.position, car, left) > 0.5) poor++;
            if (covered(camera.position, car, [...left, ...way.gone.map(({ grove, i }) => { grove.hide(i, false); const m = drawn(grove, i); grove.hide(i, true); return m; })]) > 0.5) bad++;
          }
        }
      });
      way.look([], camera, null);
      assert.equal(way.gone.length, 0);
    }
    lines.push(`${name}: ${(hid / (metres / 1000)).toFixed(1)} trees go per km, ${most} at once at most, ${twice} twice within 3 s; half of the car hidden in ${poor} instead of ${bad} of ${Math.floor(frames / 12)} pictures with ${(trees / (frames / 12)).toFixed(0)} trees around; ${(slow / frames).toFixed(3)} ms a picture`);
    assert.ok(hid > 3 && twice <= hid * 0.05, lines.at(-1)); assert.ok(poor <= frames / 12 * 0.005, lines.at(-1)); assert.ok(slow / frames < 0.6, lines.at(-1));
  }
  console.log(lines.join('\n'));
});

test('it goes at once and as a whole, and its shadow stays', () => {
  const [grove] = groves(Int16Array.from([0, 0, 0, 0]), 0, 0, size), look = () => grove.full.geometry.getAttribute('look').getW(0), lean = look(), code = (m: object) => { const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '' }; (m as { onBeforeCompile(s: object): void }).onBeforeCompile(shader); return shader.vertexShader; };
  grove.hide(0, true);
  assert.ok(grove.hidden(0) && look() > 32 && grove.plain.geometry.getAttribute('look').getW(0) === look(), 'both near and far away');
  assert.ok(code(grove.full.material).includes('step(look.w, 32.0)'));
  assert.ok(!code(grove.full.customDepthMaterial!).includes('step(look.w') && !code(grove.full.customDepthMaterial!).includes('#include <gone>'));
  grove.hide(0, false);
  assert.ok(!grove.hidden(0) && Math.abs(look() - lean) < 1e-4 && MUCH > 0);
});
