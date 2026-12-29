/**
 * Mends the painted ground of a new map, square by square. Streets are painted one over the other, each a little to the
 * side of the next, so all over the city thin strips and specks of pavement are left between them, and ends of driveways
 * look out behind the pavement along a house. This draws the ground from above, looks for
 *  - strips and small pieces of anything else between asphalt, which become asphalt, except even strips that divide a road;
 *  - thin strips and small loose pieces of asphalt, which get the colour of what is around them;
 * and paints patches over them, on top of everything except the lines of roads and the rails of trams. On raised roads it lays lines on the asphalt
 * where that covers them. npm run map runs it once, before finish-map.ts. With --check it changes nothing, and says how much
 * there would still be to mend.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { RAILS, extend, linear, repaint, type Patch, type Point, type Triangle } from './tile-parts.ts';
import { TRACK_KERB, UNIT, isMarking, parseTile, type Manifest, type TileData } from '../src/city/tileFormat.ts';
import { Roads, Water } from '../src/city/roads.ts';
import { Terrain } from '../src/city/terrain.ts';

/** Metres: size of a pixel, and how far the picture of a square reaches into the next ones. */
const PIXEL = 0.1, MARGIN = 8;
/** Pixels: strips up to this wide are looked at, between asphalt and of asphalt. */
const STRIP = 5, SLIT = 4;
/** A strip that divides a road stays if it is at least this wide, in metres, for at least this long. */
const EVEN = 0.3, LONG = 6;
/** Pieces up to this many square metres are filled, or up to the second number if nowhere this far from asphalt. Loose asphalt up to the last. */
const SPECK = 1.5, PIECE = 4, INNER = 0.95, LOOSE = 12;
/** The tip of something larger is no strip if it is shorter than this. */
const TIP = 1;
/** Strips thinner than a pixel show up as dots. Those with less than this between them are one strip. */
const DOTS = 3;
/** Patches reach this far over the edge, because a pixel is only as good as its middle. */
const LAP = 0.07;
/** Streets on the ground have nothing above them this close. */
const ABOVE = 2.5;
/** The asphalt of a raised road covers its lines if it is this much higher. More than the second number is another road. */
const UNDER = 0.02, OTHER_ROAD = 0.4;

const folder = new URL('../public/city/', import.meta.url), read = (name: string) => { const b = readFileSync(new URL(name, folder)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const manifest: Manifest & { patched?: boolean } = JSON.parse(readFileSync(new URL('manifest.json', folder), 'utf8')), { tileSize } = manifest;

if (isMainThread) {
  const check = process.argv.includes('--check'); // only counts what there would be to mend, in every fifth square
  if (manifest.patched && !check) { console.log('The ground of this map is mended already.'); process.exit(); }
  const threads = Math.max(2, Math.min(12, (await import('node:os')).availableParallelism() - 3)), total: Record<string, number> = {}, done: [string, Uint8Array][] = [], squares = manifest.tiles.filter((_, i) => !check || i % 5 === 2);
  let next = 0;
  await Promise.all(Array.from({ length: threads }, () => new Promise<void>((end, fail) => {
    const w = new Worker(new URL(import.meta.url)), give = () => { if (next < squares.length) w.postMessage(squares[next++].slice(0, 2)); else { void w.terminate(); end(); } };
    w.on('error', fail);
    w.on('message', ({ key, file, report }: { key: string; file: Uint8Array | null; report: Record<string, number> }) => {
      if (file) done.push([key, file]);
      for (const [k, v] of Object.entries(report)) total[k] = (total[k] ?? 0) + v;
      give();
    });
    give();
  })));
  if (check) { console.log(JSON.stringify(total)); process.exit(); }
  // only now, because every square is drawn together with the ones around it
  const sizes = new Map(manifest.tiles.map((t) => [`${t[0]}_${t[1]}`, t]));
  for (const [key, file] of done) { writeFileSync(new URL(`${key}.bin`, folder), file); sizes.get(key)![2] = file.length; }
  writeFileSync(new URL('manifest.json', folder), JSON.stringify({ ...manifest, patched: true }));
  console.log('mended the ground:', Object.entries(total).map(([k, v]) => `${k} ${Math.round(v)}`).join(', '));
} else {
  const water = new Water(read('water.bin'), manifest), terrain = new Terrain(read('terrain.bin'), read('distant.bin'), manifest, water), roads = new Roads(read('roads.bin'), manifest.classes, terrain, water);
  const N = Math.round((tileSize + 2 * MARGIN) / PIXEL), EDGE = Math.round(MARGIN / PIXEL), AREA = PIXEL * PIXEL;
  // what is in a pixel: bare land, something painted, asphalt, a line on it, water, something that stands there, a raised road
  const LAND = 0, PAINTED = 1, ASPHALT = 2, LINE = 3, WET = 4, SOLID = 5, RAISED = 6, NOTHING = 255;
  const text = (hex: string) => linear(hex).join(), KERB = text('#b3a897'), BARE = text('#b09c80'), DASH = text('#d9d4c8'), SEA = text('#3f7f96');
  /** The colours of roads, and of grass between them, from tools/export_map.py. */
  const ROADS = new Set(['#5d5c60', '#55555b', '#505057', '#4c4c54', '#484851', '#44444d', '#41414a'].map(text)), DIVIDES = new Set([KERB, text('#7f9a4f')]);
  const what = new Uint8Array(N * N), paint = new Uint8Array(N * N), thin = new Uint8Array(N * N), above = new Int16Array(N);
  const known = new Map<string, TileData | null>(), exist = new Set(manifest.tiles.map((t) => `${t[0]}_${t[1]}`));
  const tile = (ix: number, iz: number) => {
    const key = `${ix}_${iz}`;
    if (!known.has(key)) { if (known.size > 24) known.delete(known.keys().next().value!); known.set(key, exist.has(key) ? parseTile(read(`${key}.bin`), tileSize) : null); }
    return known.get(key)!;
  };

  parentPort!.on('message', ([ix, iz]: [number, number]) => {
    const x0 = ix * tileSize - MARGIN, z0 = iz * tileSize - MARGIN, colours: string[] = [BARE], ids = new Map([[BARE, 0]]), report: Record<string, number> = {}, patches: Patch[] = [], trees: number[] = [];
    what.fill(NOTHING); paint.fill(0);
    /** Every pixel with its middle in a triangle, as corners in pixels. */
    const fill = (c: number[], each: (o: number) => void) => {
      const top = Math.max(0, Math.ceil(Math.min(c[1], c[3], c[5]) - 0.5)), last = Math.min(N - 1, Math.floor(Math.max(c[1], c[3], c[5]) - 0.5));
      for (let z = top; z <= last; z++) {
        const v = z + 0.5; let l = Infinity, r = -Infinity;
        for (let i = 0; i < 6; i += 2) { const j = (i + 2) % 6; if (c[i + 1] <= v !== c[j + 1] <= v) { const x = c[i] + ((c[j] - c[i]) * (v - c[i + 1])) / (c[j + 1] - c[i + 1]); l = Math.min(l, x); r = Math.max(r, x); } }
        for (let x = Math.max(0, Math.ceil(l - 0.5)), o = z * N + x; x <= Math.min(N - 1, r - 0.5); x++, o++) each(o);
      }
    };
    const around: [TileData, number, number][] = [];
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const t = tile(ix + i, iz + j); if (t) around.push([t, ((i + 0.5) * tileSize + MARGIN) / PIXEL, ((j + 0.5) * tileSize + MARGIN) / PIXEL]); }
    const s = UNIT / PIXEL, corners = (p: Int16Array, q: ArrayLike<number>, i: number, ox: number, oz: number) => {
      const c = [0, 0, 0, 0, 0, 0];
      let left = Infinity, right = -Infinity, up = Infinity, down = -Infinity;
      for (let k = 0; k < 3; k++) { const x = (c[k * 2] = p[q[i + k] * 4] * s + ox), z = (c[k * 2 + 1] = p[q[i + k] * 4 + 2] * s + oz); left = Math.min(left, x); right = Math.max(right, x); up = Math.min(up, z); down = Math.max(down, z); }
      return right < 0 || down < 0 || left > N || up > N ? null : c;
    };
    for (const [t, ox, oz] of around) {
      const { position: p, color: c, index: q } = t.ground;
      for (let i = 0; i < q.length; i += 3) { // the top layer comes first
        const at = corners(p, q, i, ox, oz);
        if (!at) continue;
        const a = q[i] * 4, name = `${c[a]},${c[a + 1]},${c[a + 2]}`, kind = ROADS.has(name) ? ASPHALT : name === DASH ? LINE : name === SEA ? WET : PAINTED;
        if (RAILS.includes(name)) continue; // too thin to matter: what lies below them counts
        let id = ids.get(name);
        if (id === undefined) { ids.set(name, (id = colours.length)); colours.push(name); }
        fill(at, (o) => { if (what[o] === NOTHING) { what[o] = kind; paint[o] = id; } });
      }
    }
    for (let o = 0; o < what.length; o++) if (what[o] === NOTHING) what[o] = LAND;
    for (const [t, ox, oz] of around) for (const m of [t.structures, t.buildings]) {
      const { position: p, color: c, index: q } = m;
      for (let i = 0; i < q.length; i += 3) {
        const at = corners(p, q, i, ox, oz);
        if (!at) continue;
        const [a, b, d] = [q[i] * 4, q[i + 1] * 4, q[i + 2] * 4], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
        const up = uz * vx - ux * vz;
        if (m === t.buildings) { if (up) fill(at, (o) => { what[o] = SOLID; }); continue; }
        if (c[a + 3] === TRACK_KERB || Math.abs(up) < 0.5 * Math.hypot(uy * vz - uz * vy, up, ux * vy - uy * vx)) continue;
        const mx = x0 + ((at[0] + at[2] + at[4]) / 3) * PIXEL, mz = z0 + ((at[1] + at[3] + at[5]) / 3) * PIXEL;
        if (((p[a + 1] + p[b + 1] + p[d + 1]) / 3) * UNIT > terrain.at(mx, mz) + ABOVE) continue;
        const kind = isMarking(c[a + 3]) || ROADS.has(`${c[a]},${c[a + 1]},${c[a + 2]}`) ? RAISED : SOLID;
        fill(at, (o) => { if (what[o] !== RAISED) what[o] = kind; });
      }
    }
    for (const [t, ox, oz] of around) for (let i = 0; i < t.trees.length; i += 4) trees.push(t.trees[i] * s + ox, t.trees[i + 2] * s + oz);

    /** Pieces of a picture that hang together, made of some of its values, with up to so many pixels: their pixels, and whether they reach the edge of the picture. */
    function pieces(map: Uint8Array, is: Uint8Array, most: number): { at: number[]; edge: boolean }[] {
      const up: number[] = [], from: number[] = [], to: number[] = [], root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
      let first = 0;
      for (let z = 0; z < N; z++) {
        const start = up.length, end = (z + 1) * N;
        for (let o = z * N, a = -1; o <= end; o++) if (o < end && is[map[o]]) { if (a < 0) a = o; } else if (a >= 0) { up.push(up.length); from.push(a); to.push(o - 1); a = -1; }
        for (let i = first, j = start; i < start && j < up.length;) {
          if (from[j] <= to[i] + N + 1 && from[i] + N <= to[j] + 1) { const p = root(i), q = root(j); if (p !== q) up[p] = q; }
          if (to[i] + N < to[j]) i++; else j++;
        }
        first = start;
      }
      const size = new Int32Array(up.length), edge = new Uint8Array(up.length);
      for (let i = 0; i < up.length; i++) { const r = root(i); size[r] += to[i] - from[i] + 1; if (from[i] % N === 0 || to[i] % N === N - 1 || from[i] < N || to[i] >= N * (N - 1)) edge[r] = 1; }
      const out = new Map<number, number[]>();
      for (let i = 0; i < up.length; i++) { const r = root(i); if (size[r] > most) continue; let l = out.get(r); if (!l) out.set(r, (l = [])); for (let o = from[i]; o <= to[i]; o++) l.push(o); }
      return [...out].map(([r, at]) => ({ at, edge: !!edge[r] }));
    }
    /** Marks pixels of one sort in rows or columns of up to so many, with the other sort at both ends. */
    function narrow(is: Uint8Array, between: Uint8Array, most: number) {
      thin.fill(0);
      above.fill(-1);
      for (let z = 0, o = 0; z < N; z++) for (let x = 0, a = -1; x < N; x++, o++) { // a: where it began in this row, and above: in this column
        const w = what[o], b = above[x];
        if (is[w]) { if (a < 0) a = x; if (b < 0) above[x] = z; continue; }
        if (a > 0 && x - a <= most && between[w] && between[what[o - (x - a) - 1]]) thin.fill(1, o - (x - a), o);
        if (b > 0 && z - b <= most && between[w] && between[what[o - (z - b + 1) * N]]) for (let p = o - (z - b) * N; p < o; p += N) thin[p] = 1;
        a = -1;
        above[x] = -1;
      }
    }
    const sort = (...list: number[]) => { const t = new Uint8Array(256); for (const k of list) t[k] = 1; return t; };
    /** The colour that most neighbours have, of those of some sorts. */
    function beside(at: number[], sorts: Uint8Array): number {
      const count = new Map<number, number>();
      for (const o of at) for (const step of [-1, 1, -N, N]) {
        let n = o + step;
        for (let k = 0; k < 6 && what[n] === LINE && sorts[LINE]; k++) n += step; // what is on the other side of a painted line
        if (what[n] !== undefined && what[n] !== LINE && sorts[what[n]]) count.set(paint[n], (count.get(paint[n]) ?? 0) + 1);
      }
      return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1;
    }
    /** Whether thin pixels are only the tip of something of these sorts, or two or three pixels at the edge of it. */
    const tip = (at: number[], sorts: Uint8Array) => along(at).s.at(-1)! < TIP && at.some((o) => [o - 1, o + 1, o - N, o + N].some((n) => sorts[what[n]] && !thin[n]));
    const touches = (at: number[], sorts: Uint8Array) => at.some((o) => [o - 1, o + 1, o - N, o + N].some((n) => sorts[what[n]]));
    /** Pixels in the order of the direction in which they are longest, with their distances along it in metres. */
    function along(at: number[]) {
      let mx = 0, mz = 0, xx = 0, zz = 0, xz = 0;
      for (const o of at) { mx += o % N; mz += Math.floor(o / N); }
      mx /= at.length; mz /= at.length;
      for (const o of at) { const x = (o % N) - mx, z = Math.floor(o / N) - mz; xx += x * x; zz += z * z; xz += x * z; }
      const a = 0.5 * Math.atan2(2 * xz, xx - zz), c = Math.cos(a), d = Math.sin(a), far = at.map((o) => [((o % N) * c + Math.floor(o / N) * d) * PIXEL, o]).sort((p, q) => p[0] - q[0]);
      return { order: far.map((p) => p[1]), s: far.map((p) => p[0] - far[0][0]) };
    }

    const put = (id: number, ring: [number, number][]) => patches.push({ colour: colours[id].split(',').map(Number) as [number, number, number], ring: ring.map(([x, z]) => [x0 + x * PIXEL, z0 + z * PIXEL]) });
    /** Paints over pixels. Shapes may also cover pixels of these sorts with the same colour, or any asphalt if they are asphalt. */
    function cover(at: number[], id: number, name: string) {
      const mine = at.filter((o) => { const x = o % N, z = Math.floor(o / N); return x >= EDGE && z >= EDGE && x < N - EDGE && z < N - EDGE; });
      const road = ROADS.has(colours[id]), kind = road ? ASPHALT : id ? PAINTED : LAND;
      for (const o of at) { what[o] = kind; paint[o] = id; }
      if (!mine.length) return;
      report[`${name}`] = (report[`${name}`] ?? 0) + 1;
      report[`m² of ${name}`] = (report[`m² of ${name}`] ?? 0) + mine.length * AREA;
      const shape = (part: number[]): void => {
        const { order, s } = along(part), long = s[s.length - 1];
        const split = (t: number) => { const k = s.findIndex((v) => v > t); if (k <= 0 || k >= order.length) return false; shape(order.slice(0, k)); shape(order.slice(k)); return true; };
        if (long > 3 && split(long / 2)) return;
        const ring = hull(part.flatMap((o) => { const x = o % N, z = Math.floor(o / N); return [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]] as [number, number][]; }));
        let wrong = 0;
        for (let k = 1; k < ring.length - 1; k++) fill([...ring[0], ...ring[k], ...ring[k + 1]], (o) => { if (!(road ? what[o] === ASPHALT || what[o] === RAISED : what[o] === kind && paint[o] === id)) wrong++; });
        if (!wrong) { put(id, grown(ring, LAP / PIXEL)); return; }
        if (long > 0.6 && split(long / 2)) return;
        const rows = new Map<number, number[]>();
        for (const o of part) { const z = Math.floor(o / N), l = rows.get(z); if (l) l.push(o % N); else rows.set(z, [o % N]); }
        for (const [z, xs] of rows) { xs.sort((a, b) => a - b); for (let i = 0, a = 0; i < xs.length; i++) if (xs[i + 1] !== xs[i] + 1) { put(id, grown([[xs[a], z], [xs[i] + 1, z], [xs[i] + 1, z + 1], [xs[a], z + 1]], 0.2)); a = i + 1; } }
      };
      shape(mine);
    }

    const OTHER = sort(LAND, PAINTED), HARD = sort(ASPHALT, LINE, RAISED), LOW = sort(ASPHALT, LINE), MARKED = sort(1), hair: [o: number, id: number][] = [];
    // thin strips of asphalt, and loose pieces of it where no road goes through
    narrow(LOW, sort(LAND, PAINTED, SOLID), SLIT);
    for (const { at } of pieces(thin, MARKED, 1e5)) { const id = beside(at, OTHER); if (id >= 0 && !tip(at, LOW)) cover(at, id, 'strips of asphalt'); }
    for (const { at, edge } of pieces(what, LOW, LOOSE / AREA)) {
      if (edge || touches(at, sort(RAISED)) || passes(at)) continue;
      const id = beside(at, OTHER);
      if (id >= 0) cover(at, id, 'loose asphalt');
    }
    // thin strips of anything else between asphalt
    narrow(OTHER, HARD, STRIP);
    for (const { at } of pieces(thin, MARKED, 1e5)) {
      const id = beside(at, LOW);
      if (id < 0 || tip(at, OTHER)) continue;
      const { order, s } = along(at), long = s[s.length - 1] + PIXEL, BIN = 0.5, wide = new Float64Array(Math.ceil(long / BIN + 0.01)), own = new Map<number, number>();
      for (let i = 0; i < order.length; i++) { wide[Math.floor(s[i] / BIN)] += AREA / BIN; own.set(paint[order[i]], (own.get(paint[order[i]]) ?? 0) + 1); }
      let a = 0, b = wide.length;
      if (at.length * AREA >= EVEN * long && DIVIDES.has(colours[[...own].sort((p, q) => q[1] - p[1])[0][0]])) {
        while (a < b && wide[a] < EVEN) a++;
        while (b > a && wide[b - 1] < EVEN) b--;
        if ((b - a) * BIN < LONG) b = a;
      } else b = a;
      const gone = b === a ? at : order.filter((_, i) => { const k = Math.floor(s[i] / BIN); return k < a || k >= b; });
      if (gone.length) cover(gone, id, 'strips in the asphalt');
      if (gone === at && at.length * AREA < 0.2 * long) { hair.push([order[0], id], [order[order.length - 1], id]); }
    }
    // and small pieces of it, but not islands with a tree
    for (const { at, edge } of pieces(what, OTHER, PIECE / AREA)) {
      if (edge || touches(at, sort(WET, SOLID)) || at.length * AREA > SPECK && inner(at) >= INNER) continue;
      const id = beside(at, LOW), set = new Set(at);
      if (id < 0) continue;
      let tree = false;
      for (let i = 0; i < trees.length && !tree; i += 2) tree = set.has(Math.floor(trees[i + 1]) * N + Math.floor(trees[i]));
      if (tree) continue;
      cover(at, id, 'specks in the asphalt');
      if (at.length < 9) hair.push([at[0], id]);
    }
    // what is left between the dots of a hairline: from each one to those nearby, if there is only asphalt in between
    hair.forEach(([o, id], i) => {
      const x = o % N, z = Math.floor(o / N);
      if (x < EDGE || z < EDGE || x >= N - EDGE || z >= N - EDGE) return;
      const there = hair.map(([p], j) => ({ p, j, d: Math.hypot((p % N) - x, Math.floor(p / N) - z) })).filter(({ j, d }) => j !== i && d > 1.5 && d * PIXEL < DOTS).sort((a, b) => a.d - b.d).slice(0, 3);
      for (const { p, j, d } of there) {
        if (j < i && there.length > 1) continue;
        const ex = (p % N) - x, ez = Math.floor(p / N) - z, n = Math.ceil(d);
        let own = 0;
        for (let k = 0; k <= n; k++) { const q = Math.round(z + (ez * k) / n) * N + Math.round(x + (ex * k) / n); if (what[q] !== ASPHALT) { own = -1; break; } if (paint[q] === id) own++; }
        if (own < n / 3) continue;
        const ux = ex / d, uz = ez / d, w = 0.7, end = (cx: number, cz: number, side: number) => { let k = 1; while (k < 5 && what[Math.round(cz + uz * side * k) * N + Math.round(cx + ux * side * k)] === ASPHALT) k++; return (k - 0.3) * side; };
        const a = end(x, z, -1), b = d + end(x + ex, z + ez, 1), at = (t: number, o: number): [number, number] => [x + 0.5 + ux * t - uz * o, z + 0.5 + uz * t + ux * o];
        put(id, [at(a, w), at(a, -w), at(b, -w), at(b, w)]);
        report['hairlines closed'] = (report['hairlines closed'] ?? 0) + 1;
      }
    });

    /** Whether a road goes on through some pixels: its middle comes in and leaves again. */
    function passes(at: number[]): boolean {
      const set = new Set(at), xs = at.map((o) => o % N), zs = [at[0], at[at.length - 1]].map((o) => Math.floor(o / N));
      const box = [x0 + Math.min(...xs) * PIXEL, z0 + zs[0] * PIXEL, x0 + Math.max(...xs) * PIXEL, z0 + zs[1] * PIXEL], n = roads.nodes;
      let changes = 0;
      for (const e of roads.within(box[0], box[1], box[2], box[3])) {
        if (roads.covered[e]) continue;
        const a = roads.edges[e * 2] * 3, b = roads.edges[e * 2 + 1] * 3, k = Math.ceil(Math.hypot(n[b] - n[a], n[b + 1] - n[a + 1]) / 0.1);
        let was: boolean | null = null;
        for (let i = 0; i <= k; i++) { const x = Math.floor((n[a] + ((n[b] - n[a]) * i) / k - x0) / PIXEL), z = Math.floor((n[a + 1] + ((n[b + 1] - n[a + 1]) * i) / k - z0) / PIXEL), now = set.has(z * N + x); if (was !== null && now !== was) changes++; was = now; }
      }
      return changes > 1;
    }

    const { triangles, without, area } = lines(ix, iz), key = `${ix}_${iz}`;
    if (area) report['m² of lines under their road'] = area;
    let file = patches.length ? repaint(read(`${key}.bin`), tileSize, ix, iz, patches, terrain) : null;
    if (triangles.length) file = extend(file ? (file.buffer as ArrayBuffer) : read(`${key}.bin`), tileSize, ix, iz, { triangles, walls: [], trees: [] }, without);
    parentPort!.postMessage({ key, file, report });
  });

  /** The lines of raised roads that the asphalt covers somewhere, cut into pieces that lie on it. */
  function lines(ix: number, iz: number) {
    type Shape = [Point, Point, Point];
    const GRID = 2, roadsNear = new Map<number, Shape[]>(), linesNear = new Map<number, Shape[]>(), at = (x: number, z: number) => (Math.floor(x / GRID) + 32768) * 65536 + Math.floor(z / GRID) + 32768;
    const flat = ([a, b, c]: Shape) => (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    /** The height of a flat shape over a point, also outside of it, and how far inside the point is: less than 0 outside. */
    const over = (s: Shape, x: number, z: number): [y: number, inside: number] => {
      const [a, b, c] = s, d = flat(s), u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d, v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
      return [a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]), Math.min(u, v, 1 - u - v)];
    };
    const box = (s: Shape, each: (k: number) => void) => {
      const xs = s.map((p) => p[0] / GRID), zs = s.map((p) => p[2] / GRID);
      for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) for (let z = Math.floor(Math.min(...zs)); z <= Math.max(...zs); z++) each(at(x * GRID, z * GRID));
    };
    const marks: { shape: Shape; i: number; colour: number[]; light: number }[] = [];
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
      const t = tile(ix + i, iz + j), ox = (ix + i + 0.5) * tileSize, oz = (iz + j + 0.5) * tileSize;
      if (!t) continue;
      const { position: p, color: c, index: q } = t.structures, reach = tileSize / 2 + MARGIN;
      for (let k = 0; k < q.length; k += 3) {
        const a = q[k] * 4, mark = isMarking(c[a + 3]);
        if (mark ? i || j : !ROADS.has(`${c[a]},${c[a + 1]},${c[a + 2]}`)) continue;
        const shape = [0, 1, 2].map((n) => { const v = q[k + n] * 4; return [p[v] * UNIT + ox, p[v + 1] * UNIT, p[v + 2] * UNIT + oz]; }) as Shape;
        if ((i || j) && shape.every((v) => Math.abs(v[0] - (ix + 0.5) * tileSize) > reach || Math.abs(v[2] - (iz + 0.5) * tileSize) > reach)) continue;
        const [u, v, w] = shape, d = Math.abs(flat(shape));
        if (d < 1e-3 || Math.hypot((v[1] - u[1]) * (w[2] - u[2]) - (w[1] - u[1]) * (v[2] - u[2]), (v[0] - u[0]) * (w[1] - u[1]) - (w[0] - u[0]) * (v[1] - u[1])) > d * 0.6) continue;
        const near = mark ? linesNear : roadsNear;
        if (mark) marks.push({ shape, i: k, colour: [c[a], c[a + 1], c[a + 2]], light: c[a + 3] });
        box(shape, (n) => { const l = near.get(n); if (l) l.push(shape); else near.set(n, [shape]); });
      }
    }
    const triangles: Triangle[] = [], without = new Set<number>();
    let area = 0;
    for (const { shape, i, colour, light } of marks) {
      const size = Math.abs(flat(shape)) / 2, n = Math.max(3, Math.ceil(Math.sqrt(size) * 6)), [a, b, c] = shape;
      let under = 0, all = 0;
      for (let k = 0; k < n; k++) for (let m = 0; m < n - k; m++) {
        const u = (k + 0.3) / n, v = (m + 0.3) / n, x = a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0]), z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]), y = a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]);
        all++;
        const highest = (list: Shape[] = []) => list.reduce((most, s) => { const [top, inside] = over(s, x, z); return inside >= 0 && top < y + OTHER_ROAD ? Math.max(most, top) : most; }, -Infinity), road = highest(roadsNear.get(at(x, z)));
        if (road > y + UNDER && highest(linesNear.get(at(x, z))) < road) under++; // and no other line lies there already
      }
      if (!under) continue;
      area += (size * under) / all;
      const roads = new Set<Shape>(), pieces: Triangle[] = [];
      box(shape, (k) => roadsNear.get(k)?.forEach((s) => roads.add(s)));
      let laid = 0;
      for (const s of roads) {
        let ring: [number, number][] = shape.map((p) => [p[0], p[2]]);
        const turn = Math.sign(flat(s));
        for (let k = 0; k < 3 && ring.length; k++) {
          const p = s[k], q = s[(k + 1) % 3], side = ([x, z]: [number, number]) => turn * ((q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0])), next: [number, number][] = [];
          ring.forEach((e, m) => { const f = ring[(m + 1) % ring.length], g = side(e), h = side(f); if (g >= 0) next.push(e); if (g * h < 0) next.push([e[0] + ((f[0] - e[0]) * g) / (g - h), e[1] + ((f[1] - e[1]) * g) / (g - h)]); });
          ring = next;
        }
        if (ring.length < 3) continue;
        const mx = ring.reduce((v, p) => v + p[0], 0) / ring.length, mz = ring.reduce((v, p) => v + p[1], 0) / ring.length;
        if (Math.abs(over(s, mx, mz)[0] - over(shape, mx, mz)[0]) > OTHER_ROAD) continue;
        const corners = ring.map(([x, z]): Point => [x, over(s, x, z)[0] + UNDER, z]);
        for (let k = 1; k + 1 < corners.length; k++) {
          const part: Shape = [corners[0], corners[k], corners[k + 1]], d = flat(part);
          if (Math.abs(d) < 1e-3) continue;
          laid += Math.abs(d) / 2;
          pieces.push({ corners: d * flat(shape) > 0 ? part : [part[0], part[2], part[1]], colour, light });
        }
      }
      triangles.push(...pieces);
      if (laid > size * 0.999) without.add(i); // else a part of it lies on something else, or between two pieces of the road
    }
    return { triangles, without, area };
  }

  /** How far the innermost of some pixels is from the edge, in metres. */
  function inner(at: number[]): number {
    const set = new Set(at), rim = at.filter((o) => !set.has(o - 1) || !set.has(o + 1) || !set.has(o - N) || !set.has(o + N));
    return Math.max(...at.map((o) => Math.min(...rim.map((r) => Math.hypot((o % N) - (r % N), Math.floor(o / N) - Math.floor(r / N)))))) * PIXEL;
  }
  /** The outline around points, anticlockwise. */
  function hull(points: [number, number][]): [number, number][] {
    const p = points.sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l: [number, number][]) => {
      const out: [number, number][] = [];
      for (const q of l) { while (out.length > 1 && (out[out.length - 1][0] - out[out.length - 2][0]) * (q[1] - out[out.length - 2][1]) - (out[out.length - 1][1] - out[out.length - 2][1]) * (q[0] - out[out.length - 2][0]) <= 0) out.pop(); out.push(q); }
      return out.slice(0, -1);
    };
    return [...half(p), ...half([...p].reverse())];
  }
  /** A convex outline, larger on all sides. */
  function grown(ring: [number, number][], by: number): [number, number][] {
    return ring.map((p, i) => {
      const side = (a: [number, number], b: [number, number]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; };
      const u = side(ring[(i + ring.length - 1) % ring.length], p), v = side(p, ring[(i + 1) % ring.length]), k = by / Math.max(0.4, 1 + u[0] * v[0] + u[1] * v[1]);
      return [p[0] + (u[0] + v[0]) * k, p[1] + (u[1] + v[1]) * k];
    });
  }
}
