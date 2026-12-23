/** Records frame times, to check that driving stays smooth while the city loads. */
export class FrameLog {
  times: number[] = [];
  recent: number[] = [];
  /** Frames where the car had to wait for the city. */
  stalls = 0;
  /** Frames with something missing close to the car. */
  gaps = 0;
  private ignore = 2;

  get frames() { return this.times.length; }
  reset() { this.times = []; this.recent = []; this.stalls = this.gaps = 0; this.ignore = 2; }
  skip() { this.ignore = 2; }

  add(ms: number, complete: boolean) {
    if (this.ignore-- > 0) return;
    this.times.push(ms);
    this.recent.push(ms);
    if (!complete) this.gaps++;
  }

  report() {
    const s = [...this.times].sort((a, b) => a - b), at = (q: number) => +(s[Math.floor(q * (s.length - 1))] ?? 0).toFixed(1);
    return { frames: s.length, median: at(0.5), p95: at(0.95), p99: at(0.99), worst: at(1), over33: s.filter((t) => t > 33.4).length, stalls: this.stalls, gaps: this.gaps };
  }

  summary() {
    const t = this.times.slice(-60), mean = t.reduce((a, b) => a + b, 0) / Math.max(1, t.length);
    return `${(1000 / mean).toFixed(0)} fps, worst ${Math.max(0, ...t).toFixed(0)} ms, waits ${this.stalls}`;
  }
}
