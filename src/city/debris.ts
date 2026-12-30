/** Draws the lamp posts and signs that have been knocked over (tables and carts: see furniture.ts), and every hit with a flash like in a comic book and a few sparks. */
import { Color, DoubleSide, DynamicDrawUsage, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Shape, ShapeGeometry, TetrahedronGeometry, Vector3, type Camera, type Scene } from 'three';
import type { Lamps } from './lamps.ts';
import type { Signs } from './signs.ts';
import type { StandingSign } from './signPosts.ts';
import type { Wreck, Wrecks } from './wrecks.ts';

/** Seconds that a flash and a spark last, and how many sparks fly at once. */
const FLASH = 0.26, SPARK = 0.7, EACH = 9, MOST = 90;

/** A star with uneven points. */
function star(size: number): ShapeGeometry {
  const s = new Shape(), n = 11;
  for (let i = 0; i < n * 2; i++) {
    const a = (i / n) * Math.PI, r = size * (i % 2 ? 0.52 : 0.82 + 0.18 * Math.sin(i * 5.3));
    if (i) s.lineTo(Math.sin(a) * r, Math.cos(a) * r); else s.moveTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  return new ShapeGeometry(s);
}
interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; size: number }

export class Debris {
  private scene: Scene;
  private lamps: Lamps;
  private signs: Signs;
  private bodies = new Map<Wreck, Mesh>();
  /** Always in the scene, at no size at all: otherwise the picture would stop at the first crash, while the graphics card gets ready. */
  private flashes: { mesh: Mesh; age: number; size: number }[];
  private sparks: Spark[] = [];
  private cloud: InstancedMesh;
  private drawn = -1;

  constructor(scene: Scene, lamps: Lamps, signs: Signs) {
    this.scene = scene; this.lamps = lamps; this.signs = signs;
    this.cloud = new InstancedMesh(new TetrahedronGeometry(1), new MeshBasicMaterial({ color: 0xffc02e, fog: false, toneMapped: false }), MOST);
    this.cloud.instanceMatrix.setUsage(DynamicDrawUsage);
    this.cloud.frustumCulled = false; this.cloud.count = 1;
    this.cloud.setMatrixAt(0, new Matrix4().makeScale(0, 0, 0));
    const stars = [star(1), star(0.58).translate(0, 0, 0.02)], paints = [0xffd23a, 0xfff6dc].map((c) => new MeshBasicMaterial({ color: new Color(c), side: DoubleSide, fog: false, toneMapped: false }));
    this.flashes = Array.from({ length: 4 }, () => {
      const [mesh, inner] = stars.map((s, i) => new Mesh(s, paints[i]));
      mesh.add(inner);
      mesh.frustumCulled = inner.frustumCulled = false;
      return { mesh, age: FLASH, size: 0 };
    });
    const ready = new Mesh(lamps.fallen.shape, lamps.fallen.paint);
    ready.frustumCulled = false;
    for (const m of [ready, ...this.flashes.map((f) => f.mesh)]) m.scale.setScalar(0);
    scene.add(this.cloud, ready, ...this.flashes.map((f) => f.mesh));
  }

  /** Something has just been hit at x, y, z by a car that goes at vx, vz. */
  hit(x: number, y: number, z: number, vx: number, vz: number, hard: number) {
    const flash = this.flashes.reduce((a, b) => (b.age > a.age ? b : a));
    flash.mesh.position.set(x, y, z);
    flash.age = 0; flash.size = 0.7 + Math.min(1.1, hard * 0.05);
    for (let i = 0; i < EACH; i++) {
      const a = Math.random() * 2 * Math.PI, v = 1.5 + 3.5 * Math.random();
      this.sparks.push({ x, y, z, vx: vx * 0.6 + Math.cos(a) * v, vy: 1.5 + 3.5 * Math.random(), vz: vz * 0.6 + Math.sin(a) * v, age: -0.05 * Math.random(), size: 0.09 + 0.08 * Math.random() });
    }
    if (this.sparks.length > MOST) this.sparks.splice(0, this.sparks.length - MOST);
  }

  draw(dt: number, wrecks: Wrecks, camera: Camera) {
    if (wrecks.changes !== this.drawn) {
      this.drawn = wrecks.changes;
      this.lamps.refresh(); this.signs.refresh();
      for (const w of wrecks.all) if ((w.thing.make === 'lamp' || w.thing.make === 'sign') && !this.bodies.has(w)) {
        const { shape, paint } = w.thing.make === 'lamp' ? this.lamps.fallen : this.signs.fallen(w.thing as StandingSign), mesh = new Mesh(shape, paint);
        this.bodies.set(w, mesh);
        this.scene.add(mesh);
      }
      for (const [w, mesh] of this.bodies) if (!wrecks.all.includes(w)) {
        this.scene.remove(mesh);
        if (w.thing.make !== 'lamp') mesh.geometry.dispose();
        this.bodies.delete(w);
      }
    }
    for (const [w, mesh] of this.bodies) { mesh.position.set(w.foot.x, w.foot.y, w.foot.z); mesh.quaternion.copy(w.turn); }
    for (const f of this.flashes) {
      f.age += dt;
      f.mesh.quaternion.copy(camera.quaternion);
      f.mesh.scale.setScalar(f.size * Math.min(1, 0.45 + f.age * 11) * Math.max(0, Math.min(1, (FLASH - f.age) / (FLASH * 0.3))));
    }
    if (!this.sparks.length) return;
    this.sparks = this.sparks.filter((s) => (s.age += dt) < SPARK);
    const m = new Matrix4(), at = new Vector3(), size = new Vector3(), turn = new Quaternion();
    this.sparks.forEach((s, i) => {
      s.vy -= 14 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      this.cloud.setMatrixAt(i, m.compose(at.set(s.x, s.y, s.z), turn.set(Math.sin(s.age * 9 + i), 0, Math.cos(s.age * 9 + i), 0.3).normalize(), size.setScalar(s.size * (1 - Math.max(0, s.age) / SPARK))));
    });
    this.cloud.count = this.sparks.length;
    this.cloud.instanceMatrix.needsUpdate = true;
  }
}
