/**
 * Runs in `npm run map` when everything else stands: puts kerb stones along the roads that end a little above grass or bare
 * earth, and brings the grass or the earth behind them up to the stones. The roads themselves stay as they are: a kerb
 * stands outside the edge of the road, and only where walls, fences, café tables and other roads leave room for it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ground, limit, manifest, roads, terrain, tiles, walls, water } from '../tests/city.ts';
import { Cafes, gap, type CafeSet } from '../src/city/cafes.ts';
import { isSoft } from '../src/city/ground.ts';
import { EARTH, UNIT, VERGE } from '../src/city/tileFormat.ts';
import { extend, linear, type Extra, type Point } from './tile-parts.ts';

const OUTSIDE = 255, BARE = linear('#b09c80'), STONE = '#c9c4b8', SIDE = '#aaa499';
/** The pavement and the asphalt of built roads, from tools/road_sheets.py and road_network.py. */
const PAVEMENT = linear('#b3a897').join(), ROADS = new Set([PAVEMENT, ...['#5d5c60', '#55555b', '#505057', '#4c4c54', '#484851', '#44444d', '#41414a'].map((c) => linear(c).join())]);
/** Metres: how wide a kerb is, and where there is less room, and how far its top is above asphalt and above a pavement. */
const WIDE = [0.3, 0.16], UP = 0.1, UP_PAVED = 0.04;
/** A step lower than the first needs no kerb, except between two that do. One higher than the second has a barrier, or needs one. */
const LOW = 0.05, HIGH = 0.72;
/** Kerbs are cut into pieces of this length, so that they follow the ground. Gaps up to this long are closed, and shorter kerbs are left out. Towards their ends they become lower and narrower, over this length. In the corner of a pavement there is no room for a moment. Kerbs with less than the last between them become one. */
const PIECE = 3, GAP = 12, SHORT = 2.5, END = 1.2, CORNER = 1.6, JOIN = 2.5;
/** A car climbs 50 cm. */
const CLIMB = 0.45;
/** Grass and earth behind a kerb: how far below its top they begin, how steep they are, and how wide at least and at most. Their width changes no faster than this along the road. */
const BELOW = 0.05, SLOPE = 3, LEAST = 0.15, MOST = 2, EVEN = 0.6;

const folder = new URL('../public/city/', import.meta.url), { tileSize } = manifest;
if ((manifest as { kerbs?: boolean }).kerbs) { console.log('The roads of this map have their kerbs already.'); process.exit(); }

// ---------------------------------------------------------------- the edges of built roads
interface Edge { a: number[]; b: number[]; paved: boolean }
const sides = new Map<string, Edge | null>();
for (const [ix, iz, { structures: { position: p, color, index } }] of tiles) {
  const ox = Math.round(((ix + 0.5) * tileSize) / UNIT), oz = Math.round(((iz + 0.5) * tileSize) / UNIT);
  for (let i = 0; i < index.length; i += 3) {
    const c = index[i] * 4, code = color[c + 3];
    if (code !== OUTSIDE) continue;
    const name = color.subarray(c, c + 3).join();
    if (!ROADS.has(name)) continue;
    const t = [0, 1, 2].map((k) => { const o = index[i + k] * 4; return [p[o] + ox, p[o + 1], p[o + 2] + oz]; }), [a, b, d] = t;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], up = uz * vx - ux * vz;
    if (Math.abs(up) < 0.9 * Math.hypot(uy * vz - uz * vy, up, ux * vy - uy * vx)) continue;
    for (let k = 0; k < 3; k++) { // the road is always on the same side of an edge
      const [s, e] = up > 0 ? [t[k], t[(k + 1) % 3]] : [t[(k + 1) % 3], t[k]], id = s.join() < e.join() ? `${s}|${e}` : `${e}|${s}`;
      sides.set(id, sides.has(id) ? null : { a: s, b: e, paved: name === PAVEMENT });
    }
  }
}
/** A seam in the middle of a road, between two parts of its surface that do not share their points. */
const seam = ({ a, b }: Edge) => {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, x = ((a[0] + b[0]) / 2) * UNIT - ((b[2] - a[2]) / l) * 0.2, z = ((a[2] + b[2]) / 2) * UNIT + ((b[0] - a[0]) / l) * 0.2, y = ((a[1] + b[1]) / 2) * UNIT, h = ground.drawn(x, z, y + 0.3);
  return Math.abs(h - y) < 0.03 && h > terrain.at(x, z) + 0.01;
};
const open = [...sides.values()].filter((e): e is Edge => !!e && limit.inside(e.a[0] * UNIT, e.a[2] * UNIT) && !seam(e));
/** Edges by the place where they begin, and where they end. Ends that nearly touch count as one place. */
const TOUCH = 4, spot = (p: number[], i = 0, j = 0) => `${Math.floor(p[0] / TOUCH) + i} ${Math.floor(p[2] / TOUCH) + j}`, places = { a: new Map<string, Edge[]>(), b: new Map<string, Edge[]>() };
for (const e of open) for (const end of ['a', 'b'] as const) { const k = spot(e[end]), list = places[end].get(k); if (list) list.push(e); else places[end].set(k, [e]); }
const outOf = ({ a, b }: Edge) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
/** The edge that carries on where another one ends, or the one before it, if it does not turn back sharply. */
function beyond(e: Edge, end: 'a' | 'b'): Edge | undefined {
  const p = e[end], start = end === 'b' ? 'a' : 'b', [ox, oz] = outOf(e);
  let best: Edge | undefined, straight = -0.3;
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const o of places[start].get(spot(p, i, j)) ?? []) {
    const q = o[start], [x, z] = outOf(o), turn = ox * x + oz * z;
    if (o !== e && !used.has(o) && turn > straight && Math.hypot(q[0] - p[0], q[2] - p[2]) <= TOUCH && Math.abs(q[1] - p[1]) < 3 * TOUCH) { best = o; straight = turn; }
  }
  return best;
}
const used = new Set<Edge>();

// ---------------------------------------------------------------- what the ground beside them is painted with
/** The painted triangles in every square of this size, top ones first: three corners and a colour each. Only squares near an edge of a road count. */
const SQUARE = 4, paints = new Map<number, number[]>(), square = (i: number, j: number) => (i + 32768) * 65536 + j + 32768;
for (const { a, b } of open) for (let i = Math.floor((Math.min(a[0], b[0]) * UNIT) / SQUARE) - 1; i <= Math.floor((Math.max(a[0], b[0]) * UNIT) / SQUARE) + 1; i++) for (let j = Math.floor((Math.min(a[2], b[2]) * UNIT) / SQUARE) - 1; j <= Math.floor((Math.max(a[2], b[2]) * UNIT) / SQUARE) + 1; j++) paints.set(square(i, j), []);
for (const [ix, iz, { ground: { position: p, color, index } }] of tiles) for (let k = 0; k < index.length; k += 3) {
  const t = [0, 1, 2].flatMap((n) => { const o = index[k + n] * 4; return [p[o] * UNIT + (ix + 0.5) * tileSize, p[o + 2] * UNIT + (iz + 0.5) * tileSize]; }), c = index[k] * 4;
  for (let i = Math.floor(Math.min(t[0], t[2], t[4]) / SQUARE); i <= Math.floor(Math.max(t[0], t[2], t[4]) / SQUARE); i++) for (let j = Math.floor(Math.min(t[1], t[3], t[5]) / SQUARE); j <= Math.floor(Math.max(t[1], t[3], t[5]) / SQUARE); j++) paints.get(square(i, j))?.push(...t, color[c], color[c + 1], color[c + 2]);
}
/** The colour of grass, earth or sand at a point, or null on asphalt and stone: like Ground.soft in the game, but quick. */
function soft(x: number, z: number): number[] | null {
  const list = paints.get(square(Math.floor(x / SQUARE), Math.floor(z / SQUARE))) ?? [];
  for (let i = 0; i < list.length; i += 9) {
    const ax = list[i] - x, az = list[i + 1] - z, bx = list[i + 2] - x, bz = list[i + 3] - z, cx = list[i + 4] - x, cz = list[i + 5] - z, k = ax * bz - bx * az, l = bx * cz - cx * bz, m = cx * az - ax * cz;
    if ((k >= 0 && l >= 0 && m >= 0 && k + l + m > 0) || (k <= 0 && l <= 0 && m <= 0 && k + l + m < 0)) { const c = list.slice(i + 6, i + 9); return isSoft(c[0], c[1], c[2]) ? c : null; }
  }
  return BARE;
}

// ---------------------------------------------------------------- lines of edges
/** out: away from the road. wide: how wide a kerb can be, or 0. step: how far the ground is below. blocked: by a wall or a fence. */
interface Piece { a: Point; b: Point; out: [number, number]; paved: boolean; wide: number; step: number; blocked?: boolean }
const count = { tight: 0, stubs: [] as Point[] };
/** Whether a point is in the middle of a street that goes on from here. */
const across = (x: number, z: number, y: number) => roads.within(x - 8, z - 8, x + 8, z + 8).some((e) => {
  const n = roads.nodes, a = roads.edges[e * 2], b = roads.edges[e * 2 + 1], ux = n[b * 3] - n[a * 3], uz = n[b * 3 + 1] - n[a * 3 + 1], t = Math.max(0, Math.min(1, ((x - n[a * 3]) * ux + (z - n[a * 3 + 1]) * uz) / (ux * ux + uz * uz || 1)));
  return Math.abs(roads.y[a] + (roads.y[b] - roads.y[a]) * t - y) < 1 && Math.hypot(x - n[a * 3] - ux * t, z - n[a * 3 + 1] - uz * t) < (roads.half[e] / 10) * 0.75;
});
/** Café tables and carts, in the same squares. */
const sets = new Map<number, CafeSet[]>();
for (const s of new Cafes(JSON.parse(readFileSync(new URL('cafes.json', folder), 'utf8'))).all) for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const k = square(Math.floor(s.x / SQUARE) + i, Math.floor(s.z / SQUARE) + j), list = sets.get(k); if (list) list.push(s); else sets.set(k, [s]); }
/** Height of the ground at a point if there is nothing on it: no road, no table, no water, and grass or earth. NaN if there is something.
 *  close: right beside an edge, where a strip of asphalt can go on below the ground to hide the seam. */
function bare(x: number, z: number, y: number, close = false): number {
  const h = ground.surface(x, z, y + 0.5), land = terrain.at(x, z);
  return Math.abs(h - land) > 0.03 || (!close && ground.built(x, z, y + 0.5) > land - 0.1) || water.at(x, z) || !soft(x, z) || sets.get(square(Math.floor(x / SQUARE), Math.floor(z / SQUARE)))?.some((s) => gap(s, x, z) < 0.2) || (!close && across(x, z, h)) ? NaN : h;
}
function look(a: Point, b: Point, paved: boolean): Piece {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, out: [number, number] = [-(b[2] - a[2]) / l, (b[0] - a[0]) / l], x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2, y = (a[1] + b[1]) / 2;
  const step = y - ground.surface(x + out[0] * 0.3, z + out[1] * 0.3, y + 0.5), piece: Piece = { a, b, out, paved, wide: 0, step }, places = l > 1 ? [0.5, 0.12, 0.88] : [0.5];
  if (!(step > -0.03 && step < HIGH) || across(x + out[0] * 0.2, z + out[1] * 0.2, y)) return piece;
  for (const wide of WIDE) {
    const fits = [0.1, wide + 0.15].every((r) => places.every((t) => { const h = a[1] + (b[1] - a[1]) * t, d = h - bare(a[0] + (b[0] - a[0]) * t + out[0] * r, a[2] + (b[2] - a[2]) * t + out[1] * r, h, r < 0.2); return d > -0.03 && d < HIGH; }));
    if (!fits) continue;
    // the side of the road is a wall too, and that of another layer of it can be a few centimetres further out
    if ([0.3, -0.05].every((h) => places.every((t) => { const px = a[0] + (b[0] - a[0]) * t, pz = a[2] + (b[2] - a[2]) * t, r = h > 0 ? 0.06 : 0.14; return walls.firstHit(px + out[0] * r, pz + out[1] * r, px + out[0] * (wide + 0.15), pz + out[1] * (wide + 0.15), a[1] + (b[1] - a[1]) * t + h) === 1; }))) return { ...piece, wide };
    piece.blocked = true;
  }
  if (piece.blocked && step > LOW) count.tight += l;
  return piece;
}
const lines: Piece[][] = [];
for (const some of open) {
  if (used.has(some)) continue;
  let first = some;
  for (let e = beyond(some, 'a'), n = 0; e && e !== some && n < 5000; e = beyond(e, 'a'), n++) first = e;
  const line: Piece[] = [];
  for (let e: Edge | undefined = first; e; e = beyond(e, 'b')) {
    used.add(e);
    const { a, b, paved } = e, n = Math.max(1, Math.ceil((Math.hypot(b[0] - a[0], b[2] - a[2]) * UNIT) / PIECE)), at = (k: number) => a.map((v, i) => (v + ((b[i] - v) * k) / n) * UNIT) as Point;
    for (let k = 0; k < n; k++) line.push(look(at(k), at(k + 1), paved));
  }
  lines.push(line);
}

// ---------------------------------------------------------------- where the kerbs go
const long = (l: Piece[]) => l.reduce((s, { a, b }) => s + Math.hypot(b[0] - a[0], b[2] - a[2]), 0), found: Piece[][] = [];
/** Small pieces of road or pavement that stick out, like the beginning of a drive: from where to where they can go along the edge, and how wide they are at most. */
const STUB = [2, 9], MOUTH = 3.5;
for (const line of lines) {
  for (let i = 0; i < line.length; i++) { // a kerb stops on both sides of a stub
    const { a } = line[i];
    let far = 0, last = -1;
    for (let j = i; j < line.length && far < STUB[1]; j++) {
      const { b } = line[j], dx = b[0] - a[0], dz = b[2] - a[2], mouth = Math.hypot(dx, dz);
      far += long([line[j]]);
      if (far < STUB[0] || mouth > Math.min(MOUTH, 0.6 * far) || mouth < 0.3) continue;
      const sticks = Math.max(...line.slice(i, j).map((p) => ((p.b[2] - a[2]) * dx - (p.b[0] - a[0]) * dz) / mouth));
      if (sticks > 0.6) last = j;
    }
    if (last < 0) continue;
    if (line.slice(i, last + 1).some((p) => p.wide)) count.stubs.push(a);
    for (let j = i; j <= last; j++) { line[j].wide = 0; line[j].blocked = true; }
    i = last;
  }
  for (let i = 1; i < line.length; i++) { // a corner, or a sliver
    let j = i; while (j < line.length && !line[j].wide && (!line[j].blocked || long([line[j]]) < 0.3)) j++;
    if (j > i && line[i - 1].wide && line[j]?.wide && long(line.slice(i, j)) < CORNER) for (let k = i; k < j; k++) line[k].wide = Math.min(line[i - 1].wide, line[j].wide);
    i = j;
  }
  let run: Piece[] = [], sure = 0; // sure: how many pieces of the run there are up to the last one with a step
  const end = () => { if (sure) found.push(run.slice(0, sure)); run = []; sure = 0; };
  for (const p of line) {
    if (!p.wide) { end(); continue; }
    if (p.step > LOW) { run.push(p); sure = run.length; } else if (sure) { run.push(p); if (long(run.slice(sure)) > GAP) end(); }
  }
  end();
}

// those that nearly meet become one
const runs: Piece[][] = [], firsts = new Map<string, Piece[][]>(), block = (p: Point, i = 0, j = 0) => `${Math.floor(p[0] / JOIN) + i} ${Math.floor(p[2] / JOIN) + j}`, gone = new Set<Piece[]>();
for (const r of found) { const k = block(r[0].a); firsts.set(k, [...(firsts.get(k) ?? []), r]); }
for (const run of found) {
  if (gone.has(run)) continue;
  for (;;) {
    const { b, out, wide, paved } = run[run.length - 1];
    let next: { r: Piece[]; far: number } | undefined;
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const r of firsts.get(block(b, i, j)) ?? []) {
      const q = r[0], dx = q.a[0] - b[0], dz = q.a[2] - b[2], far = Math.hypot(dx, dz);
      if (gone.has(r) || far > Math.min(JOIN, next?.far ?? JOIN) || Math.abs(q.a[1] - b[1]) > 0.15 || q.out[0] * out[0] + q.out[1] * out[1] < 0.5) continue;
      if (far > 0.1 && (dx * out[1] - dz * out[0] < 0.8 * far || (r === run && long(run) < 2 * JOIN) || Number.isNaN(bare((b[0] + q.a[0]) / 2 + out[0] * 0.45, (b[2] + q.a[2]) / 2 + out[1] * 0.45, b[1])))) continue;
      next = { r, far };
    }
    if (!next || (next.r === run && next.far <= 0.1)) break;
    const [q] = next.r;
    if (next.far > 0.02) run.push({ a: b, b: q.a, out: next.far > 0.1 ? [-(q.a[2] - b[2]) / next.far, (q.a[0] - b[0]) / next.far] : out, paved: paved && q.paved, wide: Math.min(wide, q.wide), step: 0 });
    if (next.r === run) break;
    gone.add(next.r); run.push(...next.r);
  }
}
for (const run of found) if (!gone.has(run) && long(run) >= SHORT) runs.push(run);

// ---------------------------------------------------------------- the stones, and the ground behind them
const extras = new Map<string, Extra>(), made = { kerbs: 0, filled: 0 };
function triangle(corners: [Point, Point, Point], colour: string | number[], light = OUTSIDE) {
  const key = `${Math.floor((corners[0][0] + corners[1][0] + corners[2][0]) / 3 / tileSize)}_${Math.floor((corners[0][2] + corners[1][2] + corners[2][2]) / 3 / tileSize)}`;
  if (!extras.has(key)) extras.set(key, { triangles: [], walls: [], trees: [] });
  extras.get(key)!.triangles.push({ corners, colour, light });
}
const quad = (a: Point, b: Point, c: Point, d: Point, colour: string | number[], light = OUTSIDE) => { triangle([a, b, c], colour, light); triangle([a, c, d], colour, light); };

for (const run of runs) {
  // a point near each end, where the kerb has its full width
  const cut = (p: Piece, t: number): Piece[] => { const m = p.a.map((v, k) => v + (p.b[k] - v) * t) as Point; return [{ ...p, b: m }, { ...p, a: m }]; }, loop = Math.hypot(run[0].a[0] - run[run.length - 1].b[0], run[0].a[2] - run[run.length - 1].b[2]) < 0.05;
  if (!loop) { const a = long([run[0]]), z = long([run[run.length - 1]]); if (z > END * 1.3) run.splice(-1, 1, ...cut(run[run.length - 1], 1 - END / z)); if (a > END * 1.3 && run.length > 1) run.splice(0, 1, ...cut(run[0], END / a)); }
  for (let i = 1; i < run.length; i++) { // very short pieces become part of the one before them, unless there is a corner
    const p = run[i - 1], q = run[i], l = long([p]), m = long([q]);
    if (Math.min(l, m) < 0.35 && p.out[0] * q.out[0] + p.out[1] * q.out[1] > 1 - 0.0006 / Math.min(l, m) ** 2) { const dx = q.b[0] - p.a[0], dz = q.b[2] - p.a[2], k = Math.hypot(dx, dz) || 1; run.splice(i - 1, 2, { ...p, b: q.b, out: [-dz / k, dx / k], wide: Math.min(p.wide, q.wide), paved: l > m ? p.paved : q.paved }); i--; }
  }
  const points = [run[0].a, ...run.map((p) => p.b)], n = points.length;
  const before = (i: number) => run[i ? i - 1 : loop ? n - 2 : 0], after = (i: number) => run[i < n - 1 ? i : loop ? 0 : n - 2];
  /** Away from the road at a point, longer at corners, so that the kerb is equally wide everywhere. */
  const away = points.map((_, i) => { const p = before(i).out, q = after(i).out, k = Math.max(0.6, 1 + p[0] * q[0] + p[1] * q[1]); return [(p[0] + q[0]) / k, (p[1] + q[1]) / k]; });
  const beside = (i: number, r: number, y = 0): Point => [points[i][0] + away[i][0] * r, y, points[i][2] + away[i][1] * r];
  const done = [0]; for (let i = 1; i < n; i++) done.push(done[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]));
  const whole = points.map((_, i) => (loop ? 1 : Math.min(1, Math.min(done[i], done[n - 1] - done[i]) / END)));
  const wide = points.map((_, i) => Math.min(before(i).wide, after(i).wide) * (0.2 + 0.8 * whole[i])), top = points.map(([, y], i) => y + (after(i).paved && before(i).paved ? UP_PAVED : UP) * whole[i]);
  const land = (i: number, r: number) => { const [x, , z] = beside(i, r); return ground.surface(x, z, points[i][1] + 0.3); };
  /** The ground itself, also where something lies on it. */
  const deep = (i: number, r: number) => { const [x, , z] = beside(i, r); return Math.min(land(i, r), terrain.at(x, z)); };
  const foot = points.map((_, i) => Math.min(deep(i, wide[i]), deep(i, wide[i] + 0.1)) - 0.25);
  made.kerbs += done[n - 1];
  // how wide the ground behind the kerb can be at every point, and nothing where it is level with the kerb already
  const width = points.map(([, y], i) => {
    const drop = top[i] - BELOW - land(i, wide[i] + 0.15);
    if (drop < 0.03) return 0;
    for (let w = Math.min(MOST, Math.max(0.45, drop * SLOPE)); w >= LEAST - 0.01; w = w > 0.45 ? Math.max(0.45, w - 0.25) : w - 0.15) {
      const [ex, , ez] = beside(i, wide[i] + w + 0.1), [sx, , sz] = beside(i, 0.06);
      if (![0.5, 0.8, 1].every((k) => { const [x, , z] = beside(i, wide[i] + w * k); return bare(x, z, y) < top[i]; })) continue;
      if (walls.firstHit(sx, sz, ex, ez, y + 0.25, land(i, wide[i] + w) + 0.25) === 1) return w;
    }
    return 0;
  });
  for (let pass = 0; pass < 6; pass++) for (let i = 0; i + 1 < n; i++) {
    const j = i + 1, l = done[j] - done[i];
    if (width[i] && width[j]) { width[i] = Math.min(width[i], width[j] + l * EVEN); width[j] = Math.min(width[j], width[i] + l * EVEN); }
    const p = beside(i, wide[i] + width[i]), q = beside(j, wide[j] + width[j]); // in a tight bend the far side would fold over
    const folds = (q[0] - p[0]) * (points[j][0] - points[i][0]) + (q[2] - p[2]) * (points[j][2] - points[i][2]) < 0.02;
    // and between two points it must not reach a road either
    const clear = (!width[i] && !width[j]) || [0.2, 0.4, 0.6, 0.8].every((t) => [0.6, 1.1].every((k) => { const u = beside(i, wide[i] + width[i] * k), v = beside(j, wide[j] + width[j] * k), y = points[i][1] + (points[j][1] - points[i][1]) * t; return bare(u[0] + (v[0] - u[0]) * t, u[2] + (v[2] - u[2]) * t, y) < y + UP; }));
    if (folds || !clear) for (const k of [i, j]) width[k] = pass < 5 && width[k] > LEAST ? width[k] * 0.6 : 0;
  }
  // where there is no room for a slope, the kerb must not be too high for a car that wants to get back on the road
  for (let i = 0; i + 1 < n; i++) for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const j = i + 1, p = beside(i, wide[i] + 0.3), q = beside(j, wide[j] + 0.3), high = top[i] + (top[j] - top[i]) * t, drop = high - ground.surface(p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t, high + 0.3);
    if (drop > CLIMB && width[i] + (width[j] - width[i]) * t < 0.9 * drop) for (const k of [i, j]) top[k] = Math.max(points[k][1] - 0.06, top[k] - (drop - CLIMB));
  }
  for (let i = 0; i + 1 < n; i++) {
    const j = i + 1;
    quad(beside(i, 0, points[i][1] - 0.06), beside(j, 0, points[j][1] - 0.06), beside(j, 0, top[j]), beside(i, 0, top[i]), SIDE);
    quad(beside(i, 0, top[i]), beside(j, 0, top[j]), beside(j, wide[j], top[j]), beside(i, wide[i], top[i]), STONE);
    quad(beside(i, wide[i], top[i]), beside(j, wide[j], top[j]), beside(j, wide[j], foot[j]), beside(i, wide[i], foot[i]), SIDE);
  }
  if (!loop) for (const i of [0, n - 1]) quad(beside(i, 0, foot[i]), beside(i, wide[i], foot[i]), beside(i, wide[i], top[i]), beside(i, 0, top[i]), SIDE);
  for (let i = 0; i + 1 < n; i++) {
    const j = i + 1;
    if (!width[i] && !width[j]) continue;
    const p = beside(i, wide[i] + width[i]), q = beside(j, wide[j] + width[j]), x = (p[0] + q[0]) / 2, z = (p[2] + q[2]) / 2, colour = soft(x, z);
    if (!colour) continue;
    const high = (k: number) => (width[k] ? top[k] - BELOW : foot[k]), low = (k: number) => deep(k, wide[k] + width[k]) - 0.05;
    quad(beside(i, wide[i], high(i)), beside(j, wide[j], high(j)), [q[0], width[j] ? low(j) : foot[j], q[2]], [p[0], width[i] ? low(i) : foot[i], p[2]], colour, colour === BARE ? EARTH : VERGE);
    made.filled += done[j] - done[i];
  }
}

// ---------------------------------------------------------------- write them into the tiles
const sizes = new Map(manifest.tiles.map((t) => [`${t[0]}_${t[1]}`, t]));
let more = 0;
for (const [key, extra] of extras) {
  const tile = sizes.get(key);
  if (!tile) continue;
  const file = new URL(`${key}.bin`, folder), b = readFileSync(file), out = extend(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, tileSize, tile[0], tile[1], extra);
  writeFileSync(file, out); more += out.length - b.length; tile[2] = out.length;
}
writeFileSync(new URL('manifest.json', folder), JSON.stringify({ ...manifest, kerbs: true }));
console.log(`kerbs along ${(made.kerbs / 1000).toFixed(1)} km of road in ${runs.length} pieces, with ground behind ${(made.filled / 1000).toFixed(1)} km of them; no room along ${(count.tight / 1000).toFixed(1)} km, and a gap at ${count.stubs.length} stubs of road | ${(more / 1e6).toFixed(1)} MB more`);
