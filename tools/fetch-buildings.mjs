// The Blender map lacks some buildings: where OpenStreetMap also describes parts of a building, such as a tower on its
// roof, the map often has only those parts. This downloads the outlines of these buildings into data/porto-buildings.json.
// Without arguments it refreshes the buildings in that file. To add more: node tools/fetch-buildings.mjs way/123 relation/456
// Data © OpenStreetMap contributors, ODbL.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('../data/porto-buildings.json', import.meta.url);
const known = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')).buildings : [];
const ids = [...new Set([...known.map((b) => b.id), ...process.argv.slice(2)])];
/** Storeys that nobody has written down, chosen by us to go with the houses around: these stay as they are. */
const guess = new Map(known.map((b) => [b.id, b.guess]));
const list = (type) => ids.filter((i) => i.startsWith(`${type}/`)).map((i) => i.split('/')[1]).join();
const parts = ['way', 'relation'].filter(list).map((t) => `${t}(id:${list(t)});`);
if (!parts.length) throw new Error('no buildings given');
const ask = () => fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', body: new URLSearchParams({ data: `[out:json][timeout:120];(${parts.join('')});out geom;` }),
  headers: { 'User-Agent': 'map-build-script/1.0' },
});
let r = await ask();
for (let wait = 15; !r.ok && [429, 502, 503, 504].includes(r.status) && wait <= 240; wait *= 2) { // the server is busy
  console.log(`busy (${r.status}), trying again in ${wait} s`);
  await new Promise((done) => setTimeout(done, wait * 1000));
  r = await ask();
}
if (!r.ok) throw new Error(`Overpass answered ${r.status}: ${(await r.text()).slice(0, 300)}`);
const osm = await r.json();

/** Joins lines that share their ends into closed rings. */
function rings(lines) {
  const left = lines.map((l) => l.map((p) => [p.lat, p.lon])), out = [], same = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (left.length) {
    const ring = left.pop();
    while (!same(ring[0], ring.at(-1))) {
      const end = ring.at(-1), i = left.findIndex((l) => same(l[0], end) || same(l.at(-1), end));
      if (i < 0) break;
      const [l] = left.splice(i, 1);
      ring.push(...(same(l[0], end) ? l : l.reverse()).slice(1));
    }
    if (same(ring[0], ring.at(-1)) && ring.length > 3) out.push(ring.slice(0, -1));
  }
  return out;
}

const number = (v) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : undefined);
const buildings = osm.elements.map((e) => {
  const of = (...roles) => e.members.filter((m) => m.type === 'way' && m.geometry && roles.includes(m.role)).map((m) => m.geometry);
  const t = e.tags ?? {};
  return {
    id: `${e.type}/${e.id}`, name: t.name, kind: t.building, levels: number(t['building:levels']), height: number(t.height) || undefined, guess: guess.get(`${e.type}/${e.id}`),
    outer: rings(e.type === 'way' ? [e.geometry] : of('outer', 'outline', '')), inner: rings(e.type === 'way' ? [] : of('inner')),
  };
}).filter((b) => b.outer.length).sort((a, b) => a.id.localeCompare(b.id));
const lost = ids.filter((i) => !buildings.some((b) => b.id === i));
if (lost.length) console.log('not found any more, or without an outline:', lost.join(' '));
const text = buildings.map((b) => JSON.stringify(b)).join(',\n');
writeFileSync(FILE, `{"source":"© OpenStreetMap contributors, Open Database License 1.0, https://www.openstreetmap.org/copyright",\n"date":"${osm.osm3s?.timestamp_osm_base}","buildings":[\n${text}\n]}\n`);
console.log(`${buildings.length} buildings, dated ${osm.osm3s?.timestamp_osm_base}`);
