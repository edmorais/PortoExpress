import { timesBefore, type DayKind } from '../game/days.ts';
import type { SpecialId } from '../game/items.ts';
import { famous, MOST_STARS, NAME, QUARTER_IDS, starsIn } from '../game/quarters.ts';
import { PARTS, pleases, REGULARS, type Friends } from '../game/regulars.ts';
import type { Shift, ShiftEvent } from '../game/shift.ts';
import { complete, TILES, type Found, type TileId } from '../game/tiles.ts';
import { DEPOTS, type DepotId } from '../places.ts';
import { price, talk } from '../text/index.ts';
import { face, type Speaker } from './faces.ts';

/** Something that somebody says. The words are looked up when they are shown, in the language of that moment. */
export interface Line { who: Speaker; words: () => string }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const nameOf = (who: Speaker) => (who === 'boss' ? talk().boss.name : talk().regulars[who].name);

/** Shows one line after another. Long ones stay longer. */
export class Talking {
  private lines: Line[] = [];
  private left = 0;
  private turned: () => void;

  /** turned: somebody else begins to talk, or says something more. */
  constructor(turned: () => void) { this.turned = turned; }

  say(...lines: Line[]) {
    // somebody at the door goes before the boss on the radio
    if (lines.some((l) => l.who !== 'boss')) this.hush();
    this.lines.push(...lines);
    if (this.lines.length > 4) this.lines.splice(1, this.lines.length - 4); // who talks too much is not heard
    if (this.left <= 0) this.next();
  }
  hush() { this.lines = []; this.left = 0; $('talk').hidden = true; }
  get busy() { return this.left > 0; }

  /** Only while the game goes on, so that nobody talks behind a menu. */
  update(dt: number) {
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left > 0) return;
    this.lines.shift();
    this.next();
    if (this.lines.length) this.turned();
  }
  /** In another language. */
  again() { if (this.left > 0) this.write(this.lines[0]); }

  private next() {
    const [line] = this.lines;
    $('talk').hidden = !line;
    this.left = line ? 2 + line.words().length / 18 : 0;
    if (line) this.write(line);
  }
  private write({ who, words }: Line) {
    $('talk-face').innerHTML = face(who);
    $('talk-name').textContent = nameOf(who);
    $('talk-words').textContent = words();
  }
}

/** A special package in a worse condition than this did not arrive well. */
export const POOR = 0.7;
/** Another one every time. */
let turn = 0;
const some = <T>(list: T[], day: number) => list[(day + turn++) % list.length];
const boss = (words: () => string): Line => ({ who: 'boss', words });

/** Something that was bought, and how many times by now, for all cars together. */
export interface Bought { what: keyof ReturnType<typeof talk>['boss']['upgrades']; times: number }

/** On this day she tells those without a van what they are missing. */
const NO_VAN = 4;
/** What the boss says at the start of a day. bought: since the last one. from: where the day starts. kind: rain, fog, roadworks or nothing. */
export function goodMorning(shift: Shift, bought: Bought[], from: DepotId, kind: DayKind = 'fair'): Line[] {
  const { day, request } = shift, lines: Line[] = [];
  if (day <= talk().boss.mornings.length) lines.push(boss(() => talk().boss.mornings[day - 1]));
  // something else each time the round of all the places comes by
  if (day > 1) lines.push(boss(() => { const l = talk().boss.depots[from]; return l[Math.floor((day - 2) / DEPOTS.length) % l.length]; }));
  if (kind !== 'fair') lines.push(boss(() => { const l = talk().boss.kinds[kind]; return l[timesBefore(day, kind) % l.length]; }));
  const last = bought.at(-1);
  if (last) lines.push(boss(() => { const l = talk().boss.upgrades[last.what]; return l[(last.times - 1) % l.length]; }));
  if (day === NO_VAN && !shift.takes('piano') && !shift.known.includes('piano')) lines.push(boss(() => talk().boss.noVan));
  if (request) lines.push(boss(() => { const l = talk().boss.requests[request.kind]; return l[Math.floor(day / 4) % l.length](request.kind === 'money' ? price(request.many) : String(request.many), price(request.bonus)); }));
  return lines;
}

/** What somebody says about what has just happened. before: how the regular customers were at the start of the day. */
export function comments(e: ShiftEvent, shift: Shift, before: Friends): Line[] {
  if (e.type === 'request') { const line = some([0, 1, 2], shift.day); return [boss(() => talk().boss.requestDone[line](price(e.bonus)))]; }
  if (e.type === 'ruined' && e.result.job.item.rule === 'late') return [boss(() => talk().boss.special.guest.bad)];
  if (e.type === 'ruined') { const line = some([0, 1, 2], shift.day); return [boss(() => talk().boss.ruined[line])]; }
  if (e.type === 'broke' && e.first) { const line = some([0, 1, 2], shift.day); return [boss(() => talk().boss.broke[e.owner][line])]; }
  if (e.type === 'collected') {
    const id = e.jobs.find((j) => j.item.rule)?.item.id as SpecialId | undefined;
    if (!id) return [];
    const { length } = talk().boss.special[id].on, line = shift.known.includes(id) ? some(Array.from({ length: length - 1 }, (_, i) => i + 1), shift.day) : 0;
    return [boss(() => talk().boss.special[id].on[line])];
  }
  if (e.type === 'known') {
    const { quarter, stars } = e, { names } = talk().boss, lines: Line[] = [];
    // not after the very first package: then there is enough to say already
    if (stars === 1 && QUARTER_IDS.filter((q) => starsIn(shift.fame, q)).length === 2) lines.push(boss(() => talk().boss.names.first));
    if (stars === NAME.shop) {
      if (QUARTER_IDS.filter((q) => starsIn(shift.fame, q) >= NAME.shop).length === 1) lines.push(boss(() => talk().boss.names.shop));
      lines.push(boss(() => talk().boss.names.shops[quarter]));
    }
    if (stars === MOST_STARS) { const line = some(names.third.map((_, i) => i), shift.day); lines.push(boss(() => (famous(shift.fame) ? talk().boss.names.all : talk().boss.names.third[line]))); }
    return lines;
  }
  if (e.type !== 'delivered') return [];
  const bold: Line[] = [], { condition, item } = e.result.job;
  if (item.rule && (condition >= 0.9 || condition < POOR)) bold.push(boss(() => talk().boss.special[item.id as SpecialId][condition < POOR ? 'bad' : 'good']));
  if (e.result.daring && shift.results.filter((r) => r.daring).length === 1) { const line = some([0, 1, 2], shift.day); bold.push(boss(() => talk().boss.daring[line])); }
  if (!e.result.job.to.regular) return bold;
  const { job } = e.result, id = job.to.regular!, visits = job.visits ?? 0, happy = pleases(job);
  const lines: Line[] = [{ who: id, words: () => {
    const c = talk().regulars[id];
    return !happy ? (job.left < 0 ? c.late : c.battered) : visits < PARTS ? c.story[visits] : c.later[(visits - PARTS) % c.later.length];
  } }];
  const today = shift.results.filter((r) => r.job.to.regular && pleases(r.job) && !r.ruined).map((r) => r.job.to.regular!), now = (r: { id: typeof id }) => (before[r.id] ?? 0) + (today.includes(r.id) ? 1 : 0);
  if (!Object.keys(before).length && shift.results.filter((r) => r.job.to.regular).length === 1) lines.push(boss(() => talk().boss.regulars));
  else if (happy && visits === PARTS - 1 && REGULARS.every((r) => now(r) >= PARTS)) lines.push(boss(() => talk().boss.everyone));
  return lines.length > 1 ? lines : [...lines, ...bold];
}
/** After a lost tile was found. found: all of them so far. none: to somebody who has no tile yet. */
export function aboutTiles(id: TileId | 'none', found: Found): Line[] {
  const lines: Line[] = [], area = TILES.find((t) => t.id === id)?.area;
  if (id === 'none') lines.push(boss(() => talk().boss.tiles.none));
  if (found.length === 1) lines.push(boss(() => talk().boss.tiles.first));
  if (area && complete(found, area)) lines.push(boss(() => talk().boss.tiles.areas[area]));
  if (found.length === TILES.length) lines.push(boss(() => talk().boss.tiles.all));
  return lines;
}
export const splash = (day: number): Line => { const line = some([0, 1], day); return boss(() => talk().boss.splash[line]); };
