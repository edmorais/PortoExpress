/** The screens of the timed runs: the card while driving, the list to choose from, and how it went. */
import { COURSES, medalOf, MEDALS, type Bests, type Course, type Medal, type Run } from '../game/runs.ts';
import type { VehicleId } from '../car/vehicles.ts';
import { apart, clock, distance, racing, talk, text } from '../text/index.ts';
import { face } from './faces.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const shown = new Map<string, string>();
/** Changes the page only when something is different: this runs every frame. */
function put(id: string, words: string, html = false) {
  if (shown.get(id) === words) return;
  shown.set(id, words);
  if (html) $(id).innerHTML = words; else $(id).textContent = words;
}

const METAL: Record<Medal, [disc: string, shine: string]> = { gold: ['#f5b72e', '#ffe08a'], silver: ['#b9c2cc', '#eef3f7'], bronze: ['#c97b45', '#efb285'] };
/** A medal on a ribbon, or the empty place of one. */
export function medalPicture(medal: Medal | null): string {
  if (!medal) return '<svg class="medal none" viewBox="0 0 48 60" aria-hidden="true"><circle cx="24" cy="39" r="15" fill="none" stroke-dasharray="5 4.4"/></svg>';
  const [disc, shine] = METAL[medal];
  return `<svg class="medal" viewBox="0 0 48 60" aria-hidden="true"><path d="M9 4h12l9 20-9 6z" fill="#d2351f"/><path d="M39 4H27l-9 20 9 6z" fill="#1f6f78"/><circle cx="24" cy="39" r="17" fill="${disc}"/><circle cx="24" cy="39" r="11.5" fill="none" stroke="${shine}"/><path d="M16 33a10 10 0 0 1 7-5" stroke="#fff" fill="none"/></svg>`;
}

/** The card at the top left during a run, and the big numbers before the start. */
export function showRun(run: Run | null, car: { x: number; z: number; yaw: number }) {
  const on = !!run && run.phase !== 'over';
  $('run').hidden = !on;
  $('day').hidden = on; // two clocks would be one too many
  if (!on) { $('count').hidden = true; return; }
  const t = text(), { gate, gates } = run, last = run.at >= gates.length - 1;
  const dx = gate.x - car.x, dz = gate.z - car.z, cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
  $('run-arrow').style.rotate = `${Math.atan2(dx * cos - dz * sin, -dx * sin - dz * cos)}rad`;
  $('run').classList.toggle('collect', !last);
  put('run-do', `${last ? t.finish : t.passBy(run.at, gates.length - 2)} · ${distance(Math.hypot(dx, dz))}`);
  put('run-where', t.gates[gate.id]);
  put('run-time', racing(run.time));
  const { aim, best } = run;
  put('run-aim', aim ? `${medalPicture(aim.medal)}${t.until[aim.medal](clock(aim.until))}` : t.noMedal, true);
  $('run-best').hidden = !best;
  if (best) put('run-best', t.bestTime(racing(best.time)));
}

/** 3, 2, 1, go: stays for a moment. */
export function count(words: string) {
  const e = $('count');
  e.textContent = words;
  e.hidden = false;
  for (const a of e.getAnimations()) { a.cancel(); a.play(); }
}

const add = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, words = '', className = '') => {
  const e = Object.assign(document.createElement(tag), { textContent: words, className });
  to.append(e);
  return e;
};

/** The next medal to win, or the last one if there is none. */
const next = (c: Course, time: number | undefined) => { const i = time === undefined ? MEDALS.length : MEDALS.indexOf(medalOf(c, time)!); return i < 0 ? MEDALS.length - 1 : Math.max(0, i - 1); };

/** metres: how long the way of the GPS is. */
export function showRuns(bests: Bests, car: VehicleId, metres: (c: Course) => number) {
  const t = text();
  $('runs-car').textContent = t.youDrive(t.vehicles[car].name);
  $('runs-list').replaceChildren(...COURSES.map((c) => {
    const row = document.createElement('li'), b = add(row, 'button'), best = bests[c.id], medal = best ? medalOf(c, best.time) : null, aim = next(c, best?.time);
    b.dataset.run = c.id;
    b.innerHTML = medalPicture(medal);
    const about = add(b, 'span');
    add(about, 'strong', t.courses[c.id]);
    add(about, 'span', c.gates.map((g) => t.gates[g]).join(' → '));
    const facts = [distance(metres(c)), ...(best ? [`${t.bestTime(racing(best.time))} (${t.vehicles[best.car].name})`] : []), ...(medal === 'gold' ? [] : [t.until[MEDALS[aim]](clock(c.times[aim]))])];
    add(about, 'small', facts.join(' · '));
    if (medal) add(b, 'span', t.medals[medal], 'unseen');
    return row;
  }));
}

/** After the finish. */
export function showRunOver(run: Run) {
  const t = text(), { course, best, time } = run, medal = medalOf(course, time), { name, runs } = talk().boss, said = runs[run.record ? medal ?? 'none' : 'slower'];
  $('run-over-title').textContent = t.courses[course.id];
  $('run-medal').innerHTML = medalPicture(medal);
  $('run-took').textContent = racing(time);
  $('run-won').textContent = medal ? t.medals[medal] : t.noMedal;
  $('run-new').textContent = !best ? '' : run.record ? t.newBestTime(apart(time - best.time)) : t.slower(apart(time - best.time));
  $('run-face').innerHTML = face('boss');
  $('run-boss').textContent = `${name}:`;
  $('run-said').textContent = said[Math.floor(time * 10) % said.length];
  $('run-aims').replaceChildren(...MEDALS.map((m, i) => {
    const row = document.createElement('li');
    row.innerHTML = medalPicture(m);
    row.classList.toggle('won', time <= course.times[i]);
    add(row, 'span', t.until[m](clock(course.times[i])));
    return row;
  }));
  const table = $('run-splits') as HTMLTableElement;
  table.hidden = run.splits.length < 2;
  table.replaceChildren();
  for (const [i, s] of run.splits.entries()) {
    const r = table.insertRow();
    for (const words of [t.gates[run.gates[i + 1].id], racing(s), best ? apart(s - best.splits[i]) : '']) add(r, 'td', words);
    if (best) r.lastElementChild!.className = s <= best.splits[i] ? 'quicker' : 'behind';
  }
}
