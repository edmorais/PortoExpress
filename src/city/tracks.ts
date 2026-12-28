/** Where trams run: the tracks from tools/tram_tracks.py. A run goes from one end of a line to the other. */
export interface RunData {
  name: string; kind: 'metro' | 'old';
  /** The run on which trams go back. */
  after: number;
  /** x, height of the rails, z, height of the wire above them. */
  points: number[];
  /** Points behind a long tunnel that is left out. */
  jumps: number[];
  dark: [number, number][];
  stops: [number, string][];
  /** Stretches where only one tram may be: a number, from and to. */
  shared: [number, number, number][];
}
export interface TrackData { runs: RunData[]; spare: number[][] }
/** A place on a track. dx, dz: which way trams go. */
export interface Rail { x: number; y: number; z: number; wire: number; dx: number; dz: number }

/** Half the width of a tram. */
export const HALF = { metro: 1.325, old: 1.1 };
const CELL = 4, FAR = 99;

export class Run {
  readonly name: string;
  readonly kind: 'metro' | 'old';
  readonly after: number;
  readonly stops: [number, string][];
  readonly shared: [number, number, number][];
  readonly dark: [number, number][];
  readonly jumps: Set<number>;
  readonly points: Float64Array;
  /** Metres from the beginning, at every point. */
  readonly s: Float64Array;

  constructor(d: RunData) {
    ({ name: this.name, kind: this.kind, after: this.after, stops: this.stops, shared: this.shared, dark: this.dark } = d);
    this.jumps = new Set(d.jumps);
    const p = (this.points = new Float64Array(d.points)), n = p.length / 4;
    this.s = new Float64Array(n);
    for (let i = 1; i < n; i++) this.s[i] = this.s[i - 1] + (this.jumps.has(i) ? 0 : Math.hypot(p[i * 4] - p[i * 4 - 4], p[i * 4 + 2] - p[i * 4 - 2]));
  }

  get length() { return this.s[this.s.length - 1]; }

  /** The last point before a place. */
  index(at: number): number {
    let lo = 0, hi = this.s.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.s[m] <= at) lo = m; else hi = m - 1; }
    return lo;
  }

  at(at: number, out: Rail = { x: 0, y: 0, z: 0, wire: 0, dx: 0, dz: 0 }): Rail {
    const i = this.index(at), p = this.points, a = i * 4, long = this.s[i + 1] - this.s[i], t = long > 0 ? Math.max(0, Math.min(1, (at - this.s[i]) / long)) : 0;
    const ex = p[a + 4] - p[a], ez = p[a + 6] - p[a + 2], l = Math.hypot(ex, ez) || 1;
    out.x = p[a] + ex * t; out.y = p[a + 1] + (p[a + 5] - p[a + 1]) * t; out.z = p[a + 2] + ez * t; out.wire = p[a + 3] + (p[a + 7] - p[a + 3]) * t;
    out.dx = ex / l; out.dz = ez / l;
    return out;
  }

  /** Whether a place is in a tunnel. */
  isDark(at: number) { return this.dark.some(([a, b]) => at >= a && at <= b); }
}

export class Tracks {
  readonly runs: Run[];
  /** Tracks without trams: points as x, z. */
  readonly spare: number[][];
  /** Pieces of track above the ground, by square: x, z, x, z, height. */
  private grid = new Map<number, number[]>();

  constructor(d: TrackData) {
    this.runs = d.runs.map((r) => new Run(r));
    this.spare = d.spare;
    for (const r of this.runs) for (let i = 0; i + 1 < r.s.length; i++) {
      const p = r.points, a = i * 4;
      if (!r.jumps.has(i + 1) && !r.isDark((r.s[i] + r.s[i + 1]) / 2)) this.put(p[a], p[a + 2], p[a + 4], p[a + 6], (p[a + 1] + p[a + 5]) / 2);
    }
  }

  private put(x0: number, z0: number, x1: number, z1: number, y: number) {
    for (let i = Math.floor(Math.min(x0, x1) / CELL) - 1; i <= Math.floor(Math.max(x0, x1) / CELL) + 1; i++) for (let j = Math.floor(Math.min(z0, z1) / CELL) - 1; j <= Math.floor(Math.max(z0, z1) / CELL) + 1; j++) {
      const key = i * 8192 + j, known = this.grid.get(key);
      if (known) known.push(x0, z0, x1, z1, y); else this.grid.set(key, [x0, z0, x1, z1, y]);
    }
  }

  /** Metres to the middle of the nearest track at about this height. Those further away than 4 m do not count: 99. */
  distance(x: number, z: number, y?: number): number {
    const l = this.grid.get(Math.floor(x / CELL) * 8192 + Math.floor(z / CELL));
    let best = FAR;
    if (l) for (let i = 0; i < l.length; i += 5) {
      if (y !== undefined && Math.abs(l[i + 4] - y) > 2) continue;
      const ex = l[i + 2] - l[i], ez = l[i + 3] - l[i + 1], t = Math.max(0, Math.min(1, ((x - l[i]) * ex + (z - l[i + 1]) * ez) / (ex * ex + ez * ez || 1)));
      best = Math.min(best, Math.hypot(x - l[i] - ex * t, z - l[i + 1] - ez * t));
    }
    return best;
  }
}
