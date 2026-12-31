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
  salgado: { back: '#4a8fb0', draw:
    shoulders('#26344f') + P('M46 89L60 108L74 89Q60 98 46 89Z', '#fff6e9') + C(48, 114, 2.8, '#f6d34a') + C(72, 114, 2.8, '#f6d34a') + neck('#d99c74') + head('#d99c74') +
    P('M35 56C32 84 42 100 60 101S88 84 85 56C81 68 74 69 67 67Q60 64 53 67C46 69 39 68 35 56Z', '#eceaf0') + P('M53 74Q60 79 67 74', 'none', ' stroke="#7a2430"') + eyes(55) + P('M42 60Q44 62 46 61M78 60Q76 62 74 61') + P('M60 55Q67 65 57 65') +
    P('M29 37C20 20 40 10 60 10S100 20 91 37Q60 27 29 37Z', '#fffdf7') + P('M31 35Q60 25 89 35V44Q60 34 31 44Z', '#26344f') + P('M36 43Q60 33 84 43Q74 50 60 49T36 43Z', '#1c1a1c') + C(60, 25, 5, '#f6d34a') },
  zulmira: { back: '#f0b03e', draw:
    shoulders('#3c7a5a') + P('M36 91L42 128H78L84 91Q60 112 36 91Z', '#fff6e9') + neck('#dfa67e') + head('#dfa67e', false) + P('M36 50C40 34 50 30 60 30S80 34 84 50Q60 34 36 50Z', '#4a2f1d') +
    P('M46 92C32 84 26 62 28 48C31 26 44 14 60 14S89 26 92 48C94 62 88 84 74 92Q90 60 80 46Q60 30 40 46Q30 60 46 92Z', '#c8452f') + [[37, 34], [48, 24], [62, 21], [75, 26], [85, 38], [34, 50], [87, 54]].map(([x, y]) => C(x, y, 2.4, '#fff6e9', FLAT)).join('') +
    P('M46 92Q60 82 74 92L66 97L78 108Q62 106 60 97Q58 106 42 108L54 97Z', '#c8452f') + eyes(54, 10) + brows(45, 0) + cheeks('#d9825b') + P('M60 54Q64 60 58.5 61.5') + P('M49 67Q60 63 71 67Q73 84 60 84T49 67Z', '#7a2430') + P('M52 67.5Q60 65 68 67.5V71H52Z', '#fff', FLAT) + C(39, 76, 3.6, '#f6d34a') + C(81, 76, 3.6, '#f6d34a') },
  leonor: { back: '#9fb4bf', draw:
    P('M25 80V44C25 22 42 13 60 13S95 22 95 44V80Q88 84 80 80V50H40V80Q32 84 25 80Z', '#1c1a1c') + shoulders('#fffdf7') + neck('#f3cdb0') + P('M46 80Q60 90 74 80V95Q60 104 46 95Z', '#fffdf7') + head('#f3cdb0', false) +
    P('M34 50V34C40 20 80 20 86 34V50Q60 43 34 50Z', '#1c1a1c') + eyes(59) + `<g stroke-width="5">${C(48, 59, 9.5, 'rgb(255 255 255 / .4)')}${C(72, 59, 9.5, 'rgb(255 255 255 / .4)')}${P('M57.5 57Q60 55 62.5 57')}</g>` + P('M60 62Q63.5 68 58.5 69') + P('M53 75Q57 72 60 74Q63 72 67 75Q60 80 53 75Z', '#c8202f') },
  fonseca: { back: '#5a9e5f', draw:
    shoulders('#f2d13c') + P('M44 90L60 104L76 90L71 87Q60 96 49 87Z', '#1c1a1c') + neck('#e0a883') + head('#e0a883') + P('M35 60C28 58 28 44 35 40Q40 50 38 60ZM85 60C92 58 92 44 85 40Q80 50 82 60Z', '#4a2f1d') + P('M50 29Q57 25 64 27') +
    eyes(57) + `<g stroke="#2a1c14" stroke-width="5">${P('M43 47L55 51M65 51L77 47')}</g>` + P('M60 56Q67 65 57 65') + P('M46 73Q60 63 74 73Q60 70 46 73Z', '#4a2f1d') + P('M55 75H70V80Q76 79 77 84A6 6 0 1 1 65 83H55Z', '#c9ccd4') +
    P('M88 128C86 112 90 104 97 102L104 108V128Z', '#e0a883') + '<rect x="86" y="74" width="19" height="28" rx="2.5" fill="#d8322e" transform="rotate(10 95 88)"/>' },
  ingrid: { back: '#7fbf9f', draw:
    P('M33 44C24 66 26 92 32 106H46V60H74V106H88C94 92 96 66 87 44Z', '#ecc766') + shoulders('#b8322f') + P('M22 112L30 104L38 112L46 104L54 112L60 105L66 112L74 104L82 112L90 104L98 112', 'none', ' stroke="#fff6e9" stroke-width="4"') + neck('#f9dcc6') + P('M46 84Q60 93 74 84V95Q60 104 46 95Z', '#b8322f') + head('#f9dcc6', false) +
    P('M35 56C34 42 40 38 50 38Q42 46 40 66ZM85 56C86 42 80 38 70 38Q78 46 80 66Z', '#ecc766') + eyes(58) + brows(50, 1, '#b98d4f') + cheeks('#f08a78') + nose + smile(71, 9) + [[53, 65], [67, 65], [49, 63], [71, 63]].map(([x, y]) => C(x, y, 1, '#c98f64', FLAT)).join('') +
    C(60, 12, 8, '#fff6e9') + P('M33 40C32 22 44 15 60 15S88 22 87 40Z', '#2f5f9e') + P('M31 36Q60 28 89 36V46Q60 38 31 46Z', '#fff6e9') + P('M42 27L47 21L52 27L57 21L62 27L67 21L72 27L77 22', 'none', ' stroke="#fff6e9"') },
  valdemar: { back: '#7d5aa8', draw:
    shoulders('#1f1c28') + P('M46 89L60 124L74 89Q60 98 46 89Z', '#fff6e9') + neck('#f1c9a5') + P('M60 97L45 89V107ZM60 97L75 89V107Z', '#c8202f') + C(60, 97, 3.6, '#c8202f') + head('#f1c9a5') + P('M35 56C32 48 33 40 36 36H42Q38 46 39 56ZM85 56C88 48 87 40 84 36H78Q82 46 81 56Z', '#1f1c28') +
    eyes(56) + P('M42 47Q48 40 55 47M65 47Q72 40 78 47') + P('M60 56Q66 64 58 65') + P('M60 69C54 66 46 72 38 66C38 74 50 77 60 73C70 77 82 74 82 66C74 72 66 66 60 69Z', '#1f1c28') + P('M56 80H64L60 90Z', '#1f1c28') +
    P('M38 34L35 6H85L82 34Z', '#1f1c28') + P('M38.4 32L37.3 23H82.7L81.6 32Z', '#c8202f', FLAT) + E(60, 35, 37, 5.5, '#1f1c28') +
    '<g transform="translate(-7 -8)">' + E(90, 82, 4, 11, '#fffdf7', ' transform="rotate(-8 90 82)"') + E(101, 82, 4, 11, '#fffdf7', ' transform="rotate(10 101 82)"') + C(96, 101, 11.5, '#fffdf7') + C(92, 99, 1.7, INK, FLAT) + C(100, 99, 1.7, INK, FLAT) + P('M94.5 103.5L96 105.5L97.5 103.5Z', '#ea9aa6') + '</g>' },
  rosario: { back: '#a63a52', draw:
    P('M33 82C18 74 22 56 26 48C22 28 42 14 60 14S98 28 94 48C98 56 102 74 87 82Q80 88 76 80H44Q40 88 33 82Z', '#8a3b22') + shoulders('#3c7a5a') + P('M44 90Q60 112 76 90L71 87Q60 97 49 87Z', '#e8b18c') + neck('#e8b18c') + head('#e8b18c', false) +
    P('M34 56C32 34 46 24 62 24C78 24 88 36 86 56C82 46 74 42 66 34C58 44 42 44 34 56Z', '#8a3b22') + P('M43 57Q49 62 55 57M65 57Q71 62 77 57') + P('M43 49Q49 44 55 47M65 47Q71 44 77 49') + P('M57 54C54 64 51 68 55 71Q61 74 66 70C68 67 63 62 62 54', '#f0a58c') + P('M54 78Q61 82 68 77') +
    P('M22 82H46C47 98 42 103 34 103S21 98 22 82Z', 'rgb(255 255 255 / .55)') + P('M22.6 90H45.4C45 99 41 103 34 103S23 99 22.6 90Z', '#6d1428', FLAT) + P('M22 82H46C47 98 42 103 34 103S21 98 22 82ZM34 103V118M26 119H42') + C(82, 72, 3, '#f6d34a') },
  martim: { back: '#7ec8d8', draw:
    P('M88 120C78 90 82 40 100 14C118 40 116 92 108 120Z', '#f6e3b8') + P('M97 118C94 88 95 48 100 20', 'none', ' stroke="#c8452f" stroke-width="4"') + shoulders('#23262d') + P('M22 96L34 128M98 96L86 128', 'none', ' stroke="#2fb5b0" stroke-width="6"') + neck('#cf9468') + P('M47 84Q60 93 73 84V93Q60 101 47 93Z', '#23262d') + head('#cf9468') +
    P('M32 58C24 46 28 26 40 22C46 10 62 14 66 17C80 12 92 24 90 38C96 44 92 54 88 58C86 48 82 42 78 40L74 46L66 36L58 46L50 37L42 47Q35 48 32 58Z', '#d9b25a') + eyes(58) + P('M43 47L55 51M65 51L77 47', 'none', ' transform="matrix(1 0 0 -1 0 99)"') + P('M58 54L62 54L64.5 63Q61 66.5 56.5 64Z', '#fffdf7', FLAT) + nose +
    P('M48 73Q60 71 72 73Q71 82 60 82T48 73Z', '#fffdf7') + P('M48.6 76.5H71.4M55 73V81M61 73V82M67 73V80', 'none', ' stroke-width="1.6"') + P('M82 46Q86 51 83 53Q79 52 82 46Z', '#bfe6f0') },
  // short hair, a tag on her collar, and a parrot on her shoulder
  lurdes: { back: '#e59a6b', draw:
    P('M32 66C22 40 36 16 60 16S98 40 88 66L80 70H40Z', '#7a4f2a') + shoulders('#2f5f9e') + P('M44 90L60 106L76 90L71 87Q60 97 49 87Z', '#fff6e9') + neck('#e3b08a') + head('#e3b08a') +
    P('M34 56C32 36 44 25 60 25S88 36 86 56C80 50 74 44 70 36C62 45 44 45 34 56Z', '#7a4f2a') + eyes(57) + brows(48, 1, '#5c3a20') + cheeks('#eb9f86') + nose + smile(72, 9) + C(34, 71, 3, '#f6d34a') +
    P('M26 104L40 100L43 111L29 115Z', '#f3dc9a') + C(30.5, 107, 1.4, INK, FLAT) +
    P('M88 128C84 116 86 104 92 98L104 100L106 128Z', '#c8452f') + P('M81 92C78 76 86 66 96 67C108 68 111 80 108 92C106 104 98 110 90 107C85 105 82 99 81 92Z', '#3fa35a') + P('M97 86C106 86 110 94 107 106C101 106 96 98 97 86Z', '#2f7fb8') + P('M84 76C74 76 74 88 81 91C82 86 85 84 88 82Z', '#f6d34a') + C(91, 77, 4.6, '#fffdf7') + C(90.4, 77, 1.9, INK, FLAT) },
  // the cap of a watchman, tired eyes, and a torch
  nelo: { back: '#5c6b96', draw:
    shoulders('#2f3440') + P('M46 89L60 104L74 89Q60 98 46 89Z', '#a9cbd6') + P('M60 101L55 110L60 128L65 110Z', '#1c1a1c') + P('M80 104H94V113H80Z', '#f6d34a') + neck('#c98f64') + head('#c98f64') + P('M35 58C33 50 34 44 36 42H42Q39 50 39 58ZM85 58C87 50 86 44 84 42H78Q81 50 81 58Z', '#2a1c14') +
    P('M38 68C42 82 50 85 60 85S78 82 82 68C76 76 70 77 60 77S44 76 38 68Z', '#a06f4b', FLAT) + eyes(58) + P('M44 54.5H54M66 54.5H76') + P('M44 65Q49 68 54 65M66 65Q71 68 76 65', 'none', ' stroke="#8a5a3b"') + P('M60 57Q67 66 57 66') + P('M46 72Q60 64 74 72Q67 77 60 74Q53 77 46 72Z', '#2a1c14') +
    P('M30 38C22 20 42 12 60 12S98 20 90 38Q60 29 30 38Z', '#2f3440') + P('M32 36Q60 27 88 36V45Q60 36 32 45Z', '#1c1a1c') + P('M37 44Q60 35 83 44Q73 51 60 50T37 44Z', '#1c1a1c') + P('M60 17L64 20V25Q63 29 60 30Q57 29 56 25V20Z', '#c9ccd4') +
    P('M16 128V108H30V128Z', '#c9ccd4') + P('M12 98H34L30 108H16Z', '#c9ccd4') + P('M12 98L4 66H42L34 98Z', 'rgb(255 236 150 / .6)', FLAT) },
};

/** A round portrait. unknown: only the outline of somebody the player has not met yet. */
export function face(who: Speaker, unknown = false) {
  const { back, draw } = FACES[who];
  return `<svg class="face" viewBox="2 2 116 116" aria-hidden="true"><circle cx="60" cy="60" r="56" fill="${unknown ? '#cfc0a8' : back}"/>${unknown ? `<g fill="#a89a84" stroke="none">${P('M12 128C13 100 30 91 49 88L71 88C90 91 107 100 108 128Z', '#a89a84', FLAT)}${E(60, 54, 27, 31, '#a89a84', FLAT)}</g><text x="60" y="68" text-anchor="middle" font-size="40" font-weight="700" fill="#fff6e9" stroke="none">?</text>` : draw}<circle cx="60" cy="60" r="56" fill="none"/></svg>`;
}
