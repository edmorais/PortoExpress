import type { Plan } from '../city/roads.ts';
import { ITEMS, type Item } from './items.ts';
import type { Stop } from './streets.ts';

/** Rules of a shift. Metres, seconds, euros. */
export const RULES = {
  length: 8 * 60,
  /** Stop this close to the spot, slower than this, for this long. */
  radius: 8, slow: 1.2, hold: 0.8,
  /** Straight-line distances. */
  collect: [80, 330], deliver: [400, 1600],
  longest: 2600,
  /** Seconds at typical speeds: anything further takes too much of the shift. */
  slowest: 240,
  /** Time for a delivery: the route at typical speeds times this, plus a little to set off. */
  slack: 1.3, setOff: 15,
  basePay: 3, perKm: 4,
  /** Largest tip for speed, as a share of the pay. You get all of it with this share of the time left. */
  tip: 0.5, tipFrom: 0.35,
  /** Late packages lose pay over this many seconds, down to this share. */
  late: 90, latePay: 0.3,
  /** Knocks softer than this do nothing, in m/s. Harder ones cost this much of the package for every m/s. */
  softest: 2.5, damage: 0.024,
  /** After the shift, the last package may be at most this late. */
  overtime: 60,
  landmarks: 0.25,
};

export interface Job {
  item: Item;
  from: Stop | null;
  to: Stop;
  metres: number;
  limit: number;
  /** Seconds left. Below zero the package is late. */
  left: number;
  /** 1 is perfect, 0 is ruined. */
  condition: number;
}
export interface Result { job: Job; ruined: boolean; pay: number; tip: number }
export type ShiftEvent = { type: 'collected'; job: Job } | { type: 'delivered' | 'ruined'; result: Result } | { type: 'late' | 'lastMinute' | 'overtime' | 'over' } | { type: 'knock'; loss: number };

export interface World {
  stops: Stop[];
  landmarks: Stop[];
  plan(from: { x: number; z: number }, to: { x: number; z: number }): Plan | null;
  random(): number;
}

const cents = (euros: number) => Math.round(euros * 10) / 10;

export function payFor(job: Job): { pay: number; tip: number } {
  const full = (RULES.basePay + (RULES.perKm * job.metres) / 1000) * job.item.pay;
  const late = Math.max(0, -job.left) / RULES.late;
  const pay = full * job.condition * Math.max(RULES.latePay, 1 - late * (1 - RULES.latePay));
  const tip = pay * RULES.tip * Math.max(0, Math.min(1, job.left / job.limit / RULES.tipFrom));
  return { pay: cents(pay), tip: cents(tip) };
}

/** One working day: collect a package, deliver it, get paid, repeat until the time is up. */
export class Shift {
  phase: 'collect' | 'deliver' | 'over' = 'deliver';
  job: Job;
  left = RULES.length;
  money = 0;
  results: Result[] = [];
  /** 0 to 1 while the car stands on the spot. */
  held = 0;
  readonly events: ShiftEvent[] = [];
  private world: World;
  private knock = 0;
  private knockTime = 0;
  private recent: Stop[] = [];
  private at: { x: number; z: number };

  /** Starts with the first package already in the car. */
  constructor(world: World, depot: { x: number; z: number }) {
    this.world = world;
    this.at = depot;
    this.job = this.nextJob(depot, false);
  }

  /** Where to go now. */
  get target(): Stop { return this.phase === 'collect' ? this.job.from! : this.job.to; }
  get load() { return this.phase === 'deliver' ? this.job.item.weight : 0; }
  get late() { return this.phase === 'deliver' && this.job.left < 0; }

  update(dt: number, car: { x: number; z: number; speed: number }) {
    if (this.phase === 'over') return;
    this.at = { x: car.x, z: car.z };
    const before = this.left;
    this.left -= dt;
    this.knockTime -= dt;
    if (before > 60 && this.left <= 60) this.events.push({ type: 'lastMinute' });
    if (this.phase === 'collect' && this.left <= 0) return this.end();
    if (this.phase === 'deliver') {
      const had = this.job.left;
      this.job.left -= dt;
      if (had >= 0 && this.job.left < 0) this.events.push({ type: 'late' });
      if (before > 0 && this.left <= 0) this.events.push({ type: 'overtime' });
      if (this.left <= 0 && this.job.left < -RULES.overtime) return this.end();
    }
    const { x, z } = this.target;
    const there = Math.hypot(car.x - x, car.z - z) < RULES.radius && Math.abs(car.speed) < RULES.slow;
    this.held = there ? this.held + dt / RULES.hold : 0;
    if (this.held < 1) return;
    this.held = 0;
    if (this.phase === 'collect') {
      this.phase = 'deliver';
      this.events.push({ type: 'collected', job: this.job });
    } else this.finish(false);
  }

  /** Tell the shift about a crash: the change in speed in m/s. A long scrape counts as one knock. */
  hit(speed: number) {
    if (this.phase !== 'deliver') return;
    if (this.knockTime <= 0) this.knock = RULES.softest;
    if (speed <= this.knock) return;
    const loss = Math.min(this.job.condition, (speed - this.knock) * RULES.damage * this.job.item.fragile);
    this.knock = speed;
    this.knockTime = 0.6;
    this.job.condition -= loss;
    if (this.job.condition < 0.005) this.finish(true);
    else this.events.push({ type: 'knock', loss });
  }

  private finish(ruined: boolean) {
    const result: Result = { job: this.job, ruined, ...(ruined ? { pay: 0, tip: 0 } : payFor(this.job)) };
    this.results.push(result);
    this.money = cents(this.money + result.pay + result.tip);
    this.events.push({ type: ruined ? 'ruined' : 'delivered', result });
    if (this.left <= 0) return this.end();
    this.job = this.nextJob(this.at, true);
    this.phase = 'collect';
  }

  private end() {
    this.phase = 'over';
    this.events.push({ type: 'over' });
  }

  /** A package from somewhere near (or already in the car) to somewhere further away. */
  private nextJob(near: { x: number; z: number }, collect: boolean): Job {
    const { random } = this.world;
    const item = ITEMS[Math.floor(random() * ITEMS.length)];
    const from = collect ? this.pick(near, RULES.collect, 1500).stop : null;
    const { stop: to, plan } = this.pick(from ?? near, RULES.deliver, RULES.longest);
    const limit = Math.round(((plan.seconds * RULES.slack + RULES.setOff) * item.time) / 5) * 5;
    return { item, from, to, metres: plan.metres, limit, left: limit, condition: 1 };
  }

  private pick(near: { x: number; z: number }, [least, most]: number[], longest: number) {
    const { stops, landmarks, plan, random } = this.world;
    const fits = (wide: number) => (s: Stop) => { const d = Math.hypot(s.x - near.x, s.z - near.z); return d > least && d < most * wide && !this.recent.includes(s); };
    for (let wide = 1; wide < 30; wide *= 1.6) {
      const ordinary = stops.filter(fits(wide)), known = landmarks.filter(fits(wide));
      for (let tries = 0; tries < 12 && ordinary.length + known.length; tries++) {
        const list = known.length && (random() < RULES.landmarks || !ordinary.length) ? known : ordinary;
        const stop = list[Math.floor(random() * list.length)], route = plan(near, stop);
        if (!route || route.metres > longest * wide || route.seconds > RULES.slowest * (wide < 10 ? Math.min(wide, 1.25) : wide) || route.metres > 2.4 * Math.hypot(stop.x - near.x, stop.z - near.z) + 200) continue;
        this.recent = [...this.recent.slice(-8), stop];
        return { stop, plan: route };
      }
    }
    throw new Error('no address to go to');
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
