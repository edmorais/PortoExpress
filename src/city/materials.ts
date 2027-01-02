import { AlwaysStencilFunc, Color, DataTexture, DoubleSide, FrontSide, IncrementStencilOp, EqualStencilFunc, LinearFilter, LinearMipmapLinearFilter, MeshBasicMaterial, MeshLambertMaterial, RedFormat, RepeatWrapping, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { buildingMaterial, setSimpleBuildings } from './facades.ts';
import { cartoon, vivid } from './light.ts';
import { EARTH, TUNNEL_CEILING, VERGE } from './tileFormat.ts';
import { HIGH, TUNNEL_LIGHT, TUNNEL_POINTS, TUNNEL_WALLS } from './tunnelPaint.ts';

/** Soft random spots, as a picture that repeats: looking it up is much faster than working it out for every pixel.
 *  It has 64 x 64 spots, and fades to an even grey in the distance by itself. */
function spots() {
  const cells = 64, each = 4, size = cells * each, data = new Uint8Array(size * size);
  let seed = 7;
  const value = Array.from({ length: cells * cells }, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const at = (x: number, y: number) => value[(y % cells) * cells + (x % cells)], ease = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = Math.floor(x / each), j = Math.floor(y / each), u = ease(x / each - i), v = ease(y / each - j);
    data[y * size + x] = 255 * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v);
  }
  const t = new DataTexture(data, size, size, RedFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = t.needsUpdate = true;
  return t;
}
export const grainMap = { value: spots() };
/** The number of times it repeats in a tile of 500 m is whole, so there is no seam between tiles. */
const NOISE = /* glsl */ `
varying vec3 vLocal;
uniform sampler2D grainMap;
float spots(vec2 p, float times) { return texture2D(grainMap, p * times / 500.0).r; }
uniform vec3 mirror;
uniform float wet, moment;
float worn(float g) { return 1.0 + 0.16 * (smoothstep(0.46, 0.54, g) - 0.5); } // lighter and darker spots with clear edges`;

/** Direction a surface faces. Measured from the camera, because places far from the middle of a tile are too rough for it. */
const FACING = /* glsl */ `
vec3 facing() { return inverseTransformDirection(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), viewMatrix); }`;

/** Rain on the ground. */
const GLEAM = /* glsl */ `
// What wet ground shows of the sky, 0 to 1: more in puddles, and the flatter one looks at it. smooth: asphalt and stone, not grass
float gleam(float smoothness) {
  float low = 1.0 - max(0.0, dot(normalize(vViewPosition), hemisphereLights[0].direction));
  float puddle = smoothstep(0.6, 0.62, spots(vLocal.xz, 3.0) * 0.72 + spots(vLocal.xz, 11.0) * 0.28) * smoothness;
  low *= low; low *= low;
  float shine = mix(0.09 + 0.6 * low, 0.32 + 0.58 * low, puddle) * mix(0.3, 1.0, smoothness);
  if (inked > 0.5 && vFogDepth < 34.0) { // rings where drops fall
    vec2 q = vLocal.xz * 2.3, cell = floor(q);
    ivec2 at = ivec2(mod(cell, 256.0));
    float a = texelFetch(grainMap, at, 0).r, b = texelFetch(grainMap, at.yx, 0).r, life = moment * 1.7 + (a + b) * 9.0, t = fract(life);
    vec2 luck = fract(vec2(a, b) * 37.0 + floor(life) * vec2(0.37, 0.71)), middle = 0.25 + 0.5 * luck;
    float r = length(fract(q) - middle), line = max(0.05, fwidth(q.x));
    shine += smoothstep(line, line * 0.4, abs(r - 0.24 * t)) * (1.0 - t) * smoothness * step(luck.x + luck.y, 0.95) * 0.5 * smoothstep(34.0, 18.0, vFogDepth);
  }
  return shine;
}`;

function patch(material: MeshLambertMaterial, colour: string) {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.grainMap = grainMap;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position * 0.02;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FACING}\n${GLEAM}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colour}`);
  };
  return material;
}

/**
 * Lights the ground by its real slope, which every point carries, rather than by its triangles.
 * It travels as normal.x: without an attribute named normal, Three.js shades every triangle flat.
 */
const LEAN = /* glsl */ `
  float lean = normal.x;
  float leanX = floor((lean + 127.5) / 256.0);
  vec3 objectNormal = normalize(vec3(-leanX / 200.0, 1.0, -(lean - leanX * 256.0) / 200.0));`;
function leaning(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', LEAN);
}

/**
 * Compares the depth of a layer as if it lay some metres lower, without moving it on the screen. Every layer is rounded
 * by itself. Without this, grass would show wherever a raised road just hides the asphalt but not the grass below it.
 */
const deeper = (metres: string) => (shader: WebGLProgramParametersWithUniforms) => {
  shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
  float down = ${metres}, over = dot(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz, objectNormal) / objectNormal.y;
  gl_Position.z -= projectionMatrix[3][2] * down / (max(over, 0.3) + down);`);
};
/** Asphalt first, then pavements and paths, then grass. */
const paintDeeper = deeper('(max(color.r, color.b) < 0.14 && color.g < 0.14 ? 0.0 : color.g > color.r * 1.15 ? 0.015 : 0.0075)'), landDeeper = deeper('0.022'), shapeDeeper = deeper('0.03');

/**
 * Everything drawn after the buildings (ground, then land, then sky) only fills pixels nobody has
 * painted yet. Ground layers come top first, so they never flicker and no pixel is shaded twice.
 * The shape of the ground is drawn first, without colour, so hills hide what is behind them.
 * They write their depth, because that shape is a little too low and has hairline cracks, which ink.ts would draw.
 */
export const FILL_GAPS = {
  stencilWrite: true, stencilRef: 0, stencilFunc: EqualStencilFunc, stencilZPass: IncrementStencilOp,
} as const;

const paint = patch(new MeshLambertMaterial({ vertexColors: true, ...FILL_GAPS }), /* glsl */ `
  #ifdef LOW
  float g = spots(vLocal.xz, 16.0);
  #else
  float g = spots(vLocal.xz, 40.0) * 0.6 + spots(vLocal.xz, 7.0) * 0.4;
  #endif
  diffuseColor.rgb *= worn(g);
  float hard = vColor.g > vColor.r * 1.15 ? 0.0 : 1.0, shine = 0.0;
  if (wet > 0.0) shine = gleam(hard) * wet;
  if (vLocal.y < -1.9 || vColor.b > vColor.r * 3.0) { // water shows the sky, also where the rough ground in the distance lets it slope up to the bank
    totalEmissiveRadiance = mirror * (0.6 + 0.5 * (worn(g) - 1.0));
    diffuseColor.rgb *= 0.35;
  } else if (wet > 0.0) {
    diffuseColor.rgb *= 1.0 - wet * mix(0.1, 0.22, hard);
    totalEmissiveRadiance += mirror * shine;
    #ifdef NIGHT
    totalEmissiveRadiance += dot(texture2D(pools, vPool).rg, vec2(1.0)) * lamp * shine * 0.5;
    #endif
  }
`);
const pattern = paint.onBeforeCompile;
paint.onBeforeCompile = (shader, renderer) => { pattern(shader, renderer); leaning(shader); paintDeeper(shader); };
export const groundMaterial = paint;

/** Sits a touch behind the painted ground, which has the same shape, and 3 cm lower: points are rounded to whole steps of 2 cm. */
export const terrainShape = new MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 });
terrainShape.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${LEAN}\ntransformed.y -= 1.5;`);
  shapeDeeper(shader); // like the layers, or it would hide their colours at the top of steep slopes, which are then black
};
/** The shape of the buildings, also drawn first, so that no wall is painted that another one hides. */
export const buildingShape = new MeshBasicMaterial({ colorWrite: false });
/** Bare ground, where nothing is painted. */
export const landMaterial = new MeshLambertMaterial({ color: vivid(new Color(0xb09c80)), ...FILL_GAPS });
landMaterial.onBeforeCompile = (shader) => { leaning(shader); landDeeper(shader); };
/** Rough ground in the distance: always behind everything else, so it never covers anything nearby. */
export const farLandMaterial = landMaterial.clone();
farLandMaterial.color.set(0xffffff);
farLandMaterial.vertexColors = true;
farLandMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\ngl_Position.z = gl_Position.w * 0.999999;');
};
farLandMaterial.customProgramCacheKey = () => 'far';

/**
 * Concrete and asphalt of raised roads and tunnels. The fourth colour value says how a surface is lit:
 * 1 by the sun and sky, 0.5 by the lamps of a tunnel (see tunnelPaint.ts), 0 for a lamp itself. See tools/road_sheets.py.
 * Roads lie a touch behind walls, or their edges would show through these as broken lines, but before terrainShape.
 */
const structure = patch(new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 2 }), /* glsl */ `
  bool verge = abs(vColor.a * 255.0 - ${VERGE}.0) < 0.5, earth = abs(vColor.a * 255.0 - ${EARTH}.0) < 0.5; // these look like the ground beside them
  if (!earth) diffuseColor.rgb *= worn(verge ? spots(vLocal.xz, 40.0) * 0.6 + spots(vLocal.xz, 7.0) * 0.4 : spots(vLocal.xz + vLocal.y * 0.75, 32.0));
  if (wet > 0.0) { // on top, but not in tunnels
    float open = vColor.a > 0.75 && !verge && !earth && facing().y > 0.9 ? wet : 0.0, shine = gleam(1.0) * open;
    diffuseColor.rgb *= 1.0 - 0.22 * open - (verge ? 0.1 * wet : 0.0);
    totalEmissiveRadiance += mirror * shine;
    #ifdef NIGHT
    totalEmissiveRadiance += dot(texture2D(pools, vPool).rg, vec2(1.0)) * lamp * shine * 0.5;
    #endif
  }
`);
const grain = structure.onBeforeCompile;
/** up: how high above the road a surface is (GLSL). */
const inTunnels = (up: string) => (shader: WebGLProgramParametersWithUniforms, renderer: WebGLRenderer) => {
  grain(shader, renderer);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${TUNNEL_POINTS.declare}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${TUNNEL_POINTS.set}`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${TUNNEL_LIGHT}`).replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
  vec3 indoors = tunnelLight(${up});
  if (vColor.a < 0.75) {
    reflectedLight.directDiffuse = vec3(0.0);
    reflectedLight.indirectDiffuse = diffuseColor.rgb * (vColor.a < 0.25 ? vec3(2.2) : indoors);
  }`);
};
structure.onBeforeCompile = inTunnels(`abs(vColor.a * 255.0 - ${TUNNEL_CEILING}.0) < 0.5 || facing().y < -0.5 ? 4.5 : 0.0`); // a ceiling or the road
const structured = structure.onBeforeCompile;
/** The same for walls, posts and frames. */
const upright = structure.clone();
upright.onBeforeCompile = inTunnels('2.2');
upright.polygonOffsetFactor = 0;
upright.polygonOffsetUnits = -4;
/** Fences: upright bars with gaps between them, which blur into a thin veil further away. */
const bars = upright.clone();
bars.onBeforeCompile = (shader, renderer) => {
  structured(shader, renderer);
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
  vec3 side = facing();
  float along = (abs(side.x) > abs(side.z) * 1.013 ? vLocal.z : vLocal.x) * 6.0, wide = min(fwidth(along), 1.0);
  float bar = 1.0 - smoothstep(0.17 - wide * 0.5, 0.17 + wide * 0.5, abs(fract(along) - 0.5));
  diffuseColor.a = mix(bar, 0.32, smoothstep(0.35, 0.9, wide));
  #ifndef ALPHA_TO_COVERAGE
    if (diffuseColor.a < 0.5 && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y) * 2.0, 4.0) > 0.5) discard;
  #endif
  if (diffuseColor.a < 0.05) discard; // last, because the lighting compares neighbouring pixels
  #include <opaque_fragment>`);
};
bars.customProgramCacheKey = () => 'bars';
/**
 * Railings of balconies: thin bars between two rails. They leave no trace in the depth, so the ink lines do not go around
 * every bar, and mark their pixels as painted for the ground instead. Drawn after everything else that stands upright.
 */
export const railings = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide, depthWrite: false, stencilWrite: true, stencilFunc: AlwaysStencilFunc, stencilZPass: IncrementStencilOp });
railings.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLocal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position * 0.02;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
    .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FACING}`)
    .replace('#include <color_fragment>', 'diffuseColor.rgb = vec3(0.022, 0.034, 0.038);')
    .replace('#include <opaque_fragment>', /* glsl */ `
  vec3 side = facing();
  float along = (abs(side.x) > abs(side.z) * 1.013 ? vLocal.z : vLocal.x) * 7.5, wide = min(fwidth(along), 1.0), up = vColor.r, high = fwidth(up);
  float bar = 1.0 - smoothstep(0.13 - wide * 0.5, 0.13 + wide * 0.5, abs(fract(along) - 0.5));
  bar = mix(bar, 0.26, smoothstep(0.35, 0.9, wide));
  float rails = max(smoothstep(0.94 - high, 0.94, up), max(1.0 - smoothstep(0.05, 0.05 + high, up), smoothstep(0.02 + high * 0.5, 0.02 - high * 0.5, abs(up - 0.8))));
  diffuseColor.a = max(bar, rails);
  #ifndef ALPHA_TO_COVERAGE
    if (diffuseColor.a < 0.5 && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y) * 2.0, 4.0) > 0.5) discard;
  #endif
  if (diffuseColor.a < 0.05) discard;
  #include <opaque_fragment>`);
};
/** Lines painted on the roads, always just in front of the asphalt. */
const lines = structure.clone();
lines.polygonOffsetFactor = -0.5;
lines.polygonOffsetUnits = -16;
// Level pieces lie 2.5 cm higher than they should: some have the height of the painted ground, and every point is rounded.
structure.onBeforeCompile = lines.onBeforeCompile = (shader, renderer) => {
  structured(shader, renderer);
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += 1.25;');
};
/** The walls of tunnels. */
const inside = upright.clone();
const lamplit = inTunnels(`vWall.x * ${HIGH}`);
inside.onBeforeCompile = (shader, renderer) => {
  lamplit(shader, renderer);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWall;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = color.rg;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${TUNNEL_WALLS}`)
    .replace('#include <specularmap_fragment>', `#include <specularmap_fragment>\ndiffuseColor.rgb = tunnelWall(vAlong, vWall.x * ${HIGH});`);
};
inside.customProgramCacheKey = () => 'inside';
inside.side = FrontSide;
/**
 * Landmarks: stone that floodlights shine on at night, windows that light up one by one in the evening, and clocks. The
 * fourth colour value says which: see tools/model_kit.py.
 */
const landmark = patch(new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide }), /* glsl */ `
  float kind = floor(vColor.a * 255.0 + 0.5);
  if (kind > 215.5) diffuseColor.rgb *= 0.4 + 0.6 * worn(spots(vLocal.xz + vLocal.y * 0.75, 32.0));
`);
const weathered = landmark.onBeforeCompile;
landmark.onBeforeCompile = (shader, renderer) => {
  weathered(shader, renderer);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 room;\nuniform float windows, dark;')
    .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
  if (kind < 215.5) reflectedLight.indirectDiffuse += mirror * 0.14 * (1.0 - dark); // the sky in the glass
  #ifdef NIGHT
  vec3 side = facing();
  if (kind < 215.5) { if ((kind - 204.0) * 0.09 < windows) reflectedLight.indirectDiffuse = room * (0.55 + 0.45 * fract(kind * 0.37)); }
  else if (kind < 222.5) reflectedLight.indirectDiffuse += vec3(0.62, 0.36, 0.09) * dark * (side.y < -0.5 ? 1.2 : 0.8 + 0.3 * step(0.6, abs(side.x)) - 0.4 * step(0.6, side.y));
  else if (kind > 233.0) reflectedLight.indirectDiffuse += diffuseColor.rgb * dark;
  else if (kind > 228.0) reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.72, 0.4) * dark * (side.y < -0.5 ? 1.0 : 0.5 + 0.25 * step(0.6, abs(side.x)) - 0.35 * step(0.6, side.y));
  #endif`);
};
/** For the parts that flatFirst() in city.ts makes. The last one is also for the small details of landmarks. */
export const structureMaterials = [structure, upright, bars, lines, inside, landmark];

/** With anti-aliasing, bars narrower than a pixel become see-through instead of speckled. */
export function smoothFences(antialias: boolean) { for (const m of [bars, railings]) if (m.alphaToCoverage !== antialias) { m.alphaToCoverage = antialias; m.needsUpdate = true; } }

// everything in the city has the light of light.ts. Fences and railings have no shadows on them: they would stand in their own
for (const m of [groundMaterial, landMaterial]) cartoon(m, 'vec2(1.0)', true, true, 0.2);
for (const m of [structure, upright, lines, inside]) cartoon(m, 'vec2(1.0)', true, true);
cartoon(landmark);
cartoon(bars, 'vec2(1.0)', false);
cartoon(railings, 'vec2(1.0)', false);
cartoon(farLandMaterial, '');
cartoon(buildingMaterial, 'lampReach');

export function setLowDetail(low: boolean) {
  setSimpleBuildings(low);
  groundMaterial.defines = low ? { LOW: 1 } : {};
  groundMaterial.needsUpdate = true;
}
