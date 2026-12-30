/**
 * Finds open lots: bare land beside a street of houses, with neither a building nor a wall between it and the pavement.
 * OpenStreetMap has few garden walls, so without this many streets have gaps like missing teeth.
 */
import { readFileSync } from 'node:fs';
import { offRoads } from './drops.ts';
import { UNIT } from '../src/city/tileFormat.ts';
import { limit, manifest, roads, terrain, tiles, walls, water } from '../tests/city.ts';

/** points: where the new wall goes, as x and z. out: away from the street. depth: metres of open land behind it. */
export interface Lot { points: [number, number][]; out: [number, number]; depth: number; street: number }

/** Streets around the centre are walled everywhere: this far from Avenida dos Aliados. Further out only where at least this share of the street has houses. */
const CENTRE = [2122, 1568], NEAR = 2700, HOUSES = 0.35;
/** Land is open if nothing stands on this many metres. Houses closer than CLOSED make a street front. */
const OPEN = 5, CLOSED = 3.5, FAR = 40, ALONG = 60;
/** A wall reaches up to the next house if it is this close. One that ends in the open at one side, or at both, is only worth it from these lengths. */
const REACH = 4, SHORTEST = [1.5, 5, 9];
/** The Silo Auto stands open to the street: no wall between it and a street that is no further away than this. */
const SILO = 25;
/** The view of the river stays open: no wall if there is water within this many metres. */
const VIEW = [6, 12, 18, 25];

const { tileSize } = manifest, painted = new Map<string, Uint8Array>();
for (const [ix, iz, { ground: { position: p, index } }] of tiles) { // which square metres have a colour: grass, squares, paths, roads and water
  const m = new Uint8Array(tileSize * tileSize);
  for (let i = 0; i < index.length; i += 3) {
    const c = [0, 1, 2].map((k) => [p[index[i + k] * 4] * UNIT + tileSize / 2 - 0.5, p[index[i + k] * 4 + 2] * UNIT + tileSize / 2 - 0.5]), zs = c.map((q) => q[1]);
    for (let z = Math.max(0, Math.ceil(Math.min(...zs))); z <= Math.min(tileSize - 1, Math.max(...zs)); z++) {
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < 3; k++) {
        const [ax, az] = c[k], [bx, bz] = c[(k + 1) % 3];
        if (Math.min(az, bz) > z || Math.max(az, bz) < z) continue;
        for (const x of az === bz ? [ax, bx] : [ax + ((bx - ax) * (z - az)) / (bz - az)]) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
      }
      if (hi >= lo) m.fill(1, z * tileSize + Math.max(0, Math.ceil(lo)), z * tileSize + Math.min(tileSize - 1, Math.floor(hi)) + 1);
    }
  }
  painted.set(`${ix}_${iz}`, m);
}
/** Whether the ground at a place has no colour of its own. */
export function bare(x: number, z: number) {
  const ix = Math.floor(x / tileSize), iz = Math.floor(z / tileSize), m = painted.get(`${ix}_${iz}`);
  return !!m && !m[Math.floor(z - iz * tileSize) * tileSize + Math.floor(x - ix * tileSize)];
}

const names: { edges: number[] } = JSON.parse(readFileSync(new URL('../public/city/streets.json', import.meta.url), 'utf8')), street = new Int32Array(roads.kinds.length);
for (let i = 0, at = 0; i < names.edges.length; i += 2) street.fill(names.edges[i], at, at += names.edges[i + 1]);

/** Whether somebody at a place who looks this way sees the car park on the other side of the pavement. */
const parking = (x: number, z: number, nx: number, nz: number) => { const p = manifest.carPark; return !!p && Math.hypot(p.x - x, p.z - z) < p.radius + SILO && (p.x - x) * nx + (p.z - z) * nz > 0; };

/** One side of a street, metre by metre. sort: 1 has a house or a wall, 2 is open land, 3 is something else. */
interface Spot { x: number; z: number; nx: number; nz: number; px: number; pz: number; sort: number; hit: number; edge: number }

/** The lots along every n-th street. */
export function lots(part: number, parts: number): Lot[] {
  const sides: Spot[][] = [], near = new Map<string, Spot[]>(), key = (x: number, z: number) => `${Math.floor(x / 30)}_${Math.floor(z / 30)}`, n = roads.nodes;
  for (let e = 0; e < roads.kinds.length; e++) {
    const kind = manifest.classes[roads.kinds[e]], a = roads.edges[e * 2], b = roads.edges[e * 2 + 1];
    if (Math.abs(street[e]) % parts !== part || ['service', 'trunk', 'motorway'].includes(kind) || roads.covered[e] || Math.max(Math.abs(n[a * 3 + 2]), Math.abs(n[b * 3 + 2])) > 0.3) continue;
    const long = Math.hypot(n[b * 3] - n[a * 3], n[b * 3 + 1] - n[a * 3 + 1]), dx = (n[b * 3] - n[a * 3]) / long, dz = (n[b * 3 + 1] - n[a * 3 + 1]) / long, half = roads.half[e] / 10, full = roads.full[e] / 10, off = Math.max(full + 0.35, half + 1);
    if (long < 0.5) continue;
    for (const s of [-1, 1]) {
      const side: Spot[] = [], nx = -dz * s, nz = dx * s, count = Math.max(1, Math.round(long));
      for (let k = 0; k <= count; k++) {
        const x = n[a * 3] + (dx * long * k) / count, z = n[a * 3 + 1] + (dz * long * k) / count, px = x + nx * off, pz = z + nz * off, y = terrain.at(x, z), from = full * 0.85, reach = off + FAR - from;
        const hit = from - off + reach * walls.firstHit(x + nx * from, z + nz * from, x + nx * (from + reach), z + nz * (from + reach), y + 0.9);
        const open = hit > OPEN && [0.6, 1.6, 3.2].every((d) => bare(px + nx * d, pz + nz * d) && !water.at(px + nx * d, pz + nz * d)) && !VIEW.some((d) => water.at(px + nx * d, pz + nz * d)) && offRoads(px, pz, e) && Math.abs(terrain.at(px, pz) - y) < 1.5;
        const spot = { x, z, nx, nz, px, pz, hit, edge: e, sort: !limit.inside(x, z) || parking(x, z, nx, nz) ? 3 : hit < CLOSED ? 1 : open ? 2 : 3 };
        side.push(spot);
        const c = key(x, z);
        if (!near.has(c)) near.set(c, []);
        near.get(c)!.push(spot);
      }
      sides.push(side);
    }
  }
  /** How much of a street front has houses around here. */
  const front = (p: Spot) => {
    let houses = 0, all = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const q of near.get(key(p.x + i * 30, p.z + j * 30)) ?? []) {
      if (street[q.edge] !== street[p.edge] || q.nx * p.nx + q.nz * p.nz < 0.7 || Math.hypot(q.x - p.x, q.z - p.z) > ALONG) continue;
      all++;
      if (q.sort === 1) houses++;
    }
    return houses / all;
  };
  const runs: Spot[][] = [];
  for (const side of sides) {
    let run: Spot[] = [];
    for (const p of [...side, null]) {
      if (p?.sort === 2 && (Math.hypot(p.x - CENTRE[0], p.z - CENTRE[1]) < NEAR || front(p) >= HOUSES)) run.push(p);
      else { if (run.length > 1) runs.push(run); run = []; }
    }
  }
  // stretches that carry on beside the next piece of the same street
  for (let i = 0; i < runs.length; i++) for (let again = true; again;) {
    again = false;
    for (let j = i + 1; j < runs.length && !again; j++) for (const [a, b] of [[runs[i], runs[j]], [runs[j], runs[i]], [runs[i], [...runs[j]].reverse()], [[...runs[i]].reverse(), runs[j]]]) {
      const p = a[a.length - 1], q = b[0];
      if (street[p.edge] !== street[q.edge] || Math.abs(p.px - q.px) > 2.2 || Math.abs(p.pz - q.pz) > 2.2 || p.nx * q.nx + p.nz * q.nz < 0.5) continue;
      runs[i] = [...a.slice(0, a.length > 2 ? -1 : undefined), ...b.slice(b.length > 2 ? 1 : 0)]; runs.splice(j, 1); again = true;
      break;
    }
  }
  return runs.flatMap((run) => {
    const points = run.map((p) => [p.px, p.pz] as [number, number]), deep = run.map((p) => p.hit).sort((a, b) => a - b), mid = run[run.length >> 1];
    // up to the houses on both sides
    let loose = 2;
    for (const [end, put] of [[points[0], 'unshift'], [points[points.length - 1], 'push']] as const) {
      const y = terrain.at(...end);
      let best = REACH, to: [number, number] | null = null;
      walls.near(end[0], end[1], REACH, (x0, z0, x1, z1, bottom, top) => {
        if (bottom > y + 1 || top < y + 1) return;
        const ex = x1 - x0, ez = z1 - z0, t = Math.max(0, Math.min(1, ((end[0] - x0) * ex + (end[1] - z0) * ez) / (ex * ex + ez * ez || 1))), x = x0 + ex * t, z = z0 + ez * t, d = Math.hypot(x - end[0], z - end[1]);
        if (d < best) { best = d; to = [x, z]; }
      });
      if (best < 0.3) loose--;
      else if (to && [0.5, 1].every((t) => offRoads(end[0] + (to![0] - end[0]) * t, end[1] + (to![1] - end[1]) * t, -1, 0.1))) { points[put](to); loose--; }
    }
    if (points.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0) < SHORTEST[loose]) return [];
    return [{ points, out: [mid.nx, mid.nz], depth: deep[deep.length >> 1], street: street[mid.edge] }];
  });
}
