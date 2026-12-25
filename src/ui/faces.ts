import type { RegularId } from '../game/regulars.ts';

/** Portraits of the people who talk to the player: flat colours and ink lines, like the city. The stroke is set in style.css. */
export type Speaker = 'boss' | RegularId;

const P = (d: string, fill = 'none', more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const C = (x: number, y: number, r: number, fill = 'none', more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${more}/>`;
const E = (x: number, y: number, rx: number, ry: number, fill = 'none', more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${more}/>`;
/** Without an ink line. */
const FLAT = ' stroke="none"';
const INK = '#2b2430';

const shoulders = (fill: string) => P('M12 128C13 100 30 91 49 88L71 88C90 91 107 100 108 128Z', fill);
const neck = (skin: string) => P('M50 74V90Q60 98 70 90V74Z', skin);
const head = (skin: string, ears = true) => (ears ? C(34, 59, 5.5, skin) + C(86, 59, 5.5, skin) : '') + P('M35 50C35 29 46 23 60 23S85 29 85 50C85 72 74 84 60 84S35 72 35 50Z', skin);
const eyes = (y = 57, apart = 11) => E(60 - apart, y, 2.6, 3.4, INK, FLAT) + E(60 + apart, y, 2.6, 3.4, INK, FLAT);
const brows = (y: number, tilt: number, colour = INK) => `<g stroke="${colour}">${P(`M43 ${y + tilt}Q49 ${y - 3} 55 ${y}`)}${P(`M65 ${y}Q71 ${y - 3} 77 ${y + tilt}`)}</g>`;
const cheeks = (colour: string) => C(43, 67, 5, colour, FLAT) + C(77, 67, 5, colour, FLAT);
const nose = P('M60 57Q64.5 64 58.5 65.5');
const smile = (y = 72, wide = 8) => P(`M${60 - wide} ${y}Q60 ${y + 8} ${60 + wide} ${y}`);
const glasses = (r: number, y = 57, glass = 'rgb(255 255 255 / .35)') => C(48.5, y, r, glass) + C(71.5, y, r, glass) + P(`M${48.5 + r} ${y}Q60 ${y - 3} ${71.5 - r} ${y}`);

const FACES: Record<Speaker, { back: string; draw: string }> = {
  // a bun with a pencil in it, glasses on the tip of her nose, and one eyebrow higher than the other
  boss: { back: '#e2a33c', draw:
    P('M76 5L94 26', 'none', ' stroke-width="7"') + P('M77 6L93 25', 'none', ' stroke="#f6d34a" stroke-width="3"') + C(62, 16, 12, '#8b8794') +
    P('M30 58C24 30 40 17 60 17S96 30 90 58L84 66H36Z', '#8b8794') + shoulders('#1f7f86') + P('M46 89L60 112L74 89Q60 98 46 89Z', '#fff6e9') + neck('#eebf9a') + head('#eebf9a') +
    P('M34 52C36 34 48 27 63 27C76 28 85 36 86 52C80 46 76 41 73 36C62 45 46 46 34 52Z', '#8b8794') + eyes(55) + P('M42 47Q49 43 55 47M65 43Q72 37 79 42') + nose + glasses(8.5, 62) + P('M53 77Q61 80 68 74', 'none', ' stroke="#b3322f" stroke-width="4"') + C(33, 67, 2.6, '#f6d34a') + C(87, 67, 2.6, '#f6d34a') },
  graca: { back: '#b79bd0', draw:
    [[33, 40, 12], [41, 27, 12], [54, 20, 12], [68, 20, 12], [80, 28, 12], [87, 41, 12], [32, 54, 9], [88, 54, 9]].map(([x, y, r]) => C(x, y, r, '#eceaf0')).join('') + shoulders('#7d3f6b') + P('M43 90Q60 108 77 90L71 87Q60 97 49 87Z', '#fff6e9') +
    neck('#f3cdb0') + head('#f3cdb0', false) + [[44, 32, 8.5], [56, 28, 8.5], [68, 29, 8.5], [78, 36, 7.5]].map(([x, y, r]) => C(x, y, r, '#eceaf0')).join('') + cheeks('#eda392') +
    P('M44 57Q49 51 54 57M66 57Q71 51 76 57') + P('M42 62Q44 64 46 63M78 62Q76 64 74 63') + nose + smile(71, 9) + [[27, 108], [42, 118], [80, 116], [94, 107]].map(([x, y]) => C(x, y, 3, '#f0c6dc', FLAT)).join('') },
  baltasar: { back: '#5fa8a0', draw:
    shoulders('#f7f3ea') + P('M60 98V128') + C(52, 112, 2.2, INK, FLAT) + C(68, 112, 2.2, INK, FLAT) + neck('#dfa67e') + P('M42 86Q60 101 78 86L80 95Q60 109 40 95Z', '#c8452f') + head('#dfa67e') +
    P('M35 54V38H42V48ZM85 54V38H78V48Z', '#2a1c14') + P('M34 40C20 36 22 14 40 17C44 3 76 3 80 17C98 14 100 36 86 40Q60 33 34 40Z', '#fffdf7') + P('M34 40Q60 32 86 40V46Q60 38 34 46Z', '#fffdf7') + P('M48 20Q50 26 49 32M71 20Q69 26 70 32') +
    eyes(57) + brows(50, -3) + P('M60 57Q67 66 57 66') + P('M60 69C54 65 44 68 38 74C46 80 55 78 60 74C65 78 74 80 82 74C76 68 66 65 60 69Z', '#2a1c14') + P('M54 79Q60 82 66 79') },
  tome: { back: '#4c79b8', draw:
    P('M28 84C20 60 26 18 60 16S100 60 92 84Q84 90 78 82H42Q36 90 28 84Z', '#241f26') + shoulders('#2f3440') + P('M44 90L60 108L76 90L71 87Q60 96 49 87Z', '#e9e4d8') + neck('#dfa67e') + head('#dfa67e', false) +
    P('M35 48C34 28 46 20 60 21C76 20 86 30 85 50C80 44 77 38 76 32C70 40 54 44 47 34C46 42 41 46 35 48Z', '#241f26') + P('M40 70C44 80 52 84 60 84S76 80 80 70C74 75 68 76 60 76S46 75 40 70Z', '#8d6a58', FLAT) + eyes(57) + brows(49, 1) + nose + P('M52 71Q60 77 69 70') + C(86, 66, 3, '#f6d34a') },
  helena: { back: '#d9825b', draw:
    P('M27 76C22 38 36 16 60 16S98 38 93 76L82 80H38Z', '#1c1a1c') + shoulders('#e2b13c') + neck('#8a5a3b') + P('M46 83Q60 91 74 83V96Q60 104 46 96Z', '#e2b13c') + head('#8a5a3b', false) +
    P('M34 58C32 34 44 21 62 22C78 22 88 36 86 58C80 50 77 42 74 34C64 42 44 42 34 58Z', '#1c1a1c') + P('M73 27C79 34 83 42 85 52', 'none', ' stroke="#d9d6dc" stroke-width="4.5"') + eyes(58) + brows(50, 1) + nose + P('M51 72Q60 80 69 72Q60 75 51 72Z', '#7a2430') + C(34, 72, 5, '#5fa8a0') + C(86, 72, 5, '#5fa8a0') },
  quintela: { back: '#8a9f5a', draw:
    shoulders('#a9cbd6') + neck('#f1c9a5') + P('M60 96L44 88V105ZM60 96L76 88V105Z', '#b8472f') + C(60, 96, 3.6, '#b8472f') + head('#f1c9a5') +
    P('M35 62C28 60 27 46 34 42Q40 50 38 60ZM85 62C92 60 93 46 86 42Q80 50 82 60Z', '#a3a1a8') + P('M50 29Q58 26 66 28') + eyes(57) +
    '<rect x="38" y="49" width="19" height="16" rx="3" fill="rgb(255 255 255 / .35)"/><rect x="63" y="49" width="19" height="16" rx="3" fill="rgb(255 255 255 / .35)"/>' + P('M57 55H63') + `<g stroke="#7d7b84">${P('M41 45L54 43M66 43L79 45', 'none', ' stroke-width="4.5"')}</g>` + P('M60 62Q66 69 57 69') + P('M53 76H67') },
  bia: { back: '#ea9aa6', draw:
    C(22, 58, 13, '#5a3620') + C(98, 58, 13, '#5a3620') + C(32, 50, 4.5, '#c8452f') + C(88, 50, 4.5, '#c8452f') + P('M32 56C28 30 42 19 60 19S92 30 88 56L80 64H40Z', '#5a3620') + shoulders('#f0c23e') + P('M46 89Q60 102 74 89', 'none') + neck('#d9a077') + head('#d9a077') +
    P('M35 52C36 34 44 27 60 27S84 34 85 52C80 44 76 41 60 41S40 44 35 52Z', '#5a3620') + P('M60 27V41') + P('M82 44L104 30', 'none', ' stroke-width="7.5"') + P('M83 43.4L103 30.6', 'none', ' stroke="#6fb0d8" stroke-width="3.5"') + eyes(59) + brows(51, 2) + [[44, 67], [48, 69], [72, 69], [76, 67]].map(([x, y]) => C(x, y, 1.1, '#a5663f', FLAT)).join('') + P('M59 62Q62 65 58 66') + P('M50 71Q60 74 70 71Q68 81 60 81T50 71Z', '#7a2430') + P('M56.5 72.5H63.5V76H56.5Z', '#fff', FLAT) },
};

/** A round portrait. unknown: only the outline of somebody the player has not met yet. */
export function face(who: Speaker, unknown = false) {
  const { back, draw } = FACES[who];
  return `<svg class="face" viewBox="2 2 116 116" aria-hidden="true"><circle cx="60" cy="60" r="56" fill="${unknown ? '#cfc0a8' : back}"/>${unknown ? `<g fill="#a89a84" stroke="none">${P('M12 128C13 100 30 91 49 88L71 88C90 91 107 100 108 128Z', '#a89a84', FLAT)}${E(60, 54, 27, 31, '#a89a84', FLAT)}</g><text x="60" y="68" text-anchor="middle" font-size="40" font-weight="700" fill="#fff6e9" stroke="none">?</text>` : draw}<circle cx="60" cy="60" r="56" fill="none"/></svg>`;
}
