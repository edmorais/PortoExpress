import { FIRST, IDS, VEHICLES, type VehicleId } from '../car/vehicles.ts';
import { cents, type Progress } from './progress.ts';

/** What the workshop sells. Names and descriptions are in src/text. */
export type UpgradeId = 'boxes' | 'gps' | 'tyres' | 'engine' | 'rack';
/** What is in one car or van: how many times each has been bought. */
export type Owned = Partial<Record<UpgradeId, number>>;
/** Every car and van has its own. What works in all of them is under "all". */
export type Upgrades = Partial<Record<VehicleId | 'all', Owned>>;

/** A normal shift earns €55 to €105, more with a good name in the city. The first things are cheap, so that there is something to buy after a day or two. prices: one for each level, for the hatchback. all: bought once for every car and van. */
export const UPGRADES: { id: UpgradeId; prices: number[]; all?: boolean }[] = [
  { id: 'boxes', prices: [60, 180], all: true },
  { id: 'gps', prices: [50] },
  { id: 'tyres', prices: [70, 200] },
  { id: 'engine', prices: [80, 240] },
  { id: 'rack', prices: [220] },
];
const kind = (id: UpgradeId) => UPGRADES.find((u) => u.id === id)!;
/** Everything that is in one of them. */
export const inside = (p: Pick<Progress, 'upgrades'>, car: VehicleId): Owned => ({ ...p.upgrades[car], ...p.upgrades.all });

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

/** Two cars are there from the first day. The others have to be bought. */
export const mayDrive = (p: Progress, car: VehicleId) => !VEHICLES[car].price || p.fleet.includes(car);
export const canBuyCar = (p: Progress, car: VehicleId) => !mayDrive(p, car) && VEHICLES[car].price <= p.savings;
export const drive = (p: Progress, car: VehicleId): Progress => (mayDrive(p, car) ? { ...p, vehicle: car } : p);
/** Whoever buys one also gets in. */
export const buyCar = (p: Progress, car: VehicleId): Progress => (canBuyCar(p, car) ? { ...p, savings: cents(p.savings - VEHICLES[car].price), fleet: [...p.fleet, car], vehicle: car } : p);

/** What the next level costs in this car, or null when there is none. */
export function priceOf(p: Progress, id: UpgradeId, car: VehicleId = p.vehicle): number | null {
  const { prices, all } = kind(id), price = prices[inside(p, car)[id] ?? 0];
  return price === undefined ? null : all ? price : Math.round((price * VEHICLES[car].parts) / 5) * 5;
}
/** Only what works in all of them can be bought for a car that is still for sale. */
export const fits = (p: Progress, id: UpgradeId, car: VehicleId = p.vehicle) => !!kind(id).all || mayDrive(p, car);
export const canBuy = (p: Progress, id: UpgradeId, car: VehicleId = p.vehicle) => { const price = priceOf(p, id, car); return price !== null && price <= p.savings && fits(p, id, car); };
export function buy(p: Progress, id: UpgradeId, car: VehicleId = p.vehicle): Progress {
  if (!canBuy(p, id, car)) return p;
  const place = kind(id).all ? 'all' : car, there = p.upgrades[place] ?? {};
  return { ...p, savings: cents(p.savings - priceOf(p, id, car)!), upgrades: { ...p.upgrades, [place]: { ...there, [id]: (there[id] ?? 0) + 1 } } };
}
/** How many times it has been bought, for all cars together. */
export const timesBought = (p: Progress, id: UpgradeId) => Object.values(p.upgrades).reduce((sum, u) => sum + (u[id] ?? 0), 0);
/** Are the savings enough for another car, or for something in the one that the player drives? */
export const canBuyAny = (p: Progress) => UPGRADES.some((u) => canBuy(p, u.id)) || IDS.some((id) => canBuyCar(p, id));

/** Keeps only levels that exist, whatever was saved. */
function owned(saved: unknown, wanted = UPGRADES): Owned {
  const levels = (saved ?? {}) as Record<string, unknown>, out: Owned = {};
  for (const { id, prices } of wanted) {
    const level = Math.min(prices.length, Math.floor(Number(levels[id])));
    if (level > 0) out[id] = level;
  }
  return out;
}
/** The same for every car, with each upgrade only where it belongs. */
export function readUpgrades(saved: unknown): Upgrades {
  const all = (saved ?? {}) as Record<string, unknown>, out: Upgrades = {};
  for (const place of ['all', ...IDS] as const) {
    const there = owned(all[place], UPGRADES.filter((u) => !!u.all === (place === 'all')));
    if (Object.keys(there).length) out[place] = there;
  }
  return out;
}
/** The same things for one car alone. */
export const only = (car: VehicleId, things: unknown): Upgrades => readUpgrades({ all: things, [car]: things });
/** Reads "all" or "gps,tyres,engine1" from the address of the page. Without a number, it is the highest level. */
export function readOwned(words: string): Owned {
  const list = words.split(',');
  return owned(Object.fromEntries(UPGRADES.map(({ id, prices }) => {
    const word = list.find((w) => w.replace(/\d$/, '') === id);
    return [id, words === 'all' ? prices.length : word ? Number(word.slice(id.length) || prices.length) : 0];
  })));
}
