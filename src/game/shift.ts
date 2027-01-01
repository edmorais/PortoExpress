import { MAKES, OWNERS, ownerOf, type Make, type Owner } from '../city/breakable.ts';
import type { Place, Plan } from '../city/roads.ts';
import { doneOf, requestOf, type Request } from './boss.ts';
import type { Move, MoveKind } from './daring.ts';
import { ITEMS, SPECIALS, type Item, type ItemId, type SpecialId } from './items.ts';
import { hear, MOST_STARS, NAME, starsIn, type Fame, type QuarterId } from './quarters.ts';
import { order, PARTS, pleases, regular, type Friends, type RegularId } from './regulars.ts';
import { goodsOf } from './shops.ts';
import { Care, RULE, type Happening, type Ride } from './special.ts';
import type { Stop } from './streets.ts';

/** Rules of a shift. Metres, seconds, euros. */
export const RULES = {
  length: 8 * 60,
  /** Stop this close to the spot, slower than this, for this long. */
  radius: 8, slow: 1.2, hold: 0.8,
  /** And on the right floor of a car park, in metres. */
  floor: 2,
  /** Straight-line distances. The ways are about a third longer, because the GPS follows the one-way streets. */
  collect: [75, 300], deliver: [370, 1440],
  /** With several packages: the first address from where they are collected, and the others from each other. */
  first: [310, 1040], apart: [220, 620],
  /** With a roof rack or a van there are more, each close to one of the others. */
  extra: [75, 210],
  /** The way past all of them should take less than this for each package, and for each of the extra ones. */
  tour: 72, tourExtra: 32,
  /** How many packages there are in each round of the first day, the second, and all later days. The last number goes on. */
  rounds: [[1, 2], [2], [2, 3]],
  /** Near the end of the shift there are fewer: each takes about this long, with the way to collect them. */
  each: 85, eachExtra: 45,
  longest: 2600,
  /** Seconds at typical speeds: anything further takes too much of the shift. */
  slowest: 240,
  /** Time for a delivery: the route at typical speeds times this, plus a little to set off. */
  slack: 1.3, setOff: 15,
  basePay: 3, perKm: 4,
  /** Largest tip for speed, as a share of the pay. You get all of it with this share of the time left. */
  tip: 0.5, tipFrom: 0.35,
  /** The most that daring driving can earn between two deliveries. A crash loses it. The car may land this hard after a jump, in m/s, and that is no crash. */
  daring: 5, landing: 5,
  /** Late packages lose pay over this many seconds, down to this share. */
  late: 90, latePay: 0.3,
  /** Knocks softer than this do nothing, in m/s. Harder ones cost this much of the package for every m/s. */
  softest: 2.5, damage: 0.024,
  /** What the city and the cafés want for the things that were knocked over, and for all of them together at most. They never take more than this share of the money. */
  bill: { lamp: 1, sign: 0.5, table: 0.5, chair: 0, parasol: 0.5, cart: 3, barrier: 1, cone: 0 } satisfies Record<Make, number>, billMost: 10, billShare: 0.25,
  /** After the shift, the last packages may be at most this late. */
  overtime: 60,
  landmarks: 0.25,
  /** How often one of the packages is for a regular customer, if one lives near enough. Each comes up once a day at most. */
  regulars: 0.95,
  /** They tip more for every part of their story: a share of the pay. At the end of it there is a present. */
  friendTip: 0.06, gift: 25,
  /** From this day on, one of the packages that are collected in each round has a rule of its own. */
  special: 2,
  /** The most of them in one day, in a car and in a van. */
  specialMost: { car: 2, van: 3 },
  /** How often a package goes to the quarter around there where the player is least known. */
  spread: 0.5,
  /** A shop may be further away than other places where packages wait: this far, and this many seconds. */
  shop: [80, 850], toShop: 120,
};

export interface Job {
  /** 1 to 6 among those on board. */
  number: number;
  item: Item;
  from: Stop | null;
  to: Stop;
  metres: number;
  limit: number;
  /** Seconds left. Below zero the package is late. */
  left: number;
  /** 1 is perfect, 0 is ruined. */
  condition: number;
  /** For a regular customer: how many packages have pleased them before. */
  visits?: number;
  /** How many stars the player had in the quarter of the address when the package came. */
  stars?: number;
  /** Only special packages have one. */
  care?: Care;
}
/** gift: a present from a regular customer or from a whole quarter. daring: the tip for daring driving. */
export interface Result { job: Job; ruined: boolean; pay: number; tip: number; gift: number; daring: number }
export type ShiftEvent = { type: 'collected'; jobs: Job[] } | { type: 'delivered' | 'ruined'; result: Result } | { type: 'late'; job: Job } | { type: 'overtime'; packages: number } | { type: 'lastMinute' | 'over' } | { type: 'request'; bonus: number } | { type: 'known'; quarter: QuarterId; stars: number } | { type: 'knock'; loss: number } | { type: 'tipLost'; lost: number } | ({ type: 'special'; job: Job } & Happening) | { type: 'broke'; make: Make; cost: number; first: boolean; owner: Owner };
/** The quickest order for some stops, and when one arrives at each. metres: how far each is from the start. */
interface Tour { order: number[]; arrive: number[]; seconds: number; metres: number[] }

export interface World {
  stops: Stop[];
  landmarks: Stop[];
  /** Where the regular customers live. */
  regulars?: Stop[];
  shops?: Stop[];
  plan(from: Place, to: Place): Plan | null;
  /** Whether a place is on a road, or hardly beside it. */
  onRoad?(at: Place): boolean;
  random(): number;
}

const cents = (euros: number) => Math.round(euros * 10) / 10;

export function payFor(job: Job): { pay: number; tip: number } {
  const full = (RULES.basePay + (RULES.perKm * job.metres) / 1000) * job.item.pay * (job.from?.shop ? NAME.shopPay : 1);
  const late = Math.max(0, -job.left) / RULES.late;
  const pay = full * job.condition * Math.max(RULES.latePay, 1 - late * (1 - RULES.latePay));
  const known = pleases(job) ? RULES.friendTip * Math.min(PARTS, job.visits ?? 0) + NAME.tip * (job.stars ?? 0) : 0, quick = job.to.regular ? regular(job.to.regular).tip : 1;
  const tip = pay * (RULES.tip * quick * Math.max(0, Math.min(1, job.left / job.limit / RULES.tipFrom)) + known);
  return { pay: cents(pay), tip: cents(tip) };
}

/** Does the rest of a piece of work at once. */
function finish<T>(work: Generator<void, T>): T { for (;;) { const step = work.next(); if (step.done) return step.value; } }
/** Every order in which some things can be done. */
const orders = (n: number): number[][] => (n < 2 ? [[0]] : orders(n - 1).flatMap((o) => Array.from({ length: n }, (_, i) => [...o.slice(0, i), n - 1, ...o.slice(i)])));

/** How many packages there are in the next round. fetched: rounds so far on this day. left: seconds of the shift. room: for how many more the car has space. */
export function roundSize(day: number, fetched: number, left: number, room = 0) {
  const sizes = RULES.rounds[Math.min(day, RULES.rounds.length) - 1], size = Math.max(1, Math.min(sizes[Math.min(fetched, sizes.length - 1)], Math.floor((left - 20) / RULES.each)));
  // near the end of the shift there is no time to fill a van
  return size + Math.max(0, Math.min(room, Math.ceil((left - size * RULES.each) / RULES.eachExtra)));
}

/** One working day: collect a few packages at one address, take each to its own, in any order, and repeat until the time is up. */
export class Shift {
  phase: 'collect' | 'deliver' | 'over' = 'deliver';
  /** The packages of this round that are not delivered yet: in the car, or waiting to be collected. */
  jobs: Job[];
  /** The one the arrow points to. All of them can be delivered. */
  job: Job;
  left = RULES.length;
  money = 0;
  results: Result[] = [];
  /** 0 to 1 while the car stands on the spot of this package. */
  held = 0;
  at: Job | null = null;
  readonly day: number;
  /** From the car and the workshop: how much of a knock reaches the packages, how many more there are in a round, and how much weight fills it. */
  private fittings: { care: number; room: number; space?: number };
  /** What the boss wants today, and whether it is done. */
  readonly request: Request | null;
  requested = false;
  private friends: Friends;
  private met = new Set<RegularId>();
  /** How well known the player is in each quarter: this morning, and now. */
  readonly before: Fame;
  fame: Fame;
  /** One shop a day has packages. */
  private shopped = false;
  /** The special packages that the player knew before today, and those that were collected today. */
  readonly known: readonly SpecialId[];
  readonly special: SpecialId[] = [];
  readonly events: ShiftEvent[] = [];
  /** How many things of each kind were knocked over. */
  readonly broken: Record<Make, number> = { lamp: 0, sign: 0, table: 0, chair: 0, parasol: 0, cart: 0, barrier: 0, cone: 0 };
  /** What that costs at the end of the shift. */
  bill = 0;
  /** The tip for daring driving since the last delivery. The next customer pays it, if nothing is hit before. */
  pot = 0;
  /** How often each thing earned something that was paid, and how often it did since the last delivery. */
  readonly dared: Record<MoveKind, number> = { pass: 0, slide: 0, jump: 0 };
  private daring: MoveKind[] = [];
  private world: World;
  private knock = 0;
  private knockTime = 0;
  private recent: Stop[] = [];
  private rounds = 0;
  private car: Place;
  /** The car is not on a road, and seconds until somebody looks again. */
  private rough = false;
  private looked = 0;
  /** The next round is worked out bit by bit on the way to the last address of this one: all at once, it would make the picture stop. */
  private next: { near: Stop; work: Generator<void, Job[]>; jobs: Job[] | null; wait: number } | null = null;

  /** Starts with the first packages already in the car. day: the first is 1, and later days are harder. */
  constructor(world: World, depot: Place, day = 1, fittings: { care: number; room: number; space?: number } = { care: 1, room: 0 }, friends: Friends = {}, known: readonly SpecialId[] = [], fame: Fame = {}) {
    this.known = known;
    this.before = this.fame = fame;
    this.fittings = fittings;
    this.friends = friends;
    this.request = requestOf(day, fittings.room);
    this.world = world;
    this.day = day;
    this.car = depot;
    this.jobs = finish(this.nextRound(depot, false, RULES.length));
    this.job = this.jobs[0];
  }

  /** Where to go now. */
  get target(): Stop { return this.stopOf(this.job); }
  get load() { return this.phase === 'deliver' ? Math.min(1, this.jobs.reduce((sum, j) => sum + j.item.weight, 0) / this.space) : 0; }
  private get space() { return this.fittings.space ?? 1; }
  /** How much of the boss's request is done. */
  get asked() { return this.request ? doneOf(this.request.kind, this) : 0; }
  stopOf(job: Job): Stop { return this.phase === 'collect' ? job.from! : job.to; }

  /** Points the arrow at another package in the car: the one with this number, or the next one. */
  choose(number?: number) {
    if (this.phase !== 'deliver') return;
    const i = number === undefined ? (this.jobs.indexOf(this.job) + 1) % this.jobs.length : this.jobs.findIndex((j) => j.number === number);
    if (i >= 0) this.job = this.jobs[i];
  }

  /** sideAcceleration and forwardAcceleration: how hard the car turns, sets off and brakes, in m/s². */
  update(dt: number, car: Place & Omit<Ride, 'rough'>) {
    if (this.phase === 'over') return;
    this.car = { x: car.x, z: car.z, y: car.y };
    const before = this.left;
    this.left -= dt;
    this.knockTime -= dt;
    if (before > 60 && this.left <= 60) this.events.push({ type: 'lastMinute' });
    if (this.phase === 'collect' && this.left <= 0) return this.end();
    if (this.phase === 'deliver') {
      if ((this.looked -= dt) <= 0) { this.looked = 0.1; this.rough = this.jobs.some((j) => j.item.rule === 'shaken') && this.world.onRoad?.(car) === false; }
      for (const job of this.jobs) {
        const had = job.left;
        job.left -= dt;
        if (had >= 0 && job.left < 0) this.events.push({ type: 'late', job });
        if (job.care) this.tell(job, job.care.step(dt, job, { speed: car.speed, sideAcceleration: car.sideAcceleration, forwardAcceleration: car.forwardAcceleration, y: car.y, rough: this.rough }));
      }
      if (before > 0 && this.left <= 0) this.events.push({ type: 'overtime', packages: this.jobs.length });
      if (this.left <= 0 && this.jobs.every((j) => j.left < -RULES.overtime)) return this.end();
      if (this.jobs.length === 1 && this.left > 0) this.prepare(dt);
    }
    const there = Math.abs(car.speed) < RULES.slow ? this.jobs.find((j) => { const { x, z, y } = this.stopOf(j); return Math.hypot(car.x - x, car.z - z) < RULES.radius && (y === undefined || car.y === undefined || Math.abs(car.y - y) < RULES.floor); }) ?? null : null;
    this.held = there && there === this.at ? this.held + dt / RULES.hold : 0;
    this.at = there;
    if (this.held < 1) return;
    this.held = 0;
    this.at = null;
    if (this.phase === 'collect') {
      this.phase = 'deliver';
      // it is best to take the special one first, so the arrow points there
      const special = this.jobs.find((j) => j.item.rule);
      if (special) { this.special.push(special.item.id as SpecialId); this.job = special; }
      if (this.job.from?.shop) this.shopped = true;
      this.events.push({ type: 'collected', jobs: [...this.jobs] });
    } else this.finish(there!, false);
  }

  private tell(job: Job, news: Happening[]) { for (const n of news) this.events.push({ type: 'special', job, ...n }); }
  /** A knock, or the horn. Somebody on board may not like it. */
  startle() { if (this.phase === 'deliver') for (const job of this.jobs) if (job.care) this.tell(job, job.care.startle()); }

  /** The player has done something daring with packages on board. Returns what it adds to the tip. */
  dare({ kind, worth }: Move) {
    if (this.phase !== 'deliver') return 0;
    if (worth > 0) for (const job of this.jobs) if (job.care) this.tell(job, job.care.thrill(job));
    const more = cents(Math.min(worth, RULES.daring - this.pot));
    if (more <= 0) return 0;
    this.pot = cents(this.pot + more);
    this.daring.push(kind);
    return more;
  }
  /** After a crash, or a bath in the river. */
  loseTip() {
    if (this.pot) this.events.push({ type: 'tipLost', lost: this.pot });
    this.pot = 0;
    this.daring = [];
  }

  /** Tell the shift about a crash: the change in speed in m/s. A long scrape counts as one knock, and everything in the car feels it. landed: it was a jump. */
  hit(speed: number, landed = false) {
    if (this.phase !== 'deliver') return;
    if (speed > (landed ? RULES.landing : RULES.softest)) { this.loseTip(); this.startle(); }
    if (this.knockTime <= 0) this.knock = RULES.softest;
    if (speed <= this.knock) return;
    const hard = (speed - this.knock) * RULES.damage * this.fittings.care, broken: Job[] = [];
    this.knock = speed;
    this.knockTime = 0.6;
    let worst = 0;
    for (const job of this.jobs) {
      const loss = Math.min(job.condition, hard * job.item.fragile);
      job.condition -= loss;
      if (job.condition < 0.005) broken.push(job);
      else worst = Math.max(worst, loss);
    }
    if (worst) this.events.push({ type: 'knock', loss: worst });
    for (const job of broken) this.finish(job, true);
  }

  /** Something in the street was knocked over. Chairs come with their table, and cones with the barriers. first: on this day, of the things that belong to the same people. */
  broke(make: Make) {
    if (this.phase === 'over') return;
    this.loseTip();
    this.startle();
    this.broken[make]++;
    const cost = RULES.bill[make], owner = ownerOf(make);
    if (cost) this.events.push({ type: 'broke', make, cost, first: OWNERS[owner].reduce((sum, m) => sum + (RULES.bill[m] ? this.broken[m] : 0), 0) === 1, owner });
  }

  /** One route every tenth of a second, or more often when there are many to work out. */
  private prepare(dt: number) {
    const near = this.jobs[0].to, way = Math.hypot(near.x - this.car.x, near.z - this.car.z);
    this.next ??= { near, work: this.nextRound(near, true, this.left - way / 8), jobs: null, wait: 0.5 };
    if (this.next.jobs || (this.next.wait -= dt) > 0) return;
    this.next.wait = this.fittings.room > 1 ? 0.04 : 0.1;
    const step = this.next.work.next();
    if (step.done) this.next.jobs = step.value;
  }

  private finish(job: Job, ruined: boolean) {
    const { quarter } = job.to, stars = starsIn(this.fame, quarter);
    this.fame = hear(this.fame, { job, ruined }, this.before);
    const now = starsIn(this.fame, quarter), more = now > stars;
    const gift = (!ruined && job.visits === PARTS - 1 && pleases(job) ? RULES.gift : 0) + (more && now === MOST_STARS ? NAME.gift : 0);
    const daring = ruined ? 0 : this.pot, result: Result = { job, ruined, ...(ruined ? { pay: 0, tip: 0 } : payFor(job)), gift, daring };
    if (!ruined) { for (const kind of this.daring) this.dared[kind]++; this.pot = 0; this.daring = []; }
    this.results.push(result);
    this.money = cents(this.money + result.pay + result.tip + gift + daring);
    this.jobs = this.jobs.filter((j) => j !== job);
    this.events.push({ type: ruined ? 'ruined' : 'delivered', result });
    if (more) this.events.push({ type: 'known', quarter: quarter!, stars: now });
    if (this.request && !this.requested && this.asked >= this.request.many) {
      this.requested = true;
      this.money = cents(this.money + this.request.bonus);
      this.events.push({ type: 'request', bonus: this.request.bonus });
    }
    if (this.jobs.length) {
      const away = (j: Job) => Math.hypot(j.to.x - this.car.x, j.to.z - this.car.z);
      if (job === this.job) this.job = this.jobs.reduce((a, b) => (away(b) < away(a) ? b : a));
      return;
    }
    if (this.left <= 0) return this.end();
    const { next } = this;
    this.next = null;
    // a package that broke far from its address: look for the next ones here instead
    const here = next && Math.hypot(next.near.x - this.car.x, next.near.z - this.car.z) < RULES.collect[1];
    this.jobs = here ? next.jobs ?? finish(next.work) : finish(this.nextRound(this.car, true, this.left));
    this.job = this.jobs[0];
    this.phase = 'collect';
  }

  private end() {
    this.phase = 'over';
    this.settle();
    this.events.push({ type: 'over' });
  }

  /** Pays for the damage, once. */
  settle() {
    if (this.bill) return;
    const { bill, billMost, billShare } = RULES;
    this.bill = cents(Math.min(billMost, this.money * billShare, (Object.keys(MAKES) as Make[]).reduce((sum, make) => sum + this.broken[make] * bill[make], 0)));
    this.money = cents(this.money - this.bill);
  }

  /** Some packages from one place near here (or already in the car), each to another address, not too far from each other. */
  private *nextRound(near: { x: number; z: number }, collect: boolean, left: number): Generator<void, Job[]> {
    const size = roundSize(this.day, this.rounds++, left, this.fittings.room), extra = size > 1 ? this.fittings.room : 0;
    const shop = collect ? yield* this.shop(near) : null, from = shop ?? (collect ? yield* this.pick(near, RULES.collect, 1500) : null), start = from ?? near;
    // the shops send what they sell, and regular customers want something of their own
    const guest = shop ? null : yield* this.guest(start, size > 1 ? RULES.first : RULES.deliver, collect);
    const visits = guest ? this.friends[guest.regular!] ?? 0 : 0, ordered = guest && order(regular(guest.regular!), visits, this.world.random), special = collect && !shop ? this.nextSpecial(size, ordered) : null;
    // something hot, or somebody in a hurry, goes straight to the address, so the time for all others counts on that
    const first = special?.rule === 'hot' || special?.rule === 'late' ? (guest ? 1 : 0) : null;
    let best: { stops: Stop[]; tour: Tour } | null = null;
    // a few tries: the way past all of them should not be much too long
    const enough = RULES.tour * Math.max(1, size - extra) + RULES.tourExtra * Math.min(extra, size - 1);
    for (let tries = 0; tries < 4; tries++) {
      const stops: Stop[] = [guest ?? (yield* this.pick(start, size > 1 ? RULES.first : RULES.deliver, RULES.longest, undefined, true))];
      while (stops.length < size) {
        const beside = stops[Math.floor(this.world.random() * stops.length)], range = stops.length < size - extra ? RULES.apart : RULES.extra;
        stops.push(yield* this.pick(beside, range, RULES.longest, (s) => [start, ...stops].every((o) => Math.hypot(o.x - s.x, o.z - s.z) > range[0]), true));
      }
      const tour = yield* this.tour(start, stops, first);
      if (tour && (!best || tour.seconds < best.tour.seconds)) best = { stops, tour };
      if (best && (size === 1 || best.tour.seconds < enough)) break;
    }
    if (!best) throw new Error('no way past all the addresses');
    const items = shop ? this.goods(size, shop.shop!) : this.items(size, ordered, special), { stops, tour } = best;
    if (guest) this.met.add(guest.regular!);
    const jobs = stops.map((to, i): Job => {
      // in time for the quickest order, with something to spare for those who choose another
      const item = items[i], who = to.regular && regular(to.regular), seconds = i === first ? tour.arrive[i] : (tour.arrive[i] + tour.seconds) / 2;
      const limit = Math.round(((seconds * RULES.slack + RULES.setOff * (tour.order.indexOf(i) + 1)) * item.time * (who?.time ?? 1)) / 5) * 5;
      return { number: 0, item, from, to, metres: tour.metres[i], limit, left: limit, condition: item.rule === 'late' ? RULE.late.begins : 1, stars: starsIn(this.fame, to.quarter), ...(who && { visits }), ...(item.rule && { care: new Care(item.rule, limit) }) };
    });
    const away = (j: Job) => Math.hypot(j.to.x - start.x, j.to.z - start.z);
    jobs.sort((a, b) => away(a) - away(b)).forEach((j, i) => { j.number = i + 1; });
    return jobs;
  }

  /** The shop of a quarter where the player has a good name, if one is near enough and none has had packages today. */
  private *shop(near: { x: number; z: number }): Generator<void, Stop | null> {
    const { shops, plan } = this.world, [least, most] = RULES.shop;
    if (this.shopped || !shops) return null;
    const open = shops.filter((s) => starsIn(this.fame, s.shop) >= NAME.shop).map((s) => ({ s, d: Math.hypot(s.x - near.x, s.z - near.z) })).filter(({ d }) => d > least && d < most).sort((a, b) => a.d - b.d);
    for (const { s } of open) {
      const route = plan(near, s);
      yield;
      if (route && route.seconds < RULES.toShop) return s;
    }
    return null;
  }
  /** What a shop sends. If not everything fits, more of it is light. */
  private goods(size: number, shop: QuarterId): Item[] {
    const all = goodsOf(shop), light = all.reduce((a, b) => (b.weight < a.weight ? b : a));
    let space = this.space;
    return Array.from({ length: size }, (_, i) => {
      const fits = all.filter((g) => g.weight + light.weight * (size - i - 1) <= space + 1e-9), item = fits.length ? fits[Math.floor(this.world.random() * fits.length)] : light;
      space -= item.weight;
      return item;
    });
  }

  /** Sometimes one of the packages is for a regular customer. Those with more to tell come up more often. */
  private *guest(start: { x: number; z: number }, [least, most]: number[], collect: boolean): Generator<void, Stop | null> {
    const { regulars, plan, random } = this.world;
    if (!regulars?.length || (this.day === 1 && !collect) || random() > RULES.regulars) return null;
    const near = regulars.filter((s) => { const d = Math.hypot(s.x - start.x, s.z - start.z); return !this.met.has(s.regular!) && d > least && d < most * 1.3; });
    const weigh = (s: Stop) => ((this.friends[s.regular!] ?? 0) < PARTS ? 3 : 1);
    while (near.length) {
      let left = random() * near.reduce((sum, s) => sum + weigh(s), 0), i = 0;
      while (i < near.length - 1 && (left -= weigh(near[i])) > 0) i++;
      const [stop] = near.splice(i, 1), route = plan(start, stop);
      yield;
      if (route && route.metres < RULES.longest && route.seconds < RULES.slowest) { this.recent = [...this.recent.slice(-8), stop]; return stop; }
    }
    return null;
  }

  /** The special package for the next round: one that is new to the player, or else the one whose turn it is. None comes twice on a day, and there are only a few. ordered: what a regular customer wants. */
  private nextSpecial(size: number, ordered: ItemId | null) {
    const { car, van } = RULES.specialMost;
    if (this.day < RULES.special || this.special.length >= (this.takes('piano') ? van : car) || (ordered && size < 2)) return null;
    const fits = SPECIALS.filter((s) => !this.special.includes(s.id) && this.takes(s.id) && this.beside(s, size, ordered));
    return fits.find((s) => !this.known.includes(s.id)) ?? fits[(this.day + this.special.length) % fits.length] ?? null;
  }
  /** Whether what the player drives has enough space for this kind of special package. */
  takes(id: SpecialId) { return (SPECIALS.find((s) => s.id === id)!.needs ?? 0) <= this.space; }
  /** How many other things travel with a special package, and which are light enough for all of them to fit. Null if they never do. */
  private beside(special: Item, size: number, ordered: ItemId | null) {
    const first = ITEMS.find((i) => i.id === ordered), many = size - (first ? 2 : 1), room = this.space - special.weight - (first?.weight ?? 0) + 1e-9;
    const light = ITEMS.filter((i) => i !== first && i.weight * many <= room);
    return room >= 0 && light.length >= many ? { first, many, light } : null;
  }

  /** Different things that fit in the car together. first: one that is ordered. special: comes with them. */
  private items(size: number, first: ItemId | null, special: Item | null): Item[] {
    const party = special && this.beside(special, size, first);
    if (party) return [...(party.first ? [party.first] : []), special, ...Array.from({ length: party.many }, () => party.light.splice(Math.floor(this.world.random() * party.light.length), 1)[0])];
    for (let tries = 0; ; tries++) {
      const left = [...ITEMS], items = Array.from({ length: size }, (_, i) => left.splice(i === 0 && first ? left.findIndex((o) => o.id === first) : Math.floor(this.world.random() * left.length), 1)[0]);
      if (size === 1 || tries > 20 || items.reduce((sum, i) => sum + i.weight, 0) <= this.space) return items;
    }
  }

  /** The quickest way past some stops. begin: the one that has to be the first. */
  private *tour(start: { x: number; z: number }, stops: Stop[], begin: number | null = null): Generator<void, Tour | null> {
    const { plan } = this.world, first: Plan[] = [], between: number[][] = stops.map(() => []);
    for (const [i, a] of stops.entries()) {
      const p = plan(start, a);
      if (!p) return null;
      first.push(p);
      yield;
      for (const [j, b] of stops.entries()) if (i !== j) { between[i][j] = plan(a, b)?.seconds ?? Infinity; yield; }
    }
    let best: Tour | null = null;
    for (const order of orders(stops.length)) {
      if (begin !== null && order[0] !== begin) continue;
      const arrive: number[] = [];
      let t = 0;
      order.forEach((i, k) => { t += k ? between[order[k - 1]][i] : first[i].seconds; arrive[i] = t; });
      if (t < (best?.seconds ?? Infinity)) best = { order, arrive, seconds: t, metres: first.map((p) => p.metres) };
    }
    return best;
  }

  private *pick(near: { x: number; z: number }, [least, most]: number[], longest: number, also: (s: Stop) => boolean = () => true, spread = false): Generator<void, Stop> {
    const { stops, landmarks, plan, random } = this.world;
    const fits = (wide: number) => (s: Stop) => { const d = Math.hypot(s.x - near.x, s.z - near.z); return d > least && d < most * wide && !this.recent.includes(s) && also(s); };
    for (let wide = 1; wide < 30; wide *= 1.6) {
      const around = stops.filter(fits(wide)), ordinary = spread ? this.spread(around) : around, known = landmarks.filter(fits(wide));
      for (let tries = 0; tries < 12 && ordinary.length + known.length; tries++) {
        const list = known.length && (random() < RULES.landmarks || !ordinary.length) ? known : ordinary;
        const stop = list[Math.floor(random() * list.length)], route = plan(near, stop);
        yield;
        if (!route || route.metres > longest * wide || route.seconds > RULES.slowest * (wide < 10 ? Math.min(wide, 1.25) : wide) || route.metres > 2.4 * Math.hypot(stop.x - near.x, stop.z - near.z) + 200) continue;
        this.recent = [...this.recent.slice(-8), stop];
        return stop;
      }
    }
    throw new Error('no address to go to');
  }
  /** Of some addresses, often only those in the quarter where the player is least known. That way every quarter gets its turn. */
  private spread(stops: Stop[]): Stop[] {
    const many = new Map<QuarterId, number>();
    for (const { quarter: q } of stops) if (q) many.set(q, (many.get(q) ?? 0) + 1);
    const quarters = [...many.keys()].filter((q) => many.get(q)! > 5); // not a corner of one, with hardly an address
    if (!quarters.length || this.world.random() > RULES.spread) return stops;
    const enough = NAME.stars[MOST_STARS - 1], words = (q: QuarterId) => Math.min(enough, this.fame[q] ?? 0), least = Math.min(...quarters.map(words)), few = quarters.filter((q) => words(q) === least);
    const chosen = few[Math.floor(this.world.random() * few.length)];
    return stops.filter((s) => s.quarter === chosen);
  }
}

/** Small random number generator, so a shift can be repeated from its seed. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
