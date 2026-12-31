/**
 * What is different about a day: rain, fog from the river, or roadworks. It follows from the number of the day, so the
 * garage can say what is coming, and those who play a day again get the same one.
 */
export const KINDS = ['fair', 'rain', 'fog', 'works'] as const;
export type DayKind = (typeof KINDS)[number];
/** The ones worth a word. */
export type Unusual = Exclude<DayKind, 'fair'>;

/** Three rounds of the nine places where a day can start (see places.ts), and then again from the beginning. The first two
 *  days are for learning the game. Fog lies low, so it comes when the day starts by the river or the sea. */
const ROUND: DayKind[] = [
  'fair', 'fair', 'rain', 'fair', 'works', 'fair', 'fog', 'fair', 'works',
  'rain', 'fair', 'fair', 'fog', 'fair', 'works', 'fair', 'rain', 'fair',
  'works', 'fair', 'rain', 'fair', 'works', 'fog', 'fair', 'rain', 'fair',
];

/** day: the first is 1. */
export const kindOf = (day: number): DayKind => ROUND[(day - 1) % ROUND.length];
/** How many days of a kind there have been before this one. */
export function timesBefore(day: number, kind = kindOf(day)): number {
  let n = 0;
  for (let d = 1; d < day; d++) if (kindOf(d) === kind) n++;
  return n;
}
/** Reads a kind from the address of the page. */
export const readKind = (words: string | null): DayKind | null => KINDS.find((k) => k === words) ?? null;
