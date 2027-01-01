/**
 * What the special packages do on the way. Each has a rule of its own, and loses some of its condition while the player
 * breaks it. A rule never takes everything: only a crash can ruin a package.
 */
import type { Item } from './items.ts';

/** Metres, seconds, and shares of the package. */
export const RULE = {
  /** The rules leave at least this much of it. */
  least: 0.2,
  /** Stays hot for this share of its time, and then cools down evenly. This much is left when the time is up. */
  hot: { keeps: 0.4, left: 0.55 },
  /** How hard the car may turn, in m/s², and what more than that costs in a second for every m/s². What is above `most` counts as `most`. */
  corners: { gentle: 8, most: 14, costs: 0.014 },
  /** Slower than `slow`, the car stands. After `grace` it wakes up, and that costs this much a second. While it is loaded, there is more time. */
  asleep: { slow: 2.5, warn: 1.4, grace: 3.2, loading: 3, costs: 0.05 },
  /** The passenger is in this mood at first. Slower than `slow` for longer than `grace` costs so much a second. Faster than `fast` wins so much back,
   *  and everything daring that the player does wins more. */
  late: { begins: 0.7, slow: 6, grace: 3.5, loading: 3, costs: 0.018, fast: 13, wins: 0.003, daring: 0.08 },
  /** Off the road and faster than `slow`, it loses this much a second, all of it from `fast` on. The car is pushed up or down, in the air too: this many
   *  m/s² are nothing, and every one above that costs so much a second. */
  shaken: { slow: 4, fast: 12, rough: 0.05, gentle: 3.5, most: 40, costs: 0.02 },
  /** How hard the car may set off and brake, in m/s², over a moment of so many seconds, and what more than that costs, as for the corners. */
  steady: { start: 3.7, brake: 5, most: 14, costs: 0.016, moment: 0.4 },
  /** After a knock or the horn, the bees are out for so many seconds, and each costs this much. */
  bees: { out: 5, costs: 0.025 },
  /** Less than this, in one go, is not worth a word. */
  word: 0.01,
};

/** cooling: from now on. waking: nothing is lost yet. bored: the passenger begins to lose patience. stung: the bees come out.
 *  thrilled: the passenger liked something, and `loss` is what that won. All others: afterwards, with what it cost. */
export interface Happening { what: 'cooling' | 'waking' | 'awake' | 'leaned' | 'woken' | 'bored' | 'sulked' | 'thrilled' | 'shaken' | 'swung' | 'stung' | 'calm'; loss: number }
const AFTER: Partial<Record<NonNullable<Item['rule']>, Happening['what']>> = { corners: 'leaned', asleep: 'woken', late: 'sulked', shaken: 'shaken', steady: 'swung', bees: 'calm' };

/** What the packages feel of the car. rough: it is not on a road. */
export interface Ride { speed: number; sideAcceleration?: number; forwardAcceleration?: number; y?: number; rough?: boolean }

/** How hard the car is pushed up or down. Something heavy on soft springs follows its height, and a steady climb is nothing to it. */
class Jolts {
  private y = NaN;
  private v = 0;
  /** In m/s². */
  step(dt: number, y: number) {
    const off = y - this.y;
    // put somewhere else, or only just loaded
    if (!(Math.abs(off) < 1.5)) { this.y = y; this.v = 0; return 0; }
    this.v += off * 60 * dt;
    this.y += (this.v + off * 12) * dt;
    return Math.abs(off) * 60;
  }
}

/** Watches over one special package while it is on board. */
export class Care {
  /** Its rule is being broken at this moment. */
  hurt = false;
  private rule: Item['rule'];
  private limit: number;
  /** Seconds: on board, for something hot, standing still or slow, for something asleep or in a hurry, or until the bees are calm. */
  private time = 0;
  private lost = 0;
  private calm = 0;
  private push = 0;
  private jolts = new Jolts();

  /** limit: seconds for the delivery. */
  constructor(rule: Item['rule'], limit: number) {
    this.rule = rule;
    this.limit = limit;
    if (rule === 'asleep' || rule === 'late') this.time = -RULE[rule].loading;
  }
  /** Whether what should be asleep is not, or the bees are not in their hive. */
  get awake() { return (this.rule === 'asleep' && this.time > RULE.asleep.grace) || (this.rule === 'bees' && this.time > 0); }

  /** There was a knock, or the horn. */
  startle(): Happening[] {
    if (this.rule !== 'bees') return [];
    const out = this.awake;
    this.time = RULE.bees.out;
    return out ? [] : [{ what: 'stung', loss: 0 }];
  }
  /** The player did something daring. */
  thrill(job: { condition: number }): Happening[] {
    const more = this.rule === 'late' ? Math.min(RULE.late.daring, 1 - job.condition) : 0;
    job.condition += more;
    return more > 0.005 ? [{ what: 'thrilled', loss: more }] : [];
  }

  step(dt: number, job: { condition: number }, car: Ride): Happening[] {
    const news: Happening[] = [], { hot, corners, asleep, late, shaken, steady, bees, least } = RULE, before = this.time, speed = Math.abs(car.speed);
    let loss = 0;
    if (this.rule === 'hot') {
      const from = hot.keeps * this.limit;
      this.time += dt;
      if (this.time > from) loss = (dt * (1 - hot.left)) / (this.limit - from);
      if (before <= from && this.time > from) news.push({ what: 'cooling', loss: 0 });
    } else if (this.rule === 'corners') {
      loss = dt * corners.costs * Math.max(0, Math.min(corners.most, Math.abs(car.sideAcceleration ?? 0)) - corners.gentle);
    } else if (this.rule === 'asleep') {
      this.time = speed < asleep.slow ? before + dt : Math.max(0, Math.min(asleep.grace, before) - 2 * dt);
      if (before <= asleep.warn && this.time > asleep.warn) news.push({ what: 'waking', loss: 0 });
      if (before <= asleep.grace && this.time > asleep.grace) news.push({ what: 'awake', loss: 0 });
      if (this.awake) loss = dt * asleep.costs;
    } else if (this.rule === 'late') {
      this.time = speed < late.slow ? before + dt : Math.max(0, Math.min(late.grace, before) - 2 * dt);
      if (before <= late.grace && this.time > late.grace) news.push({ what: 'bored', loss: 0 });
      if (this.time > late.grace) loss = dt * late.costs;
      else if (speed > late.fast) job.condition = Math.min(1, job.condition + dt * late.wins);
    } else if (this.rule === 'shaken') {
      const up = Math.min(shaken.most, this.jolts.step(dt, car.y ?? 0));
      loss = dt * (shaken.costs * Math.max(0, up - shaken.gentle) + (car.rough ? shaken.rough * Math.max(0, Math.min(1, (speed - shaken.slow) / (shaken.fast - shaken.slow))) : 0));
    } else if (this.rule === 'steady') {
      const now = Math.max(-steady.most, Math.min(steady.most, car.forwardAcceleration ?? 0));
      this.push += (now - this.push) * Math.min(1, dt / steady.moment);
      loss = dt * steady.costs * Math.max(0, this.push - steady.start, -this.push - steady.brake);
    } else if (this.rule === 'bees') {
      if (this.awake) loss = dt * bees.costs;
      this.time = Math.max(0, before - dt);
    }
    this.hurt = loss > 0 && this.rule !== 'hot';
    loss = Math.min(loss, Math.max(0, job.condition - least));
    job.condition -= loss;
    // one corner or one stop counts as one
    this.lost += this.hurt ? loss : 0;
    this.calm = this.hurt ? 0 : this.calm + dt;
    if (this.lost && this.calm > 0.4) {
      if (this.lost > RULE.word) news.push({ what: AFTER[this.rule!]!, loss: this.lost });
      this.lost = 0;
    }
    return news;
  }
}
