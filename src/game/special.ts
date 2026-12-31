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
};

/** cooling: from now on. waking: nothing is lost yet. leaned and woken: afterwards, with what it cost. */
export interface Happening { what: 'cooling' | 'waking' | 'awake' | 'leaned' | 'woken'; loss: number }

/** Watches over one special package while it is on board. */
export class Care {
  /** Its rule is being broken at this moment. */
  hurt = false;
  private rule: Item['rule'];
  private limit: number;
  /** Seconds: on board, for something hot, or standing still, for something asleep. */
  private time = 0;
  private lost = 0;
  private calm = 0;

  /** limit: seconds for the delivery. */
  constructor(rule: Item['rule'], limit: number) {
    this.rule = rule;
    this.limit = limit;
    if (rule === 'asleep') this.time = -RULE.asleep.loading;
  }
  /** Whether what should be asleep is not. */
  get awake() { return this.rule === 'asleep' && this.time > RULE.asleep.grace; }

  step(dt: number, job: { condition: number }, car: { speed: number; sideAcceleration?: number }): Happening[] {
    const news: Happening[] = [], { hot, corners, asleep, least } = RULE, before = this.time;
    let loss = 0;
    if (this.rule === 'hot') {
      const from = hot.keeps * this.limit;
      this.time += dt;
      if (this.time > from) loss = (dt * (1 - hot.left)) / (this.limit - from);
      if (before <= from && this.time > from) news.push({ what: 'cooling', loss: 0 });
    } else if (this.rule === 'corners') {
      loss = dt * corners.costs * Math.max(0, Math.min(corners.most, Math.abs(car.sideAcceleration ?? 0)) - corners.gentle);
    } else if (this.rule === 'asleep') {
      this.time = Math.abs(car.speed) < asleep.slow ? before + dt : Math.max(0, Math.min(asleep.grace, before) - 2 * dt);
      if (before <= asleep.warn && this.time > asleep.warn) news.push({ what: 'waking', loss: 0 });
      if (before <= asleep.grace && this.time > asleep.grace) news.push({ what: 'awake', loss: 0 });
      if (this.awake) loss = dt * asleep.costs;
    }
    this.hurt = loss > 0 && this.rule !== 'hot';
    loss = Math.min(loss, Math.max(0, job.condition - least));
    job.condition -= loss;
    // one corner or one stop counts as one
    this.lost += this.hurt ? loss : 0;
    this.calm = this.hurt ? 0 : this.calm + dt;
    if (this.lost && this.calm > 0.4) {
      if (this.lost > 0.005) news.push({ what: this.rule === 'corners' ? 'leaned' : 'woken', loss: this.lost });
      this.lost = 0;
    }
    return news;
  }
}
