/**
 * Builds the shape of a car or van from flat pieces, so that every one of them has a clear tone in the cartoon light.
 *
 * The sides are drawn in side view and then bent around the car (`side`). Everything between them follows a line from the front
 * bumper over the roof to the back bumper (`rows`). The car faces -z, and stands on y = 0.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, Matrix4, ShapeUtils, Vector2 } from 'three';

/** roof: painted like the rest, but this is where a paint has its pattern. */
export type Part = 'paint' | 'roof' | 'trim' | 'bumper' | 'glass' | 'glint' | 'metal' | 'lamp' | 'amber' | 'tail' | 'reverse' | 'plate' | 'card' | 'tape';
export type P2 = [number, number];
export type P3 = [number, number, number];

/** From the front bumper to the back one: z and height at the sides, how far the middle bulges out (z and height), and how
 *  far this part stands out to the side. */
export type Row = [number, number, number, number, number];
/** What each piece between two rows is made of, from the middle to the side. The numbers are shares of half the width. */
export type Zone = [number, Part];
export interface Form {
  /** Half the width at every height, and how much narrower it gets towards both ends. Straight lines in between. */
  width: P2[]; taper: P2[];
  rows: Row[];
}
export const ALL = (p: Part): Zone[] => [[1, p]];

export function between(line: P2[], v: number) {
  let i = 1;
  while (i < line.length - 1 && line[i][0] < v) i++;
  const [a, p] = line[i - 1], [b, q] = line[i];
  return p + ((q - p) * (v - a)) / (b - a);
}
/** How the bulge goes down from the middle to the sides. */
const BULGE: P2[] = [[0, 1], [0.5, 0.8], [0.86, 0.34], [1, 0]];
const KNOTS = BULGE.map((b) => b[0]);

/** Cuts a triangle wherever a line of a list goes through it. */
function cut(tris: P2[][], axis: 0 | 1, lines: number[]) {
  for (const v of lines) {
    tris = tris.flatMap((t) => {
      const under = t.filter((p) => p[axis] < v - 1e-6), over = t.filter((p) => p[axis] > v + 1e-6);
      if (!under.length || !over.length) return [t];
      const out: P2[][] = [];
      for (const above of [false, true]) {
        const poly: P2[] = [];
        for (let i = 0; i < 3; i++) {
          const p = t[i], q = t[(i + 1) % 3], a = p[axis] - v, b = q[axis] - v;
          if (above ? a >= -1e-6 : a <= 1e-6) poly.push(p);
          if ((a < -1e-6 && b > 1e-6) || (a > 1e-6 && b < -1e-6)) { const k = a / (a - b); poly.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
        }
        for (let i = 1; i < poly.length - 1; i++) out.push([poly[0], poly[i], poly[i + 1]]);
      }
      return out;
    });
  }
  return tris;
}
const area = ([a, b, c]: P2[]) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
export function fill(outline: P2[], holes: P2[][] = []) {
  const all = [outline, ...holes].flat(), v = (l: P2[]) => l.map((p) => new Vector2(...p));
  return ShapeUtils.triangulateShape(v(outline), holes.map(v)).map((t) => t.map((i) => all[i])).filter((t) => area(t) > 1e-7);
}

/** The signs on number plates, as lines from x, y to x, y. A sign reaches from -0.5 to 0.5 both ways. */
const TOP = [-0.5, 0.5, 0.5, 0.5], MIDDLE = [-0.5, 0, 0.5, 0], BOTTOM = [-0.5, -0.5, 0.5, -0.5], LEFT = [-0.5, -0.5, -0.5, 0.5], RIGHT = [0.5, -0.5, 0.5, 0.5];
const LEFT_UP = [-0.5, 0, -0.5, 0.5], LEFT_DOWN = [-0.5, -0.5, -0.5, 0], RIGHT_UP = [0.5, 0, 0.5, 0.5], RIGHT_DOWN = [0.5, -0.5, 0.5, 0];
const SIGNS: Record<string, number[][]> = {
  '-': [[-0.35, 0, 0.35, 0]], P: [LEFT, TOP, MIDDLE, RIGHT_UP], R: [LEFT, TOP, MIDDLE, RIGHT_UP, [0, 0, 0.5, -0.5]], T: [TOP, [0, -0.5, 0, 0.5]],
  0: [LEFT, TOP, BOTTOM, RIGHT], 1: [[0.1, -0.5, 0.1, 0.5], [-0.35, 0.25, 0.1, 0.5]], 2: [TOP, RIGHT_UP, MIDDLE, LEFT_DOWN, BOTTOM], 3: [TOP, RIGHT, MIDDLE, BOTTOM],
  4: [LEFT_UP, MIDDLE, RIGHT], 5: [TOP, LEFT_UP, MIDDLE, RIGHT_DOWN, BOTTOM],
};

export class Shell {
  readonly parts = new Map<Part, number[]>();
  readonly form: Form;

  constructor(form: Form = { width: [[0, 1], [1, 1]], taper: [[0, 0], [1, 0]], rows: [] }) { this.form = form; }

  half(z: number, y: number) { return between(this.form.width, y) - between(this.form.taper, z); }
  /** Where the way from one place on the sides to another crosses a line at which they bend: shares of the way, with 0 and 1. */
  private bends(a: P2, b: P2) {
    const at = [0, 1];
    for (const [k, lines] of [[0, this.form.taper], [1, this.form.width]] as const) for (const [v] of lines) { const t = (v - a[k]) / (b[k] - a[k]); if (t > 1e-4 && t < 1 - 1e-4) at.push(t); }
    return at.sort((p, q) => p - q);
  }

  /** A triangle that faces the way of `out`. */
  tri(part: Part, a: P3, b: P3, c: P3, out: P3) {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    if (!this.parts.has(part)) this.parts.set(part, []);
    this.parts.get(part)!.push(...a, ...(n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0 ? [...b, ...c] : [...c, ...b]));
  }
  quad(part: Part, a: P3, b: P3, c: P3, d: P3, out: P3) { this.tri(part, a, b, c, out); this.tri(part, a, c, d, out); }

  /** A piece of both sides, drawn in side view. out: how far it stands out. */
  side(part: Part, outline: P2[], out = 0, holes: P2[][] = [], only?: number) {
    const tris = cut(cut(fill(outline, holes), 0, this.form.taper.map((t) => t[0])), 1, this.form.width.map((w) => w[0]));
    for (const s of only ? [only] : [-1, 1]) for (const t of tris) this.tri(part, ...(t.map(([z, y]) => [s * (this.half(z, y) + out), y, z]) as [P3, P3, P3]), [s, 0, 0]);
  }
  /** A narrow line on the sides, from point to point. */
  line(part: Part, points: P2[], wide: number, out: number, only?: number) {
    for (const [i, [z1, y1]] of points.entries()) {
      if (!i) continue;
      const [z0, y0] = points[i - 1], l = Math.hypot(z1 - z0, y1 - y0), dz = ((z1 - z0) / l) * wide / 2, dy = ((y1 - y0) / l) * wide / 2;
      this.side(part, [[z0 - dz - dy, y0 - dy + dz], [z1 + dz - dy, y1 + dy + dz], [z1 + dz + dy, y1 + dy - dz], [z0 - dz + dy, y0 - dy - dz]], out, [], only);
    }
  }
  /** The edge of a piece of the sides, from how far one end stands out to the other. to: 'in' ends at 0.42 m from the middle.
   *  mid: faces this place, or away from it. */
  rim(part: Part, points: P2[], from: number, to: number | 'in', mid: P2, away = false) {
    const all = points.flatMap((b, i): P2[] => { const a = points[i - 1]; return a ? this.bends(a, b).slice(1).map((t): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) : [b]; });
    for (const s of [-1, 1]) for (const [i, q] of all.entries()) {
      if (!i) continue;
      const p = all[i - 1], x = (r: P2, o: number | 'in') => s * (o === 'in' ? 0.42 : this.half(...r) + o), k = away ? -1 : 1;
      this.quad(part, [x(p, from), p[1], p[0]], [x(q, from), q[1], q[0]], [x(q, to), q[1], q[0]], [x(p, to), p[1], p[0]], [0, k * (mid[1] - (p[1] + q[1]) / 2), k * (mid[0] - (p[0] + q[0]) / 2)]);
    }
  }

  /** A place between row i and the next one. f: -1 to 1 across the car, t: 0 to 1 along it. */
  at(i: number, f: number, t: number, lift = 0): P3 {
    const { rows } = this.form, [a, b] = [rows[i], rows[i + 1]], [z, y, dz, dy, out] = a.map((v, k) => v + (b[k] - v) * t), c = between(BULGE, Math.abs(f));
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [f * (this.half(z, y) + out), y + dy * c + (lift * (b[0] - a[0])) / l, z + dz * c - (lift * (b[1] - a[1])) / l];
  }
  private outside(i: number): P3 { const { rows } = this.form, [a, b] = [rows[i], rows[i + 1]]; return [0, b[0] - a[0], a[1] - b[1]]; }
  /** Where the way from row i to the next one crosses a place at which the sides bend. */
  private folds(i: number) { const { rows } = this.form, [[z0, y0], [z1, y1]] = [rows[i], rows[i + 1]]; return this.bends([z0, y0], [z1, y1]); }
  /** Everything between the two sides. */
  across(zones: Record<number, Zone[]>) {
    for (let i = 0; i < this.form.rows.length - 1; i++) {
      const list = zones[i] ?? ALL('paint'), steps = [...new Set([...KNOTS, ...list.map((z) => z[0])])].sort((p, q) => p - q), t = this.folds(i);
      for (let k = 1; k < steps.length; k++) for (let j = 1; j < t.length; j++) for (const s of [-1, 1]) {
        const part = list.find((z) => z[0] >= steps[k] - 1e-6)![1], p = (f: number, v: number) => this.at(i, s * f, v);
        this.quad(part, p(steps[k - 1], t[j - 1]), p(steps[k], t[j - 1]), p(steps[k], t[j]), p(steps[k - 1], t[j]), this.outside(i));
      }
    }
  }
  /** A flat piece that lies on the part between row i and the next one. outline: [across, along], see at(). */
  patch(part: Part, i: number, outline: P2[], lift = 0.004) {
    const tris = cut(cut(fill(outline), 0, KNOTS.flatMap((k) => [-k, k])), 1, this.folds(i));
    for (const t of tris) this.tri(part, ...(t.map(([f, v]) => this.at(i, f, v, lift)) as [P3, P3, P3]), this.outside(i));
  }

  add(part: Part, g: BufferGeometry, m?: Matrix4) {
    const flat = g.index ? g.toNonIndexed() : g;
    if (m) flat.applyMatrix4(m);
    if (!this.parts.has(part)) this.parts.set(part, []);
    this.parts.get(part)!.push(...flat.getAttribute('position').array);
  }
  /** tilt: leans back by this angle. */
  box(part: Part, w: number, h: number, l: number, x: number, y: number, z: number, tilt = 0) {
    this.add(part, new BoxGeometry(w, h, l), new Matrix4().makeRotationX(tilt).setPosition(x, y, z));
  }

  /** What the number plate says. y, z: where its middle is. way: 1 to be read from behind, -1 from the front. */
  letters(text: string, y: number, z: number, way: number) {
    const w = 0.031, h = 0.068, t = 0.0115;
    for (const [i, sign] of [...text].entries()) for (const [x0, y0, x1, y1] of SIGNS[sign]) {
      const x = 0.055 * (i - (text.length - 1) / 2) + (w * (x0 + x1)) / 2, dx = way * w * (x1 - x0), dy = h * (y1 - y0);
      this.add('trim', new BoxGeometry(Math.hypot(dx, dy) + t, t, 0.006), new Matrix4().makeRotationZ(Math.atan2(dy, dx)).setPosition(way * x, y + (h * (y0 + y1)) / 2, z));
    }
  }

  geometry(part: Part) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.parts.get(part) ?? []), 3));
    g.computeVertexNormals();
    return g;
  }
}
