// Downloads the roads of the game area from OpenStreetMap into data/porto-roads.json.
// Only needed when the street data should be refreshed. Data © OpenStreetMap contributors, ODbL.
import { writeFileSync } from 'node:fs';

const BBOX = '41.1255,-8.7145,41.1995,-8.5575'; // south, west, north, east
const KINDS = '^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|road)(_link)?$';
const KEEP = ['highway', 'name', 'ref', 'bridge', 'tunnel', 'layer', 'oneway', 'junction', 'lanes', 'width', 'covered', 'access', 'service'];
const query = `[out:json][timeout:120];way["highway"~"${KINDS}"](${BBOX});out body;>;out skel qt;`;

const r = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'map-build-script/1.0' },
});
if (!r.ok) throw new Error(`Overpass answered ${r.status}: ${(await r.text()).slice(0, 300)}`);
const osm = await r.json();
const nodes = {}, ways = [];
for (const e of osm.elements) {
  if (e.type === 'node') nodes[e.id] = [e.lat, e.lon];
  else if (e.type === 'way') ways.push({ id: e.id, nodes: e.nodes, tags: Object.fromEntries(Object.entries(e.tags).filter(([k]) => KEEP.includes(k))) });
}
ways.sort((a, b) => a.id - b.id);
const out = {
  source: '© OpenStreetMap contributors, Open Database License 1.0, https://www.openstreetmap.org/copyright',
  date: osm.osm3s?.timestamp_osm_base, nodes, ways,
};
writeFileSync(new URL('../data/porto-roads.json', import.meta.url), JSON.stringify(out));
console.log(`${ways.length} roads, ${Object.keys(nodes).length} points, dated ${out.date}`);
