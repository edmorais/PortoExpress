/** What can be in a package. Its names are in src/text. */
export interface Item {
  id: ItemId;
  /** How easily it breaks: 1 is normal. */
  fragile: number;
  /** How much the car feels it: 0 is nothing, 1 is a full car. */
  weight: number;
  /** Pay compared with a normal package. */
  pay: number;
  /** Time compared with a normal package. */
  time: number;
  /** Special packages have a rule of their own, see special.ts. */
  rule?: Rule;
  /** It only fits in something that has this much space. */
  needs?: number;
}

/** hot: it cools down. corners: it does not like them. asleep: it wakes up when the car stops. big: it needs a van, and suffers most from a crash.
 *  late: a passenger who wants to go fast. shaken: it has to stay on the road. steady: no fast starts and no hard braking. bees: no noise and no knocks. */
export type Rule = 'hot' | 'corners' | 'asleep' | 'big' | 'late' | 'shaken' | 'steady' | 'bees';
export type SpecialId = 'francesinha' | 'weddingCake' | 'rooster' | 'piano' | 'guest' | 'oldPort' | 'clock' | 'beehive';
export type ItemId = SpecialId | 'books' | 'cake' | 'flowers' | 'medicine' | 'tiles' | 'crockery' | 'guitar' | 'computer' | 'bread' | 'painting' | 'washer' | 'papers' | 'fish' | 'port' | 'tins';

export const ITEMS: Item[] = [
  { id: 'books', fragile: 0.4, weight: 0.6, pay: 1, time: 1.05 },
  { id: 'cake', fragile: 1.7, weight: 0.05, pay: 1.35, time: 1.1 },
  { id: 'flowers', fragile: 1.0, weight: 0.05, pay: 1, time: 1 },
  { id: 'medicine', fragile: 0.7, weight: 0.05, pay: 1.3, time: 0.88 },
  { id: 'tiles', fragile: 1.3, weight: 0.8, pay: 1.3, time: 1.1 },
  { id: 'crockery', fragile: 1.8, weight: 0.4, pay: 1.4, time: 1.1 },
  { id: 'guitar', fragile: 1.1, weight: 0.1, pay: 1.1, time: 1 },
  { id: 'computer', fragile: 1.2, weight: 0.2, pay: 1.2, time: 1 },
  { id: 'bread', fragile: 0.3, weight: 0.15, pay: 1.05, time: 0.92 },
  { id: 'painting', fragile: 1.1, weight: 0.1, pay: 1.25, time: 1.05 },
  { id: 'washer', fragile: 0.6, weight: 1, pay: 1.35, time: 1.12 },
  { id: 'papers', fragile: 0.15, weight: 0, pay: 1.15, time: 0.88 },
  { id: 'fish', fragile: 0.3, weight: 0.4, pay: 1.2, time: 0.9 },
];

/** Only the shops have these: see shops.ts. */
export const SHOP_ITEMS: Item[] = [
  { id: 'port', fragile: 1.4, weight: 0.45, pay: 1.35, time: 1.05 },
  { id: 'tins', fragile: 0.2, weight: 0.3, pay: 1.2, time: 1 },
];

/** At most one of them comes with each round. New ones come in this order. */
export const SPECIALS: (Item & { id: SpecialId; rule: Rule })[] = [
  { id: 'piano', fragile: 2, weight: 1.4, pay: 1.8, time: 1.25, rule: 'big', needs: 2 },
  { id: 'francesinha', fragile: 0.8, weight: 0.05, pay: 1.6, time: 1, rule: 'hot' },
  { id: 'weddingCake', fragile: 1.8, weight: 0.15, pay: 1.7, time: 1.3, rule: 'corners' },
  { id: 'rooster', fragile: 0.9, weight: 0.05, pay: 1.6, time: 1.05, rule: 'asleep' },
  { id: 'guest', fragile: 0.5, weight: 0.2, pay: 1.65, time: 0.9, rule: 'late' },
  { id: 'oldPort', fragile: 1.9, weight: 0.6, pay: 1.65, time: 1.1, rule: 'shaken' },
  { id: 'clock', fragile: 1.6, weight: 0.5, pay: 1.7, time: 1.25, rule: 'steady' },
  { id: 'beehive', fragile: 0.7, weight: 0.15, pay: 1.6, time: 1.05, rule: 'bees' },
];
