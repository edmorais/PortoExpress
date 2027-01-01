import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshDepthMaterial, MeshLambertMaterial, RGBADepthPacking, Sphere, Vector3, Vector4, type WebGLProgramParametersWithUniforms } from 'three';
import { cartoon, VIVID } from './light.ts';
import { UNIT } from './tileFormat.ts';
import { shapeOf } from './treeForms.ts';

/** Trees shrink away between these distances, so they never pop up. */
const REACH = { value: 700 };
export const LOW_REACH = 260, FULL_REACH = 700;
export function setTreeReach(metres: number) { REACH.value = metres; }
export const treeReach = () => REACH.value;

/**
 * Every tree is the same few triangles, shaped in the vertex shader: form is the height of the trunk, half the width of the
 * crown, its height, and how thick the trunk is. look says how wide the crown is near its bottom and its top, how far smaller
 * crowns grow out of it, and how far it leans. These numbers come from treeForms.ts. part is 0 for the trunk, 1 for the crown,
 * 2 and 3 for the smaller ones. Every point of a crown moves a little, differently on every tree.
 */
const SHAPE = /* glsl */ `
  float seed = fract(plant.x * 0.0137 + plant.z * 0.0271 + plant.w * 0.00071), turn = seed * 6.2832;
  vec3 own = fract(sin(vec3(12.9898, 78.233, 37.719) * (float(gl_VertexID) + 1.0) + seed * vec3(91.7, 47.3, 63.1)) * 4375.85), p;
  if (part > 0.5) {
    vec3 at = vec3(0.0, 0.46, 0.0), wide = vec3(form.y, form.z * 0.54, form.y * (0.86 + 0.28 * fract(seed * 7.0)));
    if (part > 1.5) { // a smaller crown, on one side low and on the other higher
      float a = part * 2.6 + seed * 9.0;
      at = vec3(cos(a) * form.y * 0.62 * look.z, part > 2.5 ? 0.62 : 0.34, sin(a) * form.y * 0.62 * look.z);
      wide *= look.z > 0.0 ? 0.5 + 0.22 * fract(seed * (part * 5.0)) : 0.0;
    }
    float share = mix(look.x, look.y, smoothstep(-0.5, 0.5, position.y));
    p = position * vec3(share, 1.0, share) * (0.86 + 0.28 * own.x);
    p.y += (own.y - 0.5) * 0.2;
    p = p * wide + vec3(at.x, form.x + at.y * form.z, at.z);
  } else p = position * vec3(form.w, form.x + 0.3 * form.z, form.w);
  p.x += look.w * p.y;
  float height = clamp((p.y - form.x) / form.z, 0.0, 1.0), c = cos(turn), s = sin(turn);
  vec3 root = plant.xyz * 0.02;
  float away = distance((modelMatrix * vec4(root / 0.02, 1.0)).xz, viewer.xz);
  p *= 1.0 - smoothstep(reach * 0.8, reach, away);
#include <aside>
  vec3 transformed = (root + vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z)) / 0.02;`;
const DECLARE = '#include <common>\nattribute vec4 plant;\nattribute vec4 form;\nattribute vec4 look;\nattribute float part;\nuniform float reach;\nuniform vec3 viewer;';
const VIEWER = { value: new Vector3() };
/** The middle of the player's car. The last number is 0 if nobody has to see it. */
const WATCHED = { value: new Vector4() };
/** Before every picture: where the camera is, because the shadow pass has one of its own, and what trees may not hide from it. */
export function treesSeenFrom(eye: Vector3, car: { x: number; y: number; z: number } | null) {
  VIEWER.value.copy(eye);
  if (car) WATCHED.value.set(car.x, car.y, car.z, 1); else WATCHED.value.w = 0;
}
/** Room around the line from the camera to the car, in metres: beside the camera and beside the car. A tree gets smaller over the next bit, down to this share of its size, and then it is gone. */
const CLEAR = { eye: 0.7, car: 1.7, over: 0.9, least: 0.55 };
/** A tree that stands between the camera and the player's car is not drawn. Its crown counts as an egg, and its trunk as a post. Its shadow stays. */
const STEP_ASIDE = /* glsl */ `
  if (watched.w > 0.5 && away < 45.0) {
    vec3 way = watched.xyz - viewer, top = root + (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz + vec3(0.0, form.x, 0.0), egg = vec3(form.y * (1.0 + 0.25 * step(0.01, look.z)), form.z * 0.62 + 0.25, 0.0).xyx;
    vec3 w = way / egg, c0 = (top + vec3(0.0, 0.46 * form.z, 0.0) - viewer) / egg;
    float t = clamp(dot(c0, w) / dot(w, w), 0.0, 0.95), far = max(0.001, distance(c0, w * t)), gap = far * (far - 1.0) / length((c0 - w * t) / egg) - mix(${CLEAR.eye.toFixed(2)}, ${CLEAR.car.toFixed(2)}, t);
    t = clamp(dot(top.xz - viewer.xz, way.xz) / dot(way.xz, way.xz), 0.0, 0.95);
    if (viewer.y + way.y * t < top.y + 0.5) gap = min(gap, distance(top.xz, viewer.xz + way.xz * t) - form.w - 0.5 * mix(${CLEAR.eye.toFixed(2)}, ${CLEAR.car.toFixed(2)}, t));
    p *= step(0.0001, gap) * mix(${CLEAR.least.toFixed(2)}, 1.0, smoothstep(0.0, ${CLEAR.over.toFixed(2)}, gap));
  }`;
type P3 = [number, number, number];
/** The same for the tests: how much is left of a tree, 0 to 1. root: where it stands. */
export function asideOf(eye: P3, car: P3, root: P3, { trunk, radius, height, lobes, thick }: { trunk: number; radius: number; height: number; lobes: number; thick: number }): number {
  const way = car.map((v, k) => v - eye[k]), egg = [radius * (lobes > 0.01 ? 1.25 : 1), height * 0.62 + 0.25, radius * (lobes > 0.01 ? 1.25 : 1)], clamp = (v: number) => Math.max(0, Math.min(0.95, v)), room = (t: number) => CLEAR.eye + (CLEAR.car - CLEAR.eye) * t;
  const w = way.map((v, k) => v / egg[k]), c = [root[0], root[1] + trunk + 0.46 * height, root[2]].map((v, k) => (v - eye[k]) / egg[k]);
  let t = clamp(w.reduce((s, v, k) => s + v * c[k], 0) / w.reduce((s, v) => s + v * v, 0)), off = c.map((v, k) => v - w[k] * t), far = Math.max(0.001, Math.hypot(...off)), gap = (far * (far - 1)) / Math.hypot(...off.map((v, k) => v / egg[k])) - room(t);
  const x = root[0] - eye[0], z = root[2] - eye[2];
  t = clamp((x * way[0] + z * way[2]) / (way[0] ** 2 + way[2] ** 2));
  if (eye[1] + way[1] * t < root[1] + trunk + 0.5) gap = Math.min(gap, Math.hypot(x - way[0] * t, z - way[2] * t) - thick - 0.5 * room(t));
  const k = Math.max(0, Math.min(1, gap / CLEAR.over));
  return k && CLEAR.least + (1 - CLEAR.least) * k * k * (3 - 2 * k);
}

function shaped(shader: WebGLProgramParametersWithUniforms, aside = '') {
  shader.uniforms.reach = REACH;
  shader.uniforms.viewer = VIEWER;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', DECLARE).replace('#include <begin_vertex>', SHAPE.replace('#include <aside>', aside));
}

const material = new MeshLambertMaterial({ flatShading: true });
material.onBeforeCompile = (shader) => {
  shader.uniforms.watched = WATCHED;
  shaped(shader, STEP_ASIDE);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 watched;\nattribute vec3 leaf;\nvarying vec3 vTint;').replace('#include <project_vertex>', /* glsl */ `
  vTint = part > 0.5 ? leaf * (0.62 + 0.5 * height) : vec3(0.13, 0.085, 0.055);
  vTint = ${VIVID('vTint')};
  #include <project_vertex>`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;');
};
cartoon(material, 'vec2(0.5, 0.3)');
const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
depth.onBeforeCompile = (shader) => shaped(shader);

/** A crown: rings of points between a lowest and a highest one. rings: height and radius of each. */
interface Ball { rings: [height: number, radius: number][]; corners: number }
const TIPS = [-0.86, 0.94];

/** The crowns first and then the trunk, so that the main crown has the same points, and the same shape, near and far away. */
function shape(balls: Ball[], sides: number): BufferGeometry {
  const points: number[] = [], part: number[] = [], index: number[] = [];
  const add = (x: number, y: number, z: number, p: number) => { points.push(x, y, z); part.push(p); return part.length - 1; };
  balls.forEach(({ rings, corners }, b) => {
    const low = add(0, TIPS[0], 0, b + 1), top = add(0, TIPS[1], 0, b + 1);
    const loops = rings.map(([y, r], k) => Array.from({ length: corners }, (_, i) => { const a = ((i + k / 2) / corners) * Math.PI * 2; return add(Math.cos(a) * r, y, Math.sin(a) * r, b + 1); }));
    for (let i = 0; i < corners; i++) {
      const j = (i + 1) % corners;
      index.push(low, loops[0][i], loops[0][j]);
      for (let k = 1; k < loops.length; k++) index.push(loops[k - 1][i], loops[k][i], loops[k - 1][j], loops[k - 1][j], loops[k][i], loops[k][j]);
      index.push(top, loops.at(-1)![j], loops.at(-1)![i]);
    }
  });
  const foot: number[] = [], neck: number[] = [];
  for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; foot.push(add(Math.cos(a), 0, Math.sin(a), 0)); neck.push(add(Math.cos(a) * 0.65, 1, Math.sin(a) * 0.65, 0)); }
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; index.push(foot[i], neck[i], foot[j], foot[j], neck[i], neck[j]); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  g.setAttribute('part', new BufferAttribute(new Float32Array(part), 1));
  g.setIndex(index);
  return g;
}
const MAIN: Ball = { rings: [[-0.5, 0.82], [0.08, 1], [0.62, 0.7]], corners: 5 }, SMALL: Ball = { rings: [[-0.4, 0.88], [0.4, 0.86]], corners: 4 };
/** Half the width of the widest crown, with its smaller ones. */
const WIDEST = 9;
const DETAILED = shape([MAIN, SMALL, SMALL], 4), SIMPLE = shape([MAIN], 3);

/** What the shader needs to know about every tree of a tile, for both ways to draw them. */
function treeLooks(trees: Int16Array) {
  const n = trees.length / 4, form = new Float32Array(n * 4), look = new Float32Array(n * 4), leaf = new Float32Array(n * 3);
  let high = 0;
  for (let i = 0; i < n; i++) {
    const { form: f, trunk, radius, height, shade } = shapeOf(trees[i * 4 + 3]), [dark, light] = f.leaf;
    form.set([trunk, radius, height, 0.07 + 0.022 * (trunk + height)], i * 4);
    look.set([f.low, f.high, f.lobes, f.lean], i * 4);
    for (let k = 0; k < 3; k++) leaf[i * 3 + k] = dark[k] + (light[k] - dark[k]) * shade;
    high = Math.max(high, trunk + height * 1.1);
  }
  return { plant: new InstancedBufferAttribute(trees, 4), form: new InstancedBufferAttribute(form, 4), look: new InstancedBufferAttribute(look, 4), leaf: new InstancedBufferAttribute(leaf, 3), high };
}

function treeMesh(trees: Int16Array, looks: ReturnType<typeof treeLooks>, simple: boolean): Mesh {
  const g = new InstancedBufferGeometry(), base = simple ? SIMPLE : DETAILED;
  for (const name of ['position', 'part']) g.setAttribute(name, base.getAttribute(name).clone()); // of its own, because tiles come and go
  g.setIndex(base.index!.clone());
  for (const name of ['plant', 'form', 'look', 'leaf'] as const) g.setAttribute(name, looks[name]);
  g.instanceCount = trees.length / 4;
  const lo = [Infinity, Infinity, Infinity], hi = lo.map((v) => -v);
  for (let i = 0; i < trees.length; i++) if (i % 4 < 3) { lo[i % 4] = Math.min(lo[i % 4], trees[i]); hi[i % 4] = Math.max(hi[i % 4], trees[i]); }
  hi[1] += looks.high / UNIT;
  g.boundingSphere = new Sphere(new Vector3(...lo.map((v, k) => (v + hi[k]) / 2)), Math.hypot(...hi.map((v, k) => v - lo[k])) / 2 + WIDEST / UNIT);
  const m = new Mesh(g, material);
  m.customDepthMaterial = depth;
  m.receiveShadow = !simple;
  return m;
}

/** A quarter of the trees of a tile, drawn in two ways: with smaller crowns and shadows close by, and plain further away. x, z: its middle. */
export interface Grove { x: number; z: number; full: Mesh; plain: Mesh }
/** The trees of a tile in quarters, so that those behind the camera need not be drawn. x and z: the middle of the tile. */
export function groves(trees: Int16Array, x: number, z: number, size: number): Grove[] {
  const quarters: number[][] = [[], [], [], []];
  for (let i = 0; i < trees.length; i += 4) quarters[(trees[i] < 0 ? 0 : 1) + (trees[i + 2] < 0 ? 0 : 2)].push(trees[i], trees[i + 1], trees[i + 2], trees[i + 3]);
  return quarters.flatMap((q, k) => {
    if (!q.length) return [];
    const own = Int16Array.from(q), looks = treeLooks(own), full = treeMesh(own, looks, false), plain = treeMesh(own, looks, true);
    full.castShadow = true;
    return [{ x: x + (k % 2 ? size : -size) / 4, z: z + (k > 1 ? size : -size) / 4, full, plain }];
  });
}
