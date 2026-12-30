// Downloads where people eat and drink in the game area from OpenStreetMap into data/porto-cafes.json: cafés, restaurants,
// bars and kiosks, whether they have tables outside, and terraces drawn as an area. Names are left out.
// Only needed when they should be refreshed. Data © OpenStreetMap contributors, ODbL.
import { writeFileSync } from 'node:fs';

const BBOX = '41.1255,-8.7145,41.1995,-8.5575'; // south, west, north, east
const KEEP = ['cuisine', 'street_vendor', 'outdoor_seating', 'building', 'level', 'layer', 'indoor'];
const query = `[out:json][timeout:120];(nwr["amenity"~"^(cafe|restaurant|bar|pub|fast_food|ice_cream|biergarten|food_court|marketplace)$"](${BBOX});nwr["shop"~"^(kiosk|pastry|bakery|newsagent)$"](${BBOX});nwr["building"="kiosk"](${BBOX});nwr["leisure"="outdoor_seating"](${BBOX});nwr["street_vendor"](${BBOX}););out tags geom;`;

const r = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'map-build-script/1.0' },
});
if (!r.ok) throw new Error(`Overpass answered ${r.status}: ${(await r.text()).slice(0, 300)}`);
const osm = await r.json();
const round = (v) => Math.round(v * 1e6) / 1e6, cafes = [];
for (const { type, id, lat, lon, tags = {}, bounds, geometry } of osm.elements) {
  const kind = tags.leisure === 'outdoor_seating' ? 'terrace' : tags.amenity ?? tags.shop ?? tags.building;
  const at = type === 'node' ? [lat, lon] : bounds && [round((bounds.minlat + bounds.maxlat) / 2), round((bounds.minlon + bounds.maxlon) / 2)];
  if (!at || !kind) continue;
  cafes.push({ id: `${type}/${id}`, kind, at, tags: Object.fromEntries(Object.entries(tags).filter(([k]) => KEEP.includes(k))), ...(kind === 'terrace' && geometry ? { area: geometry.map((p) => [p.lat, p.lon]) } : {}) });
}
cafes.sort((a, b) => (a.id < b.id ? -1 : 1));
const out = {
  source: '© OpenStreetMap contributors, Open Database License 1.0, https://www.openstreetmap.org/copyright',
  date: osm.osm3s?.timestamp_osm_base, cafes,
};
writeFileSync(new URL('../data/porto-cafes.json', import.meta.url), JSON.stringify(out));
console.log(`${cafes.length} places, dated ${out.date}`);
