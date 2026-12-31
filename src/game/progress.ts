import { COLOUR_IDS, FACTORY, type ColourId } from '../car/colours.ts';
import { FIRST, IDS, VEHICLES, type VehicleId } from '../car/vehicles.ts';
import { SPECIALS, type SpecialId } from './items.ts';
import type { Result } from './shift.ts';
import { hear, readFame, type Fame } from './quarters.ts';
import { friends, pleases, type Friends } from './regulars.ts';
import { only, readUpgrades, type Upgrades } from './upgrades.ts';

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
  upgrades: Upgrades;
  regulars: Friends;
  /** How well known the player is in each quarter of the city. */
  fame: Fame;
  /** What the player drives, and the cars and vans they have bought. */
  vehicle: VehicleId;
  fleet: VehicleId[];
  /** What each of them was painted in, if it is not the colour from the factory. */
  paint: Paint;
  /** The kinds of special package that they have had on board. */
  specials: SpecialId[];
}
export type Paint = Partial<Record<VehicleId, ColourId>>;
export const NOTHING: Progress = { days: 0, savings: 0, best: 0, packages: 0, good: 0, upgrades: {}, regulars: {}, fame: {}, vehicle: FIRST, fleet: [], paint: {}, specials: [] };
/** In the first one, all cars shared their upgrades, and the estate was free. */
const VERSION = 2;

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
    if (saved.version === VERSION || saved.version === 1) {
      const number = (key: keyof Progress) => { const v = Number(saved[key]); return Number.isFinite(v) && v > 0 ? v : 0; };
      const old = saved.version === 1, list = old ? saved.vans : saved.fleet;
      // whoever drove the estate when it was free keeps it
      const fleet = IDS.filter((id) => VEHICLES[id].price && ((Array.isArray(list) && list.includes(id)) || (old && id === 'estate' && saved.vehicle === id)));
      const vehicle = IDS.find((id) => id === saved.vehicle && (!VEHICLES[id].price || fleet.includes(id))) ?? FIRST;
      // and what was in all cars is now in the one that the player drove
      const upgrades = old ? only(vehicle, saved.upgrades) : readUpgrades(saved.upgrades);
      return { days: Math.floor(number('days')), savings: cents(number('savings')), best: cents(number('best')), packages: Math.floor(number('packages')), good: Math.floor(number('good')), upgrades, regulars: friends(saved.regulars), fame: readFame(saved.fame), vehicle, fleet, paint: painted(saved.paint), specials: SPECIALS.map((s) => s.id).filter((id) => Array.isArray(saved.specials) && saved.specials.includes(id)) };
    }
  } catch { /* nothing saved yet, or not by this game */ }
  const earned = Number(best);
  return earned > 0 && Number.isFinite(earned) ? { ...NOTHING, days: 1, savings: cents(earned), best: cents(earned) } : NOTHING;
}
export const writeProgress = (p: Progress) => JSON.stringify({ version: VERSION, ...p });

/** Money that did not come from a shift. */
export const gift = (p: Progress, euros: number): Progress => ({ ...p, savings: cents(p.savings + euros) });

/** A shift that was ended before anything arrived does not count as a day. */
export const counts = (shift: { left: number; results: Result[] }) => shift.left <= 0 || shift.results.length > 0;

export function afterShift(p: Progress, shift: { left: number; money: number; results: Result[]; special?: SpecialId[] }): Progress {
  if (!counts(shift)) return p;
  const regulars = { ...p.regulars };
  for (const r of shift.results) if (r.job.to.regular && isGood(r)) regulars[r.job.to.regular] = (regulars[r.job.to.regular] ?? 0) + 1;
  return {
    ...p, regulars, fame: shift.results.reduce((fame, r) => hear(fame, r, p.fame), p.fame), specials: SPECIALS.map((s) => s.id).filter((id) => p.specials.includes(id) || shift.special?.includes(id)), days: p.days + 1, savings: cents(p.savings + shift.money), best: Math.max(p.best, shift.money),
    packages: p.packages + shift.results.filter((r) => !r.ruined).length, good: p.good + shift.results.filter(isGood).length,
  };
}
