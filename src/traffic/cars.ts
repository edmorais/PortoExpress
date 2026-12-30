/** Draws all other cars, the buses and the trams. Every kind is one shape, drawn many times with other colours. */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, InstancedBufferAttribute, InstancedMesh, MeshLambertMaterial, PlaneGeometry, ShaderMaterial, type Object3D, type PerspectiveCamera, type Scene } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hull } from '../car/model.ts';
import { cartoon, vivid } from '../city/light.ts';
import type { TunnelLamps } from '../city/tunnelLamps.ts';
import type { Body } from './traffic.ts';

/** How many of every kind there is room for: cars, then buses, the pieces of the metro, old trams, what brings them the current, and the funicular. */
const MOST = [160, 160, 160, 160, 30, 40, 80, 40, 24, 40, 24, 1, 1];
const BLOBS = 200;
/** What a triangle is part of. Paint and roof have the colours of the car itself, the others are always the same. */
const PAINT = 0, ROOF = 1, GLASS = 2, TRIM = 3, HUB = 4, LAMP = 5, TAIL = 6, PLATE = 7, PANE = 8;
/** PANE: windows of buses and trams, which have light inside at night. */
const PARTS = [0, 0, 0x1b2630, 0x26262a, 0xb9bcc0, 0xfff3d6, 0x7a1510, 0xf2f0e6, 0x2a3a47];
/** Quieter colours than those of the player's car. */
const PAINTS = [0xd8d5cc, 0xa3a9b0, 0x4a4f57, 0x23252b, 0x2c3e66, 0x3f7cab, 0x3d6b52, 0xc9b489, 0xd9a13a, 0x7c2b3a];
/** Body and second colour of everything that is not private: taxis, two kinds of bus, the metro, the old trams and the funicular. */
const LIVERIES = { taxi: [0x23252b, 0x7fc9a2], city: [0xe9e4d6, 0x2f6f9f], country: [0xe9e4d6, 0x5f8f4a], metro: [0xeceae4, 0xe0a92e], old: [0x8a4a2b, 0xf0dfb4], lift: [0xe4e2da, 0xb03a2e] };
type Livery = keyof typeof LIVERIES;
export const BUS = 4, PANTOGRAPH = 9, POLE = 10;
/** Instead of the lights: only the shadow is drawn. */
export const HIDDEN = -1;
/** Height of the roofs of the metro and the old trams. */
export const ROOFS = { metro: 3.2, old: 3.22 };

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

/** Something thin between two points in the middle of a car, seen from the side as z and y. */
function rod(k: number, [z0, y0]: [number, number], [z1, y1]: [number, number], wide: number, x = 0) {
  return part(new BoxGeometry(wide, Math.hypot(z1 - z0, y1 - y0), wide).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(x, (y0 + y1) / 2, (z0 + z1) / 2), k);
}
const row = (from: number, to: number, many: number) => Array.from({ length: many }, (_, i) => from + ((to - from) * i) / (many - 1));

/** A city bus, 11 m long. The doors are on the right. */
function bus() {
  return [
    part(hull([[-5.56, 0.34], [-5.6, 0.6], [-5.57, 1.2], [5.57, 1.2], [5.6, 0.6], [5.58, 0.34]], 1.2, 1.2), PAINT),
    part(hull([[-5.5, 1.17], [-5.36, 2.42], [5.44, 2.42], [5.5, 1.17]], 1.165, 1.13), PANE),
    part(hull([[-5.41, 2.36], [-5.37, 2.86], [-5.2, 2.97], [5.3, 2.97], [5.45, 2.86], [5.47, 2.36]], 1.17, 1.1), PAINT),
    box(ROOF, 2.43, 0.3, 11, 0, 0.78, 0), ...row(-3.7, 5.1, 7).map((z) => box(PAINT, 2.37, 1.18, 0.13, 0, 1.78, z)), rod(PAINT, [-5.5, 1.2], [-5.375, 2.4], 0.08),
    ...[-4.6, 0.75].flatMap((z) => [box(PANE, 0.04, 1.88, 1.2, 1.215, 1.4, z), box(TRIM, 0.04, 1.96, 0.06, 1.235, 1.4, z)]),
    box(LAMP, 1.5, 0.24, 0.06, 0, 2.62, -5.44), box(HUB, 1.6, 0.16, 2.2, 0, 3.04, 2.4),
    ...[-1, 1].flatMap((s) => [box(LAMP, 0.36, 0.17, 0.08, s * 0.86, 0.64, -5.61), box(TAIL, 0.16, 0.5, 0.06, s * 1.02, 0.92, 5.6), box(TRIM, 0.1, 0.36, 0.18, s * 1.36, 2.02, -5.5), box(TRIM, 0.24, 0.05, 0.05, s * 1.22, 2.24, -5.46)]),
    box(TRIM, 2.46, 0.22, 0.13, 0, 0.4, -5.59), box(TRIM, 2.46, 0.22, 0.13, 0, 0.4, 5.59), box(PLATE, 0.5, 0.12, 0.02, 0, 0.72, 5.62), ...wheels(1.15, 2.8, 0.48)];
}

/** The end of a metro train: the cab points to -z, the joint to the next piece is at the back. */
function cab(back: boolean) {
  const light = back ? TAIL : LAMP, out = [
    part(hull([[-3.95, 0.4], [-4, 0.9], [-3.3, 2.2], [-2.92, 3], [-2.6, 3.15], [3.85, 3.15], [3.85, 0.4]], 1.325, 1.325), PAINT),
    part(hull([[-3.945, 1.07], [-3.385, 2.11], [-3.27, 2.05], [-3.83, 1.01]], 1.15, 1.15), PANE),
    box(PANE, 2.69, 0.95, 5.9, 0, 1.95, 0.8), box(ROOF, 2.69, 0.24, 6.8, 0, 1.1, 0.35),
    box(ROOF, 2.725, 2.1, 1.35, 0, 1.52, 0.9), box(PANE, 2.76, 1.15, 0.5, 0, 1.85, 0.57), box(PANE, 2.76, 1.15, 0.5, 0, 1.85, 1.23),
    box(TRIM, 2.3, 0.3, 2.2, 0, 0.27, -0.9), box(TRIM, 2.3, 2.45, 0.4, 0, 1.65, 3.95), box(HUB, 1.7, 0.2, 2.6, 0, 3.22, 1.2),
    box(LAMP, 1.5, 0.22, 0.12, 0, 2.5, -3.2), ...[-1, 1].map((s) => box(light, 0.4, 0.16, 0.12, s * 0.8, 0.74, -3.98))];
  if (back) for (const g of out) g.rotateY(Math.PI);
  return out;
}
/** The pieces between them. */
function carriage() {
  return [
    box(PAINT, 2.65, 2.75, 9.2, 0, 1.775, 0), box(PANE, 2.69, 0.95, 8.7, 0, 1.95, 0), box(ROOF, 2.69, 0.24, 8.7, 0, 1.1, 0),
    ...[-2.2, 2.2].flatMap((z) => [box(ROOF, 2.725, 2.1, 1.35, 0, 1.52, z), box(PANE, 2.76, 1.15, 0.5, 0, 1.85, z - 0.33), box(PANE, 2.76, 1.15, 0.5, 0, 1.85, z + 0.33)]),
    box(TRIM, 2.3, 0.3, 2.4, 0, 0.27, 0), ...[-4.7, 4.7].map((z) => box(TRIM, 2.3, 2.45, 0.3, 0, 1.65, z)), box(HUB, 1.7, 0.2, 2.2, 0, 3.22, -2.8), box(HUB, 1.7, 0.2, 2.2, 0, 3.22, 2.8)];
}
/** An old tram: the same at both ends, only the lights change. */
function old() {
  return [
    part(hull([[-4.05, 0.55], [-4.2, 0.95], [-4.1, 1.42], [4.1, 1.42], [4.2, 0.95], [4.05, 0.55]], 1.02, 1.08), PAINT),
    part(hull([[-4.02, 1.38], [-3.95, 2.4], [3.95, 2.4], [4.02, 1.38]], 1.045, 1.045), PANE),
    ...row(-3.35, 3.35, 8).map((z) => box(ROOF, 2.14, 0.98, 0.13, 0, 1.935, z)), box(ROOF, 2.2, 0.12, 8.08, 0, 1.48, 0), ...[-0.42, 0.42].flatMap((x) => [-1, 1].map((s) => rod(ROOF, [s * 4.02, 1.4], [s * 3.95, 2.38], 0.09, x))),
    part(hull([[-4.1, 2.36], [-4.25, 2.62], [-3.5, 2.78], [3.5, 2.78], [4.25, 2.62], [4.1, 2.36]], 1.08, 1), ROOF),
    part(hull([[-3.1, 2.74], [-2.8, 3.12], [2.8, 3.12], [3.1, 2.74]], 0.62, 0.55), PAINT), box(HUB, 0.4, 0.12, 0.8, 0, 3.16, 0),
    box(TRIM, 1.7, 0.3, 4.4, 0, 0.45, 0), ...[-1, 1].flatMap((s) => [box(TRIM, 1.6, 0.24, 0.3, 0, 0.5, s * 4.02), box(TRIM, 0.5, 0.26, 0.62, 0.86, 0.45, s * 3.45)]),
    part(new CylinderGeometry(0.17, 0.17, 0.12, 9).rotateX(Math.PI / 2).translate(0, 1.0, -4.2), LAMP), part(new CylinderGeometry(0.12, 0.12, 0.12, 9).rotateX(Math.PI / 2).translate(0, 1.0, 4.2), TAIL),
    box(LAMP, 0.9, 0.2, 0.06, 0, 2.58, -4.24), ...wheels(0.72, 1.35, 0.36)];
}
/** What touches the wire. It is 1 m high, and gets stretched to the height that it needs. */
const pantograph = () => [rod(HUB, [-0.5, 0], [0.55, 0.5], 0.09), rod(HUB, [0.55, 0.5], [-0.25, 0.96], 0.07), box(TRIM, 1.5, 0.04, 0.22, 0, 0.97, -0.25), box(TRIM, 0.5, 0.06, 0.7, 0, 0.03, -0.3)];
const pole = () => [rod(TRIM, [0, 0], [3.3, 0.98], 0.07), box(TRIM, 0.3, 0.06, 0.6, 0, 0.03, 0)];

/** The cabin of the funicular, with large windows on all sides. Its floor is at 0, and it is the same at both ends. */
const cabin = () => [
  box(ROOF, 2.3, 0.5, 5.2, 0, 0.25, 0), box(PANE, 2.2, 1.5, 5.1, 0, 1.2, 0), box(PAINT, 2.3, 0.3, 5.2, 0, 2.05, 0), box(HUB, 1.5, 0.12, 3.6, 0, 2.26, 0),
  ...[-1, 1].flatMap((s) => [...row(-2.525, 2.525, 5).map((z) => box(PAINT, 0.12, 1.54, 0.12, s * 1.075, 1.2, z)), box(PAINT, 0.1, 1.54, 0.12, s * 0.4, 1.2, 2.525), box(PAINT, 0.1, 1.54, 0.12, s * 0.4, 1.2, -2.525), box(LAMP, 0.3, 0.14, 0.06, s * 0.8, 0.3, -2.62), box(LAMP, 0.3, 0.14, 0.06, s * 0.8, 0.3, 2.62)])];
/** What it stands on: a frame on four small wheels, with props that hold the cabin up on the slope. */
const frame = () => [box(TRIM, 1.7, 0.22, 4.8, 0, 0.42, 0), box(TRIM, 1.2, 0.5, 1.2, 0, 0.7, 1.6), box(TRIM, 1.2, 0.3, 1, 0, 0.6, 0), ...[-0.57, 0.57].flatMap((x) => [-1.7, 1.7].map((z) => part(new CylinderGeometry(0.24, 0.24, 0.12, 9).rotateZ(Math.PI / 2).translate(x, 0.24, z), HUB)))];

/** One for each kind: hatchback, saloon, van, taxi, bus, the front, middle and back of the metro, old tram, pantograph, pole, and the cabin and the frame of the funicular. Parts that lie on each other are at least 12 mm apart, or they would flicker. */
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
  return [hatch, saloon(false), van, saloon(true), bus(), cab(false), carriage(), cab(true), old(), pantograph(), pole(), cabin(), frame()].map((l) => { const g = mergeGeometries(l); g.computeVertexNormals(); return g; });
}

export class Cars {
  private kinds: InstancedMesh[];
  private blobs: InstancedMesh;
  private paints = PAINTS.map((c) => vivid(new Color(c)));
  private liveries = Object.fromEntries(Object.entries(LIVERIES).map(([k, l]) => [k, l.map((c) => vivid(new Color(c)))])) as Record<Livery, Color[]>;

  constructor(scene: Scene) {
    const material = new MeshLambertMaterial({ flatShading: true }), colours = PARTS.map((c) => vivid(new Color(c)));
    material.onBeforeCompile = (shader) => {
      shader.uniforms.parts = { value: colours };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
attribute float part; attribute vec4 paint, roof; uniform vec3 parts[${PARTS.length}]; uniform float dark; varying vec3 vTint, vGlow;`).replace('#include <begin_vertex>', `#include <begin_vertex>
if (paint.a < 0.0) transformed = vec3(0.0); // HIDDEN: nothing is left of it. Shadows are drawn without this
int which = int(part + 0.5);
vTint = which == ${PAINT} ? paint.rgb : which == ${ROOF} ? roof.rgb : parts[which];
vGlow = vTint * 0.16;
#ifdef NIGHT
  vGlow = vTint * mix(0.16, 0.03, dark);
  float on = paint.a > 0.5 ? min(1.0, dark * 4.0) : 0.0;
  if (which == ${LAMP}) vGlow = mix(vGlow, vec3(1.0, 0.87, 0.6) * 1.6, on);
  if (which == ${TAIL}) vGlow = mix(vGlow, vec3(0.75, 0.05, 0.03), on);
  if (which == ${PANE}) vGlow = mix(vGlow, vec3(1.0, 0.8, 0.46) * 0.75, on);
#endif
vGlow += vTint * roof.a * 0.42; // the lamps of a tunnel
if (paint.a > 1.5 && which == ${TAIL}) vGlow = vec3(2.2, 0.12, 0.05);`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint, vGlow;').replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;');
    };
    cartoon(material);
    this.kinds = shapes().map((g, kind) => {
      g.setAttribute('paint', new InstancedBufferAttribute(new Float32Array(MOST[kind] * 4), 4));
      g.setAttribute('roof', new InstancedBufferAttribute(new Float32Array(MOST[kind] * 4), 4));
      const m = new InstancedMesh(g, material, MOST[kind]);
      m.receiveShadow = true;
      return m;
    });
    // a soft patch under every car, used instead of real shadows at low quality
    this.blobs = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.03, 0), new ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 p; void main() { vec2 q = smoothstep(1.0, 0.55, abs(p)); gl_FragColor = vec4(0.03, 0.03, 0.06, 0.6 * q.x * q.y); }',
    }), BLOBS);
    for (const m of [...this.kinds, this.blobs] as Object3D[]) { m.frustumCulled = false; scene.add(m); }
    this.setLowDetail(false);
  }

  setLowDetail(low: boolean) {
    for (const m of this.kinds) m.castShadow = !low;
    this.blobs.visible = low;
  }

  /** Set once: the lamps in tunnels, which shine on the cars below them. */
  tunnels?: TunnelLamps;
  private count = MOST.map(() => 0);
  private under = 0;
  begin(camera: PerspectiveCamera) { camera.updateMatrixWorld(); this.count.fill(0); this.under = 0; }

  /** Adds a car to the picture, if the camera can see it or its shadow. lights: 0 parked, 1 driving, 2 braking, or HIDDEN. lift, tall: what reaches from a roof to the wire. */
  add(c: Body & { kind: number; paint?: number; slope: number }, lights: number, camera: PerspectiveCamera, kind = c.kind, lift = 0, tall = 1) {
    const e = camera.matrixWorld.elements, dx = c.x - e[12], dz = c.z - e[14], i = this.count[kind];
    if (dx * -e[8] + dz * -e[10] < -14 || i >= MOST[kind]) return;
    this.count[kind]++;
    const m = this.kinds[kind], a = m.instanceMatrix.array, o = i * 16, s = Math.sin(c.yaw), k = Math.cos(c.yaw), long = 1 / Math.hypot(1, c.slope), up = c.slope * long;
    // to the right, up and back
    a[o] = k; a[o + 1] = 0; a[o + 2] = -s; a[o + 3] = 0;
    a[o + 4] = s * up * tall; a[o + 5] = long * tall; a[o + 6] = k * up * tall; a[o + 7] = 0;
    a[o + 8] = s * long; a[o + 9] = -up; a[o + 10] = k * long; a[o + 11] = 0;
    a[o + 12] = c.x + s * up * lift; a[o + 13] = c.y + long * lift; a[o + 14] = c.z + k * up * lift; a[o + 15] = 1;
    const livery = kind === 3 ? this.liveries.taxi : kind === BUS ? this.liveries[c.paint! % 4 ? 'city' : 'country'] : kind === 8 ? this.liveries.old : kind > POLE ? this.liveries.lift : kind > BUS ? this.liveries.metro : null;
    const body = livery ? livery[0] : this.paints[c.paint!], roof = livery ? livery[1] : body;
    const paint = m.geometry.getAttribute('paint').array, top = m.geometry.getAttribute('roof').array;
    paint[i * 4] = body.r; paint[i * 4 + 1] = body.g; paint[i * 4 + 2] = body.b; paint[i * 4 + 3] = lights;
    top[i * 4] = roof.r; top[i * 4 + 1] = roof.g; top[i * 4 + 2] = roof.b; top[i * 4 + 3] = this.tunnels?.shine(c.x, c.z, c.y) ?? 0;
    if (this.blobs.visible && !lift && this.under < BLOBS && Math.hypot(dx, dz) < 120) {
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
