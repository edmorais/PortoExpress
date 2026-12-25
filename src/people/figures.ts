/**
 * Draws all people at once. Everybody is the same body of a few triangles; the graphics card gives each one a size, clothes
 * and hair from one number, and moves the arms and legs.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, IcosahedronGeometry, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshDepthMaterial, MeshLambertMaterial, PlaneGeometry, RGBADepthPacking, ShaderMaterial, type PerspectiveCamera, type Scene, type WebGLProgramParametersWithUniforms } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cartoon, vivid } from '../city/light.ts';
import { REGULARS, type RegularId } from '../game/regulars.ts';
import { FADE, LOOKS, type Person } from './people.ts';

const MOST = 140;
/** Numbers for each person: place and size, body, pose, and four colours. */
const EACH = 24;
/** What a triangle belongs to. */
const SKIN = 0, TOP = 1, BOTTOM = 2, SHOES = 3, HAIR = 4, LONG_HAIR = 5, SKIRT = 6, BAG = 7, HAT = 8, PACK = 9;
/** Which way it swings: arms and legs, left and right. */
const STILL = 0, LEG_L = 1, LEG_R = 2, ARM_L = 3, ARM_R = 4;

const SKINS = ['#f1c9a5', '#e3b08a', '#c98f64', '#8a5a3b', '#5c3a26'];
const HAIRS = ['#2a1c14', '#4a2f1d', '#7a4f2a', '#b98d4f', '#8f8f93', '#1c1a1c'];
const TOPS = ['#e9e4d8', '#c8452f', '#2f5f9e', '#e2b13c', '#3c7a5a', '#7d3f6b', '#2f3440', '#d9825b', '#6fa8b8', '#8a8f5a', '#b9546a', '#f3f0e6'];
const BOTTOMS = ['#2b3b57', '#23262d', '#6b5b45', '#3f5a7d', '#8a8478', '#4a3a3f', '#c2b291', '#31463a'];

const part = (g: BufferGeometry, what: number, limb = STILL) => {
  const flat = g.index ? g.toNonIndexed() : g, n = flat.getAttribute('position').count, data = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { data[i * 2] = what; data[i * 2 + 1] = limb; }
  flat.deleteAttribute('uv'); flat.deleteAttribute('normal');
  return flat.setAttribute('part', new BufferAttribute(data, 2));
};
/** A box that is narrower at one end. */
function block(w0: number, d0: number, w1: number, d1: number, y0: number, y1: number, x = 0, z = 0) {
  const g = new BoxGeometry(1, 1, 1), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const up = p.getY(i) > 0; p.setXYZ(i, p.getX(i) * (up ? w1 : w0) + x, up ? y1 : y0, p.getZ(i) * (up ? d1 : d0) + z); }
  return g;
}

/** A person 1.7 m tall who looks towards -z. */
function body(): BufferGeometry {
  const limbs = [-1, 1].flatMap((s) => {
    const leg = s < 0 ? LEG_L : LEG_R, arm = s < 0 ? ARM_L : ARM_R;
    return [part(block(0.12, 0.14, 0.165, 0.19, 0.08, 0.84, s * 0.09), BOTTOM, leg), part(block(0.13, 0.27, 0.11, 0.16, 0, 0.1, s * 0.09, -0.045), SHOES, leg),
      part(block(0.085, 0.1, 0.12, 0.14, 0.88, 1.36, s * 0.255), TOP, arm), part(block(0.08, 0.1, 0.085, 0.1, 0.76, 0.89, s * 0.255), SKIN, arm)];
  });
  const g = mergeGeometries([...limbs,
    part(block(0.33, 0.21, 0.42, 0.25, 0.78, 1.4), TOP), part(block(0.12, 0.12, 0.11, 0.11, 1.38, 1.47), SKIN),
    part(new IcosahedronGeometry(0.155, 1).scale(0.95, 1.12, 1).translate(0, 1.6, 0), SKIN),
    part(block(0.04, 0.05, 0.03, 0.03, 1.56, 1.63, 0, -0.165), SKIN),
    part(new IcosahedronGeometry(0.17, 1).scale(1, 0.92, 1).translate(0, 1.665, 0.035), HAIR),
    part(block(0.27, 0.09, 0.29, 0.16, 1.33, 1.66, 0, 0.11), LONG_HAIR),
    part(new CylinderGeometry(0.17, 0.33, 0.5, 7).translate(0, 0.62, 0), SKIRT),
    part(block(0.1, 0.26, 0.09, 0.22, 0.6, 0.84, 0.33), BAG, ARM_R), part(new CylinderGeometry(0.24, 0.25, 0.03, 9).translate(0, 1.73, 0), HAT), part(new CylinderGeometry(0.13, 0.165, 0.12, 9).translate(0, 1.79, 0), HAT),
    part(block(0.27, 0.15, 0.24, 0.12, 0.98, 1.36, 0, 0.19), PACK)]);
  g.computeVertexNormals();
  return g;
}

/** The regular customers look like their portraits in src/ui/faces.ts. */
const plain = { woman: false, old: false, child: false, long: false, skirt: false, bag: false, hat: false, pack: false };
const CAST: Record<RegularId, typeof plain & { tall: number; wide: number; skin: number; hair: number; top: number; bottom: number }> = {
  graca: { ...plain, woman: true, old: true, tall: 0.88, wide: 0.98, skin: 0, hair: 4, top: 5, bottom: 4, skirt: true, bag: true },
  baltasar: { ...plain, tall: 1, wide: 1.2, skin: 1, hair: 0, top: 11, bottom: 1 },
  tome: { ...plain, tall: 1.05, wide: 0.96, skin: 1, hair: 5, top: 6, bottom: 0, long: true },
  helena: { ...plain, woman: true, tall: 0.99, wide: 0.98, skin: 3, hair: 5, top: 3, bottom: 1, long: true, bag: true },
  quintela: { ...plain, old: true, tall: 0.98, wide: 1.06, skin: 0, hair: 4, top: 8, bottom: 2 },
  bia: { ...plain, woman: true, child: true, tall: 0.72, wide: 0.76, skin: 2, hair: 1, top: 3, bottom: 3, long: true, pack: true },
};
/** The number of a regular customer. */
export const lookOf = (id: RegularId) => LOOKS + REGULARS.findIndex((r) => r.id === id);

/** Which parts somebody has, and how tall they are, from their number. */
export function dress(look: number): (typeof CAST)[RegularId] {
  if (look >= LOOKS) return CAST[REGULARS[look - LOOKS].id];
  const r = (k: number) => { const h = Math.imul(look + 11, 0x9e3779b1) ^ Math.imul(k + 3, 0x85ebca6b); return (((h ^ (h >>> 13)) * 0x5bd1e995) >>> 0) / 4294967296; };
  const woman = r(0) < 0.5, old = r(1) < 0.22, child = !old && r(2) < 0.09, tall = child ? 0.62 + 0.18 * r(3) : (woman ? 0.93 : 1) * (0.95 + 0.11 * r(3)) * (old ? 0.96 : 1);
  return {
    woman, old, child, tall, wide: tall * (child ? 1.08 : 0.94 + 0.2 * r(4) + (old ? 0.06 : 0)),
    skin: Math.floor(r(5) ** 1.7 * SKINS.length), hair: old ? 4 : [0, 1, 1, 2, 3, 5][Math.floor(r(6) * 6)], top: Math.floor(r(7) * TOPS.length), bottom: Math.floor(r(8) * BOTTOMS.length),
    long: woman && r(9) < 0.7, skirt: woman && !child && r(10) < 0.42, bag: !child && r(11) < 0.3, hat: r(12) < (old ? 0.35 : 0.06), pack: !old && r(13) < 0.22,
  };
}

const MOVE = /* glsl */ `
  int what = int(part.x + 0.5), limb = int(part.y + 0.5), has = int(wear.w + 0.5);
  vec3 p = position;
  float shown = what == ${LONG_HAIR} ? float(has & 1) : what == ${SKIRT} ? float((has >> 1) & 1) : what == ${BAG} ? float((has >> 2) & 1) : what == ${HAT} ? float((has >> 3) & 1) : what == ${PACK} ? float((has >> 4) & 1) : 1.0;
  // arms and legs: how far they swing grows with the speed
  float turn = pose.x * 6.2832, quick = pose.y, fear = pose.z, swing = min(1.0, quick * 0.42) + 0.13 * max(0.0, quick - 2.0), c = 1.0, s = 0.0;
  bool leg = limb == ${LEG_L} || limb == ${LEG_R}, arm = limb == ${ARM_L} || limb == ${ARM_R};
  float hand = limb == ${LEG_L} || limb == ${ARM_L} ? -1.0 : 1.0;
  if (leg || arm) {
    float high = leg ? 0.84 : 1.33, a = sin(turn) * hand * (leg ? 0.62 : -0.5) * swing;
    if (arm) a += fear * (2.5 + 0.35 * sin(turn * 3.0 + hand)) + pose.w * hand * 0.0;
    // the knee bends while the leg comes forward
    float knee = leg ? max(0.0, cos(turn) * -hand) * 0.9 * swing : 0.0, low = max(0.0, 0.45 - p.y);
    if (leg) { p.z += low * sin(knee) ; p.y += low * (1.0 - cos(knee)); }
    // talking with one hand
    if (arm && hand > 0.0) a += pose.w * (0.55 + 0.4 * sin(turn));
    c = cos(a); s = sin(a);
    float y = p.y - high, z = p.z;
    p.y = high + y * c - z * -s; p.z = z * c + y * s;
    if (arm && fear > 0.0) p.x += hand * fear * max(0.0, p.y - high) * 0.35;
  }
  if (what == ${SKIRT}) p.z *= 1.0 + 0.35 * swing * abs(sin(turn)) * (0.87 - p.y);
  // up and down with every step, and leaning forward in a hurry
  float bob = abs(cos(turn)) * 0.045 * swing * step(0.05, quick), lean = min(0.32, 0.03 * quick);
  p.y += bob;
  p.z -= lean * max(0.0, p.y - 0.8) * 0.6;
  p *= vec3(wear.y, wear.x, wear.y) * shown * stand.w;
  float cy = cos(wear.z), sy = sin(wear.z);
  vec3 transformed = stand.xyz + vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);`;
const DECLARE = '#include <common>\nattribute vec2 part;\nattribute vec4 stand, wear, pose;';

const shaped = (shader: WebGLProgramParametersWithUniforms) => { shader.vertexShader = shader.vertexShader.replace('#include <common>', DECLARE).replace('#include <begin_vertex>', MOVE); };

export class Figures {
  private mesh: Mesh<InstancedBufferGeometry>;
  private blobs: Mesh<InstancedBufferGeometry>;
  /** All in one list, because each list that changes costs time. */
  private data = new InstancedInterleavedBuffer(new Float32Array(MOST * EACH), EACH);
  private colours = [SKINS, TOPS, BOTTOMS, HAIRS].map((l) => l.map((c) => vivid(new Color(c))));
  private known = new Map<number, ReturnType<typeof dress>>();
  private count = 0;

  constructor(scene: Scene) {
    const g = new InstancedBufferGeometry(), base = body();
    for (const name of ['position', 'normal', 'part']) g.setAttribute(name, base.getAttribute(name));
    this.data.setUsage(DynamicDrawUsage);
    const from = (at: number, size: number) => new InterleavedBufferAttribute(this.data, size, at), stand = from(0, 4);
    g.setAttribute('stand', stand); g.setAttribute('wear', from(4, 4)); g.setAttribute('pose', from(8, 4));
    ['skin', 'top', 'bottom', 'hair'].forEach((name, i) => g.setAttribute(name, from(12 + i * 3, 3)));
    const material = new MeshLambertMaterial({ flatShading: true });
    material.onBeforeCompile = (shader) => {
      shaped(shader);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 skin, top, bottom, hair;\nuniform float dark;\nvarying vec3 vTint, vGlow;').replace('#include <project_vertex>', `
  vTint = what == ${SKIN} ? skin : what == ${TOP} ? top : what == ${BOTTOM} ? ((has >> 1) & 1) == 1 ? skin : bottom : what == ${SKIRT} ? bottom : what == ${HAIR} || what == ${LONG_HAIR} ? hair : what == ${SHOES} ? vec3(0.035, 0.03, 0.035) : what == ${BAG} ? top.brg * 0.55 : what == ${PACK} ? bottom.grb * 0.8 + 0.04 : vec3(0.42, 0.35, 0.24);
  vGlow = vTint * 0.1;
  #ifdef NIGHT
  vGlow = vTint * mix(0.1, 0.05, dark);
  #endif
  #include <project_vertex>`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint, vGlow;').replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;');
    };
    cartoon(material);
    this.mesh = new Mesh(g, material);
    const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    depth.onBeforeCompile = shaped;
    this.mesh.customDepthMaterial = depth;
    this.mesh.receiveShadow = true;
    // a soft patch under everybody, used instead of real shadows at low quality
    const b = new InstancedBufferGeometry(), flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    b.setIndex(flat.index); b.setAttribute('position', flat.getAttribute('position')); b.setAttribute('uv', flat.getAttribute('uv')); b.setAttribute('stand', stand);
    this.blobs = new Mesh(b, new ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'attribute vec4 stand; varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * 0.75 * stand.w + stand.xyz + vec3(0.0, 0.03, 0.0), 1.0); }',
      fragmentShader: 'varying vec2 p; void main() { gl_FragColor = vec4(0.03, 0.03, 0.06, 0.55 * smoothstep(1.0, 0.35, length(p))); }',
    }));
    for (const m of [this.mesh, this.blobs]) { m.frustumCulled = false; scene.add(m); }
    this.setLowDetail(false);
  }

  setLowDetail(low: boolean) { this.mesh.castShadow = !low; this.blobs.visible = low; }

  /** x, z: the player. reach: how far away the last people are. */
  draw(all: readonly Person[], camera: PerspectiveCamera, x: number, z: number, reach: number) {
    const e = camera.matrixWorld.elements, out = this.data.array, [skins, tops, bottoms, hairs] = this.colours;
    let n = 0;
    for (const p of all) {
      if (n >= MOST || p.state === 'inside') continue;
      const dx = p.x - e[12], dz = p.z - e[14];
      if (dx * -e[8] + dz * -e[10] < -4) continue; // behind the camera
      let d = this.known.get(p.look);
      if (!d) this.known.set(p.look, (d = dress(p.look)));
      const size = Math.max(0, Math.min(1, (reach + 2 - Math.hypot(p.x - x, p.z - z)) / FADE)), k = p.leap;
      const v = p.speed, talks = p.chatting && v < 0.2, o = n++ * EACH;
      out[o] = p.x + p.hx * k; out[o + 1] = p.y + Math.min(1.7, 0.9 * Math.hypot(p.hx, p.hz)) * Math.sin(Math.PI * k); out[o + 2] = p.z + p.hz * k; out[o + 3] = size;
      out[o + 4] = d.tall; out[o + 5] = d.wide; out[o + 6] = p.yaw; out[o + 7] = (d.long ? 1 : 0) + (d.skirt ? 2 : 0) + (d.bag ? 4 : 0) + (d.hat ? 8 : 0) + (d.pack ? 16 : 0);
      out[o + 8] = talks ? (performance.now() / 2600 + p.look * 0.37) % 1 : p.stride; out[o + 9] = v < 0.15 ? 0 : v; out[o + 10] = p.fear; out[o + 11] = talks ? 1 : 0;
      skins[d.skin].toArray(out, o + 12); tops[d.top].toArray(out, o + 15); bottoms[d.bottom].toArray(out, o + 18); hairs[d.hair].toArray(out, o + 21);
    }
    this.count = n;
    this.mesh.geometry.instanceCount = this.blobs.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    this.data.clearUpdateRanges(); this.data.addUpdateRange(0, n * EACH); this.data.needsUpdate = true;
  }
  get drawn() { return this.count; }
}
