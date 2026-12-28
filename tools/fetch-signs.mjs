// Downloads what traffic signs in the game area need from OpenStreetMap into data/porto-signs.json: stop and give-way
// signs, pedestrian crossings and speed limits. Only needed when they should be refreshed. Data © OpenStreetMap contributors, ODbL.
import { writeFileSync } from 'node:fs';

const BBOX = '41.1255,-8.7145,41.1995,-8.5575'; // south, west, north, east
const KEEP = ['direction', 'stop', 'crossing', 'crossing:markings', 'crossing:signals', 'crossing_ref'];
const query = `[out:json][timeout:120];node["highway"~"^(stop|give_way|crossing)$"](${BBOX});out body;way["highway"]["maxspeed"](${BBOX});out tags;`;

const r = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'map-build-script/1.0' },
});
if (!r.ok) throw new Error(`Overpass answered ${r.status}: ${(await r.text()).slice(0, 300)}`);
const osm = await r.json();
const signs = [], speeds = {};
for (const e of osm.elements) {
  if (e.type === 'node') signs.push({ id: e.id, at: [e.lat, e.lon], kind: e.tags.highway, tags: Object.fromEntries(Object.entries(e.tags).filter(([k]) => KEEP.includes(k))) });
  else if (e.type === 'way') speeds[e.id] = e.tags.maxspeed;
}
signs.sort((a, b) => a.id - b.id);
const out = {
  source: '© OpenStreetMap contributors, Open Database License 1.0, https://www.openstreetmap.org/copyright',
  date: osm.osm3s?.timestamp_osm_base, signs, speeds,
};
writeFileSync(new URL('../data/porto-signs.json', import.meta.url), JSON.stringify(out));
console.log(`${signs.length} signs and crossings, ${Object.keys(speeds).length} streets with a speed limit, dated ${out.date}`);
