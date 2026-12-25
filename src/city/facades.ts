/**
 * Paints doors, windows, shops and garages on the walls. Every wall brings its own plan, made by tools/facades.py:
 * a grid of windows that fits the wall, the height of the floors, and the ground in front of it.
 *
 * There are two painters. The detailed one has reflections, curtains, blinds and door panels. The simple one is for
 * weak graphics chips, where every step of a shader costs time for every pixel, even steps that are skipped. It
 * decides as much as possible at the corners of the walls, which cost next to nothing.
 *
 * The old centre has three styles of its own, for buildings from around 1900: see tools/old_town.py. Here they are
 * -1 painted, -2 with glazed tiles, and -3 grand, so everything below 0.5 is a classic house.
 *
 * All sizes are in metres. The plans are flat varyings: see keepFlatFast() for what that needs.
 */
import { MeshLambertMaterial, type WebGLProgramParametersWithUniforms } from 'three';

type Shader = WebGLProgramParametersWithUniforms;

const ACCENT = /* glsl */ `
vec3 accent(float k) { // doors, garages and shops
  return k < 1.0 ? vec3(0.015, 0.169, 0.107) : k < 2.0 ? vec3(0.351, 0.015, 0.015) : k < 3.0 ? vec3(0.015, 0.09, 0.277) : k < 4.0 ? vec3(0.609, 0.259, 0.015)
    : k < 5.0 ? vec3(0.01, 0.253, 0.291) : k < 6.0 ? vec3(0.234, 0.0837, 0.0213) : k < 7.0 ? vec3(0.601, 0.0755, 0.015) : vec3(0.0818, 0.232, 0.025);
}`;

/** Each pixel first finds out which single thing it is part of, then paints only that. cover() is the share of a pixel
 *  between two edges, so thin lines fade instead of flickering. */
function detailed(shader: Shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', /* glsl */ `#include <common>
attribute float along;
attribute vec4 grid, door, lines;
varying vec2 vWall;
flat varying vec4 vGrid, vDoor, vLines, vAccent;${ACCENT}`)
    .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
vWall = vec2(along, position.y) * 0.02;
vGrid = vec4(grid.x * 0.05, grid.yz, grid.w > 6.5 && grid.w < 9.5 ? 6.0 - grid.w : grid.w);
vDoor = vec4(door.xyz, floor(door.w / 8.0) * 0.1);
vLines = lines * 0.02;
vAccent = vec4(accent(mod(door.w, 8.0)), floor(color.a * 255.0 + 0.5));`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', /* glsl */ `#include <common>
varying vec2 vWall;
flat varying vec4 vGrid, vDoor, vLines, vAccent;
vec2 lampReach = vec2(0.0);
#ifdef NIGHT
uniform vec3 room;
uniform float windows;
#endif
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float cover(float p, float a, float b, float w) { return clamp((min(p + w * 0.5, b) - max(p - w * 0.5, a)) / w, 0.0, 1.0); }
float box(vec2 p, vec2 lo, vec2 hi, vec2 w) { vec2 c = clamp((min(p + w * 0.5, hi) - max(p - w * 0.5, lo)) / w, 0.0, 1.0); return c.x * c.y; }
/** A box with a round top. r: radius of the arch. */
float arch(vec2 p, vec2 lo, vec2 hi, float r, vec2 w) {
  vec2 q = p - vec2(0.0, hi.y - r);
  return box(p, lo, hi, w) * (q.y > 0.0 ? clamp(0.5 + (r - length(q)) / max(w.x, w.y), 0.0, 1.0) : 1.0);
}
/** Glazed tiles: a pattern in a second colour, which becomes an even tone in the distance. */
vec3 tiles(vec3 wall, float seed, float w) {
  vec2 q = fract(vWall / 0.56), f = abs(q - 0.5);
  float kind = mod(seed, 3.0), s = w / 0.56, m;
  if (kind < 0.5) m = max(cover(abs(f.x + f.y - 0.5), -1.0, 0.075, s), cover(f.x + f.y, -1.0, 0.14, s));               // diamonds
  else if (kind < 1.5) m = max(cover(abs(length(f - 0.5) - 0.36), -1.0, 0.065, s), cover(max(f.x, f.y), -1.0, 0.1, s)); // flowers
  else m = max(cover(max(f.x, f.y), 0.43, 1.0, s), cover(f.x + f.y, 0.16, 0.3, s));                                     // squares
  vec3 other = dot(wall, vec3(0.25, 0.65, 0.1)) > 0.5 ? vec3(0.0599, 0.222, 0.51) : vec3(0.802, 0.802, 0.727);
  return mix(wall, other, 0.62 * mix(m, 0.36, smoothstep(0.15, 0.5, s)));
}`)
    .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  vec2 w = max(fwidth(vWall), 0.0001); // size of a pixel. Outside the if, because fwidth is unreliable inside one
  const vec3 STONE = vec3(0.467, 0.429, 0.379), WHITE = vec3(0.805, 0.78, 0.705);
  if (vGrid.w > 5.5 && vGrid.w < 6.5) { // an awning
    diffuseColor.rgb = mix(WHITE, vAccent.rgb * 1.2, mix(step(0.5, fract(vWall.x * 1.6)), 0.5, smoothstep(0.15, 0.4, w.x)));
  } else if (vGrid.w < 5.5) {
    #ifdef NIGHT
    lampReach = vGrid.w < 4.5 ? smoothstep(vec2(6.5, 2.2), vec2(1.0, 0.2), vec2(vWall.y - vLines.z)) * vec2(0.8, 0.6) : vec2(0.0);
    vec3 inside = vec3(0.0); // light from rooms and shops
    #endif
    float bay = vGrid.x, style = vGrid.w, first = vLines.x, rise = vLines.y, seed = vAccent.w, y = vWall.y;
    float column = floor(vWall.x / bay), slope = (vLines.w - vLines.z) / vGrid.y, land = vLines.z + slope * vWall.x / bay, here = vLines.z + slope * (column + 0.5);
    float roof = first + vGrid.z * rise, far = smoothstep(0.3, 0.75, max(w.x / bay, w.y / rise));
    bool classic = style < 0.5, ribbon = style > 2.5 && style < 3.5, hall = style > 3.5, shop = vDoor.z > 0.5 && vDoor.z < 1.5;
    vec3 wall = diffuseColor.rgb;

    bool old = style < -0.5, grand = style < -2.5;
    if (old) { // stone at the foot, at both ends, between the floors and at the top; the rest is painted or has tiles
      vec3 granite = grand ? min(wall * 1.18, vec3(0.9)) : STONE * 1.35;
      float beyond = max(-vWall.x, vWall.x - bay * vGrid.y), end = grand ? 0.62 : 0.4, courses = 1.0 - smoothstep(0.06, 0.25, w.y);
      if (y < first) {
        if (grand || mod(seed, 5.0) < 2.5) wall = (grand ? wall : granite * 0.92) * (1.0 - 0.24 * courses * cover(abs(fract((first - y) / 0.52 + 0.5) - 0.5) * 0.52, -1.0, 0.022, w.y));
      } else if (style > -2.5 && style < -1.5) wall = tiles(wall, seed, max(w.x, w.y));
      if (grand && y > first) { // flat columns beside every second window
        float c = abs(fract(vWall.x / bay * 0.5 + 0.5) - 0.5) * 2.0 * bay;
        wall = mix(wall, granite, step(0.0, -beyond) * cover(c, -1.0, 0.26, w.x));
        wall *= 1.0 - 0.16 * step(0.0, -beyond) * cover(c, 0.26, 0.33, w.x);
      }
      wall = mix(wall, granite, cover(beyond, 0.0, end, w.x));
      if (vGrid.z > 0.5) wall = mix(wall * (1.0 - 0.25 * cover(y, first - 0.24, first - 0.12, w.y)), granite * 1.04, cover(y, first - 0.12, first + 0.12, w.y));
      wall = mix(wall * (1.0 - 0.3 * cover(y, roof - 0.14, roof, w.y)), granite * 1.04, cover(y, roof, 1000.0, w.y));
      if (grand) wall *= 1.0 - 0.3 * courses * cover(y, roof + 0.16, roof + 0.34, w.y) * cover(abs(fract(vWall.x * 2.0) - 0.5) * 0.5, -1.0, 0.13, w.x);
      if (vDoor.z < 2.5) wall = mix(wall, STONE * 0.9, cover(y, -1000.0, land + 0.55, w.y));
    } else if (y < land + 1.5) { // stone at the foot of the wall
      if (seed > 60.0) wall = mix(wall, STONE * 0.85, cover(y, -1000.0, land + 0.45, w.y));
    } else if (style < 4.5 && y > roof - 0.5) { // a ledge below the roof, with its shadow
      wall = mix(wall, classic ? STONE : min(wall * 1.25, vec3(0.9)), cover(y, roof + 0.06, 1000.0, w.y)) * (1.0 - 0.35 * cover(y, roof - 0.08, roof + 0.06, w.y));
    } else if (classic && vGrid.z > 0.5) wall = mix(wall, STONE, cover(y, first - 0.12, first + 0.1, w.y));

    if (column > -0.5 && column < vGrid.y - 0.5 && y < roof && style < 4.5 && far < 0.99) {
      float under = first - y, row = under <= 0.0 ? floor(-under / rise) + 1.0 : under < 3.2 ? 0.0 : -1.0 - floor((under - 3.2) / 3.1);
      float next = abs(column - vDoor.x), foot = here - vDoor.w;
      bool entrance = next < 0.5 || (vDoor.y > 0.5 && fract(abs(column - vDoor.x) / vDoor.y + 0.01) < 0.02);
      bool garage = !entrance && first - here > 2.5 && ((vDoor.z > 1.5 && vDoor.z < 2.5) || (vDoor.z > 3.5 && abs(column - (vDoor.x < 0.5 ? vGrid.y - 1.0 : 0.0)) < 0.5));
      float high = hall ? min(3.6, first - here - 0.3) : min(grand ? 3.4 : old ? 2.8 : 2.4, roof - here - (old ? 0.4 : 0.1));

      // the one thing that is here: its edges, the rim around it, and both colours
      vec2 p = vec2(vWall.x - (column + 0.5) * bay, y), lo = vec2(0.0), hi = lo;
      vec3 rim = STONE, fill = vAccent.rgb;
      float edge = 0.15, shadow = 0.14, round_ = 400.0, balconies = 0.0, sill = mod(floor(seed / 4.0), 3.0);
      bool there = true, rail = false;
      if (entrance && y < foot + high + 0.3) {
        hi = vec2(hall ? min(1.9, bay * 0.5 - 0.3) : min(grand ? 0.95 : classic ? 0.55 : vGrid.y > 5.5 ? 0.95 : 0.6, bay * 0.5 - 0.24), foot + high);
        if (grand) round_ = hi.x; else if (old && sill < 0.5) round_ = hi.x * 1.5;
        lo = vec2(-hi.x, foot + 0.06);
        if (!classic && !hall) rim = WHITE;
        float x = abs(p.x), up = y - foot, light = high - 0.45;
        if (hall) fill *= 1.0 - 0.3 * cover(abs(fract(p.x * 1.6) - 0.5) / 1.6, 0.0, 0.03, w.x);
        else {
          fill = mix(fill, vec3(0.0777, 0.153, 0.203), cover(x, vGrid.y > 5.5 && !classic && up < light ? 0.07 : 0.0, hi.x - 0.08, w.x) * (!classic && vGrid.y > 5.5 ? cover(up, 0.25, light, w.y) + cover(up, light + 0.06, high - 0.08, w.y) : cover(up, light + 0.06, high - 0.08, w.y))); // glass
          if (classic || vGrid.y < 5.5) fill *= 1.0 - 0.35 * cover(max(abs(x - hi.x * 0.5) - hi.x * 0.28, abs(abs(up - 1.05) - 0.45) - 0.33), -0.05, 0.0, max(w.x, w.y)); // panels
          fill = mix(fill, vec3(0.796, 0.546, 0.109), box(vec2(p.x, up), vec2(hi.x - 0.2, 1.0), vec2(hi.x - 0.11, 1.12), w)); // the handle
        }
        wall = mix(wall, STONE * 1.1, box(p, vec2(lo.x - 0.25, foot - 3.0), vec2(hi.x + 0.25, foot + 0.06), w)); // the doorstep
      } else if (garage && y < here + 2.45) {
        hi = vec2(min(1.3, bay * 0.5 - 0.3), here + 2.3);
        lo = vec2(-hi.x, here);
        fill = (seed > 90.0 ? WHITE * 0.7 : fill) * (1.0 - 0.3 * cover(abs(fract((y - here) * 2.2) - 0.5) / 2.2, 0.0, 0.03, w.y));
      } else if (shop && row < 0.5 && row > -1.5) {
        hi = vec2(bay * 0.5 - 0.14, first - 0.9);
        lo = vec2(-hi.x, max(here + 0.45, first - 3.4));
        there = !entrance && hi.y - lo.y > 1.1;
        rim = fill;
        edge = y < lo.y ? 0.45 : 0.14;
        shadow = 0.2;
        if (old) { // between stone, in a wooden frame
          hi = grand ? vec2(bay * 0.5 - 0.42, first - 0.5) : vec2(bay * 0.5 - 0.26, first - 0.98);
          lo = vec2(-hi.x, here + 0.5);
          there = !entrance && hi.y - lo.y > 1.1;
          rim = grand ? min(diffuseColor.rgb * 1.18, vec3(0.9)) : STONE * 1.35;
          edge = 0.15;
          if (grand) round_ = max(hi.x, 0.5); else if (sill < 0.5) round_ = hi.x * 1.5;
        }
        float lit = hash(vec2(column, seed)), lower = step(y, mix(lo.y, hi.y, 0.55)); // some are lit, others are not
        fill = lit > 0.45 ? mix(vec3(0.654, 0.466, 0.179), vec3(0.893, 0.718, 0.393), lower) : mix(vec3(0.0763, 0.226, 0.289), vec3(0.139, 0.339, 0.401), lower);
        float shine = p.x + (y - here) * 0.8 + lit;
        fill = mix(fill, vec3(0.477, 0.627, 0.652), 0.45 * (cover(shine, 1.7, 2.2, w.x + w.y) + cover(shine, 2.35, 2.5, w.x + w.y)));
        #ifdef NIGHT
        if (lit > 0.45 && fract(lit * 91.7) < windows * 5.0) inside = room * mix(0.5, 1.0, lower);
        #endif
        if (old) {
          float wood = max(1.0 - arch(p, lo + vec2(0.1, 0.42), hi - 0.1, max(round_ - 0.1, 0.4), w), max(cover(abs(p.x), -1.0, 0.04, w.x), cover(p.y, hi.y - min(hi.x, 0.9) - 0.04, hi.y - min(hi.x, 0.9) + 0.04, w.y)));
          fill = mix(fill, vAccent.rgb, wood);
          #ifdef NIGHT
          inside *= 1.0 - wood;
          #endif
        }
      } else {
        float level = row > 0.5 ? first + (row - 1.0) * rise : first - 3.2 + row * 3.1;
        bool balcony = style > 1.5 && style < 2.5 && row > 0.5 && mod(column + floor(seed * 0.5), 3.0) > 0.5;
        if (old && row > 0.5) { // 1 a railing, 2 a balcony, 3 a long one: the same as balcony() in tools/old_town.py
          float kind = mod(seed, grand ? 2.0 : 4.0);
          balconies = grand ? (row < 1.5 ? 2.0 + kind : row > vGrid.z - 0.5 && row > 2.5 ? 3.0 - kind : 0.0) : row < 1.5 ? (kind < 1.5 ? 3.0 : kind < 2.5 ? 2.0 : 1.0) : min(kind, 1.0);
        }
        rail = balcony || balconies > 0.5 || (classic && !old && row > 0.5 && row < 1.5 && seed > 90.0);
        hi = vec2(classic ? 0.5 : ribbon ? 9.0 : hall ? bay * 0.5 - 0.7 : balcony ? 9.0 : 0.95, classic ? 2.5 : hall ? 2.8 : 2.25);
        hi = min(hi, vec2(bay * 0.5 - (ribbon ? 0.05 : balcony ? 0.35 : 0.24), (row > 0.5 ? rise : 3.2) - 0.3));
        if (old) hi = vec2(min(grand ? 0.68 : 0.54, bay * 0.5 - 0.3), row > 0.5 ? min(rise - (grand && row < 1.5 ? 0.95 : 0.55), 2.85) : min(first - here, 3.9) - (first - here > 3.2 ? 1.0 : 0.6) + 3.2 - min(first - here, 3.2));
        lo = vec2(-hi.x, rail ? 0.08 : old ? 0.62 : classic ? 0.85 : hall ? 2.0 : 0.95);
        if (old && row < 0.5 && row > -0.5) { hi.y = 3.2 - (grand ? 0.6 : 0.75); lo.y = max(3.2 - (first - here) + 0.7, hi.y - 2.3); }
        if (grand ? row < 0.5 || (row > vGrid.z - 0.5 && row > 1.5) : old && sill < 0.5) round_ = grand ? hi.x : hi.x * 1.5;
        there = level + lo.y > max(here, entrance ? foot + high : garage ? here + 2.3 : here) + 0.35 && !(row < 0.5 && (shop || (vDoor.z > 2.5 && vDoor.z < 3.5)));
        if (old && hi.y - lo.y < 0.75) there = false;
        edge = old ? 0.17 : classic ? 0.15 : 0.0;
        if (grand) rim = min(diffuseColor.rgb * 1.18, vec3(0.9)); else if (old) rim = STONE * 1.35;
        p.y -= level;
        if (there) {
          float bar = balcony ? 0.09 : 0.07, chance = hash(vec2(column + seed * 3.7, row * 5.3 + seed)), t = clamp((p.y - lo.y) / (hi.y - lo.y), 0.0, 1.0);
          fill = mix(vec3(0.0394, 0.102, 0.164), vec3(0.0914, 0.204, 0.291), t);
          float shine = p.x + p.y * 0.8 + chance * 1.6; // a slanted streak of light
          fill = mix(fill, vec3(0.328, 0.528, 0.603), 0.55 * (cover(shine, 1.75, 2.05, w.x + w.y) + cover(shine, 2.15, 2.25, w.x + w.y)));
          #ifdef NIGHT
          float awake = fract(chance * 37.3);
          if (awake < windows) inside = room * (0.6 + 0.4 * fract(chance * 91.7)) * box(p, lo + bar, hi - bar, w) * (1.0 - cover(p.x, -bar * 0.45, bar * 0.45, w.x));
          #endif
          if (chance > 0.72) fill = mix(fill, vec3(0.634, 0.559, 0.421), 0.8 * (1.0 - cover(p.x, -hi.x * 0.45, hi.x * 0.45, w.x))); // curtains
          vec3 frame = old && fract(seed * 0.21) < 0.25 ? vAccent.rgb : WHITE;
          fill = mix(frame, fill, arch(p, lo + bar, hi - bar, max(round_ - bar, 0.1), w) * (1.0 - cover(p.x, -bar * 0.45, bar * 0.45, w.x)));
          if (classic) fill = mix(fill, frame, cover(p.y, hi.y - 0.6, hi.y - 0.54, w.y));
          if (old) fill = mix(fill, frame, (1.0 - smoothstep(0.03, 0.09, w.y)) * cover(abs(fract((hi.y - 0.57 - p.y) / 0.62 + 0.5) - 0.5) * 0.62, -1.0, 0.022, w.y));
          else if (!ribbon && !hall) { // blinds, each at its own height
            float blind = floor(fract(chance * 7.13) * 5.0) * 0.25;
            fill = mix(fill, WHITE * (0.80 + 0.08 * step(0.5, fract(y * 5.0)) * step(w.y, 0.08)), cover(t, 1.25 - max(blind, 0.25), 1.0, w.y / (hi.y - lo.y)));
          }
          if (!rail && !ribbon) wall = mix(wall, classic ? STONE * 1.15 : WHITE, box(p, vec2(lo.x - 0.2, lo.y - 0.12), vec2(hi.x + 0.2, lo.y), w)); // the sill
        }
      }
      if (there) {
        vec3 thing = wall;
        if (old && round_ > 100.0 && row > 0.5 && (grand || sill < 1.5)) { // a small roof of stone above the window
          float top = hi.y + 0.3, wide = hi.x + 0.34, peak = grand && row < 1.5 ? top + 0.42 * (1.0 - abs(p.x) / wide) : top;
          thing = mix(thing * (1.0 - 0.25 * box(p, vec2(-wide, top - 0.2), vec2(wide, top - 0.09), w)), rim * 1.04, box(p, vec2(-wide, top - 0.1), vec2(wide, max(peak, top + 0.04)), w));
        }
        thing = mix(thing, rim, arch(p, lo - edge, hi + min(edge, 0.17), round_ + min(edge, 0.17), w) * step(0.01, edge));
        thing = mix(thing, fill * (1.0 - 0.45 * cover(p.y, hi.y - shadow, hi.y, w.y)), arch(p, lo, hi, round_, w));
        if (rail) { // the railing of a balcony, and its floor
          float wide = balconies > 2.5 ? bay : hi.x + 0.22, bars = classic ? mix(cover(abs(fract(p.x * 7.0) - 0.5) / 7.0, 0.0, 0.022, w.x), 0.3, smoothstep(0.02, 0.07, w.x)) : 1.0;
          vec3 metal = classic ? vec3(0.0262, 0.0513, 0.0513) : WHITE * 0.9;
          thing = mix(thing, metal, cover(p.x, -wide, wide, w.x) * max(cover(p.y, 0.0, 0.95, w.y) * bars, cover(p.y, 0.92, 1.0, w.y)));
          if (balconies < 0.5 || balconies > 1.5) thing = mix(thing, STONE, box(p, vec2(-wide - 0.05, -0.1), vec2(wide + 0.05, 0.05), w));
        }
        wall = thing;
        #ifdef NIGHT
        inside *= arch(p, lo, hi, round_, w) * (1.0 - far);
        if (rail) inside *= 1.0 - 0.6 * step(p.y, 0.95);
        #endif
      }
      #ifdef NIGHT
      else inside = vec3(0.0);
      #endif
    }
    // far away: the average colour, because single windows would sparkle
    if (style < 4.5 && y < roof && y > land + 0.5) wall = mix(wall, mix(diffuseColor.rgb, vec3(0.19, 0.252, 0.29), ribbon ? 0.42 : hall ? 0.1 : 0.24), far);
    if (shop && y > first - 1.0 && y < first) { // the sign of a shop, without any text
      float on = grand ? 0.0 : cover(vWall.x, 0.05, bay * vGrid.y - 0.05, w.x) * step(2.2, first - land);
      wall = mix(wall, vAccent.rgb * 1.15 + 0.02, on * cover(y, first - 0.8, first - 0.18, w.y));
      if (old) wall = mix(wall, vec3(0.766, 0.516, 0.091), on * cover(abs(abs(y - first + 0.49) - 0.24), -1.0, 0.02, w.y)); // two gold lines
      else wall = mix(wall, WHITE, on * cover(y, first - 0.56, first - 0.42, w.y) * cover(mod(vWall.x + bay * 0.5, bay * 2.0), bay * 0.55, bay * 1.45, w.x));
    }
    diffuseColor.rgb = wall * mix(old && vDoor.z > 2.5 ? 1.0 : 0.74, 1.0, smoothstep(0.0, 1.3, y - land));
    #ifdef NIGHT
    if (style < 4.5 && y < roof && y > land + 0.5) inside += room * windows * 0.2 * far;
    totalEmissiveRadiance += inside;
    diffuseColor.rgb *= 1.0 - 0.8 * step(0.2, inside.r);
    #endif
  }`);
}

/** Decides everything at the corners, except which window or door a pixel belongs to. */
function simple(shader: Shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', /* glsl */ `#include <common>
attribute float along;
attribute vec4 grid, door, lines;
varying vec2 vWall;
flat varying vec4 vGrid, vLand, vPane, vGate, vBase;${ACCENT}`)
    .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
float style = grid.w > 6.5 && grid.w < 9.5 ? 6.0 - grid.w : grid.w, bay = grid.x * 0.05, land = lines.z * 0.02, slope = (lines.w - lines.z) * 0.02 / max(grid.y, 1.0);
bool classic = style < 0.5, old = style < -0.5, grand = style < -2.5, balcony = style == 2.0, ribbon = style == 3.0, hall = style == 4.0;
vWall = vec2(along * 0.02 / max(bay, 0.05), position.y * 0.02);
vGrid = vec4(bay, style < 4.5 ? grid.y : 0.0, lines.xy * 0.02);                                      // columns, first floor, height of a floor
vLand = vec4(land, slope, vGrid.z + grid.z * vGrid.w, style < 5.5 ? 1.0 + (grand || (old && mod(floor(floor(color.a * 255.0 + 0.5) / 4.0), 3.0) < 0.5) ? 0.6 : 0.0) : 0.0); // the ground, the roof, and 1 plus how round windows are
vPane = vec4(min(grand ? 0.68 : classic ? 0.52 : ribbon ? 9.0 : hall ? bay * 0.5 - 0.7 : balcony ? bay * 0.5 - 0.35 : 0.95, bay * 0.5 - (ribbon ? 0.05 : 0.24)),
  old ? 0.62 : classic ? 0.85 : hall ? 2.0 : 0.95, old ? min(vGrid.w - 0.58, 2.75) : classic ? 2.5 : hall ? 2.8 : 2.25, classic ? 0.16 : 0.0);      // a window: half its width, bottom, top, rim
vGate = vec4(door.x < 254.5 ? door.x : -9.0, door.y, land + slope * (door.x + 0.5) - floor(door.w / 8.0) * 0.1,
  hall ? min(1.9, bay * 0.5 - 0.3) : min(grand ? 0.95 : classic ? 0.55 : grid.y > 5.5 ? 0.95 : 0.6, bay * 0.5 - 0.24)); // the door: column, repeat, ground, half its width
vBase = vec4(accent(mod(door.w, 8.0)), door.z);
if (style == -2.0) vColor.rgb = mix(vColor.rgb, dot(vColor.rgb, vec3(0.25, 0.65, 0.1)) > 0.5 ? vec3(0.0599, 0.222, 0.51) : vec3(0.802, 0.802, 0.727), 0.24); // glazed tiles, from afar
if (style == 6.0) vColor.rgb = mix(vBase.rgb, vec3(0.805, 0.78, 0.705), 0.35);                         // an awning`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', /* glsl */ `#include <common>
varying vec2 vWall;
flat varying vec4 vGrid, vLand, vPane, vGate, vBase;
vec2 lampReach = vec2(0.0);
#ifdef NIGHT
uniform vec3 room;
uniform float windows;
#endif`)
    .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  vec2 w = max(fwidth(vWall), 0.0001) * vec2(vGrid.x, 1.0);
  if (vLand.w > 0.5) {
    const vec3 STONE = vec3(0.467, 0.429, 0.379), WHITE = vec3(0.805, 0.78, 0.705);
    float column = floor(vWall.x), y = vWall.y, here = vLand.x + vLand.y * (column + 0.5), row = max(floor((y - vGrid.z) / vGrid.w) + 1.0, 0.0);
    float level = row > 0.5 ? vGrid.z + (row - 1.0) * vGrid.w : vGrid.z - 3.2, x = abs((vWall.x - column - 0.5) * vGrid.x);
    float next = abs(column - vGate.x), kind = vBase.w, foot = next < 0.5 ? vGate.z : here;
    bool entrance = next < 0.5 || (vGate.y > 0.5 && fract(next / vGate.y + 0.01) < 0.02), gate = entrance && y < foot + 2.7, low = row < 0.5 && kind > 0.5 && !entrance, shop = kind < 1.5;
    // half the width, bottom, top and rim of the one thing that is here
    vec4 r = gate ? vec4(vGate.w, foot, foot + 2.4, 0.14)
      : low ? (shop ? vec4(vGrid.x * 0.5 - 0.14, here + 0.45, vGrid.z - 0.9, 0.14) : vec4(min(1.3, vGrid.x * 0.5 - 0.3), here, here + 2.3, 0.12))
      : vec4(vPane.x, level + vPane.yz, vPane.w);
    r.z -= (vLand.w - 1.0) * x * x;
    vec3 fill = gate ? vBase.rgb : low ? (shop ? vec3(0.462, 0.399, 0.274) : WHITE * 0.6)
      : mix(WHITE, vec3(0.0654, 0.153, 0.228), step(0.08, min(r.x - x, min(y - r.y, r.z - y))) * step(0.035, x));
    bool there = column > -0.5 && column < vGrid.y - 0.5 && y < vLand.z && !(low && kind > 2.5) && (gate || low || r.y > here + (entrance ? 2.7 : 0.35));
    vec2 far = vec2(r.x, (r.z - r.y) * 0.5) - vec2(x, abs(y - (r.y + r.z) * 0.5)), inner = clamp(far / w + 0.5, 0.0, 1.0), outer = clamp((far + r.w) / w + 0.5, 0.0, 1.0);
    if (there) diffuseColor.rgb = mix(mix(diffuseColor.rgb, low && shop ? vBase.rgb : STONE, outer.x * outer.y * step(0.01, r.w)), fill, inner.x * inner.y);
    else if (y > vLand.z + 0.06) diffuseColor.rgb = mix(diffuseColor.rgb, STONE, 0.5);          // the ledge below the roof
    if (low && shop && y > vGrid.z - 0.75 && y < vGrid.z - 0.2) diffuseColor.rgb = vBase.rgb;   // the sign of a shop
    diffuseColor.rgb *= 0.74 + 0.26 * clamp((y - vLand.x - vLand.y * vWall.x) * 0.8, 0.0, 1.0);
    #ifdef NIGHT
    lampReach = vec2(0.8, 0.6) * clamp(vec2(1.1, 1.0) - (y - vLand.x) * vec2(0.17, 0.5), 0.0, 1.0);
    if (there && !gate) {
      float awake = fract(sin(column * 12.9898 + row * 78.233 + vLand.x * 3.7 + vGrid.x * 91.0) * 437.58);
      totalEmissiveRadiance += room * inner.x * inner.y * (low ? (shop && fract(vLand.x * 7.3 + vGrid.x * 13.7) > max(0.4, 1.0 - windows * 3.0) ? 0.7 : 0.0) : step(awake, windows) * (0.6 + awake) * step(fill.r, 0.5));
    }
    #endif
  }`);
}

export const buildingMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
let low = false;
buildingMaterial.onBeforeCompile = (shader) => (low ? simple : detailed)(shader);
buildingMaterial.customProgramCacheKey = () => (low ? 'simple' : 'detailed');

export function setSimpleBuildings(simple: boolean) {
  if (low !== simple) buildingMaterial.needsUpdate = true;
  low = simple;
}

/**
 * WebGL takes flat values from the last corner of a triangle, but Direct3D and Metal take them from the first, and
 * browsers work around that in a slow way: it more than doubled the time per frame on built-in graphics. All corners of
 * our walls have the same plan, so the first one is just as good.
 */
export function keepFlatFast(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext | WebGLRenderingContext) {
  const set = () => {
    const x = gl.getExtension('WEBGL_provoking_vertex');
    x?.provokingVertexWEBGL(x.FIRST_VERTEX_CONVENTION_WEBGL);
  };
  set();
  canvas.addEventListener('webglcontextrestored', set);
}
