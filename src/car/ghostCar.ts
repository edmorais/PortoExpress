import { BufferAttribute, BufferGeometry, Color, Matrix4, Mesh, MeshBasicMaterial, ShaderMaterial } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Pose } from '../game/ghost.ts';
import { body, DESIGNS, wheel } from './shapes.ts';
import type { Part, Shell } from './shell.ts';
import type { VehicleId } from './vehicles.ts';

/** How light each part is. All others are like the paint. */
const TONES: Partial<Record<Part, number>> = { glass: 0.25, glint: 0.4, trim: 0.3, bumper: 0.45, metal: 0.8 };

/** The player's best try so far, driving along: like something made of light, and nothing can touch it. */
export class GhostCar {
  readonly root: Mesh<BufferGeometry, ShaderMaterial>;
  /** Leaves only how far away it is. Then nothing of its inside shows through, and it gets ink lines like everything else. */
  private shape = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ colorWrite: false, transparent: true }));
  private id: VehicleId | null = null;

  constructor() {
    this.root = new Mesh(new BufferGeometry(), new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { colour: { value: new Color(0x3fe0f0) }, there: { value: 0 } },
      vertexShader: `attribute float tone; varying float t; varying vec3 n, v;
        void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); t = tone; n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }`,
      // brightest where the surface turns away
      fragmentShader: `varying float t; varying vec3 n, v; uniform vec3 colour; uniform float there;
        void main() {
          float edge = pow(1.0 - abs(dot(normalize(n), normalize(v))), 1.6);
          gl_FragColor = vec4(mix(colour * (0.3 + 0.7 * t), vec3(1.0), 0.1 + 0.75 * edge), there * (0.6 + 0.3 * edge));
          #include <colorspace_fragment>
        }`,
    }));
    this.root.rotation.order = 'YXZ';
    this.shape.renderOrder = 28; this.root.renderOrder = 29; // before the rings, which are transparent too
    this.root.add(this.shape);
    this.root.visible = false;
  }

  /** What it drives. */
  change(id: VehicleId) {
    if (id === this.id) return;
    this.id = id;
    const d = DESIGNS[id], all: BufferGeometry[] = [];
    const put = (shell: Shell, at?: Matrix4) => {
      for (const part of shell.parts.keys()) {
        const g = shell.geometry(part), n = g.getAttribute('position').count;
        g.setAttribute('tone', new BufferAttribute(new Float32Array(n).fill(TONES[part] ?? 1), 1));
        all.push(at ? g.applyMatrix4(at) : g);
      }
    };
    put(body(d));
    for (const x of [-1, 1]) for (const z of [-1, 1]) put(wheel(d, false), new Matrix4().makeRotationY(x < 0 ? Math.PI : 0).setPosition(x * d.wheel.x, d.wheel.radius, z * d.wheel.z));
    this.root.geometry.dispose();
    this.shape.geometry = this.root.geometry = mergeGeometries(all);
    for (const g of all) g.dispose();
  }

  /** near: metres to the player's car. It is gone when the two are in the same place, so that it never hides the street. */
  show(pose: Pose | null, near = Infinity) {
    const there = pose ? Math.min(1, Math.max(0, (near - 2.5) / 6)) : 0;
    this.root.visible = !!pose; // also when nothing is left of it, so that its first appearance takes no extra time
    if (!pose) return;
    this.root.position.set(pose.x, pose.y, pose.z);
    this.root.rotation.set(Math.atan(pose.slope), pose.yaw, 0);
    this.root.material.uniforms.there.value = there;
    this.shape.visible = there > 0.5;
  }
}
