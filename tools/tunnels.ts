/**
 * Paints the insides of the road tunnels on the finished map: tiled walls with a design of their own, lines along both edges
 * of the road and a solid one between two directions, lamps at even distances, and a coloured beam over every mouth.
 *
 * Only the shapes of the lines, lamps and beams are new. Everything else stays where road_sheets.py put it, and gets new values:
 * a fourth number per point, how far along the tunnel it is, from which the game works out how near a lamp is, and for
 * walls two numbers instead of a colour: height above the road, and the design. See tunnelPaint.ts in the game.
 * How far along every point of the road is also goes to public/city/tunnels.json, for the light on cars (tunnelLamps.ts).
 * npm run map runs this once, last of all.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ground, limit, manifest, roads, tiles } from '../tests/city.ts';
import { TUNNEL_CEILING, TUNNEL_WALL, UNIT } from '../src/city/tileFormat.ts';
import { ALONG, HIGH, LAMP_EVERY, PAINTS, design, type Style } from '../src/city/tunnelPaint.ts';
import { LAMP_TURN } from '../src/city/tunnelLamps.ts';
import { osm, project } from './osm-streets.ts';
import { extend, linear, type Extra, type Point } from './tile-parts.ts';

/** Light codes and colours of road_sheets.py. */
const INSIDE = 128, LAMP = 0, OUTSIDE = 255, MARKING = 250, MARKING_INSIDE = 120;
const TILES = linear('#cfc8b8').join(), SOOT = linear('#8f887b').join(), ROOF = linear('#5f5a52').join(), KERB = '115,100,79', GLOW = linear('#ffe2ad').join();
/** What the ceiling and the strip beside the asphalt become. */
const CEILING = linear('#74767a'), STEP = linear('#66686c'), CURB = linear('#a5a39c'), LINE = '#e6e2d6', SHINE = '#ffeec8';
/** Lines: half their width, and how far they are from the edge of the asphalt. The longest piece, and the least room for one in the middle.
 *  Those at the edges go on along the ramps, for this far at most, until the road is this close to the surface. */
const THIN = 0.07, FROM_EDGE = 0.32, PIECE = 2.5, TWO_WAY = 2.4, RAMPS = 160, SHALLOW = -0.5;
/** Lamps: half their size, how far below the ceiling, and roads wider than this (half) get two rows. */
const LONG = 1.1, WIDE = 0.17, THICK = 0.12, ROWS = 4.1;
/** Beams over the mouths. */
const BEAM = 0.55, OUT = 0.14, CLEAR = 0.06;
/** The designs of tunnels that people know. The others take turns. */
const CHOSEN: [RegExp, Style, keyof typeof PAINTS][] = [
  [/Ribeira/, 'azulejo', 'blue'], [/Almadas/, 'waves', 'blue'], [/Goelas de Pau/, 'waves', 'teal'], [/Antas/, 'zigzag', 'blue'],
];
/** OpenStreetMap has no name for this one: a point in it. */
const RIBEIRA = [2049, 2361];
const TURNS: [Style, keyof typeof PAINTS][] = [['stripes', 'green'], ['stripes', 'ochre'], ['waves', 'brick'], ['stripes', 'blue'], ['zigzag', 'teal'], ['stripes', 'brick'], ['waves', 'green'], ['zigzag', 'ochre'], ['stripes', 'teal']];

const folder = new URL('../public/city/', import.meta.url), { tileSize } = manifest;
if ((manifest as { tunnels?: boolean }).tunnels) { console.log('The tunnels of this map are painted already.'); process.exit(); }
const { nodes: n, edges, covered, y: level } = roads, X = (a: number) => n[a * 3], Z = (a: number) => n[a * 3 + 1];
const lengthOf = (e: number) => Math.hypot(X(edges[e * 2 + 1]) - X(edges[e * 2]), Z(edges[e * 2 + 1]) - Z(edges[e * 2]));
const isMotorway = (e: number) => manifest.classes[roads.kinds[e]] === 'motorway';

// ---------------------------------------------------------------- the tunnels, and how far along them every point is
/** beside: the other tube of the same tunnel. */
interface Tunnel { beside?: Tunnel; edges: number[]; length: number; name: string; style: Style; paint: keyof typeof PAINTS; x: number; z: number }
const tunnels: Tunnel[] = [], of = new Int32Array(covered.length).fill(-1), along = new Map<number, number>(), inside = (a: number) => [...roads.at(a)].filter((e) => covered[e]);
/** Metres from a point to every other one of its tunnel. */
function reach(from: number) {
  const far = new Map([[from, 0]]), queue = [from];
  while (queue.length) {
    queue.sort((a, b) => far.get(a)! - far.get(b)!);
    const a = queue.shift()!;
    for (const e of inside(a)) { const b = roads.other(e, a), d = far.get(a)! + lengthOf(e); if (!(far.get(b)! <= d)) { far.set(b, d); queue.push(b); } }
  }
  return far;
}
const furthest = (far: Map<number, number>) => [...far].reduce((a, b) => (b[1] > a[1] ? b : a));
/** The piece of a tunnel that is nearest to a point, among some, and where along the tunnel that is. y: about the height of the road there, because others can pass above or below. */
function nearest(x: number, z: number, y: number, some: number[]) {
  let best = { e: -1, d: Infinity, s: 0, y: 0 };
  for (const e of some) {
    const a = edges[e * 2], b = edges[e * 2 + 1], ex = X(b) - X(a), ez = Z(b) - Z(a), l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - X(a)) * ex + (z - Z(a)) * ez) / l2));
    const h = level[a] + (level[b] - level[a]) * t, off = Math.abs(h - y), d = Math.hypot(x - X(a) - ex * t, z - Z(a) - ez * t) + off;
    if (d < best.d && off < 3) best = { e, d, s: along.get(a)! + (along.get(b)! - along.get(a)!) * t, y: h };
  }
  return best;
}
/** Another tunnel right beside some points, and those of them that are furthest from each other along it. */
function besides(points: number[]) {
  for (const t of tunnels) {
    const next = points.map((a) => ({ a, ...nearest(X(a), Z(a), level[a], t.edges) })).filter((v) => v.d < 16).sort((p, q) => p.s - q.s), first = next[0], last = next[next.length - 1];
    if (first && last.s - first.s > 0.6 * Math.min(t.length, Math.hypot(X(first.a) - X(last.a), Z(first.a) - Z(last.a)) + 5)) return { t, first, last };
  }
  return null;
}
for (let e = 0; e < covered.length; e++) if (covered[e] && of[e] < 0) {
  let start = furthest(reach(edges[e * 2]))[0], far = reach(start);
  const own = [...new Set([...far.keys()].flatMap(inside))], twin = besides([...far.keys()]);
  if (twin && far.get(twin.first.a)! > far.get(twin.last.a)!) { start = furthest(far)[0]; far = reach(start); } // the same way as the other one
  const length = furthest(far)[1];
  // lamps are at whole numbers of LAMP_EVERY, the same distance from both ends, and not right at a mouth
  let first = length < LAMP_EVERY ? length / 2 : (length % LAMP_EVERY) / 2;
  if (length >= LAMP_EVERY && first < 2.5) first += LAMP_EVERY / 2;
  const from = twin ? twin.first.s - far.get(twin.first.a)! : LAMP_EVERY * 4 - first;
  for (const [a, d] of far) along.set(a, from + d);
  for (const o of own) of[o] = tunnels.length;
  const end = furthest(far)[0];
  tunnels.push({ beside: twin?.t, edges: own, length, name: '', style: 'stripes', paint: 'blue', x: (X(end) + X(start)) / 2, z: (Z(end) + Z(start)) / 2 });
}
// a tube that is longer than the one beside it can begin before it: everything moves on by some lamps, because numbers below 0.5 mean that there are none
const least = Math.min(...along.values()), shift = Math.max(0, Math.ceil((LAMP_EVERY - least) / LAMP_EVERY)) * LAMP_EVERY;
for (const [a, s] of along) along.set(a, s + shift);
if (Math.max(...along.values()) > 32767 * ALONG) throw new Error('a tunnel is too long for the numbers of the tiles');
for (const w of osm.ways) if (/^Túnel/.test(w.tags.name ?? '') || (w.tags.tunnel && w.tags.name)) for (const id of w.nodes) {
  const [x, z] = project(osm.nodes[id] as [number, number]);
  for (const t of tunnels) if (!/^Túnel/.test(t.name) && nearest(x, z, level[edges[t.edges[0] * 2]], t.edges).d < 9) t.name = w.tags.name;
}
for (const t of tunnels) if (nearest(RIBEIRA[0], RIBEIRA[1], level[edges[t.edges[0] * 2]], t.edges).d < 9) t.name = 'Túnel da Ribeira';
// two that run side by side look the same
const done: Tunnel[] = [];
let turn = 0;
for (const t of [...tunnels].sort((a, b) => a.x - b.x)) {
  const known = CHOSEN.find(([name]) => name.test(t.name)), twin = done.find((o) => o.beside === t || t.beside === o || (o.name && o.name === t.name && Math.hypot(o.x - t.x, o.z - t.z) < 90));
  [t.style, t.paint] = known ? [known[1], known[2]] : twin ? [twin.style, twin.paint] : TURNS[turn++ % TURNS.length];
  done.push(t);
}

// ---------------------------------------------------------------- new values for what is there
const extras = new Map<string, Extra & { without: Set<number> }>();
const tileOf = (x: number, z: number) => { const key = `${Math.floor(x / tileSize)}_${Math.floor(z / tileSize)}`; let t = extras.get(key); if (!t) extras.set(key, (t = { triangles: [], walls: [], trees: [], without: new Set() })); return t; };
const mark = (s: number) => Math.round(s / ALONG);
/** Per tunnel: the triangles of its ceiling, and the edges of its walls, seen from above. */
const ceilings: Point[][][] = tunnels.map(() => []), tops = new Set<string>(), spot = (p: Point) => `${Math.round(p[0] * 50)},${Math.round(p[2] * 50)}`;
const edge = (p: Point, q: Point) => [spot(p), spot(q)].sort().join(' ');
let changed = 0, metro = 0;
const strays: number[][] = [];
/** The height of the foot of every wall, by where it stands. For the whole city, because a wall can cross from one tile into the next. */
const bases = new Map<string, number[]>();
const views = tiles.map(([ix, iz, tile]) => {
  const { position: p, color: c, index: q } = tile.structures, ox = (ix + 0.5) * tileSize, oz = (iz + 0.5) * tileSize;
  const corner = (i: number): Point => [p[i * 4] * UNIT + ox, p[i * 4 + 1] * UNIT, p[i * 4 + 2] * UNIT + oz], shade = (i: number) => c.subarray(i * 4, i * 4 + 3).join();
  // the middle band of a wall begins 90 cm above the road, and ends at 2.6 m
  for (let i = 0; i < q.length; i += 3) if (c[q[i] * 4 + 3] === TUNNEL_WALL && shade(q[i]) === TILES) {
    const t = [0, 1, 2].map((k) => corner(q[i + k])), lows = t.map((v) => t.filter((o) => spot(o) === spot(v)));
    lows.forEach((l) => { if (l.length > 1) { const k = spot(l[0]), y = Math.min(l[0][1], l[1][1]) - 0.9; bases.set(k, [...(bases.get(k) ?? []), y]); } });
  }
  return { ix, iz, c, q, corner, shade };
});
for (const { ix, iz, c, q, corner, shade } of views) {
  const out = () => { const t = extras.get(`${ix}_${iz}`); if (t) return t; const made = { triangles: [], walls: [], trees: [], without: new Set<number>() }; extras.set(`${ix}_${iz}`, made); return made; };
  for (let i = 0; i < q.length; i += 3) {
    const code = c[q[i] * 4 + 3];
    if (code !== INSIDE && code !== TUNNEL_WALL && code !== LAMP && code !== MARKING_INSIDE) continue;
    const t = [0, 1, 2].map((k) => corner(q[i + k])) as [Point, Point, Point], [mx, my, mz] = [0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3), name = shade(q[i]);
    const close = roads.within(mx - 9, mz - 9, mx + 9, mz + 9).filter((e) => covered[e]);
    // for walls, every corner's height above the road: 0, 0.9, 2.6, or the ceiling. Two walls can stand in the same place, one above the other
    const heights = code !== TUNNEL_WALL ? null : t.map((v) => {
      const all = (bases.get(spot(v)) ?? [my - 2]).map((b) => v[1] - b), off = (h: number) => (name === TILES ? Math.min(Math.abs(h - 0.9), Math.abs(h - 2.6)) : Math.min(Math.abs(h), Math.abs(h - 0.9), h > 2.55 ? 0.02 + h / 1000 : 9));
      return all.reduce((a, b) => (off(b) < off(a) ? b : a));
    });
    const floor = my - (heights ? (heights[0] + heights[1] + heights[2]) / 3 : name === ROOF || code === LAMP ? 4.3 : name === SOOT ? 2 : 0), at = nearest(mx, mz, floor, close);
    if (at.e < 0 || at.d > roads.full[at.e] / 10 + 2) { metro++; if (process.env.VERBOSE && close.length) strays.push([mx, mz, my, code]); continue; }
    const { edges: own, style, paint } = tunnels[of[at.e]], s = t.map((v) => nearest(v[0], v[2], floor, own).s), fourth = s.map(mark) as [number, number, number];
    changed++;
    out().without.add(i);
    if (code === LAMP) { if (name === GLOW) continue; out().without.delete(i); continue; }
    if (heights) {
      for (const k of [0, 1, 2]) tops.add(edge(t[k], t[(k + 1) % 3]));
      const colour = heights.map((h) => [Math.max(0, Math.min(255, Math.round((h / HIGH) * 255))), design(style, paint), 0]);
      out().triangles.push({ corners: t, colour: '', light: TUNNEL_WALL, fourth, colours: colour });
      continue;
    }
    if (name === ROOF) ceilings[of[at.e]].push(t);
    out().triangles.push({ corners: t, colour: name === ROOF ? CEILING : name === SOOT ? STEP : name === KERB ? CURB : [...c.subarray(q[i] * 4, q[i] * 4 + 3)], light: name === ROOF ? TUNNEL_CEILING : code, fourth });
  }
}

// ---------------------------------------------------------------- lines on the road
const flat = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[0] - p[0]);
/** A piece of road straight on from another one, and what is behind it, for some metres both ways. */
function chain(e: number, far: number) {
  const out = new Set([e]);
  for (const end of [0, 1]) {
    let a = edges[e * 2 + end], last = e, done = 0;
    while (done < far) {
      const b = roads.other(last, a), l = lengthOf(last) || 1, dx = (X(a) - X(b)) / l, dz = (Z(a) - Z(b)) / l;
      let best = roads.at(a).length === 2 ? 0.2 : 0.85, next = -1;
      for (const o of roads.at(a)) { if (out.has(o)) continue; const d = roads.other(o, a), cos = ((X(d) - X(a)) * dx + (Z(d) - Z(a)) * dz) / (lengthOf(o) || 1); if (cos > best) { best = cos; next = o; } }
      if (next < 0) break;
      out.add(next); done += lengthOf(next); a = roads.other(next, a); last = next;
    }
  }
  return out;
}
/** The piece that goes on straight from a point, or the only one that goes on, or -1. */
const onward = (e: number, a: number) => {
  const b = roads.other(e, a), l = lengthOf(e) || 1, dx = (X(a) - X(b)) / l, dz = (Z(a) - Z(b)) / l;
  let best = roads.at(a).length === 2 ? 0.2 : 0.85, next = -1;
  for (const o of roads.at(a)) { if (o === e) continue; const d = roads.other(o, a), cos = ((X(d) - X(a)) * dx + (Z(d) - Z(a)) * dz) / (lengthOf(o) || 1); if (cos > best) { best = cos; next = o; } }
  return next;
};
let edgeLines = 0, middle = 0;
/** Tunnels, and the ramps that lead to them. */
const lined = new Set(tunnels.flatMap((t) => t.edges));
for (const t of tunnels) for (const e of t.edges) for (const start of [edges[e * 2], edges[e * 2 + 1]]) {
  let last = e, a = start;
  for (let done = 0; done < RAMPS;) {
    const next = onward(last, a), b = next < 0 ? -1 : roads.other(next, a);
    if (next < 0 || lined.has(next) || Math.max(n[a * 3 + 2], n[b * 3 + 2]) > SHALLOW) break;
    lined.add(next); done += lengthOf(next); last = next; a = b;
  }
}
for (const e of lined) {
  if (isMotorway(e) || lengthOf(e) < 0.05) continue; // motorways have all their lines
  const [a, b] = [edges[e * 2], edges[e * 2 + 1]], l = lengthOf(e), dx = (X(b) - X(a)) / l, dz = (Z(b) - Z(a)) / l, own = chain(e, 16);
  // sideways at both ends, a little longer in bends, and the narrower of two pieces that meet there. Between other roads some have less room than their width, at one side or at both
  const ends = [a, b].map((v) => {
    const o = onward(e, v), w = Math.min(roads.half[e], o < 0 ? 99 : roads.half[o]) / 10;
    const room = (x: number, z: number) => [-1, 1].map((side) => { let r = w; while (r > 1.2 && ![e, o].every((i) => i < 0 || roads.owns(i, X(v) + side * x * r, Z(v) + side * z * r))) r -= 0.04; return r; });
    if (o < 0) return { x: -dz, z: dx, w: room(-dz, dx) };
    const c = roads.other(o, v), m = lengthOf(o) || 1, k = v === a ? -1 : 1, ex = (k * (X(c) - X(v))) / m, ez = (k * (Z(c) - Z(v))) / m, long = 1 + ex * dx + ez * dz;
    const x = -(dz + ez) / long, z = (dx + ex) / long;
    return { x, z, w: room(x, z) };
  });
  const others = roads.within(Math.min(X(a), X(b)) - 9, Math.min(Z(a), Z(b)) - 9, Math.max(X(a), X(b)) + 9, Math.max(Z(a), Z(b)) + 9).filter((o) => !own.has(o) && manifest.classes[roads.kinds[o]] !== 'service');
  /** Whether a point is free of other roads, and on this one's side of the edge between two. */
  const free = (x: number, z: number, y: number) => roads.owns(e, x, z) && !others.some((o) => {
    const p = edges[o * 2], q = edges[o * 2 + 1], ox = X(q) - X(p), oz = Z(q) - Z(p), l2 = ox * ox + oz * oz || 1, u = ((x - X(p)) * ox + (z - Z(p)) * oz) / l2;
    return u >= 0 && u <= 1 && Math.abs(level[p] + (level[q] - level[p]) * u - y) < 1.5 && Math.hypot(x - X(p) - ox * u, z - Z(p) - oz * u) < roads.half[o] / 10 - 0.1;
  });
  const parts = Math.max(1, Math.round(l / PIECE)), indoors = !!covered[e], two = indoors && !roads.oneWay(e) && roads.half[e] / 10 >= TWO_WAY;
  const at = (f: number, side: number, o: number) => { const w = (k: number) => side * (ends[k].w[side < 0 ? 0 : 1] - FROM_EDGE) + o, v = (g: 'x' | 'z', k: number) => ends[k][g] * w(k); return [X(a) + (X(b) - X(a)) * f + v('x', 0) * (1 - f) + v('x', 1) * f, Z(a) + (Z(b) - Z(a)) * f + v('z', 0) * (1 - f) + v('z', 1) * f] as [number, number]; };
  for (const side of two ? [-1, 0, 1] : [-1, 1]) for (let k = 0; k < parts; k++) {
    const f = k / parts, g = (k + 1) / parts, mid = at((f + g) / 2, side, 0), high = level[a] + (level[b] - level[a]) * ((f + g) / 2);
    if (!free(...mid, high)) continue;
    const s = [f, g].map((v) => (indoors ? mark(along.get(a)! + (along.get(b)! - along.get(a)!) * v) : 0));
    const ring = ([[f, -THIN], [g, -THIN], [g, THIN], [f, THIN]] as const).map(([v, o]) => { const [x, z] = at(v, side, o), y = level[a] + (level[b] - level[a]) * v, h = ground.surface(x, z, y + 1); return [x, (Math.abs(h - y) < 0.6 ? h : y) + 0.015, z] as Point; });
    const tile = tileOf(...mid), add = (i: number, j: number, m: number, q: number[]) => tile.triangles.push({ corners: [ring[i], ring[j], ring[m]], colour: LINE, light: indoors ? MARKING_INSIDE : MARKING, fourth: q as [number, number, number] });
    add(0, 1, 2, [s[0], s[1], s[1]]); add(0, 2, 3, [s[0], s[1], s[0]]);
    if (side) edgeLines += l / parts; else middle += l / parts;
  }
}

// ---------------------------------------------------------------- lamps
/** Height of the ceiling of a tunnel at a point. */
const ceilingAt = (i: number, x: number, z: number, y: number) => {
  let best = Infinity;
  for (const [p, q, r] of ceilings[i]) {
    const v: Point = [x, 0, z], all = flat(p, q, r), a = flat(q, r, v) / all, b = flat(r, p, v) / all, c = 1 - a - b;
    if (a < -0.001 || b < -0.001 || c < -0.001) continue;
    const h = a * p[1] + b * q[1] + c * r[1];
    if (h > y + 2 && h < best) best = h;
  }
  return best;
};
function box(at: (u: number, v: number, w: number) => Point, colour: string, light: number, fourth?: number) {
  const tile = tileOf(at(0.5, 0.5, 0)[0], at(0.5, 0.5, 0)[2]), quad = (...q: Point[]) => { for (const c of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] as [Point, Point, Point][]) tile.triangles.push({ corners: c, colour, light, fourth: fourth === undefined ? undefined : [fourth, fourth, fourth] }); };
  for (const w of [0, 1]) quad(at(0, 0, w), at(1, 0, w), at(1, 1, w), at(0, 1, w));
  for (const v of [0, 1]) quad(at(0, v, 0), at(1, v, 0), at(1, v, 1), at(0, v, 1));
  for (const u of [0, 1]) quad(at(u, 0, 0), at(u, 1, 0), at(u, 1, 1), at(u, 0, 1));
}
let lamps = 0, dark = 0;
tunnels.forEach((t, i) => {
  for (const e of t.edges) {
    const [a, b] = along.get(edges[e * 2])! <= along.get(edges[e * 2 + 1])! ? [edges[e * 2], edges[e * 2 + 1]] : [edges[e * 2 + 1], edges[e * 2]], [from, to] = [along.get(a)!, along.get(b)!], l = lengthOf(e), dx = (X(b) - X(a)) / l, dz = (Z(b) - Z(a)) / l;
    for (let k = Math.ceil(from / LAMP_EVERY); k * LAMP_EVERY < to; k++) {
      const f = (k * LAMP_EVERY - from) / (to - from), x = X(a) + (X(b) - X(a)) * f, z = Z(a) + (Z(b) - Z(a)) * f, y = level[a] + (level[b] - level[a]) * f, half = roads.half[e] / 10;
      for (const o of half > ROWS ? [-half * 0.45, half * 0.45] : [0]) {
        const cx = x - dz * o, cz = z + dx * o, ends = [-LONG, LONG].map((s) => ceilingAt(i, cx + dx * s, cz + dz * s, y)), h = ceilingAt(i, cx, cz, y);
        if (!Number.isFinite(h)) { dark++; continue; }
        const [p, q] = ends.map((v) => (Number.isFinite(v) && Math.abs(v - h) < 0.6 ? v : h));
        box((u, v, w) => [cx + dx * LONG * (u * 2 - 1) - dz * WIDE * (v * 2 - 1), p + (q - p) * u - THICK * w - 0.02, cz + dz * LONG * (u * 2 - 1) + dx * WIDE * (v * 2 - 1)], SHINE, LAMP);
        lamps++;
      }
    }
  }
});

// ---------------------------------------------------------------- a beam over every mouth
let mouths = 0, low = 0, inner = 0;
/** The upright edges of the walls over mouths, by square metre: a point, and how far up the wall goes there. */
const lintels = new Map<string, [Point, number][]>(), square = (x: number, z: number) => `${Math.floor(x)},${Math.floor(z)}`;
for (const [ix, iz, tile] of tiles) {
  if (!extras.has(`${ix}_${iz}`)) continue;
  const { position: p, color: c, index: q } = tile.structures, ox = (ix + 0.5) * tileSize, oz = (iz + 0.5) * tileSize;
  for (let i = 0; i < q.length; i += 3) if (c[q[i] * 4 + 3] === OUTSIDE) {
    const t = [0, 1, 2].map((k) => [p[q[i + k] * 4] * UNIT + ox, p[q[i + k] * 4 + 1] * UNIT, p[q[i + k] * 4 + 2] * UNIT + oz] as Point);
    t.forEach((v, k) => { for (const w of [t[(k + 1) % 3], t[(k + 2) % 3]]) if (spot(v) === spot(w) && w[1] > v[1] + 0.05) { const key = square(v[0], v[2]); if (!lintels.has(key)) lintels.set(key, []); lintels.get(key)!.push([v, w[1]]); } });
  }
}
/** The top of the wall over a corner of a ceiling, which can be some centimetres away from the corner of the wall. */
function over(p: Point) {
  let top = p[1];
  for (const key of new Set([-0.12, 0.12].flatMap((i) => [-0.12, 0.12].map((j) => square(p[0] + i, p[2] + j))))) for (const [v, high] of lintels.get(key) ?? []) if (Math.hypot(v[0] - p[0], v[2] - p[2]) < 0.12 && Math.abs(v[1] - p[1]) < 0.1) top = Math.max(top, high);
  return top;
}
tunnels.forEach((t, i) => {
  const seen = new Map<string, { p: Point; q: Point; times: number }>();
  const wide = ceilings[i].filter(([p, q, r]) => Math.abs(flat(p, q, r)) > 0.03 * Math.max(Math.hypot(q[0] - p[0], q[2] - p[2]), Math.hypot(r[0] - q[0], r[2] - q[2]), Math.hypot(p[0] - r[0], p[2] - r[2]))); // some are as thin as a hair, or only a point
  for (const tri of wide) for (let k = 0; k < 3; k++) { const [p, q] = [tri[k], tri[(k + 1) % 3]], key = edge(p, q), s = seen.get(key); if (s) s.times++; else seen.set(key, { p, q, times: 1 }); }
  for (const [key, { p, q, times }] of seen) {
    const l = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (times > 1 || tops.has(key) || l < 0.05) continue;
    let nx = (q[2] - p[2]) / l, nz = (p[0] - q[0]) / l; // away from the tunnel: to where there is no ceiling
    const mid = (k: number): Point => [(p[0] + q[0]) / 2 + nx * k, 0, (p[2] + q[2]) / 2 + nz * k], roofed = (k: number) => wide.some((c) => { const m = mid(k), s = [0, 1, 2].map((j) => flat(c[j], c[(j + 1) % 3], m)); return s.every((v) => v >= 0) || s.every((v) => v <= 0); });
    if (roofed(0.2) && !roofed(-0.2)) { nx = -nx; nz = -nz; } else if (roofed(0.2) === roofed(-0.2)) { inner++; continue; }
    const rooms = [over(p) - p[1], over(q) - q[1]], room = (l < 1 ? Math.max(...rooms) : Math.min(...rooms)) - 0.04, high = Math.min(BEAM, room);
    if (high < 0.12) { low++; continue; }
    box((u, v, w) => [p[0] + (q[0] - p[0]) * u + nx * (w * OUT + 0.01), p[1] + (q[1] - p[1]) * u - CLEAR + (high + CLEAR) * v, p[2] + (q[2] - p[2]) * u + nz * (w * OUT + 0.01)], PAINTS[t.paint][0], OUTSIDE);
    mouths += l;
  }
});

// ---------------------------------------------------------------- the lamps of the car park
const park = manifest.carPark;
let parkLit = 0;
if (park) for (const { ix, iz, c, q, corner } of views) for (let i = 0; i < q.length; i += 3) {
  const light = c[q[i] * 4 + 3];
  if (light !== INSIDE && light !== MARKING_INSIDE) continue;
  const t = [0, 1, 2].map((k) => corner(q[i + k])) as [Point, Point, Point], x = (t[0][0] + t[1][0] + t[2][0]) / 3, z = (t[0][2] + t[1][2] + t[2][2]) / 3;
  if (Math.hypot(x - park.x, z - park.z) > park.radius + 0.5) continue;
  // how far round: one lamp after LAMP_TURN degrees, and all corners on the same side of south
  const turn = (v: Point) => Math.atan2(park.x - v[0], v[2] - park.z), mid = Math.atan2(park.x - x, z - park.z);
  const fourth = t.map((v) => { const off = turn(v) - mid; return mark(((((mid + Math.atan2(Math.sin(off), Math.cos(off))) * 180) / Math.PI / LAMP_TURN - 0.5) + 14) * LAMP_EVERY); }) as [number, number, number];
  const tile = tileOf((ix + 0.5) * tileSize, (iz + 0.5) * tileSize); // the one it was in: the building stands on the line between two
  tile.without.add(i); parkLit++;
  tile.triangles.push({ corners: t, colour: [...c.subarray(q[i] * 4, q[i] * 4 + 3)], light, fourth });
}

// ---------------------------------------------------------------- the tiles
let more = 0;
const sizes = new Map(manifest.tiles.map((t) => [`${t[0]}_${t[1]}`, t]));
for (const [key, { without, ...extra }] of extras) {
  if (!sizes.has(key)) continue;
  const [ix, iz] = key.split('_').map(Number), name = new URL(`${key}.bin`, folder), b = readFileSync(name), out = extend(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, tileSize, ix, iz, extra, without);
  writeFileSync(name, out); more += out.length - b.length; sizes.get(key)![2] = out.length;
}
if (strays.length) console.log(`   ${strays.length} pieces near a tunnel that belong to none: ${strays.filter((_, i) => i % Math.ceil(strays.length / 12) === 0).map((v) => v.map(Math.round).join(',')).join(' ')}`);
writeFileSync(new URL('tunnels.json', folder), JSON.stringify({ along: [...along].sort((a, b) => a[0] - b[0]).flatMap(([a, s]) => [a, Math.round(s * 100) / 100]) }));
writeFileSync(new URL('manifest.json', folder), JSON.stringify({ ...manifest, tunnels: true }));
if (process.env.VERBOSE) for (const t of [...tunnels].sort((a, b) => b.length - a.length)) console.log(`   ${Math.round(t.length)} m ${t.style} ${t.paint} ${t.name || '-'} at ${Math.round(t.x)},${Math.round(t.z)}${limit.inside(t.x, t.z) ? '' : ' (outside)'}`);
console.log(`tunnels: ${tunnels.length}, ${changed} triangles painted (${metro} are not of a road), lines ${Math.round(edgeLines)} m along the edges and ${Math.round(middle)} m in the middle, ${lamps} lamps (${dark} without a ceiling), ${parkLit} pieces of the car park lit, beams ${Math.round(mouths)} m (${low} pieces without room, ${inner} not at a mouth), ${(more / 1e6).toFixed(1)} MB more`);
