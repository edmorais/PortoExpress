import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshDepthMaterial, MeshLambertMaterial, RGBADepthPacking, Sphere, Vector3, type WebGLProgramParametersWithUniforms } from 'three';
import { cartoon, VIVID } from './light.ts';
import { UNIT } from './tileFormat.ts';

/** Trees shrink away between these distances, so they never pop up. */
const REACH = { value: 700 };
export const LOW_REACH = 260, FULL_REACH = 700;
export function setTreeReach(metres: number) { REACH.value = metres; }
export const treeReach = () => REACH.value;

/**
 * Every tree is the same few triangles, shaped in the vertex shader from its code: kind (2 bits),
 * size (4 bits) and shade (4 bits). See tools/greenery.py. Crown points have position.w = 1, the trunk 0.
 */
const SHAPE = /* glsl */ `
  float code = plant.w, kind = mod(code, 4.0), size = mod(floor(code / 4.0), 16.0) / 15.0, shade = floor(code / 64.0) / 15.0;
  // trunk height, crown radius and crown height: round, pine, cypress, bush
  vec3 form = kind < 0.5 ? mix(vec3(1.5, 1.3, 2.6), vec3(3.0, 3.6, 6.4), size)
    : kind < 1.5 ? mix(vec3(3.0, 1.7, 1.7), vec3(8.5, 4.2, 3.4), size)
    : kind < 2.5 ? mix(vec3(0.4, 0.6, 3.5), vec3(0.7, 1.2, 9.5), size)
    : mix(vec3(0.0, 0.6, 0.9), vec3(0.0, 1.5, 2.1), size);
  vec3 root = plant.xyz * 0.02;
  float turn = shade * 40.0 + plant.x, c = cos(turn), s = sin(turn);
  vec3 p = crown > 0.5 ? vec3(position.x * form.y, form.x + (position.y + 0.85) * 0.54 * form.z, position.z * form.y * (0.8 + 0.4 * fract(turn)))
    : vec3(position.x, position.y * (form.x + 0.3 * form.z), position.z) * vec3(0.12 + 0.16 * size, 1.0, 0.12 + 0.16 * size);
  float away = distance((modelMatrix * vec4(root / 0.02, 1.0)).xz, viewer.xz);
  p *= 1.0 - smoothstep(reach * 0.8, reach, away);
  vec3 transformed = (root + vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z)) / 0.02;`;
const DECLARE = '#include <common>\nattribute vec4 plant;\nattribute float crown;\nuniform float reach;\nuniform vec3 viewer;';
const VIEWER = { value: new Vector3() };
/** Where the camera is. The shadow pass has a camera of its own. */
export const treesSeenFrom = (p: Vector3) => VIEWER.value.copy(p);

function shaped(shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.reach = REACH;
  shader.uniforms.viewer = VIEWER;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', DECLARE).replace('#include <begin_vertex>', SHAPE);
}

const material = new MeshLambertMaterial({ flatShading: true });
material.onBeforeCompile = (shader) => {
  shaped(shader);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <project_vertex>', /* glsl */ `
  vec3 leaf = kind < 0.5 ? mix(vec3(0.10, 0.19, 0.035), vec3(0.24, 0.30, 0.06), shade) : kind < 1.5 ? mix(vec3(0.045, 0.115, 0.04), vec3(0.09, 0.17, 0.05), shade)
    : kind < 2.5 ? mix(vec3(0.03, 0.085, 0.035), vec3(0.055, 0.115, 0.04), shade) : mix(vec3(0.12, 0.2, 0.05), vec3(0.22, 0.25, 0.08), shade);
  vTint = crown > 0.5 ? leaf * (0.78 + 0.3 * position.y) : vec3(0.13, 0.085, 0.055);
  vTint = ${VIVID('vTint')};
  #include <project_vertex>`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;');
};
cartoon(material, 'vec2(0.5, 0.3)');
const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
depth.onBeforeCompile = shaped;


/** Rings of points from bottom to top: height, radius, corners. */
function shape(rings: [number, number][], corners: number): BufferGeometry {
  const points: number[] = [], crown: number[] = [], index: number[] = [];
  const add = (x: number, y: number, z: number, w: number) => { points.push(x, y, z); crown.push(w); return crown.length - 1; };
  const ring = (y: number, r: number, turn: number) => Array.from({ length: corners }, (_, i) => { const a = ((i + turn) / corners) * Math.PI * 2; return add(Math.cos(a) * r, y, Math.sin(a) * r, 1); });
  const low = add(0, -0.85, 0, 1), top = add(0.08, 1, 0.05, 1), loops = rings.map(([y, r], k) => ring(y, r, k / 2));
  for (let i = 0; i < corners; i++) {
    const j = (i + 1) % corners;
    index.push(low, loops[0][i], loops[0][j]);
    for (let k = 1; k < loops.length; k++) index.push(loops[k - 1][i], loops[k][i], loops[k - 1][j], loops[k - 1][j], loops[k][i], loops[k][j]);
    index.push(top, loops.at(-1)![j], loops.at(-1)![i]);
  }
  const foot = [0, 1, 2].map((i) => add(Math.cos((i * Math.PI * 2) / 3), 0, Math.sin((i * Math.PI * 2) / 3), 0));
  const neck = [0, 1, 2].map((i) => add(Math.cos((i * Math.PI * 2) / 3) * 0.7, 1, Math.sin((i * Math.PI * 2) / 3) * 0.7, 0));
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; index.push(foot[i], neck[i], foot[j], foot[j], neck[i], neck[j]); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  g.setAttribute('crown', new BufferAttribute(new Float32Array(crown), 1));
  g.setIndex(index);
  return g;
}
const DETAILED = shape([[-0.35, 0.9], [0.4, 0.85]], 5), SIMPLE = shape([[-0.1, 0.95]], 4);

/** All trees of one tile, in a single drawing. x and z: the middle of the tile. */
export function treeMesh(trees: Int16Array, simple: boolean): Mesh {
  const g = new InstancedBufferGeometry(), base = simple ? SIMPLE : DETAILED;
  for (const name of ['position', 'crown']) g.setAttribute(name, base.getAttribute(name).clone()); // of its own, because tiles come and go
  g.setIndex(base.index!.clone());
  g.setAttribute('plant', new InstancedBufferAttribute(trees, 4));
  g.instanceCount = trees.length / 4;
  let low = Infinity, high = -Infinity;
  for (let i = 1; i < trees.length; i += 4) { low = Math.min(low, trees[i]); high = Math.max(high, trees[i]); }
  g.boundingSphere = new Sphere(new Vector3(0, (low + high) / 2, 0), 365 / UNIT + (high - low) / 2);
  const m = new Mesh(g, material);
  m.customDepthMaterial = depth;
  m.receiveShadow = !simple;
  return m;
}
