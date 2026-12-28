/** The line a car follows: from lane to lane, with round corners. It grows at the front and is forgotten at the back. */
import type { Lanes } from './lanes.ts';

/** at: metres along the path. run and lane: the road that begins here. top: highest speed in the bend. */
export interface Corner { x: number; z: number; y: number; at: number; run: number; lane: number; round: number; top: number; junction: number }
export interface Spot { x: number; z: number; y: number }

const SIDEWAYS = 2.6; // comfortable, in m/s²
/** A bus needs lanes this wide. */
const BUS_LANE = 2.6;

export class Path {
  readonly corners: Corner[] = [];
  /** Only for buses: they keep to streets with bus lines, and stop at some of the stops there. Metres along the path. */
  readonly bus: boolean;
  readonly stops: number[] = [];
  private lanes: Lanes;
  private random: () => number;

  /** Starts at a point along a run, in one of its lanes. */
  constructor(lanes: Lanes, random: () => number, run: number, lane: number, bus = false) {
    this.bus = bus;
    this.lanes = lanes;
    this.random = random;
    const n = lanes.roads.nodes, a = lanes.from(run), [dx, dz] = this.direction(run), off = lanes.offset(run, lane);
    this.corners.push({ x: n[a * 3] - dz * off, z: n[a * 3 + 1] + dx * off, y: lanes.roads.y[a], at: 0, run, lane, round: 0, top: 99, junction: lanes.junction[a] });
    this.grow();
  }

  get end() { return this.corners[this.corners.length - 1].at; }

  private direction(run: number): [number, number] {
    const n = this.lanes.roads.nodes, a = this.lanes.from(run) * 3, b = this.lanes.to(run) * 3, x = n[b] - n[a], z = n[b + 1] - n[a + 1], l = Math.hypot(x, z);
    return [x / l, z / l];
  }

  /** Picks the next street. Most people go straight on, and stay on larger roads. */
  private choose(run: number): number {
    const l = this.lanes, [dx, dz] = this.direction(run), options = l.next(run);
    const weights = options.map((d) => {
      const [ex, ez] = this.direction(d), dot = dx * ex + dz * ez;
      return l.busy(d) * (dot > 0.8 ? 4 : dot > -0.3 ? 1 : dot > -0.8 ? 0.15 : 0.002) * (this.bus ? Path.busStreet(l, d) * (dot > 0.3 ? 1 : 0.3) : 1);
    });
    let at = this.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < options.length; i++) { at -= weights[i]; if (at <= 0) return options[i]; }
    return options[options.length - 1];
  }

  /** How well a street suits a bus. */
  static busStreet(l: Lanes, run: number) { return l.roads.buses(run >> 1) && l.wide(run) > BUS_LANE ? 1 : 0.001; }

  /** Adds one more corner. */
  private grow() {
    const l = this.lanes, last = this.corners[this.corners.length - 1], run = last.run, node = l.to(run), n = l.roads.nodes, x = n[node * 3], z = n[node * 3 + 1];
    const next = this.choose(run), [ax, az] = this.direction(run), [bx, bz] = this.direction(next), turn = ax * bz - az * bx, straight = ax * bx + az * bz;
    const o1 = l.offset(run, last.lane), many = l.lanes(next);
    // turn right from the right and left into the left. Otherwise stay in the lane that is straight ahead
    let lane = turn > 0.5 || this.bus ? many - 1 : 0;
    if (Math.abs(turn) <= 0.5 && !this.bus) {
      let least = Infinity;
      for (let k = 0; k < many; k++) {
        const o = l.offset(next, k), d = Math.hypot(-az * o1 + bz * o, ax * o1 - bx * o);
        if (d < least) { least = d; lane = k; }
      }
      // now and then somebody changes lanes
      if (many > 1 && l.length(next) > 30 && this.random() < 0.12) lane = Math.max(0, Math.min(many - 1, lane + (this.random() < 0.5 ? 1 : -1)));
    }
    const o2 = l.offset(next, lane), first = this.corners.length;
    let px = (-az * o1 - bz * o2) / 2, pz = (ax * o1 + bx * o2) / 2;
    if (Math.abs(turn) > 0.25) { // where the two lanes cross
      const t = (o1 * straight - o2) / turn, qx = -az * o1 + ax * t, qz = ax * o1 + az * t, far = Math.hypot(qx, qz), most = 1.6 * Math.max(Math.abs(o1), Math.abs(o2)) + 1;
      const k = Math.min(1, most / Math.max(far, 0.01));
      px = qx * k; pz = qz * k;
    } else if (straight < 0) { px = -az * o1; pz = ax * o1; }
    const y = l.roads.y[node], shift = o2 - o1;
    if (Math.abs(turn) <= 0.25 && straight > 0 && Math.abs(shift) > 0.6) {
      // to another side of the road: before the end of a one-way street, or once the next one has more lanes
      const early = !l.roads.oneWay(next >> 1) && (l.roads.oneWay(run >> 1) || many <= l.lanes(run)), o = early ? o2 : o1, room = early ? Math.hypot(x - az * o1 - last.x, z + ax * o1 - last.z) : l.length(next), d = Math.min(room * 0.8, Math.abs(shift) * 5);
      const node2 = l.to(next), y2 = y + ((l.roads.y[node2] - y) * d) / l.length(next);
      if (early) this.put({ x: x - ax * d - az * o1, z: z - az * d + ax * o1, y: y + ((last.y - y) * d) / Math.max(room, d), run, lane: last.lane, junction: -1 });
      this.put({ x: x - (early ? bz : az) * o, z: z + (early ? bx : ax) * o, y, run: next, lane, junction: l.junction[node] });
      if (!early) this.put({ x: x + bx * d - bz * o2, z: z + bz * d + bx * o2, y: y2, run: next, lane, junction: -1 });
      this.halts(first, next);
      return;
    }
    this.put({ x: x + px, z: z + pz, y, run: next, lane, junction: l.junction[node] });
    this.halts(first, next);
  }

  /** Now and then nobody wants to get on or off. */
  private halts(first: number, run: number) {
    if (!this.bus) return;
    const from = this.corners.find((c, i) => i >= first && c.run === run)!.at;
    for (const s of this.lanes.stops.get(run) ?? []) if (this.random() < 0.85) this.stops.push(from + s);
  }

  private put(c: Omit<Corner, 'at' | 'round' | 'top'>) {
    const last = this.corners[this.corners.length - 1];
    this.corners.push({ ...c, at: last.at + Math.max(0.05, Math.hypot(c.x - last.x, c.z - last.z)), round: 0, top: 99 });
    if (this.corners.length > 2) this.soften(this.corners.length - 2);
  }

  /** Rounds a corner as far as the streets before and after it allow. */
  private soften(i: number) {
    const a = this.corners[i - 1], c = this.corners[i], b = this.corners[i + 1], l1 = c.at - a.at, l2 = b.at - c.at;
    const ux = (c.x - a.x) / l1, uz = (c.z - a.z) / l1, vx = (b.x - c.x) / l2, vz = (b.z - c.z) / l2;
    const turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz), sharp = Math.abs(turn);
    c.round = Math.min(this.bus ? (sharp < 0.6 ? 14 : turn > 0 ? 7 : 9) : sharp < 0.6 ? 9 : turn > 0 ? 3.2 : 5.5, 0.48 * l1, 0.48 * l2);
    c.top = sharp < 0.02 ? 99 : Math.max(2.4, Math.sqrt(((this.bus ? 0.5 : 1) * SIDEWAYS * c.round) / Math.tan(Math.min(1.5, sharp / 2))));
  }

  /** Makes sure that the path is known up to here. */
  reach(at: number) { for (let i = 0; this.end < at && i < 200; i++) this.grow(); }
  /** Forgets what is this far behind. */
  forget(at: number) {
    let n = 0;
    while (n < this.corners.length - 3 && this.corners[n + 1].at < at) n++;
    if (n) this.corners.splice(0, n);
  }

  /** The corner before a place. */
  index(at: number) {
    let i = 0;
    while (i < this.corners.length - 2 && this.corners[i + 1].at <= at) i++;
    return i;
  }

  spot(at: number, out: Spot = { x: 0, z: 0, y: 0 }): Spot {
    const i = this.index(at), c = this.corners, a = c[i], b = c[i + 1], long = b.at - a.at, s = Math.max(0, Math.min(long, at - a.at)), t = s / long;
    out.x = a.x + (b.x - a.x) * t; out.z = a.z + (b.z - a.z) * t; out.y = a.y + (b.y - a.y) * t;
    if (s < a.round && i > 0) this.bend(c[i - 1], a, b, 0.5 + s / a.round / 2, out);
    else if (long - s < b.round && i + 2 < c.length) this.bend(a, b, c[i + 2], 0.5 - (long - s) / b.round / 2, out);
    return out;
  }

  private bend(a: Corner, c: Corner, b: Corner, t: number, out: Spot) {
    const p = c.round / (c.at - a.at), q = c.round / (b.at - c.at), u = (1 - t) * (1 - t), v = 2 * t * (1 - t), w = t * t;
    out.x = u * (c.x + (a.x - c.x) * p) + v * c.x + w * (c.x + (b.x - c.x) * q);
    out.z = u * (c.z + (a.z - c.z) * p) + v * c.z + w * (c.z + (b.z - c.z) * q);
  }
}
