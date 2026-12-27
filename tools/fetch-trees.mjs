// Turns the tree inventory of the City of Porto, all trees on public land, into data/porto-trees.json.
// Only needed when it should be refreshed. node tools/fetch-trees.mjs downloads it, node tools/fetch-trees.mjs trees.csv reads a file.
// Data: Município do Porto, https://dadosabertos.cm-porto.pt/dataset/identificacao-e-caracterizacao-do-arvoredo-do-municipio-do-porto, CC0.
import { readFileSync, writeFileSync } from 'node:fs';

const FROM = 'https://dadosabertos.cm-porto.pt/dataset/7177befc-9e19-11f1-84ed-6abdb6d5cf34/resource/ed573cc6-3c01-462d-b136-f6a4d059e9a6/download/identificacao-e-caracterizacao-do-arvoredo-do-municipio-do-porto.csv';
const file = process.argv[2], r = file ? null : await fetch(FROM, { headers: { 'User-Agent': 'map-build-script/1.0' } });
if (r && !r.ok) throw new Error(`The server answered ${r.status}`);
const text = file ? readFileSync(file, 'utf8') : await r.text();

/** The fields of a line. They stand in single quotes. */
function fields(line) {
  const out = [''];
  let quoted = false;
  for (const c of line) if (c === "'") quoted = !quoted; else if (c === ',' && !quoted) out.push(''); else out[out.length - 1] += c;
  return out;
}

/** Metres in the Portuguese grid (ETRS89 / PT-TM06, EPSG 3763) to latitude and longitude. */
function degrees(east, north) {
  const rad = Math.PI / 180, a = 6378137, f = 1 / 298.257222101, e = f * (2 - f), second = e / (1 - e), lat0 = (39 + 40 / 60 + 5.73 / 3600) * rad, lon0 = -(8 + 7 / 60 + 59.19 / 3600) * rad;
  const along = (p) => a * ((1 - e / 4 - (3 * e ** 2) / 64 - (5 * e ** 3) / 256) * p - ((3 * e) / 8 + (3 * e ** 2) / 32 + (45 * e ** 3) / 1024) * Math.sin(2 * p) + ((15 * e ** 2) / 256 + (45 * e ** 3) / 1024) * Math.sin(4 * p) - ((35 * e ** 3) / 3072) * Math.sin(6 * p));
  const m = along(lat0) + north;
  let p = lat0;
  for (let i = 0; i < 8; i++) p += ((m - along(p)) * (1 - e * Math.sin(p) ** 2) ** 1.5) / (a * (1 - e));
  const c = second * Math.cos(p) ** 2, t = Math.tan(p) ** 2, n = a / Math.sqrt(1 - e * Math.sin(p) ** 2), curve = (a * (1 - e)) / (1 - e * Math.sin(p) ** 2) ** 1.5, d = east / n;
  const lat = p - ((n * Math.tan(p)) / curve) * (d ** 2 / 2 - ((5 + 3 * t + 10 * c - 4 * c * c - 9 * second) * d ** 4) / 24);
  return [lat / rad, (lon0 + (d - ((1 + 2 * t + c) * d ** 3) / 6 + ((5 - 2 * c + 28 * t) * d ** 5) / 120) / Math.cos(p)) / rad];
}

const species = [], trees = [];
for (const line of text.trim().split(/\r?\n/).slice(1)) {
  const [, kind, , age, place] = fields(line), at = (place ?? '').split(',').map(Number);
  if (at.length !== 2 || !at.every(Number.isFinite) || !at[0]) continue;
  if (!species.includes(kind)) species.push(kind);
  // the age is a range of years, such as 21-30, or "sup 100"
  trees.push([...degrees(...at).map((v) => +v.toFixed(6)), species.indexOf(kind), age.includes('100') && !age.includes('-') ? 110 : parseInt(age, 10) || 0]);
}
if (trees.length < 50000) throw new Error(`Only ${trees.length} trees: has the file changed?`);
writeFileSync(new URL('../data/porto-trees.json', import.meta.url), JSON.stringify({
  source: 'Município do Porto, Inventário Arbóreo, CC0, https://dadosabertos.cm-porto.pt/dataset/identificacao-e-caracterizacao-do-arvoredo-do-municipio-do-porto',
  date: new Date().toISOString().slice(0, 10), fields: 'latitude, longitude, species, age from (years)', species, trees,
}));
console.log(`${trees.length} trees of ${species.length} species`);
