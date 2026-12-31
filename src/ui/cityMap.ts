import type { Limit } from '../city/limit.ts';
import type { Roads, Water } from '../city/roads.ts';
import type { Streets } from '../game/streets.ts';
import { QUARTER_IDS, starsIn, type Fame, type QuarterData } from '../game/quarters.ts';

const LETTERS = "'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif";

const LAND = '#efe2cb', CLOSED = '#8a7d6b', BARRIER = '#b8472f', RIVER = '#8fb8c6', TILE = '#2458a6', EDGE = '#c9b594', INK = '#2b2430', CAR = '#b8472f', GOAL = '#1f6f78', TRAM = '#7a4a63', PICKUP = '#b36b00', ROUTE = '#2467c9';
/** What the quarters are tinted with: nobody knows the player, and then for each star. */
const TINTS = ['#e3d6be', '#f6dc93', '#f5bd4e', '#e8852f'];
/** Colour and least width in pixels, per class of road, from the bottom up. */
const LOOK: [name: string, colour: string, least: number][] = [
  ['service', '#e0d0b4', 0.7], ['residential', '#fffaf0', 1.2], ['unclassified', '#fffaf0', 1.2], ['tertiary', '#fffaf0', 2],
  ['secondary', '#fbe3a0', 2.6], ['primary', '#f6cf73', 3.2], ['trunk', '#eeb05c', 3.6], ['motorway', '#e6935a', 4],
];

interface Point { x: number; z: number; y?: number }
/** A place to go to. number: which package goes there, when there are several. */
export interface Goal extends Point { number: number; aimed: boolean; collect: boolean; label: string }

/** Draws the small map on the screen and the large one. */
export class CityMap {
  private roads: Roads;
  private water: Water;
  private streets: Streets;
  private classes: string[];
  private limit: Limit;
  private park?: { name: string; x: number; z: number; radius: number };
  private patch = document.createElement('canvas');
  private patchAt = { x: Infinity, z: 0, scale: 0 };
  /** The middle of every street that is closed because of roadworks. */
  private works: readonly { x: number; z: number }[] = [];
  /** Lost tiles: those close to the car, those that the player has, and a circle with one somewhere in it. */
  tiles: { near: readonly Point[]; mine: readonly Point[]; circle: (Point & { radius: number }) | null } = { near: [], mine: [], circle: null };
  /** Where the goals are on the large map, in pixels of the page. */
  private spots: { x: number; y: number; number: number }[] = [];

  /** park: the car park that has its name on the map. */
  constructor(roads: Roads, water: Water, streets: Streets, classes: string[], limit: Limit, park?: { name: string; x: number; z: number; radius: number }) {
    this.park = park; this.roads = roads; this.water = water; this.streets = streets; this.classes = classes; this.limit = limit;
  }

  /** Other streets are closed now: see closed in roads.ts. */
  digUp(works: readonly { x: number; z: number }[]) { this.works = works; this.patchAt.x = Infinity; }

  /** North up. scale is in pixels per metre. tint: draws something on the land. Then nothing else is on the map but the streets. */
  private paint(c: CanvasRenderingContext2D, x0: number, z0: number, width: number, height: number, scale: number, pixel: number, tint?: () => void) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = LAND;
    c.fillRect(0, 0, width, height);
    tint?.();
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
      if (k < 0 || (k === 0 && scale < 0.15 * pixel) || this.roads.indoors(e)) continue; // the ramps inside would be a knot of lines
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
    if (tint) return;
    this.trams(c, x0, z0, width, height, scale, pixel);
    this.closed(c, x0, z0, scale, pixel);
    this.shade(c, x0, z0, width, height, scale, pixel);
  }

  /** The lines of the metro and the old trams, faint where they are in a tunnel, with their stops. */
  private trams(c: CanvasRenderingContext2D, x0: number, z0: number, width: number, height: number, scale: number, pixel: number) {
    const open = new Path2D(), below = new Path2D(), stops = new Path2D(), r = 1.9 * pixel, seen = (x: number, y: number) => x > -200 && y > -200 && x < width + 200 && y < height + 200;
    for (const run of this.roads.tracks?.runs ?? []) {
      const p = run.points;
      for (let i = 0; i + 1 < run.s.length; i++) {
        const x = (p[i * 4] - x0) * scale, y = (p[i * 4 + 2] - z0) * scale;
        if (run.jumps.has(i + 1) || !seen(x, y)) continue;
        const path = run.isDark((run.s[i] + run.s[i + 1]) / 2) ? below : open;
        path.moveTo(x, y); path.lineTo((p[i * 4 + 4] - x0) * scale, (p[i * 4 + 6] - z0) * scale);
      }
      for (const [at] of run.stops) {
        const q = run.at(at, { x: 0, y: 0, z: 0, wire: 0, dx: 0, dz: 0 }), x = (q.x - x0) * scale, y = (q.z - z0) * scale;
        if (seen(x, y) && scale > 0.12 * pixel) { stops.moveTo(x + r, y); stops.arc(x, y, r, 0, 2 * Math.PI); }
      }
    }
    c.strokeStyle = c.fillStyle = TRAM; c.lineWidth = 1.3 * pixel;
    c.stroke(open); c.fill(stops);
    c.globalAlpha = 0.35;
    c.stroke(below);
    c.globalAlpha = 1;
  }

  /** Stripes over the streets that are closed today. */
  private closed(c: CanvasRenderingContext2D, x0: number, z0: number, scale: number, pixel: number) {
    const { nodes, edges, closed } = this.roads, line = new Path2D();
    if (!closed.size) return;
    let last = -1;
    for (const e of closed) { // one piece after the other, so that the stripes go on
      const a = edges[e * 2], b = edges[e * 2 + 1], [from, to] = a === last || b !== last ? [a, b] : [b, a];
      if (from !== last) line.moveTo((nodes[from * 3] - x0) * scale, (nodes[from * 3 + 1] - z0) * scale);
      line.lineTo((nodes[to * 3] - x0) * scale, (nodes[to * 3 + 1] - z0) * scale);
      last = to;
    }
    const wide = Math.max(3.4 * pixel, 7 * scale), stripe = 1.3 * wide;
    c.lineCap = 'butt';
    c.strokeStyle = '#fff'; c.lineWidth = wide + 1.4 * pixel; c.stroke(line);
    c.setLineDash([stripe, stripe]);
    c.strokeStyle = BARRIER; c.lineWidth = wide; c.stroke(line);
    c.setLineDash([]);
    c.lineCap = 'round';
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
  small(canvas: HTMLCanvasElement, car: Point & { yaw: number; speed: number }, goals: Goal[], route: [number, number][] = []) {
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
    trace(c, route.map(([x, z]) => [(x - car.x) * scale, (z - car.z) * scale]), (4.5 * pixel) / zoom, pixel);
    c.setTransform(1, 0, 0, 1, size / 2, size / 2);
    for (const w of this.works) {
      const dx = (w.x - car.x) * scale * zoom, dz = (w.z - car.z) * scale * zoom, cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
      if (Math.hypot(dx, dz) < size / 2 + 9 * pixel) warning(c, dx * cos - dz * sin, dx * sin + dz * cos, 6 * pixel, pixel);
    }
    const place = (p: Point): [number, number] => { const dx = (p.x - car.x) * scale * zoom, dz = (p.z - car.z) * scale * zoom, cos = Math.cos(car.yaw), sin = Math.sin(car.yaw); return [dx * cos - dz * sin, dx * sin + dz * cos]; };
    const { near, circle } = this.tiles;
    if (circle) {
      const [x, y] = place(circle), d = Math.hypot(x, y), rim = size / 2 - 10 * pixel;
      area(c, x, y, circle.radius * scale * zoom, pixel);
      if (d > rim + circle.radius * scale * zoom) tile(c, (x * rim) / d, (y * rim) / d, 5 * pixel, pixel, true); // that way
    }
    for (const t of near) tile(c, ...place(t), 7 * pixel, pixel);
    // north
    const nx = Math.sin(car.yaw), ny = -Math.cos(car.yaw), r = size / 2 - 10 * pixel;
    c.fillStyle = INK;
    c.font = `600 ${13 * pixel}px ${LETTERS}`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeStyle = LAND; c.lineWidth = 3 * pixel;
    c.strokeText('N', nx * r, ny * r); c.fillText('N', nx * r, ny * r);
    for (const goal of [...goals].sort((a, b) => Number(a.aimed) - Number(b.aimed))) {
      const dx = (goal.x - car.x) * scale * zoom, dz = (goal.z - car.z) * scale * zoom, cos = Math.cos(car.yaw), sin = Math.sin(car.yaw);
      let gx = dx * cos - dz * sin, gy = dx * sin + dz * cos;
      const d = Math.hypot(gx, gy), rim = size / 2 - 11 * pixel;
      if (d > rim) { gx *= rim / d; gy *= rim / d; }
      dot(c, gx, gy, (goal.number ? (goal.aimed ? 9 : 7) : d > rim ? 5.5 : 7) * pixel, goal.collect ? PICKUP : GOAL, pixel, goal.number);
    }
    arrow(c, 0, 0, 0, 8 * pixel, pixel);
  }

  /** The large map: north up, with the car, the goals and the names of the main streets. */
  large(canvas: HTMLCanvasElement, car: Point & { yaw: number }, goals: Goal[], route: [number, number][] = []) {
    const pixel = Math.min(2, devicePixelRatio), width = Math.round(canvas.clientWidth * pixel), height = Math.round(canvas.clientHeight * pixel);
    canvas.width = width; canvas.height = height;
    const { mine, near, circle } = this.tiles, r = goals.length ? 0 : circle?.radius ?? 0;
    const all = [car, ...goals, ...(r ? [{ x: circle!.x - r, z: circle!.z - r }, { x: circle!.x + r, z: circle!.z + r }] : []), ...route.map(([x, z]) => ({ x, z }))], xs = all.map((p) => p.x), zs = all.map((p) => p.z), [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const scale = Math.min(width / Math.max(1700, (east - west) * 1.45 + 300), height / Math.max(1000, (south - north) * 1.45 + 300));
    const x0 = (west + east) / 2 - width / 2 / scale, z0 = (north + south) / 2 - height / 2 / scale;
    const c = canvas.getContext('2d', { alpha: false })!;
    this.paint(c, x0, z0, width, height, scale, pixel);
    const at = (p: Point): [number, number] => [(p.x - x0) * scale, (p.z - z0) * scale];
    for (const w of this.works) warning(c, ...at(w), 6 * pixel, pixel);
    if (circle) area(c, ...at(circle), circle.radius * scale, pixel);
    for (const t of mine) tile(c, ...at(t), 5 * pixel, pixel);
    for (const t of near) tile(c, ...at(t), 7 * pixel, pixel);
    const [cx, cy] = at(car), taken: [number, number, number][] = [[cx, cy, 16 * pixel]], font = `600 ${17 * pixel}px ${LETTERS}`;
    for (const g of goals) taken.push([...at(g), 12 * pixel]);
    this.spots = goals.map((g) => { const [x, y] = at(g); return { x: x / pixel, y: y / pixel, number: g.number }; });
    c.font = font;
    // each label goes above its dot, or below it where another one is in the way
    const labels = goals.map((g) => {
      const [gx, gy] = at(g), half = c.measureText(g.label).width / 2 + 6 * pixel, x = Math.max(half, Math.min(width - half, gx));
      const dots = (y: number): [number, number, number][] => Array.from({ length: 9 }, (_, i) => [x + (i / 4 - 1) * half, y, 11 * pixel]);
      const free = (y: number) => y > 14 * pixel && y < height - 14 * pixel && dots(y).every(([u, v, r]) => taken.every(([p, q, s]) => (p === gx && q === gy) || Math.hypot(u - p, v - q) > r + s));
      const y = [gy - 24 * pixel, gy + 24 * pixel, gy - 44 * pixel, gy + 44 * pixel].find(free) ?? (gy < 40 * pixel ? gy + 24 * pixel : gy - 24 * pixel);
      taken.push(...dots(y));
      return { x, y };
    });
    const aimed = goals.find((g) => g.aimed);
    trace(c, route.map(([x, z]) => at({ x, z })), 5 * pixel, pixel);
    if (aimed && !route.length) {
      c.setLineDash([7 * pixel, 7 * pixel]);
      c.strokeStyle = aimed.collect ? PICKUP : GOAL; c.lineWidth = 2 * pixel;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(...at(aimed)); c.stroke();
      c.setLineDash([]);
    }
    this.names(c, x0, z0, width, height, scale, pixel, taken);
    arrow(c, cx, cy, -car.yaw, 10 * pixel, pixel);
    for (const [i, g] of goals.entries()) {
      const colour = g.collect ? PICKUP : GOAL, { x, y } = labels[i];
      dot(c, ...at(g), (g.number ? (g.aimed ? 12 : 9) : 8) * pixel, colour, pixel, g.number);
      c.font = font;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.strokeStyle = '#fff'; c.lineWidth = 5 * pixel; c.lineJoin = 'round';
      c.strokeText(g.label, x, y);
      c.fillStyle = colour;
      c.fillText(g.label, x, y);
    }
  }

  /** The whole city, with the quarters in the colour of the player's stars there. */
  quarters(canvas: HTMLCanvasElement, data: QuarterData, fame: Fame, name: (id: (typeof QUARTER_IDS)[number]) => string) {
    const pixel = Math.min(2, devicePixelRatio), width = Math.round(canvas.clientWidth * pixel), height = Math.round(canvas.clientHeight * pixel);
    if (!width) return;
    canvas.width = width; canvas.height = height;
    const l = this.limit.line, xs = l.filter((_, i) => i % 2 === 0), zs = l.filter((_, i) => i % 2), west = Math.min(...xs), east = Math.max(...xs), north = Math.min(...zs), south = Math.max(...zs);
    const scale = Math.min(width / (east - west), height / (south - north)), x0 = (west + east) / 2 - width / 2 / scale, z0 = (north + south) / 2 - height / 2 / scale;
    const c = canvas.getContext('2d', { alpha: false })!, areas = QUARTER_IDS.map((id) => {
      const path = new Path2D();
      for (const r of data[id].rings) { for (let i = 0; i < r.length; i += 2) path.lineTo((r[i] - x0) * scale, (r[i + 1] - z0) * scale); path.closePath(); path.moveTo(0, 0); }
      return { id, path, stars: starsIn(fame, id), x: (data[id].middle[0] - x0) * scale, y: (data[id].middle[1] - z0) * scale };
    });
    this.paint(c, x0, z0, width, height, scale, pixel, () => { for (const a of areas) { c.fillStyle = TINTS[a.stars]; c.fill(a.path, 'evenodd'); } });
    c.lineJoin = 'round';
    c.strokeStyle = INK; c.lineWidth = 1.8 * pixel;
    c.globalAlpha = 0.75;
    for (const a of areas) c.stroke(a.path);
    c.globalAlpha = 1;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `600 ${15 * pixel}px ${LETTERS}`;
    for (const a of areas) {
      c.strokeStyle = '#fff'; c.lineWidth = 4 * pixel;
      c.strokeText(name(a.id), a.x, a.y);
      c.fillStyle = INK;
      c.fillText(name(a.id), a.x, a.y);
      for (let i = 0; i < a.stars; i++) star(c, a.x + (i - (a.stars - 1) / 2) * 13 * pixel, a.y + 14 * pixel, 6.5 * pixel, pixel);
    }
  }

  /** The number of the package whose address is at a point of the large map, or 0. */
  spotAt(x: number, y: number) {
    const near = this.spots.map((s) => ({ ...s, d: Math.hypot(s.x - x, s.y - y) })).sort((a, b) => a.d - b.d)[0];
    return near && near.d < 32 ? near.number : 0;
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
    const size = 13 * pixel;
    c.font = `600 ${size}px ${LETTERS}`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (this.park && scale > 0.35 * pixel) {
      const { name, x, z, radius } = this.park, u = (x - x0) * scale, v = (z - z0) * scale, wide = c.measureText(name).width, y = v + (wide < radius * 1.3 * scale ? 0 : radius * scale + size);
      const free = taken.every(([p, q]) => Math.hypot(p - u, q - v) > radius * scale); // neither the car nor a package's address is there
      if (free && u > wide / 2 && u < width - wide / 2 && y > size && y < height - size) {
        c.strokeStyle = 'rgb(255 250 240 / .9)'; c.lineWidth = 3 * pixel; c.lineJoin = 'round'; c.strokeText(name, u, y);
        c.fillStyle = INK; c.fillText(name, u, y);
        for (let k = 0; k <= 6; k++) taken.push([u + (k / 6 - 0.5) * wide, y, size * 0.8]);
      }
    }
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

/** The route of the GPS. */
function trace(c: CanvasRenderingContext2D, line: [number, number][], width: number, pixel: number) {
  if (line.length < 2) return;
  c.beginPath();
  for (const [x, y] of line) c.lineTo(x, y);
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#fff'; c.lineWidth = width + 2.5 * pixel; c.stroke();
  c.strokeStyle = ROUTE; c.lineWidth = width; c.stroke();
}

function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, pixel: number, number = 0) {
  c.beginPath(); c.arc(x, y, r, 0, 7);
  c.fillStyle = colour; c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 2 * pixel; c.stroke();
  if (!number) return;
  c.fillStyle = '#fff';
  c.font = `600 ${Math.round(r * 1.55)}px ${LETTERS}`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(String(number), x, y + r * 0.06);
}

/** A lost tile. far: only the direction to one. */
function tile(c: CanvasRenderingContext2D, x: number, y: number, r: number, pixel: number, far = false) {
  c.save();
  c.translate(x, y);
  if (far) c.rotate(Math.PI / 4);
  c.lineJoin = 'round';
  c.strokeStyle = '#fff'; c.lineWidth = 3.4 * pixel; c.strokeRect(-r, -r, 2 * r, 2 * r);
  c.fillStyle = TILE; c.fillRect(-r, -r, 2 * r, 2 * r);
  if (!far) {
    c.fillStyle = '#fbf9f2'; c.beginPath(); c.moveTo(0, -r * 0.8); c.lineTo(r * 0.8, 0); c.lineTo(0, r * 0.8); c.lineTo(-r * 0.8, 0); c.closePath(); c.fill();
    c.fillStyle = '#f2b632'; c.beginPath(); c.arc(0, 0, r * 0.32, 0, 7); c.fill();
  }
  c.restore();
}

/** The part of the city where a tile hangs. */
function area(c: CanvasRenderingContext2D, x: number, y: number, r: number, pixel: number) {
  c.beginPath(); c.arc(x, y, r, 0, 7);
  c.globalAlpha = 0.2; c.fillStyle = TILE; c.fill();
  c.globalAlpha = 1; c.strokeStyle = TILE; c.lineWidth = 2 * pixel; c.setLineDash([6 * pixel, 5 * pixel]); c.stroke(); c.setLineDash([]);
}

/** The sign for roadworks. */
function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, pixel: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, k = i % 2 ? r * 0.45 : r; c.lineTo(x + k * Math.sin(a), y - k * Math.cos(a)); }
  c.closePath();
  c.lineWidth = 2.4 * pixel; c.strokeStyle = INK; c.stroke();
  c.fillStyle = '#ffd34d'; c.fill();
}
function warning(c: CanvasRenderingContext2D, x: number, y: number, r: number, pixel: number) {
  c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y + r * 0.8); c.lineTo(x - r, y + r * 0.8); c.closePath();
  c.lineJoin = 'round';
  c.strokeStyle = BARRIER; c.lineWidth = 3.4 * pixel; c.stroke();
  c.fillStyle = '#f6c53c'; c.fill();
  c.fillStyle = INK; c.fillRect(x - 0.8 * pixel, y - 2.6 * pixel, 1.6 * pixel, 3.8 * pixel); c.fillRect(x - 0.8 * pixel, y + 2.2 * pixel, 1.6 * pixel, 1.6 * pixel);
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
