// Downloads the boundaries of the parishes in the game area from OpenStreetMap into data/porto-parishes.json. In Porto these are
// the ones from before 2013, which people still use, and in Matosinhos and Gaia those of today.
// Only needed when they should be refreshed. Data © OpenStreetMap contributors, ODbL.
import { writeFileSync } from 'node:fs';

const PARISHES = {
  'Aldoar': 5936088, 'Cedofeita': 5936089, 'Foz do Douro': 5936090, 'Lordelo do Ouro': 5936091, 'Massarelos': 5936092, 'Miragaia': 5936093, 'Nevogilde': 5936094, 'Santo Ildefonso': 5936095,
  'São Nicolau': 5936096, 'Sé': 5936097, 'Vitória': 5936098, 'Bonfim': 3383100, 'Campanhã': 3383117, 'Paranhos': 3384814, 'Ramalde': 3372413,
  'Matosinhos': 5923922, 'Leça da Palmeira': 5923920, 'Senhora da Hora': 5923925, 'São Mamede de Infesta': 5923926, 'Custóias': 5923917, 'Leça do Balio': 5923921,
  'Santa Marinha': 5991757, 'São Pedro da Afurada': 5991760, 'Mafamude': 5991751, 'Canidelo': 5991742, 'Oliveira do Douro': 5991744, 'Rio Tinto': 3383735, 'Pedrouços': 5923252, 'Valbom': 5919103,
};
const query = `[out:json][timeout:120];relation(id:${Object.values(PARISHES).join(',')});out geom;`;
const r = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'map-build-script/1.0' },
});
if (!r.ok) throw new Error(`Overpass answered ${r.status}: ${(await r.text()).slice(0, 300)}`);
const osm = await r.json(), same = (a, b) => a[0] === b[0] && a[1] === b[1];

/** Joins pieces of a boundary into closed lines. */
function rings(ways) {
  const left = ways.map((w) => w.geometry.map((p) => [p.lat, p.lon])), out = [];
  while (left.length) {
    const ring = left.pop();
    while (!same(ring[0], ring.at(-1))) {
      const i = left.findIndex((w) => same(w[0], ring.at(-1)) || same(w.at(-1), ring.at(-1)));
      if (i < 0) throw new Error('a boundary has a gap');
      const [next] = left.splice(i, 1);
      ring.push(...(same(next[0], ring.at(-1)) ? next : next.reverse()).slice(1));
    }
    out.push(ring);
  }
  return out;
}
const parishes = [];
for (const [name, id] of Object.entries(PARISHES)) {
  const found = osm.elements.find((e) => e.id === id);
  if (!found) throw new Error(`${name} is not there any more`);
  if (found.tags.name !== name) console.log(`${id} is called ${found.tags.name}, not ${name}`);
  const ways = found.members.filter((m) => m.type === 'way');
  parishes.push({ name, id: `relation/${id}`, outer: rings(ways.filter((m) => m.role !== 'inner')), inner: rings(ways.filter((m) => m.role === 'inner')) });
}
const out = { source: '© OpenStreetMap contributors, Open Database License 1.0, https://www.openstreetmap.org/copyright', date: osm.osm3s?.timestamp_osm_base, parishes };
writeFileSync(new URL('../data/porto-parishes.json', import.meta.url), JSON.stringify(out));
console.log(`${parishes.length} parishes, ${parishes.reduce((n, p) => n + p.outer.flat().length, 0)} points, dated ${out.date}`);
