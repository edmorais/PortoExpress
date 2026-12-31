/**
 * What the player's three cars and two vans look like. All are original shapes in the style of the 1990s, not copies of real ones.
 * They share one way of building (`body`), so that they look like one family. How they drive is in vehicles.ts.
 */
import { CylinderGeometry, Matrix4 } from 'three';
import { ALL, between, fill, Shell, type Form, type P2, type P3, type Part, type Row, type Zone } from './shell.ts';
import type { VehicleId } from './vehicles.ts';

export interface Design extends Form {
  /** x and z: the middle of the wheels at the back on the right. arch: the radius of the hole around it. */
  wheel: { radius: number; x: number; z: number; wide: number; arch: number };
  /** Windows, lines of light on them, gaps around the doors, and handles, all in side view. */
  windows: P2[][]; glints: P2[][]; doors: P2[][]; handles: P2[];
  /** The strip that protects the doors: how far it reaches, from height to height. */
  strip: P2; repeater: P2; cap: P2;
  mirror: [z: number, y: number, size: number];
  /** The parcel painted on the side: the mark of the player's little firm. */
  parcel: [z: number, y: number, size: number];
  /** What the number plates say. */
  number: string;
  face: 'square' | 'round'; fog?: boolean; rails?: boolean; wiper?: boolean;
  /** glass and lights: how far the window reaches to the side, and where the lights begin. split: two doors instead of one. */
  back: { glass: number; lights: number; split?: boolean; handle: [x: number, y: number, wide: number]; plate: number };
  aerial: P2;
  /** The first and the last row that belong to the flat part of the roof, where a paint can have a pattern. 11 to 14 if it is left out. */
  top?: P2;
  /** The middle of the roof rack, and how far its bars are from there. */
  rack: P2;
}

/** The rows of all of them mean the same: 0 to 3 front bumper, 5 lights, 7 bonnet, 9 the gap below the windscreen, 10 windscreen,
 *  11 to 14 roof, 15 back window, 18 to 20 lights, 22 to 26 back bumper. */
const front = (rows: P2[], dz = -0.06): Row[] => rows.map(([z, y], i) => [z, y, i ? dz : dz + 0.01, 0, i < 4 ? 0.018 : 0]);
const back = (rows: P2[], dz: number): Row[] => rows.map(([z, y], i) => [z, y, dz, 0, i > 5 ? 0.018 : 0]);

export const DESIGNS: Record<VehicleId, Design> = {
  city: {
    number: 'P0-RT-01',
    width: [[0.2, 0.7], [0.36, 0.732], [0.58, 0.745], [0.8, 0.735], [0.95, 0.708], [1.36, 0.595], [1.5, 0.55]],
    taper: [[-1.72, 0.14], [-1.5, 0.055], [-1.15, 0], [1.2, 0], [1.48, 0.025], [1.7, 0.09]],
    rows: [
      ...front([[-1.52, 0.21], [-1.6, 0.29], [-1.62, 0.47], [-1.59, 0.525], [-1.54, 0.53], [-1.535, 0.56], [-1.49, 0.765]], -0.07),
      [-1.4, 0.83, -0.06, 0.015, 0], [-1.12, 0.9, -0.03, 0.04, 0], [-0.86, 0.945, -0.03, 0.04, 0], [-0.8, 0.955, -0.05, 0.025, 0],
      [-0.3, 1.365, -0.06, 0.03, 0], [0.02, 1.42, 0, 0.045, 0], [0.8, 1.425, 0, 0.045, 0], [1.2, 1.385, 0.01, 0.035, 0], [1.25, 1.355, 0.03, 0.02, 0], [1.44, 1, 0.045, 0.005, 0],
      ...back([[1.485, 0.94], [1.505, 0.87], [1.515, 0.795], [1.525, 0.68], [1.53, 0.61], [1.53, 0.53], [1.58, 0.525], [1.61, 0.47], [1.6, 0.29], [1.52, 0.21]], 0.045),
    ],
    wheel: { radius: 0.26, x: 0.65, z: 1.06, wide: 0.15, arch: 0.31 },
    windows: [[[-0.62, 1], [-0.22, 1.335], [0.32, 1.362], [0.32, 1.012]], [[0.42, 1.015], [0.42, 1.365], [0.92, 1.36], [1.1, 1.28], [1.21, 1.03]]],
    glints: [[[-0.16, 1.02], [-0.03, 1.02], [0.15, 1.33], [0.02, 1.325]], [[0.03, 1.02], [0.07, 1.02], [0.25, 1.335], [0.21, 1.335]], [[0.62, 1.035], [0.73, 1.035], [0.9, 1.34], [0.79, 1.34]]],
    doors: [[[-0.66, 0.97], [-0.69, 0.6], [-0.68, 0.3], [0.32, 0.3], [0.37, 0.6], [0.37, 0.98]]],
    handles: [[0.23, 0.88]], strip: [0.475, 0.53], repeater: [-0.8, 0.7], cap: [1.17, 0.81], mirror: [-0.52, 1.07, 1], parcel: [-0.16, 0.74, 0.22],
    face: 'round', wiper: true,
    back: { glass: 0.88, lights: 0.8, handle: [0, 0.845, 0.52], plate: 0.735 }, aerial: [0, 1.45], rack: [0.42, 0.36],
  },
  hatch: {
    number: 'P0-RT-02',
    width: [[0.2, 0.765], [0.36, 0.8], [0.6, 0.812], [0.8, 0.8], [0.93, 0.768], [1.345, 0.62], [1.5, 0.565]],
    taper: [[-2, 0.13], [-1.8, 0.05], [-1.4, 0], [1.45, 0], [1.78, 0.025], [2, 0.1]],
    rows: [
      ...front([[-1.84, 0.22], [-1.92, 0.3], [-1.94, 0.5], [-1.91, 0.555], [-1.85, 0.56], [-1.845, 0.6], [-1.8, 0.735]]),
      [-1.72, 0.785, -0.05, 0.012, 0], [-1.3, 0.855, -0.02, 0.03, 0], [-0.9, 0.905, -0.02, 0.03, 0], [-0.84, 0.915, -0.04, 0.02, 0],
      [-0.2, 1.345, -0.05, 0.03, 0], [0.16, 1.392, 0, 0.042, 0], [0.95, 1.398, 0, 0.042, 0], [1.44, 1.352, 0.01, 0.035, 0], [1.5, 1.32, 0.03, 0.02, 0], [1.76, 0.985, 0.045, 0.005, 0],
      ...back([[1.815, 0.925], [1.84, 0.86], [1.852, 0.79], [1.862, 0.68], [1.868, 0.61], [1.868, 0.56], [1.925, 0.555], [1.95, 0.5], [1.94, 0.3], [1.86, 0.22]], 0.045),
    ],
    wheel: { radius: 0.29, x: 0.7, z: 1.2, wide: 0.17, arch: 0.35 },
    windows: [[[-0.66, 0.965], [-0.13, 1.312], [0.4, 1.335], [0.4, 0.975]], [[0.5, 0.977], [0.5, 1.337], [1.17, 1.325], [1.33, 1.25], [1.43, 0.99]]],
    glints: [[[-0.12, 0.985], [0.02, 0.985], [0.24, 1.31], [0.1, 1.305]], [[0.09, 0.985], [0.13, 0.985], [0.35, 1.312], [0.31, 1.31]], [[0.82, 0.995], [0.93, 0.995], [1.1, 1.31], [0.99, 1.315]]],
    doors: [[[-0.7, 0.94], [-0.735, 0.62], [-0.7, 0.3], [0.38, 0.3], [0.445, 0.6], [0.45, 0.95]]],
    handles: [[0.31, 0.86]], strip: [0.52, 0.585], repeater: [-0.875, 0.68], cap: [1.44, 0.81], mirror: [-0.6, 1.03, 1], parcel: [-0.23, 0.73, 0.23],
    face: 'square', fog: true, wiper: true,
    back: { glass: 0.88, lights: 0.8, handle: [0, 0.835, 0.62], plate: 0.735 }, aerial: [0.06, 1.42], rack: [0.57, 0.45],
  },
  estate: {
    number: 'P0-RT-03',
    width: [[0.2, 0.795], [0.36, 0.83], [0.6, 0.845], [0.8, 0.835], [0.93, 0.805], [1.36, 0.665], [1.5, 0.61]],
    taper: [[-2.25, 0.14], [-2.05, 0.055], [-1.6, 0], [1.7, 0], [2.02, 0.025], [2.25, 0.09]],
    rows: [
      ...front([[-2.06, 0.22], [-2.15, 0.3], [-2.17, 0.5], [-2.14, 0.555], [-2.08, 0.56], [-2.075, 0.6], [-2.035, 0.725]]),
      [-1.95, 0.775, -0.05, 0.012, 0], [-1.48, 0.85, -0.02, 0.03, 0], [-1.02, 0.905, -0.02, 0.03, 0], [-0.96, 0.915, -0.04, 0.02, 0],
      [-0.28, 1.355, -0.05, 0.03, 0], [0.1, 1.402, 0, 0.042, 0], [1.2, 1.412, 0, 0.042, 0], [1.88, 1.375, 0.01, 0.035, 0], [1.93, 1.345, 0.03, 0.02, 0], [2.055, 0.985, 0.04, 0.005, 0],
      ...back([[2.075, 0.925], [2.09, 0.86], [2.098, 0.785], [2.105, 0.675], [2.108, 0.61], [2.108, 0.56], [2.155, 0.555], [2.18, 0.5], [2.17, 0.3], [2.09, 0.22]], 0.04),
    ],
    wheel: { radius: 0.29, x: 0.73, z: 1.32, wide: 0.18, arch: 0.35 },
    windows: [[[-0.76, 0.965], [-0.2, 1.322], [0.24, 1.343], [0.24, 0.975]], [[0.34, 0.977], [0.34, 1.345], [0.98, 1.352], [0.98, 0.985]], [[1.08, 0.987], [1.08, 1.352], [1.66, 1.335], [1.83, 1.26], [1.93, 1]]],
    glints: [[[-0.24, 0.985], [-0.1, 0.985], [0.12, 1.315], [-0.02, 1.31]], [[0.5, 0.995], [0.62, 0.995], [0.82, 1.325], [0.7, 1.325]], [[0.68, 0.995], [0.72, 0.995], [0.92, 1.325], [0.88, 1.325]], [[1.36, 1.005], [1.47, 1.005], [1.65, 1.315], [1.54, 1.32]]],
    doors: [[[-0.8, 0.94], [-0.835, 0.62], [-0.8, 0.3], [0.93, 0.3], [0.95, 0.6], [1.02, 0.76], [1.03, 0.95]], [[0.29, 0.95], [0.285, 0.6], [0.28, 0.3]]],
    handles: [[0.16, 0.86], [0.9, 0.87]], strip: [0.52, 0.585], repeater: [-1, 0.68], cap: [1.65, 0.81], mirror: [-0.68, 1.03, 1], parcel: [-0.26, 0.73, 0.23],
    face: 'square', fog: true, rails: true, wiper: true,
    back: { glass: 0.88, lights: 0.78, handle: [0, 0.835, 0.66], plate: 0.735 }, aerial: [0.02, 1.42], rack: [0.72, 0.58],
  },
  van: {
    number: 'P0-RT-04',
    width: [[0.2, 0.785], [0.36, 0.82], [0.6, 0.832], [0.95, 0.825], [1.1, 0.805], [1.5, 0.74], [1.9, 0.7]],
    taper: [[-2.1, 0.14], [-1.9, 0.06], [-1.4, 0], [1.9, 0], [2, 0.01], [2.15, 0.05]],
    rows: [
      ...front([[-1.9, 0.22], [-1.98, 0.3], [-2, 0.5], [-1.97, 0.565], [-1.91, 0.57], [-1.905, 0.61], [-1.86, 0.77]]),
      [-1.78, 0.825, -0.05, 0.012, 0], [-1.42, 0.905, -0.03, 0.03, 0], [-1.08, 0.965, -0.03, 0.03, 0], [-1.02, 0.975, -0.05, 0.02, 0],
      [-0.44, 1.46, -0.05, 0.03, 0], [-0.24, 1.52, -0.02, 0.035, 0], [-0.04, 1.8, -0.03, 0.02, 0], [1.86, 1.84, 0, 0.025, 0], [1.95, 1.64, 0.015, 0, 0], [1.985, 1.14, 0.015, 0, 0],
      ...back([[1.99, 1.06], [1.992, 0.98], [1.995, 0.9], [1.998, 0.76], [2, 0.68], [2, 0.57], [2.05, 0.565], [2.07, 0.5], [2.06, 0.3], [1.98, 0.22]], 0.015),
    ],
    wheel: { radius: 0.29, x: 0.72, z: 1.28, wide: 0.18, arch: 0.35 },
    windows: [[[-0.86, 1.02], [-0.37, 1.4], [0.06, 1.42], [0.06, 1.02]]],
    glints: [[[-0.46, 1.04], [-0.32, 1.04], [-0.1, 1.39], [-0.24, 1.385]], [[-0.25, 1.04], [-0.21, 1.04], [0.01, 1.395], [-0.03, 1.395]]],
    doors: [[[-0.88, 0.99], [-0.91, 0.62], [-0.89, 0.3], [0.1, 0.3], [0.12, 0.6], [0.12, 1.48]], [[0.46, 0.72], [0.46, 1.7], [1.78, 1.72], [1.78, 0.72], [0.46, 0.72]]],
    handles: [[0.01, 0.9]], strip: [0.5, 0.57], repeater: [-1.02, 0.74], cap: [0.29, 0.84], mirror: [-0.78, 1.1, 1.25], parcel: [1.12, 1.22, 0.62],
    face: 'square',
    back: { glass: 0.8, lights: 0.86, split: true, handle: [0.13, 1.02, 0.1], plate: 0.77 }, aerial: [0.1, 1.83], top: [13, 13], rack: [0.92, 0.62],
  },
  bigVan: {
    number: 'P0-RT-05',
    width: [[0.24, 0.865], [0.42, 0.905], [0.7, 0.92], [1.15, 0.912], [1.4, 0.89], [1.9, 0.845], [2.3, 0.8]],
    taper: [[-2.55, 0.15], [-2.3, 0.06], [-1.8, 0], [2.3, 0], [2.42, 0.012], [2.6, 0.05]],
    rows: [
      ...front([[-2.32, 0.24], [-2.41, 0.33], [-2.43, 0.57], [-2.4, 0.635], [-2.34, 0.64], [-2.335, 0.69], [-2.29, 0.9]], -0.07),
      [-2.23, 0.99, -0.06, 0.012, 0], [-2, 1.07, -0.05, 0.03, 0], [-1.78, 1.13, -0.05, 0.03, 0], [-1.72, 1.14, -0.06, 0.02, 0],
      [-1.1, 1.86, -0.07, 0.03, 0], [-0.78, 2.1, -0.03, 0.04, 0], [-0.4, 2.18, 0, 0.04, 0], [2.28, 2.2, 0, 0.03, 0], [2.36, 1.96, 0.012, 0, 0], [2.395, 1.4, 0.012, 0, 0],
      ...back([[2.4, 1.3], [2.402, 1.2], [2.405, 1.1], [2.41, 0.93], [2.412, 0.83], [2.412, 0.64], [2.46, 0.635], [2.48, 0.57], [2.47, 0.33], [2.39, 0.24]], 0.012),
    ],
    wheel: { radius: 0.33, x: 0.79, z: 1.5, wide: 0.2, arch: 0.4 },
    windows: [[[-1.54, 1.2], [-1.02, 1.8], [-0.56, 1.82], [-0.56, 1.2]]],
    glints: [[[-1.14, 1.22], [-0.98, 1.22], [-0.74, 1.79], [-0.9, 1.785]], [[-0.9, 1.22], [-0.85, 1.22], [-0.61, 1.795], [-0.66, 1.795]]],
    doors: [[[-1.6, 1.17], [-1.62, 0.9], [-1.56, 0.77]], [[-1.085, 0.34], [-0.5, 0.34], [-0.48, 0.7], [-0.48, 1.98], [0.64, 1.98], [0.64, 0.7], [0.62, 0.34], [-0.5, 0.34]], [[0.66, 1.22], [2.14, 1.22]]],
    handles: [[-0.6, 1.04], [0.52, 1.04]], strip: [0.6, 0.69], repeater: [-2, 0.88], cap: [-0.26, 0.9], mirror: [-1.44, 1.32, 1.7], parcel: [1.42, 1.65, 0.62],
    face: 'square',
    back: { glass: 0.8, lights: 0.88, split: true, handle: [0.14, 1.16, 0.12], plate: 0.9 }, aerial: [-0.5, 2.2], top: [12, 13], rack: [0.9, 0.8],
  },
};

export function body(d: Design): Shell {
  const s = new Shell(d), { rows } = d, edge = (from: number, to: number) => rows.slice(from, to + 1).map((r): P2 => [r[0], r[1]]);
  const { z: axle, radius, arch } = d.wheel, TOP = rows[4][1], FLOOR = rows[0][1], SILL = FLOOR + 0.02, PI = Math.PI, { split, glass: pane, lights } = d.back;
  /** Part of the arch above a wheel at z, between two angles: 0 is towards the back, a quarter turn is up. */
  const arc = (z: number, a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i): P2 => { const w = a + ((b - a) * i) / n; return [z + Math.cos(w) * arch, radius + Math.sin(w) * arch]; });
  /** The angle at which the back of the arch has a height, and how far from the wheel that is. */
  const angle = (y: number) => Math.asin((y - radius) / arch), away = (y: number) => Math.sqrt(arch ** 2 - (y - radius) ** 2);
  const closed = (l: P2[]): P2[] => [...l, l[0]], middle = (l: P2[]): P2 => [l.reduce((v, p) => v + p[0], 0) / l.length, l.reduce((v, p) => v + p[1], 0) / l.length];
  const block = (z: number, y: number, long: number, tall: number): P2[] => [[z - long / 2, y - tall / 2], [z + long / 2, y - tall / 2], [z + long / 2, y + tall / 2], [z - long / 2, y + tall / 2]];
  /** A piece of the sides that stands out, with its edge. */
  const raised = (part: Part, l: P2[], out: number) => { s.side(part, l, out); s.rim(part, closed(l), 0, out, middle(l), true); };

  const zones: Record<number, Zone[]> = {
    0: ALL('trim'), 1: ALL('bumper'), 2: ALL('bumper'), 3: ALL('bumper'), 5: d.face === 'square' ? [[0.5, 'trim'], [0.54, 'paint'], [0.88, 'lamp'], [1, 'amber']] : [[0.9, 'paint'], [1, 'amber']], 9: ALL('trim'),
    10: [[0.93, 'glass'], [1, 'paint']], 15: [...(split ? [[0.06, 'paint'] as Zone] : []), [pane, 'glass'], [1, 'paint']],
    18: [[lights, 'paint'], [1, 'amber']], 19: [[lights, 'paint'], [1, 'tail']], 20: [[lights, 'paint'], [1, 'reverse']],
    22: ALL('bumper'), 23: ALL('bumper'), 24: ALL('bumper'), 25: ALL('trim'),
  };
  const [first, last] = d.top ?? [11, 14];
  for (let i = first; i <= last; i++) zones[i] = ALL('roof');
  s.across(zones);
  const high = angle(TOP), low = angle(SILL);
  s.side('paint', [...edge(4, 18), ...edge(18, 21).map(([a, b]): P2 => [a - 0.1, b]), ...edge(21, 22), ...arc(axle, high, PI - low, 12), ...arc(-axle, low, PI - high, 12)], 0, d.windows);
  // light clusters go around the corners
  for (const [i, part] of [[18, 'amber'], [19, 'tail'], [20, 'reverse']] as const) { const [[z0, y0], [z1, y1]] = edge(i, i + 1); s.side(part, [[z0, y0], [z1, y1], [z1 - 0.1, y1], [z0 - 0.1, y0]]); }
  raised('amber', [...edge(5, 6), [rows[6][0] + 0.09, rows[6][1]], [rows[5][0] + 0.105, rows[5][1]]], 0.004);
  // bumpers reach around to the wheels
  s.side('bumper', [...edge(0, 4), ...arc(-axle, PI - high, PI - low, 4)], 0.018);
  s.side('bumper', [...edge(23, 26), ...arc(axle, low, high, 4), ...edge(22, 22)], 0.018);
  const [y0, y1] = [rows[0][1], rows[1][1]];
  s.side('trim', [...edge(0, 1), [-axle - away(y1) + 0.001, y1], [-axle - away(y0) + 0.001, y0]], 0.02);
  s.side('trim', [...edge(25, 26), [axle + away(y0) - 0.001, y0], [axle + away(y1) - 0.001, y1]], 0.02);
  s.rim('bumper', [...edge(3, 4), [-axle - away(TOP), TOP]], 0.018, 0, [-axle, 2]);
  s.rim('bumper', [...edge(23, 23), ...edge(22, 22), [axle + away(TOP), TOP]], 0.018, 0, [axle, 2]);
  s.rim('trim', arc(-axle, PI - high, PI - low, 4), 0.018, 0, [-axle, radius]);
  s.rim('trim', arc(axle, low, high, 4), 0.018, 0, [axle, radius]);
  // inside the wheel arches
  for (const z of [-axle, axle]) {
    // the same corners as in the sides and the bumpers, so that they meet without a slit
    const [first, last] = z < 0 ? [arc(z, PI - low, PI - high, 4), arc(z, PI - high, low, 12)] : [arc(z, PI - low, high, 12), arc(z, high, low, 4)], end = angle(FLOOR - 0.02);
    const whole = [...arc(z, PI - end, PI - low, 1), ...first.slice(1), ...last.slice(1), ...arc(z, low, end, 1).slice(1)];
    s.rim('trim', whole, 0, 'in', [z, radius]);
    for (const t of fill(whole)) for (const k of [-1, 1]) s.tri('trim', ...(t.map(([a, b]) => [k * 0.42, b, a]) as [P3, P3, P3]), [k, 0, 0]);
  }
  // below
  const under = FLOOR + 0.005, [z0, z1] = [rows[0][0], rows[26][0]], gap = axle - away(FLOOR - 0.02);
  for (const [x, a, b] of [[0.42, z0, z1], [s.half(0, FLOOR) - 0.012, -gap, gap], [s.half(z0, FLOOR), z0, -axle - arch], [s.half(z1, FLOOR), axle + arch, z1]]) s.quad('trim', [-x, under, a], [x, under, a], [x, under, b], [-x, under, b], [0, -1, 0]);
  s.side('trim', [[-gap, FLOOR - 0.02], [gap, FLOOR - 0.02], [gap, SILL], [-gap, SILL]], -0.012);

  // windows, a little deeper than the doors, and light on the glass, as comics draw it
  for (const w of d.windows) {
    s.side('glass', w, -0.02);
    s.rim('trim', closed(w), 0, -0.02, middle(w));
    s.line('trim', closed(w), 0.022, 0.002);
  }
  for (const g of d.glints) s.side('glint', g, -0.017);
  s.patch('glint', 10, [[-0.62, 0.06], [-0.36, 0.06], [-0.06, 0.93], [-0.32, 0.93]]);
  s.patch('glint', 10, [[-0.29, 0.06], [-0.2, 0.06], [0.1, 0.93], [0.01, 0.93]]);
  if (split) for (const x of [-0.72, 0.16]) s.patch('glint', 15, [[x + 0.22, 0.9], [x + 0.42, 0.9], [x + 0.26, 0.1], [x + 0.06, 0.1]]);
  else {
    s.patch('glint', 15, [[0.2, 0.9], [0.42, 0.9], [0.16, 0.1], [-0.06, 0.1]]);
    s.patch('glint', 15, [[0.5, 0.9], [0.58, 0.9], [0.32, 0.1], [0.24, 0.1]]);
  }

  // doors, a rubbing strip, handles, mirrors, small lights and the lid of the tank
  for (const l of d.doors) s.line('trim', l, 0.013, 0.002);
  const reach = axle - arch - 0.02, [from, to] = d.strip;
  raised('trim', [[-reach, from], [reach, from], [reach + 0.01, to], [-reach - 0.01, to]], 0.016);
  for (const [z, y] of d.handles) raised('trim', block(z, y, 0.14, 0.04), 0.012);
  s.side('amber', block(...d.repeater, 0.09, 0.04), 0.006);
  s.line('trim', closed(block(...d.cap, 0.16, 0.14)), 0.01, 0.002, 1);
  const [mz, my, m] = d.mirror, mx = s.half(mz, my);
  for (const k of [-1, 1]) {
    s.box('trim', 0.12, 0.05, 0.05, k * (mx + 0.045), my - 0.045, mz);
    s.box('paint', 0.15, 0.125 * m, 0.09, k * (mx + 0.145), my + 0.0625 * (m - 1), mz);
    s.box('glint', 0.12, 0.125 * m - 0.03, 0.01, k * (mx + 0.145), my + 0.0625 * (m - 1), mz + 0.048);
  }
  const [pz, py, size] = d.parcel;
  s.side('card', block(pz, py, size * 1.13, size * 0.87), 0.003);
  s.side('tape', block(pz, py, size * 0.2, size * 0.87), 0.005);

  // the front: grille, lamps and wipers
  const wide = s.half(rows[5][0], rows[5][1]), tall = Math.hypot(rows[6][0] - rows[5][0], rows[6][1] - rows[5][1]);
  if (d.face === 'square') for (const t of [0.3, 0.62]) s.patch('metal', 5, [[-0.48, t], [0.48, t], [0.48, t + 0.12], [-0.48, t + 0.12]]);
  else {
    const disc = (part: Part, f: number, r: number, lift: number) => s.patch(part, 5, Array.from({ length: 14 }, (_, i): P2 => [f + (Math.cos((i / 7) * PI) * r) / wide, 0.5 + (Math.sin((i / 7) * PI) * r) / tall]), lift);
    for (const k of [-1, 1]) { disc('metal', k * 0.7, 0.096, 0.006); disc('lamp', k * 0.7, 0.08, 0.01); }
    s.patch('trim', 5, [[-0.44, 0.34], [0.44, 0.34], [0.44, 0.66], [-0.44, 0.66]]);
    s.patch('metal', 5, [[-0.41, 0.46], [0.41, 0.46], [0.41, 0.55], [-0.41, 0.55]], 0.007);
  }
  const pw = 0.265 / s.half(rows[1][0], rows[1][1]), ph = 0.056 / (rows[2][1] - rows[1][1]), sign = s.at(1, 0, 0.58, 0.02);
  s.patch('plate', 1, [[-pw, 0.58 - ph], [pw, 0.58 - ph], [pw, 0.58 + ph], [-pw, 0.58 + ph]], 0.008);
  s.letters(d.number, sign[1], sign[2], -1);
  if (d.fog) for (const k of [-1, 1]) s.patch('lamp', 1, [[k * 0.52, 0.45], [k * 0.74, 0.45], [k * 0.74, 0.85], [k * 0.52, 0.85]], 0.006);
  s.patch('trim', 10, [[-0.62, 0.03], [-0.6, 0.0], [0.02, 0.12], [0.02, 0.16]], 0.012);
  s.patch('trim', 10, [[0.0, 0.03], [0.02, 0.0], [0.64, 0.12], [0.64, 0.16]], 0.012);

  // the back: gaps around the doors, handle, number plate, wiper, and lights in the bumper
  const dz = rows[19][2], z = (y: number) => between(edge(16, 22).map(([a, b]): P2 => [-b, a]), -y) + dz, [hx, hy, hw] = d.back.handle, plate = d.back.plate;
  s.box('trim', hw, 0.05, 0.04, hx, hy, z(hy) - 0.005);
  s.box('plate', 0.5, 0.115, 0.02, 0, plate, z(plate) + 0.004);
  s.letters(d.number, plate, z(plate) + 0.015, 1);
  for (const i of [17, 18, 19, 20, 21]) for (const k of [-1, 1]) s.patch('trim', i, [[k * (lights - 0.03), 0], [k * lights, 0], [k * lights, 1], [k * (lights - 0.03), 1]], 0.003);
  for (const [i, v] of [[18, 0], [18, 0.86], [19, 0.93], [20, 0.86]]) for (const k of [-1, 1]) s.patch('trim', i, [[k * lights, v], [k, v], [k, v + 0.14], [k * lights, v + 0.14]], 0.003);
  const [upper, lower] = [rows[18], rows[21]];
  s.line('trim', [[upper[0] + 0.012, upper[1]], [upper[0] - 0.095, upper[1]], [lower[0] - 0.093, lower[1] - 0.005], [lower[0] + 0.007, lower[1] - 0.005]], 0.014, 0.003);
  const line = 0.014 / (rows[21][1] - rows[22][1]);
  s.patch('trim', 21, [[-lights + 0.01, 0.35], [lights - 0.01, 0.35], [lights - 0.01, 0.35 + line], [-lights + 0.01, 0.35 + line]], 0.003);
  for (const [a, b] of split ? [[-pane, -0.06], [0.06, pane]] : [[-pane, pane]]) for (const v of [0, 0.95]) s.patch('trim', 15, [[a, v], [b, v], [b, v + 0.05], [a, v + 0.05]], 0.004);
  if (split) for (let i = 14; i < 22; i++) s.patch('trim', i, [[-0.009, 0], [0.009, 0], [0.009, 1], [-0.009, 1]], 0.003);
  if (d.wiper) s.patch('trim', 15, [[-0.03, 1], [0.05, 0.97], [0.5, 0.75], [0.5, 0.82]], 0.012);
  for (const k of [-1, 1]) s.patch('tail', 24, [[k * 0.58, 0.28], [k * 0.8, 0.28], [k * 0.8, 0.5], [k * 0.58, 0.5]], 0.006);
  if (d.rails) for (const k of [-1, 1]) {
    const y = rows[13][1] + 0.045, [a, b] = [rows[12][0] + 0.05, rows[14][0] - 0.12], x = k * (s.half(0, rows[13][1]) - 0.055);
    s.box('trim', 0.035, 0.03, b - a, x, y + 0.02, (a + b) / 2);
    for (const v of [a + 0.05, (a + b) / 2, b - 0.05]) s.box('trim', 0.03, 0.05, 0.07, x, y - 0.01, v);
  }
  s.add('trim', new CylinderGeometry(0.006, 0.008, 0.42, 5), new Matrix4().makeRotationX(0.75).setPosition(0, d.aerial[1] + 0.125, d.aerial[0]));
  return s;
}

/** What the workshop adds at the back: a wider exhaust, and in the end a spoiler. level: of the engine. */
export function tuned(d: Design, level: number): Shell {
  const s = new Shell(d), end = d.rows[26][0], y = d.rows[0][1] - 0.015, r = [0.024, 0.036, 0.04][level], pipe = (x: number) => {
    s.add('metal', new CylinderGeometry(r, r, 0.22, 10, 1, true).rotateX(Math.PI / 2), new Matrix4().setPosition(x, y, end + 0.04));
    s.add('trim', new CylinderGeometry(r * 0.99, r * 0.99, 0.01, 10).rotateX(Math.PI / 2), new Matrix4().setPosition(x, y, end + 0.145));
  };
  pipe(-0.42);
  if (level > 1) {
    pipe(-0.52);
    const [z, h] = d.rows[14], x = s.half(z, h) * 0.92;
    s.box('paint', 2 * x, 0.028, 0.24, 0, h + 0.048, z + 0.11, 0.14);
    for (const k of [-1, 1]) s.box('paint', 0.03, 0.05, 0.19, k * (x - 0.015), h + 0.026, z + 0.08, 0.14);
    s.box('tail', 0.24, 0.016, 0.012, 0, h + 0.031, z + 0.23, 0.14);
  }
  return s;
}

/** A wheel on the right side, around its own middle. alloy: with five spokes, or with a plastic cover. */
export function wheel(d: Design, alloy: boolean): Shell {
  const s = new Shell(), { radius: r, wide } = d.wheel, k = r / 0.29, x = wide / 2, n = 20, P = (a: number, q: number, o: number): P3 => [x + o, Math.sin(a) * q * k, Math.cos(a) * q * k];
  s.add('trim', new CylinderGeometry(r, r, wide, n).rotateZ(Math.PI / 2));
  const ring = (part: Part, from: number, to: number, o: number, o1 = o) => { for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI; s.quad(part, P(a, from, o), P(a, to, o1), P(b, to, o1), P(b, from, o), [1, 0, 0]); } };
  const blade = (part: Part, a: number, from: number, to: number, w0: number, w1: number, o: number) => {
    const c = Math.cos(a) * k, e = Math.sin(a) * k, q = (u: number, w: number): P3 => [x + o, e * u + c * w, c * u - e * w];
    s.quad(part, q(from, -w0), q(from, w0), q(to, w1), q(to, -w1), [1, 0, 0]);
  };
  if (alloy) {
    ring('metal', 0.185, 0.215, 0.006);
    for (let i = 0; i < 5; i++) blade('metal', (i / 5) * 2 * Math.PI, 0, 0.19, 0.036, 0.024, 0.008);
    ring('metal', 0, 0.055, 0.012);
    ring('trim', 0, 0.022, 0.014);
  } else {
    ring('metal', 0, 0.2, 0.012, 0.004);
    for (let i = 0; i < 8; i++) blade('trim', (i / 8) * 2 * Math.PI, 0.115, 0.165, 0.014, 0.024, 0.013);
    ring('trim', 0, 0.035, 0.016);
  }
  return s;
}

/** The outlines of the simple closed shapes that cast the shadow: the lower half and the cabin. */
export function shade(d: Design): { outline: P2[]; low: number; high: number }[] {
  const { rows } = d, part = (list: number[], drop = 0) => {
    const outline = list.map((i): P2 => [rows[i][0], rows[i][1] - 0.01 - (i === list[0] ? drop : 0)]), y = outline.map((p) => p[1]), at = (h: number) => between(d.width, h) - 0.02;
    return { outline, low: at(Math.min(...y)), high: at(Math.max(...y)) };
  };
  return [part([1, 5, 7, 9, 17, 19, 25]), part([9, 11, 12, 13, 14, 17], 0.03)];
}
