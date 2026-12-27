/** The name of the game as the title screen shows it: big slanted letters, with the sunset over the city of the game inside "PORTO". */
import city from './title-city.webp';

const INK = '#2b2430', WHITE = '#fff', SIDE = '#6d1626';
/** Where each letter starts, measured from the font at this size. */
const PORTO = { size: 330, letters: 'PORTO', at: [0, 195.9, 419.5, 622, 792.8] };
const ACE = { size: 122, letters: 'DELIVERYACE', at: [0, 85.2, 154, 221, 260.2, 356, 424.8, 497.9, 612.5, 701.6, 778] };

const letters = ({ size, letters, at }: typeof PORTO) => [...letters].map((c, i) => `<text x="${at[i]}" font-size="${size}">${c}</text>`).join('');
/** The letters in one colour, as many units wider as the stroke. */
const fat = (id: string, colour: string, stroke: number, more = '') => `<use href="#${id}" fill="${colour}" stroke="${colour}" stroke-width="${stroke}" ${more}/>`;
/** The side of the letters: the same shape again and again, each a little further down to the right. */
const side = (id: string, colour: string, stroke: number, deep: number, x: number, y: number) => Array.from({ length: deep }, (_, i) => fat(id, colour, stroke, `transform="translate(${((deep - i) * x).toFixed(1)} ${((deep - i) * y).toFixed(1)})"`)).join('');
const wave = (x: number, y: number, long: number) => `M${x} ${y}h${long}`;

/** The two lines are two pictures, so that they can come in one after the other without being drawn again. id: a name for the parts, another one for each place that shows it. */
export function lettering(id: string) {
  const porto = `${id}-porto`, ace = `${id}-ace`, inside = `${id}-inside`, hot = `${id}-hot`;
  return `<svg class="porto" viewBox="-30 -262 1130 316">
<defs><g id="${porto}">${letters(PORTO)}</g><clipPath id="${inside}">${letters(PORTO)}</clipPath></defs>
${side(porto, SIDE, 22, 14, 1.4, 2)}${fat(porto, INK, 30)}${fat(porto, WHITE, 17)}${fat(porto, INK, 4)}
<g clip-path="url(#${inside})"><image href="${city}" x="-48" y="-226" width="1104" height="243" preserveAspectRatio="none"/>
<path d="${wave(560, -12, 120)}${wave(700, -19, 150)}${wave(640, -5, 210)}${wave(890, -27, 90)}${wave(880, -9, 130)}" stroke="#ffe08a" stroke-width="2.4" stroke-linecap="round" opacity=".75"/></g></svg>
<svg class="ace" viewBox="-20 -104 900 142">
<defs><g id="${ace}">${letters(ACE)}</g><linearGradient id="${hot}" gradientUnits="userSpaceOnUse" x1="0" y1="-86" x2="0" y2="0"><stop stop-color="#ff6a3a"/><stop offset="1" stop-color="#c41f1f"/></linearGradient></defs>
${side(ace, INK, 20, 8, 1.2, 1.8)}${fat(ace, INK, 20)}${fat(ace, WHITE, 15)}<use href="#${ace}" fill="url(#${hot})"/></svg>`;
}
