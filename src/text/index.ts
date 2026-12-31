import { en, type Text } from './en.ts';
import { pt } from './pt.ts';
import { en as talkEn, type Talk } from './talk.en.ts';
import { pt as talkPt } from './talk.pt.ts';
import type { Stop } from '../game/streets.ts';

const LANGUAGES = { en, pt };
export type Language = keyof typeof LANGUAGES;

let now: Text = en;
/** The words in the current language. */
export const text = () => now;
/** What the boss and the regular customers say. */
export const talk = (): Talk => (now === pt ? talkPt : talkEn);
export const language = (): Language => (now === pt ? 'pt' : 'en');
export function setLanguage(l: Language) { now = LANGUAGES[l]; }

/** The player's own choice, or else the browser's language. */
export function firstLanguage(saved: string | null, browser: readonly string[]): Language {
  if (saved === 'en' || saved === 'pt') return saved;
  return browser.find((l) => /^(pt|en)\b/i.test(l))?.slice(0, 2).toLowerCase() === 'pt' ? 'pt' : 'en';
}

export const money = (euros: number) => new Intl.NumberFormat(now.locale, { style: 'currency', currency: 'EUR' }).format(euros);
/** Prices in the workshop, without cents. */
export const price = (euros: number) => new Intl.NumberFormat(now.locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(euros);
export const percent = (share: number) => new Intl.NumberFormat(now.locale, { style: 'percent' }).format(share);
export const distance = (m: number) => (m < 995
  ? `${Math.round(m / 10) * 10} m`
  : `${new Intl.NumberFormat(now.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(m / 1000)} km`);
/** Minutes and seconds, without a sign. */
export const clock = (seconds: number) => { const s = Math.max(0, Math.ceil(Math.abs(seconds) - 1e-6)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const tenths = (seconds: number) => new Intl.NumberFormat(now.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(seconds);
/** The time of a run: minutes, seconds and tenths. Rounded up, so that 1:55.0 is never too late for 1:55. */
export const racing = (seconds: number) => { const s = Math.max(0, Math.ceil(seconds * 10 - 1e-6)), rest = tenths((s % 600) / 10); return `${Math.floor(s / 600)}:${s % 600 < 100 ? '0' : ''}${rest}`; };
/** How much quicker or slower: −1.4 s, +0.3 s. */
export const apart = (seconds: number) => `${seconds < 0 ? '−' : '+'}${tenths(Math.abs(seconds))} s`;
export const address = (s: Stop) => (s.regular ? `${talk().regulars[s.regular].name}, ${s.street}` : s.shop ? `${now.shops[s.shop].name}, ${s.street}` : s.landmark ? now.landmarks[s.landmark] : `${s.street}, ${s.number}`);
