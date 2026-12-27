/** scale: sharpness of the picture. view: how far the city goes on, in metres, before the haze hides it. parked:
 *  how far away there are parked cars. people: how many walk around the player. How many cars drive around is not a matter of
 *  graphics, because it makes the game easier or harder: see TRAFFIC in traffic/traffic.ts. */
export interface Level { low: boolean; scale: number; view: number; parked: number; people: number }

/** Best first. */
export const LEVELS: Level[] = [
  { low: false, scale: 1, view: 2200, parked: 220, people: 110 }, { low: true, scale: 1, view: 1300, parked: 150, people: 80 },
  { low: true, scale: 0.8, view: 1100, parked: 130, people: 65 }, { low: true, scale: 0.6, view: 850, parked: 110, people: 50 },
];
const SLOW = 19; // ms per frame, a little over 60 frames per second

/**
 * Picks a graphics level from measured frame times. If the game is slow it tries the lightest
 * level. If that does not help, something else sets the pace (such as a 30 Hz screen), so it
 * goes back to full quality. If it does help, it climbs while the game stays smooth.
 */
export class QualityPicker {
  level: number;
  /** The player chose the level in the settings, so it stays, however long the pictures take. */
  fixed: boolean;
  private stage: 'watch' | 'lightest' | 'climb' | 'settled' = 'watch';
  private before = 0;

  constructor(level = 0, fixed = false) { this.level = level; this.fixed = fixed; }

  /** The player's choice: a level, or null to find the right one by measuring, starting from the best. */
  choose(level: number | null) { this.fixed = level !== null; this.level = level ?? 0; this.stage = 'watch'; this.before = 0; }

  /** Takes a typical frame time and returns true if the level changed. */
  measure(ms: number): boolean {
    if (this.fixed) return false;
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
