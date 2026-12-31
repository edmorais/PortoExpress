import { FACTORY, inks, type ColourId } from '../car/colours.ts';
import { cloth } from '../car/patterns.ts';
import { DESIGNS } from '../car/shapes.ts';
import type { P2 } from '../car/shell.ts';
import type { VehicleId } from '../car/vehicles.ts';
import type { Owned } from '../game/upgrades.ts';

/** A drawing of a car or van from the side, all at the same scale, from the measurements of the model. It drives to the right. tall: the height of the picture in metres. */
export function picture(id: VehicleId, tall: number, { tyres = 0, rack = 0 }: Owned = {}, colour: ColourId = FACTORY) {
  const d = DESIGNS[id], { rows, windows, glints, doors, strip } = d, { radius, z: axle, arch } = d.wheel, top = rows[4][1], floor = rows[0][1];
  const n = (v: number) => +v.toFixed(3), line = (l: P2[]) => l.map(([z, y]) => `${n(-z)} ${n(-y)}`).join(' '), away = (y: number) => Math.sqrt(arch ** 2 - (y - radius) ** 2);
  const side = (from: number, to: number) => rows.slice(from, to + 1).map((r): P2 => [r[0], r[1]]);
  const shape = (l: P2[], fill: string, more = '') => `<polygon points="${line(l)}" fill="${fill}" ${more}/>`, thin = 'stroke-width=".018"', none = 'stroke="none"';
  /** The arch above a wheel, from the back to the front. */
  const over = (z: number): P2[] => Array.from({ length: 13 }, (_, i) => { const a = -0.1 + (i / 12) * (Math.PI + 0.2); return [z + Math.cos(a) * arch, radius + Math.sin(a) * arch]; });
  const tank = away(floor + 0.02), { dark } = inks(colour), { fill: body, defs } = cloth(colour), wheel = (z: number) => `<circle cx="${n(-z)}" cy="${-radius}" r="${radius}" fill="#26262a"/><circle cx="${n(-z)}" cy="${-radius}" r="${n(radius * 0.68)}" fill="#c3c6ca" ${thin}/>${
    Array.from({ length: tyres > 1 ? 5 : 8 }, (_, i) => { const a = (i / (tyres > 1 ? 5 : 8)) * 2 * Math.PI, at = (r: number) => `${n(-z + Math.cos(a) * r * radius)} ${n(-radius + Math.sin(a) * r * radius)}`; return `<path d="M${at(tyres > 1 ? 0.12 : 0.4)}L${at(tyres > 1 ? 0.66 : 0.56)}" stroke-width="${tyres > 1 ? 0.03 : 0.045}"/>`; }).join('')}`;
  const [z0, y0] = [rows[13][0], rows[13][1]], [at, apart] = d.rack, [pz, py, size] = d.parcel, [mz, my, m] = d.mirror, box = (z: number, y: number, w: number, h: number): P2[] => [[z - w / 2, y - h / 2], [z + w / 2, y - h / 2], [z + w / 2, y + h / 2], [z - w / 2, y + h / 2]];
  return `<svg viewBox="-2.56 ${n(-tall)} 5.12 ${n(tall + 0.06)}" aria-hidden="true" stroke="#2b2430" stroke-width=".04" stroke-linejoin="round" stroke-linecap="round" fill="none">${defs}
    <ellipse cx="0" cy="-.01" rx="${n(rows[24][0] + 0.02)}" ry=".06" fill="#2b2430" opacity=".25" ${none}/>
    ${rack ? `<path d="M${n(-(at - apart - 0.2))} ${n(-(y0 + 0.15))}H${n(-(at + apart + 0.2))}M${n(-(at - apart))} ${n(-(y0 + 0.13))}v.14M${n(-(at + apart))} ${n(-(y0 + 0.13))}v.14" stroke-width=".06"/>` : ''}
    ${d.rails ? `<path d="M${n(-(rows[12][0] + 0.05))} ${n(-(y0 + 0.05))}L${n(-(z0 + 0.5))} ${n(-(y0 + 0.03))}" stroke-width=".05"/>` : ''}
    <path d="M${n(-d.aerial[0])} ${n(-d.aerial[1])}l-.24 -.24" stroke-width=".022"/>
    ${shape([[-axle - arch, 0.18], [axle + arch, 0.18], [axle + arch, 0.6], [-axle - arch, 0.6]], '#26262a', none)}
    ${shape([...side(0, 26), [axle + tank, floor], ...over(axle), [axle - tank, floor], [-axle + tank, floor], ...over(-axle), [-axle - tank, floor]], body)}
    ${shape([[-axle + arch, strip[0]], [axle - arch, strip[0]], [axle - tank, floor + 0.02], [-axle + tank, floor + 0.02]], dark, none)}
    ${windows.map((w) => shape(w, '#1b2630', 'stroke-width=".03"')).join('')}${glints.map((g) => shape(g, '#58788a', none)).join('')}
    ${doors.map((l) => `<polyline points="${line(l)}" ${thin}/>`).join('')}
    ${shape([[-axle + arch + 0.02, strip[0]], [axle - arch - 0.02, strip[0]], [axle - arch - 0.02, strip[1]], [-axle + arch + 0.02, strip[1]]], '#26262a', none)}
    ${d.handles.map(([z, y]) => shape(box(z, y, 0.14, 0.04), '#26262a', none)).join('')}
    ${shape([...side(5, 6), [rows[6][0] + 0.1, rows[6][1]], [rows[5][0] + 0.12, rows[5][1]]], '#e88a24', thin)}
    ${shape([...side(18, 21), [rows[21][0] - 0.11, rows[21][1]], [rows[18][0] - 0.11, rows[18][1]]], '#8d1a1c', thin)}
    ${shape([...side(0, 4), [-axle - away(top), top], [-axle - arch * 0.98, radius + 0.05], [-axle - tank, floor]], '#43444b')}
    ${shape([...side(22, 26), [axle + tank, floor], [axle + arch * 0.98, radius + 0.05], [axle + away(top), top]], '#43444b')}
    ${shape(box(pz, py, size * 1.13, size * 0.87), '#d9a566', thin)}${shape(box(pz, py, size * 0.2, size * 0.87), '#f0dcb0', none)}
    ${shape(box(mz, my + 0.0625 * (m - 1), 0.12, 0.125 * m), body, thin)}
    ${wheel(-axle)}${wheel(axle)}
  </svg>`;
}
