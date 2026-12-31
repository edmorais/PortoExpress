/**
 * Draws all people at once. Everybody is the same body of a few triangles; the graphics card gives each one a size, clothes
 * and hair from one number, and moves the arms and legs.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DynamicDrawUsage, IcosahedronGeometry, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshDepthMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, RGBADepthPacking, ShaderMaterial, Vector3, type PerspectiveCamera, type Scene, type WebGLProgramParametersWithUniforms } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cartoon, vivid } from '../city/light.ts';
import { ANKLE, HIP, KNEE, pose, seated } from './gait.ts';
import { BOTTOMS, dress, HAIRS, SKINS, TOPS, umbrella, VEST_COLOUR } from './looks.ts';
import { FADE, type Person } from './people.ts';

const MOST = 340;
/** Numbers for each person: place and size, body, pose, four colours, the two legs, and how high they jump. */
const EACH = 33;
/** What a triangle belongs to. */
const SKIN = 0, TOP = 1, BOTTOM = 2, SHOES = 3, HAIR = 4, LONG_HAIR = 5, SKIRT = 6, BAG = 7, HAT = 8, PACK = 9, CLOTH = 10, STICK = 11;
const UMBRELLAS = ['#26262e', '#c8372f', '#26262e', '#2f6fae', '#e6b23a', '#3b3f55', '#2f8a6b', '#8d3f77'];
const SHADES = `const vec3 cloths[${UMBRELLAS.length}] = vec3[](${UMBRELLAS.map((c) => `vec3(${vivid(new Color(c)).toArray().map((v) => v.toFixed(4))})`)});`;
/** After the bits for the parts and the umbrella: the hat is a helmet. */
const HELMET = 512;
/** Which way it swings: arms and legs, left and right. */
const STILL = 0, LEG_L = 1, LEG_R = 2, ARM_L = 3, ARM_R = 4;

const part = (g: BufferGeometry, what: number, limb = STILL) => {
  const flat = g.index ? g.toNonIndexed() : g, n = flat.getAttribute('position').count, data = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { data[i * 2] = what; data[i * 2 + 1] = limb; }
  flat.deleteAttribute('uv'); flat.deleteAttribute('normal');
  return flat.setAttribute('part', new BufferAttribute(data, 2));
};
/** A box that is narrower at one end. joint: where it can bend. */
function block(w0: number, d0: number, w1: number, d1: number, y0: number, y1: number, x = 0, z = 0, joint?: number) {
  const g = new BoxGeometry(1, 1, 1, 1, joint ? 2 : 1), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i), y = h > 0.1 ? y1 : h < -0.1 ? y0 : joint!, t = (y - y0) / (y1 - y0);
    p.setXYZ(i, p.getX(i) * (w0 + (w1 - w0) * t) + x, y, p.getZ(i) * (d0 + (d1 - d0) * t) + z);
  }
  return g;
}

/** A person 1.7 m tall who looks towards -z. */
function body(): BufferGeometry {
  const limbs = [-1, 1].flatMap((s) => {
    const leg = s < 0 ? LEG_L : LEG_R, arm = s < 0 ? ARM_L : ARM_R;
    return [part(block(0.12, 0.14, 0.165, 0.19, ANKLE, HIP, s * 0.09, 0, KNEE), BOTTOM, leg), part(block(0.13, 0.27, 0.11, 0.16, 0, 0.1, s * 0.09, -0.045), SHOES, leg),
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
    part(block(0.27, 0.15, 0.24, 0.12, 0.98, 1.36, 0, 0.19), PACK), ...umbrellas()]);
  g.computeVertexNormals();
  return g;
}

/** An umbrella: where the right hand holds it, and its middle. Eight flat cloths, seen from above and from below. */
const GRIP = new Vector3(0.255, 0.94, -0.4), OVER = new Vector3(0.05, 2.05, -0.04), HOLD = 0.85;
function umbrellas(): BufferGeometry[] {
  const top = new ConeGeometry(0.6, 0.24, 8, 1, true), under = top.clone().scale(0.98, 0.8, 0.98).toNonIndexed(), p = under.getAttribute('position'), q = p.clone();
  for (let i = 0; i < p.count; i += 3) for (const [a, b] of [[1, 2], [2, 1]]) q.setXYZ(i + a, p.getX(i + b), p.getY(i + b), p.getZ(i + b));
  under.setAttribute('position', q);
  const along = OVER.clone().sub(GRIP), stick = new CylinderGeometry(0.014, 0.014, along.length() + 0.2, 5).translate(0, along.length() / 2, 0);
  stick.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.normalize())).translate(GRIP.x, GRIP.y, GRIP.z);
  return [part(top.translate(OVER.x, OVER.y, OVER.z), CLOTH), part(under.translate(OVER.x, OVER.y - 0.02, OVER.z), CLOTH), part(stick, STICK)];
}

const MOVE = /* glsl */ `
  int what = int(part.x + 0.5), limb = int(part.y + 0.5), has = int(wear.w + 0.5);
  vec3 p = position;
  float shown = what == ${LONG_HAIR} ? float(has & 1) : what == ${SKIRT} ? float((has >> 1) & 1) : what == ${BAG} ? float((has >> 2) & ~(has >> 5) & 1) : what == ${HAT} ? float((has >> 3) & 1) : what == ${PACK} ? float((has >> 4) & 1) : what >= ${CLOTH} ? float((has >> 5) & 1) : 1.0;
  float turn = pose.x * 6.2832, quick = pose.y, fear = pose.z, waves = max(0.0, pose.w - 1.0), talks = waves > 0.0 ? 0.0 : pose.w, lean = min(0.32, 0.03 * quick);
  bool leg = limb == ${LEG_L} || limb == ${LEG_R}, arm = limb == ${ARM_L} || limb == ${ARM_R};
  float sits = smoothstep(0.8, 1.4, min(legLeft.x, legRight.x)); // both thighs forward
  float hand = limb == ${LEG_L} || limb == ${ARM_L} ? -1.0 : 1.0;
  if (leg) { // gait.ts has worked out how the hip, the knee and the ankle turn
    vec3 bend = hand < 0.0 ? legLeft.xyz : legRight.xyz;
    if (what == ${SHOES}) p.yz = swung(p.yz, ${ANKLE.toFixed(3)}, bend.z);
    p.yz = swung(p.yz, ${KNEE.toFixed(3)}, -bend.y * (what == ${SHOES} || position.y < ${(KNEE - 0.01).toFixed(3)} ? 1.0 : position.y < ${(KNEE + 0.01).toFixed(3)} ? 0.5 : 0.0));
    p.yz = swung(p.yz, ${HIP.toFixed(3)}, bend.x);
  } else if (arm) {
    float a = -hand * legRight.w + fear * (2.5 + 0.35 * sin(turn * 3.0 + hand));
    a += sits * (0.75 - 0.5 * talks * step(0.0, hand)); // hands on the table
    if (hand > 0.0) a += talks * (0.55 + 0.4 * sin(turn)); // talking with one hand
    float hello = hand == ((has & 36) == 0 ? 1.0 : -1.0) ? waves : 0.0; // waving, with the other hand if there is a bag or an umbrella in this one
    a = mix(a, 2.75 + 0.22 * sin(turn * 2.0), hello);
    bool holds = hand > 0.0 && (has >> 5 & 1) == 1;
    if (holds) a = ${HOLD};
    p.yz = swung(p.yz, 1.33, a);
    if (fear > 0.0 && !holds) p.x += hand * fear * max(0.0, p.y - 1.33) * 0.35;
    p.x += hand * hello * max(0.0, p.y - 1.33) * (0.28 + 0.42 * sin(turn * 2.0));
  }
  if (what == ${SKIRT}) { p.z *= 1.0 + 0.6 * abs(legLeft.x - legRight.x) * (0.87 - p.y); p.yz = swung(p.yz, ${HIP.toFixed(3)}, sits * 1.35); }
  p.y += legLeft.w;
  // leaning forward in a hurry
  p.z -= lean * max(0.0, p.y - 0.8) * 0.6;
  p *= vec3(wear.y, wear.x, wear.y) * shown * stand.w;
  float cy = cos(wear.z), sy = sin(wear.z);
  vec3 transformed = stand.xyz + vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);`;
const DECLARE = `#include <common>
attribute vec2 part;
attribute vec4 stand, wear, pose, legLeft, legRight;
/** Turns a point (y, z) around a joint at a height. What hangs down swings forward. */
vec2 swung(vec2 p, float joint, float a) { float c = cos(a), s = sin(a), y = p.x - joint; return vec2(joint + y * c - p.y * s, p.y * c + y * s); }`;

const shaped = (shader: WebGLProgramParametersWithUniforms) => { shader.vertexShader = shader.vertexShader.replace('#include <common>', DECLARE).replace('#include <begin_vertex>', MOVE); };

export class Figures {
  private mesh: Mesh<InstancedBufferGeometry>;
  private blobs: Mesh<InstancedBufferGeometry>;
  /** All in one list, because each list that changes costs time. */
  private data = new InstancedInterleavedBuffer(new Float32Array(MOST * EACH), EACH);
  private colours = [SKINS, [...TOPS, VEST_COLOUR], BOTTOMS, HAIRS].map((l) => l.map((c) => vivid(new Color(c))));
  private known = new Map<number, ReturnType<typeof dress>>();
  private count = 0;
  /** Those who have an umbrella hold it up. Of two who walk together only one does. */
  rain = false;
  private patch = { wide: { value: 0.75 }, dark: { value: 0.55 } };

  constructor(scene: Scene) {
    const g = new InstancedBufferGeometry(), base = body();
    for (const name of ['position', 'normal', 'part']) g.setAttribute(name, base.getAttribute(name));
    this.data.setUsage(DynamicDrawUsage);
    const from = (at: number, size: number) => new InterleavedBufferAttribute(this.data, size, at), stand = from(0, 4);
    g.setAttribute('stand', stand); g.setAttribute('wear', from(4, 4)); g.setAttribute('pose', from(8, 4));
    ['skin', 'top', 'bottom', 'hair'].forEach((name, i) => g.setAttribute(name, from(12 + i * 3, 3)));
    g.setAttribute('legLeft', from(24, 4)); g.setAttribute('legRight', from(28, 4));
    const material = new MeshLambertMaterial({ flatShading: true });
    material.onBeforeCompile = (shader) => {
      shaped(shader);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 skin, top, bottom, hair;\n${SHADES}\nuniform float dark;\nvarying vec3 vTint, vGlow;`).replace('#include <project_vertex>', `
  vTint = what == ${CLOTH} ? cloths[(has >> 6) & 7] : what == ${STICK} ? vec3(0.05) : what == ${SKIN} ? skin : what == ${TOP} ? top : what == ${BOTTOM} ? ((has >> 1) & 1) == 1 ? skin : bottom : what == ${SKIRT} ? bottom : what == ${HAIR} || what == ${LONG_HAIR} ? hair : what == ${SHOES} ? vec3(0.035, 0.03, 0.035) : what == ${BAG} ? top.brg * 0.55 : what == ${PACK} ? bottom.grb * 0.8 + 0.04 : (has & ${HELMET}) > 0 ? vec3(0.95, 0.62, 0.03) : vec3(0.42, 0.35, 0.24);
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
    // a soft patch under everybody, instead of a real shadow at low quality. At the best one it is smaller: real shadows begin a little
    // away from the feet, and without it people would seem to hover
    const b = new InstancedBufferGeometry(), flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    b.setIndex(flat.index); b.setAttribute('position', flat.getAttribute('position')); b.setAttribute('uv', flat.getAttribute('uv')); b.setAttribute('stand', stand); b.setAttribute('jump', from(32, 1));
    this.blobs = new Mesh(b, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.patch,
      vertexShader: 'attribute vec4 stand; attribute float jump; uniform float wide; varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * wide * stand.w + stand.xyz + vec3(0.0, 0.03 - jump, 0.0), 1.0); }',
      fragmentShader: 'uniform float dark; varying vec2 p; void main() { gl_FragColor = vec4(0.03, 0.03, 0.06, dark * smoothstep(1.0, 0.35, length(p))); }',
    }));
    for (const m of [this.mesh, this.blobs]) { m.frustumCulled = false; scene.add(m); }
    this.setLowDetail(false);
  }

  setLowDetail(low: boolean) { this.mesh.castShadow = !low; this.patch.wide.value = low ? 0.75 : 0.7; this.patch.dark.value = low ? 0.55 : 0.42; }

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
      const v = p.speed, waves = Math.min(1, p.wave * 4), talks = p.chatting && v < 0.2, still = talks || (waves && v < 0.2), o = n++ * EACH;
      out[o + 32] = Math.min(1.7, 0.9 * Math.hypot(p.hx, p.hz)) * Math.sin(Math.PI * k);
      out[o] = p.x + p.hx * k; out[o + 1] = p.y + out[o + 32]; out[o + 2] = p.z + p.hz * k; out[o + 3] = size;
      out[o + 4] = d.tall; out[o + 5] = d.wide; out[o + 6] = p.yaw; out[o + 7] = (d.long ? 1 : 0) + (d.skirt ? 2 : 0) + (d.bag ? 4 : 0) + (d.hat ? 8 : 0) + (d.pack ? 16 : 0) + (d.helmet ? HELMET : 0) + (this.rain && !p.friend && umbrella(p.look) ? 32 + 64 * (p.look % UMBRELLAS.length) : 0);
      out[o + 8] = still ? (performance.now() / (waves ? 1100 : 2600) + p.look * 0.37) % 1 : p.stride; out[o + 9] = v < 0.15 ? 0 : v; out[o + 10] = p.fear; out[o + 11] = waves ? 1 + waves : talks ? 1 : 0;
      skins[d.skin].toArray(out, o + 12); tops[d.top].toArray(out, o + 15); bottoms[d.bottom].toArray(out, o + 18); hairs[d.hair].toArray(out, o + 21);
      pose(p.stride, p.going / d.wide, out, o + 24);
      if (p.sit > 0.01) seated(p.sit, out, o + 24);
    }
    this.count = n;
    this.mesh.geometry.instanceCount = this.blobs.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    this.data.clearUpdateRanges(); this.data.addUpdateRange(0, n * EACH); this.data.needsUpdate = true;
  }
  get drawn() { return this.count; }
}
