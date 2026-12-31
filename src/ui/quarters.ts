/** The player's name in every quarter: stars below the name of the street, the card for a new one, and the page with the map. */
import { allStars, famous, missing, MOST_STARS, NAME, QUARTER_IDS, QUARTERS, starsIn, starsOf, type Fame, type QuarterId } from '../game/quarters.ts';
import { percent, price, text } from '../text/index.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const add = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, words = '', className = '') => { const e = Object.assign(document.createElement(tag), { textContent: words, className }); to.append(e); return e; };

/** Three stars, so many of them gold. */
function stars(n: number) {
  const row = Object.assign(document.createElement('span'), { className: 'stars', role: 'img', ariaLabel: text().stars(n, MOST_STARS) });
  for (let i = 0; i < MOST_STARS; i++) add(row, 'i', '', i < n ? 'won' : '');
  return row;
}

let shown = '';
/** Where the player is, below the name of the street. */
export function showQuarter(id: QuarterId | null, fame: Fame) {
  const n = starsIn(fame, id), now = id ? `${text().quarters[id]} ${n}` : '';
  if (now === shown) return;
  shown = now;
  $('quarter').hidden = !id;
  if (id) $('quarter').replaceChildren(text().quarters[id], stars(n));
}

const STAR = 'M0-10 2.9-3.6 9.8-3 4.6 1.7 6.2 8.6 0 5-6.2 8.6-4.6 1.7-9.8-3-2.9-3.6Z';
/** A rosette with so many stars. */
const rosette = (n: number) => `<svg viewBox="0 0 96 96" aria-hidden="true"><g stroke="#2b2430" stroke-width="3" stroke-linejoin="round"><path d="M30 60 22 92 36 84 46 94 50 66ZM66 60 74 92 60 84 50 94 46 66Z" fill="#c8452f"/><path d="${Array.from({ length: 24 }, (_, i) => { const a = (i * Math.PI) / 12, r = i % 2 ? 34 : 39; return `${i ? 'L' : 'M'}${(48 + r * Math.sin(a)).toFixed(1)} ${(42 - r * Math.cos(a)).toFixed(1)}`; }).join('')}Z" fill="#1f6f78"/><circle cx="48" cy="42" r="26" fill="#fff6e9"/></g><g fill="#f2a900" stroke="#2b2430" stroke-width="1.6" stroke-linejoin="round">${(n === 1 ? [[48, 43, 1.7]] : n === 2 ? [[37, 43, 1.15], [59, 43, 1.15]] : [[48, 31, 1], [36.5, 49, 1], [59.5, 49, 1]]).map(([x, y, k]) => `<path transform="translate(${x} ${y}) scale(${k})" d="${STAR}"/>`).join('')}</g></svg>`;

/** The card for a new star: it stays for a moment. */
export function showStar(id: QuarterId, n: number) {
  const t = text(), card = $('found');
  $('found-picture').innerHTML = rosette(n);
  $('found-name').textContent = t.quarters[id];
  $('found-count').textContent = `${t.known[n]}\n` + (n === MOST_STARS ? t.starGift(price(NAME.gift)) : n === NAME.shop ? t.starShop(t.shops[id].name) : t.starTip(percent(NAME.tip)));
  card.classList.add('star');
  card.hidden = false;
  for (const a of card.getAnimations({ subtree: true })) { a.cancel(); a.play(); }
}

/** Which of the two pages about customers is open: the people, or the quarters. */
let page: 'regulars' | 'quarters' = 'regulars';
export function turnTo(to: typeof page) {
  page = to;
  for (const b of document.querySelectorAll<HTMLElement>('[data-page]')) b.ariaPressed = String(b.dataset.page === page);
  $('page-regulars').hidden = page !== 'regulars';
  $('page-quarters').hidden = page !== 'quarters';
  $('customers').classList.toggle('wide', page === 'quarters');
  $('customers').scrollTop = 0;
}
export const pageNow = () => page;

/** The list of quarters beside the map: from the centre outwards. */
export function showNames(fame: Fame) {
  const t = text();
  $('names-sum').textContent = t.stars(allStars(fame), QUARTER_IDS.length * MOST_STARS);
  $('names-how').textContent = t.nameHow(percent(NAME.intact), percent(NAME.tip), price(NAME.gift));
  $('names-prize').textContent = famous(fame) ? t.paintNow(t.colours.filigree) : t.paintFamous(t.colours.filigree);
  $('names-list').replaceChildren(...QUARTER_IDS.map((id) => {
    const row = document.createElement('li'), words = fame[id] ?? 0, n = starsOf(words), title = add(row, 'h2', t.quarters[id]);
    title.append(stars(n));
    if (QUARTERS[id].length > 1) row.title = QUARTERS[id].join(', ');
    if (n < NAME.shop) add(row, 'p', t.toNext(missing(words)));
    else {
      const shop = add(row, 'p', `${t.shops[id].name}, ${t.shops[id].what}`, 'shop');
      if (n < MOST_STARS) add(shop, 'small', t.toGo(missing(words))).title = t.toNext(missing(words));
    }
    return row;
  }));
}
