/** Adds shapes, walls and trees to a finished tile of the map. The layout of the file is that of write_tile in tools/export_map.py. */
import { CELL, UNIT, parseTile } from '../src/city/tileFormat.ts';

export type Point = [x: number, y: number, z: number];
/** light: the fourth colour value, such as FENCE. fourth: what the points carry besides their place, and colours: one for each of them (see tunnels.ts). */
export interface Triangle { corners: [Point, Point, Point]; colour: string | number[]; light: number; fourth?: [number, number, number]; colours?: number[][] }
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

/** without: where shapes begin in the index of the structures that are left out. */
export function extend(file: ArrayBuffer, tileSize: number, ix: number, iz: number, { triangles, walls, trees }: Extra, without = new Set<number>()): Uint8Array {
  const old = parseTile(file, tileSize), head = new Uint8Array(file.slice(0, 112)), u = new Uint32Array(head.buffer), f = new Float32Array(head.buffer);
  const ox = (ix + 0.5) * tileSize, oz = (iz + 0.5) * tileSize, cells = tileSize / CELL;
  const bytes = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  const joined = <T extends Int16Array | Uint8Array>(a: T, b: number[]) => { const c = new (a.constructor as new (n: number) => T)(a.length + b.length); c.set(a); c.set(b, a.length); return c; };

  // shapes: corners that are the same are stored once
  const position: number[] = [], color: number[] = [], index: number[] = [], known = new Map<string, number>(), first = u[7];
  for (const { corners, colour, light, fourth, colours } of triangles) for (const [k, [x, y, z]] of corners.entries()) {
    const p = [near(x - ox), near(y), near(z - oz), fourth?.[k] ?? 0], c = [...(colours?.[k] ?? (typeof colour === 'string' ? linear(colour) : colour)), light], id = `${p} ${c}`;
    if (!known.has(id)) { known.set(id, first + known.size); position.push(...p); color.push(...c); }
    index.push(known.get(id)!);
  }
  const points = joined(old.structures.position, position), all = [...old.structures.index.filter((_, i) => !without.has(i - (i % 3))), ...index], wide = first + known.size > 65535;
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

/** Something painted on the ground: a convex outline. */
export interface Patch { colour: [r: number, g: number, b: number]; ring: [x: number, z: number][] }

/** The part of a convex outline where side is not negative. */
export function half(ring: [number, number][], side: (p: [number, number]) => number): [number, number][] {
  const out: [number, number][] = [];
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], a = side(p), b = side(q); if (a >= 0) out.push(p); if (a * b < 0) out.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]); });
  return out;
}

/** The rails of trams, from tools/tram_tracks.py. They are painted last of all. */
export const RAILS = ['#55534f', '#8d9094'].map((c) => linear(c).join());
/** What is painted last on the ground, so patches stay below it: the sea, the lines of roads, and rails. From tools/export_map.py. */
export const LINE = linear('#d9d4c8') as Patch['colour'];
const TOP = new Set([linear('#3f7f96').join(), LINE.join(), ...RAILS]);
/** The same tile with more paint on the ground, over what is there except lines and rails. without: convex outlines in which the lines of roads disappear, and larger ones around them in which no scraps of these lines stay. */
export function repaint(file: ArrayBuffer, tileSize: number, ix: number, iz: number, patches: Patch[], terrain: { grid: number; at(x: number, z: number): number }, without: { ring: [number, number][]; around: [number, number][] }[] = []): Uint8Array {
  const old = parseTile(file, tileSize), { position, color, index } = old.ground, ox = (ix + 0.5) * tileSize, oz = (iz + 0.5) * tileSize, { grid } = terrain;
  const points: number[] = [], shades: number[] = [], top: number[] = [], known = new Map<string, number>(), first = position.length / 4;
  const slope = (x: number, z: number, dx: number, dz: number) => Math.max(-127, Math.min(127, Math.round(((terrain.at(x + dx, z + dz) - terrain.at(x - dx, z - dz)) / (2 * grid)) * 200)));
  let lead = 0;
  while (lead < index.length && TOP.has(color.subarray(index[lead] * 4, index[lead] * 4 + 3).join())) lead += 3;
  const stay: number[] = [], pieces: Patch[] = [], name = LINE.join();
  // each edge of an outline, as a line with the inside on its positive side
  const sidesOf = (ring: [number, number][]) => ring.map((p, i) => { const q = ring[(i + 1) % ring.length], o = ring[(i + 2) % ring.length], s = Math.sign((q[0] - p[0]) * (o[1] - p[1]) - (q[1] - p[1]) * (o[0] - p[0])); return (v: [number, number]) => s * ((q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[0] - p[0])); });
  const holes = without.map(({ ring, around }) => { const [xs, zs] = [0, 1].map((k) => around.map((p) => p[k])); return { box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], sides: sidesOf(ring), wide: sidesOf(around) }; });
  for (let i = 0; i < lead; i += 3) {
    const t = [0, 1, 2].map((k) => [position[index[i + k] * 4] * UNIT + ox, position[index[i + k] * 4 + 2] * UNIT + oz] as [number, number]);
    let left = [t];
    if (holes.length && color.subarray(index[i] * 4, index[i] * 4 + 3).join() === name) for (const { box, sides, wide } of holes) {
      if (t.every((p) => p[0] < box[0]) || t.every((p) => p[0] > box[2]) || t.every((p) => p[1] < box[1]) || t.every((p) => p[1] > box[3])) continue;
      left = left.flatMap((piece) => {
        const out: [number, number][][] = [];
        let inside = piece;
        for (const side of sides) { const off = half(inside, (p) => -side(p)); if (off.length > 2) out.push(off); inside = half(inside, side); }
        return (inside.length > 2 ? out : [piece]).filter((o) => !o.every((p) => wide.every((side) => side(p) >= 0)));
      });
    }
    if (left.length === 1 && left[0] === t) stay.push(index[i], index[i + 1], index[i + 2]); else pieces.push(...left.map((ring) => ({ colour: LINE, ring })));
  }
  for (const { colour, ring } of [...pieces, ...patches]) {
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    // cut along the triangles of the ground, so that it lies on them
    for (let i = Math.floor(Math.min(...xs) / grid); i * grid < Math.max(...xs); i++) for (let j = Math.floor(Math.min(...zs) / grid); j * grid < Math.max(...zs); j++) {
      const square = [(p: number[]) => p[0] - i * grid, (p: number[]) => (i + 1) * grid - p[0], (p: number[]) => p[1] - j * grid, (p: number[]) => (j + 1) * grid - p[1]].reduce(half, ring);
      for (const s of [1, -1]) {
        const part = half(square, (p) => s * (p[0] - i * grid - (p[1] - j * grid))), ids = part.map(([x, z]) => {
          const p = [near(x - ox), near(terrain.at(x, z)), near(z - oz), slope(x, z, grid, 0) * 256 + slope(x, z, 0, grid)], id = `${p} ${colour}`;
          if (!known.has(id)) { known.set(id, first + known.size); points.push(...p); shades.push(...colour, 255); }
          return known.get(id)!;
        });
        const at = (id: number) => [points[(id - first) * 4], points[(id - first) * 4 + 2]];
        for (let k = 1; k + 1 < ids.length; k++) {
          const [a, b, c] = [ids[0], ids[k], ids[k + 1]].map(at), turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
          if (turn) top.push(...(turn < 0 ? [ids[0], ids[k], ids[k + 1]] : [ids[0], ids[k + 1], ids[k]])); // facing up
        }
      }
    }
  }
  const all = [...stay, ...top, ...index.subarray(lead)], wide = first + known.size > 65535, bytes = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  const after = position.byteOffset + position.byteLength + color.byteLength, rest = index.byteOffset, next = old.structures.index.byteOffset;
  const parts = [new Uint8Array(file, 0, position.byteOffset), bytes(position), bytes(Int16Array.from(points)), bytes(color), bytes(Uint8Array.from(shades)), new Uint8Array(file, after, rest - after),
    bytes(wide ? Uint32Array.from(all) : Uint16Array.from({ length: Math.ceil(all.length / 2) * 2 }, (_, i) => all[i] ?? 0)), new Uint8Array(file, next)];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  new Uint32Array(out.buffer, 0, 28).set([first + known.size, all.length, Number(wide)], 4);
  return out;
}
