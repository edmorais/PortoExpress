/** Draws all other cars. Every kind of car is one shape, drawn many times with other colours. */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, InstancedBufferAttribute, InstancedMesh, MeshLambertMaterial, PlaneGeometry, ShaderMaterial, type Object3D, type PerspectiveCamera, type Scene } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hull } from '../car/model.ts';
import { cartoon, vivid } from '../city/light.ts';
import type { Body } from './traffic.ts';

const MOST = 160;
/** What a triangle is part of. Paint and roof have the colours of the car itself, the others are always the same. */
const PAINT = 0, ROOF = 1, GLASS = 2, TRIM = 3, HUB = 4, LAMP = 5, TAIL = 6, PLATE = 7;
const PARTS = [0, 0, 0x1b2630, 0x26262a, 0xb9bcc0, 0xfff3d6, 0x7a1510, 0xf2f0e6];
/** Quieter colours than those of the player's car. */
const PAINTS = [0xd8d5cc, 0xa3a9b0, 0x4a4f57, 0x23252b, 0x2c3e66, 0x3f7cab, 0x3d6b52, 0xc9b489, 0xd9a13a, 0x7c2b3a];
const TAXI = [0x23252b, 0x7fc9a2];

const part = (g: BufferGeometry, k: number) => {
  const flat = g.index ? g.toNonIndexed() : g, n = flat.getAttribute('position').count;
  flat.deleteAttribute('uv');
  return flat.setAttribute('part', new BufferAttribute(new Float32Array(n).fill(k), 1));
};
const box = (k: number, w: number, h: number, l: number, x: number, y: number, z: number) => part(new BoxGeometry(w, h, l).translate(x, y, z), k);

function wheels(x: number, z: number, r: number) {
  return [[-x, -z], [x, -z], [-x, z], [x, z]].flatMap(([px, pz]) => [part(new CylinderGeometry(r, r, 0.18, 9).rotateZ(Math.PI / 2).translate(px, r, pz), TRIM), box(HUB, 0.21, r, 0.1, px, r, pz)]);
}
/** Lights, bumpers and number plates. */
function ends(front: number, back: number, x: number, low: number, tall: number) {
  return [-1, 1].flatMap((s) => [box(LAMP, 0.34, 0.15, 0.09, s * (x - 0.26), low + 0.24, front), box(TAIL, 0.17, tall, 0.06, s * (x - 0.12), low + 0.36, back), box(TRIM, 0.14, 0.12, 0.1, s * (x + 0.05), low + 0.62, front + 1.3)])
    .concat([box(TRIM, 2 * x + 0.05, 0.2, 0.14, 0, low, front), box(TRIM, 2 * x + 0.05, 0.2, 0.14, 0, low, back), box(PLATE, 0.46, 0.11, 0.02, 0, low + 0.2, back + 0.03)]);
}

/** One for each kind: hatchback, saloon, van and taxi. Parts that lie on each other are at least 12 mm apart, or they would flicker. */
export function shapes(): BufferGeometry[] {
  const hatch = [
    part(hull([[-1.9, 0.34], [-1.93, 0.62], [-1.75, 0.77], [-0.9, 0.93], [1.7, 0.98], [1.86, 0.84], [1.88, 0.34]], 0.81, 0.78), PAINT),
    part(hull([[-0.92, 0.91], [-0.2, 1.4], [1.3, 1.42], [1.66, 0.96]], 0.765, 0.6), GLASS),
    part(hull([[-0.26, 1.385], [-0.1, 1.46], [1.22, 1.47], [1.34, 1.4]], 0.63, 0.6), ROOF),
    box(PAINT, 1.4, 0.53, 0.1, 0, 1.165, 0.45), ...ends(-1.91, 1.87, 0.8, 0.4, 0.34), ...wheels(0.74, 1.2, 0.29)];
  const saloon = (taxi: boolean) => [
    part(hull([[-2.2, 0.34], [-2.23, 0.62], [-2.05, 0.76], [-1.05, 0.92], [1.45, 0.96], [2.1, 0.93], [2.21, 0.74], [2.21, 0.34]], 0.85, 0.81), PAINT),
    part(hull([[-1.07, 0.9], [-0.3, 1.36], [0.95, 1.38], [1.62, 0.94]], 0.79, 0.61), GLASS),
    part(hull([[-0.36, 1.345], [-0.2, 1.42], [0.88, 1.43], [1.04, 1.36]], 0.64, 0.61), ROOF),
    box(PAINT, 1.44, 0.52, 0.1, 0, 1.135, 0.3), ...(taxi ? [box(LAMP, 0.4, 0.12, 0.16, 0, 1.49, 0)] : []), ...ends(-2.21, 2.2, 0.84, 0.4, 0.24), ...wheels(0.78, 1.32, 0.3)];
  const van = [
    part(hull([[-2.4, 0.38], [-2.43, 0.78], [-2.2, 0.98], [-1.55, 1.12], [-0.92, 1.88], [2.32, 1.92], [2.42, 1.75], [2.42, 0.38]], 0.92, 0.84), PAINT),
    part(hull([[-1.62, 1.13], [-1.04, 1.8], [-0.45, 1.8], [-0.45, 1.13]], 0.9, 0.862), GLASS),
    box(TRIM, 0.02, 0.05, 2.4, 0.905, 1.12, 0.95), box(TRIM, 0.02, 0.05, 2.4, -0.905, 1.12, 0.95), box(GLASS, 1.3, 0.42, 0.04, 0, 1.45, 2.42),
    ...ends(-2.42, 2.41, 0.91, 0.44, 0.44), ...wheels(0.85, 1.47, 0.33)];
  return [hatch, saloon(false), van, saloon(true)].map((l) => { const g = mergeGeometries(l); g.computeVertexNormals(); return g; });
}

export class Cars {
  private kinds: InstancedMesh[];
  private blobs: InstancedMesh;
  private paints = PAINTS.map((c) => vivid(new Color(c)));
  private taxi = TAXI.map((c) => vivid(new Color(c)));

  constructor(scene: Scene) {
    const material = new MeshLambertMaterial({ flatShading: true }), colours = PARTS.map((c) => vivid(new Color(c)));
    material.onBeforeCompile = (shader) => {
      shader.uniforms.parts = { value: colours };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
attribute float part; attribute vec4 paint; attribute vec3 roof; uniform vec3 parts[${PARTS.length}]; uniform float dark; varying vec3 vTint, vGlow;`).replace('#include <begin_vertex>', `#include <begin_vertex>
int which = int(part + 0.5);
vTint = which == ${PAINT} ? paint.rgb : which == ${ROOF} ? roof : parts[which];
vGlow = vTint * 0.16;
#ifdef NIGHT
  vGlow = vTint * mix(0.16, 0.03, dark);
  float on = paint.a > 0.5 ? min(1.0, dark * 4.0) : 0.0;
  if (which == ${LAMP}) vGlow = mix(vGlow, vec3(1.0, 0.87, 0.6) * 1.6, on);
  if (which == ${TAIL}) vGlow = mix(vGlow, vec3(0.75, 0.05, 0.03), on);
#endif
if (paint.a > 1.5 && which == ${TAIL}) vGlow = vec3(2.2, 0.12, 0.05);`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint, vGlow;').replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;');
    };
    cartoon(material);
    this.kinds = shapes().map((g) => {
      g.setAttribute('paint', new InstancedBufferAttribute(new Float32Array(MOST * 4), 4));
      g.setAttribute('roof', new InstancedBufferAttribute(new Float32Array(MOST * 3), 3));
      const m = new InstancedMesh(g, material, MOST);
      m.receiveShadow = true;
      return m;
    });
    // a soft patch under every car, used instead of real shadows at low quality
    this.blobs = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.03, 0), new ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 p; void main() { vec2 q = smoothstep(1.0, 0.55, abs(p)); gl_FragColor = vec4(0.03, 0.03, 0.06, 0.6 * q.x * q.y); }',
    }), MOST);
    for (const m of [...this.kinds, this.blobs] as Object3D[]) { m.frustumCulled = false; scene.add(m); }
    this.setLowDetail(false);
  }

  setLowDetail(low: boolean) {
    for (const m of this.kinds) m.castShadow = !low;
    this.blobs.visible = low;
  }

  private count = [0, 0, 0, 0];
  private under = 0;
  begin(camera: PerspectiveCamera) { camera.updateMatrixWorld(); this.count.fill(0); this.under = 0; }

  /** Adds a car to the picture, if the camera can see it or its shadow. lights: 0 parked, 1 driving, 2 braking. */
  add(c: Body & { kind: number; paint: number; slope: number }, lights: number, camera: PerspectiveCamera) {
    const e = camera.matrixWorld.elements, dx = c.x - e[12], dz = c.z - e[14], i = this.count[c.kind];
    if (dx * -e[8] + dz * -e[10] < -14 || i >= MOST) return;
    this.count[c.kind]++;
    const m = this.kinds[c.kind], a = m.instanceMatrix.array, o = i * 16, s = Math.sin(c.yaw), k = Math.cos(c.yaw), long = 1 / Math.hypot(1, c.slope), up = c.slope * long;
    // to the right, up and back
    a[o] = k; a[o + 1] = 0; a[o + 2] = -s; a[o + 3] = 0;
    a[o + 4] = s * up; a[o + 5] = long; a[o + 6] = k * up; a[o + 7] = 0;
    a[o + 8] = s * long; a[o + 9] = -up; a[o + 10] = k * long; a[o + 11] = 0;
    a[o + 12] = c.x; a[o + 13] = c.y; a[o + 14] = c.z; a[o + 15] = 1;
    const taxi = c.kind === 3, body = taxi ? this.taxi[0] : this.paints[c.paint], roof = taxi ? this.taxi[1] : body;
    const paint = m.geometry.getAttribute('paint').array, top = m.geometry.getAttribute('roof').array;
    paint[i * 4] = body.r; paint[i * 4 + 1] = body.g; paint[i * 4 + 2] = body.b; paint[i * 4 + 3] = lights;
    top[i * 3] = roof.r; top[i * 3 + 1] = roof.g; top[i * 3 + 2] = roof.b;
    if (this.blobs.visible && this.under < MOST && Math.hypot(dx, dz) < 120) {
      const b = this.blobs.instanceMatrix.array, q = this.under++ * 16, w = c.wide * 3, l = c.long * 2.5;
      for (let j = 0; j < 16; j++) b[q + j] = a[o + j] * (j < 3 ? w : j > 7 && j < 11 ? l : 1);
    }
  }

  end() {
    this.kinds.forEach((m, i) => {
      m.count = this.count[i];
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = m.geometry.getAttribute('paint').needsUpdate = m.geometry.getAttribute('roof').needsUpdate = true;
    });
    this.blobs.count = this.under;
    this.blobs.instanceMatrix.needsUpdate = true;
  }
}
