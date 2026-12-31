/** Rain around the camera, and a few drops on the glass in front of it. The rings on wet streets are in materials.ts. */
import { BufferAttribute, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, type PerspectiveCamera, type Scene } from 'three';
import { light } from './light.ts';

/** The rain falls in a box around the camera, in metres, and what leaves it on one side comes in again on the other. */
const BOX = [30, 17, 30], MOST = 1500, DROPS = 16;
/** How fast it falls, and how far a drop moves while the eye sees it, in seconds. */
const FALL = 12, SEEN = 0.034;

function quads(count: number, seeds: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry(), data = new Float32Array(count * seeds);
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  let seed = 11;
  for (let i = 0; i < data.length; i++) data[i] = (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.setAttribute('drop', new InstancedBufferAttribute(data, seeds));
  return g;
}

export class Rain {
  private streaks: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private glass: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private fallen = [0, 0, 0];
  private eye = new Vector3();
  private soaked = 0;
  private share = 1;

  constructor(scene: Scene) {
    this.streaks = new Mesh(quads(MOST, 4), new ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: DoubleSide,
      uniforms: { offset: { value: new Vector3() }, along: { value: new Vector3() }, tint: { value: new Color() }, pixel: { value: 0.001 }, strong: { value: 1 } },
      vertexShader: /* glsl */ `
      attribute vec4 drop;
      uniform vec3 offset, along;
      uniform float pixel;
      varying float shown, across;
      void main() {
        const vec3 box = vec3(${BOX.map((v) => v.toFixed(1)).join(', ')});
        vec3 p = (fract(drop.xyz + offset) - 0.5) * box, d = along * (0.7 + 0.6 * drop.w); // from the camera
        vec4 a = viewMatrix * vec4(p - d * 0.5, 0.0), b = viewMatrix * vec4(p + d * 0.5, 0.0), v = mix(a, b, position.y * 0.5 + 0.5);
        vec3 side = normalize(cross(b.xyz - a.xyz, v.xyz));
        float wide = max(0.007, -v.z * pixel);
        v.xyz += side * wide * position.x;
        vec3 edge = abs(p) / box;
        shown = smoothstep(0.5, 0.36, max(edge.x, edge.z)) * smoothstep(1.2, 2.6, -v.z) * min(1.0, 0.0085 / (-v.z * pixel) + 0.35);
        across = position.x;
        gl_Position = -v.z < 0.3 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(v.xyz, 1.0);
      }`,
      fragmentShader: 'uniform vec3 tint; uniform float strong; varying float shown, across; void main() { gl_FragColor = vec4(tint, shown * strong); }',
    }));
    this.glass = new Mesh(quads(DROPS, 4), new ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, fog: false,
      uniforms: { moment: light.moment, wide: { value: 1 }, tint: { value: new Color() }, strong: { value: 0 } },
      vertexShader: /* glsl */ `
      attribute vec4 drop;
      uniform float moment, wide;
      varying vec2 p;
      varying float shown;
      float chance(float a) { return fract(sin(a * 91.7 + drop.w * 317.3) * 43758.5); }
      void main() {
        // each one appears somewhere else every time, stays, and then runs down
        float life = moment / (3.5 + 5.0 * drop.z) + drop.x * 7.0, turn = floor(life), t = fract(life), run = smoothstep(0.55, 1.0, t);
        vec2 at = vec2(chance(turn), chance(turn + 0.5)) * 2.0 - 1.0;
        float size = 0.011 + 0.017 * chance(turn + 0.25) * chance(turn + 0.75);
        at.x += 0.02 * sin(run * 9.0 + drop.y * 6.0) * run;
        at.y -= run * run * (0.25 + 0.9 * drop.y);
        p = position.xy * vec2(1.0, 1.0 + 0.9 * run);
        shown = smoothstep(0.0, 0.03, t) * smoothstep(1.0, 0.86, t);
        gl_Position = vec4(at + position.xy * size * vec2(1.0 / wide, 1.25 + 0.9 * run), 0.0, 1.0);
      }`,
      fragmentShader: /* glsl */ `
      uniform vec3 tint; uniform float strong; varying vec2 p; varying float shown;
      void main() {
        float r = length(p), soft = fwidth(r) * 1.2, inside = smoothstep(1.0, 1.0 - soft, r);
        if (inside * shown <= 0.0) discard;
        float line = smoothstep(0.8 - soft, 0.8, r), gleam = smoothstep(0.34 + soft, 0.34, length(p - vec2(-0.3, 0.36))), low = smoothstep(0.62, 0.62 + soft, length(p - vec2(0.12, 0.3)));
        vec3 c = mix(mix(tint * 0.8, tint, low), vec3(0.11, 0.1, 0.17), line);
        c = mix(c, vec3(1.0), gleam);
        gl_FragColor = vec4(c, inside * shown * strong * max(max(line * 0.5, gleam * 0.9), 0.2 + 0.2 * low));
      }`,
    }));
    this.streaks.renderOrder = 30; this.glass.renderOrder = 40;
    for (const m of [this.streaks, this.glass]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
  }

  setLowDetail(low: boolean) { this.share = low ? 0.55 : 1; }

  /** many: 0 when it is dry or under a roof, 1 in the open. vx, vz: how fast the camera goes. pixels: how high the picture is. */
  draw(dt: number, many: number, camera: PerspectiveCamera, vx: number, vz: number, pixels: number) {
    const { streaks, glass, fallen, eye } = this, count = Math.round(MOST * this.share * many);
    this.soaked += Math.max(-dt / 2.5, Math.min(dt / 1.5, many - this.soaked));
    streaks.visible = count > 0; glass.visible = this.soaked > 0;
    if (!count && !glass.visible) return;
    camera.getWorldPosition(eye);
    // a little wind, from the sea
    const wind = 2.2, move = [wind, -FALL, 0.8], at = [eye.x, eye.y, eye.z], u = streaks.material.uniforms, day = Math.min(1, light.haze.value.g * 1.1);
    move.forEach((v, i) => { fallen[i] = (fallen[i] + (v * dt) / BOX[i]) % 1; });
    u.offset.value.set(...at.map((v, i) => { const k = (fallen[i] - v / BOX[i]) % 1; return k < 0 ? k + 1 : k; }) as [number, number, number]);
    u.along.value.set((move[0] - vx) * SEEN, move[1] * SEEN, (move[2] - vz) * SEEN);
    u.pixel.value = (0.7 * Math.tan((camera.fov * Math.PI) / 360)) / pixels;
    u.tint.value.setRGB(0.8, 0.87, 0.98).multiplyScalar(0.55 + 0.45 * day);
    u.strong.value = 0.34 + 0.2 * day;
    streaks.geometry.instanceCount = count;
    glass.material.uniforms.wide.value = camera.aspect;
    glass.material.uniforms.tint.value.copy(light.haze.value);
    glass.material.uniforms.strong.value = this.soaked;
  }
}
