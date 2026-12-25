/** scale: sharpness of the picture. view: how far the city goes on, in metres, before the haze hides it. cars: how many
 *  drive around the player. parked: how far away there are parked cars. people: how many walk around the player. */
export interface Level { low: boolean; scale: number; view: number; cars: number; parked: number; people: number }

/** Best first. */
export const LEVELS: Level[] = [
  { low: false, scale: 1, view: 2200, cars: 70, parked: 220, people: 110 }, { low: true, scale: 1, view: 1300, cars: 60, parked: 150, people: 80 },
  { low: true, scale: 0.8, view: 1100, cars: 50, parked: 130, people: 65 }, { low: true, scale: 0.6, view: 850, cars: 40, parked: 110, people: 50 },
];
const SLOW = 19; // ms per frame, a little over 60 frames per second

/**
 * Picks a graphics level from measured frame times. If the game is slow it tries the lightest
 * level. If that does not help, something else sets the pace (such as a 30 Hz screen), so it
 * goes back to full quality. If it does help, it climbs while the game stays smooth.
 */
export class QualityPicker {
  level: number;
  private stage: 'watch' | 'lightest' | 'climb' | 'settled' = 'watch';
  private before = 0;

  constructor(level = 0) { this.level = level; }

  /** Takes a typical frame time and returns true if the level changed. */
  measure(ms: number): boolean {
    const old = this.level, last = LEVELS.length - 1;
    if (this.stage === 'watch') {
      if (ms > SLOW && this.level < last) { this.before = ms; this.level = last; this.stage = 'lightest'; }
    } else if (this.stage === 'lightest') {
      if (ms > this.before * 0.9) { this.level = 0; this.stage = 'settled'; }
      else if (ms <= SLOW && this.level > 1) { this.level--; this.stage = 'climb'; }
      else this.stage = 'settled';
    } else if (this.stage === 'climb') {
      if (ms > SLOW) { this.level++; this.stage = 'settled'; }
      else if (this.level > 1) this.level--;
      else this.stage = 'settled';
    }
    return this.level !== old;
  }
}
