import { CylinderGeometry, DoubleSide, Group, Vector3, Mesh, MeshBasicMaterial, OctahedronGeometry, RingGeometry, ShaderMaterial, Color } from 'three';
import { RULES } from '../game/shift.ts';

const COLLECT = new Color(0xffc247), DELIVER = new Color(0x35d0c5);

/** The ring to stop in, with a beam of light that shows it from a distance. */
export class Marker {
  readonly root = new Group();
  private flat = new Group();
  private ring: Mesh<RingGeometry, MeshBasicMaterial>;
  private fill: Mesh<RingGeometry, MeshBasicMaterial>;
  private beam: Mesh<CylinderGeometry, ShaderMaterial>;
  private gem: Mesh<OctahedronGeometry, MeshBasicMaterial>;

  private reach: number;

  /** reach: how big the ring is, in metres from the middle. */
  constructor(reach = RULES.radius - 2) {
    this.reach = reach;
    const glow = () => new MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, fog: false, side: DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 });
    const r = reach;
    this.ring = new Mesh(new RingGeometry(r - 0.45, r, 48).rotateX(-Math.PI / 2), glow());
    this.fill = new Mesh(new RingGeometry(0, r - 0.45, 48).rotateX(-Math.PI / 2), glow());
    this.beam = new Mesh(new CylinderGeometry(r, r, 1, 40, 1, true).translate(0, 0.5, 0), new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, uniforms: { colour: { value: COLLECT }, strength: { value: 1 } },
      vertexShader: 'varying float h; void main() { h = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying float h; uniform vec3 colour; uniform float strength;
        void main() {
          gl_FragColor = vec4(colour, strength * 0.38 * pow(1.0 - h, 2.0));
          #include <colorspace_fragment>
        }`,
    }));
    this.gem = new Mesh(new OctahedronGeometry(0.9).scale(1, 1.4, 1), new MeshBasicMaterial({ fog: false, toneMapped: false, transparent: true }));
    this.flat.add(this.ring, this.fill);
    this.root.add(this.flat, this.beam, this.gem);
    for (const [i, m] of [this.ring, this.fill, this.beam, this.gem].entries()) { m.renderOrder = 30 + i; m.frustumCulled = false; }
    this.root.visible = false;
  }

  /** height gives the surface of the street, so that the ring lies flat on a hill. */
  place(x: number, z: number, height: (x: number, z: number) => number, deliver: boolean) {
    this.root.position.set(x, height(x, z) + 0.12, z);
    const r = this.reach, up = new Vector3(height(x - r, z) - height(x + r, z), 2 * r, height(x, z - r) - height(x, z + r)).normalize();
    this.flat.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), up);
    const colour = deliver ? DELIVER : COLLECT;
    for (const m of [this.ring, this.fill, this.gem]) m.material.color.copy(colour);
    this.beam.material.uniforms.colour.value = colour;
    this.root.visible = true;
  }

  /** away: distance to the car. held: 0 to 1 while the car stands in the ring. aimed: the arrow points here. Others are fainter. */
  update(now: number, away: number, held: number, aimed = true) {
    const far = Math.min(1, away / 150), near = Math.max(0, Math.min(1, (away - 5) / 14)); // out of the way when the car is there
    this.beam.scale.set(1 - 0.75 * far, 5 + 45 * far, 1 - 0.75 * far);
    this.beam.material.uniforms.strength.value = (0.25 + 0.75 * near) * (1 + 1.2 * far) * (aimed ? 1 : 0.45);
    this.gem.position.y = 5 + 9 * far + 0.35 * Math.sin(now / 350);
    this.gem.scale.setScalar(Math.max(0.001, near * (1 + 2.5 * far) * (aimed ? 1 : 0.6)));
    this.gem.rotation.y = now / 900;
    this.fill.scale.setScalar(Math.max(0.001, held));
    this.fill.material.opacity = 0.45;
  }
}
