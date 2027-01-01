/** What the player's car leaves behind: wet tracks and spray in the rain, mud on wet grass, and a trail of dust where the ground is soft and dry. */
import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type Scene } from 'three';
import type { Ground } from '../city/ground.ts';
import { light } from '../city/light.ts';
import { grainMap } from '../city/materials.ts';
import { DESIGNS } from './shapes.ts';
import type { VehicleId } from './vehicles.ts';

/** Tracks: pieces for each wheel, seconds until they are gone, and the least length of a piece in metres. */
const PIECES = 128, LIFE = 4.5, PIECE = 0.5;
/** Further than this in one frame is not driving: the car has been put somewhere else. */
const LEAP = 4;
/** Metres until wheels are dry again under a roof. */
const DRY = 35;
/** Clouds and drops at once, and metres between two clouds from the same wheel. */
const MOST = 260, APART = { dust: 0.38, spray: 0.6 };
/** The least speed for them, in m/s. */
const LEAST = { dust: 2.5, spray: 5 };
/** As the screen shows them: see light.ts. */
const shown = (c: Color) => c.clone().convertLinearToSRGB();
const DUST = shown(new Color(0xe0cda6)), WATER = shown(new Color(0xe2eefa)), MUD = shown(new Color(0x6b4f33));

/** A cloud, which grows and gets thinner, or a drop, which falls. */
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; grows: number; falls: number; thick: number; seed: number; colour: Color }
/** Where a wheel last left something. left, right: the end of its track. mud: 1 if the ground was soft there. */
interface Wheel { x: number; z: number; left: number[]; right: number[]; piece: number; since: number; mud: number }
export interface Mover { x: number; y: number; z: number; yaw: number; vx: number; vz: number; jumping: boolean; sliding: boolean; id: VehicleId }

export class Wake {
  private ground: Pick<Ground, 'surface' | 'soft'>;
  private tracks: Mesh<BufferGeometry, ShaderMaterial>;
  private cloud: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly puffs: Puff[] = [];
  private wheels: (Wheel | null)[] = [null, null];
  private next = [0, 0];
  private clock = 0;
  /** How wet the wheels are, 0 to 1. */
  private soaked = 0;
  private share = 1;

  constructor(scene: Scene, ground: Pick<Ground, 'surface' | 'soft'>) {
    this.ground = ground;
    const g = new BufferGeometry(), points = PIECES * 2 * 4;
    // mark: side of the track, when it was made, how clear it is, and how muddy
    for (const [name, size] of [['position', 3], ['mark', 4]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(points * size), size).setUsage(DynamicDrawUsage));
    g.setIndex(Array.from({ length: PIECES * 2 }, (_, i) => [0, 1, 2, 1, 3, 2].map((k) => i * 4 + k)).flat());
    this.tracks = new Mesh(g, new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30,
      uniforms: { now: { value: 0 }, day: { value: 1 }, grainMap },
      vertexShader: `attribute vec4 mark; varying vec4 m; varying vec2 at; void main() { m = mark; at = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
      uniform float now, day; uniform sampler2D grainMap; varying vec4 m; varying vec2 at;
      void main() {
        float age = (now - m.y) / ${LIFE.toFixed(1)};
        if (age >= 1.0 || m.z <= 0.0) discard;
        // it closes again in patches, as water does
        float patches = texture2D(grainMap, at * 0.021).r * 0.6 + texture2D(grainMap, at * 0.06).r * 0.4, left = smoothstep(-0.03, 0.03, patches + 0.32 - age);
        float side = abs(m.x), soft = fwidth(m.x), rough = texture2D(grainMap, at * 0.09).r, line = smoothstep(0.0, soft, side - 0.5 - 0.4 * rough) * smoothstep(0.25, 0.4, rough) * (1.0 - m.w);
        vec3 water = mix(vec3(0.07, 0.08, 0.13), vec3(0.8, 0.88, 0.97), line) * mix(0.55, 1.0, day), mud = vec3(0.3, 0.215, 0.14) * mix(0.45, 1.0, day);
        float clear = mix(mix(0.42, 0.72 * max(0.0, 1.0 - age * 1.5), line), 0.75, m.w);
        gl_FragColor = vec4(mix(water, mud, m.w), clear * m.z * left * smoothstep(1.0, 0.7, age) * (1.0 - smoothstep(1.0 - soft, 1.0, side)));
      }`,
    }));
    this.tracks.renderOrder = 22;
    const q = new InstancedBufferGeometry();
    q.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    q.setIndex([0, 1, 2, 0, 2, 3]);
    for (const name of ['place', 'look']) q.setAttribute(name, new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage));
    q.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(MOST), 1).setUsage(DynamicDrawUsage));
    q.instanceCount = 0;
    this.cloud = new Mesh(q, new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { day: this.tracks.material.uniforms.day },
      vertexShader: /* glsl */ `
      attribute vec4 place, look; attribute float seed; varying vec2 p; varying vec4 colour; varying float s;
      void main() {
        vec4 v = viewMatrix * vec4(place.xyz, 1.0);
        v.xy += position.xy * place.w;
        p = position.xy; s = seed;
        colour = vec4(look.rgb, look.a * smoothstep(1.2, 5.0, -v.z)); // it never covers the whole picture
        gl_Position = projectionMatrix * v;
      }`,
      fragmentShader: /* glsl */ `
      uniform float day; varying vec2 p; varying vec4 colour; varying float s;
      void main() {
        float r = length(p), a = atan(p.y, p.x), edge = 0.86 + 0.07 * sin(a * 3.0 + s) + 0.05 * sin(a * 5.0 + s * 2.3), soft = max(fwidth(r), 0.02);
        float inside = smoothstep(edge, edge - soft, r), top = smoothstep(0.0, 0.06, p.y * 0.9 + 0.3 * p.x - 0.35 * r + 0.24);
        if (inside <= 0.0) discard;
        gl_FragColor = vec4(colour.rgb * mix(0.86, 1.0, top) * mix(0.4, 1.0, day), colour.a * inside * smoothstep(-0.85, -0.25, p.y)); // thin at the bottom, where the ground cuts it
      }`,
    }));
    this.cloud.renderOrder = 26;
    for (const m of [this.tracks, this.cloud]) { m.frustumCulled = false; scene.add(m); }
  }

  setLowDetail(low: boolean) { this.share = low ? 0.5 : 1; }

  /** rain: 0 when it is dry or under a roof, 1 in the open. */
  draw(dt: number, car: Mover, rain: number) {
    if (dt > 0) {
      this.clock += dt;
      this.soaked = Math.max(rain, this.soaked);
      this.roll(car, rain);
      this.fly(dt);
    }
    const u = this.tracks.material.uniforms;
    u.now.value = this.clock;
    u.day.value = Math.min(1, light.haze.value.g * 1.1);
  }

  private roll(car: Mover, rain: number) {
    const { wheel } = DESIGNS[car.id], s = Math.sin(car.yaw), c = Math.cos(car.yaw), speed = Math.hypot(car.vx, car.vz);
    for (const i of [0, 1]) {
      const side = i ? wheel.x : -wheel.x, x = car.x + c * side + s * wheel.z, z = car.z - s * side + c * wheel.z, last = this.wheels[i];
      if (car.jumping || (last && Math.hypot(x - last.x, z - last.z) > LEAP)) { this.wheels[i] = null; continue; }
      if (!last) { this.wheels[i] = { x, z, left: [], right: [], piece: -1, since: 0, mud: 0 }; continue; }
      const dx = x - last.x, dz = z - last.z, far = Math.hypot(dx, dz);
      if (far < 0.05) continue;
      const y = this.ground.surface(x, z, car.y + 0.8);
      if (!(Math.abs(y - car.y) < 1.5)) { this.wheels[i] = null; continue; }
      const whole = far >= Math.max(PIECE, speed * 0.035), wet = this.soaked;
      // the end of the track goes along with the wheel, until the piece is long enough
      if (wet > 0.02) {
        const nx = (-dz / far) * wheel.wide * 0.62, nz = (dx / far) * wheel.wide * 0.62, left = [x - nx, y + 0.02, z - nz], right = [x + nx, y + 0.02, z + nz];
        if (last.left.length) {
          if (last.piece < 0) { last.piece = this.next[i]; this.next[i] = (last.piece + 1) % PIECES; }
          if (whole) last.mud = rain > 0 && this.ground.soft(x, z, y) ? 1 : 0;
          this.lay(i * PIECES + last.piece, last, left, right, wet, last.mud);
        }
        if (whole || !last.left.length) { last.left = left; last.right = right; last.piece = -1; }
      }
      if (!whole) continue;
      if (!rain) this.soaked = Math.max(0, wet - far / DRY / 2);
      const kind = rain ? 'spray' : 'dust';
      last.x = x; last.z = z; last.since += far;
      if (speed < LEAST[kind] || last.since < APART[kind] / this.share) continue;
      last.since = 0;
      const soft = this.ground.soft(x, z, y);
      if (rain) this.splash(x, y, z, car, speed, !!soft); else if (soft) this.raise(x, y, z, car, speed, soft);
    }
  }

  /** One piece of a track, from where the last one ended. */
  private lay(piece: number, from: Wheel, left: number[], right: number[], clear: number, mud: number) {
    const { position, mark } = this.tracks.geometry.attributes as Record<string, BufferAttribute>, p = position.array, m = mark.array, o = piece * 12, q = piece * 16;
    [from.left, from.right, left, right].forEach((v, k) => { p.set(v, o + k * 3); m.set([k % 2 ? 1 : -1, this.clock, clear, mud], q + k * 4); });
    position.needsUpdate = mark.needsUpdate = true;
  }

  private add(x: number, y: number, z: number, car: Mover, drag: number, wild: number, p: Omit<Puff, 'x' | 'y' | 'z' | 'vx' | 'vz' | 'age' | 'seed'>) {
    const any = () => Math.random() - 0.5;
    if (this.puffs.length >= MOST) this.puffs.shift();
    this.puffs.push({ x: x + any() * 0.25, y, z: z + any() * 0.25, vx: car.vx * drag + any() * wild, vz: car.vz * drag + any() * wild, age: 0, seed: Math.random() * 6.28, ...p });
  }

  private raise(x: number, y: number, z: number, car: Mover, speed: number, soft: Color) {
    const hard = Math.min(1, speed / 16) * (car.sliding ? 1.3 : 1), r = Math.random();
    this.add(x, y, z, car, 0.14, 1.5, { vy: 0.2 + 0.7 * hard * r, life: 1 + Math.random(), size: 0.13 + 0.12 * hard * (0.6 + r), grows: 2.2, falls: 0, thick: 0.5 + 0.35 * hard, colour: shown(soft).lerp(DUST, 0.85) });
  }

  private splash(x: number, y: number, z: number, car: Mover, speed: number, mud: boolean) {
    const hard = Math.min(1, speed / 18), colour = mud ? MUD : WATER;
    if (!mud) this.add(x, y, z, car, 0.35, 0.8, { vy: 0.4 + 0.6 * hard, life: 0.45 + 0.3 * Math.random(), size: 0.1 + 0.1 * hard, grows: 2.2, falls: 0, thick: 0.1 + 0.2 * hard, colour });
    for (let k = 0; k < 1 + 3 * hard * this.share; k++) this.add(x, y + 0.05, z, car, 0.3, 2.6, { vy: 0.9 + 2.2 * hard * Math.random(), life: 0.35 + 0.25 * Math.random(), size: 0.018 + 0.03 * Math.random() + (mud ? 0.012 : 0), grows: 0, falls: 9, thick: 0.9, colour });
  }

  private fly(dt: number) {
    const { puffs } = this, g = this.cloud.geometry, slow = Math.exp(-2.2 * dt);
    for (let i = puffs.length - 1; i >= 0; i--) if ((puffs[i].age += dt) >= puffs[i].life) puffs.splice(i, 1);
    g.instanceCount = puffs.length;
    if (!puffs.length) return;
    const { place, look, seed } = g.attributes as Record<string, InstancedBufferAttribute>;
    puffs.forEach((p, i) => {
      if (p.falls) p.vy -= p.falls * dt; else { p.vx *= slow; p.vz *= slow; p.vy *= slow; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      // clouds stand on the ground while they grow
      const t = p.age / p.life, size = p.size * (1 + p.grows * Math.sqrt(t));
      place.setXYZW(i, p.x, p.y + (p.falls ? 0 : size * 0.65), p.z, size);
      look.setXYZW(i, p.colour.r, p.colour.g, p.colour.b, p.thick * (p.falls ? 1 : (1 - t) * (1 - t * 0.4)));
      seed.setX(i, p.seed);
    });
    place.needsUpdate = look.needsUpdate = seed.needsUpdate = true;
  }
}
