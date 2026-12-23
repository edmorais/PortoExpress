import { DoubleSide, IncrementStencilOp, EqualStencilFunc, MeshLambertMaterial, type WebGLProgramParametersWithUniforms } from 'three';

const NOISE = /* glsl */ `
varying vec3 vLocal;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

function patch(material: MeshLambertMaterial, colour: string) {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position * 0.02;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colour}`);
  };
  return material;
}

/** Painted walls with simple windows, which give the streets a sense of scale and speed. */
export const buildingMaterial = patch(new MeshLambertMaterial({ vertexColors: true, flatShading: true }), /* glsl */ `
  vec3 wn = normalize(cross(dFdx(vLocal), dFdy(vLocal)));
  float seed = vColor.a;
  if (abs(wn.y) < 0.35) {
    vec2 uv = vec2(abs(wn.x) > abs(wn.z) ? vLocal.z : vLocal.x, vLocal.y);
    vec2 size = vec2(2.1 + seed, 3.1);
    vec2 cell = uv / size + vec2(seed * 7.0, 0.0);
    vec2 f = fract(cell), blur = fwidth(cell);
    float fade = 1.0 - smoothstep(0.15, 0.5, max(blur.x, blur.y));
    vec2 lo = vec2(0.28, uv.y < 3.1 ? 0.04 : 0.24), hi = vec2(0.72, 0.8);
    vec2 frame = smoothstep(lo - 0.05 - blur, lo - 0.05, f) * (1.0 - smoothstep(hi + 0.05, hi + 0.05 + blur, f));
    vec2 pane = smoothstep(lo - blur, lo, f) * (1.0 - smoothstep(hi, hi + blur, f));
    float shade = hash(floor(cell) + seed * 91.0);
    vec3 glass = mix(vec3(0.045, 0.06, 0.08), vec3(0.16, 0.13, 0.10), shade * shade);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.58, 0.5), frame.x * frame.y * fade);
    diffuseColor.rgb = mix(diffuseColor.rgb, glass, pane.x * pane.y * fade);
    diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 1.2, uv.y));
  }
`);

/**
 * Everything drawn after the buildings (ground, then land, then sky) only fills pixels nobody has
 * painted yet. Ground layers come top first, so they never flicker and no pixel is shaded twice.
 */
export const FILL_GAPS = {
  depthWrite: false, stencilWrite: true, stencilRef: 0, stencilFunc: EqualStencilFunc, stencilZPass: IncrementStencilOp,
} as const;

export const groundMaterial = patch(new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide, ...FILL_GAPS }), /* glsl */ `
  float near = 1.0 - smoothstep(0.05, 0.5, length(fwidth(vLocal.xz)));
  #ifdef LOW
  float grain = mix(0.5, noise(vLocal.xz * 2.0), near);
  #else
  float grain = mix(0.5, noise(vLocal.xz * 5.0) * 0.6 + noise(vLocal.xz * 0.9) * 0.4, near);
  #endif
  diffuseColor.rgb *= 0.8 + 0.4 * grain;
`);

/** Concrete and asphalt of raised roads. */
export const structureMaterial = patch(new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide }), /* glsl */ `
  float near = 1.0 - smoothstep(0.05, 0.5, length(fwidth(vLocal.xz)));
  diffuseColor.rgb *= 0.8 + 0.4 * mix(0.5, noise(vLocal.xz * 4.0 + vLocal.y * 3.0), near);
`);

export function setLowDetail(low: boolean) {
  for (const m of [buildingMaterial, groundMaterial]) {
    m.defines = low ? { ...m.defines, LOW: 1 } : {};
    m.needsUpdate = true;
  }
}
