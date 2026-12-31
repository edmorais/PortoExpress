/**
 * Cartoon light, the same for everything in the city: ground, buildings, trees and cars.
 *
 * How bright a surface is comes from one small picture (bands), looked up once per pixel: from left to right how much the
 * surface faces the sun, from bottom to top how much it faces the sky. Shadows count as facing away from the sun, so
 * their edges get the same bands. An hour of the day is only numbers (see day.ts): they change this picture and a few colours.
 */
import { BackSide, Color, DataTexture, HalfFloatType, LinearFilter, Mesh, RGBAFormat, ShaderMaterial, SphereGeometry, SRGBColorSpace, Vector2, Vector3, type Material, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import { sunAt, type Day, type RGB } from './day.ts';
import { FOG, fogAt } from './weather.ts';

const step = (a: number, b: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
/** From 0 to 1: how a surface is lit that faces the sun this much (-1 to 1). */
const tones = (facing: number) => 0.55 * step(-0.06, 0.14, facing) + 0.45 * step(0.42, 0.62, facing);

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
  /** From 0 by day to 1 at night, for lights and colours that change with it. */
  dark: { value: 0 },
  /** 1 while there are ink lines. */
  inked: { value: 0 },
  /** The sky as rivers and the sea show it. */
  mirror: { value: new Color() },
  /** Fog that lies low: how thick it is where the camera is, for every metre, and how fast it thins out with height. */
  mist: { value: new Vector2(0, 1 / FOG.high) },
  /** How wet the streets are, 0 to 1, and seconds for the drops that fall on them. */
  wet: { value: 0 }, moment: { value: 0 },
};
const sky = {
  low: { value: new Color() }, high: { value: new Color() }, glow: { value: new Color() }, disc: { value: new Color() }, clouds: { value: new Color() },
  sun: { value: new Vector3() }, shine: { value: 1 }, stars: { value: 0 }, cover: { value: 0 }, grainMap: { value: null as Texture | null }, mist: light.mist,
};
/** Where the light comes from. The sun in the sky can stand a little lower, see day.ts. */
export const sunward = new Vector3(0, 1, 0);
/** A colour as the screen shows it. The shaders use a square root, which is quicker than the exact curve. */
const shown = (to: Color, c: RGB) => { to.setRGB(...c, SRGBColorSpace); return to.setRGB(Math.sqrt(to.r), Math.sqrt(to.g), Math.sqrt(to.b)); };
const half = (v: number) => { // to a 16-bit float; enough for positive numbers of ordinary size
  if (v < 6.2e-5) return 0;
  const e = Math.floor(Math.log2(v));
  return ((e + 15) << 10) + Math.min(1023, Math.round((v / 2 ** e - 1) * 1024));
};

let night = false, dressed: Material[] = [];
export const LAMP = '#ffbe6a';

const TONES = Float32Array.from({ length: WIDE }, (_, i) => tones((i / (WIDE - 1)) * 2 - 1));
/** Whether street lamps, windows and headlights are on. */
export const lampsLit = () => night;
/** Moves the sun or the moon along the sky. */
export function moveSun(hour: number) { sky.sun.value.set(...sunAt(hour).disc); }
/** Lets the light come from where the sun is now. Shadows have to be drawn again after this. */
export function turnLight(hour: number) { sunward.set(...sunAt(hour).from); }

/** Changes the light of the whole city. reach: how far away buildings are drawn, in metres. */
export function setLight(day: Day, reach: number) {
  const [sun, wall, floor] = [day.light, day.shade, day.floor].map(({ rgb, k }) => new Color().setRGB(...rgb, SRGBColorSpace).multiplyScalar(k)), data = table.image.data!, c = new Color();
  for (let j = 0, o = 0; j < ROWS; j++) {
    const flat = j === ROWS - 1, dim = flat ? 1 : 1 + 0.22 * ((j / (ROWS - 1)) * 2 - 1), s = flat ? floor : wall, r = s.r * dim, g = s.g * dim, b = s.b * dim;
    for (let i = 0; i < WIDE; i++, o += 4) {
      // the ground counts as fully lit even when the sun is low, or roads would be dark every evening
      const k = (flat ? step(0, 0.75, ((i / (WIDE - 1)) * 2 - 1) / day.from[1]) : TONES[i]) * day.direct;
      data[o] = half(r + (sun.r - r) * k); data[o + 1] = half(g + (sun.g - g) * k); data[o + 2] = half(b + (sun.b - b) * k); data[o + 3] = 15360;
    }
  }
  table.needsUpdate = true;
  shown(light.haze.value, day.low);
  light.hazeReach.value.set(day.haze[0], 1 / (Math.min(day.haze[1], reach) - day.haze[0]), day.haze[2]);
  light.lamp.value.set(LAMP).multiplyScalar(1.5 * day.lamps);
  light.room.value.set('#ffc566').multiplyScalar(0.55 + 0.45 * day.lamps);
  light.windows.value = day.windows;
  light.dark.value = day.dark;
  light.mirror.value.setRGB(...day.high, SRGBColorSpace).lerp(c.setRGB(...day.low, SRGBColorSpace), 0.3);
  shown(sky.low.value, day.low); shown(sky.high.value, day.high); shown(sky.glow.value, day.glow); shown(sky.disc.value, day.face); shown(sky.clouds.value, day.clouds);
  sky.shine.value = day.shine;
  sky.stars.value = day.stars;
  sky.cover.value = day.cover;
  light.wet.value = day.wet;
  mist = day.mist;
  turnNight(day.lamps > 0 || day.windows > 0 || day.dark > 0);
}
let mist = 0;
/** Fog around the camera, which is this high. inside: how far it is in a tunnel, where there is little. Returns how thick it is for every metre. */
export function lookThroughFog(y: number, inside: number): number { return (light.mist.value.x = mist * fogAt(y) * (1 - 0.8 * inside)); }
/** By day, the shaders leave out everything that lamps and windows need, which makes them quicker. */
function turnNight(on: boolean) {
  if (night === on) return;
  night = on;
  for (const m of dressed) m.needsUpdate = true;
}
/** Draws once as at the other time of day, so that the graphics card knows those shaders before the lamps go on, and driving never stops for them. */
export function rehearse(draw: () => void) { const now = night; turnNight(!now); draw(); turnNight(now); }

const DECLARE = /* glsl */ `#include <shadowmap_pars_fragment>
uniform sampler2D bands;
uniform vec3 haze, hazeReach;
uniform vec2 mist;
uniform float inked;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined(NO_SHADOW)
/** Share of the sunlight that gets to a point. The usual pattern changes from pixel to pixel, which frays clear edges. */
float sunlit() {
  DirectionalLightShadow s = directionalLightShadows[0];
  #ifdef SHADOWMAP_TYPE_PCF
    vec3 c = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
    if (min(c.x, c.y) < 0.0 || max(max(c.x, c.y), c.z) > 1.0) return 1.0;
    c.z += s.shadowBias * MARGIN;
    vec2 t = 1.0 / s.shadowMapSize;
    float sum = 0.0;
    #define TAP(x, y) sum += texture(directionalShadowMap[0], c + vec3(vec2(x, y) * t, 0.0));
    TAP(-2.1, -0.9) TAP(-0.7, -2.1) TAP(0.9, -1.7) TAP(2.1, -0.4) TAP(1.9, 1.2) TAP(0.4, 2.2) TAP(-1.2, 1.7) TAP(0.0, 0.0)
    return sum * 0.125;
  #else
    return getShadow(directionalShadowMap[0], s.shadowMapSize, s.shadowIntensity, s.shadowBias * MARGIN, s.shadowRadius, vDirectionalShadowCoord[0]);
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

/** Roads, and the ceilings above them, but not the lamps there (fourth colour value 0). */
const LEVEL = /* glsl */ `
  float level = dot(normal, hemisphereLights[0].direction);
  gl_FragColor.a = 1.0 - inked * step(0.8, level);
  #ifdef USE_COLOR_ALPHA
  if (level < -0.8 && vColor.a > 0.25) gl_FragColor.a = 1.0 - inked * 0.6; // lines where they meet the walls, but not at their seams
  #endif`;

/**
 * Gives a Lambert material this light. reach: how much light of street lamps and of headlights gets to a point (GLSL).
 * ground: whether it tells the ink lines, with alpha 0, which of its surfaces are roads or ceilings.
 * margin: a shadow begins this much of the usual distance behind what throws it. Something that throws none itself can have
 * little, and then no light shows at the foot of walls. Anything else would get stripes where the sun only grazes it.
 */
export function cartoon(material: Material, reach = 'vec2(1.0)', shadows = true, ground = false, margin = 1) {
  const before = material.onBeforeCompile, own = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey : null, name = own ? '' : before.toString();
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, light);
    const lit = night && reach !== '';
    const top = `${lit ? '#define NIGHT\n' : ''}${shadows ? '' : '#define NO_SHADOW\n'}#define MARGIN ${margin.toFixed(2)}\n`;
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
  away *= (2.0 - away) * hazeReach.z;
  if (mist.x > 0.0) { // all the fog between here and the camera, which is thinner the higher it is
    float rise = -dot(vViewPosition, hemisphereLights[0].direction) * mist.y;
    away = max(away, 1.0 - exp(-mist.x * length(vViewPosition) * (abs(rise) < 0.01 ? 1.0 : (1.0 - exp(-rise)) / rise)));
  }
  gl_FragColor.rgb = mix(gl_FragColor.rgb, haze, away);${ground ? LEVEL : ''}`);
  };
  material.customProgramCacheKey = () => `cartoon ${night} ${ground} ${margin} ${reach} ${own?.call(material) ?? name}`;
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
    fragmentShader: /* glsl */ `varying vec3 d; uniform vec3 low, high, glow, disc, clouds, sun; uniform float shine, stars, cover; uniform vec2 mist; uniform sampler2D grainMap;
    void main() {
      vec3 n = normalize(d);
      float up = max(n.y, 0.0), near = dot(n, sun);
      vec3 c = mix(low, high, smoothstep(0.0, 0.55, up));
      float ring = clamp(1.0 - acos(clamp(near, -1.0, 1.0)) * 1.25, 0.0, 1.0), k = ring * 5.0;
      ring = (floor(k) + smoothstep(0.0, 0.03, fract(k)) - 1.0) * 0.2; // clear rings around the sun
      c = mix(c, glow, clamp(ring, 0.0, 1.0) * 0.8 * shine);
      if (stars > 0.0) {
        vec3 g = n * 70.0, cell = floor(g);
        float r = fract(sin(dot(cell, vec3(12.99, 78.23, 37.72))) * 43758.55);
        c += stars * smoothstep(0.3, 0.1, length(fract(g) - 0.5)) * step(0.985, r) * smoothstep(0.05, 0.3, up) * (0.4 + 0.6 * fract(r * 977.0));
      }
      c = mix(c, disc, smoothstep(0.99885, 0.99905, near) * shine);
      vec2 p = n.xz / (n.y + 0.16);
      float v = texture2D(grainMap, p * vec2(0.022, 0.034) + vec2(0.62, 0.13)).r * 0.7 + texture2D(grainMap, p * vec2(0.06, 0.11)).r * 0.3;
      float edge = mix(0.6, 0.47, cover); // on a rainy day they cover half the sky, with a second, darker layer
      c = mix(c, clouds, smoothstep(edge, edge + 0.012, v) * smoothstep(0.03, 0.16, n.y) * mix(0.85, 0.5, cover));
      c = mix(c, clouds, cover * smoothstep(0.58, 0.592, v) * smoothstep(0.03, 0.16, n.y) * 0.6);
      if (mist.x > 0.0) c = mix(c, low, 1.0 - exp(-mist.x / (mist.y * max(n.y, 0.004))));
      gl_FragColor = vec4(c, 1.0);
    }`,
  }));
  mesh.renderOrder = 20;
  mesh.frustumCulled = false;
  return mesh;
}
