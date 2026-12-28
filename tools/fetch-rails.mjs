// Downloads the metro and the old trams from OpenStreetMap into data/porto-rails.json, and the bus lines into
// data/porto-buses.json: which streets they use and where they stop. Only needed when that should be refreshed.
// Data © OpenStreetMap contributors, ODbL.
import { writeFileSync } from 'node:fs';

const BBOX = '(41.1255,-8.7145,41.1995,-8.5575)'; // south, west, north, east
const SOURCE = '© OpenStreetMap contributors, Open Database License 1.0, https://www.openstreetmap.org/copyright';
const KEEP = ['railway', 'name', 'ref', 'bridge', 'tunnel', 'layer', 'oneway', 'service', 'usage', 'gauge', 'electrified', 'surface', 'embedded', 'covered', 'highway', 'public_transport', 'colour', 'route', 'from', 'to', 'operator', 'network', 'level', 'location', 'shelter', 'railway:track_ref', 'railway:preferred_direction'];
const keep = (tags = {}) => Object.fromEntries(Object.entries(tags).filter(([k]) => KEEP.includes(k)));

async function ask(query) {
  const go = () => fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: `[out:json][timeout:180];${query}` }), headers: { 'User-Agent': 'map-build-script/1.0' } });
  let r = await go();
  for (let wait = 15; !r.ok && [429, 502, 503, 504].includes(r.status) && wait <= 240; wait *= 2) { // the server is busy
    console.log(`busy (${r.status}), trying again in ${wait} s`);
    await new Promise((done) => setTimeout(done, wait * 1000));
    r = await go();
  }
  if (!r.ok) throw new Error(`Overpass answered ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}
/** Points, lines and routes. Members of a route outside the map stay in its list, but without a place. */
function save(file, osm) {
  const nodes = {}, stops = [], ways = [], routes = [];
  for (const e of osm.elements) {
    if (e.type === 'node') { nodes[e.id] = [e.lat, e.lon]; if (e.tags && Object.keys(keep(e.tags)).length) stops.push({ id: e.id, tags: keep(e.tags) }); }
    else if (e.type === 'way') ways.push({ id: e.id, nodes: e.nodes, tags: keep(e.tags) });
    else routes.push({ id: e.id, tags: keep(e.tags), members: e.members.map((m) => [m.type[0], m.ref, m.role]) });
  }
  for (const list of [stops, ways, routes]) list.sort((a, b) => a.id - b.id);
  const text = JSON.stringify({ source: SOURCE, date: osm.osm3s?.timestamp_osm_base, nodes, stops, ways, routes });
  writeFileSync(new URL(`../data/${file}`, import.meta.url), text);
  console.log(`${file}: ${ways.length} lines, ${stops.length} points with names, ${routes.length} routes, ${Math.round(text.length / 1024)} KB, dated ${osm.osm3s?.timestamp_osm_base}`);
}

save('porto-rails.json', await ask(`(way["railway"~"^(light_rail|tram|subway|platform|station)$"]${BBOX};way["public_transport"="platform"]${BBOX};node["railway"~"^(tram_stop|station|halt|stop|tram_level_crossing|level_crossing|buffer_stop)$"]${BBOX};);out body;>;out skel qt;relation["type"="route"]["route"~"^(light_rail|tram|subway)$"]${BBOX};out body;`));
save('porto-buses.json', await ask(`node["highway"="bus_stop"]${BBOX};out body;relation["type"="route"]["route"~"^(bus|trolleybus)$"]${BBOX};out body;`));
