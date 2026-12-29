/**
 * The metro and the old trams. All of them run all the time, along the whole city: that takes hardly any work, because a
 * tram only has a place on its run. On single track they wait for each other. Around the player they also look out for
 * cars, and cars leave crossings and shared streets free when a tram comes (see Traffic.rails).
 */
import { HALF, type Rail, type Run, type Tracks } from '../city/tracks.ts';
import type { Lanes } from './lanes.ts';
import type { Body, Vehicle } from './traffic.ts';

/** What the pieces of a tram look like. Numbers of the shapes in cars.ts. */
export const FRONT = 5, MIDDLE = 6, REAR = 7, OLD = 8;
/** parts: the lengths of its pieces. top: highest speed. side: how fast it takes bends, in m/s². wait: seconds at a stop. every: metres between two trams on a line. */
const SORTS = {
  metro: { parts: [8, 9.5, 9.5, 8], top: 13.5, pull: 1, brake: 1.15, side: 0.75, wait: 11, every: 1100 },
  old: { parts: [8.6], top: 7, pull: 0.7, brake: 0.9, side: 0.6, wait: 7, every: 1500 },
};
/** How hard a tram brakes for somebody on the track. */
const HARDEST = 2.8;
/** The metro is slower where it shares a street. */
const IN_STREET = 9;
/** Metres around the player where trams look out for cars. */
const NEAR = 280;
const STEP = 2;
/** Crossings less than this apart are one. No stretch that a tram claims at once is longer than MOST. */
const APART = 12, MOST = 520;
/** After this many seconds without getting on, a tram lets the cars go for a while. */
const PATIENCE = 8, AGAIN = 34;
/** Metres it backs up when it stands nose to nose with a car that cannot get out otherwise. When that was not enough, it
 *  backs up twice as far the next time, and so on, up to four times. */
const BACK = 2.5;
/** Seconds before it leaves a stop when cars begin to keep the way free. */
const READY = 3;

/** A piece of a tram, between two joints. hidden: deep in a tunnel. */
export interface Part extends Body { kind: number; slope: number; wire: number; hidden: boolean }

export class Tram {
  run: number;
  /** Where its front is on the run. */
  at: number;
  speed = 0;
  /** Seconds left at a stop. */
  wait = 0;
  /** The number of the next stop. */
  next = 0;
  readonly kind: 'metro' | 'old';
  readonly long: number;
  readonly half: number;
  readonly parts: Part[];
  /** Only around the player: the track that cars keep free, a point every 2 m as x, y, z. */
  readonly claim: number[] = [];
  /** Where it wanted to stop last, and how long it has stood there because somebody is in the way. */
  held = 0;
  /** Who is in its way. */
  blocker: Vehicle | null = null;
  /** Seconds before it rings again. */
  quiet = 0;
  /** For the tests. */
  why = '';
  /** Metres it still backs up, to let a car out that it stands nose to nose with. */
  back = 0;
  /** How often it has backed up since it last got on. */
  tries = 0;

  constructor(kind: 'metro' | 'old', run: number, at: number) {
    this.kind = kind; this.run = run; this.at = at; this.half = HALF[kind];
    const { parts } = SORTS[kind];
    this.long = parts.reduce((a, b) => a + b, 0);
    this.parts = parts.map((l, i) => ({ x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, long: l / 2, wide: this.half, kind: kind === 'old' ? OLD : !i ? FRONT : i === parts.length - 1 ? REAR : MIDDLE, slope: 0, wire: 0, hidden: false }));
  }
  get x() { return this.parts[0].x; }
  get y() { return this.parts[0].y; }
  get z() { return this.parts[0].z; }
}

interface Line { run: Run; limit: Float32Array; stops: number[]; /** Stretches of tunnel where nobody can look in. */ deep: [number, number][]; /** Per 2 m: 0 not known yet, 1 free, 2 cars cross here or come the other way, 3 cars go the same way. */ shared: Uint8Array }

export class Trams {
  readonly all: Tram[] = [];
  /** Those around the player. */
  readonly near: Tram[] = [];
  /** Where a bell has just been rung. The sound takes them away. */
  readonly rings: { x: number; z: number; old: boolean }[] = [];
  readonly lines: Line[];
  /** Who is on each stretch where only one may be. */
  private owners = new Map<number, Tram>();
  private lanes: Lanes | null;
  private rail: Rail = { x: 0, y: 0, z: 0, wire: 0, dx: 0, dz: 0 };

  constructor(tracks: Tracks, lanes: Lanes | null) {
    this.lanes = lanes;
    this.lines = tracks.runs.map((run) => this.line(run));
    const done = new Set<number>();
    tracks.runs.forEach((run, first) => {
      if (done.has(first)) return;
      const ring = [first];
      for (let r = run.after; r !== first; r = tracks.runs[r].after) ring.push(r);
      for (const r of ring) done.add(r);
      this.place(run.kind, ring);
    });
    for (const t of this.all) this.stand(t);
  }

  /** Speeds, stops and tunnels of a run. */
  private line(run: Run): Line {
    const { s } = run, n = s.length, sort = SORTS[run.kind], long = sort.parts.reduce((a, b) => a + b, 0), limit = new Float32Array(n).fill(sort.top), a: Rail = { ...this.rail }, b: Rail = { ...this.rail };
    for (let i = 0; i < n; i++) {
      if (s[i] < 7 || s[i] > run.length - 7) continue;
      run.at(s[i] - 6, a); run.at(s[i] + 6, b);
      const turn = Math.abs(Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz));
      if (Math.hypot(a.x - b.x, a.z - b.z) < 13 && turn > 0.01) limit[i] = Math.max(2.8, Math.min(sort.top, Math.sqrt((sort.side * 12) / turn)));
    }
    // the whole tram has to be through a bend before it speeds up, and it brakes in time
    const free = limit.slice();
    for (let i = 0; i < n; i++) for (let k = i; k >= 0 && s[i] - s[k] < long; k--) limit[i] = Math.min(limit[i], free[k]);
    for (let i = n - 2; i >= 0; i--) limit[i] = Math.min(limit[i], Math.sqrt(limit[i + 1] ** 2 + 2 * sort.brake * 0.8 * (s[i + 1] - s[i])));
    const stops = run.stops.map(([at]) => Math.max(long, Math.min(run.length, at + long / 2))), jumps = [0, run.length, ...[...run.jumps].map((j) => s[j])];
    if (stops.length && stops[stops.length - 1] > run.length - 10) stops[stops.length - 1] = run.length;
    const inside = (v: number) => (jumps.some((j) => Math.abs(j - v) < 0.5) ? 0 : 14.5);
    const deep = run.dark.flatMap(([from, to]) => { const cut = [from, ...jumps.filter((j) => j > from + 1 && j < to - 1), to]; return cut.slice(1).map((v, i): [number, number] => [cut[i] + inside(cut[i]), v - inside(v)]); });
    return { run, limit, stops, deep, shared: new Uint8Array(Math.ceil(run.length / STEP) + 1) };
  }

  /** Puts trams on a line, all about the same distance apart. ring: its runs, in order. */
  private place(kind: 'metro' | 'old', ring: number[]) {
    const { every } = SORTS[kind], total = ring.reduce((s, r) => s + this.lines[r].run.length, 0), many = Math.max(1, Math.round(total / every));
    for (let i = 0; i < many; i++) {
      let at = ((i + 0.37) * total) / many;
      for (let tries = 0; tries < 400; tries++, at += 6) {
        let on = at % total, k = 0;
        while (on >= this.lines[ring[k]].run.length) on -= this.lines[ring[k++]].run.length;
        const t = new Tram(kind, ring[k], on), { run } = this.lines[t.run];
        if (on < t.long + 1 || on > run.length - 5 || [...run.jumps].some((j) => run.s[j] > on - t.long - 2 && run.s[j] < on + 2)) continue;
        const own = run.shared.filter(([, from, to]) => on > from - 6 && on - t.long < to);
        if (own.some(([n]) => this.owners.has(n)) || this.all.some((o) => o.run === t.run && Math.abs(o.at - on) < t.long + 40)) continue;
        for (const [n] of own) this.owners.set(n, t);
        t.next = this.lines[t.run].stops.findIndex((v) => v > on);
        if (t.next < 0) t.next = this.lines[t.run].stops.length;
        this.all.push(t);
        break;
      }
    }
  }

  step(dt: number, player: Body, cars: readonly Vehicle[]) {
    if (dt <= 0) return;
    this.near.length = 0;
    for (const t of this.all) if (Math.hypot(t.x - player.x, t.z - player.z) < NEAR) this.near.push(t); else t.claim.length = 0;
    for (const t of this.all) this.drive(t, dt, player, cars, this.near.includes(t));
  }

  private drive(t: Tram, dt: number, player: Body, cars: readonly Vehicle[], near: boolean) {
    const line = this.lines[t.run], { run } = line, sort = SORTS[t.kind], end = run.length;
    t.quiet -= dt;
    if (t.wait > 0) {
      t.wait -= dt; t.speed = 0; t.held = 0; t.claim.length = 0;
      if (near && t.wait < READY && t.at < end - 0.5) this.watch(t, line, player, cars, 6, () => {});
      if (t.wait > 0) return;
      if (t.at > end - 0.5 && !this.turnBack(t)) { t.wait = 1; return; }
      if (near) this.ring(t);
      this.stand(t);
      return;
    }
    if (t.back > 0 && near && this.freeBehind(t, line, player, cars)) {
      const d = Math.min(t.back, 0.9 * dt);
      t.back -= d; t.at -= d; t.speed = 0; t.claim.length = 0; t.held = PATIENCE + 0.01; // and then it gives the car some time
      this.stand(t);
      return;
    }
    t.back = 0;
    // how far it may go
    let stop = end, why = 'end', most = line.limit[run.index(t.at)];
    const until = (at: number, what: string) => { if (at < stop) { stop = at; why = what; } };
    if (t.next < line.stops.length) until(line.stops[t.next], 'stop');
    for (const o of this.all) if (o !== t && o.run === t.run && o.at > t.at) until(o.at - o.long - 4, 'tram');
    const brakes = (t.speed * t.speed) / (2 * sort.brake) + 6;
    for (const [n, from, to] of run.shared) {
      if (from > t.at + brakes + 4 || to < t.at - t.long) continue;
      if (this.owners.get(n) === t) continue;
      if (!this.owners.has(n) && this.wayOut(t, n, to)) { this.owners.set(n, t); continue; }
      if (from > t.at - 2) until(Math.max(t.at, from - 2), 'single');
    }
    let hard = sort.brake * 1.25;
    if (near) {
      const d = this.watch(t, line, player, cars, brakes, until);
      if (d < most) { most = d; hard = HARDEST; if (d < Math.max(t.speed, 0.4)) why = 'car'; }
    }
    const v = Math.min(most, Math.sqrt(2 * sort.brake * Math.max(0, stop - t.at)));
    t.speed = t.speed < v ? Math.min(v, t.speed + sort.pull * dt) : Math.max(v, t.speed - hard * dt);
    t.at = Math.min(end, t.at + t.speed * dt);
    if (t.speed > 2) t.tries = 0;
    t.why = why;
    t.held = t.speed < 0.3 && (why === 'car' || why === 'crossing') ? t.held + dt : Math.max(0, t.held - 3 * dt);
    if (stop - t.at < 0.3 && t.speed < 0.8) {
      if (why === 'stop' || why === 'end') {
        t.speed = 0;
        if (why === 'stop') t.next++;
        t.wait = sort.wait * (t.at > end - 0.5 ? 1.4 : 0.8 + 0.4 * Math.abs(Math.sin(t.at * 7.3 + t.run)));
      }
    }
    // it has left a stretch of single track
    for (const [n, from, to] of run.shared) if (this.owners.get(n) === t && t.at - t.long > to && !run.shared.some((o) => o[0] === n && o[1] > from && o[1] < t.at + brakes + 4)) this.owners.delete(n);
    this.stand(t);
  }

  /** Whether the track behind a stretch where only one tram may be has room, so that nobody has to stop on it. */
  private wayOut(t: Tram, n: number, to: number): boolean {
    const { run } = this.lines[t.run], after = run.shared.filter(([, from]) => from > to).sort((a, b) => a[1] - b[1])[0]?.[1] ?? run.length;
    return !this.all.some((o) => o !== t && o.run === t.run && o.at > t.at && o.at - o.long < Math.min(after, to + t.long + 30)) && (to < run.length - 1 || this.entry(t, this.lines[run.after].run, n));
  }
  /** The same for the way back, if it begins on the same track. */
  private entry(t: Tram, back: Run, n: number): boolean {
    const own = back.shared.find((o) => o[0] === n && o[1] < 1);
    return !own || !this.all.some((o) => o !== t && this.lines[o.run].run === back && o.at - o.long < own[2] + 2);
  }

  /** At the end of a run, the front becomes the back. */
  private turnBack(t: Tram): boolean {
    const back = this.lines[t.run].run.after, { run, stops } = this.lines[back];
    if (this.all.some((o) => o !== t && o.run === back && o.at - o.long < t.long + 5)) return false;
    const before = this.lines[t.run].run.shared.filter(([n]) => this.owners.get(n) === t);
    t.run = back; t.at = t.long;
    t.next = stops.findIndex((v) => v > t.long + 1);
    if (t.next < 0) t.next = stops.length;
    for (const [n] of before) if (!run.shared.some(([m, from]) => m === n && from < t.long)) this.owners.delete(n);
    for (const [n, from] of run.shared) if (from < t.long && !this.owners.has(n)) this.owners.set(n, t);
    return true;
  }

  ring(t: Tram) { if (t.quiet > 0) return; t.quiet = 1.3; if (this.rings.length < 4) this.rings.push({ x: t.x, z: t.z, old: t.kind === 'old' }); }

  // ---------------------------------------------------------------- cars
  /** Whether cars cross the track at a place or come the other way (2), or go the same way (3). */
  private traffic(line: Line, k: number): number {
    if (line.shared[k] || !this.lanes) return line.shared[k];
    const { roads: r } = this.lanes, n = r.nodes, p = line.run.at(k * STEP, this.rail), room = HALF[line.run.kind] + 0.95;
    let found = 1;
    for (const e of r.within(p.x - 14, p.z - 14, p.x + 14, p.z + 14)) for (const d of r.covered[e] ? [] : [e * 2, e * 2 + 1]) {
      if (!this.lanes.open[d]) continue;
      const a = this.lanes.from(d) * 3, b = this.lanes.to(d) * 3, ex = n[b] - n[a], ez = n[b + 1] - n[a + 1], l = Math.hypot(ex, ez) || 1, ux = ex / l, uz = ez / l, t = (p.x - n[a]) * ux + (p.z - n[a + 1]) * uz;
      if (t < -1 || t > l + 1 || Math.abs(r.y[a / 3] + ((r.y[b / 3] - r.y[a / 3]) * t) / l - p.y) > 1.6) continue;
      const off = -(p.x - n[a]) * uz + (p.z - n[a + 1]) * ux, same = p.dx * ux + p.dz * uz > 0.8;
      for (let i = 0; i < this.lanes.lanes(d); i++) if (Math.abs(off - this.lanes.offset(d, i)) < room) found = same ? Math.max(found, 3) : 2;
      if (found === 2) return (line.shared[k] = 2);
    }
    return (line.shared[k] = found);
  }

  /** Looks for cars on the track and claims the way ahead. Returns the speed that is still safe. */
  private watch(t: Tram, line: Line, player: Body, cars: readonly Vehicle[], brakes: number, until: (at: number, what: string) => void): number {
    const { run } = line, p = this.rail, last = Math.floor(run.length / STEP) - 1, first = Math.floor(t.at / STEP);
    t.blocker = null;
    let safe = Infinity, end = Math.min(run.length, t.at + brakes + 1.6 * t.speed);
    if (t.kind === 'metro' && this.traffic(line, Math.min(last, first)) === 3) safe = IN_STREET;
    // the next crossing: nobody drives onto it any more, and the tram waits until it is free
    for (let k = first; k <= Math.min(last, Math.ceil(end / STEP)); k++) {
      if (this.traffic(line, k) !== 2 || run.isDark(k * STEP)) continue;
      let to = k;
      for (let j = k; j <= last && (j - to) * STEP < APART && (j - k) * STEP < MOST; j++) if (this.traffic(line, j) === 2) to = j;
      end = Math.max(end, (to + 1) * STEP + 2);
      if (k * STEP > t.at + 1.5 && k > first) {
        const inside = cars.filter((c) => this.on(run, c, k * STEP, (to + 1) * STEP, t.half + 0.25));
        if (inside.length) { until(Math.max(t.at, k * STEP - 3), 'crossing'); t.blocker ??= inside.reduce((a, b) => (b.stuck > a.stuck ? b : a)); }
      }
      k = to + Math.ceil(APART / STEP);
    }
    const tired = t.held % AGAIN > PATIENCE;
    t.claim.length = 0;
    if (!tired) for (let s = t.at; s < end; s += STEP) { run.at(s, p); t.claim.push(p.x, p.y, p.z); }
    // whoever is on the track, and gets on slower than the tram
    const look = brakes + 12;
    for (const o of [player, ...cars]) {
      if (Math.abs(o.x - t.x) > look + 12 || Math.abs(o.z - t.z) > look + 12 || Math.abs(o.y - t.y) > 4) continue;
      const s = this.meets(run, o, t.at + 0.5, Math.min(run.length, t.at + look), t.half + (o === player ? 0.3 : 0.15));
      if (s < 0) continue;
      run.at(s, p);
      const along = Math.max(0, o.vx * p.dx + o.vz * p.dz), room = Math.max(0, s - t.at - 2);
      safe = Math.min(safe, Math.sqrt(along * along + 2 * 1.5 * room) * (room < 0.3 && along < 1 ? 0 : 1));
      if (o !== player && room < 4) {
        const c = o as Vehicle;
        t.blocker = c;
        if (room < 1 && t.held > PATIENCE && c.stuck > PATIENCE && t.parts.includes(c.behind as Part)) t.back = BACK * Math.min(4, ++t.tries);
      }
      if (o === player && t.speed > 1) this.ring(t);
    }
    return safe;
  }

  /** Whether a tram can back up a little: nobody is behind it, and it stays on track that is still its own. */
  private freeBehind(t: Tram, { run }: Line, player: Body, cars: readonly Vehicle[]): boolean {
    const tail = t.at - t.long, from = tail - t.back - 1.5;
    if (from < 0 || run.shared.some(([n, , to]) => to > from && to < tail && this.owners.get(n) !== t)) return false;
    if (this.all.some((o) => o !== t && o.run === t.run && o.at < t.at && o.at > from - 3)) return false;
    return ![player, ...cars].some((o) => Math.hypot(o.x - t.x, o.z - t.z) < 2 * t.long + 12 && this.on(run, o, from, tail - 0.5, t.half + 0.1));
  }

  /** The first place between two on a run where a car is in the way, or -1. */
  private meets(run: Run, o: Body, from: number, to: number, half: number): number {
    const ox = -Math.sin(o.yaw), oz = -Math.cos(o.yaw), core = Math.max(0, o.long - o.wide), room = half + o.wide, p = this.rail;
    for (let s = from; s <= to; s += 1.5) {
      run.at(s, p);
      const dx = p.x - o.x, dz = p.z - o.z, k = Math.max(-core, Math.min(core, dx * ox + dz * oz));
      if (Math.hypot(dx - ox * k, dz - oz * k) < room && Math.abs(p.y - o.y) < 2.5) return s;
    }
    return -1;
  }
  private on(run: Run, o: Body, from: number, to: number, half: number) {
    const m = run.at((from + to) / 2, this.rail), reach = (to - from) / 2 + 8;
    return Math.abs(m.x - o.x) < reach && Math.abs(m.z - o.z) < reach && this.meets(run, o, from, to, half) >= 0;
  }

  // ---------------------------------------------------------------- where its pieces are
  private stand(t: Tram) {
    const { run, deep } = this.lines[t.run], a = this.rail, old = t.kind === 'old';
    let s = t.at, front = run.at(old ? s - 2.7 : s, { ...a });
    for (const p of t.parts) {
      const l = p.long * 2, back = run.at(old ? s - 5.9 : s - l, { ...a }), dx = front.x - back.x, dz = front.z - back.z, d = Math.hypot(dx, dz) || 1;
      p.x = (front.x + back.x) / 2; p.z = (front.z + back.z) / 2; p.y = (front.y + back.y) / 2; p.wire = (front.wire + back.wire) / 2;
      p.yaw = Math.atan2(-dx / d, -dz / d); p.slope = (front.y - back.y) / d;
      p.vx = (dx / d) * t.speed; p.vz = (dz / d) * t.speed;
      const from = s - l, to = s;
      p.hidden = d > l + 1 || deep.some(([u, v]) => from >= u - 0.1 && to <= v + 0.1);
      s -= l; front = back;
    }
  }
}
