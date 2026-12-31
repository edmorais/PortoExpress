/** What people look like: a body, clothes and hair, all from one number. */
import { REGULARS, type RegularId } from '../game/regulars.ts';

/** How many different people there are. The numbers after these are the regular customers, and then those who work on the roads. */
export const LOOKS = 4096;

export const SKINS = ['#f1c9a5', '#e3b08a', '#c98f64', '#8a5a3b', '#5c3a26'];
export const HAIRS = ['#2a1c14', '#4a2f1d', '#7a4f2a', '#b98d4f', '#8f8f93', '#1c1a1c'];
export const TOPS = ['#e9e4d8', '#c8452f', '#2f5f9e', '#e2b13c', '#3c7a5a', '#7d3f6b', '#2f3440', '#d9825b', '#6fa8b8', '#8a8f5a', '#b9546a', '#f3f0e6'];
/** The safety vest of those who work on the roads, after all the others. */
export const VEST = TOPS.length, VEST_COLOUR = '#ff7b17';
export const BOTTOMS = ['#2b3b57', '#23262d', '#6b5b45', '#3f5a7d', '#8a8478', '#4a3a3f', '#c2b291', '#31463a'];

/** The regular customers look like their portraits in src/ui/faces.ts. */
const plain = { woman: false, old: false, child: false, long: false, skirt: false, bag: false, hat: false, pack: false, helmet: false };
const CAST: Record<RegularId, typeof plain & { tall: number; wide: number; skin: number; hair: number; top: number; bottom: number }> = {
  graca: { ...plain, woman: true, old: true, tall: 0.88, wide: 0.98, skin: 0, hair: 4, top: 5, bottom: 4, skirt: true, bag: true },
  baltasar: { ...plain, tall: 1, wide: 1.2, skin: 1, hair: 0, top: 11, bottom: 1 },
  tome: { ...plain, tall: 1.05, wide: 0.96, skin: 1, hair: 5, top: 6, bottom: 0, long: true },
  helena: { ...plain, woman: true, tall: 0.99, wide: 0.98, skin: 3, hair: 5, top: 3, bottom: 1, long: true, bag: true },
  quintela: { ...plain, old: true, tall: 0.98, wide: 1.06, skin: 0, hair: 4, top: 8, bottom: 2 },
  bia: { ...plain, woman: true, child: true, tall: 0.72, wide: 0.76, skin: 2, hair: 1, top: 3, bottom: 3, long: true, pack: true },
  salgado: { ...plain, old: true, tall: 1.02, wide: 1.14, skin: 1, hair: 4, top: 6, bottom: 0, hat: true },
  zulmira: { ...plain, woman: true, tall: 0.95, wide: 1.16, skin: 1, hair: 1, top: 4, bottom: 5, skirt: true },
  leonor: { ...plain, woman: true, tall: 1.03, wide: 0.9, skin: 0, hair: 5, top: 11, bottom: 1, long: true },
  fonseca: { ...plain, tall: 0.96, wide: 1.1, skin: 1, hair: 1, top: 3, bottom: 1 },
  ingrid: { ...plain, woman: true, tall: 1.06, wide: 0.98, skin: 0, hair: 3, top: 1, bottom: 3, long: true, pack: true },
  valdemar: { ...plain, tall: 1.08, wide: 0.94, skin: 0, hair: 5, top: 6, bottom: 1, hat: true },
  rosario: { ...plain, woman: true, tall: 0.98, wide: 1.04, skin: 1, hair: 2, top: 4, bottom: 6, long: true, skirt: true },
  martim: { ...plain, tall: 1.04, wide: 1, skin: 2, hair: 3, top: 6, bottom: 1 },
  lurdes: { ...plain, woman: true, tall: 0.94, wide: 1.08, skin: 1, hair: 2, top: 2, bottom: 0, skirt: true },
  nelo: { ...plain, tall: 1.03, wide: 1.12, skin: 2, hair: 0, top: 6, bottom: 1, hat: true },
};
/** The number of a regular customer. */
export const lookOf = (id: RegularId) => LOOKS + REGULARS.findIndex((r) => r.id === id);

/** The number of somebody who works on the roads. */
export const worker = (n: number) => LOOKS + REGULARS.length + n;

/** Whether somebody has an umbrella with them when it rains. Regular customers always do: they wait at the door. */
export const umbrella = (look: number) => look >= LOOKS || (Math.imul(look + 5, 0x9e3779b1) >>> 16) % 100 < 70;
/** Which parts somebody has, and how tall they are, from their number. */
export function dress(look: number): (typeof CAST)[RegularId] {
  if (look >= worker(0)) return { ...dress((look - worker(0)) * 71 + 3), child: false, old: false, tall: 1.02, wide: 1.06, long: false, skirt: false, bag: false, pack: false, hat: true, helmet: true, top: VEST, bottom: 0 };
  if (look >= LOOKS) return CAST[REGULARS[look - LOOKS].id];
  const r = (k: number) => { const h = Math.imul(look + 11, 0x9e3779b1) ^ Math.imul(k + 3, 0x85ebca6b); return (((h ^ (h >>> 13)) * 0x5bd1e995) >>> 0) / 4294967296; };
  const woman = r(0) < 0.5, old = r(1) < 0.22, child = !old && r(2) < 0.09, tall = child ? 0.62 + 0.18 * r(3) : (woman ? 0.93 : 1) * (0.95 + 0.11 * r(3)) * (old ? 0.96 : 1);
  return {
    woman, old, child, tall, wide: tall * (child ? 1.08 : 0.94 + 0.2 * r(4) + (old ? 0.06 : 0)),
    skin: Math.floor(r(5) ** 1.7 * SKINS.length), hair: old ? 4 : [0, 1, 1, 2, 3, 5][Math.floor(r(6) * 6)], top: Math.floor(r(7) * TOPS.length), bottom: Math.floor(r(8) * BOTTOMS.length),
    long: woman && r(9) < 0.7, skirt: woman && !child && r(10) < 0.42, bag: !child && r(11) < 0.3, hat: r(12) < (old ? 0.35 : 0.06), pack: !old && r(13) < 0.22, helmet: false,
  };
}
