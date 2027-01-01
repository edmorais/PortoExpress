/**
 * Other drivers. Only the streets around the player have any: cars appear out of sight and disappear when they are far
 * away. They follow a path of lanes, keep their distance, slow down for bends, take turns where streets meet, and stop for
 * people at crossings.
 */
import type { Car, Surface } from '../car/physics.ts';
import { TUNING } from '../car/physics.ts';
import { across, type Crossing, type Crossings } from '../city/crossings.ts';
import { BUS, KINDS, PAINTS } from './kinds.ts';
import type { Lanes } from './lanes.ts';
import { Path, type Spot } from './path.ts';
import type { Part, Tram } from './trams.ts';

/** One in so many cars is a bus, where there are streets with bus lines. */
const BUSES = 14;
/** Buses pull away more gently, and stand at a stop for this many seconds at least and at most. */
const GENTLE = 1.25, HALT = [5, 11];

/** Anything a car can run into. */
export interface Body { x: number; y: number; z: number; yaw: number; vx: number; vz: number; long: number; wide: number }

/** Somebody on foot at a crossing. stripes: the crossings they want to use. goal: where they are going. steps: they are on their way over. */
export interface Walker extends Body { readonly stripes: readonly Crossing[] | undefined; readonly goal: { x: number; z: number }; readonly steps: boolean }
/** A crossing on the path of a car: where it begins and ends, and how far to the right of the middle of the street the car drives over it. */
export interface Zebra { c: Crossing; from: number; to: number; side: number }

/** What a driver waits for who is not behind somebody, instead of the number of a junction. */
const STOP = -2, TRAM = -3, STRIPES = -4;
/** Cars stop this far before the stripes. After so many seconds it is their turn. */
const BEFORE = 0.6;
export const TURN = 8;
const PULL = 2.2, BRAKE = 2.6, HARDEST = 9, GAP = 1.8, REACT = 1.1;
/** Metres around a player who stands still. */
const NEAR = 190;
const SPACING = 2, SAMPLES = 72;
/** Seconds a driver lets others go first before taking a turn. */
const PATIENCE = 4.5;
/** Seconds before one of several cars that wait for each other goes first. */
const RING = 7;
/** The player's horn: how far ahead drivers hear it, how many of them make room, and how many of the others answer. */
const HEARD = 34, HEEDS = 0.7, ANSWERS = 0.4;
/** Seconds that they make room for, that they listen to nothing else after they have decided, and between two calls while the horn is held. */
const HEED = 9, DEAF = 5, CALL = 1.6;
/** Moving over by less than this is not worth it. They slow down to the first speed on their way, and to the second one on the right. */
const LEAST = 0.45, EASY = [6.5, 2.2];
/** How fast a car moves sideways then, in m/s, and at most how much for each metre it drives. */
const SIDEWAYS = 1.5, SLANT = 0.3;
/** After this long, others have to let a driver go. */
const ENOUGH = 8;
/** After this long, a driver enters a junction even if there is no room behind it. */
const PUSHY = 15;
/** After this long, one of several cars that wait for each other squeezes past the next one, even if there is no room behind that. */
const SQUEEZE = 18;

export class Vehicle implements Body {
  x = 0; y = 0; z = 0; yaw = 0; vx = 0; vz = 0; slope = 0;
  readonly kind: number;
  readonly paint: number;
  readonly long: number;
  readonly wide: number;
  readonly axles: number;
  readonly path: Path;
  /** Where the front axle is on the path, and the speed along it. */
  at: number;
  speed = 0;
  /** Some people drive faster than others. */
  eager: number;
  braking = false;
  waited = 0;
  stuck = 0;
  /** Who or what it waits for: another car, or a junction. */
  behind: Body | number | null = null;
  /** The crossings on the path ahead, how far it has been searched for them, and for how many seconds the car has let people cross. */
  readonly zebras: Zebra[] = [];
  searched: number;
  gave = 0;
  /** Seconds that a bus still stands at its stop. */
  halt = 0;
  /** After a long wait for each other, one of two cars squeezes past these. */
  readonly past = new Set<Vehicle>();
  /** Who keeps it from driving onto a junction or onto tracks, and for how many seconds it does so all the same: see rings. */
  blocker: Vehicle | Tram | null = null;
  bold = 0;
  /** Seconds before another one of them may, and how often it was its turn. */
  tried = 0; turns = 0;
  /** Seconds that it still blows its horn, how long the player has been in its way, and how long it puts up with that. */
  honk = 0; cross = 0; patience = 2.5;
  /** The player has blown the horn: seconds that it still makes room, or hurries because there is no room, and does not listen again. */
  heed = 0; hurry = 0; deaf = 0;
  /** How far it has moved over to the right, and where it wants to be. */
  aside = 0; wish = 0;
  /** Seconds before it drives on after a crash, and how far that pushed it off its path. */
  stunned = 0;
  readonly shove = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, spin: 0 };
  /** The path ahead, a point every 2 m. */
  readonly ahead = new Float32Array(SAMPLES * 2);
  known = 0;
  /** Junctions it may cross, with the place on the path where it leaves them, and the street it came from. */
  readonly holds = new Map<number, { leave: number; run: number }>();
  /** The junction it waits for or comes to: seconds until it gets there. */
  coming = -1; soon = 0; rank = 0; leaves = 0; enters = -1;
  private rx = 0; private rz = 0;

  constructor(kind: number, paint: number, path: Path, at: number, eager: number) {
    this.kind = kind; this.paint = paint; this.path = path; this.at = this.searched = at; this.eager = eager;
    ({ long: this.long, wide: this.wide, axles: this.axles } = KINDS[kind]);
    const front = path.spot(at), back = path.spot(Math.max(0, at - this.axles));
    this.rx = back.x; this.rz = back.z; this.y = (front.y + back.y) / 2;
    this.follow(front);
  }

  /** The front wheels follow the path, and the back wheels follow the front. */
  private follow(front: Spot) {
    if (this.aside) { const a = this.path.spot(Math.max(0, this.at - 0.6)), b = this.path.spot(this.at + 0.6); this.over(front, b.x - a.x, b.z - a.z); }
    let dx = front.x - this.rx, dz = front.z - this.rz;
    const l = Math.hypot(dx, dz) || 1, s = this.shove;
    dx /= l; dz /= l;
    this.rx = front.x - dx * this.axles; this.rz = front.z - dz * this.axles;
    this.x = (front.x + this.rx) / 2 + s.x; this.z = (front.z + this.rz) / 2 + s.z;
    this.yaw = Math.atan2(-dx, -dz) + s.yaw;
    this.vx = dx * this.speed + s.vx; this.vz = dz * this.speed + s.vz;
  }

  move(dt: number, pull: number) {
    this.braking = pull < -0.7 || this.speed < 0.2;
    this.speed = Math.max(0, this.speed + pull * dt);
    this.at += this.speed * dt;
    const s = this.shove;
    if (this.stunned > 0 || s.vx || s.vz) {
      // sliding away after a crash
      const v = Math.hypot(s.vx, s.vz), slower = Math.max(0, 1 - (8 * dt) / Math.max(v, 0.01));
      s.x += s.vx * dt; s.z += s.vz * dt; s.yaw += s.spin * dt;
      s.vx *= slower; s.vz *= slower; s.spin *= Math.max(0, 1 - 5 * dt);
      if (v < 0.05) s.vx = s.vz = 0;
      this.stunned -= dt;
    } else if (s.x || s.z || s.yaw) {
      // back to its lane while it drives on
      const k = Math.min(1, (0.25 * this.speed * dt) / Math.max(0.3, Math.hypot(s.x, s.z) + Math.abs(s.yaw)));
      s.x -= s.x * k; s.z -= s.z * k; s.yaw -= s.yaw * k;
    }
    this.follow(this.path.spot(this.at));
  }

  /** Moves a point of the path to the right, by as much as the car has moved over. */
  private over(p: { x: number; z: number }, dx: number, dz: number, by = this.aside) { const l = Math.hypot(dx, dz) || 1; p.x -= (dz / l) * by; p.z += (dx / l) * by; }

  look(far: number) {
    this.known = Math.min(SAMPLES, Math.ceil(far / SPACING) + 1);
    const p: Spot = { x: 0, z: 0, y: 0 };
    for (let i = 0; i < this.known; i++) { this.path.spot(this.at + i * SPACING, p); this.ahead[i * 2] = p.x; this.ahead[i * 2 + 1] = p.z; }
    if (!this.aside) return;
    // back into its lane, as soon as it no longer makes room: otherwise it would not see who else comes to the next junction
    const back = this.wish ? 0 : Math.min(SLANT, SIDEWAYS / Math.max(this.speed, 0.1)) * SPACING;
    for (let i = 0, by = this.aside; i + 1 < this.known && by > 0; i++, by -= back) {
      p.x = this.ahead[i * 2]; p.z = this.ahead[i * 2 + 1];
      this.over(p, this.ahead[i * 2 + 2] - p.x, this.ahead[i * 2 + 3] - p.z, by);
      this.ahead[i * 2] = p.x; this.ahead[i * 2 + 1] = p.z;
    }
  }
}

/** The difficulty of the game: how many cars drive around the player at most, in light, normal and heavy traffic. With 100, junctions of motorways jam. */
export const TRAFFIC = [30, 70, 90], NORMAL_TRAFFIC = 1;
/** In normal traffic, a kilometre of lane has room for this many of them: in small streets, and from the larger ones on, of this class. */
const ROOM = { small: 18, large: 32, from: 3 };
/** In streets where less than the first share of the usual traffic fits (Lanes.share), cars stay this far apart, divided by that share, and at most the last number. */
const CALM = { below: 0.75, apart: 12, most: 200 };

export class Traffic {
  readonly cars: Vehicle[] = [];
  /** People on the road, for whom the drivers brake. */
  people: readonly Body[] = [];
  /** People at crossings with stripes, for whom the drivers stop. */
  walkers: readonly Walker[] = [];
  crossings: Crossings | null = null;
  /** How high the crossings are: a motorway can lead over one. */
  private heights = new Map<Crossing, number>();
  /** Trams nearby. Everybody lets them go first. */
  trams: readonly Tram[] = [];
  /** How many cars there are at most. */
  most = 40;
  /** Fewer at night: the share of them that is out. */
  busy = 1;
  /** How far away: further when the player drives fast. */
  private far = NEAR;
  readonly lanes: Lanes;
  private surface: Surface;
  private random: () => number;
  /** Streets around the player with the sum of the cars that belong there: for all cars, and for buses. */
  private pools: { runs: number[]; sums: number[] }[] = [{ runs: [], sums: [] }, { runs: [], sums: [] }];
  private poolAt = { x: Infinity, z: 0, far: 0 };
  /** How many cars the streets around the player have room for, in normal traffic. */
  private space = Infinity;
  /** Seconds until a horn that is held counts as another call. */
  private called = 0;
  /** Whose turn it is to leave a crowded narrow street. */
  private turn = 0;

  private get wanted() { const all = this.most * this.busy; return Math.round(Math.min(all, (this.space * all) / TRAFFIC[NORMAL_TRAFFIC])); }

  constructor(lanes: Lanes, surface: Surface, random: () => number) { this.lanes = lanes; this.surface = surface; this.random = random; }

  /** seen: whether the player can see a place, so that nothing appears there. */
  step(dt: number, player: Body & { horn?: boolean }, seen: (x: number, y: number, z: number) => boolean) {
    if (dt <= 0) return;
    const { cars, lanes } = this, wish = NEAR + Math.hypot(player.vx, player.vz) * 5;
    if (Math.abs(wish - this.far) > 25) this.far = wish;
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i], d = Math.hypot(c.x - player.x, c.z - player.z);
      if (i >= this.wanted ? !seen(c.x, c.y, c.z) : d > this.far + 50 || (c.stuck > 20 && d > 30 && !seen(c.x, c.y, c.z))) cars.splice(i, 1);
    }
    this.around(player);
    for (let i = 0; i < 2 && cars.length < this.wanted; i++) this.add(player, seen);
    // a bus that has lost its way
    for (let i = cars.length - 1; i >= 0; i--) { const c = cars[i]; if (c.kind === BUS && !c.path.corners.some((k) => lanes.roads.buses(k.run >> 1)) && !seen(c.x, c.y, c.z)) cars.splice(i, 1); }
    // too many cars in narrow streets: some of them leave, one after another, where nobody sees it
    for (let i = 0; i < 3 && cars.length; i++) {
      const k = (this.turn = (this.turn + 1) % cars.length), c = cars[k], { run } = c.path.corners[c.path.index(c.at)];
      if (Math.hypot(c.x - player.x, c.z - player.z) > 30 && this.crowded(c, run, c) && !seen(c.x, c.y, c.z)) cars.splice(k, 1);
    }
    for (const c of cars) this.plan(c);
    this.rings(dt);
    this.listen(player, dt);
    for (const c of cars) if (c.heed || c.aside || c.deaf || c.hurry) this.moveOver(c, player, dt);
    const pulls = cars.map((c) => this.drive(c, player, dt));
    cars.forEach((c, i) => { c.move(dt, pulls[i]); this.stand(c, player, dt); this.grumble(c, player, dt); });
  }

  // ---------------------------------------------------------------- the player's horn
  /** Those who drive in front of a player with the horn on make room, most of the time. */
  private listen(player: Body & { horn?: boolean }, dt: number) {
    this.called = player.horn ? this.called - dt : 0;
    if (!player.horn || this.called > 0) return;
    this.called = CALL;
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    for (const c of this.cars) {
      const dx = c.x - player.x, dz = c.z - player.z, along = dx * fx + dz * fz;
      if (c.kind === BUS || c.heed || c.deaf || c.stunned > 0 || along < 2 || along > HEARD || Math.abs(dx * fz - dz * fx) > 3.5 || Math.cos(c.yaw - player.yaw) < 0.8 || Math.abs(c.y - player.y) > 3) continue;
      c.deaf = DEAF;
      if (this.random() < HEEDS) c.heed = HEED; else if (this.random() < ANSWERS) c.honk = 0.3 + 0.5 * this.random();
    }
  }

  /** Moves a car over to the right and back again, where the street is straight and there is room. */
  private moveOver(c: Vehicle, player: Body, dt: number) {
    c.heed = Math.max(0, c.heed - dt); c.deaf = Math.max(0, c.deaf - dt); c.hurry = Math.max(0, c.hurry - dt);
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), past = (player.x - c.x) * fx + (player.z - c.z) * fz;
    if (past > c.long + player.long + 1) c.heed = 0; // the player has passed
    c.wish = 0;
    if (c.heed) {
      const { corners } = c.path, here = c.path.index(c.at);
      let room = Infinity, straight = c.holds.size === 0;
      for (let i = here; i < corners.length && (i === here || corners[i].at < c.at + 16); i++) {
        if (i > here ? corners[i].junction >= 0 || corners[i].top < 14 : c.at - corners[i].at < corners[i].round && corners[i].top < 14) straight = false;
        room = Math.min(room, this.lanes.verge(corners[i].run, corners[i].lane) - c.wide);
      }
      if (straight && room > LEAST) c.wish = Math.min(room, 3.2); else if (straight) { c.hurry = HEED / 2; c.heed = 0; }
    }
    const way = c.wish - c.aside, step = dt * Math.min(SIDEWAYS, SLANT * c.speed);
    if (Math.abs(way) < 0.01 || !step || !this.vacant(c, Math.sign(way), player)) return;
    c.aside = Math.abs(way) <= step ? c.wish : c.aside + Math.sign(way) * step;
  }

  /** Whether nobody is, or soon will be, right beside a car. side: 1 is right, -1 left. */
  private vacant(c: Vehicle, side: number, player: Body): boolean {
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const free = (o: Body) => {
      const dx = o.x - c.x, dz = o.z - c.z;
      if (Math.abs(dx) + Math.abs(dz) > 60 || Math.abs(o.y - c.y) > 3) return true;
      const along = dx * fx + dz * fz, across = (dz * fx - dx * fz) * side, faster = (o.vx - c.vx) * fx + (o.vz - c.vz) * fz;
      return across < 0.8 || across > c.wide + o.wide + 1 || along > c.long + o.long + Math.max(1, 1 - 1.5 * faster) || along < -(c.long + o.long + Math.max(1, 1 + 1.5 * faster));
    };
    return free(player) && this.cars.every((o) => o === c || free(o)) && this.people.every(free) && this.trams.every((t) => t.parts.every((p) => p.hidden || free(p)));
  }

  /** Blows the horn at a player who stands in the way for too long. */
  private grumble(c: Vehicle, player: Body, dt: number) {
    c.honk = Math.max(0, c.honk - dt);
    if (c.behind !== player || c.speed > 1) { c.cross = Math.max(0, c.cross - 2 * dt); if (!c.cross) c.patience = 2 + 2 * c.eager; return; }
    c.cross += dt;
    if (c.cross > c.patience) { c.honk = 0.25 + 0.6 * this.random(); c.patience = c.cross * 1.25 + 3 + 5 * this.random(); }
  }

  /** Whether a street is so narrow that there should not be another car near this place. */
  private crowded(p: { x: number; z: number }, run: number, but?: Vehicle) {
    const share = this.lanes.share(run);
    if (share > CALM.below) return false;
    const apart = Math.min(CALM.most, CALM.apart / share);
    return this.cars.some((o) => o !== but && Math.hypot(o.x - p.x, o.z - p.z) < apart && this.lanes.share(o.path.corners[o.path.index(o.at)].run) <= CALM.below);
  }

  /** Makes room for the player. */
  clear(x: number, z: number, reach: number) { for (let i = this.cars.length - 1; i >= 0; i--) if (Math.hypot(this.cars[i].x - x, this.cars[i].z - z) < reach) this.cars.splice(i, 1); }

  /** Fills the streets at once, for example after the loading screen. */
  fill(player: Body) {
    this.cars.length = 0;
    this.far = NEAR; this.poolAt.x = Infinity;
    this.around(player);
    for (let i = 0; i < this.wanted * 8 && this.cars.length < this.wanted; i++) this.add(player, (x, _, z) => Math.hypot(x - player.x, z - player.z) < 25);
  }

  /** Finds the streets around the player, or rather around where the player will soon be. */
  private around(player: Body) {
    const { lanes } = this, x = player.x + player.vx * 4, z = player.z + player.vz * 4;
    if (Math.hypot(x - this.poolAt.x, z - this.poolAt.z) > 60 || this.poolAt.far !== this.far) {
      this.poolAt = { x, z, far: this.far };
      const [cars, buses] = this.pools;
      let sum = 0, few = 0;
      this.space = 0;
      cars.runs = []; cars.sums = []; buses.runs = []; buses.sums = [];
      for (const e of lanes.roads.within(x - this.far, z - this.far, x + this.far, z + this.far)) for (const d of [e * 2, e * 2 + 1]) {
        if (!lanes.open[d]) continue;
        const size = lanes.length(d) * lanes.lanes(d) ** 0.7;
        cars.runs.push(d); cars.sums.push((sum += size * lanes.busy(d)));
        this.space += (size / 1000) * lanes.share(d) * (lanes.roads.kinds[e] >= ROOM.from ? ROOM.large : ROOM.small);
        if (!lanes.fast(d) && lanes.suits(d) === 1) { buses.runs.push(d); buses.sums.push((few += lanes.length(d) * lanes.busy(d))); }
      }
    }
  }

  /** Puts one more car on one of these streets, if it finds a good place at once. */
  private add(player: Body, seen: (x: number, y: number, z: number) => boolean) {
    const { lanes, random } = this;
    const bus = this.pools[1].runs.length > 0 && this.cars.filter((c) => c.kind === BUS).length < Math.round(this.wanted / BUSES), { runs, sums } = this.pools[bus ? 1 : 0];
    if (!runs.length) return;
    const pick = random() * sums[sums.length - 1];
    let lo = 0, hi = sums.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sums[m] < pick) lo = m + 1; else hi = m; }
    const run = runs[lo], path = new Path(lanes, random, run, bus ? lanes.lanes(run) - 1 : Math.floor(random() * lanes.lanes(run)), bus), at = random() * path.end;
    path.reach(at + 20);
    const p = path.spot(at), d = Math.hypot(p.x - player.x, p.z - player.z);
    if (d < 30 || d > this.far || path.corners.some((c) => c.junction >= 0 && Math.abs(c.at - at) < 12)) return;
    if (this.cars.some((c) => Math.abs(c.y - p.y) < 4 && Math.hypot(c.x - p.x, c.z - p.z) < (bus || c.kind === BUS ? 24 : 16)) || (d < this.far - 30 && seen(p.x, p.y, p.z))) return;
    if (this.crowded(p, path.corners[path.index(at)].run) || this.trams.some((t) => t.parts.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 14))) return;
    let which = random() * KINDS.reduce((s, k) => s + k.often, 0), kind = 0;
    while ((which -= KINDS[kind].often) > 0) kind++;
    const c = new Vehicle(bus ? BUS : kind, Math.floor(random() * PAINTS), path, at, bus ? 0.8 + random() * 0.1 : 0.85 + random() * 0.35);
    c.speed = 0.7 * lanes.roads.typicalSpeed(run >> 1);
    this.cars.push(c);
    this.stand(c, player, 1);
  }

  /** Looks ahead: the path, and the next junction on it. */
  private plan(c: Vehicle) {
    const far = Math.min((SAMPLES - 1) * SPACING, 14 + c.speed * 2 + (c.speed * c.speed) / (2 * BRAKE));
    c.path.reach(c.at + far + 60);
    c.path.forget(c.at - c.axles - 12);
    this.search(c, c.at + far + 50);
    let need = far;
    for (const [j, { leave }] of c.holds) if (c.at > leave) c.holds.delete(j); else need = Math.max(need, leave - c.at + SPACING);
    c.look(need);
    c.coming = -1;
  }

  /** How hard to pull away or brake, in m/s². */
  private drive(c: Vehicle, player: Body, dt: number): number {
    const { lanes } = this, corners = c.path.corners, v = c.speed, nose = c.at + c.long - c.axles / 2;
    if (c.stunned > 0) { c.stuck = 0; return -HARDEST; }
    // speed: the street, and the bends to come
    const here = c.path.index(c.at), far = c.at + (c.known - 1) * SPACING;
    let top = lanes.roads.typicalSpeed(corners[here].run >> 1) * c.eager * (lanes.roads.slipRoad(corners[here].run >> 1) ? 0.7 : 1);
    if (c.at - corners[here].at < corners[here].round) top = Math.min(top, corners[here].top);
    for (let i = here + 1; i < corners.length && corners[i].at - corners[i].round < far; i++) top = Math.min(top, Math.sqrt(corners[i].top ** 2 + 2 * 1.8 * Math.max(0, corners[i].at - corners[i].round - c.at)));
    if (c.hurry) top *= 1.3;
    if (c.wish) top = Math.min(top, c.aside > c.wish - 0.25 ? EASY[1] : EASY[0]);
    const bus = c.kind === BUS, start = bus ? GENTLE : PULL;
    let pull = v < top ? start * (1 - (v / top) ** 4) : Math.max(-4, -1.5 * (v - top) - 0.5);
    c.behind = null; c.blocker = null;
    const keep = (gap: number, speed: number, what: Body | number, hardest = HARDEST) => {
      const wish = GAP + Math.max(0, v * REACT + (v * (v - speed)) / (2 * Math.sqrt(PULL * BRAKE)));
      const p = Math.max(-hardest, PULL * (1 - (v / Math.max(top, 0.1)) ** 4 - (wish / Math.max(gap, 0.15)) ** 2));
      if (p < pull) { pull = p; c.behind = what; }
    };
    // others on the way
    for (const o of this.cars) if (o !== c) this.meet(c, o, false, keep);
    this.meet(c, player, true, keep);
    for (const p of this.people) this.meet(c, p, true, keep);
    const rails = this.trams.length ? this.rails(c, keep) : Infinity;
    if (bus) this.serve(c, nose, dt, keep);
    const stripes = this.yields(c, nose, dt, keep);
    // junctions
    let waiting = false;
    for (let i = here + 1; i < corners.length; i++) {
      const j = corners[i].junction;
      if (j < 0 || c.holds.has(j)) continue;
      let stop = corners[i].at - lanes.mouth(corners[i - 1].run) - 0.4;
      // nobody waits on the stripes
      for (const z of c.zebras) if (z.from > nose - 0.5 && z.from < stop + 0.3 && z.to > stop - 2 * c.long) stop = Math.min(stop, z.from - BEFORE);
      const gap = stop - nose;
      if (gap > 6 + v * 0.6 + (v * v) / (2 * BRAKE)) break;
      let last = i;
      for (let k = i + 1; k < corners.length && corners[k].at - corners[last].at < 30; k++) if (corners[k].junction === j) last = k;
      const leave = corners[last].at + c.long + c.axles + 1.5;
      c.coming = j; c.soon = Math.max(0, gap) / Math.max(v, 3); c.rank = lanes.rank(corners[i - 1].run); c.leaves = leave; c.enters = corners[i - 1].run;
      if (leave - c.at > (c.known - 1) * SPACING) { c.path.reach(leave + 10); c.look(leave - c.at + SPACING); }
      if (gap < -1.5 || (c.at + Math.min(rails, stripes) > leave && this.free(c, j) && !this.closed(c, corners[i].at, corners[last].at) && this.room(c, last, leave))) { c.holds.set(j, { leave, run: c.enters }); c.coming = -1; continue; }
      keep(Math.max(0, gap) + GAP - 0.3, 0, j);
      waiting = v < 1;
      break;
    }
    c.waited = waiting ? c.waited + dt : v > 2 ? 0 : c.waited;
    c.stuck = v < 0.3 && !c.halt ? c.stuck + dt : 0;
    return c.halt ? -HARDEST : Math.max(-HARDEST, Math.min(start, pull));
  }

  // ---------------------------------------------------------------- crossings with stripes
  /** Finds the crossings on the path. */
  private search(c: Vehicle, to: number) {
    const { crossings } = this, p: Spot = { x: 0, z: 0, y: 0 };
    while (c.zebras.length && c.zebras[0].to < c.at - c.long - c.axles) c.zebras.shift();
    if (!crossings) return;
    for (; c.searched < to; c.searched += 0.5) {
      c.path.spot(c.searched, p);
      const on = crossings.find(p.x, p.z), last = c.zebras[c.zebras.length - 1];
      if (!on || Math.abs(this.height(on) - p.y) > 2.5) continue;
      if (last?.c === on && last.to > c.searched - 3) last.to = c.searched; else c.zebras.push({ c: on, from: c.searched, to: c.searched, side: across(on, p.x, p.z) });
    }
  }
  private height(c: Crossing): number {
    let y = this.heights.get(c);
    if (y === undefined) {
      const { roads } = this.lanes, n = roads.nodes;
      y = Infinity;
      for (const e of roads.within(c.x - 3, c.z - 3, c.x + 3, c.z + 3)) {
        const a = roads.edges[e * 2], b = roads.edges[e * 2 + 1], ex = n[b * 3] - n[a * 3], ez = n[b * 3 + 1] - n[a * 3 + 1], l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((c.x - n[a * 3]) * ex + (c.z - n[a * 3 + 1]) * ez) / l2));
        if (!roads.covered[e] && Math.hypot(n[a * 3] + ex * t - c.x, n[a * 3 + 1] + ez * t - c.z) < 3) y = Math.min(y, roads.y[a] + (roads.y[b] - roads.y[a]) * t);
      }
      this.heights.set(c, y);
    }
    return y;
  }
  /** Whether somebody on foot goes first. gap: metres to the stripes. */
  private awaited(c: Vehicle, z: Zebra, gap: number): boolean {
    const hard = (c.speed * c.speed) / (2 * Math.max(0.3, gap));
    return this.walkers.some((w) => {
      if (!w.stripes?.includes(z.c)) return false;
      // metres they still have to walk to the lane of this car
      const o = across(z.c, w.x, w.z), left = (z.side - o) * (Math.sign(across(z.c, w.goal.x, w.goal.z) - o) || 1);
      return w.steps ? left > -c.wide - 0.6 && left < 9 && hard < 7 : c.gave < TURN && left < 14 && hard < 3.2;
    });
  }
  /** Stops for people at crossings, and does not drive onto one without room behind it. Returns how far away that place is, like rails(). */
  private yields(c: Vehicle, nose: number, dt: number, keep: (gap: number, speed: number, what: number) => void): number {
    let stands = false, away = Infinity;
    for (const z of c.zebras) {
      const gap = z.from - BEFORE - nose;
      if (gap < -1) continue; // on it already
      if (gap > 4 + c.speed * 0.6 + (c.speed * c.speed) / (2 * BRAKE)) break;
      const people = this.awaited(c, z, gap);
      let full: Vehicle | undefined;
      if (!people && c.bold <= 0 && c.stuck < 20 && c.speed < 6) {
        const first = Math.max(0, Math.floor((z.from - c.at) / SPACING)), until = Math.ceil((z.to + 2 * c.long + 0.8 - c.at) / SPACING);
        if (until >= c.known) c.look(until * SPACING + SPACING);
        full = this.cars.find((o) => { if (o === c || o.speed > 1.5 || o.behind === c || Math.abs(o.y - c.y) > 3 || Math.cos(o.yaw - c.yaw) < -0.3) return false; for (let i = first; i <= until && i < c.known; i++) if (beside(o, c.ahead[i * 2], c.ahead[i * 2 + 1]) < 2) return true; return false; });
        if (full) c.blocker = full;
      }
      if (!people && !full) continue;
      keep(Math.max(0, gap) + GAP - 0.3, 0, STRIPES);
      stands = people && c.speed < 0.5;
      away = z.from - c.at;
      break;
    }
    c.gave = stands ? c.gave + dt : c.speed > 2 ? 0 : c.gave;
    return away;
  }
  /** Whether a car would have to stop on a junction, because people cross the street behind it. */
  private closed(c: Vehicle, from: number, to: number): boolean {
    return c.waited < ENOUGH && c.zebras.some((z) => z.from > from && z.from - BEFORE - 2 * c.long < to + 3 && this.awaited(c, z, 20));
  }

  /** A bus stops for those who want to get on. */
  private serve(c: Vehicle, nose: number, dt: number, keep: (gap: number, speed: number, what: number) => void) {
    const { stops } = c.path;
    while (stops.length && stops[0] < nose - 1.5) stops.shift();
    if (c.halt) {
      c.halt = Math.max(0, c.halt - dt);
      if (!c.halt) stops.shift();
    } else if (stops.length && stops[0] - nose < 10 + c.speed * 1.2 + (c.speed * c.speed) / (2 * BRAKE)) {
      const gap = Math.max(0, stops[0] - nose);
      if (gap < 1.6 && c.speed < 0.5) c.halt = HALT[0] + (HALT[1] - HALT[0]) * this.random();
      else keep(gap + GAP - 0.5, 0, STOP);
    }
  }

  /** Lets trams go first. Nobody drives onto tracks where one comes, or where there is no room behind them, and all tracks
   *  side by side count as one, so that nobody stops between them. Whoever is there already gets on.
   *  Returns how far away the place is where the car has to stop for them, from where it is on its path. */
  private rails(c: Vehicle, keep: (gap: number, speed: number, what: Body | number, hardest?: number) => void): number {
    const { tracks } = this.lanes.roads, trams = this.trams.filter((t) => Math.hypot(t.x - c.x, t.z - c.z) < 90 + t.long + t.claim.length * 0.7);
    if (!trams.length || !tracks) return Infinity;
    for (const t of trams) for (const p of t.parts) if (!p.hidden) this.meet(c, p, true, keep, 0.1);
    const n = Math.min(c.known, 34), wide = c.wide + 1.5, over = Math.ceil((2 * c.long + 2) / SPACING), px = (i: number) => c.ahead[i * 2], pz = (i: number) => c.ahead[i * 2 + 1];
    const track = (x: number, z: number) => tracks.distance(x, z, c.y) < wide;
    // the stretch where it is now
    const fx = -Math.sin(c.yaw) * (c.long - c.wide), fz = -Math.cos(c.yaw) * (c.long - c.wide);
    let i = 1, end = track(c.x + fx, c.z + fz) || track(c.x, c.z) || track(c.x - fx, c.z - fz) ? 1 : -99;
    for (; i <= end + over && i < n; i++) if (track(px(i), pz(i))) end = i;
    while (i < n && !track(px(i), pz(i))) i++;
    if (i >= n) return Infinity;
    const first = i;
    end = i;
    for (; i <= end + over && i < n; i++) if (track(px(i), pz(i))) end = i;
    const crossing = end - first <= 12, last = crossing ? end : first + 6;
    let stop = false;
    for (const t of trams) {
      const { claim } = t, near = c.wide + t.half + 0.35;
      for (let k = 0; k < claim.length && !stop; k += 3) if (Math.abs(claim[k + 1] - c.y) < 3) for (let m = first; m <= last; m++) if (Math.abs(claim[k] - px(m)) < near && Math.abs(claim[k + 2] - pz(m)) < near && Math.hypot(claim[k] - px(m), claim[k + 2] - pz(m)) < near) { stop = true; c.blocker = t; break; }
    }
    if (!stop && crossing) {
      const until = Math.min(n - 1, end + over);
      const full = (o: Body) => { if (Math.abs(o.y - c.y) > 3 || Math.hypot(o.vx, o.vz) > 1.5) return false; for (let m = first; m <= until; m++) if (beside(o, px(m), pz(m)) < 2) return true; return false; };
      c.blocker = this.cars.find((o) => o !== c && !(o.behind === c) && full(o)) ?? trams.find((t) => t.parts.some((p) => !p.hidden && full(p))) ?? null;
      stop = !!c.blocker;
    }
    if (!stop || c.bold > 0) return Infinity;
    const gap = first * SPACING - 1 - (c.long - c.axles / 2);
    if (gap > 0 && (c.speed * c.speed) / (2 * gap) > 5) return Infinity; // too late to stop
    keep(Math.max(0, gap) + GAP - 0.3, 0, TRAM);
    return first * SPACING;
  }

  /** Keeps a distance from somebody who is, or soon will be, on the path of a car. */
  private meet(c: Vehicle, o: Body, player: boolean, keep: (gap: number, speed: number, what: Body, hardest?: number) => void, beside = player ? 0.35 : 0.2) {
    const dx = o.x - c.x, dz = o.z - c.z, far = (c.known - 1) * SPACING, away = Math.hypot(dx, dz);
    if (away > far + 8 || Math.abs(o.y - c.y) > 3 + away * 0.12) return;
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const ox = -Math.sin(o.yaw), oz = -Math.cos(o.yaw), core = o.long - o.wide;
    // beside or behind: it is their turn to watch out. Buses and trams are so long that their end can still be in front
    if (dx * fx + dz * fz + (o.long > 3 ? core * Math.abs(ox * fx + oz * fz) : 0) <= 0) return;
    const speed = o.vx * ox + o.vz * oz;
    // nobody pulls out right in front of the player
    const front = core + (player && speed > 1 ? speed * 0.9 : 0), back = core + (player && speed < -0.5 ? 1 : 0);
    const oncoming = ox * fx + oz * fz < -0.5, room = c.wide + o.wide + (oncoming ? 0 : beside);
    if (!player) {
      const other = o as Vehicle;
      if (c.past.has(other)) { if (away < c.long + o.long + 2) return; c.past.delete(other); }
      const close = away < Math.max(c.long, o.long) + 0.8; // they touch already
      if (c.stuck > (close ? 1 : 6) && other.stuck > (close ? 0.5 : 3) && !other.past.has(c) && other.behind === c && this.beyond(c, other)) { c.past.add(other); return; }
      // side by side, and their lanes join: the one behind makes room
      const along = dx * fx + dz * fz;
      if (ox * fx + oz * fz > 0.8 && along < 9 && Math.abs(dx * fz - dz * fx) < 6) {
        const late = Math.round(along / SPACING);
        for (let i = late + 1; i < c.known && i - late < other.known; i++) {
          if (Math.hypot(c.ahead[i * 2] - other.ahead[(i - late) * 2], c.ahead[i * 2 + 1] - other.ahead[(i - late) * 2 + 1]) > 1.4) continue;
          keep(Math.max(1, along - c.long - o.long), speed, o, 2.5);
          break;
        }
      }
    }
    const ax = o.x - ox * back, az = o.z - oz * back, lx = ox * (front + back), lz = oz * (front + back), len2 = lx * lx + lz * lz;
    let before = Infinity;
    for (let i = 0; i < c.known; i++) {
      const px = c.ahead[i * 2] - ax, pz = c.ahead[i * 2 + 1] - az, t = Math.max(0, Math.min(1, (px * lx + pz * lz) / len2)), d = Math.hypot(px - lx * t, pz - lz * t);
      if (d < room) {
        const at = i ? (i - (room - d) / Math.max(before - d, room - d, 0.01)) * SPACING : 0;
        const k = Math.min(i, c.known - 2), sx = c.ahead[k * 2 + 2] - c.ahead[k * 2], sz = c.ahead[k * 2 + 3] - c.ahead[k * 2 + 1], l = Math.hypot(sx, sz) || 1;
        keep(at + room - o.wide - (c.long - c.axles / 2), Math.max(0, (o.vx * sx + o.vz * sz) / l), o);
        return;
      }
      before = d;
    }
  }

  /** Whether a car may enter a junction now. */
  private free(c: Vehicle, junction: number): boolean {
    if (c.bold > 0) return true;
    for (const o of this.cars) {
      if (o === c) continue;
      const inside = o.holds.get(junction);
      if (!inside) {
        // somebody with priority comes soon, or has waited very long
        if (o.coming !== junction) continue;
        const enough = o.waited > ENOUGH && o.waited > c.waited && c.rank < 60;
        if (!enough && (o.soon > 3 || c.waited > PATIENCE + (c.rank === o.rank ? 0 : 2))) continue;
        const fromRight = Math.sin(o.yaw - c.yaw) > 0.5; // their way crosses ours from right to left
        if (!enough && (o.rank < c.rank || (o.rank === c.rank && !fromRight))) continue;
      }
      if ((inside ? inside.run : o.enters) !== c.enters && this.cross(c, o, inside ? inside.leave : o.leaves)) { c.blocker = o; return false; }
    }
    return true;
  }

  /** Nobody should stop on a junction: whether a car still fits in behind it after everybody ahead has stopped at the next
   *  stop line. last: the corner where it leaves the junction. leave: where its front axle is when its end is off it. */
  private room(c: Vehicle, last: number, leave: number, deep = 0): boolean {
    if (c.bold > 0 || c.waited > PUSHY) return true;
    const { lanes } = this, { corners } = c.path, nose = c.long - c.axles / 2, want = leave + nose;
    let k = last + 1;
    while (k < corners.length && (corners[k].junction < 0 || corners[k].junction === corners[last].junction)) k++;
    const known = k < corners.length, next = known ? corners[k].junction : -1, line = known ? corners[k].at - lanes.mouth(corners[k - 1].run) - 0.4 : Infinity;
    // if their street goes first there, those who still roll drive on
    const stops = known && lanes.yields(corners[k - 1].run), far = Math.min(line, want + 26);
    if (far + 4 - c.at > (c.known - 1) * SPACING) { c.path.reach(far + 14); c.look(far + 6 - c.at); }
    let end = line, ahead: Vehicle | null = null;
    const rolling: { o: Vehicle; tail: number }[] = [];
    for (const o of this.cars) {
      if (o === c || Math.abs(o.y - c.y) > 3 || Math.hypot(o.x - c.x, o.z - c.z) > far - c.at + 12) continue;
      for (let i = Math.ceil(nose / SPACING) + 1; i < c.known && c.at + i * SPACING < far + 3; i++) {
        if (beside(o, c.ahead[i * 2], c.ahead[i * 2 + 1]) >= 2) continue;
        const m = Math.min(i, c.known - 2), dx = c.ahead[m * 2 + 2] - c.ahead[m * 2], dz = c.ahead[m * 2 + 3] - c.ahead[m * 2 + 1];
        if (-Math.sin(o.yaw) * dx - Math.cos(o.yaw) * dz < -0.3 * Math.hypot(dx, dz)) break; // it comes the other way
        const tail = c.at + i * SPACING - 1.3;
        if (o.speed < 0.5) { if (tail - GAP < end) { end = tail - GAP; ahead = o; } } else if (!o.holds.has(next) && (stops || o.speed < 1.5)) rolling.push({ o, tail });
        break;
      }
    }
    let left = end - want;
    if (end < Infinity) for (const { o, tail } of rolling) if (tail < end) { left -= 2 * o.long + GAP; ahead = o; }
    if (left >= 0) return true;
    if (ahead) { c.blocker = ahead; return false; }
    // nobody is there, but the next junction is so close that no car fits in between: what counts is the room behind that one
    if (deep > 2 || !stops || c.holds.has(next)) return true;
    let l = k;
    for (let i = k + 1; i < corners.length && corners[i].at - corners[l].at < 30; i++) if (corners[i].junction === next) l = i;
    return this.room(c, l, corners[l].at + c.long + c.axles + 1.5, deep + 1);
  }

  /** Whether there is room behind another car, so that nobody who squeezes past it has to stop halfway. */
  private beyond(c: Vehicle, other: Vehicle): boolean {
    const n = Math.min(c.known, Math.ceil((2 * (c.long + other.long) + 5) / SPACING)), slow = [...this.cars.filter((o) => o !== c && o !== other && o.speed < 2), ...this.trams.flatMap((t) => t.parts)];
    return !slow.some((o) => { if (Math.abs(o.y - c.y) > 3) return false; for (let i = 0; i < n; i++) if (beside(o, c.ahead[i * 2], c.ahead[i * 2 + 1]) < c.wide + o.wide + 0.1) return true; return false; });
  }

  /** Sometimes several cars wait for each other in a ring, for example all around a roundabout. After a while, one of them goes first. */
  private rings(dt: number) {
    const next = (c: Vehicle | Tram): Vehicle | Tram | null => (!(c instanceof Vehicle) ? c.blocker : c.behind instanceof Vehicle ? c.behind : typeof c.behind === 'number' ? c.blocker : c.behind ? this.trams.find((t) => t.parts.includes(c.behind as Part)) ?? null : null);
    for (const c of this.cars) {
      c.bold = Math.max(0, c.bold - dt); c.tried = Math.max(0, c.tried - dt);
      if (c.stuck < 1) c.turns = 0;
      if (c.stuck < RING) continue;
      let o = next(c), busy = c.tried > 0;
      // in a long ring, somebody always creeps on a little: only the next three have to stand still
      for (let n = 0; o && o !== c && n < 60; n++) { busy ||= o instanceof Vehicle ? o.tried > 0 || (n < 3 && o.stuck < 3) || o.turns < c.turns : n < 3 && o.held < 3; o = next(o); }
      if (o !== c || busy) continue;
      // no room for this one: the next one tries. When all of them have tried, somebody squeezes through
      if (c.behind instanceof Vehicle && !this.beyond(c, c.behind) && (c.turns < 3 || c.stuck < SQUEEZE)) { c.turns++; continue; }
      if (c.behind instanceof Vehicle) c.past.add(c.behind); else if (typeof c.behind === 'number') c.bold = 4; else continue;
      c.tried = 5; c.turns++;
    }
  }

  /** Whether two cars would touch on their way over a junction. */
  private cross(c: Vehicle, o: Vehicle, leaves: number): boolean {
    const n = Math.min(c.known, Math.ceil((c.leaves - c.at) / SPACING)), m = Math.min(o.known, Math.ceil((leaves - o.at) / SPACING)), near = (c.wide + o.wide + 0.4) ** 2;
    for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) if ((c.ahead[i * 2] - o.ahead[k * 2]) ** 2 + (c.ahead[i * 2 + 1] - o.ahead[k * 2 + 1]) ** 2 < near) return true;
    return false;
  }

  /** Puts a car on the road surface. */
  private stand(c: Vehicle, player: Body, dt: number) {
    const half = c.axles / 2, fx = -Math.sin(c.yaw) * half, fz = -Math.cos(c.yaw) * half, line = c.path.spot(c.at - c.axles / 2);
    let y = line.y, slope = 0;
    if (Math.hypot(c.x - player.x, c.z - player.z) < 130) {
      const a = this.surface.surface(c.x + fx, c.z + fz, line.y + 1), b = this.surface.surface(c.x - fx, c.z - fz, line.y + 1);
      if (Math.abs(a - line.y) < 1.5 && Math.abs(b - line.y) < 1.5) { y = (a + b) / 2; slope = (a - b) / c.axles; }
    } else slope = (c.path.spot(c.at).y - c.path.spot(c.at - c.axles).y) / c.axles;
    const ease = 1 - Math.exp(-14 * dt);
    c.y = Math.abs(y - c.y) > 1 ? y : c.y + (y - c.y) * ease;
    c.slope += (slope - c.slope) * ease;
  }

  /** Crashes between the player's car and the others. */
  bump(car: Car) { for (const c of this.cars) if (Math.abs(c.x - car.x) < c.long + 4 && Math.abs(c.z - car.z) < c.long + 4) knock(car, c, c); }
}

/** Metres from a point to the middle line of a long vehicle, or to the middle of a short one. */
function beside(o: Body, x: number, z: number) {
  const core = Math.max(0, o.long - 2.5), ox = -Math.sin(o.yaw), oz = -Math.cos(o.yaw), k = Math.max(-core, Math.min(core, (x - o.x) * ox + (z - o.z) * oz));
  return Math.hypot(x - o.x - ox * k, z - o.z - oz * k);
}

/** Pushes two cars apart. Without a vehicle, the other one is parked and hardly moves. */
export function knock(car: Car, o: Body, vehicle?: Vehicle) {
  if (Math.abs(o.y - car.y) > 1.5) return;
  const { radius, circles, inertia } = car.vehicle, { bounce } = TUNING, sin = Math.sin(o.yaw), cos = Math.cos(o.yaw), heavy = !!vehicle && vehicle.kind === BUS, share = vehicle ? (heavy ? 0.96 : 0.55) : 1;
  for (const offset of circles) {
    const ox = -Math.sin(car.yaw) * offset, oz = -Math.cos(car.yaw) * offset, dx = car.x + ox - o.x, dz = car.z + oz - o.z;
    // the same point, seen from the other car: to its right and to its back
    const right = dx * cos - dz * sin, back = dx * sin + dz * cos, cr = Math.max(-o.wide, Math.min(o.wide, right)), cb = Math.max(-o.long, Math.min(o.long, back));
    let nr = right - cr, nb = back - cb, d = Math.hypot(nr, nb), deep = radius - d;
    if (d >= radius) continue;
    if (d < 1e-4) { // its middle is inside: out through the nearest side
      if (o.wide - Math.abs(right) < o.long - Math.abs(back)) { nr = Math.sign(right) || 1; nb = 0; deep = radius + o.wide - Math.abs(right); } else { nr = 0; nb = Math.sign(back) || 1; deep = radius + o.long - Math.abs(back); }
      d = 1;
    }
    nr /= d; nb /= d;
    const nx = nr * cos + nb * sin, nz = -nr * sin + nb * cos;
    car.x += nx * deep * share; car.z += nz * deep * share;
    if (vehicle) { vehicle.shove.x -= nx * deep * (1 - share); vehicle.shove.z -= nz * deep * (1 - share); vehicle.x -= nx * deep * (1 - share); vehicle.z -= nz * deep * (1 - share); }
    const vn = (car.vx + car.yawRate * oz - o.vx) * nx + (car.vz - car.yawRate * ox - o.vz) * nz;
    if (vn >= 0) continue;
    const arm = oz * nx - ox * nz, j = (-(1 + bounce) * vn * share) / (1 + (arm * arm) / inertia);
    car.vx += nx * j; car.vz += nz * j;
    car.yawRate += (arm * j) / inertia;
    if (-vn * share > car.impact) { car.impact = -vn * share; car.struck = 'car'; }
    if (vehicle && vn < -3) vehicle.honk = 0.9;
    if (vehicle && vn < -0.6) {
      const s = vehicle.shove, push = -vn * (heavy ? 0.06 : 0.5), side = (car.x + ox - o.x) * -nz + (car.z + oz - o.z) * nx;
      s.vx -= nx * push; s.vz -= nz * push;
      s.spin += Math.max(-1.6, Math.min(1.6, side * push * (heavy ? 0.02 : 0.12)));
      vehicle.speed *= 0.3;
      vehicle.stunned = Math.max(vehicle.stunned, 1.2 + Math.min(2.5, -vn * 0.25));
      o.vx = s.vx; o.vz = s.vz;
    }
  }
}
