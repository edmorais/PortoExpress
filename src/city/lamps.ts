/**
 * Street lamps. They are not lights of the 3D library, which would cost time for every lamp and pixel. Instead, the light
 * on the streets around the car is drawn as a small picture seen from above, and everything looks up its place in it.
 */
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, OrthographicCamera, PlaneGeometry, Points, RGFormat, Scene, ShaderMaterial, Vector3, WebGLRenderTarget, type Camera, type WebGLRenderer } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cartoon, light } from './light.ts';
import type { Roads } from './roads.ts';
import type { Terrain } from './terrain.ts';
import type { WallMap } from './walls.ts';

const APART = 26, SIZE = 500, AREA = 340, MOST = 700, POST = 4.4, ARM = 0.8;
const CLASSES = new Set(['residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk']);

interface Lamp { x: number; y: number; z: number; dx: number; dz: number; onWall: boolean; checked: boolean }

export class Lamps {
  private tiles = new Map<string, Lamp[]>();
  private posts: InstancedMesh;
  private brackets: InstancedMesh;
  private glints: Points;
  private spots: InstancedBufferGeometry;
  private spotData = new InstancedBufferAttribute(new Float32Array((MOST + 3) * 4), 4);
  private above = new Scene();
  private view = new OrthographicCamera(-AREA / 2, AREA / 2, AREA / 2, -AREA / 2, 0, 10);
  private target = new WebGLRenderTarget(1024, 1024, { depthBuffer: false, format: RGFormat });
  private at = { x: Infinity, z: Infinity, tiles: 0 };
  private near: Lamp[] = [];
  /** How far away lamps have a post, and light that shows at all. */
  private reach = 420;
  private far = 2200;
  private low = false;
  private skipped = false;
  private roads: Roads;
  private terrain: Terrain;
  private walls: WallMap;
  private classes: string[];
  private ahead = new Vector3();
  on = false;

  constructor(scene: Scene, roads: Roads, terrain: Terrain, walls: WallMap, classes: string[]) {
    this.roads = roads; this.terrain = terrain; this.walls = walls; this.classes = classes;
    const paint = (g: BufferGeometry, r: number, k: number, b: number, a: number) => {
      const n = g.getAttribute('position').count, c = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) c.set([r, k, b, a], i * 4);
      g.setAttribute('color', new BufferAttribute(c, 4));
      return g;
    };
    // the arm points to -z, towards the road
    const head = () => [
      paint(new BoxGeometry(0.06, 0.06, ARM).translate(0, POST - 0.05, -ARM / 2), 0.05, 0.09, 0.08, 1),
      paint(new CylinderGeometry(0.2, 0.12, 0.34, 4).translate(0, POST - 0.3, -ARM), 1, 0.85, 0.55, 0),
      paint(new CylinderGeometry(0.04, 0.26, 0.14, 4).translate(0, POST - 0.06, -ARM), 0.05, 0.09, 0.08, 1),
    ];
    const post = mergeGeometries([paint(new CylinderGeometry(0.05, 0.08, POST, 5).translate(0, POST / 2, 0), 0.05, 0.09, 0.08, 1), paint(new CylinderGeometry(0.12, 0.16, 0.5, 5).translate(0, 0.25, 0), 0.05, 0.09, 0.08, 1), ...head()]);
    const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  if (vColor.a < 0.5) reflectedLight.indirectDiffuse = mix(diffuseColor.rgb * brightness * 0.6, vec3(1.0, 0.86, 0.5), LANTERN);`);
    };
    cartoon(material);
    const dress = material.onBeforeCompile;
    material.onBeforeCompile = (shader, r) => { dress.call(material, shader, r); shader.fragmentShader = shader.fragmentShader.replace('LANTERN', shader.fragmentShader.startsWith('#define NIGHT') ? '1.0' : '0.0'); };
    this.posts = new InstancedMesh(post, material, MOST);
    this.brackets = new InstancedMesh(mergeGeometries(head()), material, MOST);
    for (const m of [this.posts, this.brackets]) { m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = false; scene.add(m); }

    this.glints = new Points(new BufferGeometry(), new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { lamp: light.lamp, hazeReach: light.hazeReach },
      vertexShader: `uniform vec3 hazeReach; varying float k;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          float d = -p.z, f = clamp((d - hazeReach.x) * hazeReach.y, 0.0, 1.0);
          k = smoothstep(30.0, 120.0, d) * (1.0 - 0.75 * f) * smoothstep(2300.0, 1800.0, d);
          gl_Position = projectionMatrix * p;
          gl_PointSize = k > 0.0 ? clamp(900.0 / d, 2.5, 9.0) : 0.0;
        }`,
      fragmentShader: `uniform vec3 lamp; varying float k; void main() { float r = length(gl_PointCoord * 2.0 - 1.0); gl_FragColor = vec4(sqrt(lamp) * k * (1.0 - r * r) * 0.8, 1.0); if (r > 1.0) discard; }`,
    }));
    this.glints.renderOrder = 21;
    this.glints.frustumCulled = false;
    scene.add(this.glints);

    const square = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.spots = new InstancedBufferGeometry();
    this.spots.setAttribute('position', square.getAttribute('position'));
    this.spots.setIndex(square.index);
    this.spots.setAttribute('spot', this.spotData); // x, z, radius; or for the car x, z, -1 and its direction
    const pools = new Mesh(this.spots, new ShaderMaterial({
      side: DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { at: light.poolsAt },
      vertexShader: `attribute vec4 spot; varying vec3 p; varying vec2 q; uniform vec3 at;
        void main() {
          p = vec3(position.xz, spot.z);
          vec2 w = position.xz * spot.z;
          if (spot.z < 0.0) { // headlights reach forwards
            float s = sin(spot.w), c = cos(spot.w), side = position.x * 9.0, ahead = position.z * 15.0 + 16.0;
            w = vec2(c * side - s * ahead, -s * side - c * ahead);
          }
          w += spot.xy;
          q = (w - at.xy) * at.z * 2.0;
          gl_Position = vec4(q.x, q.y, 0.0, 1.0);
        }`,
      fragmentShader: `varying vec3 p; varying vec2 q;
        void main() {
          float v;
          if (p.z < 0.0) { float t = p.y * 0.5 + 0.5, wide = abs(p.x) / (0.16 + 0.84 * t); v = (1.0 - wide) * 1.6 * smoothstep(1.0, 0.45, t); }
          else v = 1.0 - length(p.xy);
          v = max(v, 0.0);
          float s = p.z < 0.0 ? 0.3 : 0.08; // three clear rings
          v = 0.3 * smoothstep(0.02, 0.02 + s, v) + 0.32 * smoothstep(0.32, 0.32 + s, v) + 0.3 * smoothstep(0.62, 0.62 + s, v);
          vec2 edge = smoothstep(1.0, 0.85, abs(q));
          v *= edge.x * edge.y;
          gl_FragColor = p.z < 0.0 ? vec4(0.0, v, 0.0, 1.0) : vec4(v, 0.0, 0.0, 1.0); // lamps in red, headlights in green
        }`,
    }));
    pools.frustumCulled = false;
    this.above.add(pools);
    light.pools.value = this.target.texture;
  }

  /** Works out where the lamps of a square of the city stand: along the pavements, on alternate sides. */
  private tile(ix: number, iz: number): Lamp[] {
    const key = `${ix}_${iz}`, known = this.tiles.get(key);
    if (known) return known;
    const { roads: r, terrain } = this, n = r.nodes, out: Lamp[] = [];
    const edges = r.within(ix * SIZE, iz * SIZE, (ix + 1) * SIZE - 0.01, (iz + 1) * SIZE - 0.01).sort((a, b) => r.kinds[b] - r.kinds[a] || a - b);
    for (const e of edges) {
      if (r.covered[e] || !CLASSES.has(this.classes[r.kinds[e]])) continue;
      const a = r.edges[e * 2] * 3, b = r.edges[e * 2 + 1] * 3, ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], long = Math.hypot(ex, ez);
      if (long < 0.5 || Math.min(n[a + 2], n[b + 2]) < -0.5) continue;
      const dx = ex / long, dz = ez / long, off = r.half[e] / 10 + 0.45;
      for (let s = Math.min(4, long / 2); s < long; s += 5) {
        const mx = n[a] + dx * s, mz = n[a + 1] + dz * s;
        if (Math.floor(mx / SIZE) !== ix || Math.floor(mz / SIZE) !== iz) continue;
        if (out.some((l) => Math.hypot(l.x - mx, l.z - mz) < APART)) continue;
        for (const side of out.length % 2 ? [1, -1] : [-1, 1]) {
          const x = mx - dz * side * off, z = mz + dx * side * off;
          const free = edges.every((o) => {
            if (o === e) return true;
            const p = r.edges[o * 2] * 3, q = r.edges[o * 2 + 1] * 3, ux = n[q] - n[p], uz = n[q + 1] - n[p + 1];
            const t = Math.max(0, Math.min(1, ((x - n[p]) * ux + (z - n[p + 1]) * uz) / (ux * ux + uz * uz || 1)));
            return Math.hypot(x - n[p] - ux * t, z - n[p + 1] - uz * t) > r.half[o] / 10 + 0.3;
          });
          if (!free) continue;
          const raised = n[a + 2] || n[b + 2], y = raised ? r.y[a / 3] + ((r.y[b / 3] - r.y[a / 3]) * s) / long : terrain.at(x, z);
          out.push({ x, y, z, dx: dz * side, dz: -dx * side, onWall: false, checked: false });
          break;
        }
      }
    }
    this.tiles.set(key, out);
    return out;
  }

  /** Where a building stands in the way, the lamp hangs on its wall. */
  private check(l: Lamp) {
    if (l.checked || !this.walls.has(l.x, l.z)) return;
    l.checked = true;
    const back = 5, t = this.walls.firstHit(l.x + l.dx * back, l.z + l.dz * back, l.x - l.dx * 0.5, l.z - l.dz * 0.5, l.y + 3.5);
    if (t < 1) {
      const d = back - t * (back + 0.5) - 0.02;
      l.x += l.dx * d; l.z += l.dz * d;
      l.onWall = true;
    }
  }

  private gather(x: number, z: number) {
    const all: number[] = [], near: [number, Lamp][] = [];
    for (let ix = Math.floor((x - this.far) / SIZE); ix <= Math.floor((x + this.far) / SIZE); ix++) {
      for (let iz = Math.floor((z - this.far) / SIZE); iz <= Math.floor((z + this.far) / SIZE); iz++) {
        for (const l of this.tile(ix, iz)) {
          const d = Math.hypot(l.x - x, l.z - z);
          if (d < this.reach) { this.check(l); near.push([d, l]); }
          if (d < this.far) all.push(l.x + l.dx * ARM, l.y + POST - 0.3, l.z + l.dz * ARM);
        }
      }
    }
    this.near = near.sort((a, b) => a[0] - b[0]).slice(0, MOST).map(([, l]) => l);
    const m = new Matrix4();
    let p = 0, w = 0;
    for (const l of this.near) {
      m.set(-l.dz, 0, -l.dx, l.x, 0, 1, 0, l.y, l.dx, 0, -l.dz, l.z, 0, 0, 0, 1);
      if (l.onWall) this.brackets.setMatrixAt(w++, m); else this.posts.setMatrixAt(p++, m);
    }
    this.posts.count = p; this.brackets.count = w;
    this.posts.instanceMatrix.needsUpdate = this.brackets.instanceMatrix.needsUpdate = true;
    this.glints.geometry.dispose();
    this.glints.geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(all), 3));
  }

  setLowDetail(low: boolean) {
    this.low = low;
    this.reach = low ? 200 : 420;
    this.far = low ? 1300 : 2200;
    this.target.setSize(low ? 384 : 1024, low ? 384 : 1024);
    this.at.x = Infinity;
  }

  /** tiles: how many are loaded. */
  update(renderer: WebGLRenderer, camera: Camera, car: { x: number; z: number; yaw: number }, tiles: number) {
    const { x, z } = camera.position, ahead = camera.getWorldDirection(this.ahead);
    if (Math.hypot(x - this.at.x, z - this.at.z) > 40 || tiles !== this.at.tiles) { this.gather(x, z); this.at = { x, z, tiles }; this.skipped = true; }
    this.glints.visible = this.on;
    if (!this.on) return;
    if (this.low && (this.skipped = !this.skipped)) return; // weak computers draw the picture of the light every second time
    const texel = AREA / this.target.width, cx = Math.round((x + ahead.x * 110) / texel) * texel, cz = Math.round((z + ahead.z * 110) / texel) * texel;
    light.poolsAt.value.set(cx, cz, 1 / AREA);
    let n = 0;
    this.spotData.setXYZW(n++, car.x, car.z, -1, car.yaw);
    for (const l of this.near) if (Math.max(Math.abs(l.x - cx), Math.abs(l.z - cz)) < AREA / 2 + 8 && (l.x - x) * ahead.x + (l.z - z) * ahead.z > -25) this.spotData.setXYZW(n++, l.x + l.dx * ARM, l.z + l.dz * ARM, 10.5, 0);
    this.spots.instanceCount = n;
    this.spotData.needsUpdate = true;
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.above, this.view);
    renderer.setRenderTarget(was);
  }
}
