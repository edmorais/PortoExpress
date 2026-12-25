import { RULES, type Result, type Shift, type ShiftEvent } from '../game/shift.ts';
import { address, clock, distance, money, percent, text, type Language } from '../text/index.ts';
import type { Text } from '../text/en.ts';
import type { Device } from '../input.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const shown = new Map<string, string>();

/** Changes the page only when the words are different: this runs every frame. */
function put(id: string, words: string) {
  if (shown.get(id) === words) return;
  shown.set(id, words);
  $(id).textContent = words;
}

/** Fills in all the fixed words, in the current language. */
export function fillWords(language: Language, device: Device) {
  const t = text();
  document.documentElement.lang = language;
  for (const e of document.querySelectorAll<HTMLElement>('[data-t]')) e.textContent = t[e.dataset.t as keyof Text] as string;
  for (const b of document.querySelectorAll<HTMLElement>('[data-do=language]')) b.lang = language === 'pt' ? 'en' : 'pt';
  for (const b of document.querySelectorAll<HTMLElement>('[data-place]')) b.textContent = t.places[b.dataset.place as keyof Text['places']];
  $('how').replaceChildren(...t.how.map((line) => Object.assign(document.createElement('li'), { textContent: line })));
  for (const e of document.querySelectorAll('.controls, #hint')) e.textContent = t.hints[device];
}

let noticeUntil = 0;
export function notice(words: string, bad = false, seconds = 3) {
  put('notice', words);
  $('notice').classList.toggle('bad', bad);
  noticeUntil = performance.now() + seconds * 1000;
}

/** Announces what has happened in the shift since the last frame, and returns it. */
export function announce(shift: Shift): ShiftEvent[] {
  const t = text(), events = shift.events.splice(0);
  for (const e of events) {
    if (e.type === 'collected') notice(t.collected(t.items[e.job.item.id]));
    else if (e.type === 'ruined') notice(t.ruined(t.items[e.result.job.item.id]), true, 4);
    else if (e.type === 'knock') { if (e.loss > 0.01) notice(t.knock(percent(e.loss)), true, 1.6); }
    else if (e.type === 'delivered') {
      const { job, pay, tip } = e.result;
      notice((job.left < 0 ? t.deliveredLate : job.condition < 0.7 ? t.deliveredBroken : t.delivered)(money(pay + tip)), false, 4);
    } else if (e.type !== 'over') notice(t[e.type], e.type === 'late', 4);
  }
  return events;
}

/** The time in the city, in steps of five minutes: it passes too fast to count every one. */
export function showTime(hour: number) {
  const minutes = Math.floor(hour * 12 + 1e-6) * 5;
  put('clock', `${Math.floor(minutes / 60) % 24}:${String(minutes % 60).padStart(2, '0')}`);
}

export function showShift(shift: Shift | null, car: { x: number; z: number; yaw: number; speed: number }, now: number) {
  if (now > noticeUntil) put('notice', '');
  $('job').hidden = !shift;
  for (const e of document.querySelectorAll<HTMLElement>('#day .at-work')) e.hidden = !shift;
  if (!shift) return;
  const t = text(), { target, job } = shift, carrying = shift.phase === 'deliver';
  const beginner = !shift.results.length || (shift.results.length === 1 && !carrying);
  const dx = target.x - car.x, dz = target.z - car.z, cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
  if (beginner && now > noticeUntil - 100 && Math.hypot(dx, dz) < 35 && Math.abs(car.speed) > RULES.slow) notice(t.stopHere, false, 0.6);
  $('arrow').style.rotate = `${Math.atan2(dx * cos - dz * sin, -dx * sin - dz * cos)}rad`;
  $('job').classList.toggle('collect', !carrying);
  put('job-do', `${carrying ? t.deliverTo : t.collectFrom} · ${distance(Math.hypot(dx, dz))}`);
  put('job-where', address(target));
  put('job-what', t.items[job.item.id]);
  $('job-state').hidden = !carrying;
  if (carrying) {
    put('job-time-label', job.left < 0 ? t.lateBy : t.timeLeft);
    put('job-time', clock(job.left));
    $('job-time').classList.toggle('bad', job.left < 15);
    put('job-condition', percent(job.condition));
    const bar = $('condition-bar').firstElementChild as HTMLElement;
    bar.style.scale = `${job.condition.toFixed(3)} 1`;
    bar.classList.toggle('low', job.condition < 0.5);
  }
  put('shift-time', clock(Math.max(0, shift.left)));
  $('shift-time').classList.toggle('bad', shift.left < 60);
  put('money', money(shift.money));
}

export const showSpeed = (speed: number) => put('speed-value', String(Math.round(Math.abs(speed) * 3.6)));
export function showStreet(name: string) { put('street', name); $('street').hidden = !name; }

/** What to say about a shift: 0 is poor, 3 is excellent. */
export function verdict(earned: number, results: Result[]) {
  const good = results.filter((r) => !r.ruined && r.job.left >= 0 && r.job.condition >= 0.7).length;
  return earned < 25 ? 0 : earned < 50 ? 1 : earned < 75 || good < results.length ? 2 : 3;
}

export function showResults(shift: Shift, newBest: boolean) {
  const t = text();
  $('takings').textContent = money(shift.money);
  $('verdict').textContent = `${t.verdicts[verdict(shift.money, shift.results)]} ${newBest ? t.newBest : ''}`;
  if (!shift.results.length) { $('results').textContent = t.noDeliveries; return; }
  const table = document.createElement('table'), row = (part: HTMLTableSectionElement, kind: 'th' | 'td', cells: string[]) => {
    const r = part.insertRow();
    for (const c of cells) r.append(Object.assign(document.createElement(kind), { textContent: c }));
  };
  row(table.createTHead(), 'th', [t.columnPackage, t.columnTo, t.columnTime, t.columnState, t.columnPay]);
  const body = table.createTBody();
  for (const { job, ruined, pay, tip } of shift.results) {
    row(body, 'td', [t.items[job.item.id], address(job.to), ruined ? '–' : job.left >= 0 ? t.onTime : t.wasLate(clock(job.left)), percent(job.condition), money(pay + tip)]);
  }
  $('results').replaceChildren(table);
}
