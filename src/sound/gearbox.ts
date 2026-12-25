/**
 * The car has no gears when it drives: this only works out what its engine should sound like. Five gears that change by
 * themselves, earlier when the driver is gentle. Speeds in m/s.
 */
export const IDLE = 850, REDLINE = 6200;
/** Engine revolutions per minute for every m/s, in each gear. */
const RATIOS = [480, 262, 188, 150, 122];
/** Seconds that a change takes, and the shortest time between two. */
const CHANGE = 0.2, APART = 0.9;

export class Gearbox {
  gear = 0;
  rpm = IDLE;
  /** How hard the engine pulls, 0 to 1. */
  load = 0;
  changes = 0;
  /** How hard the driver has been pressing lately. */
  private push = 0;
  private since = 9;

  reset() { this.gear = 0; this.rpm = IDLE; this.load = this.push = 0; this.since = 9; }

  update(dt: number, speed: number, throttle: number, brake: number) {
    const v = Math.abs(speed), ease = (t: number) => 1 - Math.exp(-dt / t), back = speed < -0.3, foot = back ? brake : throttle;
    this.push += (foot - this.push) * ease(foot > this.push ? 0.5 : 2.5);
    this.since += dt;
    if (back) this.gear = 0;
    else if (this.since > APART) {
      const wheels = v * RATIOS[this.gear], up = 2600 + 2700 * this.push, down = 1250 + 950 * this.push;
      let to = this.gear;
      if (this.gear < 4 && wheels > up) to++;
      else while (to > 0 && v * RATIOS[to] < down && v * RATIOS[to - 1] < up * 0.85) to--; // several at once after hard braking
      if (to !== this.gear) { this.gear = to; this.since = 0; this.changes++; }
    }
    const changing = this.since < CHANGE;
    // in first gear the clutch slips until the wheels have caught up
    const wheels = v * RATIOS[this.gear], slip = this.gear === 0 ? (IDLE + 1700 * foot) * Math.max(0, 1 - wheels / 3400) : 0;
    this.rpm += (Math.min(REDLINE, Math.max(IDLE, wheels, slip + wheels * 0.45)) - this.rpm) * ease(changing ? 0.07 : 0.05);
    this.load += ((changing ? 0 : foot) - this.load) * ease(changing ? 0.03 : 0.08);
  }
}

/** What the engine of another car does at a speed: unhurried, always in the right gear. */
export function easyRpm(speed: number) {
  const g = RATIOS.find((r) => speed * r < 2900) ?? RATIOS[4];
  return Math.max(IDLE, speed * g);
}
