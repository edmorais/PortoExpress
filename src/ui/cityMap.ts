import type { Limit } from '../city/limit.ts';
import type { Roads, Water } from '../city/roads.ts';
import type { Stop, Streets } from '../game/streets.ts';

const LAND = '#efe2cb', CLOSED = '#8a7d6b', BARRIER = '#b8472f', RIVER = '#8fb8c6', EDGE = '#c9b594', INK = '#2b2430', CAR = '#b8472f', GOAL = '#1f6f78', PICKUP = '#b36b00';
/** Colour and least width in pixels, per class of road, from the bottom up. */
const LOOK: [name: string, colour: string, least: number][] = [
  ['service', '#e0d0b4', 0.7], ['residential', '#fffaf0', 1.2], ['unclassified', '#fffaf0', 1.2], ['tertiary', '#fffaf0', 2],
  ['secondary', '#fbe3a0', 2.6], ['primary', '#f6cf73', 3.2], ['trunk', '#eeb05c', 3.6], ['motorway', '#e6935a', 4],
];

interface Point { x: number; z: number }

/** Draws the small map on the screen and the large one. */
export class CityMap {
  private roads: Roads;
  private water: Water;
  private streets: Streets;
  private classes: string[];
  private limit: Limit;
  private patch = document.createElement('canvas');
  private patchAt = { x: Infinity, z: 0, scale: 0 };

  constructor(roads: Roads, water: Water, streets: Streets, classes: string[], limit: Limit) {
    this.roads = roads; this.water = water; this.streets = streets; this.classes = classes; this.limit = limit;
  }

  /** North up. scale is in pixels per metre. */
  private paint(c: CanvasRenderingContext2D, x0: number, z0: number, width: number, height: number, scale: number, pixel: number) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = LAND;
    c.fillRect(0, 0, width, height);
    c.fillStyle = RIVER;
    const cell = Math.max(2, Math.round(1.5 * pixel));
    for (let j = 0; j < height; j += cell) {
      for (let i = 0, from = -1; i <= width + cell; i += cell) {
        const x = x0 + (i + cell / 2) / scale, z = z0 + (j + cell / 2) / scale, wet = i <= width && (this.water.at(x, z) || this.water.pond(x, z));
        if (wet && from < 0) from = i;
        if (!wet && from >= 0) { c.fillRect(from, j, i - from, cell); from = -1; }
      }
    }
    const { nodes, edges, kinds, half, covered } = this.roads;
    const lines = new Map<string, { path: Path2D; width: number; colour: string; order: number }>();
    for (const e of this.roads.within(x0, z0, x0 + width / scale, z0 + height / scale)) {
      const k = LOOK.findIndex(([name]) => name === this.classes[kinds[e]]);
      if (k < 0 || (k === 0 && scale < 0.15 * pixel)) continue;
      const wide = Math.max(LOOK[k][2] * pixel, Math.round((half[e] / 5) * scale)), id = `${k} ${wide} ${covered[e]}`;
      let l = lines.get(id);
      if (!l) lines.set(id, l = { path: new Path2D(), width: wide, colour: LOOK[k][1], order: covered[e] ? k - 20 : k });
      const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3;
      l.path.moveTo((nodes[a] - x0) * scale, (nodes[a + 1] - z0) * scale);
      l.path.lineTo((nodes[b] - x0) * scale, (nodes[b + 1] - z0) * scale);
    }
    const sorted = [...lines.values()].sort((a, b) => a.order - b.order);
    c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = EDGE;
    for (const l of sorted) if (l.order > 0) { c.lineWidth = l.width + 1.6 * pixel; c.stroke(l.path); }
    for (const l of sorted) {
      c.globalAlpha = l.order < 0 ? 0.45 : 1; // tunnels are faint
      c.strokeStyle = l.colour; c.lineWidth = l.width; c.stroke(l.path);
    }
    c.globalAlpha = 1;
    this.shade(c, x0, z0, width, height, scale, pixel);
  }

  /** Darkens what is closed to the player. */
  private shade(c: CanvasRenderingContext2D, x0: number, z0: number, width: number, height: number, scale: number, pixel: number) {
    const l = this.limit.line, edge = new Path2D();
    for (let i = 0; i < l.length; i += 2) edge.lineTo((l[i] - x0) * scale, (l[i + 1] - z0) * scale);
    edge.closePath();
    const outside = new Path2D(edge);
    outside.rect(0, 0, width, height);
    c.globalAlpha = 0.5;
    c.fillStyle = CLOSED;
    c.fill(outside, 'evenodd');
    c.globalAlpha = 0.7;
    c.strokeStyle = BARRIER; c.lineWidth = 2 * pixel;
    c.stroke(edge);
    c.globalAlpha = 1;
  }

  /** The map in the corner: the car in the middle, pointing up. */
  small(canvas: HTMLCanvasElement, car: Point & { yaw: number; speed: number }, goal: Stop | null, collect: boolean) {
    const pixel = Math.min(2, devicePixelRatio), size = Math.round(canvas.clientWidth * pixel);
    if (!size) return;
    if (canvas.width !== size) canvas.width = canvas.height = size;
    const scale = 0.36 * pixel, zoom = 1 - 0.35 * Math.min(1, Math.abs(car.speed) / 25), reach = (size / 2 / scale / zoom) * 1.05;
    const patch = this.patch, side = Math.round(size * 2.6), covers = side / 2 / scale;
    if (this.patchAt.scale !== scale || Math.max(Math.abs(car.x - this.patchAt.x), Math.abs(car.z - this.patchAt.z)) > covers - reach) {
      if (patch.width !== side) patch.width = patch.height = side;
      // look ahead, so that the map is redrawn less often
      const ahead = Math.min(covers - reach, 120) * Math.min(1, Math.abs(car.speed) / 10);
      this.patchAt = { x: car.x - Math.sin(car.yaw) * ahead, z: car.z - Math.cos(car.yaw) * ahead, scale };
      this.paint(patch.getContext('2d', { alpha: false })!, this.patchAt.x - covers, this.patchAt.z - covers, side, side, scale, pixel);
    }
    const c = canvas.getContext('2d', { alpha: false })!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = LAND;
    c.fillRect(0, 0, size, size);
    c.translate(size / 2, size / 2);
    c.rotate(car.yaw);
    c.scale(zoom, zoom);
    c.drawImage(patch, (this.patchAt.x - car.x - covers) * scale, (this.patchAt.z - car.z - covers) * scale);
    c.setTransform(1, 0, 0, 1, size / 2, size / 2);
    if (goal) {
      const dx = (goal.x - car.x) * scale * zoom, dz = (goal.z - car.z) * scale * zoom, cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
      let gx = dx * cos - dz * sin, gy = dx * sin + dz * cos;
      const d = Math.hypot(gx, gy), rim = size / 2 - 11 * pixel;
      if (d > rim) { gx *= rim / d; gy *= rim / d; }
      dot(c, gx, gy, (d > rim ? 5.5 : 7) * pixel, collect ? PICKUP : GOAL, pixel);
    }
    arrow(c, 0, 0, 0, 8 * pixel, pixel);
    // north
    const nx = Math.sin(car.yaw), ny = -Math.cos(car.yaw), r = size / 2 - 10 * pixel;
    c.fillStyle = INK;
    c.font = `700 ${11 * pixel}px system-ui, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeStyle = LAND; c.lineWidth = 3 * pixel;
    c.strokeText('N', nx * r, ny * r); c.fillText('N', nx * r, ny * r);
  }

  /** The large map: north up, with the car, the goal and the names of the main streets. */
  large(canvas: HTMLCanvasElement, car: Point & { yaw: number }, goal: Stop | null, label: string, collect: boolean) {
    const pixel = Math.min(2, devicePixelRatio), width = Math.round(canvas.clientWidth * pixel), height = Math.round(canvas.clientHeight * pixel);
    canvas.width = width; canvas.height = height;
    const g = goal ?? car, span = Math.max(1700, Math.abs(g.x - car.x) * 1.45 + 300), tall = Math.max(1000, Math.abs(g.z - car.z) * 1.45 + 300);
    const scale = Math.min(width / span, height / tall);
    const x0 = (g.x + car.x) / 2 - width / 2 / scale, z0 = (g.z + car.z) / 2 - height / 2 / scale;
    const c = canvas.getContext('2d', { alpha: false })!;
    this.paint(c, x0, z0, width, height, scale, pixel);
    const at = (p: Point): [number, number] => [(p.x - x0) * scale, (p.z - z0) * scale];
    const [cx, cy] = at(car), [gx, gy] = at(g), taken: [number, number, number][] = [[cx, cy, 16 * pixel]];
    if (goal) {
      c.setLineDash([7 * pixel, 7 * pixel]);
      c.strokeStyle = collect ? PICKUP : GOAL; c.lineWidth = 2 * pixel;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(gx, gy); c.stroke();
      c.setLineDash([]);
      c.font = `700 ${15 * pixel}px system-ui, sans-serif`;
      const wide = c.measureText(label).width;
      for (let i = 0; i <= 8; i++) taken.push([gx + (i / 8 - 0.5) * wide, gy - 20 * pixel, 13 * pixel]);
    }
    this.names(c, x0, z0, width, height, scale, pixel, taken);
    arrow(c, cx, cy, -car.yaw, 10 * pixel, pixel);
    if (!goal) return;
    dot(c, gx, gy, 8 * pixel, collect ? PICKUP : GOAL, pixel);
    c.font = `700 ${15 * pixel}px system-ui, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const half = c.measureText(label).width / 2 + 6 * pixel, x = Math.max(half, Math.min(width - half, gx)), y = gy < 40 * pixel ? gy + 22 * pixel : gy - 22 * pixel;
    c.strokeStyle = '#fff'; c.lineWidth = 5 * pixel; c.lineJoin = 'round';
    c.strokeText(label, x, y);
    c.fillStyle = collect ? PICKUP : GOAL;
    c.fillText(label, x, y);
  }

  private names(c: CanvasRenderingContext2D, x0: number, z0: number, width: number, height: number, scale: number, pixel: number, taken: [number, number, number][]) {
    const { nodes, edges, kinds } = this.roads, best = new Map<number, { x: number; y: number; angle: number; length: number; rank: number }>();
    const visible = this.roads.within(x0, z0, x0 + width / scale, z0 + height / scale).sort((a, b) => a - b);
    const px = (n: number) => (nodes[n * 3] - x0) * scale, py = (n: number) => (nodes[n * 3 + 1] - z0) * scale;
    for (let i = 0; i < visible.length;) {
      // follow the street as long as it stays about straight
      const first = visible[i], name = this.streets.name[first], ax = px(edges[first * 2]), ay = py(edges[first * 2]);
      let last = first, bend = 0;
      const heading = (e: number) => Math.atan2(py(edges[e * 2 + 1]) - py(edges[e * 2]), px(edges[e * 2 + 1]) - px(edges[e * 2]));
      const from = heading(first);
      for (i++; i < visible.length && visible[i] === last + 1 && this.streets.name[last + 1] === name && edges[(last + 1) * 2] === edges[last * 2 + 1]; i++) {
        bend = Math.abs(Math.atan2(Math.sin(heading(last + 1) - from), Math.cos(heading(last + 1) - from)));
        if (bend > 0.45) break;
        last++;
      }
      const bx = px(edges[last * 2 + 1]), by = py(edges[last * 2 + 1]), length = Math.hypot(bx - ax, by - ay);
      const rank = LOOK.findIndex(([n]) => n === this.classes[kinds[first]]);
      if (!name || rank < 1 || length <= (best.get(name)?.length ?? 0)) continue;
      if (!this.limit.inside(x0 + (ax + bx) / 2 / scale, z0 + (ay + by) / 2 / scale)) continue;
      let angle = Math.atan2(by - ay, bx - ax);
      if (Math.abs(angle) > Math.PI / 2) angle += Math.PI;
      best.set(name, { x: (ax + bx) / 2, y: (ay + by) / 2, angle, length, rank });
    }
    const size = 11.5 * pixel;
    c.font = `600 ${size}px system-ui, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [name, l] of [...best].sort((a, b) => b[1].rank - a[1].rank || b[1].length - a[1].length)) {
      const word = this.streets.names[name], wide = c.measureText(word).width;
      if (wide > l.length * (l.rank > 2 ? 1.5 : 1.05)) continue;
      const cos = Math.cos(l.angle), sin = Math.sin(l.angle), dots = Math.ceil(wide / size) + 1, spots: [number, number, number][] = [];
      for (let k = 0; k < dots; k++) { const t = (k / (dots - 1) - 0.5) * wide; spots.push([l.x + cos * t, l.y + sin * t, size * 0.8]); }
      if (spots.some(([x, y]) => x < 0 || y < 0 || x > width || y > height) || spots.some(([x, y, r]) => taken.some(([u, v, q]) => Math.hypot(x - u, y - v) < r + q))) continue;
      taken.push(...spots);
      c.save();
      c.translate(l.x, l.y);
      c.rotate(l.angle);
      c.strokeStyle = 'rgb(255 250 240 / .9)'; c.lineWidth = 3 * pixel; c.lineJoin = 'round';
      c.strokeText(word, 0, 0);
      c.fillStyle = INK;
      c.fillText(word, 0, 0);
      c.restore();
    }
  }
}

function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, pixel: number) {
  c.beginPath(); c.arc(x, y, r, 0, 7);
  c.fillStyle = colour; c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 2 * pixel; c.stroke();
}

function arrow(c: CanvasRenderingContext2D, x: number, y: number, angle: number, r: number, pixel: number) {
  c.save();
  c.translate(x, y); c.rotate(angle);
  c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.75, r * 0.8); c.lineTo(0, r * 0.4); c.lineTo(-r * 0.75, r * 0.8); c.closePath();
  c.lineJoin = 'round';
  c.strokeStyle = '#fff'; c.lineWidth = 3 * pixel; c.stroke();
  c.fillStyle = CAR; c.fill();
  c.restore();
}
