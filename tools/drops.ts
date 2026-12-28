/**
 * Finds the edges where a car can drop off something it can drive on: quays, raised roads, and the ground beside a cutting.
 * It asks the same questions as the car in the game, about the finished map, so nothing that is drawn can be missed.
 */
import { LEVEL } from '../src/city/ground.ts';
import { UNIT, WATER, isLandmark, isMarking } from '../src/city/tileFormat.ts';
import { ground, limit, manifest, roads, terrain, tiles, walls, water } from '../tests/city.ts';

/** A colour in a tile, which is as the graphics card counts it, the way web pages write it. */
const hex = (color: Uint8Array, at: number) => '#' + [0, 1, 2].map((k) => { const v = color[at + k] / 255; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0'); }).join('');

/**
 * a and b: the ends of the edge as x, y, z. out: which way is down, x and z.
 * crack: it is only a gap, and the same surface goes on after this many metres. colour: of the surface, if it is not the ground.
 */
export interface Drop { a: number[]; b: number[]; out: [number, number]; low: number; wet: boolean; onGround: boolean; road: number; away: number; crack: number; colour: string }

/** A car climbs 50 cm, so it cannot come back from more. */
export const DEEP = 0.5;
/** How far from a road, in metres. Half the width of the smallest car, with a little room. */
const REACH = 25, WIDE = 0.6, BLOCK = 12;
/** Gaps this wide are cracks between two pieces of the map. */
const WIDTHS = [0.3, 0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.7, 1.9, 2.1];
const key = (x: number, z: number) => `${Math.floor(x / BLOCK)}_${Math.floor(z / BLOCK)}`;

/** Places on roads: x, z, height, edge. The height is that of the road as it is drawn, once someone has asked for it. */
const places = new Map<string, number[][]>();
for (let e = 0; e < roads.kinds.length; e++) {
  if (roads.covered[e]) continue;
  const [a, b] = [roads.edges[e * 2], roads.edges[e * 2 + 1]], n = roads.nodes, dx = n[b * 3] - n[a * 3], dz = n[b * 3 + 1] - n[a * 3 + 1], steps = Math.max(1, Math.round(Math.hypot(dx, dz) / 3));
  for (let k = 0; k <= steps; k++) {
    const t = k / steps, x = n[a * 3] + dx * t, z = n[a * 3 + 1] + dz * t, c = key(x, z);
    if (!limit.inside(x, z)) continue;
    if (!places.has(c)) places.set(c, []);
    places.get(c)!.push([x, z, roads.y[a] + (roads.y[b] - roads.y[a]) * t, e]);
  }
}

/** Whether a car can drive from here to a place on a road, in a straight line. */
function drivable(x: number, z: number, h: number, place: number[]) {
  if (place.length < 5) { const y = ground.surface(place[0], place[1], place[2] + 0.6); place.push(Math.abs(y - place[2]) < 1.5 ? y : place[2]); }
  const [px, pz,,, y] = place;
  const far = Math.hypot(px - x, pz - z), n = Math.max(1, Math.ceil(far / 0.5)), dx = (px - x) / n, dz = (pz - z) / n, ox = far ? (-(pz - z) / far) * WIDE : 0, oz = far ? ((px - x) / far) * WIDE : 0;
  for (let k = 0; k < n; k++) {
    const ax = x + dx * k, az = z + dz * k;
    for (const s of [0, 1, -1]) if (walls.firstHit(ax + ox * s, az + oz * s, ax + dx + ox * s, az + dz + oz * s, h + 0.55) < 1) return false;
    const g = ground.surface(ax + dx, az + dz, h + 0.5);
    if (g < h - 0.5) return false;
    h = g;
  }
  return Math.abs(h - y) < 0.6;
}

/** The nearest place on a road from which a car can get here. */
function from(x: number, z: number, h: number) {
  const near: { place: number[]; d: number }[] = [], r = Math.ceil(REACH / BLOCK);
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const place of places.get(key(x + i * BLOCK, z + j * BLOCK)) ?? []) {
    const d = Math.hypot(place[0] - x, place[1] - z);
    if (d < REACH && Math.abs(place[2] - h) < 6) near.push({ place, d });
  }
  near.sort((a, b) => a.d - b.d);
  const step = Math.max(1, Math.floor(near.length / 14)); // the nearest ones, and some of the others
  for (let i = 0; i < near.length; i += i < 6 ? 1 : step) if (drivable(x, z, h, near[i].place)) return near[i];
  return null;
}

/** Whether a place lies on an edge, seen from above. */
function beside({ a, b }: Drop, x: number, z: number) {
  const dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t) < 0.12;
}

/** Whether a place is clear of every road but one, and of the tram tracks. */
export const offRoads = (x: number, z: number, own = -1, room = 0.35) => (roads.tracks?.distance(x, z) ?? 99) > 1.4 + room && roads.within(x - 12, z - 12, x + 12, z + 12).every((e) => {
  if (e === own || roads.covered[e]) return true;
  const n = roads.nodes, a = roads.edges[e * 2] * 3, b = roads.edges[e * 2 + 1] * 3, ux = n[b] - n[a], uz = n[b + 1] - n[a + 1], t = Math.max(0, Math.min(1, ((x - n[a]) * ux + (z - n[a + 1]) * uz) / (ux * ux + uz * uz || 1)));
  return Math.hypot(x - n[a] - ux * t, z - n[a + 1] - uz * t) > Math.max(roads.full[e] / 10 + room, roads.half[e] / 10 + 0.9);
});

/** A bank beside a road is too steep if it goes down this much in one metre, and at least this much in all. */
const STEEP = 0.9, DOWN = 1.5, BANK = 12;

/** The edge of every n-th road where the land beside it falls away steeply. */
export function banks(part: number, parts: number): Drop[] {
  const found: Drop[] = [], n = roads.nodes;
  for (let e = part; e < roads.kinds.length; e += parts) {
    const a = roads.edges[e * 2], b = roads.edges[e * 2 + 1], long = Math.hypot(n[b * 3] - n[a * 3], n[b * 3 + 1] - n[a * 3 + 1]);
    if (long < 0.5 || roads.covered[e]) continue;
    const dx = (n[b * 3] - n[a * 3]) / long, dz = (n[b * 3 + 1] - n[a * 3 + 1]) / long, half = roads.half[e] / 10, off = Math.max(roads.full[e] / 10 + 0.35, half + 1), count = Math.max(1, Math.round(long / 2));
    for (const s of [-1, 1]) for (let k = 0; k < count; k++) {
      const nx = -dz * s, nz = dx * s, at = (t: number, d: number) => [n[a * 3] + dx * long * t + nx * d, n[a * 3 + 1] + dz * long * t + nz * d], [x, z] = at((k + 0.5) / count, 0), y = roads.y[a] + ((roads.y[b] - roads.y[a]) * (k + 0.5)) / count;
      if (!limit.inside(x, z)) continue;
      const heights: number[] = [];
      let h = ground.surface(x, z, y + 0.6), steep = false;
      if (Math.abs(h - y) > 1.2) continue;
      for (let d = 0.25; d < off + BANK; d += 0.25) {
        if (walls.firstHit(x + nx * (d - 0.25), z + nz * (d - 0.25), x + nx * d, z + nz * d, h + 0.5) < 1) break;
        h = ground.surface(x + nx * d, z + nz * d, h + 0.5);
        if (heights.length > 3 && heights[heights.length - 4] - h > STEEP && d > off) steep = true;
        if (steep && heights[0] - h > DOWN) break;
        heights.push(h);
      }
      const ends = [k / count, (k + 1) / count].map((t) => at(t, off)).map(([px, pz]) => [px, terrain.at(px, pz), pz]);
      if (!steep || heights[0] - h <= DOWN || !ends.every((p) => offRoads(p[0], p[2], e, 0.1) && Math.abs(p[1] - y) < 1.5)) continue;
      found.push({ a: ends[0], b: ends[1], out: [nx, nz], low: Math.min(ends[0][1], ends[1][1]) - 0.4, wet: false, onGround: true, road: e, away: off, crack: 0, colour: '' });
    }
  }
  return found;
}

/** The drops in every n-th tile. */
export function drops(part: number, parts: number): Drop[] {
  const found: Drop[] = [], half = manifest.tileSize / 2;
  for (const [ix, iz, tile] of tiles.filter((_, i) => i % parts === part)) {
    const ox = ix * manifest.tileSize + half, oz = iz * manifest.tileSize + half, sides = new Map<string, number[] | null>();
    const take = (q: Int16Array, a: number, b: number, c: number, from: number) => {
      const ux = q[b] - q[a], uy = q[b + 1] - q[a + 1], uz = q[b + 2] - q[a + 2], vx = q[c] - q[a], vy = q[c + 1] - q[a + 1], vz = q[c + 2] - q[a + 2];
      const ny = uz * vx - ux * vz;
      if (Math.abs(ny) < 4 || Math.abs(ny) < LEVEL * Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx)) return;
      for (const [i, j, k] of [[a, b, c], [b, c, a], [c, a, b]]) {
        const p = `${q[i]},${q[i + 1]},${q[i + 2]}`, r = `${q[j]},${q[j + 1]},${q[j + 2]}`, id = p < r ? `${p}|${r}` : `${r}|${p}`;
        sides.set(id, sides.has(id) ? null : [q[i], q[i + 1], q[i + 2], q[j], q[j + 1], q[j + 2], q[k], q[k + 2], from]);
      }
    };
    const { position, color, index } = tile.structures;
    for (let i = 0; i < index.length; i += 3) if (!isMarking(color[index[i] * 4 + 3]) && !isLandmark(color[index[i] * 4 + 3])) take(position, index[i] * 4, index[i + 1] * 4, index[i + 2] * 4, index[i] * 4);
    for (let i = 0; i < tile.rim.length; i += 12) take(tile.rim, i, i + 4, i + 8, -1);

    const mine: Drop[] = [];
    for (const s of sides.values()) {
      if (!s) continue; // it carries on in the next triangle
      const a = [ox + s[0] * UNIT, s[1] * UNIT, oz + s[2] * UNIT], b = [ox + s[3] * UNIT, s[4] * UNIT, oz + s[5] * UNIT], long = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (long < 0.1) continue;
      let nx = -(b[2] - a[2]) / long, nz = (b[0] - a[0]) / long;
      if ((ox + s[6] * UNIT - a[0]) * nx + (oz + s[7] * UNIT - a[2]) * nz > 0) { nx = -nx; nz = -nz; }
      const n = Math.max(1, Math.round(long / 2)), at = (t: number) => a.map((v, k) => v + (b[k] - v) * t);
      for (let k = 0; k < n; k++) {
        const [x, y, z] = at((k + 0.5) / n), look = (d: number) => ground.drawn(x + nx * d, z + nz * d, y + 0.5);
        // the edge of the water is only known to a few metres, so there it counts what is drawn
        const wet = [0.7, 1.2, 1.7, 2.2, 2.7, 3.2].some((d) => water.at(x + nx * d, z + nz * d)) && [0.3, 0.7, 1.1].every((d) => look(d) < y - DEEP);
        const low = wet ? [WATER] : [0.3, 0.7, 1.1].map((d) => ground.surface(x + nx * d, z + nz * d, y + 0.5));
        const crack = look(0.15) < y - DEEP && WIDTHS.find((d) => Math.abs(look(d) - y) < DEEP) || 0;
        if ((!crack && Math.max(...low) > y - DEEP) || !limit.inside(x, z)) continue;
        if (Math.abs(ground.surface(x - nx * 0.2, z - nz * 0.2, y + 2) - y) > 0.3) continue; // the underside of a road
        if (look(-0.45) < y - DEEP || look(-0.8) < y - DEEP) continue; // too narrow to drive on: the top of a wall or a railing
        if (walls.firstHit(x - nx * 0.6, z - nz * 0.6, x + nx, z + nz, y + 0.5) < 1) continue; // there is a barrier
        if (s[8] < 0 && mine.some((d) => beside(d, x, z) && d.out[0] * nx + d.out[1] * nz > 0.9)) continue; // the edge of the quay itself is already there
        const road = from(x - nx * 0.5, z - nz * 0.5, y);
        if (road && (roads.tracks?.distance(x, z, y) ?? 99) > 1.65) mine.push({ a: at(k / n), b: at((k + 1) / n), out: [nx, nz], low: Math.max(...low), wet, onGround: s[8] < 0, road: road.place[3], away: road.d, crack, colour: s[8] < 0 ? '' : hex(color, s[8]) });
      }
    }
    found.push(...mine);
  }
  return found;
}
