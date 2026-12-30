/**
 * How the insides of tunnels are painted and lit. tools/tunnels.ts writes the numbers that this reads: how far along the tunnel
 * every point is, and for walls the height above the road and the design, in place of a colour.
 */
import { SRGBColorSpace, Color } from 'three';

/** Metres between lamps, and per step of the number that says how far along a point is. */
export const LAMP_EVERY = 14, ALONG = 0.04;
/** The height above the road that counts as 1, in metres. */
export const HIGH = 5.1;

/** Main colour, second colour. */
export const PAINTS = {
  blue: ['#2e62b0', '#f0b429'], green: ['#2f8a5f', '#f2efe4'], ochre: ['#e0992b', '#3c5a78'], brick: ['#c7513a', '#f0c25a'], teal: ['#1f8a94', '#f07f4f'],
} as const;
export const STYLES = ['stripes', 'waves', 'azulejo', 'zigzag'] as const;
export type Style = (typeof STYLES)[number];
/** One number for a design, from 0 to 255. */
export const design = (style: Style, paint: keyof typeof PAINTS) => STYLES.indexOf(style) * 8 + Object.keys(PAINTS).indexOf(paint);

const vec = (hex: string) => { const c = new Color().setStyle(hex, SRGBColorSpace); return `vec3(${[c.r, c.g, c.b].map((v) => v.toFixed(4)).join(', ')})`; };
const list = (k: 0 | 1) => Object.values(PAINTS).map((p) => vec(p[k])).join(', '), many = Object.keys(PAINTS).length;

/** For the vertex shader. */
export const TUNNEL_POINTS = { declare: 'attribute float along;\nvarying float vAlong;', set: `vAlong = along * ${ALONG};` };

/** How much light of a lamp gets to a place, from 0 to 1. away: metres from the lamp along the tunnel, up: metres above the road. The same as in the shader below, with softer edges. */
export function coneOf(away: number, up: number) {
  const wide = 0.9 + (4.6 - up) * 1.2, soft = 0.9, step = (w: number) => { const k = Math.max(0, Math.min(1, (w + soft - away) / (2 * soft))); return k * k * (3 - 2 * k); };
  return 0.55 * step(wide) + 0.45 * step(wide * 0.55);
}

/** Light inside: a cool half-light, and a warm cone under every lamp, with clear edges. up: metres above the road. */
export const TUNNEL_LIGHT = /* glsl */ `
varying float vAlong;
vec3 tunnelLight(float up) {
  if (vAlong < 0.5) return vec3(0.62, 0.55, 0.44); // without lamps of its own
  float away = abs(fract(vAlong / ${LAMP_EVERY.toFixed(1)} + 0.5) - 0.5) * ${LAMP_EVERY.toFixed(1)}, wide = 0.9 + (4.6 - up) * 1.2, soft = max(0.12, fwidth(away));
  float cone = 0.55 * smoothstep(wide + soft, wide - soft, away) + 0.45 * smoothstep(wide * 0.55 + soft, wide * 0.55 - soft, away);
  return mix(vec3(0.40, 0.42, 0.50), vec3(1.0, 0.92, 0.76), cone);
}`;

/** The paint of a wall: a dark foot, tiles up to 2.7 m with the design on them, and plain concrete above. */
export const TUNNEL_WALLS = /* glsl */ `
const vec3 FIRST[${many}] = vec3[](${list(0)});
const vec3 SECOND[${many}] = vec3[](${list(1)});
varying vec2 vWall;
/** 1 where v is between two values. */
float band(float v, float from, float to, float soft) { return smoothstep(from - soft, from + soft, v) * smoothstep(to + soft, to - soft, v); }
vec3 tunnelWall(float s, float up) {
  int code = int(vWall.y * 255.0 + 0.5), style = code / 8;
  vec3 first = FIRST[code % 8], second = SECOND[code % 8], c = vec3(0.70, 0.69, 0.64);
  float a = max(fwidth(up), 0.004) * 0.6, w = max(fwidth(s), a) * 0.6;
  if (style == 0) {
    c = mix(c, first, band(up, 0.95, 1.6, a));
    c = mix(c, second, band(up, 1.72, 1.84, a));
  } else if (style == 1) {
    float wave = sin(s * 0.42) * 0.3 + sin(s * 0.17 + 1.0) * 0.18;
    c = mix(c, second, smoothstep(a, -a, up - 1.78 - wave));
    c = mix(c, vec3(0.80, 0.79, 0.74), smoothstep(a, -a, up - 1.6 - wave));
    c = mix(c, first, smoothstep(a, -a, up - 1.5 - wave * 0.8));
  } else if (style == 2) {
    vec2 p = fract(vec2(s, up - 0.95) / 0.5) - 0.5;
    float soft = min(1.0, fwidth(s) * 2.0 + fwidth(up) * 2.0), ring = abs(abs(p.x) + abs(p.y) - 0.36), dots = min(length(p), length(abs(p) - 0.5) * 0.8);
    float ink = max(smoothstep(0.06 + soft, 0.06 - soft, ring), smoothstep(0.15 + soft, 0.15 - soft, dots));
    c = mix(c, first, mix(ink, 0.42, smoothstep(0.35, 0.9, soft)) * band(up, 0.95, 2.45, a));
    c = mix(c, first, max(band(up, 0.8, 0.95, a), band(up, 2.45, 2.6, a)));
  } else {
    float tooth = abs(fract(s / 2.4) - 0.5) * 2.0; // from 0 to 1 and back
    c = mix(c, second, band(up, 0.85 + 0.75 * tooth, 1.75 + 0.75 * tooth, a + w * 0.6));
    c = mix(c, first, band(up, 0.85 + 0.75 * tooth, 1.4 + 0.75 * tooth, a + w * 0.6));
  }
  // joints between tiles, and a few of these a little lighter or darker. Far away they are too fine to see
  vec2 t = vec2(s, up) / 0.3, cell = floor(t), e = abs(fract(t) - 0.5), f = fwidth(t);
  float fine = 1.0 - smoothstep(0.15, 0.5, max(f.x, f.y));
  float joint = max(smoothstep(0.47 - f.x, 0.47 + f.x, e.x), smoothstep(0.47 - f.y, 0.47 + f.y, e.y));
  c *= 1.0 - 0.22 * joint * fine + (fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.55) - 0.5) * 0.12 * fine;
  c = mix(c, mix(vec3(0.36, 0.36, 0.35), first, 0.12), smoothstep(2.7 - a, 2.7 + a, up));
  c = mix(c, first * 0.8, band(up, 2.7, 2.78, a));
  return mix(c, vec3(0.10, 0.10, 0.11), smoothstep(0.28 + a, 0.28 - a, up));
}`;
