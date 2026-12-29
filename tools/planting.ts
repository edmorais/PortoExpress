/**
 * Plants trees on the finished map. finish-map.ts runs this last. On its own: node tools/planting.ts
 *  - Every tree on public land in Porto, from the inventory of the city (data/porto-trees.json, see fetch-trees.mjs), with its
 *    own species and age. Streets without trees there have none in the game either. Streets of the game are a little wider or
 *    further to the side than the real ones, so a tree may move a few metres, to the next free place on the pavement.
 *  - In Gaia and Matosinhos, the trees that OpenStreetMap knows (greenery.py).
 *  - Groups on lawns and in woods that nobody has counted, with clearings between them, and some trees and bushes on bare land
 *    behind the houses, away from the streets.
 *  - Gardens and parks where nobody has counted any, and that would be nearly empty, get some more.
 *  - Every tree of the map gets a form of its own (treeForms.ts), no wider than the place it stands in.
 * The same map always gets the same trees.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { linear, replant } from './tile-parts.ts';
import { UNIT, type MeshData } from '../src/city/tileFormat.ts';
import { BUSH, CYPRESS, FORMS, PINE, POST, PRUNED, ROUND, encode, fitting, shapeOf } from '../src/city/treeForms.ts';
import { ground, inLandmark, lamps, limit, manifest, roads, terrain, tiles, walls, water } from '../tests/city.ts';

if ((manifest as { planted?: boolean }).planted) { console.log('This map has its trees already. npm run map makes a new one.'); process.exit(); }
const { tileSize, classes } = manifest, { nodes, edges, kinds } = roads;

/** Metres: from the kerb to the middle of a trunk, from the houses for people to pass, and how far from a house a tree is worth it. */
const KERB = 0.6, PASS = 0.95, HOUSE = 1.5;
/** How far leaves may reach over the asphalt: the camera follows the car along the middle of the lane, and should not be in them. */
const OVER = 1;
/** A counted tree this close to the asphalt is one of the street. It may move so far to a free place, and keeps so far from lamp posts and from other trees, in streets and in parks. */
const STREET = 5, MOVE = 5, LAMP = 1.7, NEXT = 2.5, NEXT_IN_PARK = 1.3;
/** Where two counted trees stand this close, everything that grows there has been counted. */
const COUNTED = 20;
/** Trees that nobody has counted stay so far from streets, unless a wall or a fence is between them. */
const AWAY = 7;
/** Trees leave so much room to roads on lawns, and to motorways everywhere. */
const LAWN_ROAD = 1.8, FAST_ROAD = 4;
/** Nothing is planted further than this outside the line where the player has to stop. */
const OUTSIDE = 260;
const COAST = -3600;

/** The same number between 0 and 1 for the same place, or the same name, every time. */
const chance = (x: number, z: number, n = 0) => { const v = Math.sin(Math.round(x * 10) * 12.9898 + Math.round(z * 10) * 78.233 + n * 37.719) * 43758.5453; return v - Math.floor(v); };
/** A number between 0 and 1 that changes slowly from place to place. */
function drift(x: number, z: number, wide: number, n: number) {
  const u = x / wide, v = z / wide, i = Math.floor(u), j = Math.floor(v), s = (t: number) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j), at = (p: number, q: number) => chance(p, q, n);
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}
const pick = <T>(list: readonly T[], at: number) => list[Math.min(list.length - 1, Math.floor(at * list.length))];
const formNo = (kind: number, name: string) => { const i = FORMS[kind].findIndex((f) => f.name === name); if (i < 0) throw new Error(name); return i; };

// ---------------------------------------------------------------- what the ground is, metre by metre
const BARE = 0, LAWN = 1, WOOD = 2, TAKEN = 3, HOUSES = 4;
const colour = (hex: string) => linear(hex).join();
/** Colours from tools/export_map.py and greenery.py. */
const SORTS = new Map<string, number>([...['#7f9a4f', '#83a04f', '#86a052', '#8ea05a', '#7fa650', '#869a58'].map((c) => [colour(c), LAWN] as const), ...['#5f7f45', '#66824a'].map((c) => [colour(c), WOOD] as const)]);
const cover = new Map<string, Uint8Array>();
/** Marks the square metres under the triangles of a tile, the last ones first, because the top layer of the ground is stored first. */
function mark(m: Uint8Array, { position: p, index }: Pick<MeshData, 'position' | 'index'>, sort: (corner: number) => number) {
  const half = tileSize / 2 - 0.5;
  for (let i = index.length - 3; i >= 0; i -= 3) {
    const c = [0, 1, 2].map((k) => [p[index[i + k] * 4] * UNIT + half, p[index[i + k] * 4 + 2] * UNIT + half]), v = sort(index[i]);
    if (v < 0) continue;
    const zs = c.map((q) => q[1]);
    for (let z = Math.max(0, Math.ceil(Math.min(...zs))); z <= Math.min(tileSize - 1, Math.max(...zs)); z++) {
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < 3; k++) {
        const [ax, az] = c[k], [bx, bz] = c[(k + 1) % 3];
        if (Math.min(az, bz) > z || Math.max(az, bz) < z) continue;
        for (const x of az === bz ? [ax, bx] : [ax + ((bx - ax) * (z - az)) / (bz - az)]) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
      }
      if (hi >= lo && hi >= 0 && lo < tileSize) m.fill(v, z * tileSize + Math.max(0, Math.ceil(lo)), z * tileSize + Math.min(tileSize - 1, Math.floor(hi)) + 1);
    }
  }
}
for (const [ix, iz, t] of tiles) {
  const m = new Uint8Array(tileSize * tileSize), c = t.ground.color;
  mark(m, t.ground, (i) => SORTS.get(`${c[i * 4]},${c[i * 4 + 1]},${c[i * 4 + 2]}`) ?? TAKEN);
  mark(m, t.structures, () => TAKEN);
  // not what lies below the ground, such as garages
  const { position: p, index } = t.buildings, seen: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const c = [0, 1, 2].map((k) => index[i + k] * 4);
    if (c.some((q) => p[q + 1] * UNIT > terrain.at((ix + 0.5) * tileSize + p[q] * UNIT, (iz + 0.5) * tileSize + p[q + 2] * UNIT) + 0.3)) seen.push(index[i], index[i + 1], index[i + 2]);
  }
  mark(m, { position: p, index: Uint32Array.from(seen) }, () => HOUSES);
  cover.set(`${ix}_${iz}`, m);
}
function sortAt(x: number, z: number) {
  const ix = Math.floor(x / tileSize), iz = Math.floor(z / tileSize), m = cover.get(`${ix}_${iz}`);
  return m ? m[Math.floor(z - iz * tileSize) * tileSize + Math.floor(x - ix * tileSize)] : TAKEN;
}

// ---------------------------------------------------------------- the trees
interface Tree { x: number; z: number; y: number; code: number }
const planted: Tree[] = [], spots = new Map<number, Tree[]>(), SPOT = 8, spotAt = (i: number, j: number) => i * 65536 + j;
function add(t: Tree) { planted.push(t); const k = spotAt(Math.floor(t.x / SPOT), Math.floor(t.z / SPOT)), l = spots.get(k); if (l) l.push(t); else spots.set(k, [t]); }
/** Whether a tree stands closer than this. bushes: whether they count. */
function near(x: number, z: number, d: number, bushes = false) {
  for (let i = Math.floor((x - d) / SPOT); i <= Math.floor((x + d) / SPOT); i++) for (let j = Math.floor((z - d) / SPOT); j <= Math.floor((z + d) / SPOT); j++) {
    for (const t of spots.get(spotAt(i, j)) ?? []) if ((bushes || (t.code & 3) !== BUSH) && (t.x - x) ** 2 + (t.z - z) ** 2 < d * d) return true;
  }
  return false;
}

/** Metres to the nearest thing on the ground, and to the nearest wall as high as leaves. */
function free(x: number, z: number, y: number, reach = 6.5): [low: number, high: number] {
  let low = reach, high = reach;
  walls.near(x, z, reach, (x0, z0, x1, z1, bottom, top) => {
    const ex = x1 - x0, ez = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(x0 + ex * t - x, z0 + ez * t - z);
    if (top > y + 0.4 && bottom < y + 2.5) low = Math.min(low, d);
    if (top > y + 3 && bottom < y + 10) high = Math.min(high, d);
  });
  return [low, high];
}
/** The asphalt of the nearest road, or what a raised one covers: metres to it, and the nearest point in the middle of the road. For fast roads less, because they need more room. */
function road(x: number, z: number, y: number, reach = 14): { gap: number; x: number; z: number; half: number } {
  const best = { gap: reach, x, z, half: 0 };
  for (const e of roads.within(x - reach, z - reach, x + reach, z + reach)) {
    if (roads.covered[e] && !raised(e)) continue;
    const a = edges[e * 2], b = edges[e * 2 + 1], ax = nodes[a * 3], az = nodes[a * 3 + 1], ex = nodes[b * 3] - ax, ez = nodes[b * 3 + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
    const half = roads.half[e] / 10 + (fast(e) ? FAST_ROAD - LAWN_ROAD : Math.abs(roads.y[a] + (roads.y[b] - roads.y[a]) * t - y) > 1.5 ? 1.5 : 0), gap = Math.hypot(ax + ex * t - x, az + ez * t - z) - half;
    if (gap < best.gap) Object.assign(best, { gap, x: ax + ex * t, z: az + ez * t, half });
  }
  return best;
}
const raised = (e: number) => nodes[edges[e * 2] * 3 + 2] > 0 || nodes[edges[e * 2 + 1] * 3 + 2] > 0;
const FAST = new Set(['motorway', 'trunk'].map((c) => classes.indexOf(c))), fast = (e: number) => FAST.has(kinds[e]);
/** Metres to the middle of a tram track that have to stay free. */
const RAILS = 2.6;
/** Where the ground is, if a tree can stand there. */
function foot(x: number, z: number, near?: number) {
  const y = terrain.at(x, z);
  if (water.at(x, z) || limit.distance(x, z) > OUTSIDE && !limit.inside(x, z) || roads.tracks!.distance(x, z, y) < RAILS) return null;
  if (near !== undefined && Math.abs(near - y) > 0.6) return null;
  return open(x, z, y) ? y : null;
}
/** Whether the ground is what one sees here, and not a bank or a raised road on it, or a hole. */
function open(x: number, z: number, y = terrain.at(x, z)) { return Math.abs(ground.surface(x, z, y + 2.5) - y) < 0.35; }

/** The size a form gets in a place: as wished, or as large as fits. If even the smallest is too wide, another form. */
function sized(kind: number, form: number, size: number, room: number): [form: number, size: number] {
  const most = fitting(FORMS[kind][form], room);
  if (most >= 0) return [form, Math.max(0, Math.min(size, most))];
  const slim = kind === ROUND ? [formNo(ROUND, 'orange tree'), formNo(ROUND, 'poplar')] : kind === PINE ? [formNo(PINE, 'maritime pine'), formNo(PINE, 'spruce')] : [0];
  for (const f of slim) if (fitting(FORMS[kind][f], room) >= 0) return [f, Math.min(size, fitting(FORMS[kind][f], room))];
  return [slim[slim.length - 1], 0];
}

// ---------------------------------------------------------------- the trees that the city has counted
/** What a species looks like in the game: its kind and form. The first line that fits counts. Small trees and tall bushes come last. */
const SPECIES: [RegExp, number, string][] = [
  [/^Prunus cerasifera|purpur|'?Crimson/i, ROUND, 'plum'],
  [/^Platanus|^Eucalyptus|^Ficus/, ROUND, 'plane'],
  [/^Populus (nigra|sim)|[Ff]astigiat|[Ii]talica|[Pp]yramidal/, ROUND, 'poplar'],
  [/^(Tilia|Betula|Alnus|Carpinus|Pyrus|Populus|Ostrya|Corylus|Zelkova|Magnolia grandiflora)/, ROUND, 'lime'],
  [/^(Liquidambar|Ginkgo|Liriodendron|Acer (rubrum|saccharinum|platanoides)|Quercus (rubra|coccinea|palustris))/, ROUND, 'sweetgum'],
  [/^(Jacaranda|Albizia|Cercis|Melia|Robinia|Gleditsia|Sophora|Tipuana|Koelreuteria|Acacia|Catalpa|Paulownia|Ailanthus|Chorisia)/, ROUND, 'jacaranda'],
  [/^(Pinus pinea|Phoenix|Washingtonia|Trachycarpus|Syagrus|Ceroxylon|Cocus|Chamaerops)/, PINE, 'stone pine'],
  [/^(Pinus|Casuarina|Larix)/, PINE, 'maritime pine'],
  [/^Cedrus/, PINE, 'cedar'],
  [/^(Picea|Abies|Sequoia|Taxodium|Metasequoia|Cryptomeria|Araucaria|Pseudotsuga|Tsuga|Libocedrus)/, PINE, 'spruce'],
  [/^Cupressus sempervirens/, CYPRESS, 'cypress'],
  [/^(Cupress|Chamaecyparis|Thuja|Thujopsis|Juniperus|Taxus)/, CYPRESS, 'thuja'],
  [/^(Citrus|Ligustrum|Laurus|Pittosporum|Photinia|Ilex|Arbutus|Crataegus|Magnolia|Eriobotrya|Olea|Oliva|Callistemon|Nerium|Hibiscus|Prunus|Malus|Camellia|Lagerstroemia|Tamarix|Viburnum|Rhododendron|Sambucus|Yucca|Cordyline|Dracaena|Myoporum|Euonymus|Buxus|Elaeagnus|Rhaphiolepsis|Punica|Cydonia|Cornus|Psidium|Musa|Cotoneaster|Brugmansia|Abutilon)/, ROUND, 'orange tree'],
  [/^/, ROUND, 'round'],
];
/** These are bushes, unless they stand in a street. */
const SHRUBS: [RegExp, string][] = [[/^(Camellia|Rhododendron)/, 'camellia'], [/^(Pittosporum|Viburnum|Euonymus|Buxus|Elaeagnus|Rhaphiolepsis|Cotoneaster|Hibiscus|Nerium)/, 'bush'], [/^(Yucca|Cordyline|Dracaena|Musa|Sambucus)/, 'tall bush']];
const city: { species: string[]; trees: [lat: number, lon: number, species: number, age: number][] } = JSON.parse(readFileSync(new URL('../data/porto-trees.json', import.meta.url), 'utf8'));
const [lat0, lon0] = (manifest as unknown as { origin: [number, number] }).origin;
/** A place on the map: the same projection as in road_network.py. */
function project(lat: number, lon: number): [x: number, z: number] {
  const rad = Math.PI / 180, radius = 6378137, l = (lon - lon0) * rad, b = Math.sin(l) * Math.cos(lat * rad);
  return [0.5 * radius * Math.log((1 + b) / (1 - b)), -radius * (Math.atan(Math.tan(lat * rad) / Math.cos(l)) - lat0 * rad)];
}
const looks = city.species.map((name) => { const [, kind, form] = SPECIES.find(([r]) => r.test(name))!, shrub = SHRUBS.find(([r]) => r.test(name)); return { kind, form: formNo(kind, form), shrub: shrub ? formNo(BUSH, shrub[1]) : -1 }; });
const counted = city.trees.map(([lat, lon, species, age]) => { const [x, z] = project(lat, lon); return { x, z, age, look: looks[species] }; }).filter(({ x, z }) => cover.has(`${Math.floor(x / tileSize)}_${Math.floor(z / tileSize)}`));
const byPlace = new Map<number, { x: number; z: number }[]>();
for (const t of counted) { const k = spotAt(Math.floor(t.x / COUNTED), Math.floor(t.z / COUNTED)), l = byPlace.get(k); if (l) l.push(t); else byPlace.set(k, [t]); }
/** How many counted trees stand within this distance, at most COUNTED metres. */
function countedNear(x: number, z: number, d = COUNTED) {
  let n = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const t of byPlace.get(spotAt(Math.floor(x / COUNTED) + i, Math.floor(z / COUNTED) + j)) ?? []) if ((t.x - x) ** 2 + (t.z - z) ** 2 < d * d) n++;
  return n;
}

const report = { 'in the streets of Porto': 0, 'elsewhere on its public land': 0, 'on lawns': 0, 'in empty gardens': 0, 'in woods': 0, 'on bare land': 0, bushes: 0 };
/** Single trees and rows in OpenStreetMap, by squares of COUNTED metres. The rest of the trees from greenery.py fill parks and woods at random. */
const mapped = new Map<number, [x: number, z: number][]>();
/** The outlines of gardens and parks. */
const gardens: [x: number, z: number][][] = [];
{
  const put = (x: number, z: number) => { const k = spotAt(Math.floor(x / COUNTED), Math.floor(z / COUNTED)), l = mapped.get(k); if (l) l.push([x, z]); else mapped.set(k, [[x, z]]); };
  const green: { trees: [number, number][]; things: { tags: Record<string, string>; outer: [number, number][][] }[] } = JSON.parse(readFileSync(new URL('../data/porto-green.json', import.meta.url), 'utf8'));
  for (const p of green.trees) put(...project(...p));
  for (const { tags, outer } of green.things) if (tags.natural === 'tree_row') for (const line of outer) for (let i = 1; i < line.length; i++) {
    const [ax, az] = project(...line[i - 1]), [bx, bz] = project(...line[i]), n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
    for (let k = 0; k <= n; k++) put(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
  }
  for (const { tags, outer } of green.things) if (tags.leisure === 'garden' || tags.leisure === 'park') for (const line of outer) gardens.push(line.map(([lat, lon]) => project(lat, lon)));
}
const isMapped = (x: number, z: number, d = 4) => [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => (mapped.get(spotAt(Math.floor(x / COUNTED) + i, Math.floor(z / COUNTED) + j)) ?? []).some(([px, pz]) => Math.hypot(px - x, pz - z) < d)));

// the trees of OpenStreetMap stay where they are, but not where the city has counted, and beside streets only those that are really there
const before: Tree[] = [];
let all = 0, buried = 0;
for (const [ix, iz, { trees }] of tiles) for (let i = 0; i < trees.length; i += 4) {
  const t = { x: (ix + 0.5) * tileSize + trees[i] * UNIT, y: trees[i + 1] * UNIT, z: (iz + 0.5) * tileSize + trees[i + 2] * UNIT, code: trees[i + 3] };
  all++;
  if (countedNear(t.x, t.z, 4) || (sortAt(t.x, t.z) !== BARE && countedNear(t.x, t.z) > 1)) continue;
  const y = t.y + 0.1, beside = road(t.x, t.z, y);
  if (!open(t.x, t.z, y) || roads.tracks!.distance(t.x, t.z, t.y) < RAILS) { buried++; continue; } // in the bank of a raised road, or where the ground is open
  if ((t.code & 3) !== BUSH && beside.gap < STREET + 1) {
    const [low, high] = free(t.x, t.z, y);
    if (low < PASS || high < HOUSE || (!isMapped(t.x, t.z) && walls.firstHit(beside.x, beside.z, t.x, t.z, y + 0.4) === 1)) continue;
  }
  before.push(t); add(t);
}

/** Places around a point, the nearest first. */
const AROUND: [number, number][] = [];
for (let r = 0.4; r <= MOVE; r += 0.4) for (let i = 0, n = Math.ceil(r * 12); i < n; i++) AROUND.push([Math.cos((i / n) * 2 * Math.PI) * r, Math.sin((i / n) * 2 * Math.PI) * r]);
/** Whether a counted tree can stand here: how high the ground is, and the room for its leaves. from: a point on the road from where nothing may be in between. */
function place(x: number, z: number, street: boolean, from?: { x: number; z: number }): { y: number; room: number; gap: number } | null {
  if (sortAt(x, z) === HOUSES || near(x, z, street ? NEXT : NEXT_IN_PARK)) return null;
  const y = foot(x, z), gap = y === null ? 0 : road(x, z, y).gap;
  if (y === null || gap < KERB - 0.1) return null;
  const [low, high] = free(x, z, y);
  street ||= gap < STREET + 1;
  if (low < (street ? PASS : 0.6) || high < (street ? HOUSE : 1)) return null;
  let post = false;
  lamps.near(x, z, LAMP, (px, pz) => { if (Math.hypot(px - x, pz - z) < LAMP) post = true; });
  if (post || (from && (walls.firstHit(from.x, from.z, x, z, y + 0.6) < 1 || walls.firstHit(from.x, from.z, x, z, y + 2) < 1))) return null;
  return { y, gap, room: Math.min(high - 0.3, gap + OVER) };
}
let moved = 0, left = 0;
for (const t of counted) {
  let { x, z } = t;
  const beside = road(x, z, terrain.at(x, z)), street = beside.gap < STREET;
  let at = place(x, z, street);
  if (!at) {
    if (street) { // straight to the kerb, so that a row stays a row
      const l = Math.hypot(x - beside.x, z - beside.z) || 1, off = beside.half + KERB + 0.05;
      const px = beside.x + ((x - beside.x) / l) * off, pz = beside.z + ((z - beside.z) / l) * off;
      if (Math.hypot(px - x, pz - z) < MOVE + 2 && (at = place(px, pz, true, beside))) { x = px; z = pz; }
    }
    for (const [dx, dz] of at ? [] : AROUND) if ((at = place(t.x + dx, t.z + dz, street, street ? beside : undefined))) { x += dx; z += dz; break; }
    if (!at) { left++; continue; }
    moved++;
  }
  // the ages are only known in steps of ten years, and trees of the same age differ too
  const size = Math.max(0, Math.min(1, 0.06 + Math.min(0.9, t.age / 75) + (chance(x, z, 1) - 0.5) * 0.24)), shade = chance(x, z, 2), { kind, form, shrub } = t.look;
  if (shrub >= 0 && at.gap > STREET) add({ x, y: at.y - 0.1, z, code: encode(BUSH, shrub, Math.max(0, Math.min(size + 0.25, fitting(FORMS[BUSH][shrub], at.room))), shade) });
  else {
    const [f, s] = sized(kind, form, size, at.room), code = encode(kind, f, s, shade, POST);
    add({ x, y: at.y - 0.1, z, code: code + (at.gap < STREET && (kind === ROUND || shapeOf(code).radius > at.gap) ? PRUNED : 0) });
  }
  report[at.gap < STREET ? 'in the streets of Porto' : 'elsewhere on its public land']++;
}

// ---------------------------------------------------------------- lawns, woods and bare land
const GRID = 4;
/** Kinds of tree in a place: neighbours are mostly alike. */
const GROVES = [['round', 'lime', 'plane'], ['round', 'plane', 'jacaranda'], ['lime', 'sweetgum', 'round'], ['round', 'orange tree', 'plum'], ['plane', 'plane', 'lime'], ['poplar', 'round', 'lime'], ['jacaranda', 'round', 'plum'], ['sweetgum', 'round', 'round']];
const PINES = [['stone pine', 'stone pine', 'maritime pine'], ['maritime pine', 'maritime pine', 'stone pine'], ['cedar', 'spruce', 'stone pine'], ['cedar', 'cedar', 'maritime pine']], WINDY = [['pine in the wind', 'stone pine', 'pine in the wind'], ['maritime pine', 'stone pine', 'pine in the wind']];
const BUSHES = ['bush', 'low bush', 'bush', 'tall bush', 'camellia', 'low bush'];
/** The form of a tree in a place, by its kind. */
function formAt(x: number, z: number, kind: number) {
  const u = Math.floor((x + 26 * drift(x, z, 30, 21)) / 48), v = Math.floor((z + 26 * drift(x, z, 30, 22)) / 48), grove = chance(u, v, 23), who = Math.floor(chance(x, z, 24) ** 1.5 * 3);
  if (kind === BUSH) return formNo(BUSH, pick(BUSHES, chance(x, z, 25)));
  if (kind === CYPRESS) return formNo(CYPRESS, chance(u, v, 26) * 0.7 + chance(x, z, 27) * 0.3 < 0.62 ? 'cypress' : 'thuja');
  if (kind === PINE) return formNo(PINE, pick(x < COAST ? WINDY : PINES, grove)[who]);
  return formNo(ROUND, pick(GROVES, grove)[who]);
}
/** Old and young trees stand together, but some groups are older than others. */
const ageAt = (x: number, z: number) => Math.max(0, Math.min(1, 0.72 * chance(x, z, 31) + 0.55 * drift(x, z, 70, 32) - 0.12));

/** Nothing grows between the platforms of a station, where the trains are. */
const platforms = manifest.landmarks.filter((l) => l.name.endsWith('platforms')).map((l) => l.outline), TRACKS = 9;
const byTracks = (x: number, z: number) => platforms.some((o) => o.some((ax, i) => {
  if (i % 2) return false;
  const az = o[i + 1], j = (i + 2) % o.length, ex = o[j] - ax, ez = o[j + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
  return Math.hypot(ax + ex * t - x, az + ez * t - z) < TRACKS;
}));
for (const [ix, iz] of tiles) for (let i = 0; i < tileSize / GRID; i++) for (let j = 0; j < tileSize / GRID; j++) {
  const cx = ix * tileSize + (i + 0.5) * GRID, cz = iz * tileSize + (j + 0.5) * GRID, x = cx + (chance(cx, cz, 41) - 0.5) * GRID, z = cz + (chance(cx, cz, 42) - 0.5) * GRID, sort = sortAt(x, z);
  if (sort >= TAKEN || (sort !== BARE && countedNear(x, z) > 1)) continue;
  const dense = drift(x, z, 34, 43), luck = chance(cx, cz, 44);
  // clearings, loose groups and thick ones
  const apart = sort === WOOD ? 6.2 : sort === LAWN ? (dense > 0.6 ? 6.4 : dense > 0.42 ? 10.5 : luck < 0.05 ? 13 : 0) : dense > 0.62 ? 9 : dense > 0.45 ? 15 : luck < 0.02 ? 18 : 0;
  if (!apart || [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([dx, dz]) => sortAt(x + dx, z + dz) >= TAKEN)) continue;
  const bush = sort !== WOOD && chance(cx, cz, 45) < (sort === BARE ? 0.4 : 0.22);
  if (near(x, z, bush ? apart * 1.15 : apart, bush)) continue;
  const y = foot(x, z), beside = y === null ? null : road(x, z, y);
  if (y === null || !beside || beside.gap < LAWN_ROAD || (beside.gap < AWAY && walls.firstHit(beside.x, beside.z, x, z, y + 0.4) === 1) || (sort === BARE && (inLandmark(x, z) || byTracks(x, z)))) continue;
  const [low, high] = free(x, z, y);
  if (low < (bush ? 1.1 : 1.4) || high < (bush ? 1.3 : 2)) continue;
  const kind = bush ? BUSH : chance(cx, cz, 46) < (sort === WOOD ? 0.32 : x < COAST ? 0.35 : 0.08) ? PINE : ROUND;
  const wanted = sort === BARE ? ageAt(x, z) * 0.6 : ageAt(x, z), room = Math.min(high - 0.3, beside.gap + OVER, bush ? low - 0.1 : 99), [form, size] = sized(kind, formAt(x, z, kind), wanted, room);
  if (kind === BUSH && fitting(FORMS[BUSH][form], room) < 0) continue;
  add({ x, y: y - 0.1, z, code: encode(kind, form, size, chance(x, z, 47), kind === BUSH ? 0 : POST) });
  report[bush ? 'bushes' : sort === WOOD ? 'in woods' : sort === LAWN ? 'on lawns' : 'on bare land']++;
}

// ---------------------------------------------------------------- gardens that are still nearly empty
/** The smallest garden, in square metres, and how many of them there are for each tree. Trees there keep so far from each other. */
const GARDEN = 300, EMPTY = 170, APART = 8;
for (const line of gardens) {
  const xs = line.map((p) => p[0]), zs = line.map((p) => p[1]), [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const area = Math.abs(line.reduce((s, [ax, az], i) => { const [bx, bz] = line[(i + 1) % line.length]; return s + ax * bz - az * bx; }, 0)) / 2;
  if (area < GARDEN || !limit.inside((x0 + x1) / 2, (z0 + z1) / 2)) continue;
  const inside = (x: number, z: number) => line.reduce((hit, [ax, az], i) => { const [bx, bz] = line[(i + 1) % line.length]; return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !hit : hit; }, false);
  let trees = 0, real = 0;
  for (let i = Math.floor(x0 / SPOT); i <= x1 / SPOT; i++) for (let j = Math.floor(z0 / SPOT); j <= z1 / SPOT; j++) for (const t of spots.get(spotAt(i, j)) ?? []) if ((t.code & 3) !== BUSH && inside(t.x, t.z)) trees++;
  for (let i = Math.floor(x0 / COUNTED); i <= x1 / COUNTED; i++) for (let j = Math.floor(z0 / COUNTED); j <= z1 / COUNTED; j++) for (const t of byPlace.get(spotAt(i, j)) ?? []) if (inside(t.x, t.z)) real++;
  let missing = Math.round(area / EMPTY) - trees;
  if (real || missing <= 0) continue;
  const places: [luck: number, x: number, z: number][] = [];
  for (let x = x0; x < x1; x += 3) for (let z = z0; z < z1; z += 3) places.push([chance(x, z, 51), x + chance(x, z, 52) * 2, z + chance(x, z, 53) * 2]);
  for (const [, x, z] of places.sort((a, b) => a[0] - b[0])) {
    if (!missing) break;
    if (!inside(x, z) || sortAt(x, z) >= TAKEN || [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([dx, dz]) => sortAt(x + dx, z + dz) >= TAKEN) || near(x, z, APART)) continue;
    const y = foot(x, z), beside = y === null ? null : road(x, z, y);
    if (y === null || !beside || beside.gap < AWAY && walls.firstHit(beside.x, beside.z, x, z, y + 0.4) === 1 || beside.gap < LAWN_ROAD || inLandmark(x, z)) continue;
    const [low, high] = free(x, z, y), kind = chance(x, z, 46) < 0.08 ? PINE : ROUND;
    if (low < 1.4 || high < 2) continue;
    const [form, size] = sized(kind, formAt(x, z, kind), ageAt(x, z), Math.min(high - 0.3, beside.gap + OVER));
    add({ x, y: y - 0.1, z, code: encode(kind, form, size, chance(x, z, 47), POST) });
    report['in empty gardens']++; missing--;
  }
}

// ---------------------------------------------------------------- the trees that were there before
let smaller = 0;
for (const t of before) {
  const kind = t.code & 3, form = formAt(t.x, t.z, kind), y = t.y + 0.1, high = free(t.x, t.z, y)[1], { gap } = road(t.x, t.z, y), room = Math.max(0.5, Math.min(high - 0.3, gap + OVER));
  const wanted = ageAt(t.x, t.z), [f, size] = sized(kind, form, wanted, room);
  if (size < wanted - 0.1) smaller++;
  t.code = encode(kind, f, size, chance(t.x, t.z, 47), kind === BUSH ? 0 : POST);
  if (kind !== BUSH && shapeOf(t.code).radius > gap) t.code += PRUNED;
}

// ---------------------------------------------------------------- into the files
const folder = new URL('../public/city/', import.meta.url), lists = new Map<string, number[]>();
for (const { x, y, z, code } of planted) {
  const ix = Math.floor(x / tileSize), iz = Math.floor(z / tileSize), k = `${ix}_${iz}`, at = [x - (ix + 0.5) * tileSize, y, z - (iz + 0.5) * tileSize].map((v) => Math.round(v / UNIT));
  const l = lists.get(k); if (l) l.push(...at, code); else lists.set(k, [...at, code]);
}
for (const tile of manifest.tiles) {
  const key = `${tile[0]}_${tile[1]}`, file = new URL(`${key}.bin`, folder), old = readFileSync(file), out = replant(old.buffer.slice(old.byteOffset, old.byteOffset + old.byteLength) as ArrayBuffer, tileSize, lists.get(key) ?? []);
  writeFileSync(file, out);
  tile[2] = out.length;
}
writeFileSync(new URL('manifest.json', folder), JSON.stringify({ ...manifest, planted: true }));
console.log(`trees: ${planted.length}: ${before.length} of ${all} from OpenStreetMap (${smaller} made smaller to fit, ${buried} left out in banks),`, Object.entries(report).map(([k, v]) => `${v} ${k}`).join(', '), `| of the counted ones ${moved} moved a little, ${left} found no place`);
process.exit();
