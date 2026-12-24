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
}

export type ItemId = 'books' | 'cake' | 'flowers' | 'medicine' | 'tiles' | 'crockery' | 'guitar' | 'computer' | 'bread' | 'painting' | 'washer' | 'papers' | 'fish';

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
