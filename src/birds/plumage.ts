/** Draws all birds of one kind at once. The graphics card moves the wings and the neck of each one. */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, DynamicDrawUsage, IcosahedronGeometry, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshDepthMaterial, MeshLambertMaterial, PlaneGeometry, RGBADepthPacking, ShaderMaterial, type PerspectiveCamera, type Scene, type WebGLProgramParametersWithUniforms } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cartoon, vivid } from '../city/light.ts';
import { FADE, type Bird, type Birds, type Kind } from './flocks.ts';

const MOST = 70, EACH = 16;
/** What a triangle belongs to. Wings lie flat: x is how far out, z along the body. */
const BODY = 0, HEAD = 1, WING = 2, LEG = 3;
/** Pigeons are drawn a little larger than they are, to be seen from a car. */
const SCALE: Record<Kind, number> = { pigeon: 1.4, gull: 1.15 };
/** Feathers of pigeons: most are grey, a few brown, white or dark. */
const COATS = ['#ffffff', '#ffffff', '#ffffff', '#ffffff', '#e8eef5', '#e8eef5', '#b9bcc6', '#d9a98a', '#ffffff'].map((c) => new Color(c));
const WHITE = new Color(2.1, 2.05, 1.95);

/** what: which part. tinted: whether the colour of the coat changes it. */
function part(g: BufferGeometry, colour: string, what: number, side = 0, tinted = 0) {
  const flat = g.index ? g.toNonIndexed() : g, n = flat.getAttribute('position').count, c = vivid(new Color(colour)), hue = new Float32Array(n * 3), data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { hue.set([c.r, c.g, c.b], i * 3); data.set([what, side, tinted], i * 3); }
  flat.deleteAttribute('uv'); flat.deleteAttribute('normal');
  return flat.setAttribute('hue', new BufferAttribute(hue, 3)).setAttribute('part', new BufferAttribute(data, 3));
}
/** A flat piece of a wing: corners as [out, back]. */
function feather(points: [number, number][], side: number) {
  const p: number[] = [];
  for (let i = 1; i + 1 < points.length; i++) for (const k of [0, i, i + 1]) p.push(points[k][0] * side, 0, points[k][1]);
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
}
const egg = (x: number, y: number, z: number, detail = 1) => new IcosahedronGeometry(1, detail).scale(x, y, z);

/** Looks towards -z and stands on the ground. In metres. */
function pigeon() {
  const wings = [-1, 1].flatMap((s) => [part(feather([[0.045, -0.085], [0.17, -0.095], [0.17, 0.045], [0.045, 0.075]], s), '#a3acba', WING, s, 1), part(feather([[0.17, -0.095], [0.29, -0.06], [0.34, 0.03], [0.17, 0.045]], s), '#6b7484', WING, s, 1),
    part(feather([[0.05, 0.02], [0.17, 0.005], [0.17, 0.03], [0.05, 0.047]], s).translate(0, 0.004, 0), '#3f4552', WING, s), part(new BoxGeometry(0.014, 0.085, 0.014).translate(s * 0.032, 0.042, 0.01), '#d2604f', LEG)]);
  return mergeGeometries([...wings, part(egg(0.068, 0.066, 0.125).rotateX(0.16).translate(0, 0.145, 0.01), '#8b94a5', BODY, 0, 1), part(new BoxGeometry(0.075, 0.018, 0.13).rotateX(0.1).translate(0, 0.13, 0.165), '#5a6271', BODY, 0, 1),
    part(egg(0.047, 0.06, 0.047, 0).translate(0, 0.2, -0.085), '#4f8f7f', HEAD), part(egg(0.036, 0.037, 0.042).translate(0, 0.262, -0.1), '#5f6a7e', HEAD, 0, 1), part(new ConeGeometry(0.012, 0.04, 4).rotateX(-Math.PI / 2).translate(0, 0.256, -0.155), '#2f2d35', HEAD),
    ...[-1, 1].map((s) => part(new BoxGeometry(0.006, 0.014, 0.014).translate(s * 0.034, 0.272, -0.112), '#e8772e', HEAD))]);
}
function gull() {
  const wings = [-1, 1].flatMap((s) => [part(feather([[0.05, -0.1], [0.3, -0.15], [0.3, 0], [0.05, 0.07]], s), '#aab4c0', WING, s), part(feather([[0.3, -0.15], [0.5, -0.075], [0.53, 0.012], [0.3, 0]], s), '#aab4c0', WING, s),
    part(feather([[0.5, -0.075], [0.69, 0.03], [0.53, 0.012]], s), '#26262e', WING, s), part(new BoxGeometry(0.016, 0.12, 0.016).translate(s * 0.04, 0.06, 0.01), '#e0a13c', LEG)]);
  return mergeGeometries([...wings, part(egg(0.083, 0.08, 0.19).rotateX(0.1).translate(0, 0.2, 0.01), '#f4f1ea', BODY), part(new BoxGeometry(0.09, 0.018, 0.14).translate(0, 0.195, 0.225), '#f4f1ea', BODY),
    part(egg(0.055, 0.075, 0.06, 0).translate(0, 0.262, -0.135), '#f4f1ea', HEAD), part(egg(0.05, 0.05, 0.06).translate(0, 0.335, -0.16), '#fbf9f3', HEAD), part(new ConeGeometry(0.017, 0.085, 4).rotateX(-Math.PI / 2).translate(0, 0.325, -0.25), '#eeb02c', HEAD),
    ...[-1, 1].map((s) => part(new BoxGeometry(0.008, 0.016, 0.016).translate(s * 0.045, 0.35, -0.178), '#26262e', HEAD))]);
}
/** Where the wing begins and bends, and the height of the shoulders and of the neck, for the shader. */
const JOINTS: Record<Kind, [number, number, number, number, number]> = { pigeon: [0.045, 0.17, 0.175, 0.175, -0.05], gull: [0.05, 0.3, 0.235, 0.235, -0.1] };

const moved = (kind: Kind) => {
  const [root, bend, shoulder, neck, front] = JOINTS[kind].map((v) => v.toFixed(3));
  return /* glsl */ `
  int what = int(part.x + 0.5);
  vec3 p = position;
  float fold = pose.x, side = part.y;
  if (what == ${WING}) {
    float out1 = clamp(abs(p.x), ${root}, ${bend}) - ${root}, out2 = max(0.0, abs(p.x) - ${bend}), up = pose.y, tip = pose.y + pose.z;
    vec3 open = vec3(side * (${root} + out1 * cos(up) + out2 * cos(tip)), ${shoulder} + out1 * sin(up) + out2 * sin(tip) + p.y, p.z);
    // folded, the wing lies along the body and points back
    vec3 shut = vec3(side * (${root} + 0.03 - 0.1 * (out1 + out2)), ${shoulder} + 0.35 * -p.z - 0.02 + p.y, -0.06 + 0.72 * (out1 + out2) + 0.45 * p.z);
    p = mix(open, shut, fold);
  } else if (what == ${HEAD}) { // the neck bends down to the ground
    float a = -1.5 * pose.w, c = cos(a), s = sin(a);
    vec2 q = p.yz - vec2(${neck}, ${front});
    p.yz = vec2(${neck}, ${front}) + vec2(q.x * c + q.y * s, q.y * c - q.x * s) + vec2(-0.05, -0.05) * pose.w;
    p.z -= 0.03 * (1.0 - fold);
  } else if (what == ${LEG}) p.y = mix(${shoulder} - 0.06, p.y, fold);
  p *= stand.w;
  // rolls and pitches around the middle of the body, then turns
  float mid = ${shoulder} * stand.w * 0.8, cr = cos(turn.z), sr = sin(turn.z), cp = cos(turn.y), sp = sin(turn.y), cy = cos(turn.x), sy = sin(turn.x);
  p.y -= mid;
  p.xy = vec2(p.x * cr - p.y * sr, p.x * sr + p.y * cr);
  p.yz = vec2(p.y * cp - p.z * sp, p.y * sp + p.z * cp);
  p.y += mid;
  vec3 transformed = stand.xyz + vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);`;
};
const shaped = (kind: Kind) => (shader: WebGLProgramParametersWithUniforms) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 part, turn;\nattribute vec4 stand, pose;').replace('#include <begin_vertex>', moved(kind));
};

class Drawn {
  private mesh: Mesh<InstancedBufferGeometry>;
  private blobs: Mesh<InstancedBufferGeometry>;
  private data = new InstancedInterleavedBuffer(new Float32Array(MOST * EACH), EACH);
  private kind: Kind;
  private n = 0;

  constructor(scene: Scene, kind: Kind) {
    this.kind = kind;
    const g = new InstancedBufferGeometry(), base = kind === 'pigeon' ? pigeon() : gull();
    base.computeVertexNormals();
    for (const name of ['position', 'normal', 'part', 'hue']) g.setAttribute(name, base.getAttribute(name));
    this.data.setUsage(DynamicDrawUsage);
    const from = (at: number, size: number) => new InterleavedBufferAttribute(this.data, size, at), stand = from(0, 4), high = from(11, 1);
    g.setAttribute('stand', stand); g.setAttribute('pose', from(4, 4)); g.setAttribute('turn', from(8, 3)); g.setAttribute('coat', from(12, 3));
    const material = new MeshLambertMaterial({ flatShading: true, side: DoubleSide });
    material.onBeforeCompile = (shader) => {
      shaped(kind)(shader);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 hue, coat;\nvarying vec3 vTint;').replace('#include <project_vertex>', '  vTint = hue * mix(vec3(1.0), coat, part.z);\n  #include <project_vertex>');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vTint * 0.08;');
    };
    material.customProgramCacheKey = () => `bird ${kind}`;
    cartoon(material);
    this.mesh = new Mesh(g, material);
    const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
    depth.onBeforeCompile = shaped(kind);
    depth.customProgramCacheKey = () => `bird depth ${kind}`;
    this.mesh.customDepthMaterial = depth;
    this.mesh.receiveShadow = true;
    // a soft patch below those on the ground, or just above it
    const b = new InstancedBufferGeometry(), flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    b.setIndex(flat.index); b.setAttribute('position', flat.getAttribute('position')); b.setAttribute('uv', flat.getAttribute('uv')); b.setAttribute('stand', stand); b.setAttribute('high', high);
    this.blobs = new Mesh(b, new ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 stand; attribute float high; varying vec2 p; varying float k; void main() { p = uv * 2.0 - 1.0; k = 0.45 * clamp(1.0 - high * 0.5, 0.0, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position * vec3(${kind === 'pigeon' ? '0.3' : '0.42'}) * stand.w * step(0.01, k) + stand.xyz + vec3(0.0, 0.025 - high, 0.0), 1.0); }`,
      fragmentShader: 'varying vec2 p; varying float k; void main() { gl_FragColor = vec4(0.03, 0.03, 0.06, k * smoothstep(1.0, 0.35, length(p))); }',
    }));
    for (const m of [this.mesh, this.blobs]) { m.frustumCulled = false; scene.add(m); }
  }

  set shadows(on: boolean) { this.mesh.castShadow = on; }
  begin() { this.n = 0; }
  put(b: Bird, k: number) {
    if (this.n >= MOST || k <= 0) return;
    const out = this.data.array, o = this.n++ * EACH, coat = this.kind === 'gull' ? COATS[0] : b.look % 23 === 0 ? WHITE : COATS[b.look % COATS.length];
    out[o] = b.x; out[o + 1] = b.y; out[o + 2] = b.z; out[o + 3] = SCALE[this.kind] * b.size * k;
    out[o + 4] = b.fold; out[o + 5] = b.wing; out[o + 6] = b.tip; out[o + 7] = b.peck;
    out[o + 8] = b.yaw; out[o + 9] = b.pitch; out[o + 10] = b.roll; out[o + 11] = b.high;
    coat.toArray(out, o + 12);
  }
  end() {
    this.mesh.geometry.instanceCount = this.blobs.geometry.instanceCount = this.n;
    this.mesh.visible = this.blobs.visible = this.n > 0;
    this.data.clearUpdateRanges(); this.data.addUpdateRange(0, this.n * EACH); this.data.needsUpdate = true;
  }
}

export class Plumage {
  private kinds: Record<Kind, Drawn>;
  constructor(scene: Scene) { this.kinds = { pigeon: new Drawn(scene, 'pigeon'), gull: new Drawn(scene, 'gull') }; }
  setLowDetail(low: boolean) { for (const k of Object.values(this.kinds)) k.shadows = !low; }

  /** x, z: the player. Birds far away from there are small, so that none appears all at once. */
  draw(birds: Birds, camera: PerspectiveCamera, x: number, z: number) {
    const e = camera.matrixWorld.elements, all = Object.values(this.kinds);
    for (const k of all) k.begin();
    const put = (b: Bird, reach: number) => {
      if ((b.x - e[12]) * -e[8] + (b.y - e[13]) * -e[9] + (b.z - e[14]) * -e[10] < -3) return; // behind the camera
      this.kinds[b.kind].put(b, Math.min(1, (reach + 2 - Math.hypot(b.x - x, b.z - z)) / FADE));
    };
    for (const f of birds.flocks) for (const b of f.birds) put(b, f.path ? birds.sky : birds.reach);
    for (const g of birds.gliders) put(g.bird, birds.sky);
    for (const k of all) k.end();
  }
}
