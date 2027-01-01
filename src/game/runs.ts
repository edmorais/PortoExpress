/** Timed runs: across the city against the clock, by any way the player likes. */
import type { Roads } from '../city/roads.ts';
import { IDS, type VehicleId } from '../car/vehicles.ts';
import type { LandmarkId } from '../places.ts';
import type { Streets } from './streets.ts';

/** Bridges that runs go over, and what the map calls them. */
export const BRIDGES = { arrabida: 'Ponte da Arrábida', luis: 'Ponte Luiz I (tabuleiro inferior)', infante: 'Ponte Infante Dom Henrique', freixo: 'Ponte do Freixo' } as const;
export type BridgeId = keyof typeof BRIDGES;
export type GateId = LandmarkId | BridgeId;
export const MEDALS = ['gold', 'silver', 'bronze'] as const;
export type Medal = (typeof MEDALS)[number];
export type RunId = 'roof' | 'oldCity' | 'late' | 'bridges' | 'train' | 'sea' | 'ring' | 'across';
/** gates: the start, the places to pass on the way, in this order, and the finish. hour: always the same light. times: seconds for gold, silver and bronze. */
export interface Course { id: RunId; gates: GateId[]; hour: number; times: [number, number, number] }

/**
 * The times come from the computer, which drives the first car of the game along the route of the GPS through empty streets.
 * Up to about 86 km/h where the streets allow it, it just gets gold. At 50 km/h it gets bronze with some time to spare.
 * On the ring road that is 130 and 80 km/h. See tests/runsDrive.test.ts.
 */
export const COURSES: Course[] = [
  { id: 'roof', gates: ['batalha', 'silo'], hour: 10.5, times: [130, 145, 175] },
  { id: 'oldCity', gates: ['se', 'bolsa', 'clerigos', 'camara'], hour: 21, times: [165, 190, 240] },
  { id: 'late', gates: ['saoBento', 'feup'], hour: 8, times: [245, 290, 380] },
  { id: 'bridges', gates: ['beiraRio', 'luis', 'infante', 'pilar'], hour: 16.5, times: [240, 285, 370] },
  { id: 'train', gates: ['casaMusica', 'campanhaStation'], hour: 17.5, times: [280, 335, 440] },
  { id: 'sea', gates: ['matosinhosMarket', 'queijo', 'fozChurch'], hour: 19, times: [335, 395, 520] },
  { id: 'ring', gates: ['arrabida', 'freixo'], hour: 13, times: [330, 400, 540] },
  { id: 'across', gates: ['fozChurch', 'campanhaStation'], hour: 12, times: [390, 475, 650] },
];
/** Metres around the middle of a gate that count, seconds before the start, and how long the car goes on after the finish. */
export const GATE = { reach: 12, count: 3.4, rest: 1.8 };

export const medalOf = (c: Course, time: number): Medal | null => MEDALS.find((_, i) => time <= c.times[i]) ?? null;

/** A place to pass. y: its height, where there is another road above or below. */
export interface Gate { id: GateId; x: number; z: number; y: number }

export function gateAt(id: GateId, roads: Roads, streets: Streets): Gate {
  const stop = streets.landmarks.find((s) => s.landmark === id);
  if (stop) return { id, x: stop.x, z: stop.z, y: stop.y ?? roads.nearest(stop.x, stop.z, 30, true)!.y };
  // the piece of road that is closest to the middle of the bridge
  const { nodes, edges } = roads, name = streets.names.indexOf(BRIDGES[id as BridgeId]), all: { x: number; z: number }[] = [];
  for (let e = 0; e < roads.kinds.length; e++) {
    if (streets.name[e] !== name || !roads.connected(e)) continue;
    const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3;
    all.push({ x: (nodes[a] + nodes[b]) / 2, z: (nodes[a + 1] + nodes[b + 1]) / 2 });
  }
  const mid = (k: 'x' | 'z') => all.reduce((sum, p) => sum + p[k], 0) / all.length, x = mid('x'), z = mid('z'), away = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z);
  const at = all.reduce((a, b) => (away(b) < away(a) ? b : a)), on = roads.nearest(at.x, at.z, 5, true)!;
  return { id, x: on.x, z: on.z, y: on.y };
}

/** The best time on a course. splits: when each gate was passed, the finish too. */
export interface Best { time: number; splits: number[]; car: VehicleId }
export type Bests = Partial<Record<RunId, Best>>;

export type RunEvent =
  | { type: 'count'; left: number }
  | { type: 'go' }
  /** behind: seconds more than the best try took to get here, or below zero if this one is quicker. */
  | { type: 'gate'; gate: Gate; time: number; behind: number | null }
  | { type: 'finish'; time: number; behind: number | null; medal: Medal | null };

/** One try. */
export class Run {
  readonly course: Course;
  readonly gates: Gate[];
  /** What there was to beat at the start. */
  readonly best: Best | null;
  readonly splits: number[] = [];
  readonly events: RunEvent[] = [];
  phase: 'count' | 'going' | 'rest' | 'over' = 'count';
  /** Seconds since the start, up to the finish. */
  time = 0;
  /** The same, but goes on after the finish: the ghost drives a little further. */
  clock = 0;
  /** The gate to go to. */
  at = 1;
  private left = GATE.count;

  constructor(course: Course, gates: Gate[], best: Best | null) { this.course = course; this.gates = gates; this.best = best; }

  get gate() { return this.gates[Math.min(this.at, this.gates.length - 1)]; }
  /** The best medal that can still be had, and for how long. */
  get aim(): { medal: Medal; until: number } | null {
    const medal = medalOf(this.course, this.time);
    return medal && { medal, until: this.course.times[MEDALS.indexOf(medal)] };
  }
  /** Before the start, and after the finish, the player cannot drive. */
  get free() { return this.phase === 'going'; }

  update(dt: number, car: { x: number; y: number; z: number }) {
    if (this.phase === 'over') return;
    if (this.phase === 'count') {
      const before = Math.ceil(this.left);
      this.left -= dt;
      if (this.left <= 0) { this.phase = 'going'; this.events.push({ type: 'go' }); }
      else if (Math.ceil(this.left) < before) this.events.push({ type: 'count', left: before - 1 });
      return;
    }
    this.clock += dt;
    if (this.phase === 'rest') { if (this.clock > this.time + GATE.rest) this.phase = 'over'; return; }
    this.time = this.clock;
    const { gate } = this;
    if (Math.hypot(gate.x - car.x, gate.z - car.z) > GATE.reach || Math.abs(gate.y - car.y) > 4) return;
    const behind = this.best ? this.time - this.best.splits[this.at - 1] : null;
    this.splits.push(this.time);
    this.at++;
    if (this.at < this.gates.length) this.events.push({ type: 'gate', gate, time: this.time, behind });
    else { this.phase = 'rest'; this.events.push({ type: 'finish', time: this.time, behind, medal: medalOf(this.course, this.time) }); }
  }

  get finished() { return this.splits.length === this.gates.length - 1; }
  /** Whether this try was quicker than all before it. */
  get record() { return this.finished && (!this.best || this.time < this.best.time); }
  result(car: VehicleId): Best { return { time: this.time, splits: [...this.splits], car }; }
}

/** Reads what was saved. A course that has changed since then starts again, and anything damaged counts as nothing. */
export function readBests(words: string | null): Bests {
  const out: Bests = {};
  try {
    const saved = JSON.parse(words ?? '') as Record<string, Partial<Best> | undefined>;
    for (const { id, gates } of COURSES) {
      const b = saved[id], car = IDS.find((v) => v === b?.car), splits = b?.splits;
      if (!car || !Array.isArray(splits) || splits.length !== gates.length - 1) continue;
      if (splits.every((s, i) => Number.isFinite(s) && s > (splits[i - 1] ?? 0)) && splits[splits.length - 1] === b!.time) out[id] = { time: b!.time!, splits, car };
    }
  } catch { /* nothing saved yet */ }
  return out;
}
export const writeBests = (b: Bests) => JSON.stringify(b);
