/** What roadworks look like: barriers with signs and warning lamps, cones, a small digger, and what was dug up. Everything looks towards -z. */
import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, PlaneGeometry, Shape, ShapeGeometry, Vector2, type BufferGeometry } from 'three';
import { box, part, tube, type Kit } from './furniture.ts';
import type { Piece, Roadworks, WorksShape } from './roadworks.ts';

const RED = '#d0342b', WHITE = '#f6f3ec', DARK = '#34313a', METAL = '#7d828a', YELLOW = '#f2b418', AMBER = '#ffa21f', ORANGE = '#ee6a24', SAND = '#dcb36c', EARTH = '#7d5a3b', PIPE = '#c2bdb1', GLASS = '#5b8ea6', BLACK = '#1d1b22', WOOD = '#8a5a33';

/** A plank in red and white. */
const plank = (y: number, high: number) => Array.from({ length: 5 }, (_, i) => box(0.25, high, 0.045, (i - 2) * 0.25, y, 0, i % 2 ? WHITE : RED));
const lamp = (x: number) => [tube(0.05, 0.05, 0.05, 1.03, DARK, x, 0, 6), part(new IcosahedronGeometry(0.085, 1).translate(x, 1.12, 0), AMBER, false, true)];
const barrier = () => [...plank(0.88, 0.2), ...plank(0.5, 0.16), ...[-0.45, 0.45].flatMap((x) => [box(0.05, 1, 0.05, x, 0.5, 0.045, METAL), box(0.09, 0.07, 0.62, x, 0.035, 0.02, DARK)])];
/** A flat shape that looks to the front. */
const plate = (points: [number, number][], y: number, z: number, colour: string) => part(new ShapeGeometry(new Shape(points.map(([x, h]) => new Vector2(x, h)))).rotateY(Math.PI).translate(0, y, z), colour);
const post = () => box(0.05, 1.3, 0.05, 0, 1.3, 0.05, METAL);
const corners = (r: number, turn: number): [number, number][] => Array.from({ length: 3 }, (_, i) => { const a = (i / 3) * 2 * Math.PI + turn; return [Math.sin(a) * r, Math.cos(a) * r]; });
/** An arm of the digger, from one point to another. */
const arm = (y0: number, z0: number, y1: number, z1: number, thick: number) => part(new BoxGeometry(0.2, thick, Math.hypot(y1 - y0, z1 - z0) + 0.15).rotateX(Math.atan2(y0 - y1, z1 - z0)).translate(0.3, (y0 + y1) / 2, (z0 + z1) / 2), YELLOW);

const SHAPES: Record<WorksShape, () => BufferGeometry[]> = {
  barrier,
  // no way through: a white disc in a red ring
  closed: () => [...barrier(), post(), ...lamp(0.5), ...lamp(-0.5), part(new CylinderGeometry(0.4, 0.4, 0.03, 20).rotateX(Math.PI / 2).translate(0, 1.72, 0.01), RED), part(new CylinderGeometry(0.29, 0.29, 0.03, 20).rotateX(Math.PI / 2).translate(0, 1.72, -0.005), WHITE)],
  // somebody with a shovel at a heap, on yellow because it is only for a while
  digging: () => [...barrier(), post(), part(new CylinderGeometry(0.52, 0.52, 0.03, 3, 1, false, 0).rotateX(Math.PI / 2).rotateZ(Math.PI).translate(0, 1.66, 0.01), RED), plate(corners(0.39, 0), 1.66, -0.02, YELLOW),
    plate([[0.02, -0.17], [0.09, -0.02], [0.15, -0.05], [0.12, 0.04], [0.02, 0.08], [-0.06, -0.02], [-0.02, -0.06], [-0.04, -0.17]], 1.66, -0.03, BLACK), plate([[0.02, 0.1], [0.07, 0.14], [0.03, 0.19], [-0.03, 0.17], [-0.03, 0.11]], 1.66, -0.03, BLACK),
    plate([[-0.24, -0.17], [-0.15, -0.06], [-0.07, -0.17]], 1.66, -0.03, BLACK), plate([[0.13, 0], [0.15, 0.02], [-0.1, -0.11], [-0.11, -0.13]], 1.66, -0.03, BLACK)],
  cone: () => [box(0.38, 0.05, 0.38, 0, 0.025, 0, BLACK), tube(0.035, 0.15, 0.65, 0.37, ORANGE, 0, 0, 9), tube(0.082, 0.113, 0.16, 0.42, WHITE, 0, 0, 9)],
  digger: () => [...[-0.68, 0.68].flatMap((x) => [box(0.36, 0.46, 2.1, x, 0.25, 0.8, DARK), box(0.38, 0.18, 1.5, x, 0.25, 0.8, METAL)]), box(1, 0.2, 1.1, 0, 0.55, 0.8, DARK),
    box(1.6, 0.72, 1.6, 0, 1.01, 1, YELLOW), box(1.62, 0.5, 0.35, 0, 0.98, 1.85, DARK), box(0.76, 0.86, 0.92, -0.38, 1.78, 0.62, GLASS), box(0.84, 0.09, 1.02, -0.38, 2.25, 0.62, YELLOW),
    ...[[-0.75, 0.17], [-0.01, 0.17], [-0.75, 1.07], [-0.01, 1.07]].map(([x, z]) => box(0.06, 0.88, 0.06, x, 1.79, z, YELLOW)), tube(0.05, 0.05, 0.45, 1.55, DARK, 0.55, 1.4, 6),
    arm(1.25, 0.35, 2.35, -0.75, 0.3), arm(2.35, -0.75, 1, -1.65, 0.22), part(new CylinderGeometry(0.34, 0.3, 0.62, 6, 1, false).rotateZ(Math.PI / 2).translate(0.3, 0.72, -1.68), METAL), ...[-0.2, 0, 0.2].map((x) => box(0.07, 0.2, 0.08, 0.3 + x, 0.42, -1.95, METAL)),
    tube(0.06, 0.07, 0.06, 2.33, DARK, -0.38, 0.62, 6), part(new IcosahedronGeometry(0.1, 1).translate(-0.38, 2.42, 0.62), AMBER, false, true)],
  sand: () => [part(new IcosahedronGeometry(1, 1).scale(1.12, 0.82, 1.05).translate(0, -0.05, 0), SAND), part(new IcosahedronGeometry(0.5, 0).scale(1.3, 0.7, 1.1).translate(0.45, 0.02, -0.75), SAND),
    part(new CylinderGeometry(0.02, 0.02, 1.15, 5).rotateX(0.35).translate(-0.25, 1.1, 0.12), WOOD), part(new BoxGeometry(0.2, 0.05, 0.05).translate(-0.25, 1.65, 0.31), WOOD)],
  pipes: () => [[-0.27, 0.27], [0.27, 0.27], [0, 0.74]].flatMap(([x, y]) => [part(new CylinderGeometry(0.265, 0.265, 2.4, 10).rotateX(Math.PI / 2).translate(x, y, 0), PIPE), part(new CylinderGeometry(0.19, 0.19, 2.42, 10).rotateX(Math.PI / 2).translate(x, y, 0), DARK)]),
  // where the hole was filled in again: rough, and a little higher than the street
  earth: () => {
    const g = new PlaneGeometry(1.9, 2.5, 4, 5).rotateX(-Math.PI / 2), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), rough = Math.sin(i * 12.9898) * 0.5, side = Math.abs(x) > 0.94;
      p.setXYZ(i, side ? x + rough * 0.18 : x, side ? -0.05 : Math.abs(z) > 1.24 ? 0.07 : 0.09 + 0.1 * Math.abs(rough), z);
    }
    return [part(g, EARTH), ...[[0.5, 0.3], [-0.55, -0.6], [0.2, -0.95], [-0.3, 0.8]].map(([x, z], i) => part(new IcosahedronGeometry(0.1 + 0.03 * i, 0).translate(x, 0.13, z), i % 2 ? '#94836d' : '#5f442d'))];
  },
};

export function worksKit(works: Roadworks): Kit<WorksShape> {
  return {
    shapes: SHAPES,
    most: { barrier: 170, closed: 40, digging: 40, cone: 130, digger: 16, sand: 18, pipes: 18, earth: 110 },
    reach: { barrier: 300, closed: 330, digging: 330, cone: 170, digger: 330, sand: 260, pipes: 220, earth: 260 },
    within: (x, z, reach) => works.within(x, z, reach),
    lookOf: (t) => ('shape' in t ? { shape: (t as Piece).shape, tint: 0 } : undefined),
  };
}
