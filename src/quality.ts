export interface Level { low: boolean; scale: number }

/** Best first. */
export const LEVELS: Level[] = [
  { low: false, scale: 1 }, { low: true, scale: 1 }, { low: true, scale: 0.8 }, { low: true, scale: 0.6 },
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
