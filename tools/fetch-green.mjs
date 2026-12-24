// Downloads trees, parks, fences and walls of the game area from OpenStreetMap into data/porto-green.json.
// Only needed when they should be refreshed. Data © OpenStreetMap contributors, ODbL.
import { writeFileSync } from 'node:fs';

const BBOX = '(41.1255,-8.7145,41.1995,-8.5575)'; // south, west, north, east
const AREAS = {
  leisure: 'park|garden|playground|pitch|golf_course|nature_reserve|stadium|track|sports_centre',
  landuse: 'cemetery|grass|forest|recreation_ground|village_green|allotments|orchard|meadow|farmland|vineyard|flowerbed',
  natural: 'wood|scrub|beach|sand|heath|grassland',
};
const KEEP = ['name', 'natural', 'barrier', 'leisure', 'landuse', 'height', 'access', 'sport', 'leaf_type', 'fence_type'];
const parts = [
  `node["natural"="tree"]${BBOX};`, `way["natural"="tree_row"]${BBOX};`, `way["barrier"~"^(fence|wall|hedge|retaining_wall|city_wall)$"]${BBOX};`,
  ...Object.entries(AREAS).flatMap(([k, v]) => ['way', 'relation'].map((t) => `${t}["${k}"~"^(${v})$"]${BBOX};`)),
];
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
const line = (g) => g.map((p) => [p.lat, p.lon]);
const trees = [], things = [];
for (const e of osm.elements) {
  const tags = Object.fromEntries(Object.entries(e.tags ?? {}).filter(([k]) => KEEP.includes(k)));
  if (e.type === 'node') trees.push([e.lat, e.lon]);
  else if (e.type === 'way') things.push({ id: e.id, tags, outer: [line(e.geometry)], inner: [] });
  else {
    const of = (role) => e.members.filter((m) => m.type === 'way' && m.geometry && (m.role || 'outer') === role).map((m) => line(m.geometry));
    things.push({ id: -e.id, tags, outer: of('outer'), inner: of('inner') });
  }
}
things.sort((a, b) => a.id - b.id);
writeFileSync(new URL('../data/porto-green.json', import.meta.url), JSON.stringify({
  source: '© OpenStreetMap contributors, Open Database License 1.0, https://www.openstreetmap.org/copyright',
  date: osm.osm3s?.timestamp_osm_base, trees, things,
}));
console.log(`${trees.length} trees, ${things.length} rows, areas and fences, dated ${osm.osm3s?.timestamp_osm_base}`);
