/** Lost tiles: the card when one is found, and the album with the clues. */
import { SPECIAL, type ColourId } from '../car/colours.ts';
import { swatch } from '../car/patterns.ts';
import { AREAS, complete, HUNT, TILES, tilesOf, type AreaId, type Found, type TileId } from '../game/tiles.ts';
import { price, text } from '../text/index.ts';
import { tilePicture } from './tilePictures.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const add = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, words = '', className = '') => { const e = Object.assign(document.createElement(tag), { textContent: words, className }); to.append(e); return e; };
const numberOf = (id: TileId) => TILES.findIndex((t) => t.id === id) + 1;
/** The paint that belongs to a part of the city. */
export const paintOf = (area: AreaId) => (Object.keys(SPECIAL) as ColourId[]).find((c) => SPECIAL[c]!.area === area)!;

/** The card for a tile that has just been found: it stays for a moment. */
export function showFound(id: TileId, found: Found) {
  const t = text(), card = $('found');
  $('found-picture').innerHTML = tilePicture(id);
  $('found-name').textContent = t.gotTile(t.lost[id].name);
  $('found-count').textContent = `${t.tilesFound(found.length, TILES.length)} · +${price(HUNT.fee)}`;
  card.classList.remove('star');
  card.hidden = false;
  for (const a of card.getAnimations({ subtree: true })) { a.cancel(); a.play(); }
}

/** How many there are so far, while the player just drives around. */
export function showCount(found: Found, on: boolean) {
  const e = $('tiles-so-far'), words = text().tilesFound(found.length, TILES.length);
  e.parentElement!.hidden = !on;
  if (e.textContent !== words) e.textContent = words;
}

/** The one that the album shows, and then the map. */
let chosen: TileId | null = null;
export const chosenTile = () => chosen;

/** streets: where each of them hangs. That only shows for those that were found. */
export function showTiles(found: Found, streets: (id: TileId) => string) {
  const t = text();
  chosen ??= TILES.find(({ id }) => !found.includes(id))?.id ?? TILES[0].id;
  $('tiles-count').textContent = t.tilesFound(found.length, TILES.length);
  $('wall').replaceChildren(...AREAS.map((area) => {
    const part = document.createElement('section'), ids = tilesOf(area), all = complete(found, area), paint = paintOf(area), title = add(part, 'h2', t.areas[area]);
    add(title, 'small', t.tilesFound(ids.filter((id) => found.includes(id)).length, ids.length));
    const prize = add(part, 'p', '', all ? 'prize won' : 'prize');
    add(prize, 'i').style.background = swatch(paint);
    add(prize, 'span', (all ? t.paintNow : t.paintLater)(t.colours[paint]));
    const row = add(part, 'div', '', 'row');
    for (const id of ids) {
      const b = add(row, 'button'), mine = found.includes(id);
      b.dataset.tile = id;
      if (mine) b.innerHTML = tilePicture(id); else b.textContent = String(numberOf(id));
      b.classList.toggle('missing', !mine);
      b.ariaLabel = mine ? t.lost[id].name : `${t.tileNumber(numberOf(id))}: ${t.notFound}`;
    }
    return part;
  }));
  chooseTile(chosen, found, streets);
}

export function chooseTile(id: TileId, found: Found, streets: (id: TileId) => string) {
  const t = text(), mine = found.includes(id), { name, clue } = t.lost[id];
  chosen = id;
  // the one with autofocus gets the focus when the album opens again, for example after a look at the map
  for (const b of $('wall').querySelectorAll<HTMLElement>('[data-tile]')) { b.autofocus = b.dataset.tile === id; b.ariaPressed = String(b.autofocus); }
  $('tile-picture').innerHTML = mine ? tilePicture(id) : `<span>${numberOf(id)}</span>`;
  $('tile-name').textContent = mine ? name : t.notFound;
  $('tile-where').textContent = mine ? streets(id) : '';
  $('tile-clue').textContent = clue;
  $('tile-search').hidden = mine;
}
