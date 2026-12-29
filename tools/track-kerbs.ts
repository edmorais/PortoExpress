/**
 * Keeps cars off the tracks: a low kerb on both sides of every track that has its own strip of ground, and a red and white
 * bar between the rails where a street crosses it. Where old trams share a street with the cars, it stays open, and
 * bridges and cuttings have walls already. npm run map runs this once, after crossings.ts, because people need a gap in
 * the kerb where they cross.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { crossings, ground, limit, manifest, roads, terrain, tracks, walls } from '../tests/city.ts';
import { across, type Crossing } from '../src/city/crossings.ts';
import { HALF } from '../src/city/tracks.ts';
import { cellsOf, extend, type Extra, type Point, type Triangle } from './tile-parts.ts';
import { CELL, TRACK_KERB } from '../src/city/tileFormat.ts';

/** Metres: from a tram to the kerb, how thick and high that is, and up to where it stops a car on uneven ground. */
const GAP = 0.2, THICK = 0.2, HIGH = 0.34, STOPS = 0.85;
/** The bar between the rails: trams pass over it. */
const BAR = { stops: 0.72, high: 0.13, thick: 0.1, piece: 0.8 }, STONE = '#c9c0ae', CAP = '#ddd5c4', RED = '#c9372a', WHITE = '#f4efe3';
/** Between two points of a track, and how many of them a strip needs at least. */
const STEP = 0.5, LEAST = 18;
/** How well a street has to follow the direction of a track to run along it. */
const ALONG = 0.85;
/** So far may a track lie on the edge of the asphalt and still count as beside the street. */
const OVER = { metro: 1.7, old: 0.6 };
/** Asphalt that a street keeps, with one and with two directions. */
const ROOM = [3, 5.6];
/** Half the gap for people along the kerb, narrower than any car. */
const PEOPLE = 0.55;
/** Two tracks this close have no kerbs between them. */
const TWINS = 7.5;
/** Lower than this below the ground or higher above it, a track has walls of its own. */
const LEVEL = 0.45;

const folder = new URL('../public/city/', import.meta.url), { tileSize } = manifest;
if ((manifest as { kerbs?: boolean }).kerbs) { console.log('This map has its kerbs already.'); process.exit(); }

// ---------------------------------------------------------------- what a track runs on
interface Street { over: number; e: number; dx: number; dz: number; side: number }
/** The street that a point lies on, or the nearest one. over: how far it is from the edge of the asphalt, less than 0 beside it. which: only streets that run like this. */
function street(x: number, z: number, y: number, which = (_dx: number, _dz: number) => true): Street | null {
  let best: Street | null = null;
  const { nodes: n, edges } = roads;
  for (const e of roads.within(x - 9, z - 9, x + 9, z + 9)) {
    if (roads.covered[e]) continue;
    const a = edges[e * 2], b = edges[e * 2 + 1], ex = n[b * 3] - n[a * 3], ez = n[b * 3 + 1] - n[a * 3 + 1], l = Math.hypot(ex, ez);
    if (l < 0.01 || !which(ex / l, ez / l)) continue;
    const t = Math.max(0, Math.min(1, ((x - n[a * 3]) * ex + (z - n[a * 3 + 1]) * ez) / (l * l))), h = roads.y[a] + (roads.y[b] - roads.y[a]) * t;
    if (Math.abs(h - y) > 1.3) continue;
    const ox = x - n[a * 3] - ex * t, oz = z - n[a * 3 + 1] - ez * t, over = roads.half[e] / 10 - Math.hypot(ox, oz);
    if (!best || over > best.over) best = { over, e, dx: ex / l, dz: ez / l, side: Math.sign(ox * ez - oz * ex) || 1 };
  }
  return best;
}

type Kind = 'metro' | 'old';
/** own: a strip that cars must not get onto. open: a street. none: a bridge, a cutting, a tunnel, or done before. */
type State = 'own' | 'open' | 'none';
/** on: the street that runs along the track there. edge: whether the track lies on its asphalt. */
interface Spot { x: number; y: number; z: number; dx: number; dz: number; state: State; on: Street | null; edge: boolean }
interface Line { kind: Kind; spots: Spot[] }

const lines: Line[] = [], key = (x: number, z: number) => Math.floor(x / 4) * 8192 + Math.floor(z / 4);
/** Every point of a track, by square: line, number. */
const grid = new Map<number, [Line, number][]>();
function* around(x: number, z: number) { for (const u of [-4, 0, 4]) for (const v of [-4, 0, 4]) yield* grid.get(key(x + u, z + v)) ?? []; }
/** The same for all of them that are above the ground, with half the width of a tram. */
const rails = new Map<number, [x: number, z: number, y: number, half: number][]>();
const put = (l: Line, i: number) => { const s = l.spots[i], k = key(s.x, s.z); if (!grid.has(k)) grid.set(k, []); grid.get(k)!.push([l, i]); };

function add(kind: Kind, points: { x: number; y: number; z: number; dark: boolean }[]) {
  const spots = points.map((p, i): Spot => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
    const along = (ex: number, ez: number) => Math.abs(ex * dx + ez * dz) > ALONG, on = p.dark ? null : street(p.x, p.z, p.y, along), over = p.dark ? null : street(p.x, p.z, p.y, (ex, ez) => !along(ex, ez));
    const done = [...around(p.x, p.z)].some(([o, k]) => Math.hypot(o.spots[k].x - p.x, o.spots[k].z - p.z) < 0.55);
    const none = p.dark || done || Math.abs(p.y - terrain.at(p.x, p.z)) > LEVEL || !limit.inside(p.x, p.z) || [on, over].some((o) => o && o.over > 0 && !roads.connected(o.e));
    const across = !!over && over.over > 0, edge = !across && !!on && on.over > 0;
    return { ...p, dx, dz, on, edge, state: none ? 'none' : across || edge ? 'open' : 'own' };
  });
  // a street that a track only touches is not one that it uses
  for (let i = 0; i < spots.length; i++) {
    if (!spots[i].edge || spots[i].state !== 'open') continue;
    let j = i, deep = 0, width = Infinity;
    for (; j < spots.length && spots[j].edge && spots[j].state === 'open'; j++) { const { over, e } = spots[j].on!; deep = Math.max(deep, over); width = Math.min(width, roads.half[e] / 5 - ROOM[roads.oneWay(e) ? 0 : 1]); }
    const a = spots[Math.max(0, i - 1)].on, b = spots[Math.min(spots.length - 1, j)].on;
    if (deep < OVER[kind] && deep + HALF[kind] + GAP + THICK < width && (!a || !b || a.e === b.e || a.dx * b.dx + a.dz * b.dz > 0.9 ? a?.side === b?.side : false)) for (let k = i; k < j; k++) spots[k].state = 'own';
    i = j;
  }
  // and a few metres of strip are only the edge of one
  for (let i = 0; i < spots.length; i++) {
    if (spots[i].state !== 'own') continue;
    let j = i; while (j < spots.length && spots[j].state === 'own') j++;
    if (j - i < LEAST && (i === 0 || spots[i - 1].state === 'open') && (j === spots.length || spots[j].state === 'open')) for (let k = i; k < j; k++) spots[k].state = 'open';
    i = j;
  }
  const line = { kind, spots };
  points.forEach((p) => { if (p.dark) return; const k = key(p.x, p.z); if (!rails.has(k)) rails.set(k, []); rails.get(k)!.push([p.x, p.z, p.y, HALF[kind]]); });
  lines.push(line);
  spots.forEach((s, i) => { if (s.state !== 'none') put(line, i); });
}
for (const r of tracks.runs) {
  let from = 0;
  const cut = (to: number) => { if (to - from > 1) add(r.kind, Array.from({ length: Math.floor((to - from) / STEP) }, (_, i) => { const s = from + i * STEP, p = r.at(s); return { x: p.x, y: p.y, z: p.z, dark: r.isDark(s) }; })); };
  for (const j of [...r.jumps].sort((a, b) => a - b)) { cut(r.s[j] - STEP); from = r.s[j] + STEP; }
  cut(r.length);
}

// ---------------------------------------------------------------- shapes
const extras = new Map<string, Extra>(), extra = (k: string) => { if (!extras.has(k)) extras.set(k, { triangles: [], walls: [], trees: [] }); return extras.get(k)!; };
function triangle(corners: Triangle['corners'], colour: string) {
  extra(`${Math.floor((corners[0][0] + corners[1][0] + corners[2][0]) / 3 / tileSize)}_${Math.floor((corners[0][2] + corners[1][2] + corners[2][2]) / 3 / tileSize)}`).triangles.push({ corners, colour, light: TRACK_KERB });
}
function quad(a: Point, b: Point, c: Point, d: Point, colour: string) { triangle([a, b, c], colour); triangle([a, c, d], colour); }
const height = (x: number, z: number, y: number) => { const g = ground.surface(x, z, y + 0.6); return Math.abs(g - y) < 1 ? g : y; };
function wall(a: Point, b: Point, bar = 0) {
  // on a slope, a car may stand higher than the kerb
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = (b[2] - a[2]) / l, nz = (a[0] - b[0]) / l;
  const high = bar ? Math.max(a[1], b[1]) + bar - STOPS : Math.max(...[a, b].flatMap(([x, y, z]) => [-1.3, 0, 1.3].map((o) => Math.min(y + 0.5, height(x + nx * o, z + nz * o, y)))));
  const cells = tileSize / CELL, w = [a[0], a[2], b[0], b[2], Math.min(a[1], b[1]) - 0.3, high + STOPS] as const;
  for (const k of new Set([...cellsOf([...w])].map((c) => `${Math.floor((Math.floor(c / 65536) - 32768) / cells)}_${Math.floor(((c % 65536) - 32768) / cells)}`))) extra(k).walls.push([...w]);
}
/** Leaves out points that are in line with the others. */
function thin(line: Point[]): Point[] {
  const out = [line[0]];
  for (let i = 1, from = 0; i < line.length; i++) {
    const a = line[from], b = line[Math.min(i + 1, line.length - 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const fits = l < 9 && line.slice(from + 1, i + 1).every((p) => { const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[2] - a[2]) * (b[2] - a[2])) / l ** 2; return Math.hypot(p[0] - a[0] - (b[0] - a[0]) * t, p[2] - a[2] - (b[2] - a[2]) * t) < 0.04 && Math.abs(p[1] - a[1] - (b[1] - a[1]) * t) < 0.05; });
    if (i === line.length - 1 || !fits) { out.push(line[i]); from = i; }
  }
  return out;
}
/** Whether a tram passes between two points. */
function onTrack(a: Point, b: Point) {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]), many = Math.max(1, Math.ceil(l / 0.4));
  for (let k = 0; k <= many; k++) {
    const x = a[0] + ((b[0] - a[0]) * k) / many, z = a[2] + ((b[2] - a[2]) * k) / many;
    for (const u of [-4, 0, 4]) for (const v of [-4, 0, 4]) for (const [px, pz, py, half] of rails.get(key(x + u, z + v)) ?? []) if (Math.hypot(px - x, pz - z) < half + 0.17 && Math.abs(py - a[1]) < 1.5) return true;
  }
  return false;
}
const count = { kerbs: 0, bars: 0, gaps: 0, platforms: 0 };
function kerb(all: Point[]) {
  const points = all.filter((p, i) => !i || Math.hypot(p[0] - all[i - 1][0], p[2] - all[i - 1][2]) > 0.02);
  if (points.length < 2) return;
  const cut = points.findIndex((p, i) => i > 0 && onTrack(points[i - 1], p));
  if (cut > 0) { kerb(points.slice(0, cut)); bar(points[cut - 1], points[cut]); kerb(points.slice(cut)); return; }
  const l = thin(points), n = l.map((_, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [((b[2] - a[2]) / d) * (THICK / 2), (-(b[0] - a[0]) / d) * (THICK / 2)]; });
  const at = (i: number, s: number, h: number): Point => [l[i][0] + n[i][0] * s, l[i][1] + h, l[i][2] + n[i][1] * s];
  for (let i = 0; i + 1 < l.length; i++) {
    quad(at(i, 1, -0.25), at(i + 1, 1, -0.25), at(i + 1, 1, HIGH), at(i, 1, HIGH), STONE);
    quad(at(i + 1, -1, -0.25), at(i, -1, -0.25), at(i, -1, HIGH), at(i + 1, -1, HIGH), STONE);
    quad(at(i, 1, HIGH), at(i + 1, 1, HIGH), at(i + 1, -1, HIGH), at(i, -1, HIGH), CAP);
    wall(l[i], l[i + 1]); count.kerbs += Math.hypot(l[i + 1][0] - l[i][0], l[i + 1][2] - l[i][2]);
  }
  for (const [i, s] of [[0, 1], [l.length - 1, -1]]) quad(at(i, -s, -0.25), at(i, s, -0.25), at(i, s, HIGH), at(i, -s, HIGH), STONE);
}
function bar(a: Point, b: Point) {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
  if (l < 0.3) return;
  const many = Math.max(3, Math.round(l / BAR.piece)), nx = ((b[2] - a[2]) / l) * BAR.thick, nz = (-(b[0] - a[0]) / l) * BAR.thick;
  const line = Array.from({ length: many + 1 }, (_, k): Point => { const t = k / many, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t; return [x, height(x, z, a[1] + (b[1] - a[1]) * t), z]; });
  const at = (k: number, s: number, h: number): Point => [line[k][0] + nx * s, line[k][1] + h, line[k][2] + nz * s];
  for (let k = 0; k < many; k++) {
    const colour = k % 2 ? WHITE : RED;
    quad(at(k, 1, BAR.high), at(k + 1, 1, BAR.high), at(k + 1, -1, BAR.high), at(k, -1, BAR.high), colour);
    quad(at(k, 1, -0.1), at(k + 1, 1, -0.1), at(k + 1, 1, BAR.high), at(k, 1, BAR.high), colour);
    quad(at(k + 1, -1, -0.1), at(k, -1, -0.1), at(k, -1, BAR.high), at(k + 1, -1, BAR.high), colour);
  }
  for (let k = 0; k < many; k++) wall(line[k], line[k + 1], BAR.stops);
  count.bars++;
}

// ---------------------------------------------------------------- kerbs and bars
/** What stands beside a point of a track, or null if something else keeps cars away there: a side of the strip, seen from its middle. */
type Side = { at: Point; beyond?: Point; what: 'kerb' | 'gap' | 'street' | 'beside' | 'track' | 'wall'; way?: Way };
/** A way for people across the tracks, and half the width of its gap, measured along the street. */
interface Way { c: Crossing; half: number }
function side(l: Line, i: number, s: 1 | -1): Side {
  const p = l.spots[i], w = HALF[l.kind] + GAP + THICK / 2, nx = -p.dz * s, nz = p.dx * s, x = p.x + nx * w, z = p.z + nz * w, at: Point = [x, height(x, z, p.y), z];
  // another track right beside this one: the kerb is on its other side
  let near = 9, other: Spot | null = null;
  for (const [o, k] of around(x, z)) {
    if (o === l && Math.abs(k - i) < 40) continue;
    const q = o.spots[k], d = Math.hypot(q.x - p.x, q.z - p.z);
    if ((q.x - p.x) * nx + (q.z - p.z) * nz > 0.6 && Math.abs((q.x - p.x) * p.dx + (q.z - p.z) * p.dz) < 0.8 && Math.abs(q.dx * p.dx + q.dz * p.dz) > 0.8 && d < near) { near = d; other = q; }
  }
  const strip = !!other && other.state !== 'open' && near < TWINS && [0.35, 0.5, 0.65].every((t) => { const on = street(p.x + nx * near * t, p.z + nz * near * t, p.y); return !on || on.over < -0.3; });
  if (other && (strip || near < w + HALF[l.kind] + GAP + 0.9)) {
    const middle: Point = [p.x + nx * near / 2, 0, p.z + nz * near / 2];
    middle[1] = height(middle[0], middle[2], p.y);
    const far = near - w, beyond: Point = far > near / 2 + 0.2 ? [p.x + nx * far, middle[1], p.z + nz * far] : middle; // the kerb of the other track, where they part
    return { at: middle, beyond, what: other.state === 'open' ? 'beside' : 'track' };
  }
  const on = street(x, z, at[1], (dx, dz) => Math.abs(dx * p.dx + dz * p.dz) < ALONG);
  if (on && on.over > 0.05) return { at, what: 'street' };
  if (walls.firstHit(p.x, p.z, p.x + nx * (w + 0.5), p.z + nz * (w + 0.5), p.y + 0.3) < 1 && walls.firstHit(p.x, p.z, p.x + nx * (w + 0.5), p.z + nz * (w + 0.5), p.y + 0.7) < 1) return { at, what: 'wall' };
  if (platform(x, z)) return { at, what: 'wall' };
  // the crossings of the two sides of an avenue are not quite in line: people use the one that is closer
  let way: Way | undefined, close = 99;
  for (const c of crossings.near(x, z, 25)) {
    const off = Math.abs((x - c.x) * c.dx + (z - c.z) * c.dz), o = across(c, x, z), beyond = Math.max(-c.left - o, o - c.right), half = PEOPLE * Math.abs(p.dx * c.dx + p.dz * c.dz);
    if (off < 3 && beyond < 12 && beyond < close && half > PEOPLE / 2) { close = beyond; way = off < half ? { c, half } : undefined; }
  }
  if (way) return { at, what: 'gap', way };
  return { at, what: 'kerb' };
}

/** A point in front of another one, away from the one after it. */
const before = (p: Point, next?: Point): Point => (next ? [p[0] + (p[0] - next[0]) * 4, p[1], p[2] + (p[2] - next[2]) * 4] : p);
const ALONGSIDE = new Set(['kerb', 'beside', 'track']);
/** Where a kerb ends beside a gap: between a point outside and one inside of it. */
function edgeOf({ c, half }: Way, out: Point, inner: Point): Point {
  const off = (p: Point) => (p[0] - c.x) * c.dx + (p[2] - c.z) * c.dz, a = off(out), b = off(inner), t = Math.max(0, Math.min(1, (Math.sign(a) * half - a) / (b - a || 1)));
  return [0, 1, 2].map((i) => out[i] + (inner[i] - out[i]) * t) as Point;
}

// platforms are as high as a kerb: they only need to stop a car
const steps = new Map<string, number[]>(), low = new Map<number, number[][]>();
for (const r of tracks.runs) if (r.kind === 'metro') for (const [s] of r.stops) for (let o = -75; o <= 75; o += 5) {
  if (s + o < 0 || s + o > r.length || r.isDark(s + o)) continue;
  const p = r.at(s + o);
  walls.near(p.x, p.z, 8, (x0, z0, x1, z1, bottom, top) => {
    const g = terrain.at((x0 + x1) / 2, (z0 + z1) / 2);
    if (top - g > 0.62 || top - g < 0.02 || top - bottom > 0.75 || Math.hypot(x1 - x0, z1 - z0) < 0.2) return;
    steps.set([x0, z0, x1, z1].map((v) => v.toFixed(1)).join(), [x0, z0, x1, z1, g]);
  });
}
for (const w of steps.values()) {
  const [x0, z0, x1, z1, g] = w, y = Math.max(g, terrain.at(x0, z0), terrain.at(x1, z1));
  if (onTrack([x0, y, z0], [x1, y, z1])) continue; // the end of a pavement
  wall([x0, y, z0], [x1, y, z1]); count.platforms += Math.hypot(x1 - x0, z1 - z0);
  for (let t = 0; t <= 1; t += 0.25) { const k = key(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t); if (!low.has(k)) low.set(k, []); if (!low.get(k)!.includes(w)) low.get(k)!.push(w); }
}
/** Whether the edge of a platform is right beside a point. */
function platform(x: number, z: number) {
  for (const u of [-4, 0, 4]) for (const v of [-4, 0, 4]) for (const [x0, z0, x1, z1] of low.get(key(x + u, z + v)) ?? []) {
    const ex = x1 - x0, ez = z1 - z0, t = ((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez);
    if (t > -0.02 && t < 1.02 && Math.abs((x - x0) * ez - (z - z0) * ex) / Math.hypot(ex, ez) < 0.5) return true;
  }
  return false;
}

for (const l of lines) for (let i = 0; i < l.spots.length; i++) {
  if (l.spots[i].state !== 'own') continue;
  let j = i; while (j < l.spots.length && l.spots[j].state === 'own') j++;
  const both = ([1, -1] as const).map((s) => Array.from({ length: j - i }, (_, k) => side(l, i + k, s)));
  for (const list of both) {
    let line: Point[] = [];
    list.forEach(({ at, what, way }, k) => {
      const last = list[k - 1];
      if (what === 'gap' && last?.what === 'kerb') { line.push(edgeOf(way!, last.at, at)); count.gaps++; }
      else if (what === 'gap' && last && ALONGSIDE.has(last.what)) kerb([last.at, edgeOf(way!, before(at, list[k + 1]?.at), at)]);
      if (what !== 'kerb' && last?.what === 'gap' && ALONGSIDE.has(what)) kerb([edgeOf(last.way!, before(last.at, list[k - 2]?.at), last.at), at]);
      if (what === 'kerb') { if (last?.what === 'gap') line.push(edgeOf(last.way!, at, last.at)); line.push(at); } else { kerb(line); line = []; }
      // where two tracks part, or one of them reaches a street first
      if (last && last.what !== what && ALONGSIDE.has(what) && ALONGSIDE.has(last.what) && Math.hypot(at[0] - last.at[0], at[2] - last.at[2]) > 0.7) kerb([last.beyond ?? last.at, last.at, at, list[k].beyond ?? at]);
    });
    kerb(line);
    for (let a = 0; a < list.length; a++) {
      const { what } = list[a];
      if ((what !== 'street' && what !== 'beside') || list[a - 1]?.what === what) continue;
      let b = a; while (b + 1 < list.length && list[b + 1].what === what) b++;
      if (what === 'street') { if (a > 0 && b + 1 < list.length) bar(list[a - 1].at, list[b + 1].at); } // it only cuts a corner
      else if (b > a) { const line = thin(list.slice(a, b + 1).map((v) => v.at)); for (let k = 0; k + 1 < line.length; k++) bar(line[k], line[k + 1]); } // the other track is on the street already
    }
  }
  for (const [end, k, next] of [[0, 1, i - 1], [j - i - 1, -1, j]]) {
    if (l.spots[next] ? l.spots[next].state !== 'open' : l.kind === 'old' || !streetAhead(l.spots[i + end], -k)) continue;
    const [a, b] = both.map((list) => { let m = end; while (list[m + k] && list[m].what === 'street') m += k; return list[m].what === 'street' ? list[end] : list[m]; });
    bar(a.at, b.at);
  }
  i = j;
}
/** Whether a track that ends does so in front of a street. */
function streetAhead(p: Spot, way: number) { const s = street(p.x + p.dx * way * 3, p.z + p.dz * way * 3, p.y); return !!s && s.over > 0; }

// ---------------------------------------------------------------- into the map
const sizes = new Map(manifest.tiles.map((t) => [`${t[0]}_${t[1]}`, t]));
let more = 0;
for (const [k, e] of extras) {
  const tile = sizes.get(k);
  if (!tile) continue;
  const file = new URL(`${k}.bin`, folder), old = readFileSync(file), out = extend(old.buffer.slice(old.byteOffset, old.byteOffset + old.byteLength) as ArrayBuffer, tileSize, tile[0], tile[1], e);
  writeFileSync(file, out); more += out.length - old.length; tile[2] = out.length;
}
writeFileSync(new URL('manifest.json', folder), JSON.stringify({ ...manifest, kerbs: true }));
const metres = (state: State, kind: Kind) => Math.round(lines.filter((l) => l.kind === kind).reduce((s, l) => s + l.spots.filter((p) => p.state === state).length * STEP, 0));
console.log(`kerbs along the tracks: ${Math.round(count.kerbs)} m, ${count.bars} bars, ${count.gaps} gaps for people, ${Math.round(count.platforms)} m of platforms, ${(more / 1e6).toFixed(1)} MB more | own strips: metro ${metres('own', 'metro')} m, old trams ${metres('own', 'old')} m; on streets: ${metres('open', 'metro')} and ${metres('open', 'old')} m`);
