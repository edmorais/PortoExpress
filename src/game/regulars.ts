import type { ItemId } from './items.ts';

/** Customers who come back. Their names and stories are in src/text/talk.*.ts, and their faces in src/ui/faces.ts. */
export type RegularId = 'graca' | 'baltasar' | 'tome' | 'helena' | 'quintela' | 'bia' | 'salgado' | 'zulmira' | 'leonor' | 'fonseca' | 'ingrid' | 'valdemar' | 'rosario' | 'martim' | 'lurdes' | 'nelo';
export interface Regular {
  id: RegularId;
  /** They live at the address of this street that is closest to this point. */
  street: string; lat: number; lon: number;
  /** What they order, one thing for each part of their story. Later it can be any of them. */
  items: ItemId[];
  /** Time and tip for speed, compared with other customers. */
  time: number; tip: number;
  /** The package has to arrive in at least this condition to please them. */
  fussy: number;
}
/** Every place where shifts start (src/places.ts) has at least one of them near it, and at least one lives in every quarter. */
export const REGULARS: Regular[] = [
  { id: 'graca', street: 'Rua de São João', lat: 41.1417, lon: -8.6143, items: ['medicine', 'flowers', 'flowers', 'cake', 'flowers'], time: 1.2, tip: 1, fussy: 0.7 },
  { id: 'baltasar', street: 'Rua de Fernandes Tomás', lat: 41.1497, lon: -8.6045, items: ['fish', 'crockery', 'fish', 'crockery', 'fish'], time: 0.88, tip: 1.6, fussy: 0.7 },
  { id: 'tome', street: 'Rua da Torrinha', lat: 41.153, lon: -8.62, items: ['guitar', 'papers', 'guitar', 'papers', 'flowers'], time: 1.05, tip: 1, fussy: 0.7 },
  { id: 'helena', street: 'Rua da Constituição', lat: 41.1615, lon: -8.603, items: ['books', 'papers', 'books', 'painting', 'books'], time: 1, tip: 1, fussy: 0.7 },
  { id: 'quintela', street: 'Rua de General Torres', lat: 41.137, lon: -8.6105, items: ['computer', 'washer', 'computer', 'washer', 'papers'], time: 1, tip: 1.3, fussy: 0.9 },
  { id: 'bia', street: 'Rua do Bonfim', lat: 41.15, lon: -8.5965, items: ['papers', 'books', 'papers', 'cake', 'papers'], time: 1, tip: 1, fussy: 0.7 },
  { id: 'salgado', street: 'Rua de Gondarém', lat: 41.1559, lon: -8.6797, items: ['papers', 'books', 'crockery', 'cake', 'flowers'], time: 1.1, tip: 1.2, fussy: 0.7 },
  { id: 'zulmira', street: 'Rua Heróis de França', lat: 41.1829, lon: -8.6947, items: ['crockery', 'papers', 'books', 'medicine', 'flowers'], time: 0.92, tip: 1.4, fussy: 0.7 },
  { id: 'leonor', street: 'Rua do Campo Alegre', lat: 41.153, lon: -8.6384, items: ['painting', 'tiles', 'flowers', 'crockery', 'papers'], time: 1.05, tip: 1.3, fussy: 0.9 },
  { id: 'fonseca', street: 'Rua da Vigorosa', lat: 41.1666, lon: -8.5917, items: ['papers', 'medicine', 'flowers', 'cake', 'papers'], time: 0.92, tip: 1.3, fussy: 0.7 },
  { id: 'ingrid', street: 'Rua de Costa Cabral', lat: 41.1713, lon: -8.5883, items: ['computer', 'books', 'fish', 'bread', 'papers'], time: 1.15, tip: 1, fussy: 0.7 },
  { id: 'valdemar', street: 'Rua do Heroísmo', lat: 41.1466, lon: -8.592, items: ['flowers', 'crockery', 'papers', 'cake', 'papers'], time: 1, tip: 1.2, fussy: 0.7 },
  { id: 'rosario', street: 'Rua Rei Ramiro', lat: 41.1386, lon: -8.623, items: ['medicine', 'fish', 'papers', 'crockery', 'flowers'], time: 1, tip: 1.3, fussy: 0.7 },
  { id: 'martim', street: 'Rua de Brito Capelo', lat: 41.1738, lon: -8.6886, items: ['books', 'papers', 'medicine', 'cake', 'painting'], time: 1.2, tip: 1, fussy: 0.7 },
  { id: 'lurdes', street: 'Rua do Monte da Estação', lat: 41.1535, lon: -8.5835, items: ['papers', 'medicine', 'bread', 'papers', 'cake'], time: 1.1, tip: 1, fussy: 0.7 },
  { id: 'nelo', street: 'Rua Central de Francos', lat: 41.1668, lon: -8.633, items: ['books', 'computer', 'papers', 'bread', 'painting'], time: 1.15, tip: 1.1, fussy: 0.7 },
];
export const regular = (id: RegularId) => REGULARS.find((r) => r.id === id)!;

/** How many parts each story has. */
export const PARTS = 5;
/** How many packages have pleased each of them. Up to PARTS, this is also how much of the story the player knows. */
export type Friends = Partial<Record<RegularId, number>>;

/** What to bring next, for somebody who has been pleased this many times. */
export const order = (r: Regular, visits: number, random: () => number) => r.items[visits < PARTS ? visits : Math.floor(random() * r.items.length)];

/** Whether a package pleases whoever gets it: in time and in good condition. */
export const pleases = (job: { left: number; condition: number; to: { regular?: RegularId } }) => job.left >= 0 && job.condition >= (job.to.regular ? regular(job.to.regular).fussy : 0.7);

/** Keeps only what makes sense, whatever was saved. */
export function friends(saved: unknown): Friends {
  const list = (saved ?? {}) as Record<string, unknown>, out: Friends = {};
  for (const { id } of REGULARS) { const n = Math.min(9999, Math.floor(Number(list[id]))); if (n > 0) out[id] = n; }
  return out;
}
/** Reads "3" (all of them have been pleased three times) or "graca2,bia5" from the address of the page. */
export function readFriends(words: string): Friends {
  const list = words.split(',');
  return friends(Object.fromEntries(REGULARS.map(({ id }) => [id, /^\d+$/.test(words) ? words : list.find((w) => w.replace(/\d+$/, '') === id)?.slice(id.length)])));
}
