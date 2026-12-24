import { DoubleSide, FrontSide, IncrementStencilOp, EqualStencilFunc, MeshBasicMaterial, MeshLambertMaterial, type WebGLProgramParametersWithUniforms } from 'three';

const NOISE = /* glsl */ `
varying vec3 vLocal;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

/** Direction a surface faces. Measured from the camera, because places far from the middle of a tile are too rough for it. */
const FACING = /* glsl */ `
vec3 facing() { return inverseTransformDirection(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), viewMatrix); }`;

function patch(material: MeshLambertMaterial, colour: string, local = 'position') {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLocal;${local === 'position' ? '' : '\nattribute float base;'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLocal = ${local} * 0.02;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${FACING}`)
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

/** Painted walls with simple windows, which give the streets a sense of scale and speed.
 *  Floors are counted from the ground each building stands on (the attribute base). */
export const buildingMaterial = patch(new MeshLambertMaterial({ vertexColors: true, flatShading: true }), /* glsl */ `
  vec3 wn = facing();
  float seed = floor(vColor.a * 255.0 + 0.5) / 255.0; // exact: the tiniest difference between pixels would change the random colours
  // worked out for every pixel, because fwidth is unreliable inside an if
  // the odd factor is for walls at exactly 45 degrees, where neighbouring pixels would disagree
  vec2 uv = vec2(abs(wn.x) > abs(wn.z) * 1.013 ? vLocal.z : vLocal.x, vLocal.y);
  vec2 cell = uv / vec2(2.1 + seed, 3.1) + vec2(seed * 7.0, 0.0);
  vec2 blur = fwidth(cell), f = fract(cell);
  if (abs(wn.y) < 0.35 && vLocal.y > 0.0) {
    float fade = 1.0 - smoothstep(0.15, 0.5, max(blur.x, blur.y));
    vec2 lo = vec2(0.28, uv.y < 3.1 ? 0.04 : 0.24), hi = vec2(0.72, 0.8);
    vec2 frame = smoothstep(lo - 0.05 - blur, lo - 0.05, f) * (1.0 - smoothstep(hi + 0.05, hi + 0.05 + blur, f));
    vec2 pane = smoothstep(lo - blur, lo, f) * (1.0 - smoothstep(hi, hi + blur, f));
    float shade = hash(floor(cell) + seed * 91.0);
    vec3 glass = mix(vec3(0.045, 0.06, 0.08), vec3(0.16, 0.13, 0.10), shade * shade);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.58, 0.5), frame.x * frame.y * fade);
    diffuseColor.rgb = mix(diffuseColor.rgb, glass, pane.x * pane.y * fade);
    diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 1.2, uv.y));
  } else if (abs(wn.y) < 0.35) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.27, 0.23), 0.6); // foundations on a slope
`, 'vec3(position.x, position.y - base, position.z)');


/**
 * Everything drawn after the buildings (ground, then land, then sky) only fills pixels nobody has
 * painted yet. Ground layers come top first, so they never flicker and no pixel is shaded twice.
 * The shape of the ground is drawn first, without colour, so hills hide what is behind them.
 */
export const FILL_GAPS = {
  depthWrite: false, stencilWrite: true, stencilRef: 0, stencilFunc: EqualStencilFunc, stencilZPass: IncrementStencilOp,
} as const;

const paint = patch(new MeshLambertMaterial({ vertexColors: true, ...FILL_GAPS }), /* glsl */ `
  float near = 1.0 - smoothstep(0.05, 0.5, length(fwidth(vLocal.xz)));
  #ifdef LOW
  float grain = mix(0.5, noise(vLocal.xz * 2.0), near);
  #else
  float grain = mix(0.5, noise(vLocal.xz * 5.0) * 0.6 + noise(vLocal.xz * 0.9) * 0.4, near);
  #endif
  diffuseColor.rgb *= 0.8 + 0.4 * grain;
`);
const pattern = paint.onBeforeCompile;
paint.onBeforeCompile = (shader, renderer) => { pattern(shader, renderer); leaning(shader); };
export const groundMaterial = paint;

/** Sits a touch behind the painted ground, which has the same shape. */
const BEHIND = { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 } as const;
export const terrainShape = new MeshBasicMaterial({ colorWrite: false, ...BEHIND });
/** Bare ground, where nothing is painted. */
export const landMaterial = new MeshLambertMaterial({ color: 0xb09c80, ...FILL_GAPS, ...BEHIND });
landMaterial.onBeforeCompile = leaning;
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
 * 1 by the sun and sky, 0.5 by the lamps of a tunnel, 0 for a lamp itself. See tools/road_sheets.py.
 */
const structure = patch(new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), /* glsl */ `
  float near = 1.0 - smoothstep(0.05, 0.5, length(fwidth(vLocal.xz)));
  diffuseColor.rgb *= 0.8 + 0.4 * mix(0.5, noise(vLocal.xz * 4.0 + vLocal.y * 3.0), near);
`);
const grain = structure.onBeforeCompile;
structure.onBeforeCompile = (shader, renderer) => {
  grain(shader, renderer);
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
  if (vColor.a < 0.75) {
    reflectedLight.directDiffuse = vec3(0.0);
    reflectedLight.indirectDiffuse = diffuseColor.rgb * (vColor.a < 0.25 ? vec3(2.2) : vec3(0.62, 0.5, 0.34));
  }`);
};
/** The same for walls, posts and frames. The offset that puts ramps above the ground would pull these through corners. */
const upright = structure.clone();
upright.onBeforeCompile = structure.onBeforeCompile;
upright.polygonOffsetFactor = 0;
/** Fences: upright bars with gaps between them, which blur into a thin veil further away. */
const bars = upright.clone();
bars.onBeforeCompile = (shader, renderer) => {
  structure.onBeforeCompile(shader, renderer);
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
  vec3 side = facing();
  float along = (abs(side.x) > abs(side.z) * 1.013 ? vLocal.z : vLocal.x) * 6.0, wide = min(fwidth(along), 1.0);
  float bar = 1.0 - smoothstep(0.17 - wide * 0.5, 0.17 + wide * 0.5, abs(fract(along) - 0.5));
  diffuseColor.a = mix(bar, 0.32, smoothstep(0.35, 0.9, wide));
  #ifndef ALPHA_TO_COVERAGE
    if (diffuseColor.a < 0.5 && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y) * 2.0, 4.0) > 0.5) discard;
  #endif
  outgoingLight = reflectedLight.indirectDiffuse * 2.2; // no shadows on it: a fence would stand in its own
  if (diffuseColor.a < 0.05) discard; // last, because the lighting compares neighbouring pixels
  #include <opaque_fragment>`);
};
bars.customProgramCacheKey = () => 'bars';
/** Lines painted on the roads, always just in front of the asphalt. */
const lines = structure.clone();
lines.onBeforeCompile = structure.onBeforeCompile;
lines.polygonOffsetFactor = -2;
lines.polygonOffsetUnits = -16;
/** The walls of tunnels. */
const inside = upright.clone();
inside.onBeforeCompile = structure.onBeforeCompile;
inside.side = FrontSide;
/** For the five parts that flatFirst() in city.ts makes. */
export const structureMaterials = [structure, upright, bars, lines, inside];

/** With anti-aliasing, bars narrower than a pixel become see-through instead of speckled. */
export function smoothFences(antialias: boolean) { bars.alphaToCoverage = antialias; }

export function setLowDetail(low: boolean) {
  for (const m of [buildingMaterial, groundMaterial]) {
    m.defines = low ? { ...m.defines, LOW: 1 } : {};
    m.needsUpdate = true;
  }
}
