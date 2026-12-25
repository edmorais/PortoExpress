import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, Mesh, MeshLambertMaterial, PlaneGeometry, ShaderMaterial } from 'three';
import { cartoon, vivid } from '../city/light.ts';

/** A colour of the car. Without light of its own it still shines a little, so that the car stands out in the shade. */
function paintOf(hex: number, shine?: number, strength = 1) {
  const color = vivid(new Color(hex)), m = new MeshLambertMaterial({ color, emissive: shine ?? color.clone().multiplyScalar(0.16), emissiveIntensity: strength, flatShading: true });
  cartoon(m);
  return m;
}

/** Placeholder car: an original small three-door hatchback. Faces -z. */
export class CarModel {
  readonly root = new Group();
  private body = new Group();
  private wheels: { steer: Group; spin: Mesh; front: boolean }[] = [];
  private brakeLights = paintOf(0x7a1510, 0xff2a14, 0.15);
  /** Soft patch under the car, used instead of a real shadow at low quality. */
  private blob = new Mesh(new PlaneGeometry(2.5, 4.9).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 p; void main() { vec2 q = smoothstep(1.0, 0.55, abs(p)); gl_FragColor = vec4(0.03, 0.03, 0.06, 0.6 * q.x * q.y); }',
  }));
  private rack = new Group();
  private boxes: Mesh[] = [];
  private roll = 0;
  private pitch = 0;

  constructor() {
    this.root.rotation.order = 'YXZ';
    const paint = paintOf(0xc8452e), glass = paintOf(0x1b2630), trim = paintOf(0x26262a), metal = paintOf(0xb9bcc0), lamp = paintOf(0xfff3d6, 0xffe0a0, 0.5);
    const add = (g: BufferGeometry, m: MeshLambertMaterial, x = 0, y = 0, z = 0) => {
      const mesh = new Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      this.body.add(mesh);
    };
    // outline from nose to tail: [z, height], and half the width at the bottom and top
    add(hull([[-1.92, 0.34], [-1.94, 0.62], [-1.8, 0.76], [-0.95, 0.92], [1.72, 0.96], [1.86, 0.82], [1.88, 0.34]], 0.8, 0.77), paint);
    add(hull([[-0.95, 0.9], [-0.22, 1.36], [1.32, 1.38], [1.74, 0.94]], 0.755, 0.6), glass);
    add(hull([[-0.24, 1.345], [-0.12, 1.42], [1.24, 1.43], [1.36, 1.36]], 0.63, 0.6), paint);
    for (const s of [-1, 1]) {
      add(new BoxGeometry(0.05, 0.5, 0.1), paint, s * 0.685, 1.14, 0.42);
      add(new BoxGeometry(0.02, 0.07, 3.5), trim, s * 0.8, 0.56, 0);
      add(new BoxGeometry(0.14, 0.12, 0.1), trim, s * 0.84, 0.98, -0.6);
      add(new BoxGeometry(0.34, 0.15, 0.06), lamp, s * 0.54, 0.63, -1.92);
      add(new BoxGeometry(0.16, 0.34, 0.06), this.brakeLights, s * 0.68, 0.76, 1.86);
    }
    add(new BoxGeometry(1.62, 0.2, 0.14), trim, 0, 0.4, -1.92);
    add(new BoxGeometry(1.62, 0.2, 0.14), trim, 0, 0.4, 1.87);
    add(new BoxGeometry(0.46, 0.11, 0.02), paintOf(0xf2f0e6), 0, 0.6, 1.89);

    const tyre = new CylinderGeometry(0.29, 0.29, 0.18, 14).rotateZ(Math.PI / 2);
    const hub = new BoxGeometry(0.19, 0.3, 0.1);
    for (const [x, z] of [[-0.74, -1.2], [0.74, -1.2], [-0.74, 1.2], [0.74, 1.2]]) {
      const steer = new Group(), spin = new Mesh(tyre, trim);
      const cap = new Mesh(hub, metal);
      spin.castShadow = spin.receiveShadow = cap.castShadow = cap.receiveShadow = true;
      spin.add(cap);
      steer.position.set(x, 0.29, z);
      steer.add(spin);
      this.root.add(steer);
      this.wheels.push({ steer, spin, front: z < 0 });
    }
    // bars across the roof, with room for the packages
    const card = paintOf(0xc9955a), tape = paintOf(0xe8cf9e), on = (g: BufferGeometry, m: MeshLambertMaterial, x: number, y: number, z: number, to: Mesh | Group = this.rack) => {
      const mesh = new Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      to.add(mesh);
      return mesh;
    };
    for (const z of [0.12, 1.02]) {
      on(new BoxGeometry(1.24, 0.05, 0.08), trim, 0, 1.51, z);
      for (const s of [-1, 1]) on(new BoxGeometry(0.07, 0.12, 0.1), trim, s * 0.55, 1.46, z);
    }
    for (const s of [-1, 1]) on(new BoxGeometry(0.05, 0.05, 1.3), metal, s * 0.5, 1.55, 0.57);
    for (const [x, z, wide, tall, long] of [[-0.2, 0.86, 0.56, 0.3, 0.5], [0.26, 0.8, 0.3, 0.22, 0.42], [0.02, 0.28, 0.72, 0.2, 0.44]]) {
      const box = on(new BoxGeometry(wide, tall, long), card, x, 1.575 + tall / 2, z);
      on(new BoxGeometry(wide + 0.01, tall + 0.01, 0.07), tape, 0, 0, 0, box);
      this.boxes.push(box);
    }
    this.rack.visible = false;
    this.body.add(this.rack);
    this.blob.position.y = 0.02;
    this.blob.visible = false;
    this.root.add(this.body, this.blob);
  }

  /** rack: whether there is one. packages: how many are in the car. All but one of them travel on the roof. */
  carry(rack: boolean, packages: number) {
    this.rack.visible = rack;
    for (const [i, b] of this.boxes.entries()) b.visible = i < packages - 1;
  }

  setLowDetail(low: boolean) {
    this.root.traverse((o) => { if (o !== this.blob) o.castShadow = !low; });
    this.blob.visible = low;
  }

  update(dt: number, s: { speed: number; slope: number; bank: number; lift: number; steer: number; forward: number; side: number; braking: boolean }) {
    const ease = 1 - Math.exp(-9 * dt);
    this.roll += (Math.max(-0.075, Math.min(0.075, s.side * 0.007)) - this.roll) * ease;
    this.pitch += (Math.max(-0.045, Math.min(0.045, s.forward * 0.004)) - this.pitch) * ease;
    this.root.rotation.x = Math.atan(s.slope);
    this.root.rotation.z = Math.atan(s.bank);
    this.body.position.y = s.lift;
    this.body.rotation.set(this.pitch, 0, this.roll);
    for (const w of this.wheels) {
      w.spin.rotation.x -= (s.speed / 0.29) * dt;
      if (w.front) w.steer.rotation.y = -s.steer;
    }
    this.brakeLights.emissiveIntensity = s.braking ? 2.5 : 0.15;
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
