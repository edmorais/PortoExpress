import type { Result } from './shift.ts';
import { pleases } from './regulars.ts';

/** Once a day, from the second day on, the boss asks for something and pays extra for it. */
export type RequestKind = 'onTime' | 'packages' | 'perfect' | 'money';
export interface Request { kind: RequestKind; many: number; bonus: number }
const KINDS: RequestKind[] = ['onTime', 'packages', 'perfect', 'money'];

/** What the boss wants on a day. room: for how many more packages the car has space. */
export function requestOf(day: number, room = 0): Request | null {
  if (day < 2) return null;
  const kind = KINDS[(day - 2) % KINDS.length], grown = Math.min(4, Math.floor(day / 6));
  const many = { onTime: (day < 6 ? 3 : 4) + room, packages: 5 + room, perfect: 3 + room, money: 60 + 15 * room + 5 * grown }[kind];
  return { kind, many, bonus: 12 };
}

/** How much of it is done. */
export function doneOf(kind: RequestKind, shift: { money: number; results: Result[] }): number {
  if (kind === 'money') return shift.money;
  return shift.results.filter((r) => !r.ruined && (kind === 'packages' || (kind === 'onTime' ? r.job.left >= 0 : r.job.condition > 0.995))).length;
}

/** How the boss sees a day: 0 is poor, 3 is excellent. */
export function verdict(earned: number, results: Result[]) {
  const good = results.filter((r) => !r.ruined && pleases(r.job)).length;
  return earned < 25 ? 0 : earned < 50 ? 1 : earned < 75 || good < results.length ? 2 : 3;
}
