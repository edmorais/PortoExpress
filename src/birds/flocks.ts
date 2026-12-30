/**
 * Pigeons and seagulls around the player. Pigeons sit in small flocks in squares, pedestrian streets and at the side of
 * quiet streets, gulls beside the water. They walk about and peck, fly up when a car or a horn comes too close, go over
 * the roofs and land somewhere else. More gulls circle in the air, most of them by the river and the sea.
 */
import type { Surface } from '../car/physics.ts';
import type { Limit } from '../city/limit.ts';
import type { Roads, Water } from '../city/roads.ts';
import type { WallMap } from '../city/walls.ts';
import { WIDE, type Zones } from '../people/zones.ts';

export type Kind = 'pigeon' | 'gull';
export interface Danger { x: number; y: number; z: number; vx: number; vz: number; horn?: boolean }
export interface World { roads: Roads; walls: WallMap; water: Water; limit: Limit; zones: Zones; surface: Surface; classes: string[] }
interface Spot { x: number; y: number; z: number }

/** Metres around the player: birds on the ground, and in the air. At the edge they grow and shrink over this many metres. */
export const FADE = 14;
/** How fast they fly, and how many metres they are apart in the air. */
const FAST = { pigeon: 10.5, gull: 8.5 }, LOOSE = { pigeon: 1.5, gull: 3.2 };
/** They leave when a car is this many metres and seconds away. Cars of the traffic may come closer: birds in the city know them. */
const WARY = [4.5, 1.15], USED = [1.8, 0.35], HORN = 32;
/** How they climb: metres forwards and up. They come down the same way. */
const CLIMB = [[0, 0], [1.3, 1.8], [4.5, 4.6], [12, 9], [23, 13]];
const QUIET = new Set(['residential', 'unclassified', 'service']);
const TURN = 2 * Math.PI, clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), soft = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k); };

export class Bird implements Spot {
  x = 0; y = 0; z = 0; yaw = 0; pitch = 0; roll = 0;
  /** Metres above the ground, for the shadow below it. */
  high = 0;
  /** 1: the wings lie against the body. The angles of the inner and the outer half of a wing. */
  fold = 1; wing = 0; tip = 0;
  /** 1: the beak is on the ground. */
  peck = 0;
  readonly kind: Kind; readonly look: number; readonly size: number;
  /** Where it sits, seen from the middle of the flock, where it flies, and where it will land. */
  ox = 0; oy = 0; oz = 0; ax = 0; ay = 0; az = 0; gx = 0; gy = 0; gz = 0;
  /** Where it walks to, and seconds until it does something else. */
  tx = 0; tz = 0; wait = 0;
  /** Metres along the path, seconds before it takes off, and how it keeps up with the others. */
  s = 0; late = 0; pace = 1; beat = 0;
  constructor(kind: Kind, look: number, size: number) { this.kind = kind; this.look = look; this.size = size; }
}

/** A line through the air, with a point about every metre. */
class Path {
  readonly p: number[] = [];
  readonly length: number;
  constructor(points: Spot[]) {
    const at = (i: number) => points[clamp(i, 0, points.length - 1)];
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(1, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z)));
      const round = (k: 'x' | 'y' | 'z', t: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      for (let j = i ? 1 : 0; j <= n; j++) this.put(round('x', j / n), round('y', j / n), round('z', j / n));
    }
    this.length = this.p[this.p.length - 1];
  }
  private put(x: number, y: number, z: number) {
    const { p } = this, n = p.length;
    p.push(x, y, z, n ? p[n - 1] + Math.hypot(x - p[n - 4], y - p[n - 3], z - p[n - 2]) : 0);
  }
  at(s: number, out: Spot): Spot {
    const { p } = this;
    let lo = 0, hi = p.length / 4 - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (p[m * 4 + 3] <= s) lo = m; else hi = m - 1; }
    const i = Math.max(0, lo) * 4, t = clamp((s - p[i + 3]) / (p[i + 7] - p[i + 3] || 1));
    out.x = p[i] + (p[i + 4] - p[i]) * t; out.y = p[i + 1] + (p[i + 5] - p[i + 1]) * t; out.z = p[i + 2] + (p[i + 6] - p[i + 2]) * t;
    return out;
  }
}

export class Flock implements Spot {
  x = 0; y = 0; z = 0;
  readonly kind: Kind;
  readonly birds: Bird[] = [];
  path: Path | null = null;
  goal: Spot | null = null;
  /** Whether the path begins in the air. */
  aloft = false;
  constructor(kind: Kind) { this.kind = kind; }
}

/** A gull that circles. */
export interface Glider { bird: Bird; x: number; z: number; y: number; round: number; turn: number; way: 1 | -1; age: number }

export class Birds {
  readonly flocks: Flock[] = [];
  readonly gliders: Glider[] = [];
  /** What there is to hear: wings when a flock flies up, and a pigeon that coos. */
  readonly sounds: { x: number; z: number; what: 'wings' | 'coo'; many: number }[] = [];
  /** How many flocks and how many circling gulls at most, and how far away. */
  most = 6; gulls = 9; reach = 105; sky = 230;
  /** From 0 at night to 1 by day. */
  awake = 1;
  /** For the tests: how often no way over the roofs was found, and how often a bird had to hop over a car. */
  stuck = 0; hops = 0;
  private world: World;
  private random: () => number;
  private spare = { x: 0, y: 0, z: 0 };
  private next = { x: 0, y: 0, z: 0 };
  private shore = { x: Infinity, z: 0, near: 0 };

  constructor(world: World, random: () => number) { this.world = world; this.random = random; }

  /** seen: whether the player can see a place, so that nothing appears there. cars: everybody else who drives. people: who walks. */
  step(dt: number, car: Danger, cars: readonly Danger[], people: readonly { x: number; z: number; vx: number; vz: number }[], seen: (x: number, y: number, z: number) => boolean) {
    if (dt <= 0) return;
    const { flocks, gliders } = this;
    for (let i = flocks.length - 1; i >= 0; i--) {
      const f = flocks[i], away = Math.min(...f.birds.map((b) => Math.hypot(b.x - car.x, b.z - car.z)));
      if (away > (f.path ? this.sky : this.reach) + 4) flocks.splice(i, 1);
    }
    if (flocks.length < this.wanted && this.random() < dt * 3) this.settle(car, seen);
    this.watch(dt, car, cars, people);
    for (const f of flocks) if (f.path) this.fly(f, dt, car); else this.sit(f, dt, people);
    for (const f of flocks) for (const b of f.birds) this.dodge(b, car);
    for (let i = gliders.length - 1; i >= 0; i--) { const g = gliders[i]; if (Math.hypot(g.bird.x - car.x, g.bird.z - car.z) > this.sky + 4) gliders.splice(i, 1); else this.glide(g, dt); }
    if (gliders.length < this.circling(car) && this.random() < dt * 1.5) this.launch(car, false);
  }

  /** Puts birds around a place at once, where nobody has looked yet. */
  fill(car: Danger) {
    this.flocks.length = this.gliders.length = this.sounds.length = 0;
    this.shore.x = Infinity;
    for (let i = 0; i < 60 && this.flocks.length < this.wanted; i++) this.settle(car, () => false, 12);
    for (let i = this.circling(car); i > 0; i--) this.launch(car, true);
  }

  private get wanted() { return Math.round(this.most * this.awake); }

  // -------------------------------------------------------------- places
  /** Whether there is water within so many metres. */
  private wet(x: number, z: number, far: number) {
    for (const r of [far * 0.4, far * 0.7, far]) for (let k = 0; k < 8; k++) if (this.world.water.at(x + Math.cos((k * TURN) / 8) * r, z + Math.sin((k * TURN) / 8) * r)) return true;
    return false;
  }
  private circling(car: Danger) {
    const s = this.shore;
    if (Math.hypot(car.x - s.x, car.z - s.z) > 40) this.shore = { x: car.x, z: car.z, near: this.wet(car.x, car.z, 90) ? 1 : this.wet(car.x, car.z, 260) ? 0.7 : 0.25 };
    return Math.round(this.gulls * this.shore.near * (0.25 + 0.75 * this.awake));
  }

  /** A place on the ground for birds, between least and most metres from the car, preferably ahead of it. */
  private spot(kind: Kind, car: Danger, least: number, most: number): Spot | null {
    const { roads: r, zones, walls, limit, water, surface, classes } = this.world, { random } = this, v = Math.hypot(car.vx, car.vz);
    const a = v > 3 && random() < 0.65 ? Math.atan2(car.vz, car.vx) + (random() - 0.5) * 2 : random() * TURN, d = least + (most - least) * random(), px = car.x + Math.cos(a) * d, pz = car.z + Math.sin(a) * d;
    const paths = [...zones.within(px - 18, pz - 18, px + 18, pz + 18)], streets = r.within(px - 18, pz - 18, px + 18, pz + 18).filter((e) => QUIET.has(classes[r.kinds[e]]) && !r.covered[e] && !r.carPark(e));
    const free = paths.length && (!streets.length || random() < 0.7);
    if (!free && !streets.length) return null;
    const list = free ? paths : streets, e = list[Math.floor(random() * list.length)], p = free ? zones.points : r.nodes, each = free ? 2 : 3, i = (free ? zones.pieces : r.edges)[e * 2] * each, j = (free ? zones.pieces : r.edges)[e * 2 + 1] * each;
    const ex = p[j] - p[i], ez = p[j + 1] - p[i + 1], long = Math.hypot(ex, ez) || 1, t = random(), side = random() < 0.5 ? -1 : 1, off = side * (free ? WIDE[zones.kinds[e]] * 0.8 * random() : random() < 0.25 ? 0 : r.half[e] / 10 - 0.7 + 1.5 * random());
    const mx = p[i] + ex * t, mz = p[i + 1] + ez * t, x = mx - (ez / long) * off, z = mz + (ex / long) * off, ground = surface.surface(mx, mz, r.surface(mx, mz, Infinity) + 0.5), y = surface.surface(x, z, ground + 0.6);
    const away = Math.hypot(x - car.x, z - car.z);
    if (away < least || away > most || limit.passed(x, z) || water.at(x, z) || !walls.has(x, z) || Math.abs(y - ground) > 0.4 || (kind === 'gull' && !this.wet(x, z, 80))) return null;
    if (r.tracks && r.tracks.distance(x, z) < 3) return null;
    if (this.flocks.some((f) => Math.hypot(f.x - x, f.z - z) < 14 || (f.goal && Math.hypot(f.goal.x - x, f.goal.z - z) < 14))) return null;
    // streets with much traffic are no place to sit
    for (const o of r.within(x - 9, z - 9, x + 9, z + 9)) {
      if (r.covered[o] || QUIET.has(classes[r.kinds[o]])) continue;
      const a0 = r.edges[o * 2] * 3, b0 = r.edges[o * 2 + 1] * 3, ux = r.nodes[b0] - r.nodes[a0], uz = r.nodes[b0 + 1] - r.nodes[a0 + 1], k = clamp(((x - r.nodes[a0]) * ux + (z - r.nodes[a0 + 1]) * uz) / (ux * ux + uz * uz || 1));
      if (Math.hypot(x - r.nodes[a0] - ux * k, z - r.nodes[a0 + 1] - uz * k) < r.half[o] / 10 + 1.2) return null;
    }
    return walls.firstHit(mx, mz, x, z, y + 0.4) === 1 ? { x, y, z } : null;
  }

  /** Where the birds of a flock sit around its middle, or null where one does not find room. */
  private seat(c: Spot, i: number): [number, number, number] | null {
    const { surface, walls, water } = this.world;
    for (let k = 1; k > 0.2; k -= 0.35) {
      const a = i * 2.4 + this.random() * 0.8, d = (0.3 + 0.5 * Math.sqrt(i)) * k + 0.15 * this.random(), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, y = surface.surface(x, z, c.y + 0.5);
      if (Math.abs(y - c.y) < 0.35 && !water.at(x, z) && walls.firstHit(c.x, c.z, x, z, c.y + 0.25) === 1) return [x - c.x, y - c.y, z - c.z];
    }
    return null;
  }

  private settle(car: Danger, seen: (x: number, y: number, z: number) => boolean, least = 34) {
    const { random } = this, kind: Kind = this.circling(car) > this.gulls / 2 && random() < 0.45 ? 'gull' : 'pigeon';
    let c: Spot | null = null;
    for (let tries = kind === 'gull' ? 5 : 1; tries && !c; tries--) c = this.spot(kind, car, least, this.reach - 6); // there are not many places beside the water
    if (!c || (Math.hypot(c.x - car.x, c.z - car.z) < this.reach - FADE && seen(c.x, c.y, c.z))) return;
    const f = Object.assign(new Flock(kind), c);
    for (let i = 0, n = kind === 'pigeon' ? 3 + Math.floor(random() * 8) : 1 + Math.floor(random() * 4); i < n; i++) {
      const at = this.seat(c, i);
      if (!at) continue;
      const b = this.hatch(kind);
      [b.ox, b.oy, b.oz] = at; b.tx = b.ox; b.tz = b.oz;
      b.x = c.x + b.ox; b.y = c.y + b.oy; b.z = c.z + b.oz;
      f.birds.push(b);
    }
    if (f.birds.length) this.flocks.push(f);
  }
  private hatch(kind: Kind, large = 1) {
    const b = new Bird(kind, Math.floor(this.random() * 1000), large * (0.92 + 0.16 * this.random()));
    b.yaw = this.random() * TURN; b.wait = this.random() * 3; b.beat = this.random() * TURN;
    return b;
  }

  // -------------------------------------------------------------- on the ground
  private watch(dt: number, car: Danger, cars: readonly Danger[], people: readonly { x: number; z: number; vx: number; vz: number }[]) {
    const close = (f: Flock, c: Danger, [room, seconds]: number[]) => {
      const dx = f.x - c.x, dz = f.z - c.z, d = Math.hypot(dx, dz), v = Math.hypot(c.vx, c.vz), wide = 0.5 * Math.sqrt(f.birds.length);
      if (Math.abs(f.y - c.y) > 4 || d > 60) return false;
      // a car that goes past only counts for as far as it is to its side
      const ahead = v > 1 ? (dx * c.vx + dz * c.vz) / v : 0, aside = v > 1 ? Math.abs(dx * c.vz - dz * c.vx) / v : d;
      return d < (v > 0.6 ? room : 1.6) + wide || (ahead > 0 && ahead < room + wide + v * seconds && aside < room * 0.7 + wide + 0.12 * ahead);
    };
    for (const f of this.flocks) {
      if (f.path) continue;
      const from = close(f, car, WARY) || (car.horn && Math.hypot(f.x - car.x, f.z - car.z) < HORN) ? car : cars.find((c) => close(f, c, USED)) ?? people.find((p) => Math.hypot(p.vx, p.vz) > 2.4 && Math.hypot(p.x - f.x, p.z - f.z) < 2.5);
      if (from) this.scare(f, from, car);
      else if (f.kind === 'pigeon' && this.random() < dt * 0.05 && Math.hypot(f.x - car.x, f.z - car.z) < 22) this.sounds.push({ x: f.x, z: f.z, what: 'coo', many: 1 });
      else if (this.random() < dt * 0.004) this.scare(f, null, car); // for no reason at all
    }
  }

  private sit(f: Flock, dt: number, people: readonly { x: number; z: number }[]) {
    const { random } = this, shy = people.filter((p) => Math.hypot(p.x - f.x, p.z - f.z) < 3.5);
    for (const b of f.birds) {
      let fast = b.kind === 'pigeon' ? 0.45 : 0.32;
      for (const p of shy) { // out of the way of somebody's feet
        const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz) || 1;
        if (d < 1.1) { b.tx = b.ox + (dx / d) * 0.8; b.tz = b.oz + (dz / d) * 0.8; fast = 1.3; }
      }
      b.wait -= dt;
      const dx = b.tx - b.ox, dz = b.tz - b.oz, d = Math.hypot(dx, dz), walks = d > 0.05;
      if (walks) {
        const go = Math.min(1, (fast * dt) / d), nx = b.ox + dx * go, nz = b.oz + dz * go, y = this.world.surface.surface(f.x + nx, f.z + nz, f.y + 0.5);
        if (Math.abs(y - f.y - b.oy) > 0.12 || (fast > 1 && this.world.walls.firstHit(b.x, b.z, f.x + b.tx, f.z + b.tz, b.y + 0.25) < 1)) { b.tx = b.ox; b.tz = b.oz; } else { b.ox = nx; b.oz = nz; b.oy = y - f.y; }
        b.yaw += turned(Math.atan2(-dx, -dz) - b.yaw) * (1 - Math.exp(-dt * 7));
        b.beat += dt * 17 * (fast / 0.45);
      }
      if (b.wait < 0) {
        b.wait = 0.4 + random() * 2.6;
        const a = random() * TURN, x = Math.cos(a) * (0.4 + 0.45 * Math.sqrt(f.birds.length)) * random(), z = Math.sin(a) * (0.4 + 0.45 * Math.sqrt(f.birds.length)) * random();
        if (random() < 0.45 && this.world.walls.firstHit(b.x, b.z, f.x + x, f.z + z, b.y + 0.25) === 1) { b.tx = x; b.tz = z; }
      }
      // pecks while it stands, two or three times in a row
      const want = !walks && b.kind === 'pigeon' && b.wait > 0.3 && b.wait < 1.9 ? Math.max(0, Math.sin(b.wait * 9)) : 0;
      b.peck += (want - b.peck) * (1 - Math.exp(-dt * 18));
      b.x = f.x + b.ox; b.y = f.y + b.oy; b.z = f.z + b.oz;
      b.fold += (1 - b.fold) * (1 - Math.exp(-dt * 9)); b.pitch *= Math.exp(-dt * 8); b.roll *= Math.exp(-dt * 8); b.high = 0;
      b.wing *= Math.exp(-dt * 8); b.tip *= Math.exp(-dt * 8);
    }
  }

  // -------------------------------------------------------------- in the air
  /** The top of the walls around a place, or the ground where there are none. */
  private roof(x: number, z: number, y: number) { let top = y; this.world.walls.near(x, z, 7, (_a, _b, _c, _d, _e, t) => { if (t > top && t < y + 90) top = t; }); return top; }
  private clear(p: number[]) {
    for (let i = 0; i + 4 < p.length; i += 4) if (this.world.walls.firstHit(p[i], p[i + 2], p[i + 4], p[i + 6], p[i + 1], p[i + 5]) < 1) return false;
    return true;
  }

  /** The way up from a place, or down to it when it is read backwards. wish: how much a direction suits, from its angle. */
  private climb(c: Spot, wish: (a: number) => number): Spot[] | null {
    const turn = this.random() * TURN, ways = Array.from({ length: 12 }, (_, i) => turn + (i * TURN) / 12).map((a) => ({ a, w: wish(a) })).sort((p, q) => q.w - p.w);
    for (const steep of [1, 0.55, 0.25]) for (const { a } of ways) {
      const points = CLIMB.map(([far, up]) => ({ x: c.x + Math.cos(a) * far * steep, y: c.y + up + 0.02, z: c.z + Math.sin(a) * far * steep }));
      if (points.every((p) => this.roof(p.x, p.z, c.y) < p.y + 40) && this.clear(new Path(points).p)) return points;
    }
    return null;
  }

  /** A flock flies up. from: what it is afraid of. */
  private scare(f: Flock, from: { x: number; z: number; vx: number; vz: number } | null, car: Danger) {
    const v = from ? Math.hypot(from.vx, from.vz) : 0, dx = from ? (v > 1 ? from.vx / v : (f.x - from.x) / (Math.hypot(f.x - from.x, f.z - from.z) || 1)) : 0, dz = from ? (v > 1 ? from.vz / v : (f.z - from.z) / (Math.hypot(f.x - from.x, f.z - from.z) || 1)) : 0;
    const side = from ? Math.sign((f.x - from.x) * -dz + (f.z - from.z) * dx) || 1 : 1;
    // away from it, and to the side that they are on
    const up = this.climb(f, (a) => (from ? 0.6 * (Math.cos(a) * dx + Math.sin(a) * dz) + 0.9 * side * (Math.cos(a) * -dz + Math.sin(a) * dx) : 0) + 0.4 * this.random());
    if (!up) { this.stuck++; if (!from) return; }
    this.route(f, up ?? CLIMB.map(([, h]) => ({ x: f.x, y: f.y + h, z: f.z })), car);
    f.aloft = false;
    for (const b of f.birds) { b.s = 0; b.late = this.random() * (from ? 0.22 : 0.7); }
    const many = f.birds.length;
    if (Math.hypot(f.x - car.x, f.z - car.z) < 70) this.sounds.push({ x: f.x, z: f.z, what: 'wings', many });
  }

  /** Plans the flight of a flock that has got to the last of these points: over the roofs to a new place, or away from the player. */
  private route(f: Flock, start: Spot[], car: Danger) {
    const { random } = this, e = start[start.length - 1];
    let goal: Spot | null = null, down: Spot[] | null = null;
    for (let k = 0; k < 9 && !down; k++) {
      goal = this.spot(f.kind, car, 38, this.reach - 8);
      if (goal && Math.hypot(goal.x - f.x, goal.z - f.z) > 25) down = this.climb(goal, (a) => random() + 0.7 * Math.cos(a - Math.atan2(e.z - goal!.z, e.x - goal!.x)));
    }
    if (!down) goal = null;
    const out = Math.atan2(e.z - car.z, e.x - car.x) + (random() - 0.5), far = 60 + 50 * random(), to = down ? down[down.length - 1] : { x: e.x + Math.cos(out) * far, y: e.y, z: e.z + Math.sin(out) * far };
    const lx = to.x - e.x, lz = to.z - e.z, long = Math.hypot(lx, lz) || 1, bow = (random() < 0.5 ? -1 : 1) * Math.min(20, 0.3 * long + 6), mid = [0.33, 0.67].map((t) => ({ x: e.x + lx * t - (lz / long) * bow, y: 0, z: e.z + lz * t + (lx / long) * bow }));
    let high = Math.max(e.y, to.y);
    const line = [e, ...mid, to];
    for (let i = 0; i + 1 < line.length; i++) for (let t = 0; t <= 1; t += 0.1) { const x = line[i].x + (line[i + 1].x - line[i].x) * t, z = line[i].z + (line[i + 1].z - line[i].z) * t; high = Math.max(high, this.roof(x, z, this.world.roads.surface(x, z, Infinity)) + 3.5); }
    high += 3 * random();
    for (const m of mid) m.y = high;
    const all = [...start.slice(0, -1), { ...e, y: Math.max(e.y, high - 2) }, ...mid, ...(down ? [{ ...to, y: Math.max(to.y, high - 2) }, ...down.slice(0, -1).reverse()] : [{ ...to, y: high }])];
    f.path = new Path(all); f.goal = goal;
    if (!this.clear(f.path.p)) this.stuck++;
    f.birds.forEach((b, i) => {
      const a = random() * TURN, d = LOOSE[f.kind] * (0.3 + 0.9 * Math.sqrt(random()));
      if (!f.aloft) { b.ax = Math.cos(a) * d; b.az = Math.sin(a) * d; b.ay = (random() - 0.3) * d * 0.8; b.pace = 0.93 + 0.14 * random(); }
      [b.gx, b.gy, b.gz] = (goal && this.seat(goal, i)) || [0.25 * Math.cos(a), 0, 0.25 * Math.sin(a)];
    });
  }

  private fly(f: Flock, dt: number, car: Danger) {
    const path = f.path!, fast = FAST[f.kind];
    let least = Infinity, first = 0, landed = 0;
    for (const b of f.birds) { least = Math.min(least, b.s); first = Math.max(first, b.s); }
    const left = path.length - first, seconds = left / fast;
    // somebody drives to where they want to land, or they have got to the end without a place: on through the air
    const blocked = f.goal && left > 16 && left < 55 && Math.hypot(f.goal.x - car.x - car.vx * seconds, f.goal.z - car.z - car.vz * seconds) < 9;
    if (blocked || (!f.goal && left < 14)) {
      const start: Spot[] = [];
      for (let s = least; s < first; s += 6) start.push(path.at(s, { x: 0, y: 0, z: 0 }));
      for (const s of [first, first + 5, first + 10]) start.push(path.at(s, { x: 0, y: 0, z: 0 }));
      f.aloft = true;
      Object.assign(f, start[start.length - 1]);
      this.route(f, start, car);
      for (const b of f.birds) b.s -= least;
      return;
    }
    for (const b of f.birds) {
      if (b.late > 0 && !f.aloft) { b.late -= dt; continue; }
      const rest = path.length - b.s, v = Math.min(fast * b.pace, f.aloft ? 99 : 4.2 + 1.1 * b.s, f.goal ? 1.3 + 0.75 * rest : 99);
      b.s = Math.min(path.length, b.s + v * dt);
      const p = path.at(b.s, this.spare), q = path.at(Math.min(path.length, b.s + 1.5), this.next), out = f.aloft ? 1 : soft(b.s / 9), end = f.goal ? 1 - soft((path.length - b.s) / 11) : 0;
      const mixed = (on: number, air: number, to: number) => { const h = on + (air - on) * out; return h + (to - h) * end; };
      const x = p.x + mixed(b.ox, b.ax, b.gx), y = p.y + mixed(b.oy, b.ay, b.gy), z = p.z + mixed(b.oz, b.az, b.gz), hx = q.x - p.x, hz = q.z - p.z, flat = Math.hypot(hx, hz), climbs = (q.y - p.y) / (Math.hypot(flat, q.y - p.y) || 1);
      const yaw = flat > 0.05 ? turned(Math.atan2(-hx, -hz) - b.yaw) * (1 - Math.exp(-dt * 9)) : 0;
      b.x = x; b.y = y; b.z = z; b.yaw += yaw; b.high = Math.min(b.s, f.goal ? rest : 99) * 0.9;
      b.roll += (clamp((yaw / dt) * 0.35, -0.7, 0.7) - b.roll) * (1 - Math.exp(-dt * 5));
      b.pitch += (clamp(climbs, -0.35, 0.75) * 0.8 + 0.5 * end - b.pitch) * (1 - Math.exp(-dt * 7));
      b.fold += ((rest < 0.35 && f.goal ? 1 : 0) - b.fold) * (1 - Math.exp(-dt * 22)); b.peck = 0;
      this.flap(b, dt, climbs > -0.25 || end > 0.4 ? 1 : 0.25);
      if (rest < 0.03) landed++;
    }
    if (landed === f.birds.length && f.goal) {
      Object.assign(f, f.goal);
      for (const b of f.birds) { b.ox = b.tx = b.gx; b.oy = b.gy; b.oz = b.tz = b.gz; b.wait = 0.5 + this.random(); }
      f.path = f.goal = null;
    }
  }

  private flap(b: Bird, dt: number, much: number) {
    const gull = b.kind === 'gull';
    b.beat += dt * TURN * (gull ? 2.7 : 6.4);
    const wide = (gull ? 0.62 : 0.95) * much, rest = gull ? 0.12 : 0.3 * (1 - much), k = 1 - Math.exp(-dt * 40);
    b.wing += (rest + wide * Math.sin(b.beat) - b.wing) * k; b.tip += ((gull ? -0.16 : 0) + wide * 0.8 * Math.sin(b.beat - 1) - b.tip) * k;
  }

  /** A gull circles, mostly with still wings. */
  private glide(g: Glider, dt: number) {
    const b = g.bird, fast = 7.5;
    g.age += dt; g.turn += (g.way * fast * dt) / g.round;
    g.x += Math.sin(g.age * 0.05 + b.look) * dt * 1.2; g.z += Math.cos(g.age * 0.043 + b.look) * dt * 1.2;
    b.x = g.x + Math.cos(g.turn) * g.round; b.z = g.z + Math.sin(g.turn) * g.round; b.y = g.y + 1.6 * Math.sin(g.age * 0.31 + b.look);
    b.yaw = Math.atan2(Math.sin(g.turn) * g.way, -Math.cos(g.turn) * g.way); b.roll = -g.way * 0.36; b.pitch = 0.04; b.fold = 0; b.high = 99;
    this.flap(b, dt, Math.sin(g.age * 0.5 + b.look * 1.7) > 0.45 ? 0.75 : 0.06);
  }
  private launch(car: Danger, near: boolean) {
    const { random } = this, a = random() * TURN, d = near ? 25 + 150 * random() : this.sky - 20 - 25 * random(), x = car.x + Math.cos(a) * d, z = car.z + Math.sin(a) * d, round = 11 + 17 * random();
    if (this.shore.near < 1 && this.shore.near > 0.5 && !this.wet(x, z, 90) && random() < 0.7) return;
    let top = this.world.water.at(x, z) ? 0 : this.world.roads.surface(x, z, Infinity);
    for (let k = 0; k < 16; k++) for (const r of [0.4, 1, 1.35]) { const px = x + Math.cos((k * TURN) / 16) * round * r, pz = z + Math.sin((k * TURN) / 16) * round * r; top = Math.max(top, this.roof(px, pz, this.world.roads.surface(px, pz, Infinity))); }
    this.circle(x, top + 5 + 13 * random(), z, round);
  }
  /** Adds a gull that circles around a place. In the air they are a little larger than real ones: from a street they would be mere dots. */
  circle(x: number, y: number, z: number, round: number) {
    const { random } = this, g: Glider = { bird: this.hatch('gull', 1.35), x, z, y, round, turn: random() * TURN, way: random() < 0.5 ? -1 : 1, age: random() * 60 };
    this.glide(g, 1e-3);
    this.gliders.push(g);
  }

  /** The last way out: a bird that a car would touch is above it. */
  private dodge(b: Bird, car: Danger & { yaw?: number }) {
    const dx = b.x - car.x, dz = b.z - car.z;
    if (dx * dx + dz * dz > 9 || b.y > car.y + 1.7 || b.y < car.y - 1.5) return;
    const s = Math.sin(car.yaw ?? 0), c = Math.cos(car.yaw ?? 0), side = Math.abs(dx * c - dz * s), ahead = Math.abs(dx * s + dz * c);
    if (side > 1.1 || ahead > 2.5) return;
    b.y = car.y + 1.75; this.hops++;
  }
}

/** The same angle between -180° and 180°. */
const turned = (a: number) => a - Math.round(a / TURN) * TURN;
