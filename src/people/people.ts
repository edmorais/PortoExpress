/**
 * People on the pavements around the player. They walk along the streets, turn corners, wait at the kerb and cross, on the
 * stripes where there are some, stop for a chat, and always get out of the way of the player's car: they see where it is going, and jump aside in time.
 * Others sit at the tables of cafés or stand at carts, and run when the car comes for them.
 */
import type { Surface } from '../car/physics.ts';
import { MAKES } from '../city/breakable.ts';
import { isCart, type Cafes, type Seat } from '../city/cafes.ts';
import type { Crossing } from '../city/crossings.ts';
import type { WallMap } from '../city/walls.ts';
import type { ParkedCar } from '../traffic/parked.ts';
import { TURN, type Body, type Vehicle, type Walker } from '../traffic/traffic.ts';
import type { Tram } from '../traffic/trams.ts';
import type { Bustle } from './bustle.ts';
import { onward } from './gait.ts';
import { dress, LOOKS, umbrella, worker } from './looks.ts';
import type { Link, Place, Walks } from './walks.ts';

/** walk: along the pavement. wait: at the kerb. cross: over the street. stand: looking around or chatting. flee: out of the
 *  way. shock: after that. home: back to the pavement. inside: jumped into a house. guest: at a table or a cart. */
export type State = 'guest' | 'walk' | 'wait' | 'cross' | 'stand' | 'flee' | 'shock' | 'home' | 'inside';
/** The player's car. turn: how fast its direction changes. bees: they are all around it, and not in a good mood. */
export interface Driver extends Body { turn: number; horn: boolean; bees?: boolean }
export interface Crowd { x: number; z: number; many: number }

const SIZE = 0.25, FASTEST = 6.8;
/** Seconds that people look ahead, and how much room they want beside the car. */
const AHEAD = 1.3, WARNED = 2.3, ROOM = 0.55, TICK = 0.1;
/** Metres around the player, and how far away they grow and shrink. */
export const FADE = 12;
/** Nobody starts to cross if a car gets there earlier than this many seconds after them. */
const SPARE = 0.9;
/** How many of those who come past a crossing with stripes use it: in an ordinary street, and where it is as busy as it gets, or
 *  the cars would hardly get past. */
const OVER = 0.55, FEWER = 0.2;
/** A tram is slow and rings its bell: people go out of its way this many seconds before it comes. */
const TRAM = 3.2;
/** How many more people there are than beside an ordinary street, and at least how many per metre, in
 *  pedestrian streets, on squares and on paths. */
const LIVELY = [[5, 0.06], [1.8, 0.02], [0.35, 0.004]];
/** How many of them come to the streets with cars at least, so that squares do not empty the pavements. */
const PAVEMENTS = 0.4;
/** Where it is as busy as it gets (see bustle.ts): people per metre of pavement on top of the others, and how many more there
 *  may be around the player, and at tables, as a share. They also stay closer together: that share nearer to the player, but not
 *  within NEAREST metres, because everybody appears at the edge. */
const BUSTLE = 0.25, MORE = 1.2, SEATED = 0.4, CLOSER = 0.3, NEAREST = 75;
/** How many tables somebody sits at, how many of the chairs there are taken, and how many people stand at a cart, as shares. */
const TABLES = 0.68, CHAIRS = 0.72, CUSTOMERS = 0.55;
/** Guests look this many seconds further ahead, and get up when the car will pass this close to the middle of their table. */
const SOONER = 0.5, TABLE = 1.15;
/** How likely somebody is to wave to a player with so many stars in this quarter, and for how many seconds. */
export const GREET = [0, 0.08, 0.16, 0.24], WAVE = 2;
/** People run away from bees that are closer than this, at this speed. Not all of them cry out. */
const BEES = 15, FROM_BEES = 5, CRY = 0.3;
/** For those who have not walked anywhere yet. */
const NOWHERE: Place = { edge: -1, side: 1, at: 0, x: 0, y: 0, z: 0, nx: 0, nz: 0, room: 0 };

/** Where somebody works on the road, and which way they look. */
export interface Post { x: number; y: number; z: number; yaw: number }

export class Person implements Body, Walker {
  x = 0; y = 0; z = 0; yaw = 0; vx = 0; vz = 0;
  readonly long = SIZE; readonly wide = SIZE;
  state: State = 'walk';
  from: Place; to: Place;
  way: number;
  /** Where between the kerb and the houses somebody likes to walk, 0 to 1. */
  share: number;
  pace: number;
  /** What they look like. */
  readonly look: number;
  /** What they look like decides how long their steps are. 1: 1.7 m tall. */
  readonly size: number;
  /** How far the legs have got with two steps, how fast they carry somebody forward, and how frightened somebody looks. */
  stride = 0; going = 0; fear = 0;
  /** Seconds left of what they are doing, or since they began. */
  time = 0;
  link: Link | null = null;
  /** Walks beside this one, or stands around with them. */
  friend: Person | null = null;
  place = 0;
  chatting = false;
  /** Seconds left of waving to the player, and whether somebody has seen them come: that happens once. */
  wave = 0; saw = false;
  /** Waits for the player with a package, and looks at the car. */
  waits = false;
  /** Where they work, until something frightens them away. */
  post: Post | null = null;
  /** Seconds since something was in the way, and since they got anywhere. */
  aside = 0; held = 0;
  /** The closest they have come to the next place. */
  best = Infinity;
  /** How often they had to look for the way back since they last got anywhere. */
  lost = 0;
  /** Direction of a jump, and seconds since the danger was last seen. */
  fx = 0; fz = 0; safe = 0; rush = 0;
  /** A leap over the car: from how far away, and how much of it is left, 1 to 0. Only for the picture. */
  hx = 0; hz = 0; leap = 0;
  /** Where they belong at a table or a cart, and how far they have sat down, 0 to 1. */
  seat: Seat | null = null; sit = 0;

  constructor(from: Place, to: Place, way: number, share: number, pace: number, look: number) { this.from = from; this.to = to; this.way = way; this.share = share; this.pace = pace; this.look = look; this.size = dress(look).wide; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  /** The crossings with stripes that somebody wants to use or is on, where they lead to, and whether somebody is on them. */
  get stripes(): readonly Crossing[] | undefined { return this.state === 'wait' || this.state === 'cross' ? (this.link ?? this.friend?.link)?.stripes : undefined; }
  get goal(): { x: number; z: number } { return (this.link ?? this.friend?.link)?.to ?? this.to; }
  get steps() { return this.state === 'cross'; }
  /** Whether cars have to watch out for them. */
  get onRoad() { return this.state === 'cross' || this.state === 'flee' || this.state === 'home' || this.state === 'shock'; }
}

export class People {
  readonly all: Person[] = [];
  /** The ones other drivers brake for. */
  readonly onRoad: Person[] = [];
  /** The ones they stop for: at crossings with stripes, and on them. */
  readonly atStripes: Person[] = [];
  /** Where somebody has just cried out. The sound takes them away. */
  readonly cries: { x: number; z: number; look: number }[] = [];
  /** Where people work today. */
  posts: readonly Post[] = [];
  private crew = new Map<Post, Person>();
  /** Trams nearby. */
  trams: readonly Tram[] = [];
  /** How many at most, and how far away. */
  most = 80;
  reach = 110;
  /** How many more sit at tables and stand at carts, at most. */
  guests = 32;
  /** Less at night. */
  busy = 1;
  /** How busy the parts of the city are, and the hour. */
  bustle?: Bustle;
  hour = 13;
  /** How many stars the player has in this quarter. The more, the more people wave. */
  known = 0;
  /** In the rain nobody sits outside, and those without an umbrella hurry. */
  rain = false;
  /** For the tests: how often the last resort was needed, and jumps into houses. */
  pushed = 0; dived = 0;
  readonly walks: Walks;
  private walls: WallMap;
  private surface: Surface;
  private random: () => number;
  private crowds: Crowd[];
  private pool: number[] = [];
  private sums: number[] = [];
  private poolAt = { x: Infinity, z: 0, reach: 0, hour: 0 };
  /** How busy it is around the player, 0 to 1. */
  private lively = 0;
  /** How far away the last people really are. */
  range = 110;
  private wanted = 0;
  private cafes?: Cafes;
  private wait = 0;
  private turn = 0;
  /** How much of the track those see who walk. */
  private soon = 0;
  /** Where the car will be, every tenth of a second: x, z, and its direction. */
  private track: number[][] = [];

  /** crowds: places where more people are around. */
  constructor(walks: Walks, surface: Surface, walls: WallMap, crowds: Crowd[], random: () => number, cafes?: Cafes) { this.cafes = cafes; this.walks = walks; this.surface = surface; this.walls = walls; this.crowds = crowds; this.random = random; }

  /** seen: whether the player can see a place, so that nobody appears there. */
  step(dt: number, car: Driver, cars: readonly Vehicle[], parked: readonly ParkedCar[], seen: (x: number, y: number, z: number) => boolean) {
    if (dt <= 0) return;
    const { all } = this, { target } = this;
    this.range += Math.max(-4 * dt, Math.min(4 * dt, target - this.range)); // slowly, or some would vanish
    this.gather(car);
    let walkers = this.walkers;
    for (let i = all.length - 1; i >= 0; i--) {
      const p = all[i], d = Math.hypot(p.x - car.x, p.z - car.z), many = !p.seat && !p.waits && walkers > this.wanted + 6;
      if (d <= this.range + 6 && !(p.lost > 2 && (d > 45 || !seen(p.x, p.y, p.z))) && !(many && (d > this.range - 2 || !seen(p.x, p.y, p.z)))) continue;
      if (!p.seat) walkers--;
      this.remove(i);
    }
    for (let i = 0; i < 4 && this.walkers < this.wanted; i++) this.add(car, seen);
    if ((this.wait -= dt) <= 0) { this.wait = 0.25; this.invite(car, seen); this.employ(car, seen); }
    this.foresee(car);
    this.onRoad.length = this.atStripes.length = 0;
    for (const p of all) {
      if (car.bees) this.flee(p, car);
      this.watch(p, car);
      for (const t of this.trams) this.rails(p, t);
      this.act(p, dt, car, cars);
      this.move(p, dt, car, cars, parked);
      if (p.onRoad) this.onRoad.push(p);
      if (p.stripes) this.atStripes.push(p);
    }
  }

  fill(car: Driver) {
    this.all.length = this.onRoad.length = this.atStripes.length = 0;
    this.poolAt.x = Infinity;
    this.gather(car); this.range = this.target; this.poolAt.x = Infinity; this.gather(car);
    for (let i = 0; i < this.wanted * 6 && this.walkers < this.wanted; i++) this.add(car, (x, _, z) => Math.hypot(x - car.x, z - car.z) < 5);
    for (const s of this.cafes?.all ?? []) for (const q of s.seats) q.taken = false;
    this.invite(car, () => false, Infinity);
    this.crew.clear();
    this.employ(car, () => false);
  }
  /** Those who work on the roads around the player. */
  private employ(car: Driver, seen: (x: number, y: number, z: number) => boolean) {
    if (!this.most) return;
    this.posts.forEach((post, i) => {
      const { x, y, z, yaw } = post, d = Math.hypot(x - car.x, z - car.z), before = this.crew.get(post);
      if (d > this.range || (before && this.all.includes(before)) || (d < this.range - FADE && seen(x, y, z))) return;
      const p = this.meet(worker(i % 7), x, y, z);
      if (!p) return;
      Object.assign(p, { x, y, z, yaw, post });
      this.crew.set(post, p);
    });
  }
  private get walkers() { let n = 0; for (const p of this.all) if (!p.seat) n++; return n; }

  /** Brings guests to the tables and carts around the player, the closest first. looks: how many places it may look at in one go, which takes time. */
  private invite(car: Driver, seen: (x: number, y: number, z: number) => boolean, looks = 6) {
    const { all, random, range: reach } = this, most = Math.round(this.guests * (1 + SEATED * this.lively)), share = TABLES * Math.min(1, 0.3 + 0.7 * this.busy);
    if (!this.cafes || this.rain) return;
    let here = all.length - this.walkers;
    const near = this.cafes.within(car.x, car.z, reach).map((s) => ({ s, d: Math.hypot(s.x - car.x, s.z - car.z) })).filter(({ s, d }) => d < reach && Math.abs(s.y - car.y) < 25).sort((a, b) => a.d - b.d);
    const open = near.map(({ s, d }) => {
      const first = s.seats.reduce((a, b) => (b.luck < a.luck ? b : a)); // nobody lays a table for no one
      const seats = s.luck > (isCart(s.kind) ? 0.35 + 0.65 * this.busy : share) ? [] : s.seats.filter((q) => !q.taken && (q.sells || (q.sits && q === first) || q.luck < (q.sits ? CHAIRS : CUSTOMERS)) && q.on.every((t) => !t.down));
      return { s, d, seats, close: d < reach - FADE };
    }).filter((o) => o.seats.length);
    // nobody appears before the player's eyes. The places close by take turns
    const every = Math.ceil(open.filter((o) => o.close).length / looks), turn = this.turn++;
    let n = 0;
    for (const { s, d, seats, close } of open) {
      if (close && (n++ + turn) % every) continue;
      if (here >= most && !all.some((p) => p.state === 'guest' && Math.hypot(p.x - car.x, p.z - car.z) > d + 25)) return;
      if (close && seen(s.x, s.y, s.z)) continue;
      for (const q of seats) {
        if (here >= most) { // instead of the one who is furthest away
          let i = -1, far = d + 25;
          all.forEach((p, k) => { const away = Math.hypot(p.x - car.x, p.z - car.z); if (p.state === 'guest' && away > far) { far = away; i = k; } });
          if (i < 0 || (far < reach - FADE && seen(all[i].x, all[i].y, all[i].z))) return;
          this.remove(i); here--;
        }
        const p = new Person(NOWHERE, NOWHERE, 1, 0.3 + 0.6 * random(), 1.05 + 0.5 * random(), Math.floor(random() * LOOKS));
        Object.assign(p, { x: q.x, y: q.y, z: q.z, yaw: q.yaw, state: 'guest', seat: q, sit: q.sits ? 1 : 0, chatting: random() < 0.5, time: 5 * random(), stride: random() });
        q.taken = true; here++;
        all.push(p);
      }
    }
  }
  /** Somebody will not come back to their table. */
  private leave(p: Person) { if (p.seat) { p.seat.taken = false; p.seat = null; } }

  /** Somebody who waits at this door for the player. Nobody if there is no pavement. */
  meet(look: number, x: number, y: number, z: number): Person | null {
    const { walks } = this, at = { x: 0, z: 0 };
    let best: Place | null = null, least = 9;
    for (const e of walks.within(x - 14, z - 14, x + 14, z + 14)) for (const s of [-1, 1]) for (const q of walks.open(e) ? walks.side(e, s) : []) {
      if (!q || Math.abs(q.y - y) > 2) continue;
      walks.spot(q, 0.8, at);
      const d = Math.hypot(at.x - x, at.z - z);
      if (d < least) { least = d; best = q; }
    }
    if (!best) return null;
    const p = new Person(best, best, 1, 0.8, 1.2, look);
    walks.spot(best, 0.8, at);
    p.x = at.x; p.z = at.z; p.y = best.y; p.state = 'stand'; p.time = Infinity; p.waits = true;
    this.all.unshift(p);
    return p;
  }
  /** The package has arrived, or will never come. */
  part(p: Person, seconds: number) { p.waits = false; if (p.state === 'stand') p.time = seconds; }

  private remove(i: number) {
    const [gone] = this.all.splice(i, 1);
    this.leave(gone);
    for (const p of this.all) if (p.friend === gone) { p.friend = null; if (p.state === 'stand') p.time = 1 + 3 * this.random(); else this.settle(p); }
  }

  // ---------------------------------------------------------------- who is where
  /** People per metre of street, at this hour. */
  private density(e: number, x: number, z: number, lively: number) {
    const zone = this.walks.zone(e), kind = zone < 0 ? this.walks.roads.kinds[e] : 1;
    let many = kind ? 0.012 : 0.006;
    for (const c of this.crowds) { const d2 = (c.x - x) ** 2 + (c.z - z) ** 2; if (d2 < 640000) many += 0.075 * c.many * Math.exp(-d2 / 65000); }
    many = Math.min(0.16, many);
    const usual = zone < 0 ? many * (kind > 2 ? 1.3 : 1) : Math.max(LIVELY[zone][1], many * LIVELY[zone][0]);
    return usual * this.busy + lively * BUSTLE * (zone < 0 ? (kind ? 1 : 0.3) : 0.65 * LIVELY[zone][0]);
  }

  /** How far away the last people should be. */
  private get target() { return Math.max(Math.min(NEAREST, this.reach), this.reach * (1 - CLOSER * this.lively)); }

  /** The streets around the player, and how many people belong there. */
  private gather(car: Driver) {
    const x = car.x + car.vx * 2.5, z = car.z + car.vz * 2.5, { range: reach, hour, bustle } = this;
    if (Math.hypot(x - this.poolAt.x, z - this.poolAt.z) < 15 && Math.abs(this.poolAt.reach - reach) < 4 && Math.abs(hour - this.poolAt.hour) < 0.15) return;
    this.poolAt = { x, z, reach, hour };
    this.pool.length = this.sums.length = 0;
    const sum = [0, 0]; // beside streets, and where no cars go
    for (const e of this.walks.within(car.x - reach, car.z - reach, car.x + reach, car.z + reach)) {
      if (!this.walks.open(e)) continue;
      const [x0, , z0, x1, , z1] = this.walks.ends(e), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (Math.hypot(mx - car.x, mz - car.z) > reach) continue;
      const long = Math.hypot(x0 - x1, z0 - z1), here = bustle?.at(mx, mz, hour) ?? 0, many = long * this.density(e, mx, mz, here);
      this.pool.push(e); this.sums.push(many); sum[this.walks.zone(e) < 0 ? 0 : 1] += many;
    }
    const at = (dx: number, dz: number) => bustle?.at(car.x + dx, car.z + dz, hour) ?? 0;
    this.lively = (2 * at(0, 0) + at(35, 0) + at(-35, 0) + at(0, 35) + at(0, -35)) / 6;
    const most = Math.round(this.most * (1 + MORE * this.lively)), scale = this.most / 80, [streets, zones] = sum, all = streets + zones;
    this.wanted = Math.min(most, Math.round(all * scale));
    // when there cannot be enough people for everything
    const share = Math.max(streets / all, Math.min((streets * scale) / most, PAVEMENTS)), less = all * scale > most && zones && share ? (streets * (1 - share)) / (share * zones) : 1;
    for (let i = 0, at = 0; i < this.pool.length; i++) this.sums[i] = at += this.sums[i] * (this.walks.zone(this.pool[i]) < 0 ? 1 : less);
  }

  private add(car: Driver, seen: (x: number, y: number, z: number) => boolean) {
    const { random, walks } = this;
    if (!this.pool.length) return;
    const pick = random() * this.sums[this.sums.length - 1];
    let lo = 0, hi = this.sums.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.sums[m] < pick) lo = m + 1; else hi = m; }
    const list = walks.side(this.pool[lo], random() < 0.5 ? -1 : 1), from = list[Math.floor(random() * list.length)];
    if (!from || !this.roomy(from)) return;
    const d = Math.hypot(from.x - car.x, from.z - car.z);
    if (d > this.range || (d < this.range - FADE && seen(from.x, from.y, from.z))) return;
    if (this.all.some((o) => Math.hypot(o.x - from.x, o.z - from.z) < 1.5)) return;
    const way = random() < 0.5 ? -1 : 1, p = new Person(from, from, way, 0.1 + 0.85 * random(), 1.05 + 0.5 * random(), Math.floor(random() * LOOKS)), at = walks.spot(from, p.share, { x: 0, z: 0 });
    p.x = at.x; p.z = at.z; p.y = from.y; p.stride = random();
    if (this.rain && !umbrella(p.look)) p.pace *= 1.4;
    this.onwards(p);
    if (p.link) p.state = 'wait';
    p.yaw = Math.atan2(-(p.to.x - p.x), -(p.to.z - p.z));
    this.all.push(p);
    const kind = random();
    if (kind < 0.3 && this.walkers < this.wanted) this.join(p, 1); // two who walk together
    else if (kind < (this.rain ? 0.34 : 0.42) && from.room > 0.4) { // a few who stand and talk
      p.state = 'stand'; p.time = 25 + 70 * random(); p.chatting = true; p.share = Math.max(p.share, 0.6);
      p.yaw = Math.atan2(-from.nz, from.nx);
      for (let i = 1; i <= (random() < 0.3 ? 2 : 1); i++) this.join(p, i);
    } else if (kind < 0.5 && !this.rain) { p.state = 'stand'; p.time = 4 + 20 * random(); }
  }
  /** Whether the pavement goes on for a while, so that nobody walks up and down a tiny piece. */
  private roomy(from: Place) {
    let n = 1;
    for (const first of [1, -1]) {
      let p = from, way = first;
      for (let i = 0; i < 4; i++) { const q = this.walks.next(p, way); if (!q) break; way = this.walks.way(p, q, way); p = q; n++; }
      if (n < 5 && this.walks.links(p).length > 1) n += 2;
    }
    return n >= 5;
  }
  private join(p: Person, place: number) {
    const o = new Person(p.from, p.to, p.way, p.share, p.pace, Math.floor(this.random() * LOOKS));
    o.friend = p; o.place = place; o.state = p.state; o.chatting = p.chatting = true; o.stride = p.stride + 0.3; o.y = p.y;
    const t = this.beside(o, p);
    o.x = t.x; o.z = t.z; o.yaw = t.yaw ?? p.yaw;
    if (this.free(p.x, p.z, o.x - p.x, o.z - p.z, p.y).far >= 1) this.all.push(o);
  }

  /** Where somebody belongs who is with a friend. */
  private beside(o: Person, p: Person): { x: number; z: number; yaw?: number } {
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    if (p.state === 'stand') { const a = p.yaw + (o.place === 1 ? 0 : 0.95), x = p.x - Math.sin(a) * 0.85, z = p.z - Math.cos(a) * 0.85; return { x, z, yaw: Math.atan2(x - p.x, z - p.z) }; }
    // side by side where the pavement is wide enough, or else behind
    if (p.to.room > 0.55 || p.state === 'cross') { const right = p.share > 0.5 === (c * p.to.nx - s * p.to.nz > 0) ? -1 : 1; return { x: p.x + c * 0.58 * right, z: p.z - s * 0.58 * right }; }
    return { x: p.x + s * 0.8, z: p.z + c * 0.8 };
  }

  // ---------------------------------------------------------------- where to
  /** Picks the next place. */
  private onwards(p: Person) {
    this.choose(p);
    // along the kerb where a corner of a house is in the way
    if (p.share > 0.1 && this.blocked(p)) {
      p.share = 0.01; p.aside = 3;
      // in a wide street it can be far to the kerb: go there first
      if (p.from.room > 1 && this.blocked(p)) { p.to = p.from; p.link = null; }
    }
  }
  /** Whether a wall is in the way to the next place. */
  private blocked(p: Person) { const t = this.walks.spot(p.to, p.share, { x: 0, z: 0 }); return this.free(p.x, p.z, (t.x - p.x) * 1.05, (t.z - p.z) * 1.05, p.y).far < 1; }
  private choose(p: Person) {
    const { walks, random } = this, { over } = p.from;
    p.link = null;
    if (over) {
      if (p.to !== over.to) { p.link = over; p.to = over.to; return; }
      p.way = random() < 0.5 ? 1 : -1; // on the other side
      if (!walks.next(p.from, p.way)) p.way = -p.way;
    } else {
      const gate = walks.gate(p.from);
      if (gate && gate !== p.to && random() < OVER + (FEWER - OVER) * this.lively) { p.to = gate; return; }
    }
    const on = walks.next(p.from, p.way);
    if (on) { p.way = walks.way(p.from, on, p.way); p.to = on; return; }
    // a corner: around it, or over the street
    let sum = 0;
    const links = walks.links(p.from), weigh = (l: Link) => (l.cross < 0.8 ? 1 : l.cross < 9 ? 0.5 : 0.25) * (l.to === p.to ? 0.05 : 1);
    for (const l of links) sum += weigh(l);
    let pick = random() * (sum + 0.02);
    for (const l of links) if ((pick -= weigh(l)) <= 0) {
      const { to } = l, ahead = this.along(to), same = ahead.x * (to.x - p.from.x) + ahead.z * (to.z - p.from.z), way = Math.abs(same) < l.long * 0.25 ? (random() < 0.5 ? 1 : -1) : same > 0 ? 1 : -1;
      p.way = walks.next(to, way) || !walks.next(to, -way) ? way : -way;
      p.to = to;
      if (l.cross >= 0.8) p.link = l;
      return;
    }
    p.way = -p.way;
    p.to = walks.next(p.from, p.way) ?? p.from;
  }
  /** Which way the numbers of the places go. */
  private along(p: Place) { return { x: p.nz * p.side, z: -p.nx * p.side }; }

  /** Finds the way back after a jump. */
  private settle(p: Person) {
    if (p.seat) { // back to the table, if it still stands
      const { x, z, on } = p.seat;
      if (p.lost < 2 && on.every((t) => !t.down) && this.free(p.x, p.z, x - p.x, z - p.z, p.y).far >= 1) { p.state = 'home'; p.best = Infinity; p.held = 0; p.lost++; return; }
      this.leave(p);
      p.lost = 0;
    }
    const { walks } = this, at = { x: 0, z: 0 };
    let best: Place | null = null, least = 14;
    for (const e of walks.within(p.x - 12, p.z - 12, p.x + 12, p.z + 12)) for (const s of [-1, 1]) for (const q of walks.side(e, s)) {
      if (!q || Math.abs(q.y - p.y) > 2) continue;
      walks.spot(q, p.share, at);
      const d = Math.hypot(at.x - p.x, at.z - p.z);
      if (d >= least) continue;
      const dx = at.x - p.x, dz = at.z - p.z, sx = (-dz / (d || 1)) * SIZE, sz = (dx / (d || 1)) * SIZE;
      if (this.free(p.x + sx, p.z + sz, dx, dz, p.y).far >= 1 && this.free(p.x - sx, p.z - sz, dx, dz, p.y).far >= 1) { least = d; best = q; }
    }
    p.friend = null; p.chatting = false; p.link = null; p.lost++;
    if (!best) { p.state = 'stand'; p.time = 3; return; }
    p.from = p.to = best; p.best = Infinity; p.held = 0;
    p.state = 'home';
  }

  /** How far one gets in a direction before a wall (1: all the way), and whether that wall is a house. */
  private free(x: number, z: number, dx: number, dz: number, y: number) {
    let far = 1, house = false;
    this.walls.near(x + dx / 2, z + dz / 2, Math.hypot(dx, dz) / 2 + 0.1, (x0, z0, x1, z1, bottom, top) => {
      if (y + 0.5 < bottom || y + 0.4 > top) return;
      const ex = x1 - x0, ez = z1 - z0, det = dx * ez - dz * ex;
      if (Math.abs(det) < 1e-9) return;
      const t = ((x0 - x) * ez - (z0 - z) * ex) / det, s = ((x0 - x) * dz - (z0 - z) * dx) / det;
      if (t >= 0 && t < far && s >= 0 && s <= 1) { far = t; house = top > y + 2.4; }
    });
    return { far, house };
  }

  // ---------------------------------------------------------------- getting out of the way
  private foresee(car: Driver) {
    const v = Math.hypot(car.vx, car.vz), long = car.horn ? WARNED : AHEAD, turn = Math.max(-1.5, Math.min(1.5, car.turn));
    this.track.length = this.soon = 0;
    if (v < 0.6) return;
    let x = car.x, z = car.z, a = Math.atan2(-car.vx, -car.vz);
    for (let t = 0; t <= long + SOONER; t += TICK) {
      if (t <= long) this.soon++;
      const dx = -Math.sin(a), dz = -Math.cos(a);
      this.track.push([x, z, dx, dz]);
      x += dx * v * TICK; z += dz * v * TICK; a += turn * TICK * Math.exp(-t);
    }
  }

  /** Looks out for the car. */
  private watch(p: Person, car: Driver) {
    if (p.state === 'inside') return;
    const v = Math.hypot(car.vx, car.vz), dx = p.x - car.x, dz = p.z - car.z, d = Math.hypot(dx, dz), set = p.state === 'guest' ? p.seat!.set : null;
    if (!this.track.length || d > 5 + v * ((car.horn ? WARNED : AHEAD) + (set ? SOONER : 0)) || Math.abs(p.y - car.y) > 2.5) return;
    const near = car.wide + ROOM, long = car.long + 0.5 + v * TICK;
    for (let i = 0; i < (set ? this.track.length : this.soon); i++) {
      const [x, z, ax, az] = this.track[i], rx = p.x - x, rz = p.z - z, along = rx * ax + rz * az, side = rx * -az + rz * ax;
      // everybody at a table gets up when the car comes for it
      const table = set && Math.abs((set.x - x) * ax + (set.z - z) * az) < long && Math.abs((set.x - x) * -az + (set.z - z) * ax) < car.wide + TABLE;
      if ((Math.abs(along) > long || Math.abs(side) > near) && !table) continue;
      this.jump(p, -az, ax, side, near, Math.max(0.05, i * TICK), v);
      return;
    }
  }

  /** Runs away from the bees: straight away from the car if nothing is in the way, or else more to the side. */
  private flee(p: Person, car: Driver) {
    const dx = p.x - car.x, dz = p.z - car.z, d = Math.hypot(dx, dz);
    if (p.state === 'inside' || d > BEES || d < 0.1 || Math.abs(p.y - car.y) > 2.5) return;
    const open = (x: number, z: number) => this.free(p.x, p.z, x * 1.6, z * 1.6, p.y).far >= 1;
    if (p.state !== 'flee') {
      p.state = 'flee'; p.time = 0;
      if (this.cries.length < 4 && this.random() < CRY) this.cries.push({ x: p.x, z: p.z, look: p.look });
    } else if (open(p.fx, p.fz) && p.fx * dx + p.fz * dz > 0) { p.safe = 0; return; }
    p.fx = dx / d; p.fz = dz / d; p.safe = 0; p.rush = FROM_BEES;
    const side = (p.look % 2) * 2 - 1;
    for (const a of [0, 0.7, -0.7, 1.3, -1.3]) {
      const s = Math.sin(a * side), c = Math.cos(a), x = (dx * c - dz * s) / d, z = (dx * s + dz * c) / d;
      if (open(x, z)) { p.fx = x; p.fz = z; return; }
    }
  }

  /** Looks out for a tram, which cannot go anywhere else. */
  private rails(p: Person, t: Tram) {
    if (p.state === 'inside' || t.speed < 0.4) return;
    const { claim } = t, near = t.half + ROOM, last = Math.min(claim.length, 3 * Math.ceil((t.speed * TRAM + 2) / 2));
    for (let k = 0; k + 3 < last; k += 3) {
      const rx = p.x - claim[k], rz = p.z - claim[k + 2];
      if (Math.abs(rx) > 3 || Math.abs(rz) > 3 || Math.abs(p.y - claim[k + 1]) > 2.5) continue;
      const ex = claim[k + 3] - claim[k], ez = claim[k + 5] - claim[k + 2], l = Math.hypot(ex, ez) || 1, side = (rx * -ez + rz * ex) / l, along = (rx * ex + rz * ez) / l;
      if (Math.abs(side) > near || along < -0.5 || along > 2) continue;
      this.jump(p, -ez / l, ex / l, side, near, Math.max(0.05, (k / 1.5) / t.speed), t.speed);
      return;
    }
  }
  /** Whether somebody would step in front of a tram, or walk into its side. */
  private stops(p: Person, wx: number, wz: number): boolean {
    for (const t of this.trams) {
      const { claim } = t, keep = t.half + ROOM + 0.1;
      if (Math.abs(p.x - t.x) > claim.length + t.long || Math.abs(p.z - t.z) > claim.length + t.long) continue;
      const closer = (x: number, z: number, y: number) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); return d < keep + 0.5 && Math.abs(y - p.y) < 2.5 && dx * wx + dz * wz > 0.2 * d; };
      for (let k = 0; k < claim.length; k += 3) if (closer(claim[k], claim[k + 2], claim[k + 1])) return true;
      if (t.speed > 0.2) for (const o of t.parts) for (let s = -o.long; s <= o.long; s += 1.2) if (closer(o.x - Math.sin(o.yaw) * s, o.z - Math.cos(o.yaw) * s, o.y)) return true;
    }
    return false;
  }

  /** Jumps aside. (sx, sz): to the right of the car's way. side: how far to the right of it somebody is. */
  private jump(p: Person, sx: number, sz: number, side: number, near: number, soon: number, v: number) {
    const goes = p.state === 'flee' && Math.abs(side) < near * 0.8 ? Math.sign(p.fx * sx + p.fz * sz) || 1 : Math.sign(side) || (this.random() < 0.5 ? -1 : 1);
    const need = (s: number) => Math.max(p.seat ? 0.9 : 0, near - side * s) + 0.15, room = (s: number) => this.free(p.x, p.z, sx * s * (need(s) + SIZE), sz * s * (need(s) + SIZE), p.y);
    let s = goes;
    const here = room(s);
    if (here.far < 1) {
      // a wall is in the way: over to the other side if there is time, or else through the nearest door
      const there = room(-s);
      if (there.far >= 1 && need(-s) / FASTEST < soon * 0.8) s = -s;
      else if (!here.house && (there.far >= 1 || there.house)) s = -s;
    }
    if (p.state !== 'flee') {
      p.state = 'flee'; p.time = 0;
      if (v > 5 && soon < 1 && this.cries.length < 4) this.cries.push({ x: p.x, z: p.z, look: p.look });
    }
    p.fx = sx * s; p.fz = sz * s; p.safe = 0;
    p.rush = Math.max(v < 2.5 ? 1.8 : 3, Math.min(FASTEST, need(s) / Math.max(0.08, soon - 0.15)));
  }

  // ---------------------------------------------------------------- everyday life
  private greet(p: Person, dt: number, car: Driver) {
    if (p.wave > 0) { p.wave = p.state === 'flee' || p.state === 'shock' ? 0 : p.wave - dt; return; }
    if (p.saw || !this.known || p.waits || p.post || p.fear > 0.05 || (p.state !== 'walk' && p.state !== 'stand' && p.state !== 'guest' && p.state !== 'wait')) return;
    const dx = car.x - p.x, dz = car.z - p.z, d = Math.hypot(dx, dz);
    // those who look the other way do not see the car
    if (d > 24 || d < 3 || Math.abs(car.y - p.y) > 3 || -(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) < -0.15 * d) return;
    p.saw = true;
    if (this.random() < GREET[this.known]) p.wave = WAVE * (0.8 + 0.5 * this.random());
  }

  private act(p: Person, dt: number, car: Driver, cars: readonly Vehicle[]) {
    this.greet(p, dt, car);
    p.time += p.state === 'stand' || p.state === 'inside' || p.state === 'shock' ? -dt : dt;
    const f = p.friend;
    switch (p.state) {
      case 'walk': case 'cross': case 'home': {
        if (f) break;
        const t = this.next(p), d = Math.hypot(t.x - p.x, t.z - p.z);
        // nobody pushes against something for ever
        if (d < p.best - 0.12) { p.best = d; p.held = 0; } else p.held += dt;
        if (p.held > 3) { p.held = 0; p.best = Infinity; p.share = this.random(); if (p.state === 'walk') { p.way = -p.way; p.from = p.to; p.to = this.walks.next(p.from, p.way) ?? p.from; } else { this.settle(p); break; } }
        if (d > (p.seat ? 0.2 : p.to.links ? 0.35 : 0.5)) break;
        if (p.seat) { p.state = 'guest'; p.time = 0; p.lost = 0; break; } // sits down again
        if (p.waits) { p.state = 'stand'; p.time = Infinity; p.lost = 0; break; } // back at the door
        if (p.state === 'walk') p.lost = 0;
        p.state = 'walk'; p.best = Infinity; p.held = 0;
        const before = p.from;
        p.from = p.to;
        p.to = before; // so that it does not turn round at once
        this.onwards(p);
        if (p.link) { p.state = 'wait'; p.time = 0; }
        else if (this.random() < 0.012) { p.state = 'stand'; p.time = 3 + 9 * this.random(); }
        break;
      }
      case 'guest':
        if (p.seat!.on.some((t) => t.down)) { p.state = 'shock'; p.time = 0.8 + 1.4 * this.random(); } else if (p.time > 5) { p.time = 0; p.chatting = this.random() < 0.55; }
        break;
      case 'wait':
        if (f) break;
        if (p.time > 0.4 && p.link && this.mayCross(p, car, cars)) { p.state = 'cross'; p.time = 0; }
        else if (p.time > 14) { p.state = 'walk'; p.time = 0; p.way = -p.way; p.link = null; p.to = this.walks.next(p.from, p.way) ?? p.from; } // another way, then
        break;
      case 'stand':
        if (p.time < 0 && !f && p.lost) { this.settle(p); break; }
        if (p.time < 0 && !f) { p.chatting = this.all.some((o) => o.friend === p); p.state = p.link ? 'wait' : 'walk'; p.time = 0; }
        break;
      case 'flee':
        p.safe += dt;
        if (p.safe > (p.seat ? 0.7 : 0.3)) { p.state = 'shock'; p.time = 0.8 + 1.4 * this.random(); }
        break;
      case 'shock':
        if (p.time < 0) this.settle(p);
        break;
      case 'inside':
        if (p.time < 0 && Math.hypot(p.x - car.x, p.z - car.z) > 6) { p.x -= p.fx * 1.1; p.z -= p.fz * 1.1; this.settle(p); }
        break;
    }
    if (f) {
      if (f.state === 'walk' || f.state === 'cross' || f.state === 'stand' || f.state === 'wait') { if (p.state !== 'flee' && p.state !== 'shock' && p.state !== 'home' && p.state !== 'inside') p.state = f.state; }
      if (Math.hypot(f.x - p.x, f.z - p.z) > 7 && p.state !== 'flee' && p.state !== 'inside') this.settle(p);
    }
    p.leap = Math.max(0, p.leap - dt / 0.4);
    p.sit += ((p.state === 'guest' && p.seat!.sits ? 1 : 0) - p.sit) * (1 - Math.exp(-dt / (p.state === 'guest' ? 0.18 : 0.045)));
    p.fear += ((p.state === 'flee' ? 1 : p.state === 'shock' ? 0.45 : 0) - p.fear) * (1 - Math.exp(-dt / (p.state === 'flee' ? 0.06 : 0.35)));
  }

  /** Whether there is time to cross. After a long wait, and where there are stripes, it is enough that the cars can stop. */
  private mayCross(p: Person, car: Driver, cars: readonly Vehicle[]): boolean {
    const { to, long, stripes } = p.link!, dx = (to.x - p.x) / long, dz = (to.z - p.z) / long, need = long / (p.pace * 1.15) + SPARE, bold = p.time > 6;
    const reach = (x: number, z: number) => { const s = Math.max(0, Math.min(long, (x - p.x) * dx + (z - p.z) * dz)); return Math.hypot(p.x + dx * s - x, p.z + dz * s - z); };
    for (const c of cars) {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d > 60 || Math.abs(c.y - p.y) > 3) continue;
      if (stripes && c.gave > TURN && !c.blocker && c.zebras.some((z) => stripes.includes(z.c))) return false; // its turn
      if (c.speed < 0.4 && reach(c.x, c.z) > c.long + 0.5) continue; // it waits
      if (c.speed >= 0.4 && reach(c.x, c.z) < c.long + 0.6) return false; // it is passing
      for (let i = 0; i < c.known; i++) {
        if (reach(c.ahead[i * 2], c.ahead[i * 2 + 1]) > 1.7) continue;
        const gap = i * 2 - c.long, soon = gap / Math.max(1.5, c.speed);
        if (bold || stripes ? gap > (bold ? 0 : -2 * c.long) && gap < 2.5 + (c.speed * c.speed) / (stripes ? 5 : 7) : soon < need) return false;
        break;
      }
    }
    for (const t of this.trams) {
      if (Math.abs(t.x - p.x) > 90 || Math.abs(t.z - p.z) > 90 || Math.abs(t.y - p.y) > 4) continue;
      for (let k = 0; k < t.claim.length; k += 3) if (reach(t.claim[k], t.claim[k + 2]) < t.half + ROOM) return false;
      if (t.parts.some((o) => reach(o.x, o.z) < o.long)) return false;
    }
    // the player: never step out in front of them
    const v = Math.hypot(car.vx, car.vz);
    if (v > 1 && Math.abs(car.y - p.y) < 3) for (let t = 0; t < need + 0.5; t += 0.2) if (reach(car.x + car.vx * t, car.z + car.vz * t) < 2.6) return false;
    return v > 1 || reach(car.x, car.z) > 2.8;
  }

  /** The point that somebody walks to now. */
  private next(p: Person): { x: number; z: number } { return p.seat ?? this.walks.spot(p.to, p.share, { x: 0, z: 0 }); }

  private move(p: Person, dt: number, car: Driver, cars: readonly Vehicle[], parked: readonly ParkedCar[]) {
    if (p.state === 'inside') { p.vx = p.vz = 0; return; }
    if (p.state === 'guest') {
      const q = p.seat!, k = 1 - Math.exp(-dt / 0.15);
      p.vx = p.vz = p.going = 0;
      p.x += (q.x - p.x) * k; p.y += (q.y - p.y) * k; p.z += (q.z - p.z) * k;
      let a = q.yaw - p.yaw; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI; p.yaw += a * k;
      const { x, z } = p;
      this.out(p, car, true);
      if (p.x !== x || p.z !== z) { p.state = 'shock'; p.time = 0.8 + 1.4 * this.random(); } // a slow car has pushed them off
      return;
    }
    let wx = 0, wz = 0, facing: number | null = null, quick = 0.18;
    const near = Math.hypot(p.x - car.x, p.z - car.z), f = p.friend;
    if (p.state === 'flee') { const k = p.safe > 0.12 ? (p.seat ? 0.75 : 0.4) : 1; wx = p.fx * p.rush * k; wz = p.fz * p.rush * k; quick = 0.05; }
    else if (p.state === 'shock') { facing = Math.atan2(p.x - car.x, p.z - car.z); quick = 0.1; }
    else if (f && p.state !== 'home') {
      const t = this.beside(p, f), dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz), v = Math.min(2.4, d * 2.2);
      if (d > 0.05) { wx = (dx / d) * v; wz = (dz / d) * v; }
      if (f.state === 'walk' || f.state === 'cross') { wx += f.vx; wz += f.vz; const l = Math.hypot(wx, wz); if (l > 2.6) { wx *= 2.6 / l; wz *= 2.6 / l; } }
      if (d < 0.35) facing = t.yaw ?? f.yaw;
    } else if (p.state === 'walk' || p.state === 'cross' || p.state === 'home') {
      const t = this.next(p), dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz) || 1, v = p.pace * (p.state === 'cross' ? 1.25 : 1);
      wx = (dx / d) * v; wz = (dz / d) * v;
    } else if (p.waits && p.state === 'stand') { facing = p.post?.yaw ?? Math.atan2(p.x - car.x, p.z - car.z); p.chatting = !!p.post || near < 22; }
    else if (p.state === 'wait' && p.link) facing = Math.atan2(p.x - p.link.to.x, p.z - p.link.to.z);
    if ((wx || wz) && p.state !== 'flee' && this.trams.length && this.stops(p, wx, wz)) { wx = wz = 0; p.held = 0; }
    const straight = wx;
    if (p.state !== 'flee' && near < 60) [wx, wz] = this.around(p, wx, wz, car, cars, parked);
    if (wx !== straight || f) p.aside = 0.6;
    else if ((p.aside -= dt) <= 0 && p.aside > -dt && (p.state === 'walk' || p.state === 'cross') && this.blocked(p)) p.aside = 0.6; // still behind a corner
    const k = 1 - Math.exp(-dt / quick);
    p.vx += (wx - p.vx) * k; p.vz += (wz - p.vz) * k;
    let mx = p.vx * dt, mz = p.vz * dt;
    if (p.aside > 0 && (p.state === 'walk' || p.state === 'cross' || p.state === 'stand' || p.state === 'wait')) {
      const l = Math.hypot(mx, mz) || 1e-6, { far } = this.free(p.x, p.z, (mx / l) * (l + SIZE), (mz / l) * (l + SIZE), p.y);
      if (far < 1) { const room = Math.max(0, far * (l + SIZE) - SIZE) / l; mx *= room; mz *= room; }
    }
    if (p.state === 'flee' || p.state === 'home' || p.state === 'shock') {
      const l = Math.hypot(mx, mz);
      if (l > 1e-4) {
        const ux = mx / l, uz = mz / l, { far, house } = this.free(p.x, p.z, ux * (l + SIZE), uz * (l + SIZE), p.y);
        if (far < 1) {
          if (house && p.state === 'flee' && p.safe < 0.1) { this.dive(p, ux, uz); return; }
          const room = Math.max(0, far * (l + SIZE) - SIZE);
          mx = ux * room; mz = uz * room;
        }
        const h = this.surface.surface(p.x + mx, p.z + mz, p.y + 1);
        if (Math.abs(h - p.y) < 0.9) p.y += (h - p.y) * (1 - Math.exp(-dt / 0.05)); else mx = mz = 0; // not over an edge
      }
    } else if (p.state !== 'stand' && p.state !== 'wait') {
      // between two places, the ground is as good as straight
      const a = p.from, b = p.to, ex = b.x - a.x, ez = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.z - a.z) * ez) / (ex * ex + ez * ez || 1))), y = f ? f.y : a.y + (b.y - a.y) * t;
      p.y += (y - p.y) * (1 - Math.exp(-dt / 0.15));
    }
    p.x += mx; p.z += mz;
    this.out(p, car, true);
    for (const c of cars) if (Math.abs(c.x - p.x) < c.long + 2 && Math.abs(c.z - p.z) < c.long + 2) this.out(p, c, false); // some cut the corner
    for (const t of this.trams) for (const o of t.parts) if (!o.hidden && Math.abs(o.x - p.x) < o.long + 1 && Math.abs(o.z - p.z) < o.long + 1) this.out(p, o, false);
    // the legs go by how far somebody really gets, in the direction they look
    const v = p.speed;
    p.going = dt > 0 ? -(mx * Math.sin(p.yaw) + mz * Math.cos(p.yaw)) / dt : 0;
    p.stride = onward(p.stride, p.going, p.size, dt);
    if (v > 0.25 && p.state !== 'stand') facing = Math.atan2(-p.vx, -p.vz);
    if (facing !== null) { let a = facing - p.yaw; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI; p.yaw += a * (1 - Math.exp(-dt / (p.state === 'flee' ? 0.05 : 0.14))); }
  }

  /** Walks around others, lamp posts, tables and cars that stand in the way. */
  private around(p: Person, wx: number, wz: number, car: Driver, cars: readonly Vehicle[], parked: readonly ParkedCar[]): [number, number] {
    const v = Math.hypot(wx, wz);
    let ax = 0, az = 0;
    const avoid = (dx: number, dz: number, keep: number) => { // from the other to us
      const d = Math.hypot(dx, dz) || 0.01;
      if (d > keep + 0.7) return;
      const ux = dx / d, uz = dz / d, towards = v > 0.1 ? -(wx * ux + wz * uz) / v : 0, k = Math.max(0, 1 - Math.max(0, d - keep) / 0.7);
      if (towards < 0.1 && d > keep) return;
      // to the side it is easier to pass, and to the right in front
      const side = wx * uz - wz * ux >= -0.05 * v ? 1 : -1, push = d < keep ? 2.5 * (keep - d) / keep + 0.4 : 0;
      ax += ux * push + uz * side * k * v * 0.9 * Math.max(0, towards); az += uz * push - ux * side * k * v * 0.9 * Math.max(0, towards);
    };
    for (const o of this.all) if (o !== p && o.friend !== p && p.friend !== o && (!o.friend || o.friend !== p.friend) && Math.abs(o.x - p.x) < 1.3 && Math.abs(o.z - p.z) < 1.3 && o.state !== 'inside') avoid(p.x - o.x, p.z - o.z, 0.5);
    this.walls.poles?.(p.x, p.z, 1.6, (x, z, _bottom, _top, thing) => {
      if (thing && p.seat?.set.things.includes(thing)) return; // their own table
      avoid(p.x - x, p.z - z, thing ? MAKES[thing.make].thick + 0.3 : 0.4);
    });
    const round = (c: Body) => {
      if (Math.abs(c.x - p.x) > c.long + 2.5 || Math.abs(c.z - p.z) > c.long + 2.5 || Math.abs(c.y - p.y) > 2) return;
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), rx = p.x - c.x, rz = p.z - c.z, back = Math.max(-c.long + c.wide, Math.min(c.long - c.wide, rx * s + rz * k));
      avoid(rx - s * back, rz - k * back, c.wide + 0.4);
    };
    round(car);
    if (p.onRoad) { for (const c of cars) round(c); for (const c of parked) round(c); }
    return [wx + ax, wz + az];
  }

  /** Never inside a car. For the player's car this is the last resort, if somebody could not jump in time. */
  private out(p: Person, c: Body, player: boolean) {
    if (Math.abs(c.y - p.y) > 2) return;
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = p.x - c.x, dz = p.z - c.z, right = dx * k - dz * s, back = dx * s + dz * k, w = c.wide + SIZE - 0.03, l = c.long + SIZE - 0.03;
    if (Math.abs(right) >= w || Math.abs(back) >= l) return;
    const v = Math.hypot(c.vx, c.vz);
    // a slow or standing car: out through the nearest side. A fast one: always beside it
    if (v < 2 && l - Math.abs(back) < w - Math.abs(right)) { const m = Math.sign(back) * (l - Math.abs(back)); p.x += s * m; p.z += k * m; return; }
    if (player && v >= 2) this.pushed++;
    const side = Math.sign(right) || 1, m = side * (w - Math.abs(right)), ux = k * side, uz = -s * side, { far, house } = this.free(p.x, p.z, ux * (Math.abs(m) + 0.1), uz * (Math.abs(m) + 0.1), p.y);
    if (far < 1 && house) { this.dive(p, ux, uz); return; }
    if (far < 1) { // a fence or a barrier: over the car to its other side
      const over = -side * (w + Math.abs(right));
      p.x += k * over; p.z -= s * over;
      this.over(p, k * over, -s * over);
      return;
    }
    p.x += k * m; p.z -= s * m;
    if (Math.abs(m) > 0.12) this.over(p, k * m, -s * m);
  }
  private over(p: Person, x: number, z: number) { p.hx = p.hx * p.leap - x; p.hz = p.hz * p.leap - z; p.leap = 1; }

  /** Into the house, and out again when the car has gone. */
  private dive(p: Person, ux: number, uz: number) {
    this.dived++;
    p.x += ux * 0.8; p.z += uz * 0.8; p.fx = ux; p.fz = uz;
    p.state = 'inside'; p.time = 2.5 + 3 * this.random(); p.vx = p.vz = 0;
  }
}
