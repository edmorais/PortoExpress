/** The patterns of the special paints: on the car, worked out for every pixel, and the same ones for drawings in the menus. */
import type { MeshLambertMaterial, WebGLProgramParametersWithUniforms } from 'three';
import { Color } from 'three';
import { COLOURS, inks, SPECIAL, type ColourId } from './colours.ts';

/** Where the second colour goes. p: metres along a side of the car. */
const GLSL = /* glsl */ `
uniform float pattern;
uniform vec3 second;
varying vec3 vPaint;
float edgeOf(float v, float soft) { return clamp(v / soft + 0.5, 0.0, 1.0); }
float painted() {
  vec3 n = abs(cross(dFdx(vPaint), dFdy(vPaint)));
  vec2 p = n.x > max(n.y, n.z) ? vPaint.zy : n.y > n.z ? vPaint.zx : vPaint.xy;
  float soft = max(length(fwidth(p)) * 0.7, 0.001);
  if (pattern < 1.5) { // tiles: a flower where four of them meet, and a diamond in the middle
    vec2 q = abs(fract(p / 0.36) - 0.5) * 0.36;
    float d = length(q - 0.18);
    return max(edgeOf(0.125 - d, soft) - edgeOf(0.055 - d, soft), edgeOf(0.055 - q.x - q.y, soft));
  }
  if (pattern < 2.5) return edgeOf(abs(fract((p.y + 0.055 * sin(p.x * 10.472)) / 0.32) - 0.5) * 0.32 - 0.08, soft); // the waves of the pavements
  if (pattern < 3.5) return edgeOf(abs(fract(p.x / 0.36) - 0.5) * 0.36 - 0.09, soft); // stripes
  if (pattern > 4.5) { // filigree: hearts of gold wire, the right way up for whoever is behind the car
    if (n.y > max(n.x, n.z)) p = vec2(vPaint.x, -vPaint.z);
    float wire = 1.0;
    for (int i = 0; i < 2; i++) {
      vec2 q = (fract(p / 0.42 + 0.5 * float(i)) - 0.5) * 0.42 + vec2(0.0, 0.13);
      float u = (abs(q.x) + q.y) * 0.7071, v = (q.y - abs(q.x)) * 0.7071, lobe = length(vec2(u - 0.17, v - 0.085));
      float d = u < 0.17 ? -min(v, length(q - vec2(0.0, 0.2404))) : lobe - 0.085;
      wire = min(wire, min(min(abs(d), abs(d + 0.03)), min(abs(lobe - 0.022), abs(length(q - vec2(0.0, 0.1)) - 0.01))));
    }
    return edgeOf(0.0075 - wire, soft);
  }
  vec2 g = vec2(0.24, 0.3), a = (fract(p / g) - 0.5) * g, b = (fract(p / g + 0.5) - 0.5) * g;
  return edgeOf(0.068 - min(length(a), length(b)), soft); // grapes
}`;

/** Lets a paint have a pattern. Returns how to change it. Call this before cartoon() in light.ts. vivid: makes a colour as strong as all the others. */
export function patterned(material: MeshLambertMaterial, vivid: (c: Color) => Color) {
  const uniforms = { pattern: { value: 0 }, second: { value: new Color() } };
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaint;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPaint = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${GLSL}`).replace('#include <color_fragment>', '#include <color_fragment>\n  if (pattern > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, second, painted());');
  };
  return (id: ColourId) => {
    const s = SPECIAL[id];
    uniforms.pattern.value = s?.number ?? 0;
    if (s) vivid(uniforms.second.value.set(s.ink));
  };
}

/** The same patterns as drawings. size: of a piece that repeats, in metres. wire: how wide the lines are, if it is made of lines. */
const DRAWN: Record<number, { size: [number, number]; path: string; wire?: number }> = {
  1: { size: [0.36, 0.36], path: [[0, 0], [0.36, 0], [0, 0.36], [0.36, 0.36]].map(([x, y]) => [0.125, 0.055].map((r, i) => `M${x - r} ${y}a${r} ${r} 0 1 ${i} ${2 * r} 0a${r} ${r} 0 1 ${i} ${-2 * r} 0z`).join('')).join('') + 'M.18 .125l.055 .055l-.055 .055l-.055 -.055z' },
  2: { size: [0.6, 0.32], path: 'M0 0V.08Q.15 .19 .3 .08T.6 .08V0zM0 .32V.24Q.15 .35 .3 .24T.6 .24V.32z' },
  3: { size: [0.36, 1], path: 'M0 0h.09v1h-.09zM.27 0h.09v1h-.09z' },
  4: { size: [0.24, 0.3], path: [[0.12, 0.15], [0, 0], [0.24, 0], [0, 0.3], [0.24, 0.3]].map(([x, y]) => `M${x - 0.068} ${y}a.068 .068 0 1 0 .136 0a.068 .068 0 1 0 -.136 0z`).join('') },
};
/** A heart with its tip at x, y: a wire around it, one inside that, and three rings. */
const ring = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const heart = (x: number, y: number) => `M${x} ${y}l.1202 -.1202A.085 .085 0 0 0 ${x} ${y - 0.2404}A.085 .085 0 0 0 ${x - 0.1202} ${y - 0.1202}zM${x} ${y - 0.0424}l.099 -.099A.055 .055 0 0 0 ${x + 0.0212} ${y - 0.2192}A.03 .03 0 0 1 ${x - 0.0212} ${y - 0.2192}A.055 .055 0 0 0 ${x - 0.099} ${y - 0.1414}z${ring(x + 0.0601, y - 0.1803, 0.022)}${ring(x - 0.0601, y - 0.1803, 0.022)}${ring(x, y - 0.1, 0.01)}`;
DRAWN[5] = { size: [0.42, 0.42], wire: 0.015, path: [[0.21, 0.21], [0, 0], [0.42, 0], [0, 0.42], [0.42, 0.42]].map(([x, y]) => heart(x, y + 0.13)).join('') };
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
let count = 0;
/** What to fill a drawing of a car with, one metre being one unit. defs has to be somewhere in the same picture. */
export function cloth(id: ColourId): { fill: string; defs: string } {
  const s = SPECIAL[id];
  if (!s) return { fill: inks(id).body, defs: '' };
  const { size: [w, h], path, wire } = DRAWN[s.number], name = `cloth${count++}`; // a name of its own: the one in a closed menu could not be used
  return { fill: `url(#${name})`, defs: `<defs><pattern id="${name}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"><path d="M0 0h${w}v${h}h-${w}z" fill="${hex(COLOURS[id])}" stroke="none"/><path d="${path}" ${wire ? `fill="none" stroke="${hex(s.ink)}" stroke-width="${wire}"` : `fill="${hex(s.ink)}" stroke="none"`}/></pattern></defs>` };
}
/** The same for a round button. */
export function swatch(id: ColourId) {
  if (!SPECIAL[id]) return inks(id).body;
  const { fill, defs } = cloth(id);
  return `center / cover url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 .72 .72" width="60" height="60">${defs}<path d="M0 0h1v1H0z" fill="${fill}"/></svg>`)}")`;
}
