/**
 * Runs in `npm run map` after the ground is mended: looks at the finished map the way the game does, and closes what is still open.
 *  - A barrier or a railing wherever a car could drop off a road, a quay or the edge of a cutting (drops.ts).
 *  - A wall or a fence around open lots in streets of houses, with a few bushes and trees behind it (lots.ts).
 *  - At the very end, the trees (planting.ts).
 * It looks at the drops again until there is nothing left to close. Running it on the same map once more changes nothing.
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Drop } from './drops.ts';
import type { Lot } from './lots.ts';
import { cellsOf, extend, type Extra, type Point, type Triangle } from './tile-parts.ts';
import { CELL, FENCE } from '../src/city/tileFormat.ts';

const PARTS = 6, ROUNDS = 8, [,, what, part] = process.argv;
if (what) { // one part of the search, in a process of its own
  const found = what === 'drops' ? await import('./drops.ts').then(({ drops }) => drops(Number(part), PARTS)) : what === 'banks' ? await import('./drops.ts').then(({ banks }) => banks(Number(part), PARTS)) : (await import('./lots.ts')).lots(Number(part), PARTS);
  process.stdout.write(JSON.stringify(found), () => process.exit());
  await new Promise(() => {});
}

const search = async <T>(kind: string) => (await Promise.all(Array.from({ length: PARTS }, (_, i) => new Promise<T[]>((done, fail) => {
  const p = spawn(process.execPath, [fileURLToPath(import.meta.url), kind, String(i)], { stdio: ['ignore', 'pipe', 'inherit'] }), out: Buffer[] = [];
  p.stdout.on('data', (d) => out.push(d));
  p.on('close', (code) => (code ? fail(new Error(`${kind} ${i} ended with ${code}`)) : done(JSON.parse(Buffer.concat(out).toString()))));
})))).flat();
// the new walls look like houses, so the lots are only looked for once; the drops again and again, because the end of one barrier can open the next corner.
// Steep banks beside a road come second: by then many of them are behind a wall or a railing
const again = !!JSON.parse(readFileSync(new URL('../public/city/manifest.json', import.meta.url), 'utf8')).closed;
const [edges, steep, land] = await Promise.all([search<Drop>('drops'), again ? search<Drop>('banks') : [], again ? [] : search<Lot>('lots')]);
edges.push(...steep);
const { ground, manifest, roads, terrain, walls, water } = await import('../tests/city.ts'), { bare } = await import('./lots.ts'), { DEEP, offRoads } = await import('./drops.ts');

const SOLID = 255, CONCRETE = '#b5aea2', IRON = '#46554f', CAP = '#e3dccd', GATE = '#3f5a4c';
const PLASTER = ['#cfc6b4', '#d9cfba', '#c7b9a0', '#bcb4a6', '#e2d6bd', '#d3c0a6'];
const BARRIER = { high: 0.85, thick: 0.3, deck: 1 }, RAIL = 1.05;
/** A road needs this much room on both sides of its middle. A drop there that is too short for a car to fall down stays as it is. */
const LANE = 1.5, CAR = 1.4;
/** How much higher the ground right beside a point is, if a car could get onto the barrier from there. */
const step = ([x, y, z]: Point) => { const up = Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => ground.surface(x + 0.9 * Math.cos((k * Math.PI) / 4), z + 0.9 * Math.sin((k * Math.PI) / 4), y + 0.6))) - y; return up > 0.25 ? up : 0; };
/** Barriers with less than this between them become one. */
const GAP = 3;
const ROUND = 0, BUSH = 3;

const { tileSize } = manifest, extras = new Map<string, Extra>(), tileOf = (x: number, z: number) => `${Math.floor(x / tileSize)}_${Math.floor(z / tileSize)}`;
const extra = (key: string) => { if (!extras.has(key)) extras.set(key, { triangles: [], walls: [], trees: [] }); return extras.get(key)!; };
const length = (l: number[][]) => l.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - l[i][0], p[p.length - 1] - l[i][l[i].length - 1]), 0);
function triangle(corners: Triangle['corners'], colour: string, light: number) {
  extra(tileOf((corners[0][0] + corners[1][0] + corners[2][0]) / 3, (corners[0][2] + corners[1][2] + corners[2][2]) / 3)).triangles.push({ corners, colour, light });
}
function quad(a: Point, b: Point, c: Point, d: Point, colour: string, light = SOLID) { triangle([a, b, c], colour, light); triangle([a, c, d], colour, light); }
function wall(x0: number, z0: number, x1: number, z1: number, bottom: number, top: number) {
  const cells = tileSize / CELL;
  for (const key of new Set([...cellsOf([x0, z0, x1, z1, 0, 0])].map((c) => `${Math.floor((Math.floor(c / 65536) - 32768) / cells)}_${Math.floor(((c % 65536) - 32768) / cells)}`))) extra(key).walls.push([x0, z0, x1, z1, bottom, top]);
}
/** The same number between 0 and 1 for the same place every time. */
const chance = (x: number, z: number, n = 0) => { const v = Math.sin(Math.round(x) * 12.9898 + Math.round(z) * 78.233 + n * 37.719) * 43758.5453; return v - Math.floor(v); };

/** A line of points moved to its side. side: 1 to the left when looking along it. Corners stay sharp, but not very long. */
function beside(line: Point[], off: number): [number, number][] {
  const normal = line.slice(1).map((p, i) => { const dx = p[0] - line[i][0], dz = p[2] - line[i][2], l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l]; });
  return line.map((p, i) => {
    const a = normal[Math.max(0, i - 1)], b = normal[Math.min(normal.length - 1, i)], k = Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] + ((a[0] + b[0]) / k) * off, p[2] + ((a[1] + b[1]) / k) * off];
  });
}

/** Something solid along a line: from inner to outer beside it, from low to top at every point. */
function block(line: Point[], inner: number, outer: number, low: (i: number) => number, high: number, colour: string, cap: string, more = line.map(() => 0)) {
  const a = beside(line, inner), b = beside(line, outer), mid = beside(line, (inner + outer) / 2), at = (p: [number, number], y: number): Point => [p[0], y, p[1]];
  for (let i = 0; i + 1 < line.length; i++) {
    const t0 = line[i][1] + high + more[i], t1 = line[i + 1][1] + high + more[i + 1];
    quad(at(a[i], line[i][1] - 0.3), at(a[i + 1], line[i + 1][1] - 0.3), at(a[i + 1], t1), at(a[i], t0), colour);
    quad(at(a[i], t0), at(a[i + 1], t1), at(b[i + 1], t1), at(b[i], t0), cap);
    quad(at(b[i], t0), at(b[i + 1], t1), at(b[i + 1], low(i + 1)), at(b[i], low(i)), colour);
    quad(at(a[i], low(i)), at(a[i + 1], low(i + 1)), at(b[i + 1], low(i + 1)), at(b[i], low(i)), colour);
    wall(...mid[i], ...mid[i + 1], Math.min(line[i][1], line[i + 1][1]) - 0.3, Math.max(t0, t1));
  }
  for (const i of [0, line.length - 1]) quad(at(a[i], low(i)), at(b[i], low(i)), at(b[i], line[i][1] + high + more[i]), at(a[i], line[i][1] + high + more[i]), colour);
}
/** Upright bars with a rail on top, from bottom to high above every point. */
function railing(line: Point[], off: number, bottom: number, high: number, colour: string, solid = true) {
  const m = beside(line, off), a = beside(line, off - 0.03), b = beside(line, off + 0.03), at = (p: [number, number], i: number, h: number): Point => [p[0], line[i][1] + h, p[1]];
  for (let i = 0; i + 1 < line.length; i++) {
    quad(at(m[i], i, bottom), at(m[i + 1], i + 1, bottom), at(m[i + 1], i + 1, high - 0.08), at(m[i], i, high - 0.08), colour, FENCE);
    for (const s of [a, b]) quad(at(s[i], i, high - 0.08), at(s[i + 1], i + 1, high - 0.08), at(s[i + 1], i + 1, high), at(s[i], i, high), colour);
    quad(at(a[i], i, high), at(a[i + 1], i + 1, high), at(b[i + 1], i + 1, high), at(b[i], i, high), colour);
    if (solid) wall(...m[i], ...m[i + 1], Math.min(line[i][1], line[i + 1][1]) - 0.3, Math.max(line[i][1], line[i + 1][1]) + high);
  }
}
function pillar(x: number, y: number, z: number, along: [number, number], high: number, colour: string) {
  const line: Point[] = [[x - along[0] * 0.2, y, z - along[1] * 0.2], [x + along[0] * 0.2, y, z + along[1] * 0.2]];
  block(line, -0.2, 0.2, (i) => line[i][1] - 0.4, high, colour, CAP);
}
/** Leaves out the points that hardly change a line. */
function straight(line: Point[], most = 8): Point[] {
  const out = [line[0]];
  for (let i = 1, from = 0; i < line.length; i++) {
    const a = line[from], b = line[Math.min(i + 1, line.length - 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const fits = line.slice(from + 1, i + 1).every((p) => { const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[2] - a[2]) * (b[2] - a[2])) / l ** 2; return Math.hypot(p[0] - a[0] - (b[0] - a[0]) * t, p[2] - a[2] - (b[2] - a[2]) * t) < 0.04 && Math.abs(p[1] - a[1] - (b[1] - a[1]) * t) < 0.05; });
    if (i === line.length - 1 || !fits || l > most) { out.push(line[i]); from = i; }
  }
  return out;
}

// barriers and railings: first join the edges that meet
const report: Record<string, number> = { 'left on roads': 0, barriers: 0, railings: 0, plates: 0, walls: 0, fences: 0, gates: 0, lots: 0, bushes: 0, trees: 0 };
/** Metres from the middle of the nearest road at about the same height. */
const toRoad = (x: number, y: number, z: number, edge = 0) => Math.min(99, ...roads.within(x - 12, z - 12, x + 12, z + 12).map((e) => {
  const n = roads.nodes, a = roads.edges[e * 2], b = roads.edges[e * 2 + 1], ux = n[b * 3] - n[a * 3], uz = n[b * 3 + 1] - n[a * 3 + 1], t = Math.max(0, Math.min(1, ((x - n[a * 3]) * ux + (z - n[a * 3 + 1]) * uz) / (ux * ux + uz * uz || 1)));
  return Math.abs(roads.y[a] + (roads.y[b] - roads.y[a]) * t - y) > 1.2 ? 99 : Math.hypot(x - n[a * 3] - ux * t, z - n[a * 3 + 1] - uz * t) - (roads.half[e] / 10) * edge;
}));
const spot = (p: number[]) => `${Math.round(p[0] / 0.06)} ${Math.round(p[2] / 0.06)} ${Math.round(p[1] / 0.3)}`;
const onRoad = ({ a, b }: Drop) => toRoad((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2) < LANE;
for (const d of edges) {
  if ((d.b[2] - d.a[2]) * d.out[0] - (d.b[0] - d.a[0]) * d.out[1] < 0) [d.a, d.b] = [d.b, d.a]; // down is on the left of all of them
}
const starts = new Map<string, Drop[]>(), ends = new Set<string>(), used = new Set<Drop>();
const nextTo = (p: number[]) => { const c = p.map((v, k) => Math.round(v / (k === 1 ? 0.3 : 0.06))), out: string[] = []; for (const i of [0, -1, 1]) for (const j of [0, -1, 1]) for (const k of [0, -1, 1]) out.push(`${c[0] + i} ${c[2] + j} ${c[1] + k}`); return out; };
const open = edges.filter((d) => !d.crack);
for (const d of open) { const k = spot(d.a); if (!starts.has(k)) starts.set(k, []); starts.get(k)!.push(d); for (const e of nextTo(d.b)) ends.add(e); }
const chains: { line: Point[]; drops: Drop[] }[] = [];
for (const d of [...open].sort((a, b) => Number(ends.has(spot(a.a))) - Number(ends.has(spot(b.a))))) { // those without one before them come first
  if (used.has(d)) continue;
  const chain = [d];
  used.add(d);
  for (let last = d; ;) {
    const next = nextTo(last.b).flatMap((k) => starts.get(k) ?? []).find((n) => !used.has(n) && n.wet === d.wet && n.onGround === d.onGround && n.out[0] * last.out[0] + n.out[1] * last.out[1] > -0.2);
    if (!next) break;
    used.add(next); chain.push(next); last = next;
  }
  chains.push({ line: [chain[0].a, ...chain.map((d) => d.b)] as Point[], drops: chain });
}
// and those with a small gap between them, where the edge has a step or a kink
for (const c of chains) for (let i = 0; i < chains.length; i++) {
  const o = chains[i], p = c.line[c.line.length - 1], q = o.line[0], last = c.drops[c.drops.length - 1], first = o.drops[0], dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz);
  if (o === c || !o.line.length || !c.line.length || Math.abs(dx) > GAP || Math.abs(dz) > GAP || l > GAP || Math.abs(q[1] - p[1]) > 0.5 || o.drops[0].wet !== last.wet) continue;
  if (last.out[0] * first.out[0] + last.out[1] * first.out[1] < 0.3 || (l > 0.3 && dx * -last.out[1] + dz * last.out[0] < 0.5 * l) || toRoad((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2) < LANE) continue;
  c.line.push(...o.line); c.drops.push(...o.drops);
  chains.splice(i, 1);
  i = -1;
}
for (const { line: all, drops: chain } of chains) {
  const line = straight(all.filter((p, i) => !i || Math.hypot(p[0] - all[i - 1][0], p[2] - all[i - 1][2]) > 0.05)), low = Math.min(...chain.map((d) => d.low));
  if (length(line) < 0.4) continue;
  if (length(line) < CAR && chain.some(onRoad)) { report['left on roads'] += length(line); continue; }
  const near = chain.filter((d) => toRoad(d.a[0], d.a[1], d.a[2], 1) < 0.9).length > chain.length / 2;
  // iron railings along the river, concrete on bridges and wherever there is no water
  if (chain[0].wet && (!near || Math.abs(terrain.at(line[0][0] - chain[0].out[0], line[0][2] - chain[0].out[1]) - line[0][1]) < 1)) { railing(line, -0.25, -0.1, RAIL, IRON); report.railings += length(line); }
  else {
    const [inner, outer] = chain[0].onGround || chain[0].wet ? [-BARRIER.thick - 0.05, -0.05] : [0, BARRIER.thick];
    block(line, inner, outer, (i) => Math.max(low - 0.3, line[i][1] - BARRIER.deck), BARRIER.high, CONCRETE, CONCRETE, line.map(step));
    report.barriers += length(line);
  }
}

// cracks between two surfaces: a plate from one to the other, a hair below them
for (const { a, b, out: [ox, oz], crack, colour } of edges) {
  if (!crack) continue;
  const far = (p: number[]): Point => { const x = p[0] + ox * (crack + 0.2), z = p[2] + oz * (crack + 0.2), y = ground.surface(x, z, p[1] + 0.5); return [x, (Math.abs(y - p[1]) < DEEP ? y : p[1]) - 0.02, z]; };
  const near = (p: number[]): Point => [p[0] - ox * 0.1, p[1] - 0.02, p[2] - oz * 0.1];
  quad(near(a), near(b), far(b), far(a), colour || CONCRETE);
  report.plates += length([a, b]);
}

// walls and fences around open lots
for (const { points, out, depth } of land) {
  let line = points.map(([x, z]): Point => [x, terrain.at(x, z), z]);
  const [mx,, mz] = line[line.length >> 1], long = length(line), empty = depth > 22, luck = chance(mx, mz), colour = PLASTER[Math.floor(chance(mx, mz, 1) * PLASTER.length)];
  if ((line[1][2] - line[0][2]) * out[0] - (line[1][0] - line[0][0]) * out[1] < 0) line = line.reverse();
  report.lots++;
  const solid = empty ? luck < 0.8 : luck < 0.3, high = solid ? 1.7 + 0.4 * chance(mx, mz, 2) : 1.5;
  const put = (l: Point[]) => {
    if (l.length < 2) return;
    l = straight(l);
    if (solid) { block(l, -0.11, 0.11, (i) => l[i][1] - 0.4, high, colour, CAP); report.walls += length(l); }
    else { block(l, -0.13, 0.13, (i) => l[i][1] - 0.4, 0.55, colour, CAP); railing(l, 0, 0.5, high, GATE); report.fences += length(l); }
  };
  // long ones have a gate, somewhere in the middle
  const done = [0]; for (let i = 1; i < line.length; i++) done.push(done[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][2] - line[i - 1][2]));
  const at = long * (0.3 + 0.4 * chance(mx, mz, 3)), a = done.findIndex((d) => d >= at - 1.6), b = done.findIndex((d) => d >= at + 1.6);
  if (long > 11 && a > 1 && b > a && b < line.length - 2) {
    const [p, q] = [line[a], line[b]], l = Math.hypot(q[0] - p[0], q[2] - p[2]), along: [number, number] = [(q[0] - p[0]) / l, (q[2] - p[2]) / l];
    put(line.slice(0, a + 1)); put(line.slice(b));
    for (const [x, y, z] of [p, q]) pillar(x, y, z, along, high + 0.25, colour);
    railing([p, q], 0, 0.05, high, GATE);
    report.gates++;
  } else put(line);
  // something grows behind it
  if (!empty) continue;
  for (let s = 2; s < long - 1; s += 8) for (let d = 2.5; d < Math.min(20, depth - 3); d += 8) {
    const i = Math.min(line.length - 2, Math.max(0, done.findIndex((v) => v > s) - 1)), r = (k: number) => chance(line[i][0] + d * 7, line[i][2] + s * 3, k), away = d + r(4) * 5, x = line[i][0] + out[0] * away + out[1] * r(5) * 5, z = line[i][2] + out[1] * away - out[0] * r(5) * 5, y = terrain.at(x, z);
    if (r(6) < 0.3 || ![[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]].every(([dx, dz]) => bare(x + dx, z + dz)) || !offRoads(x, z, -1, 1.5) || water.at(x, z) || walls.firstHit(line[i][0], line[i][2], x, z, y + 1) < 1) continue;
    if (Math.abs(ground.surface(x, z, y + 3) - y) > 0.4 || [[2, 0], [0, 2]].some(([dx, dz]) => walls.firstHit(x - dx, z - dz, x + dx, z + dz, y + 1) < 1)) continue;
    const kind = r(7) < 0.72 ? BUSH : ROUND, size = kind === BUSH ? 0.2 + 0.5 * r(8) : 0.1 + 0.4 * r(8);
    extra(tileOf(x, z)).trees.push([x, y - 0.1, z, kind + 4 * Math.floor(size * 15.99) + 64 * Math.floor(r(9) * 16)]);
    report[kind === BUSH ? 'bushes' : 'trees']++;
  }
}

const folder = new URL('../public/city/', import.meta.url), sizes = new Map(manifest.tiles.map((t) => [`${t[0]}_${t[1]}`, t]));
let added = 0;
for (const [key, more] of extras) {
  const tile = sizes.get(key);
  if (!tile) continue; // open sea
  const file = new URL(`${key}.bin`, folder), old = readFileSync(file), out = extend(old.buffer.slice(old.byteOffset, old.byteOffset + old.byteLength) as ArrayBuffer, tileSize, tile[0], tile[1], more);
  writeFileSync(file, out);
  added += out.length - tile[2]; tile[2] = out.length;
}
writeFileSync(new URL('manifest.json', folder), JSON.stringify({ ...manifest, closed: true }));
console.log('closed what was open, in metres:', Object.entries(report).map(([k, v]) => `${k} ${Math.round(v)}`).join(', '), `| ${(added / 1e6).toFixed(1)} MB more`);
const round = Number(process.env.FINISH_ROUND ?? 1), closed = report.barriers + report.railings + report.plates;
const next = !again || (round < ROUNDS && closed > 1) ? import.meta.url : (manifest as { planted?: boolean }).planted ? '' : new URL('planting.ts', import.meta.url);
if (next) spawn(process.execPath, [fileURLToPath(next)], { stdio: 'inherit', env: { ...process.env, FINISH_ROUND: String(round + 1) } }).on('close', (code) => { process.exitCode = code ?? 1; });
