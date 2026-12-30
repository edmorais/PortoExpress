// Loads the exported city for the tests.
import { readFileSync } from 'node:fs';
import { parseTile, type Manifest } from '../src/city/tileFormat.ts';
import { WallMap } from '../src/city/walls.ts';
import { Crossings } from '../src/city/crossings.ts';
import { Ground } from '../src/city/ground.ts';
import { LampPosts } from '../src/city/lampPosts.ts';
import { Limit } from '../src/city/limit.ts';
import { Roads, Water } from '../src/city/roads.ts';
import { Terrain } from '../src/city/terrain.ts';
import { Tracks } from '../src/city/tracks.ts';
import { Bustle } from '../src/people/bustle.ts';
import { Zones } from '../src/people/zones.ts';

const read = (name: string) => {
  const b = readFileSync(new URL(`../public/city/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
export const manifest: Manifest = JSON.parse(Buffer.from(read('manifest.json')).toString());
export const water = new Water(read('water.bin'), manifest);
export const terrain = new Terrain(read('terrain.bin'), read('distant.bin'), manifest, water);
/** Where trams run. */
export const tracks = new Tracks(JSON.parse(Buffer.from(read('tracks.json')).toString()));
/** Where buses stop: see Lanes.addStops. */
export const busStops: number[] = JSON.parse(Buffer.from(read('buses.json')).toString()).stops;
/** Pedestrian crossings with stripes. */
export const crossings = new Crossings(JSON.parse(Buffer.from(read('crossings.json')).toString()));
export const roads = new Roads(read('roads.bin'), manifest.classes, terrain, water, tracks);
/** Pedestrian streets, squares and paths. */
export const zones = new Zones(read('walks.bin'), terrain);
/** How busy the parts of the city are. A function, because tools/busy.ts makes the file with the help of this one. */
export const bustle = () => new Bustle(read('bustle.bin'));
/** The player stops at this line: roads outside are only scenery. */
export const limit = new Limit(manifest);
export const walls = new WallMap(manifest.tileSize);
/** What the car drives on. */
export const ground = new Ground(manifest.tileSize, terrain, water, roads);
export const tiles = manifest.tiles.map(([ix, iz]) => [ix, iz, parseTile(read(`${ix}_${iz}.bin`), manifest.tileSize)] as const);
for (const [ix, iz, tile] of tiles) { walls.add(`${ix}_${iz}`, tile); ground.add(`${ix}_${iz}`, tile); }

/** Whether a place is inside a landmark, for example in the courtyard of the market, where no car can get. */
export const inLandmark = (x: number, z: number, name = '') => manifest.landmarks.some((l) => {
  const o = l.outline;
  let inside = false;
  for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) {
    if ((!name || l.name === name) && o[i + 1] > z !== o[j + 1] > z && x < ((o[j] - o[i]) * (z - o[i + 1])) / (o[j + 1] - o[i + 1]) + o[i]) inside = !inside;
  }
  return inside;
});

/** Street lamps. The car runs into their posts. For these tests they never give way: see breaking.test.ts for those that do. */
export const lamps = new LampPosts(roads, terrain, walls, manifest.classes);
walls.posts = (x, z, reach, visit) => lamps.near(x, z, reach, (px, pz, bottom, top) => visit(px, pz, bottom, top));

export const { nodes, edges, kinds } = roads;
const count = kinds.length;
export const point = (n: number) => [nodes[n * 3], nodes[n * 3 + 1]] as [number, number];
export const links = new Map<number, number[]>();
for (let e = 0; e < count; e++) for (const n of [edges[e * 2], edges[e * 2 + 1]]) links.set(n, [...(links.get(n) ?? []), e]);

/** Leaves room at the ends of a route that stops at a barrier. */
export function clear(path: [number, number][]) {
  const near = ([x, z]: [number, number]) => limit.distance(x, z) < 7;
  while (path.length > 3 && near(path[0])) path.shift();
  while (path.length > 3 && near(path[path.length - 1])) path.pop();
  return path;
}

/** Follows the straightest road from an edge, in one direction. */
export function follow(e: number, from: number, length: number) {
  const path: [number, number][] = [];
  let edge = e, a = from, b = edges[e * 2] === from ? edges[e * 2 + 1] : edges[e * 2], done = 0;
  while (done < length) {
    path.push(point(b));
    const [ax, az] = point(a), [bx, bz] = point(b), d = Math.hypot(bx - ax, bz - az);
    done += d;
    let best = 0.6, next = -1, to = -1;
    for (const f of links.get(b)!) {
      if (f === edge) continue;
      const c = edges[f * 2] === b ? edges[f * 2 + 1] : edges[f * 2], [cx, cz] = point(c);
      const dot = ((bx - ax) * (cx - bx) + (bz - az) * (cz - bz)) / d / Math.hypot(cx - bx, cz - bz) + (kinds[f] === kinds[edge] ? 0.05 : 0);
      if (dot > best) { best = dot; next = f; to = c; }
    }
    if (next < 0) break;
    edge = next; a = b; b = to;
  }
  return path;
}
