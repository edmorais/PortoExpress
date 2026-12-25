/**
 * Cartoon light, the same for everything in the city: ground, buildings, trees and cars.
 *
 * How bright a surface is comes from one small picture (bands), looked up once per pixel: from left to right how much the
 * surface faces the sun, from bottom to top how much it faces the sky. Shadows count as facing away from the sun, so
 * their edges get the same bands. A time of day is only numbers: they change this picture and a few colours.
 */
import { BackSide, Color, DataTexture, HalfFloatType, LinearFilter, Mesh, RGBAFormat, ShaderMaterial, SphereGeometry, Vector3, type Material, type Texture, type WebGLProgramParametersWithUniforms } from 'three';

type Tint = [colour: string, strength: number];
export const TIMES = ['morning', 'noon', 'dusk', 'night'] as const;
export type Time = (typeof TIMES)[number];

interface Palette {
  /** Where the sun or the moon stands: degrees from north, clockwise, and degrees above the horizon. */
  sun: [number, number];
  /** Light on surfaces: in the sun, in the shade on walls, and in the shade on the ground. */
  light: Tint; shade: Tint; floor: Tint;
  /** The sky at the horizon, which is also the haze, higher up, and around the sun. */
  low: string; high: string; glow: string; disc: string;
  clouds: string;
  /** Haze: begins at, complete at (metres), and how much of it there is at most. */
  haze: [number, number, number];
  /** Share of the windows with light on, and strength of the street lamps. Both 0 by day. */
  windows?: number; lamps?: number; stars?: number;
}
const step = (a: number, b: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const SUN = { morning: [105, 27], noon: [205, 56], dusk: [282, 15], night: [130, 48] } satisfies Record<Time, [number, number]>;

/** Like a comic book: three flat tones, strong colours, and dark lines along all edges (see ink.ts). */
const HOURS: Record<Time, Palette> = {
  morning: { sun: SUN.morning, light: ['#ffe9b8', 1.25], shade: ['#a0a8e8', 0.8], floor: ['#9ca4e4', 0.86], low: '#ffe3b0', high: '#58b4ee', glow: '#fff3c0', disc: '#fffdf0', clouds: '#ffffff', haze: [250, 2100, 0.9] },
  noon: { sun: SUN.noon, light: ['#fffbee', 1.25], shade: ['#a0b4f0', 0.84], floor: ['#a0b2ee', 0.9], low: '#bfe8f7', high: '#2f97ea', glow: '#e4f7f7', disc: '#fff9c8', clouds: '#ffffff', haze: [300, 2200, 0.85] },
  dusk: { sun: SUN.dusk, light: ['#ffab66', 1.45], shade: ['#9a7cd4', 0.68], floor: ['#9278d2', 0.76], low: '#ffb070', high: '#5a62b8', glow: '#ffe08a', disc: '#fff3b0', clouds: '#ff8f80', haze: [250, 2000, 0.9], windows: 0.25, lamps: 0.5 },
  night: { sun: SUN.night, light: ['#90acff', 0.5], shade: ['#6478d0', 0.38], floor: ['#667cd6', 0.68], low: '#36509c', high: '#111a4a', glow: '#5872c0', disc: '#fff7cf', clouds: '#3b55a0', haze: [250, 1900, 0.85], windows: 0.42, lamps: 1, stars: 1 },
};
/** From 0 to 1: how a surface is lit that faces the sun this much (-1 to 1). */
const tones = (facing: number) => 0.55 * step(-0.06, 0.14, facing) + 0.45 * step(0.42, 0.62, facing);
export const lampsLit = (time: Time) => !!HOURS[time].lamps;

const WIDE = 256, ROWS = 16;
const table = new DataTexture(new Uint16Array(WIDE * ROWS * 4), WIDE, ROWS, RGBAFormat, HalfFloatType);
table.minFilter = table.magFilter = LinearFilter;

/** Colours here are as they appear on the screen, except light, which is multiplied with the colours of the map. */
export const light = {
  bands: { value: table },
  haze: { value: new Color() }, hazeReach: { value: new Vector3() },
  /** Light of street lamps and headlights, seen from above: a picture of the area around the car. See lamps.ts. */
  pools: { value: null as Texture | null }, poolsAt: { value: new Vector3() }, lamp: { value: new Color() },
  room: { value: new Color() }, windows: { value: 0 },
  /** 1 while there are ink lines. */
  inked: { value: 0 },
  /** The sky as rivers and the sea show it. */
  mirror: { value: new Color() },
};
const sky = {
  low: { value: new Color() }, high: { value: new Color() }, glow: { value: new Color() }, disc: { value: new Color() }, clouds: { value: new Color() },
  sun: { value: new Vector3() }, stars: { value: 0 }, grainMap: { value: null as Texture | null },
};
/** Towards the sun or the moon. */
export const sunward = sky.sun.value;
/** A colour as the screen shows it. The shaders use a square root, which is quicker than the exact curve. */
const shown = (to: Color, hex: string) => { to.set(hex); return to.setRGB(Math.sqrt(to.r), Math.sqrt(to.g), Math.sqrt(to.b)); };
const half = (v: number) => { // to a 16-bit float; enough for positive numbers of ordinary size
  if (v < 6.2e-5) return 0;
  const e = Math.floor(Math.log2(v));
  return ((e + 15) << 10) + Math.min(1023, Math.round((v / 2 ** e - 1) * 1024));
};

let night = false, dressed: Material[] = [];
export const LAMP = '#ffbe6a';

/** Changes the light of the whole city. reach: how far away buildings are drawn, in metres. */
export function setLight(time: Time, reach: number) {
  const p = HOURS[time], [az, up] = p.sun.map((d) => (d * Math.PI) / 180);
  sunward.set(Math.cos(up) * Math.sin(az), Math.sin(up), -Math.cos(up) * Math.cos(az));
  const [sun, wall, floor] = [p.light, p.shade, p.floor].map(([hex, k]) => new Color(hex).multiplyScalar(k)), c = new Color(), s = new Color();
  for (let j = 0; j < ROWS; j++) {
    const v = (j / (ROWS - 1)) * 2 - 1, flat = j === ROWS - 1;
    if (flat) s.copy(floor); else s.copy(wall).multiplyScalar(1 + 0.22 * v);
    for (let i = 0; i < WIDE; i++) {
      const f = (i / (WIDE - 1)) * 2 - 1;
      // the ground counts as fully lit even when the sun is low, or roads would be dark every evening
      c.copy(s).lerp(sun, flat ? step(0, 0.75, f / sunward.y) : tones(f));
      table.image.data!.set([half(c.r), half(c.g), half(c.b), 15360], (j * WIDE + i) * 4);
    }
  }
  table.needsUpdate = true;
  shown(light.haze.value, p.low);
  light.hazeReach.value.set(p.haze[0], 1 / (Math.min(p.haze[1], reach) - p.haze[0]), p.haze[2]);
  light.lamp.value.set(LAMP).multiplyScalar(1.5 * (p.lamps ?? 0));
  light.room.value.set('#ffc566').multiplyScalar(0.55 + 0.45 * (p.lamps ?? 0));
  light.windows.value = p.windows ?? 0;
  light.mirror.value.set(p.high).lerp(c.set(p.low), 0.3);
  for (const name of ['low', 'high', 'glow', 'disc', 'clouds'] as const) shown(sky[name].value, p[name]);
  sky.stars.value = p.stars ?? 0;
  if (night !== !!p.lamps) {
    night = !!p.lamps;
    for (const m of dressed) m.needsUpdate = true;
  }
}

const DECLARE = /* glsl */ `#include <shadowmap_pars_fragment>
uniform sampler2D bands;
uniform vec3 haze, hazeReach;
uniform float inked;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined(NO_SHADOW)
/** Share of the sunlight that gets to a point. The usual pattern changes from pixel to pixel, which frays clear edges. */
float sunlit() {
  DirectionalLightShadow s = directionalLightShadows[0];
  #ifdef SHADOWMAP_TYPE_PCF
    vec3 c = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
    if (min(c.x, c.y) < 0.0 || max(max(c.x, c.y), c.z) > 1.0) return 1.0;
    c.z += s.shadowBias;
    vec2 t = 1.0 / s.shadowMapSize;
    float sum = 0.0;
    #define TAP(x, y) sum += texture(directionalShadowMap[0], c + vec3(vec2(x, y) * t, 0.0));
    TAP(-2.1, -0.9) TAP(-0.7, -2.1) TAP(0.9, -1.7) TAP(2.1, -0.4) TAP(1.9, 1.2) TAP(0.4, 2.2) TAP(-1.2, 1.7) TAP(0.0, 0.0)
    return sum * 0.125;
  #else
    return getShadow(directionalShadowMap[0], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, vDirectionalShadowCoord[0]);
  #endif
}
#endif
vec3 daylight(vec3 n) {
  float facing = dot(n, directionalLights[0].direction);
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined(NO_SHADOW)
    if (receiveShadow) facing = min(facing, sunlit() * 2.0 - 1.0);
  #endif
  return texture2D(bands, vec2(facing, dot(n, hemisphereLights[0].direction)) * 0.5 + 0.5).rgb;
}
#ifdef NIGHT
  uniform sampler2D pools;
  uniform vec3 lamp;
  varying vec2 vPool;
#endif`;

/** Colours a little stronger than in the map. Done at the corners of shapes, not for every pixel. */
export const VIVID = (c: string) => `max(mix(vec3(dot(${c}, vec3(0.25, 0.65, 0.1))), ${c}, 1.25), ${c} * 0.5)`;
export function vivid(c: Color) {
  const l = c.r * 0.25 + c.g * 0.65 + c.b * 0.1, more = (v: number) => Math.max(l + (v - l) * 1.25, v * 0.5);
  return c.setRGB(more(c.r), more(c.g), more(c.b));
}

/**
 * Gives a Lambert material this light. reach: how much light of street lamps and of headlights gets to a point (GLSL).
 * ground: whether it tells the ink lines, with alpha 0, which of its surfaces one can drive on.
 */
export function cartoon(material: Material, reach = 'vec2(1.0)', shadows = true, ground = false) {
  const before = material.onBeforeCompile, own = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey : null, name = own ? '' : before.toString();
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, light);
    const lit = night && reach !== '';
    const top = `${lit ? '#define NIGHT\n' : ''}${shadows ? '' : '#define NO_SHADOW\n'}`;
    shader.vertexShader = top + shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>\n  #ifdef USE_COLOR_ALPHA\n  vColor.rgb = ${VIVID('vColor.rgb')};\n  #endif`);
    if (lit) shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 poolsAt;\nvarying vec2 vPool;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vec4 inCity = vec4(transformed, 1.0);\n  #ifdef USE_INSTANCING\n  inCity = instanceMatrix * inCity;\n  #endif\n  vPool = ((modelMatrix * inCity).xz - poolsAt.xy) * poolsAt.z + 0.5;');
    shader.fragmentShader = top + shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', DECLARE)
      .replace('#include <lights_fragment_begin>', /* glsl */ `
  vec3 brightness = daylight(normal);
  #ifdef NIGHT
    brightness += dot(texture2D(pools, vPool).rg, ${reach || 'vec2(0.0)'}) * lamp;
  #endif
  reflectedLight.indirectDiffuse = diffuseColor.rgb * brightness;`)
      .replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '')
      .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', 'gl_FragColor.rgb = sqrt(gl_FragColor.rgb);')
      .replace('#include <fog_fragment>', /* glsl */ `
  float away = clamp((vFogDepth - hazeReach.x) * hazeReach.y, 0.0, 1.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, haze, away * (2.0 - away) * hazeReach.z);${ground ? '\n  gl_FragColor.a = 1.0 - inked * step(0.8, dot(normal, hemisphereLights[0].direction));' : ''}`);
  };
  material.customProgramCacheKey = () => `cartoon ${night} ${ground} ${reach} ${own?.call(material) ?? name}`;
  dressed.push(material);
  material.needsUpdate = true;
  return material;
}

/** The sky: from the horizon up, with the sun or the moon, a few clouds, and stars. */
export function cartoonSky(options: object, grainMap: Texture) {
  sky.grainMap.value = grainMap;
  const mesh = new Mesh(new SphereGeometry(1000, 24, 12), new ShaderMaterial({
    side: BackSide, fog: false, ...options, uniforms: sky,
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }',
    fragmentShader: /* glsl */ `varying vec3 d; uniform vec3 low, high, glow, disc, clouds, sun; uniform float stars; uniform sampler2D grainMap;
    void main() {
      vec3 n = normalize(d);
      float up = max(n.y, 0.0), near = dot(n, sun);
      vec3 c = mix(low, high, smoothstep(0.0, 0.55, up));
      float ring = clamp(1.0 - acos(clamp(near, -1.0, 1.0)) * 1.25, 0.0, 1.0), k = ring * 5.0;
      ring = (floor(k) + smoothstep(0.0, 0.03, fract(k)) - 1.0) * 0.2; // clear rings around the sun
      c = mix(c, glow, clamp(ring, 0.0, 1.0) * 0.8);
      if (stars > 0.0) {
        vec3 g = n * 70.0, cell = floor(g);
        float r = fract(sin(dot(cell, vec3(12.99, 78.23, 37.72))) * 43758.55);
        c += stars * smoothstep(0.3, 0.1, length(fract(g) - 0.5)) * step(0.985, r) * smoothstep(0.05, 0.3, up) * (0.4 + 0.6 * fract(r * 977.0));
      }
      c = mix(c, disc, smoothstep(0.99885, 0.99905, near));
      vec2 p = n.xz / (n.y + 0.16);
      float v = texture2D(grainMap, p * vec2(0.022, 0.034) + vec2(0.62, 0.13)).r * 0.7 + texture2D(grainMap, p * vec2(0.06, 0.11)).r * 0.3;
      c = mix(c, clouds, smoothstep(0.6, 0.612, v) * smoothstep(0.03, 0.16, n.y) * 0.85);
      gl_FragColor = vec4(c, 1.0);
    }`,
  }));
  mesh.renderOrder = 20;
  mesh.frustumCulled = false;
  return mesh;
}
