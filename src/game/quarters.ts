import type { Job, Result } from './shift.ts';
import type { Stop } from './streets.ts';

/** The parts of the city where the player can make a name. Each is one parish or a few. In Porto these are the parishes from
 *  before 2013, which people still use. Their borders are real: see tools/quarters.ts. */
export const QUARTERS = {
  ribeira: ['Sé', 'São Nicolau', 'Miragaia'],
  baixa: ['Santo Ildefonso', 'Vitória'],
  cedofeita: ['Cedofeita'],
  bonfim: ['Bonfim'],
  campanha: ['Campanhã'],
  paranhos: ['Paranhos'],
  ramalde: ['Ramalde'],
  lordelo: ['Lordelo do Ouro', 'Massarelos'],
  foz: ['Foz do Douro', 'Nevogilde', 'Aldoar'],
  matosinhos: ['Matosinhos', 'Senhora da Hora', 'São Mamede de Infesta', 'Leça da Palmeira', 'Custóias', 'Leça do Balio'],
  gaia: ['Santa Marinha', 'São Pedro da Afurada', 'Mafamude', 'Canidelo', 'Oliveira do Douro'],
} as const;
export type QuarterId = keyof typeof QUARTERS;
export const QUARTER_IDS = Object.keys(QUARTERS) as QuarterId[];

/** Written by tools/quarters.ts. Each ring goes around a quarter or a hole in it: x, z, x, z. middle: where most of its addresses are. */
export type QuarterData = Record<QuarterId, { middle: [x: number, z: number]; rings: number[][] }>;

/** Where one quarter ends and the next begins. */
export class Quarters {
  readonly data: QuarterData;
  private boxes: { id: QuarterId; x0: number; z0: number; x1: number; z1: number }[];

  constructor(data: QuarterData) {
    this.data = data;
    this.boxes = QUARTER_IDS.map((id) => {
      const box = { id, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
      for (const r of data[id].rings) for (let i = 0; i < r.length; i += 2) { box.x0 = Math.min(box.x0, r[i]); box.x1 = Math.max(box.x1, r[i]); box.z0 = Math.min(box.z0, r[i + 1]); box.z1 = Math.max(box.z1, r[i + 1]); }
      return box;
    });
  }

  /** The quarter that a place is in. Rio Tinto, Pedrouços and Valbom, at the edge of the map, are in none. */
  at(x: number, z: number): QuarterId | null {
    for (const { id, x0, z0, x1, z1 } of this.boxes) {
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      let inside = false;
      for (const r of this.data[id].rings) {
        for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
      }
      if (inside) return id;
    }
    return null;
  }
  /** Writes down for every address which quarter its door is in. */
  mark(...lists: Stop[][]) { for (const list of lists) for (const s of list) s.quarter = this.at(s.doorX, s.doorZ) ?? undefined; }
}

/** What makes a name, and what it is worth. */
export const NAME = {
  /** So many good words for each star. */
  stars: [1, 3, 7],
  /** New stars in one day, all quarters together. */
  starsDay: 1,
  /** Only a package in a better condition than this makes people talk. */
  intact: 0.98,
  /** Somebody who comes back tells more people. */
  regular: 2,
  /** What every star adds to the tip, as a share of the pay. */
  tip: 0.07,
  /** With this many stars, the shop of the quarter sends its packages with the player. They pay so much more, and one shop a day has some. */
  shop: 2, shopPay: 1.25,
  /** With all of them there is a present. */
  gift: 25,
};
export const MOST_STARS = NAME.stars.length;

/** How many people have said something good about the player in each quarter. It never gets less. */
export type Fame = Partial<Record<QuarterId, number>>;
export const starsOf = (words = 0) => NAME.stars.filter((n) => words >= n).length;
export const starsIn = (fame: Fame, id: QuarterId | null | undefined) => (id ? starsOf(fame[id]) : 0);
/** How many good words are missing for the next star. 0: the player has them all. */
export const missing = (words = 0) => (NAME.stars.find((n) => n > words) ?? words) - words;
export const allStars = (fame: Fame) => QUARTER_IDS.reduce((sum, id) => sum + starsIn(fame, id), 0);
/** The whole city knows the player. */
export const famous = (fame: Fame) => allStars(fame) === QUARTER_IDS.length * MOST_STARS;

/** Whether people talk about a delivery: in time, and the package as good as new. What counts is the number on the screen. */
export const praised = (job: Pick<Job, 'left' | 'condition'>) => job.left >= 0 && Math.round(job.condition * 100) > NAME.intact * 100;

/** What people say after a package has arrived. morning: what they said before this day, for there is only one new star a day.
 *  After that, the next star of every quarter stays one good word away until tomorrow. */
export function hear(fame: Fame, { job, ruined }: Pick<Result, 'job' | 'ruined'>, morning: Fame): Fame {
  const { quarter, regular } = job.to;
  if (!quarter || ruined || !praised(job)) return fame;
  const before = fame[quarter] ?? 0, most = starsOf(before) + allStars(morning) + NAME.starsDay - allStars(fame), next = NAME.stars[most] ?? Infinity;
  const words = Math.min(before + (regular ? NAME.regular : 1), next - 1);
  return words > before ? { ...fame, [quarter]: words } : fame;
}

/** Keeps only what makes sense, whatever was saved. */
export function readFame(saved: unknown): Fame {
  const list = (saved ?? {}) as Record<string, unknown>, out: Fame = {};
  for (const id of QUARTER_IDS) { const n = Math.min(9999, Math.floor(Number(list[id]))); if (n > 0) out[id] = n; }
  return out;
}
/** Reads "5" (so many good words everywhere) or "bonfim9,foz2" from the address of the page. */
export function fameFrom(words: string): Fame {
  const list = words.split(',');
  return readFame(Object.fromEntries(QUARTER_IDS.map((id) => [id, /^\d+$/.test(words) ? words : list.find((w) => w.replace(/\d+$/, '') === id)?.slice(id.length)])));
}
