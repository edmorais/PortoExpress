import { COLOUR_IDS, FACTORY, type ColourId } from '../car/colours.ts';
import { FIRST, IDS, VEHICLES, type VehicleId } from '../car/vehicles.ts';
import type { Result } from './shift.ts';
import { friends, pleases, type Friends } from './regulars.ts';
import { owned, type Owned } from './upgrades.ts';

/** What the game remembers between visits. */
export interface Progress {
  /** Days of work finished. */
  days: number;
  /** Euros. */
  savings: number;
  best: number;
  packages: number;
  /** Packages that arrived in time and in good condition. */
  good: number;
  upgrades: Owned;
  regulars: Friends;
  /** What the player drives, and the vans they have bought. */
  vehicle: VehicleId;
  vans: VehicleId[];
  /** What each of them was painted in, if it is not the colour from the factory. */
  paint: Paint;
}
export type Paint = Partial<Record<VehicleId, ColourId>>;
export const NOTHING: Progress = { days: 0, savings: 0, best: 0, packages: 0, good: 0, upgrades: {}, regulars: {}, vehicle: FIRST, vans: [], paint: {} };
const VERSION = 1;

export const isGood = (r: Result) => !r.ruined && pleases(r.job);
export const cents = (euros: number) => Math.round(euros * 100) / 100;

export const colourOf = (p: Progress, id: VehicleId): ColourId => p.paint[id] ?? FACTORY;
/** Painting costs nothing. */
export const paint = (p: Progress, id: VehicleId, colour: ColourId): Progress => ({ ...p, paint: painted({ ...p.paint, [id]: colour }) });
/** Keeps only cars and colours that exist, whatever was saved. */
function painted(saved: unknown): Paint {
  const all = (saved ?? {}) as Record<string, unknown>, out: Paint = {};
  for (const id of IDS) { const c = COLOUR_IDS.find((k) => k === all[id]); if (c && c !== FACTORY) out[id] = c; }
  return out;
}

/** Reads what was saved. best: what the game saved before it knew about days. Anything damaged counts as nothing. */
export function readProgress(words: string | null, best: string | null = null): Progress {
  try {
    const saved = JSON.parse(words ?? '') as Record<string, unknown>;
    if (saved.version === VERSION) {
      const number = (key: keyof Progress) => { const v = Number(saved[key]); return Number.isFinite(v) && v > 0 ? v : 0; };
      const vans = IDS.filter((id) => VEHICLES[id].price && Array.isArray(saved.vans) && saved.vans.includes(id)), vehicle = IDS.find((id) => id === saved.vehicle && (!VEHICLES[id].price || vans.includes(id))) ?? FIRST;
      return { days: Math.floor(number('days')), savings: cents(number('savings')), best: cents(number('best')), packages: Math.floor(number('packages')), good: Math.floor(number('good')), upgrades: owned(saved.upgrades), regulars: friends(saved.regulars), vehicle, vans, paint: painted(saved.paint) };
    }
  } catch { /* nothing saved yet, or not by this game */ }
  const earned = Number(best);
  return earned > 0 && Number.isFinite(earned) ? { ...NOTHING, days: 1, savings: cents(earned), best: cents(earned) } : NOTHING;
}
export const writeProgress = (p: Progress) => JSON.stringify({ version: VERSION, ...p });

/** A shift that was ended before anything arrived does not count as a day. */
export const counts = (shift: { left: number; results: Result[] }) => shift.left <= 0 || shift.results.length > 0;

export function afterShift(p: Progress, shift: { left: number; money: number; results: Result[] }): Progress {
  if (!counts(shift)) return p;
  const regulars = { ...p.regulars };
  for (const r of shift.results) if (r.job.to.regular && isGood(r)) regulars[r.job.to.regular] = (regulars[r.job.to.regular] ?? 0) + 1;
  return {
    ...p, regulars, days: p.days + 1, savings: cents(p.savings + shift.money), best: Math.max(p.best, shift.money),
    packages: p.packages + shift.results.filter((r) => !r.ruined).length, good: p.good + shift.results.filter(isGood).length,
  };
}
