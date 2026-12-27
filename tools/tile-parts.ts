/** Adds shapes, walls and trees to a finished tile of the map. The layout of the file is that of write_tile in tools/export_map.py. */
import { CELL, UNIT, parseTile } from '../src/city/tileFormat.ts';

export type Point = [x: number, y: number, z: number];
/** light: the fourth colour value, such as FENCE. */
export interface Triangle { corners: [Point, Point, Point]; colour: string; light: number }
/** What stops the car: from x0, z0 to x1, z1, and from bottom to top. */
export type Wall = [x0: number, z0: number, x1: number, z1: number, bottom: number, top: number];
export interface Extra { triangles: Triangle[]; walls: Wall[]; trees: [x: number, y: number, z: number, code: number][] }

/** A colour as the graphics card counts it, like linear in tools/export_map.py. */
export const linear = (hex: string) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return Math.round(255 * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); });
const near = (v: number) => Math.max(-32767, Math.min(32767, Math.round(v / UNIT)));

/** The cells within reach of a wall, as x * 65536 + z, slightly generous like cells_touched in tools/export_map.py. */
export function cellsOf([x0, z0, x1, z1]: Wall): Set<number> {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (CELL / 2))), out = new Set<number>();
  for (let k = 0; k <= n; k++) for (const i of [-CELL / 4, CELL / 4]) for (const j of [-CELL / 4, CELL / 4]) {
    out.add((Math.floor((x0 + ((x1 - x0) * k) / n + i) / CELL) + 32768) * 65536 + Math.floor((z0 + ((z1 - z0) * k) / n + j) / CELL) + 32768);
  }
  return out;
}

export function extend(file: ArrayBuffer, tileSize: number, ix: number, iz: number, { triangles, walls, trees }: Extra): Uint8Array {
  const old = parseTile(file, tileSize), head = new Uint8Array(file.slice(0, 112)), u = new Uint32Array(head.buffer), f = new Float32Array(head.buffer);
  const ox = (ix + 0.5) * tileSize, oz = (iz + 0.5) * tileSize, cells = tileSize / CELL;
  const bytes = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  const joined = <T extends Int16Array | Uint8Array>(a: T, b: number[]) => { const c = new (a.constructor as new (n: number) => T)(a.length + b.length); c.set(a); c.set(b, a.length); return c; };

  // shapes: corners that are the same are stored once
  const position: number[] = [], color: number[] = [], index: number[] = [], known = new Map<string, number>(), first = u[7];
  for (const { corners, colour, light } of triangles) for (const [x, y, z] of corners) {
    const p = [near(x - ox), near(y), near(z - oz), 0], c = [...linear(colour), light], id = `${p} ${c}`;
    if (!known.has(id)) { known.set(id, first + known.size); position.push(...p); color.push(...c); }
    index.push(known.get(id)!);
  }
  const points = joined(old.structures.position, position), all = [...old.structures.index, ...index], wide = first + known.size > 65535;
  const lo = [Infinity, Infinity, Infinity], hi = lo.map((v) => -v);
  for (let i = 0; i < points.length; i += 4) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], points[i + k] * UNIT); hi[k] = Math.max(hi[k], points[i + k] * UNIT); }
  if (points.length) { for (let k = 0; k < 3; k++) f[16 + k] = (lo[k] + hi[k]) / 2; f[19] = Math.hypot(...hi.map((v, k) => v - lo[k])) / 2; }

  // walls, and which of them are near each square of the tile
  const lists = Array.from({ length: cells * cells }, (_, c) => [...old.cellItems.subarray(old.cellStart[c], old.cellStart[c + 1])]);
  walls.forEach((w, i) => {
    for (const c of cellsOf(w)) {
      const x = Math.floor(c / 65536) - 32768 - ix * cells, z = (c % 65536) - 32768 - iz * cells;
      if (x >= 0 && x < cells && z >= 0 && z < cells) lists[z * cells + x].push(u[10] + i);
    }
  });
  const start = new Uint32Array(cells * cells + 1), items = Uint16Array.from(lists.flat());
  lists.forEach((l, i) => { start[i + 1] = start[i] + l.length; });
  if (u[10] + walls.length > 65535) throw new Error(`Too many walls in tile ${ix}_${iz}`);

  const sizes = [u[1] * 8, u[1] * 4, Math.ceil(u[1] / 2) * 4, u[27] * 16, u[4] * 8, u[4] * 4]; // buildings and ground stay as they are
  const kept = new Uint8Array(file, 112, sizes.reduce((a, b) => a + b));
  const sorted = (a: ArrayLike<number>, long: boolean) => bytes(long ? Uint32Array.from(a) : Uint16Array.from({ length: Math.ceil(a.length / 2) * 2 }, (_, i) => a[i] ?? 0));
  const parts = [
    kept, bytes(points), bytes(joined(old.structures.color, color)), bytes(old.farGround.position), bytes(old.farGround.color), bytes(old.rim),
    bytes(joined(old.trees, trees.flatMap(([x, y, z, code]) => [near(x - ox), near(y), near(z - oz), code]))),
    bytes(joined(old.walls, walls.flatMap(([a, b, c, d, low, top]) => [near(a - ox), near(b - oz), near(c - ox), near(d - oz), near(low), near(top)]))),
    bytes(start), sorted(old.buildings.index, !!u[3]), sorted(old.ground.index, !!u[6]), sorted(all, wide), sorted(old.farGround.index, !!u[22]), bytes(items), bytes(old.cut),
  ];
  u[7] = first + known.size; u[8] = all.length; u[9] = Number(wide); u[10] += walls.length; u[11] = items.length; u[25] += trees.length;
  const out = new Uint8Array(112 + parts.reduce((n, p) => n + p.length, 0));
  out.set(head);
  let at = 112;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** The same tile with other trees: x, y, z in units from its middle, and the number of each (src/city/treeForms.ts). */
export function replant(file: ArrayBuffer, tileSize: number, trees: number[]): Uint8Array {
  const old = parseTile(file, tileSize), first = old.trees.byteOffset, last = first + old.trees.byteLength, plants = new Uint8Array(Int16Array.from(trees).buffer);
  const out = new Uint8Array(file.byteLength - old.trees.byteLength + plants.length);
  out.set(new Uint8Array(file, 0, first)); out.set(plants, first); out.set(new Uint8Array(file, last), first + plants.length);
  new Uint32Array(out.buffer, 0, 28)[25] = trees.length / 4;
  return out;
}
