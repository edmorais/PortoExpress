import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshDepthMaterial, MeshLambertMaterial, RGBADepthPacking, Sphere, Vector3, type WebGLProgramParametersWithUniforms } from 'three';
import { cartoon, VIVID } from './light.ts';
import { UNIT } from './tileFormat.ts';
import { shapeOf } from './treeForms.ts';
import type { Stands } from './treesInTheWay.ts';

/** Trees shrink away between these distances, so they never pop up. */
const REACH = { value: 700 };
export const LOW_REACH = 260, FULL_REACH = 700;
export function setTreeReach(metres: number) { REACH.value = metres; }
export const treeReach = () => REACH.value;

/** Added to the lean of a tree that is not drawn, because it hides the player's car: see treesInTheWay.ts. Its shadow stays. */
const GONE = 64;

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
  p.x += (look.w > ${(GONE / 2).toFixed(1)} ? look.w - ${GONE.toFixed(1)} : look.w) * p.y;
  float height = clamp((p.y - form.x) / form.z, 0.0, 1.0), c = cos(turn), s = sin(turn);
  vec3 root = plant.xyz * 0.02;
  float away = distance((modelMatrix * vec4(root / 0.02, 1.0)).xz, viewer.xz);
  p *= 1.0 - smoothstep(reach * 0.8, reach, away);
#include <gone>
  vec3 transformed = (root + vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z)) / 0.02;`;
const DECLARE = '#include <common>\nattribute vec4 plant;\nattribute vec4 form;\nattribute vec4 look;\nattribute float part;\nuniform float reach;\nuniform vec3 viewer;';
const VIEWER = { value: new Vector3() };
/** Before every picture: where the camera is, because the shadow pass has one of its own. */
export function treesSeenFrom(eye: Vector3) { VIEWER.value.copy(eye); }

function shaped(shader: WebGLProgramParametersWithUniforms, gone = '') {
  shader.uniforms.reach = REACH;
  shader.uniforms.viewer = VIEWER;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', DECLARE).replace('#include <begin_vertex>', SHAPE.replace('#include <gone>', gone));
}

const material = new MeshLambertMaterial({ flatShading: true });
material.onBeforeCompile = (shader) => {
  shaped(shader, `  p *= step(look.w, ${(GONE / 2).toFixed(1)});`);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 leaf;\nvarying vec3 vTint;').replace('#include <project_vertex>', /* glsl */ `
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
export class Grove {
  readonly x: number;
  readonly z: number;
  /** The middle of the tile. */
  readonly origin: readonly [number, number];
  /** x, y, z and the code of every tree, from there. */
  readonly plants: Int16Array;
  readonly full: Mesh;
  readonly plain: Mesh;
  private looks: ReturnType<typeof treeLooks>;

  constructor(x: number, z: number, origin: readonly [number, number], plants: Int16Array) {
    this.x = x; this.z = z; this.origin = origin; this.plants = plants;
    this.looks = treeLooks(plants);
    this.full = treeMesh(plants, this.looks, false);
    this.plain = treeMesh(plants, this.looks, true);
    this.full.castShadow = true;
  }

  /** Where a tree stands, and how large it is. */
  stands(i: number): Stands {
    const { plants } = this, { form, look } = this.looks, [px, py, pz, code] = plants.subarray(i * 4, i * 4 + 4), seed = px * 0.0137 + pz * 0.0271 + code * 0.00071, turn = (seed - Math.floor(seed)) * 6.2832;
    const trunk = form.getX(i), height = form.getZ(i), lean = (this.hidden(i) ? look.getW(i) - GONE : look.getW(i)) * (trunk + 0.46 * height);
    return { root: [this.origin[0] + px * UNIT, py * UNIT, this.origin[1] + pz * UNIT], trunk, radius: form.getY(i) * (0.45 * (look.getX(i) + look.getY(i)) + 0.1 * look.getZ(i)), height, thick: form.getW(i), lean: [Math.cos(turn) * lean, Math.sin(turn) * lean] };
  }
  hidden(i: number) { return this.looks.look.getW(i) > GONE / 2; }
  /** Both ways to draw it use the same numbers. */
  hide(i: number, gone: boolean) {
    const { look } = this.looks;
    if (gone === this.hidden(i)) return;
    look.setW(i, look.getW(i) + (gone ? GONE : -GONE));
    look.addUpdateRange(i * 4, 4);
    look.needsUpdate = true;
  }
}
/** The trees of a tile in quarters, so that those behind the camera need not be drawn. x and z: the middle of the tile. */
export function groves(trees: Int16Array, x: number, z: number, size: number): Grove[] {
  const quarters: number[][] = [[], [], [], []];
  for (let i = 0; i < trees.length; i += 4) quarters[(trees[i] < 0 ? 0 : 1) + (trees[i + 2] < 0 ? 0 : 2)].push(trees[i], trees[i + 1], trees[i + 2], trees[i + 3]);
  return quarters.flatMap((q, k) => {
    if (!q.length) return [];
    return [new Grove(x + (k % 2 ? size : -size) / 4, z + (k > 1 ? size : -size) / 4, [x, z], Int16Array.from(q))];
  });
}
