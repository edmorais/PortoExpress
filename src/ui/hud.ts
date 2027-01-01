import { kindOf, type DayKind } from '../game/days.ts';
import type { Make } from '../city/breakable.ts';
import type { Move, MoveKind } from '../game/daring.ts';
import { RULES, type Job, type Shift, type ShiftEvent } from '../game/shift.ts';
import { address, clock, distance, money, price, percent, talk, text, type Language } from '../text/index.ts';
import type { SpecialId } from '../game/items.ts';
import type { Text } from '../text/en.ts';
import type { Device } from '../input.ts';
import type { Progress } from '../game/progress.ts';
import { colourOf } from '../game/progress.ts';
import { canBuy, canBuyCar, fit, inside, mayDrive, priceOf, UPGRADES } from '../game/upgrades.ts';
import { COLOUR_IDS, SPECIAL } from '../car/colours.ts';
import { swatch } from '../car/patterns.ts';
import { complete, type Found } from '../game/tiles.ts';
import { IDS, ratings, VEHICLES, type VehicleId } from '../car/vehicles.ts';
import { verdict } from '../game/boss.ts';
import { famous, QUARTER_IDS, starsIn } from '../game/quarters.ts';
import { PARTS, REGULARS } from '../game/regulars.ts';
import { depotOf, type DepotId } from '../places.ts';
import { face } from './faces.ts';
import { POOR } from './talk.ts';
import { picture } from './pictures.ts';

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
  for (const e of document.querySelectorAll<HTMLElement>('[data-label]')) e.ariaLabel = t[e.dataset.label as keyof Text] as string;
  for (const b of document.querySelectorAll<HTMLElement>('[data-do=language]')) b.lang = language === 'pt' ? 'en' : 'pt';
  for (const b of document.querySelectorAll<HTMLElement>('[data-place]')) b.textContent = t.places[b.dataset.place as keyof Text['places']];
  $('how-list').replaceChildren(...t.how.map((line) => Object.assign(document.createElement('li'), { textContent: line })));
  for (const e of document.querySelectorAll('.controls')) e.textContent = t.hints[device];
  $('switch').textContent = t.another[device];
}

export type Setting = 'traffic' | 'volume' | 'music' | 'engine' | 'quality';

/** The settings. quality: the level now, and whether the player fixed it. The first choice, -1, leaves it to the game. */
export function showSettings(traffic: number, volume: number, music: number, engine: number, quality: { level: number; fixed: boolean }) {
  const t = text(), row = (id: Setting, names: string[], chosen: number, first = 0) => {
    const focus = $(id).contains(document.activeElement);
    $(id).replaceChildren(...names.map((name, i) => {
      const b = Object.assign(document.createElement('button'), { textContent: name, ariaPressed: String(i + first === chosen) });
      b.dataset.set = id; b.dataset.value = String(i + first);
      return b;
    }));
    if (focus) $(id).querySelector<HTMLElement>('[aria-pressed=true]')!.focus();
  };
  row('traffic', t.traffics, traffic);
  $('traffic-what').textContent = t.trafficWhat[traffic];
  row('volume', t.volumes, volume);
  row('music', t.musics, music);
  row('engine', t.engines, engine);
  row('quality', [t.automatic, ...t.qualities], quality.fixed ? quality.level : -1, -1);
  $('quality-what').textContent = quality.fixed ? t.qualityWhat[quality.level] : t.qualityNow(t.qualities[quality.level].toLocaleLowerCase(t.locale));
}

let noticeUntil = 0;
export function notice(words: string, bad = false, seconds = 3) {
  put('notice', words);
  $('notice').classList.toggle('bad', bad);
  noticeUntil = performance.now() + seconds * 1000;
}

let moveUntil = 0;
/** Something daring that the player has just done, or is still doing. worth: what it adds to the tip. */
export function showMove({ kind, size }: Pick<Move, 'kind' | 'size'>, worth: number, going = false) {
  if (going && performance.now() < moveUntil - 900) return; // the last one can still be read
  put('move-what', text().moves[kind](String(kind === 'pass' ? Math.max(5, Math.round(size * 20) * 5) : Math.round(size))));
  put('move-money', worth ? `+${money(worth)}` : '');
  pop(going ? 0.4 : 2.2, false, !going);
}
function pop(seconds: number, bad: boolean, again: boolean) {
  const e = $('move');
  e.classList.toggle('bad', bad);
  e.hidden = false;
  moveUntil = performance.now() + seconds * 1000;
  if (again) for (const a of e.getAnimations()) { a.cancel(); a.play(); }
}

/** The rule of a special package, if it is one. */
const special = (job: Job) => (job.item.rule ? job.item.id as SpecialId : null);
/** What has just come into the car. A special package goes first. */
export const onBoard = (jobs: Job[]) => {
  const id = jobs.map(special).find(Boolean), t = text();
  return id ? `${t.items[id]}! ${t.rules[id]}.` : packages(jobs);
};
const packages = (jobs: Job[]) => (jobs.length > 1 ? text().several(jobs.length) : text().collected(text().items[jobs[0].item.id]));

/** Announces what has happened in the shift since the last frame, and returns it. */
export function announce(shift: Shift): ShiftEvent[] {
  const t = text(), events = shift.events.splice(0);
  for (const e of events) {
    if (e.type === 'collected') notice(onBoard(e.jobs), false, e.jobs.some(special) ? 6 : 4);
    else if (e.type === 'special') notice(t.happens[e.what](percent(e.loss)), e.what !== 'thrilled', e.what === 'waking' ? 1.6 : 2.6);
    else if (e.type === 'ruined') { const { item } = e.result.job; notice(t.gone[item.id as SpecialId] ?? t.ruined(t.items[item.id]), true, 4); }
    else if (e.type === 'knock') { if (e.loss > 0.01) notice(t.knock(percent(e.loss)), true, 1.6); }
    else if (e.type === 'tipLost') { put('move-what', t.daringLost(money(e.lost))); put('move-money', ''); pop(2.6, true, true); }
    else if (e.type === 'broke') notice(`${t.broke[e.make]}: −${money(e.cost)}`, true, 1.8);
    else if (e.type === 'delivered') {
      const { job, pay, tip, gift, daring } = e.result;
      const poor = job.condition < POOR, id = special(job);
      notice((job.left < 0 ? t.deliveredLate : poor ? (id ? t.arrived[id] : t.deliveredBroken) : t.delivered)(money(pay + tip + gift + daring) + (gift ? `, ${t.present}` : '')), false, 4);
      if (daring) { put('move-what', t.daring); put('move-money', `+${money(daring)}`); pop(4, false, true); }
    } else if (e.type === 'late') notice(shift.jobs.length > 1 ? t.lateOne(t.items[e.job.item.id]) : t.late, true, 4);
    else if (e.type === 'overtime') notice(e.packages > 1 ? t.overtimeSeveral : t.overtime, false, 4);
    else if (e.type === 'lastMinute') notice(t.lastMinute, false, 4);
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
  if (now > moveUntil) $('move').hidden = true;
  $('job').hidden = !shift;
  $('request').hidden = !shift?.request;
  for (const e of document.querySelectorAll<HTMLElement>('#day .at-work')) e.hidden = !shift;
  if (!shift) return;
  const t = text(), { target, job } = shift, carrying = shift.phase === 'deliver';
  const beginner = shift.day === 1 && (!shift.results.length || (shift.results.length === 1 && !carrying)), several = shift.jobs.length > 1;
  const dx = target.x - car.x, dz = target.z - car.z, cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
  if (beginner && now > noticeUntil - 100 && Math.hypot(dx, dz) < 35 && Math.abs(car.speed) > RULES.slow) notice(t.stopHere, false, 0.6);
  $('arrow').style.rotate = `${Math.atan2(dx * cos - dz * sin, -dx * sin - dz * cos)}rad`;
  $('job').classList.toggle('collect', !carrying);
  put('job-do', `${carrying ? t.deliverTo : t.collectFrom} · ${distance(Math.hypot(dx, dz))}`);
  put('job-address', address(target));
  put('job-number', String(job.number));
  $('job-number').hidden = !carrying || !several;
  put('job-what', carrying || !several ? t.items[job.item.id] : `${t.packages(shift.jobs.length)}: ${shift.jobs.map((j) => t.items[j.item.id]).join(', ')}`);
  const own = carrying && special(job);
  $('job-rule').hidden = !own;
  if (own) put('job-rule', t.rules[own]);
  $('job-state').hidden = !carrying;
  if (carrying) {
    put('job-time-label', job.left < 0 ? t.lateBy : t.timeLeft);
    put('job-time', clock(job.left));
    $('job-time').classList.toggle('bad', job.left < 15);
    const id = special(job), bar = $('condition-bar').firstElementChild as HTMLElement;
    put('job-condition-label', id ? t.states[id] : t.package);
    put('job-condition', percent(job.condition));
    $('condition-bar').classList.toggle('hurt', !!job.care?.hurt);
    bar.style.scale = `${job.condition.toFixed(3)} 1`;
    bar.classList.toggle('low', job.condition < 0.5);
    $('daring').hidden = !shift.pot;
    put('daring-money', `+${money(shift.pot)}`);
  }
  $('others').hidden = !carrying || !several;
  if (carrying && several) {
    const others = shift.jobs.filter((j) => j !== job);
    for (const [i, row] of [...document.querySelectorAll<HTMLElement>('#others li')].entries()) {
      const j = others[i];
      row.hidden = !j;
      if (!j) continue;
      put(`other-${i}-number`, String(j.number));
      put(`other-${i}-where`, `${address(j.to)} · ${distance(Math.hypot(j.to.x - car.x, j.to.z - car.z)).replace(' ', '\u00a0')}`);
      put(`other-${i}-time`, j.left < 0 ? `${t.lateBy} ${clock(j.left)}` : clock(j.left));
      $(`other-${i}-time`).classList.toggle('bad', j.left < 15);
      const id = special(j);
      $(`other-${i}-what`).hidden = !id;
      if (id) put(`other-${i}-what`, `${t.items[id]} · ${percent(j.condition)}`);
    }
  }
  put('shift-time', clock(Math.max(0, shift.left)));
  $('shift-time').classList.toggle('bad', shift.left < 60);
  put('money', money(shift.money));
  if (shift.request) {
    const { kind, many, bonus } = shift.request, amount = (n: number) => (kind === 'money' ? price(Math.floor(n)) : String(n));
    put('request', `${t.request}: ${shift.requested ? t.requestDone(price(bonus)) : t.requests[kind](amount(shift.asked), amount(many))}`);
    $('request').classList.toggle('done', shift.requested);
  }
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, words = '', props: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(tag), { textContent: words }, props);

/** The menu of the garage: cars and vans, colours and upgrades. look: the one that is shown. The buttons say what they do in data-car, data-own
 *  (buys it), data-colour and data-buy. tiles: the lost tiles that the player has. */
export function showGarage(p: Progress, look: VehicleId, from: DepotId, kind: DayKind, tiles: Found) {
  const t = text(), tall = Math.max(...IDS.map((v) => VEHICLES[v].roof)) + 0.3;
  $('garage-savings').textContent = t.savings(money(p.savings));
  $('fleet').replaceChildren(...IDS.map((v) => {
    const b = make('button'), mine = mayDrive(p, v);
    b.dataset.car = v;
    b.innerHTML = picture(v, tall, inside(p, v), colourOf(p, v));
    b.append(make('b', t.vehicles[v].name));
    if (!mine) b.append(make('small', price(VEHICLES[v].price)));
    b.ariaPressed = String(v === look);
    b.classList.toggle('locked', !mine);
    return b;
  }));
  const marks = make('dl'), scores = ratings(VEHICLES[look]);
  for (const k of ['power', 'turning', 'care'] as const) {
    const bar = make('dd', '', { className: 'trust', role: 'img', ariaLabel: t.marks(scores[k], 5) });
    for (let i = 0; i < 5; i++) bar.append(make('i', '', { className: i < scores[k] ? 'known' : '' }));
    marks.append(make('dt', t[k]), bar);
  }
  $('about').replaceChildren(make('h2', t.vehicles[look].name), make('p', t.vehicles[look].what), make('p', t.takes(Math.max(...RULES.rounds.flat()) + fit(inside(p, look), look).room), { className: 'takes' }), marks);
  const bought = mayDrive(p, look), name = t.vehicles[look].name;
  if (!bought) {
    const b = make('button', t.buy(price(VEHICLES[look].price)), { className: 'buy', disabled: !canBuyCar(p, look) });
    b.dataset.own = look;
    $('about').append(b);
  }
  const mine = colourOf(p, look);
  $('colour-name').textContent = t.colours[mine];
  $('colours').replaceChildren(...COLOUR_IDS.map((c) => {
    const paint = SPECIAL[c], area = paint?.area, locked = !!paint && c !== mine && !(area ? complete(tiles, area) : famous(p.fame)), name = !locked ? t.colours[c] : area ? t.paintLocked(t.colours[c], t.areas[area]) : t.paintFamous(t.colours[c]);
    const b = make('button', '', { ariaLabel: name, title: name, ariaPressed: String(c === mine) });
    // the way to a paint that the player does not have yet leads to the album, or to the map with their name
    if (locked) { b.dataset.do = area ? 'tiles' : 'names'; b.className = 'locked'; } else b.dataset.colour = c;
    b.style.background = swatch(c);
    return b;
  }));
  $('upgrades-for').textContent = bought ? name : t.notYet(name);
  $('upgrades').replaceChildren(...UPGRADES.map(({ id, prices, all }) => {
    const row = document.createElement('li'), { name, what } = t.upgrades[id], level = inside(p, look)[id] ?? 0, cost = priceOf(p, id, look);
    const title = make('h3', name, { id: `upgrade-${id}` }), more = [all ? t.forAll : '', level && prices.length > 1 ? t.level(level, prices.length) : ''].filter(Boolean).join(' · ');
    if (more) title.append(make('small', more));
    row.append(title, make('p', what));
    if (cost === null) row.append(make('span', t.fitted, { className: 'fitted' }));
    else {
      const b = make('button', price(cost), { className: 'buy', disabled: !canBuy(p, id, look), ariaLabel: t.buy(price(cost)) });
      b.dataset.buy = id;
      b.setAttribute('aria-describedby', title.id);
      row.append(b);
    }
    return row;
  }));
  $('forecast').textContent = kind === 'fair' ? '' : t.forecast[kind];
  // with one in sight that is not the player's, they still set off in their own car
  $('start-day').textContent = t.startDay(p.days + 1, t.depots[from]) + (bought ? '' : ` · ${t.vehicles[p.vehicle].name}`);
}

/** The list of regular customers, with the last thing they said. Those the player has not met yet come last. */
export function showCustomers(p: Progress) {
  const t = text();
  const all = [...REGULARS].sort((a, b) => Number(!p.regulars[a.id]) - Number(!p.regulars[b.id]));
  $('customers-list').replaceChildren(...all.map(({ id, street }) => {
    const row = document.createElement('li'), about = document.createElement('div'), visits = p.regulars[id] ?? 0, { name, about: who, story, later } = talk().regulars[id];
    const add = <K extends keyof HTMLElementTagNameMap>(tag: K, words: string) => { const e = Object.assign(document.createElement(tag), { textContent: words }); about.append(e); return e; };
    row.innerHTML = face(id, !visits);
    add('h2', visits ? `${name} ` : t.unknown);
    if (!visits) add('p', street);
    else {
      about.firstElementChild!.append(Object.assign(document.createElement('small'), { textContent: street }));
      add('p', who);
      const trust = add('div', ''), known = Math.min(PARTS, visits);
      trust.className = 'trust'; trust.role = 'img'; trust.ariaLabel = t.trust(known, PARTS);
      for (let i = 0; i < PARTS; i++) trust.append(Object.assign(document.createElement('i'), { className: i < known ? 'known' : '' }));
      add('q', visits <= PARTS ? story[visits - 1] : later[(visits - PARTS - 1) % later.length]);
    }
    row.append(about);
    return row;
  }));
}

export const showSpeed = (speed: number) => put('speed-value', String(Math.round(Math.abs(speed) * 3.6)));
export function showStreet(name: string) { put('street', name); $('street').hidden = !name; }

/** after: what is saved after this shift, or null if it does not count. */
export function showResults(shift: Shift, newBest: boolean, after: Progress | null) {
  const t = text(), next = kindOf(shift.day + 1);
  $('over-title').textContent = t.dayOver(shift.day);
  $('savings').textContent = after ? t.savings(money(after.savings)) : '';
  $('tomorrow').textContent = after ? [t.tomorrow[shift.day - 1], t.startsAt(t.depots[depotOf(shift.day + 1).id]), next === 'fair' ? '' : t.forecast[next]].filter(Boolean).join(' ') : '';
  $('takings').textContent = money(shift.money);
  const { name, verdicts } = talk().boss, said = verdicts[verdict(shift.money, shift.results)];
  $('verdict-face').innerHTML = face('boss');
  $('verdict-name').textContent = `${name}:`;
  $('verdict-words').textContent = said[shift.day % said.length];
  $('new-best').textContent = newBest ? t.newBest : '';
  if (!shift.results.length) { $('results').textContent = t.noDeliveries; return; }
  const table = document.createElement('table'), row = (part: HTMLTableSectionElement, kind: 'th' | 'td', cells: string[]) => {
    const r = part.insertRow();
    for (const c of cells) r.append(Object.assign(document.createElement(kind), { textContent: c }));
  };
  row(table.createTHead(), 'th', [t.columnPackage, t.columnTo, t.columnTime, t.columnState, t.columnPay]);
  const body = table.createTBody();
  for (const { job, ruined, pay, tip, gift } of shift.results) {
    row(body, 'td', [t.items[job.item.id], address(job.to), ruined ? '–' : job.left >= 0 ? t.onTime : t.wasLate(clock(job.left)), percent(job.condition), money(pay + tip + gift)]);
  }
  const dared = shift.results.reduce((sum, r) => sum + r.daring, 0);
  if (dared) row(body, 'td', [t.daring, (Object.keys(shift.dared) as MoveKind[]).filter((k) => shift.dared[k]).map((k) => t.dared[k](shift.dared[k])).join(', '), '', '', money(dared)]);
  // where people have said something good, and the stars there
  const told = QUARTER_IDS.filter((q) => (shift.fame[q] ?? 0) > (shift.before[q] ?? 0));
  if (told.length) row(body, 'td', [t.nameToday, told.map((q) => `${t.quarters[q]} ${'★'.repeat(starsIn(shift.fame, q))}`.trim()).join(', '), '', '', '']);
  if (shift.requested) row(body, 'td', [t.request, talk().boss.name, '', '', money(shift.request!.bonus)]);
  if (shift.bill) row(body, 'td', [t.bill, (Object.keys(RULES.bill) as Make[]).filter((m) => RULES.bill[m] && shift.broken[m]).map((m) => t.broken[m](shift.broken[m])).join(', '), '', '', `−${money(shift.bill)}`]);
  $('results').replaceChildren(table);
}
