import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, ShaderMaterial } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cartoon, lampsLit, vivid } from '../city/light.ts';
import type { Owned } from '../game/upgrades.ts';
import type { SpecialId } from '../game/items.ts';
import { Cargo, type State } from './cargo.ts';
import { COLOURS as PAINTS, FACTORY, type ColourId } from './colours.ts';
import { patterned } from './patterns.ts';
import { body, DESIGNS, shade, tuned, wheel } from './shapes.ts';
import { between, Shell, type Part } from './shell.ts';
import { FIRST, VEHICLES, type VehicleId } from './vehicles.ts';

/** How much the car shines without any light, so that it stands out in the shade. */
const SHINE = 0.16;
function paintOf(hex: number, shine?: number, strength = 1, before?: (m: MeshLambertMaterial) => void) {
  const color = vivid(new Color(hex)), m = new MeshLambertMaterial({ color, emissive: shine ?? color.clone().multiplyScalar(SHINE), emissiveIntensity: strength, flatShading: true });
  before?.(m);
  cartoon(m);
  return m;
}

const COLOURS: Record<Part, number> = {
  paint: PAINTS[FACTORY], roof: PAINTS[FACTORY], trim: 0x26262a, bumper: 0x43444b, glass: 0x1b2630, glint: 0x44606e, metal: 0xb9bcc0, lamp: 0xfff3d6, amber: 0xe88a24, tail: 0x5e0f14, reverse: 0xd9d6cc, plate: 0xf2f0e6, card: 0xc9955a, tape: 0xe8cf9e,
};

/** Draws what the player drives, see shapes.ts. */
export class CarModel {
  readonly root = new Group();
  private body = new Group();
  private wheels: { steer: Group; spin: Group; front: boolean; side: number }[] = [];
  /** Gives the roof a pattern, or takes it away. The colour below it is set by colour(). */
  pattern!: (id: ColourId) => void;
  private paints = Object.fromEntries(Object.entries(COLOURS).map(([k, c]) => [k, k === 'lamp' ? paintOf(c, 0xffe0a0, 0.5) : k === 'tail' ? paintOf(c, 0xff2a14, 0.15) : k === 'reverse' ? paintOf(c, 0xfff6e0, 0.1) : k === 'roof' ? paintOf(c, undefined, 1, (m) => { this.pattern = patterned(m, vivid); }) : paintOf(c)])) as Record<Part, MeshLambertMaterial>;
  /** Soft patch under the car, used instead of a real shadow at low quality. */
  private blob = new Mesh(new PlaneGeometry(2.5, 4.9).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 p; void main() { vec2 q = smoothstep(1.0, 0.55, abs(p)); gl_FragColor = vec4(0.03, 0.03, 0.06, 0.6 * q.x * q.y); }',
  }));
  /** Nobody sees this simple closed shape inside the car, but it casts the shadow of all of it. */
  private shade = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: DoubleSide }));
  private shell = new Group();
  private rack = new Group();
  private extras = new Group();
  private boxes: Group[] = [];
  /** The special package, and how high the roof is there. */
  private cargo = new Cargo();
  private roof = 0;
  private roll = 0;
  private pitch = 0;
  private low = false;
  /** Which of them it is now. */
  id: VehicleId = FIRST;

  constructor() {
    this.root.rotation.order = 'YXZ';
    this.shade.castShadow = this.shade.userData.shadow = true;
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const steer = new Group(), spin = new Group();
      steer.add(spin);
      this.root.add(steer);
      this.wheels.push({ steer, spin, front: z < 0, side: x });
    }
    this.body.add(this.shell, this.shade, this.rack, this.extras, this.cargo.root, this.cargo.window);
    this.blob.position.y = 0.02;
    this.blob.visible = false;
    this.root.add(this.body, this.blob);
    this.change(this.id);
    this.fit({});
  }

  /** Another car or van. Call fit() afterwards. */
  change(id: VehicleId) {
    this.id = id;
    const d = DESIGNS[id], { body: [wide, long] } = VEHICLES[id];
    this.strip(this.shell);
    this.dress(this.shell, body(d), false);
    this.shade.geometry.dispose();
    this.shade.geometry = mergeGeometries(shade(d).map((s) => hull(s.outline, s.low, s.high)));
    this.blob.scale.set(wide / 0.8, 1, long / 1.95);
    for (const w of this.wheels) w.steer.position.set(w.side * d.wheel.x, d.wheel.radius, (w.front ? -1 : 1) * d.wheel.z);
    // bars across the roof, with room for the packages
    this.boxes = [];
    this.strip(this.rack);
    const bars = new Shell(), [at, apart] = d.rack, z0 = at - apart, z1 = at + apart, roof = (d.rows[13][1] + d.rows[14][1]) / 2 + (id === 'van' || id === 'bigVan' ? 0 : 0.023), half = between(d.width, roof);
    this.roof = roof + (id === 'van' || id === 'bigVan' ? 0.02 : 0.01);
    this.cargo.root.position.z = at - 0.29; // the packages on the rack are behind it
    const [pane] = d.windows, sill = (pane[0][1] + pane[pane.length - 1][1]) / 2;
    this.cargo.window.position.set(between(d.width, sill) - 0.02, sill, (pane[0][0] + 2 * pane[pane.length - 1][0]) / 3 - 0.06);
    this.cargo.window.scale.setScalar(Math.max(1, VEHICLES[id].roof / 1.45)); // or nobody could see them behind a van
    for (const z of [z0, z1]) {
      bars.box('trim', 2 * half + 0.04, 0.05, 0.08, 0, roof + 0.112, z);
      for (const s of [-1, 1]) bars.box('trim', 0.07, 0.14, 0.1, s * (half - 0.05), roof + 0.052, z);
    }
    for (const s of [-1, 1]) bars.box('metal', 0.05, 0.05, 2 * apart + 0.4, s * (half - 0.1), roof + 0.152, at);
    this.dress(this.rack, bars);
    for (const [x, z, w, tall, l] of [[-0.2, 0.29, 0.56, 0.3, 0.5], [0.26, 0.23, 0.3, 0.22, 0.42], [0.02, -0.29, 0.72, 0.2, 0.44]]) {
      const parcel = new Shell(), box = new Group();
      parcel.box('card', w, tall, l, x, roof + 0.177 + tall / 2, at + z);
      parcel.box('tape', 0.07, tall + 0.01, l + 0.01, x, roof + 0.177 + tall / 2, at + z);
      this.dress(box, parcel);
      this.rack.add(box);
      this.boxes.push(box);
    }
  }

  /** Has it painted, in a colour such as 0xc8452e. */
  colour(hex: number) {
    for (const { color, emissive } of [this.paints.paint, this.paints.roof]) emissive.copy(vivid(color.set(hex))).multiplyScalar(SHINE);
  }

  /** Fills a group with a shape: one mesh for each of its colours. */
  private dress(group: Group, shell: Shell, shadow = true) {
    for (const part of shell.parts.keys()) {
      const m = new Mesh(shell.geometry(part), this.paints[part]);
      m.receiveShadow = true;
      m.castShadow = shadow && !this.low;
      m.userData.shadow = shadow;
      group.add(m);
    }
  }
  private strip(group: Group) {
    group.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
    group.clear();
  }

  /** Shows what the workshop did: better wheels, a wider exhaust and a spoiler, and the rack. */
  fit({ tyres = 0, engine = 0, rack = 0 }: Owned) {
    this.strip(this.extras);
    this.dress(this.extras, tuned(DESIGNS[this.id], engine));
    const shape = wheel(DESIGNS[this.id], tyres > 1);
    for (const w of this.wheels) {
      this.strip(w.spin);
      this.dress(w.spin, shape);
      w.spin.scale.x = w.side;
    }
    this.rack.visible = rack > 0;
    this.cargo.root.position.y = this.roof + (rack ? 0.15 : 0);
  }

  /** packages: how many are on board. Those that do not fit inside travel on the roof, if it has a rack. A special one always does. */
  carry(packages: number, special: SpecialId | null = null) {
    this.cargo.show(special, this.low);
    const outside = packages - VEHICLES[this.id].inside - (special ? 1 : 0);
    for (const [i, b] of this.boxes.entries()) b.visible = i < outside && !(special && i === 2); // the last one has the same place
  }

  setLowDetail(low: boolean) {
    this.low = low;
    this.shade.visible = !low;
    this.root.traverse((o) => { if (o !== this.blob) o.castShadow = !low && !!o.userData.shadow; });
    this.blob.visible = low;
  }

  /** shine: how bright the lamps of a tunnel are here, see tunnelLamps.ts. */
  update(dt: number, s: { speed: number; slope: number; bank: number; lift: number; steer: number; forward: number; side: number; braking: boolean; shine?: number; special?: State | null }) {
    const ease = 1 - Math.exp(-9 * dt), tall = VEHICLES[this.id].roof / 1.44; // tall ones lean more
    this.roll += (Math.max(-0.075, Math.min(0.075, s.side * 0.007)) * tall - this.roll) * ease;
    this.pitch += (Math.max(-0.045, Math.min(0.045, s.forward * 0.004)) - this.pitch) * ease;
    this.cargo.update(dt, s.side, s.special ?? null);
    this.root.rotation.x = Math.atan(s.slope);
    this.root.rotation.z = Math.atan(s.bank);
    this.body.position.y = s.lift;
    this.body.rotation.set(this.pitch, 0, this.roll);
    for (const w of this.wheels) {
      w.spin.rotation.x -= (s.speed / DESIGNS[this.id].wheel.radius) * dt;
      if (w.front) w.steer.rotation.y = -s.steer;
    }
    const night = lampsLit(), shine = 1 + 2.6 * (s.shine ?? 0);
    for (const m of Object.values(this.paints)) m.emissiveIntensity = shine;
    this.paints.tail.emissiveIntensity = s.braking ? 2.5 : night ? 0.7 : 0.15;
    this.paints.lamp.emissiveIntensity = night ? 1.5 : 0.5;
    this.paints.reverse.emissiveIntensity = s.speed < -0.2 ? 1.2 : 0.1;
  }
}

/** A closed shape made by giving a side outline some width. */
export function hull(outline: [number, number][], low: number, high: number) {
  const top = Math.max(...outline.map((p) => p[1])), bottom = Math.min(...outline.map((p) => p[1]));
  const half = (y: number) => low + ((high - low) * (y - bottom)) / (top - bottom);
  const v: number[] = [], n = outline.length;
  const p = (i: number, s: number) => [s * half(outline[i % n][1]), outline[i % n][1], outline[i % n][0]];
  for (let i = 0; i < n; i++) v.push(...p(i, -1), ...p(i, 1), ...p(i + 1, 1), ...p(i, -1), ...p(i + 1, 1), ...p(i + 1, -1));
  for (let i = 1; i < n - 1; i++) v.push(...p(0, 1), ...p(i + 1, 1), ...p(i, 1), ...p(0, -1), ...p(i, -1), ...p(i + 1, -1));
  // make every face point outwards
  const cy = (top + bottom) / 2, cz = outline.reduce((s, q) => s + q[0], 0) / n;
  for (let i = 0; i < v.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx2, cy2, cz2] = v.slice(i, i + 9);
    const nx = (by - ay) * (cz2 - az) - (bz - az) * (cy2 - ay), ny = (bz - az) * (cx2 - ax) - (bx - ax) * (cz2 - az), nz = (bx - ax) * (cy2 - ay) - (by - ay) * (cx2 - ax);
    if (nx * (ax + bx + cx2) + ny * (ay + by + cy2 - 3 * cy) + nz * (az + bz + cz2 - 3 * cz) < 0) {
      for (let k = 0; k < 3; k++) [v[i + 3 + k], v[i + 6 + k]] = [v[i + 6 + k], v[i + 3 + k]];
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  g.computeVertexNormals();
  return g;
}
