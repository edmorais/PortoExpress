/**
 * A tile is 500 m wide, and with the car inside it most of it lies behind the camera. So the triangles of every tile are
 * sorted into squares, and each frame only the squares in view go to the graphics card. On weak ones, the number of
 * triangles is what costs most. The shadows have a list of their own, because the sun sees a much smaller area.
 */
import type { BufferGeometry, Matrix4 } from 'three';

type Group = BufferGeometry['groups'][number];
/** Triangles in a row in the index that use the same material. fine: details that only show nearby. */
export interface Part { count: number; material: number; fine?: boolean }

const ACROSS = 4;
/** The squares in an order where the next one is always a neighbour, so squares in view follow each other in the index. */
const CURVE = [0, 1, 14, 15, 3, 2, 13, 12, 4, 7, 8, 11, 5, 6, 9, 10];
/** Fewer index values than this between two pieces in view are drawn too, which is quicker than drawing twice. */
const GAP = 900;

/** The sides of what a camera sees: left, right, bottom and top. Each one is a direction inwards and a distance. */
export function sidesOf(view: Matrix4, out: Float64Array) {
  const e = view.elements;
  for (let i = 0; i < 4; i++) {
    const row = i >> 1, sign = i & 1 ? -1 : 1;
    for (let k = 0; k < 4; k++) out[i * 4 + k] = e[k * 4 + 3] + sign * e[k * 4 + row];
  }
  return out;
}

export class Pieces {
  private starts: number[] = [];
  private counts: number[] = [];
  private materials: number[] = [];
  private fine: boolean[] = [];
  /** Lowest and highest x, y and z of every piece, in metres. */
  private boxes: Float32Array;
  private geometry: BufferGeometry;
  private view: Group[] = [];
  private shade: Group[] = [];
  private spare: Group[] = [];

  /**
   * Sorts the triangles. unit: metres per step of the positions, x and z: the middle of the tile. layered: triangles of
   * different colours lie on top of each other and must stay in the order they have.
   */
  constructor(geometry: BufferGeometry, positions: Int16Array, index: Uint16Array | Uint32Array, parts: Part[], tileSize: number, unit: number, x: number, z: number, layered?: Uint8Array) {
    this.geometry = geometry;
    const cell = tileSize / unit / ACROSS, half = ACROSS / 2, boxes: number[] = [], old = index.slice();
    const colours = layered && new Uint32Array(layered.buffer, layered.byteOffset, layered.byteLength / 4);
    const square = new Uint8Array(index.length / 3), next = new Uint32Array(ACROSS * ACROSS);
    let from = 0;
    const sort = (end: number, part: Part) => {
      next.fill(0);
      const box = new Float32Array(ACROSS * ACROSS * 6);
      for (let i = 0; i < box.length; i += 6) { box[i] = box[i + 1] = box[i + 2] = Infinity; box[i + 3] = box[i + 4] = box[i + 5] = -Infinity; }
      for (let i = from; i < end; i += 3) {
        const a = old[i] * 4, b = old[i + 1] * 4, c = old[i + 2] * 4;
        const cx = Math.floor((positions[a] + positions[b] + positions[c]) / 3 / cell) + half, cz = Math.floor((positions[a + 2] + positions[b + 2] + positions[c + 2]) / 3 / cell) + half;
        const s = CURVE[Math.max(0, Math.min(ACROSS - 1, cz)) * ACROSS + Math.max(0, Math.min(ACROSS - 1, cx))], o = s * 6;
        square[i / 3] = s;
        next[s] += 3;
        for (const p of [a, b, c]) for (let k = 0; k < 3; k++) {
          const v = positions[p + k];
          if (v < box[o + k]) box[o + k] = v;
          if (v > box[o + 3 + k]) box[o + 3 + k] = v;
        }
      }
      let at = from;
      for (let s = 0; s < next.length; s++) {
        const n = next[s];
        next[s] = at;
        if (!n) continue;
        this.starts.push(at); this.counts.push(n); this.materials.push(part.material); this.fine.push(!!part.fine);
        for (let k = 0; k < 6; k++) boxes.push(box[s * 6 + k] * unit + (k % 3 === 0 ? x : k % 3 === 2 ? z : 0));
        at += n;
      }
      for (let i = from; i < end; i += 3) {
        const to = next[square[i / 3]];
        next[square[i / 3]] += 3;
        index[to] = old[i]; index[to + 1] = old[i + 1]; index[to + 2] = old[i + 2];
      }
      from = end;
    };
    for (const part of parts) {
      const end = from + part.count;
      if (colours) {
        for (let i = from + 3, c = colours[old[from]]; i < end; i += 3) if (colours[old[i]] !== c) { c = colours[old[i]]; sort(i, part); }
      }
      if (end > from) sort(end, part);
    }
    this.boxes = new Float32Array(boxes);
  }

  get length() { return this.starts.length; }

  /** Picks the pieces inside the sides of a view, not further away than reach from a point. */
  private pick(out: Group[], sides: Float64Array, x: number, z: number, reach: number, details: boolean) {
    this.spare.push(...out);
    out.length = 0;
    const b = this.boxes;
    let last: Group | undefined;
    for (let i = 0, o = 0; i < this.starts.length; i++, o += 6) {
      if (this.fine[i] && !details) continue;
      let seen = Math.hypot(Math.max(0, b[o] - x, x - b[o + 3]), Math.max(0, b[o + 2] - z, z - b[o + 5])) < reach;
      for (let s = 0; seen && s < 16; s += 4) {
        const nx = sides[s], ny = sides[s + 1], nz = sides[s + 2];
        seen = nx * b[nx > 0 ? o + 3 : o] + ny * b[ny > 0 ? o + 4 : o + 1] + nz * b[nz > 0 ? o + 5 : o + 2] + sides[s + 3] > 0;
      }
      if (!seen) continue;
      const start = this.starts[i], count = this.counts[i], material = this.materials[i];
      if (last && last.materialIndex === material && start - last.start - last.count < GAP) last.count = start + count - last.start;
      else {
        last = this.spare.pop() ?? { start: 0, count: 0, materialIndex: 0 };
        last.start = start; last.count = count; last.materialIndex = material;
        out.push(last);
      }
    }
  }

  see(sides: Float64Array, x: number, z: number, reach: number, details: boolean) {
    this.pick(this.view, sides, x, z, reach, details);
    this.geometry.groups = this.view;
  }
  castShadows(sides: Float64Array, details: boolean) {
    this.pick(this.shade, sides, 0, 0, Infinity, details);
    this.geometry.groups = this.shade;
  }
  /** After the shadows: back to what the camera sees. */
  back() { this.geometry.groups = this.view; }
}
