/**
 * Draws what stands around the player in sets, and what has been knocked over there: café tables, chairs, parasols and
 * vending carts, and on some days the roadworks (worksKit.ts).
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DynamicDrawUsage, Euler, IcosahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, type Scene } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAKES, type Breakable } from './breakable.ts';
import { cartoon, light, vivid } from './light.ts';
import type { CafeSet, Cafes, SetKind } from './cafes.ts';
import type { Wrecks } from './wrecks.ts';

/** Colours of parasols, chairs and awnings: one for each café. */
const CLOTH = ['#c93a2e', '#2f6fae', '#2f8a5b', '#e8a92c', '#e6dcc6', '#d8703a', '#7b4a86'];
const METAL = '#5b5f66', PALE = '#d9d6cb', CREAM = '#f3ead6', WOOD = '#8a5a33', DARK = '#34313a', WHITE = '#f6f3ec';

/** Something that stands somewhere. slope: how the ground rises to its front. */
interface Piece { x: number; y: number; z: number; dx: number; dz: number; slope?: number; down?: boolean }
/** A set of things, and what else belongs to it. */
interface Group { x: number; z: number; things: readonly Piece[]; still?: readonly Piece[] }
/** Which shapes there are, how many of each stand around at most, and how far away they are drawn. lookOf: what a thing looks like, and in which colour. Nothing for things from elsewhere. */
export interface Kit<S extends string> {
  shapes: Record<S, () => BufferGeometry[]>; most: Record<S, number>; reach: Record<S, number>;
  within(x: number, z: number, reach: number): Group[];
  lookOf(thing: Piece): { shape: S; tint: number } | undefined;
}
/** So many more of each can lie there. */
const FALLEN = 70;

type Shape = 'table' | 'chair' | 'parasol' | Extract<SetKind, 'chestnuts' | 'ice' | 'flowers'>;
const MOST: Record<Shape, number> = { table: 220, chair: 700, parasol: 130, chestnuts: 12, ice: 12, flowers: 12 };
const REACH: Record<Shape, number> = { table: 170, chair: 150, parasol: 300, chestnuts: 260, ice: 260, flowers: 260 };

/** Paints a part. dyed: it takes the colour of the café instead. blinks: it is a warning lamp. */
export function part(g: BufferGeometry, colour: string, dyed: boolean | ((face: number) => boolean) = false, blinks = false): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g, n = flat.getAttribute('position').count, c = vivid(new Color(colour)), data = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b, (typeof dyed === 'function' ? dyed(Math.floor(i / 3)) : dyed) ? 1 : blinks ? 2 : 0], i * 4);
  flat.deleteAttribute('uv');
  return flat.setAttribute('paint', new BufferAttribute(data, 4));
}
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, colour: string, dyed = false) => part(new BoxGeometry(w, h, d).translate(x, y, z), colour, dyed);
export const tube = (r: number, low: number, h: number, y: number, colour: string, x = 0, z = 0, sides = 8, dyed = false) => part(new CylinderGeometry(r, low, h, sides).translate(x, y, z), colour, dyed);
const wheel = (x: number, z: number, r: number) => [part(new CylinderGeometry(r, r, 0.07, 12).rotateZ(Math.PI / 2).translate(x, r, z), DARK), part(new CylinderGeometry(r * 0.35, r * 0.35, 0.1, 8).rotateZ(Math.PI / 2).translate(x, r, z), PALE)];
/** A small roof in stripes, on two posts. */
const awning = (wide: number, deep: number, y: number, z: number) => {
  const stripes = 6, w = wide / stripes;
  return [...Array.from({ length: stripes }, (_, i) => part(new BoxGeometry(w, 0.05, deep).rotateX(-0.22).translate((i + 0.5) * w - wide / 2, y, z), CREAM, i % 2 === 0)),
    ...Array.from({ length: stripes }, (_, i) => box(w, 0.13, 0.03, (i + 0.5) * w - wide / 2, y - 0.16, z - deep / 2 + 0.01, CREAM, i % 2 === 0))];
};

/** Everything looks towards -z and stands at 0. */
const SHAPES: Record<Shape, () => BufferGeometry[]> = {
  table: () => [tube(0.36, 0.36, 0.045, 0.72, PALE, 0, 0, 12), tube(0.035, 0.035, 0.7, 0.36, METAL, 0, 0, 6), tube(0.05, 0.23, 0.05, 0.025, METAL),
    tube(0.045, 0.032, 0.085, 0.785, WHITE, 0.17, 0.08, 7), tube(0.045, 0.032, 0.085, 0.785, WHITE, -0.16, -0.05, 7), tube(0.035, 0.035, 0.15, 0.82, '#8fb8a6', 0.02, -0.2, 6)],
  chair: () => [box(0.42, 0.05, 0.42, 0, 0.45, 0, WHITE, true), box(0.42, 0.3, 0.045, 0, 0.71, 0.2, WHITE, true), ...[-0.18, 0.18].flatMap((x) => [box(0.04, 0.43, 0.04, x, 0.215, -0.18, METAL), box(0.04, 0.56, 0.04, x, 0.28, 0.2, METAL)])],
  parasol: () => { // eight cloths, every second one in the colour of the café. A flat side to each side of the table, so that nothing sticks into a wall
    const top = new ConeGeometry(1.12, 0.42, 8, 1, true, Math.PI / 8).translate(0, 2.14, 0), under = new ConeGeometry(1.11, 0.36, 8, 1, true, Math.PI / 8).toNonIndexed(), p = under.getAttribute('position'), inside = p.clone();
    for (let i = 0; i < p.count; i += 3) for (const [k, q] of [[0, 0], [1, 2], [2, 1]]) inside.setXYZ(i + k, p.getX(i + q), p.getY(i + q), p.getZ(i + q));
    under.setAttribute('position', inside); under.computeVertexNormals();
    return [part(top.toNonIndexed(), CREAM, (f) => Math.floor(f / 2) % 2 === 0), part(under.translate(0, 2.12, 0), '#b9ae98'), tube(0.03, 0.03, 2.35, 1.17, PALE, 0, 0, 6), tube(0.05, 0.05, 0.09, 2.37, PALE, 0, 0, 6)];
  },
  // a small stove on wheels with a chimney, and chestnuts in paper bags
  chestnuts: () => [box(1.15, 0.5, 0.62, 0, 0.62, 0, '#7c2f27'), box(1.23, 0.06, 0.7, 0, 0.9, 0, METAL), tube(0.27, 0.3, 0.34, 1.08, DARK, -0.2, 0, 10), tube(0.29, 0.29, 0.04, 1.26, METAL, -0.2, 0, 10),
    tube(0.07, 0.07, 0.6, 1.5, METAL, -0.44, 0.12, 7), tube(0.12, 0.09, 0.08, 1.82, DARK, -0.44, 0.12, 7), ...[0.18, 0.32, 0.46].map((x) => part(new ConeGeometry(0.06, 0.2, 6).rotateX(Math.PI).translate(x, 1.03, -0.14), CREAM)),
    part(new IcosahedronGeometry(0.13, 0).scale(1.5, 0.5, 1).translate(0.33, 0.96, 0.14), '#5a2e18'), ...wheel(-0.62, 0, 0.36), ...wheel(0.62, 0, 0.36), box(0.05, 0.05, 0.5, -0.42, 0.86, 0.5, WOOD), box(0.05, 0.05, 0.5, 0.42, 0.86, 0.5, WOOD), box(0.89, 0.05, 0.05, 0, 0.86, 0.75, WOOD)],
  ice: () => [box(1.35, 0.62, 0.68, 0, 0.7, 0, CREAM), box(1.37, 0.16, 0.7, 0, 0.6, 0, WHITE, true), box(1.43, 0.06, 0.76, 0, 1.03, 0, WHITE), ...[-0.36, 0, 0.36].map((x) => tube(0.12, 0.12, 0.05, 1.08, PALE, x, 0.08, 9)),
    ...[-0.62, 0.62].map((x) => tube(0.025, 0.025, 1.1, 1.55, PALE, x, 0.22, 6)), ...awning(1.55, 0.95, 2.1, -0.02), ...wheel(-0.7, 0.05, 0.3), ...wheel(0.7, 0.05, 0.3), box(0.06, 0.38, 0.06, 0, 0.19, -0.25, METAL),
    // a large cone in front, so that everybody knows
    part(new ConeGeometry(0.11, 0.34, 7).rotateX(Math.PI).translate(-0.42, 0.68, -0.42), '#d79a4e'), ...[['#f4a9b8', 0], ['#fff3d8', 0.13]].map(([c, up]) => part(new IcosahedronGeometry(0.12, 1).translate(-0.42, 0.9 + (up as number), -0.42), c as string))],
  flowers: () => [box(1.4, 0.1, 0.8, 0, 0.55, 0, WOOD), box(1.4, 0.1, 0.34, 0, 0.82, 0.22, WOOD), box(1.3, 0.3, 0.05, 0, 0.7, 0.4, WOOD), ...[-0.62, 0.62].map((x) => tube(0.025, 0.025, 1.35, 1.27, WOOD, x, 0.34, 6)), ...awning(1.55, 1, 1.98, 0),
    ...[-0.6, 0.6].flatMap((x) => [box(0.06, 0.5, 0.06, x, 0.25, 0.32, WOOD), ...wheel(x * 1.13, -0.12, 0.3)]),
    ...[[-0.52, 0], [-0.17, 0], [0.17, 0], [0.52, 0], [-0.4, 1], [0, 1], [0.4, 1]].flatMap(([x, row], i) => {
      const y = row ? 0.87 : 0.6, z = row ? 0.22 : -0.18, bloom = ['#e2453c', '#f2c230', '#f08bb0', '#f7f1e6', '#a45bb5', '#ef7d2f', '#e2453c'][i];
      return [tube(0.12, 0.09, 0.2, y + 0.1, METAL, x, z, 7), part(new IcosahedronGeometry(0.17, 0).scale(1, 0.6, 1).translate(x, y + 0.27, z), '#4d8a45'), part(new IcosahedronGeometry(0.17, 1).scale(1, 0.75, 1).translate(x, y + 0.38, z), bloom)];
    })],
};
const shapeOf = (t: Breakable, s: CafeSet): Shape => (t.make === 'cart' ? (s.kind as Shape) : (t.make as Shape));
export function cafeKit(cafes: Cafes): Kit<Shape> {
  const looks = new Map<unknown, { shape: Shape; tint: number }>(cafes.all.flatMap((s) => s.things.map((t) => [t, { shape: shapeOf(t, s), tint: s.tint }] as const)));
  return { shapes: SHAPES, most: MOST, reach: REACH, within: (x, z, reach) => cafes.within(x, z, reach), lookOf: (t) => looks.get(t) };
}

export class Furniture<S extends string> {
  private kit: Kit<S>;
  private names: S[];
  private meshes = {} as Record<S, InstancedMesh>;
  private dyes = CLOTH.map((c) => vivid(new Color(c)));
  private standing = {} as Record<S, number>;
  private at = { x: Infinity, z: 0, changes: -1 };
  private share = 1;

  constructor(scene: Scene, kit: Kit<S>) {
    this.kit = kit;
    this.names = Object.keys(kit.shapes) as S[];
    const material = new MeshLambertMaterial({ flatShading: true, vertexColors: true });
    material.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 paint;\nvarying float vLamp;').replace('#include <color_vertex>', '#include <color_vertex>\nvLamp = paint.a - 1.0;\nvColor.rgb = paint.a == 1.0 ? instanceColor.rgb : paint.rgb;');
      shader.uniforms.moment = light.moment;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float moment;\nvarying float vLamp;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vLamp > 0.5) totalEmissiveRadiance += vColor.rgb * (fract(moment * 1.1) < 0.5 ? 1.6 : 0.1);');
    };
    cartoon(material);
    for (const name of this.names) {
      const g = mergeGeometries(kit.shapes[name]().map((p) => { p.computeVertexNormals(); return p; }))!;
      g.setAttribute('color', new BufferAttribute(new Float32Array(g.getAttribute('position').count * 3), 3)); // so that the shader has a colour at all
      const m = (this.meshes[name] = new InstancedMesh(g, material, kit.most[name] + FALLEN));
      m.setColorAt(0, this.dyes[0]);
      m.setMatrixAt(0, new Matrix4().makeScale(0, 0, 0));
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.count = 1; // drawn once at no size, so that the graphics card is ready
      m.frustumCulled = false; m.receiveShadow = true;
      scene.add(m);
    }
    this.setLowDetail(false);
  }

  setLowDetail(low: boolean) { this.share = low ? 0.55 : 1; this.refresh(); for (const name of this.names) this.meshes[name].castShadow = !low; }
  /** Other things stand there now. */
  refresh() { this.at.x = Infinity; }

  /** x, z: where the camera is. */
  draw(x: number, z: number, wrecks: Wrecks) {
    const { meshes, standing, at, kit, dyes } = this;
    if (Math.hypot(x - at.x, z - at.z) > 15 || at.changes !== wrecks.changes) { this.at = { x, z, changes: wrecks.changes }; this.gather(x, z); }
    const added = {} as Record<S, number>, m = new Matrix4(), foot = new Vector3(), one = new Vector3(1, 1, 1);
    let any = false;
    for (const w of wrecks.all) {
      const look = kit.lookOf(w.thing);
      if (!look) continue;
      const { shape: name, tint } = look, i = standing[name] + (added[name] ??= 0);
      if (i >= kit.most[name] + FALLEN) continue;
      added[name]++; any = true;
      meshes[name].setMatrixAt(i, m.compose(foot.set(w.foot.x, w.foot.y, w.foot.z), w.turn, one));
      meshes[name].setColorAt(i, dyes[tint % dyes.length]);
    }
    if (!any && !this.fell) return;
    this.fell = any;
    for (const name of this.names) if (added[name] || meshes[name].count !== standing[name]) this.show(name, standing[name] + (added[name] ?? 0));
  }
  private fell = false;

  private show(name: S, count: number) {
    const m = this.meshes[name];
    m.count = count; m.visible = count > 0;
    m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true;
  }

  /** Finds what stands around a place, the closest first where there is too much. */
  private gather(x: number, z: number) {
    const { meshes, standing, share, kit, dyes } = this, m = new Matrix4(), turn = new Quaternion(), lean = new Euler(0, 0, 0, 'YXZ'), foot = new Vector3(), one = new Vector3(1, 1, 1);
    for (const name of this.names) standing[name] = 0;
    const near = kit.within(x, z, 300 * share + 15).map((s) => ({ s, d: Math.hypot(s.x - x, s.z - z) })).sort((a, b) => a.d - b.d);
    for (const { s } of near) for (const list of [s.things, s.still ?? []]) for (const t of list) {
      const look = kit.lookOf(t);
      if (!look || t.down) continue;
      const { shape: name, tint } = look;
      if (standing[name] >= kit.most[name] || Math.hypot(t.x - x, t.z - z) > kit.reach[name] * share + 15) continue;
      const i = standing[name]++;
      meshes[name].setMatrixAt(i, m.compose(foot.set(t.x, t.y, t.z), turn.setFromEuler(lean.set(Math.atan(t.slope ?? 0), Math.atan2(-t.dx, -t.dz), 0)), one));
      meshes[name].setColorAt(i, dyes[tint % dyes.length]);
    }
    for (const name of this.names) this.show(name, standing[name]);
  }
}
/** For the tests: how large each shape is. */
export const sizes = () => Object.fromEntries((Object.keys(SHAPES) as Shape[]).map((name) => { const g = mergeGeometries(SHAPES[name]())!; g.computeBoundingBox(); return [name, { ...g.boundingBox!, triangles: g.getAttribute('position').count / 3, tall: MAKES[name in MAKES ? (name as 'table') : 'cart'].tall }]; }));
