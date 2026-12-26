import { FIRST, IDS, VEHICLES, type VehicleId } from '../car/vehicles.ts';
import { cents, type Progress } from './progress.ts';

/** What the workshop sells. Names and descriptions are in src/text. */
export type UpgradeId = 'gps' | 'boxes' | 'tyres' | 'engine' | 'rack';
/** How many times each has been bought. */
export type Owned = Partial<Record<UpgradeId, number>>;

/** A normal shift earns €40 to €80. prices: one for each level. */
export const UPGRADES: { id: UpgradeId; prices: number[] }[] = [
  { id: 'gps', prices: [90] },
  { id: 'boxes', prices: [60, 140] },
  { id: 'tyres', prices: [110, 220] },
  { id: 'engine', prices: [130, 260] },
  { id: 'rack', prices: [240] },
];

/** What the vehicle and its upgrades do, compared with a new hatchback. */
export interface Fittings {
  /** Shows a route on the maps. */
  gps: boolean;
  /** How much of a knock reaches the packages. */
  care: number;
  /** Tyres in corners, and brakes. */
  grip: number; braking: number;
  /** Pulling away, and the highest speed. */
  power: number; topSpeed: number;
  /** More packages in every round, and how much weight fills it. */
  room: number; space: number;
}
/** What was bought once is in whatever the player drives. */
export function fit(owned: Owned, id: VehicleId = FIRST): Fittings {
  const { gps = 0, boxes = 0, tyres = 0, engine = 0, rack = 0 } = owned, v = VEHICLES[id];
  return {
    gps: gps > 0, care: v.care * [1, 0.65, 0.4][boxes], grip: v.grip * (1 + 0.1 * tyres), braking: v.braking * (1 + 0.12 * tyres),
    power: v.power * (1 + 0.16 * engine), topSpeed: v.topSpeed * (1 + 0.03 * engine), room: v.room + rack, space: v.space,
  };
}
/** The most room that there can be. */
export const MOST_ROOM = Math.max(...IDS.map((id) => VEHICLES[id].room)) + 1;
export const STANDARD = fit({});

/** What the next level costs, or null when there is none. */
export const priceOf = (owned: Owned, id: UpgradeId): number | null => UPGRADES.find((u) => u.id === id)!.prices[owned[id] ?? 0] ?? null;
export const canBuy = (p: Progress, id: UpgradeId) => { const price = priceOf(p.upgrades, id); return price !== null && price <= p.savings; };
export function buy(p: Progress, id: UpgradeId): Progress {
  if (!canBuy(p, id)) return p;
  return { ...p, savings: cents(p.savings - priceOf(p.upgrades, id)!), upgrades: { ...p.upgrades, [id]: (p.upgrades[id] ?? 0) + 1 } };
}

/** The three cars are there from the first day. A van has to be bought. */
export const mayDrive = (p: Progress, id: VehicleId) => !VEHICLES[id].price || p.vans.includes(id);
export const canBuyVan = (p: Progress, id: VehicleId) => !mayDrive(p, id) && VEHICLES[id].price <= p.savings;
export const drive = (p: Progress, id: VehicleId): Progress => (mayDrive(p, id) ? { ...p, vehicle: id } : p);
/** Whoever buys a van also gets in. */
export const buyVan = (p: Progress, id: VehicleId): Progress => (canBuyVan(p, id) ? { ...p, savings: cents(p.savings - VEHICLES[id].price), vans: [...p.vans, id], vehicle: id } : p);
/** Is there anything in the workshop that the savings are enough for? */
export const canBuyAny = (p: Progress) => UPGRADES.some((u) => canBuy(p, u.id)) || IDS.some((id) => canBuyVan(p, id));

/** Keeps only levels that exist, whatever was saved. */
export function owned(saved: unknown): Owned {
  const levels = (saved ?? {}) as Record<string, unknown>, out: Owned = {};
  for (const { id, prices } of UPGRADES) {
    const level = Math.min(prices.length, Math.floor(Number(levels[id])));
    if (level > 0) out[id] = level;
  }
  return out;
}
/** Reads "all" or "gps,tyres,engine1" from the address of the page. Without a number, it is the highest level. */
export function readOwned(words: string): Owned {
  const list = words.split(',');
  return owned(Object.fromEntries(UPGRADES.map(({ id, prices }) => {
    const word = list.find((w) => w.replace(/\d$/, '') === id);
    return [id, words === 'all' ? prices.length : word ? Number(word.slice(id.length) || prices.length) : 0];
  })));
}
