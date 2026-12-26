// The Blender map gives every building a height, also bus shelters, kiosks and sheds, which then look like shops and
// flats. This downloads which buildings OpenStreetMap knows to be small into data/porto-small.json: their middles.
// Only needed when they should be refreshed. Data © OpenStreetMap contributors, ODbL.
import { writeFileSync } from 'node:fs';

const BBOX = '(41.1255,-8.7145,41.1995,-8.5575)'; // south, west, north, east
const filters = ['["building"~"^(roof|shed|hut|cabin|kiosk|toilets|carport|garage|garages|service|transformer_tower|greenhouse|guardhouse)$"]', '["building"]["building:levels"="1"]', '["building"]["public_transport"]', '["building"]["amenity"="shelter"]', '["building"]["power"="substation"]'];
const ask = () => fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', body: new URLSearchParams({ data: `[out:json][timeout:120];(${filters.flatMap((f) => ['way', 'relation'].map((t) => `${t}${f}${BBOX};`)).join('')});out tags bb;` }),
  headers: { 'User-Agent': 'map-build-script/1.0' },
});
let r = await ask();
for (let wait = 15; !r.ok && [429, 502, 503, 504].includes(r.status) && wait <= 240; wait *= 2) { // the server is busy
  console.log(`busy (${r.status}), trying again in ${wait} s`);
  await new Promise((done) => setTimeout(done, wait * 1000));
  r = await ask();
}
if (!r.ok) throw new Error(`Overpass answered ${r.status}: ${(await r.text()).slice(0, 300)}`);
const osm = await r.json(), round = (v) => Math.round(v * 1e7) / 1e7;
const small = osm.elements.filter((e) => e.bounds).map(({ type, id, tags, bounds: b }) => ({
  id: `${type}/${id}`, kind: tags.public_transport || tags.amenity === 'shelter' ? 'shelter' : tags.building, at: [round((b.minlat + b.maxlat) / 2), round((b.minlon + b.maxlon) / 2)],
})).sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(new URL('../data/porto-small.json', import.meta.url), `{"source":"© OpenStreetMap contributors, Open Database License 1.0, https://www.openstreetmap.org/copyright",\n"date":"${osm.osm3s?.timestamp_osm_base}","small":[\n${small.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n`);
console.log(`${small.length} small buildings, dated ${osm.osm3s?.timestamp_osm_base}`);
