// The detailed landmarks of tools/landmarks.py stand where they should, are as high as they should be, have taken the place
// of the buildings of the map, and stop the car on all sides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inLandmark, manifest, roads, terrain, tiles, walls } from './city.ts';
import { UNIT, isLandmark, type MeshData } from '../src/city/tileFormat.ts';
import { TUNING } from '../src/car/physics.ts';

// name in tools/landmarks.py, its middle, how far it reaches from there, how high it is, and the fewest triangles it can have
const LANDMARKS: [string, number, number, number, number, number][] = [
  ['clerigos', 1853, 1876, 50, 78, 3000],
  ['city hall', 2149, 1403, 50, 73, 3000],
  ['sao bento', 2197, 1904, 125, 28, 3000],
  ['cathedral', 2103, 2210, 45, 40, 3000],
  ['bolhao', 2427, 1524, 130, 26, 3000],
  ['santo ildefonso', 2496, 1821, 40, 25, 3000],
  ['teatro', 2411, 2010, 45, 28, 3000],
  ['casa da musica', 465, 422, 46, 40, 350],
  ['boavista monument', 599, 524, 13, 44, 4500],
  ['cristal', 869, 1759, 47, 33, 7500],
  ['santo antonio', 1484, 1724, 99, 24, 11000],
  ['serralves villa', -1681, 337, 31, 14.5, 2300],
  ['serralves museum', -1946, 418, 107, 13, 950],
  ['bessa', -527, 51, 102, 36, 2500],
  ['edificio transparente', -4318, -983, 55, 20, 1500],
  ['castelo do queijo', -4493, -660, 35, 14, 1400],
  ['fort of foz', -3206, 1523, 70, 20, 3000],
  ['pergola', -3913, 538, 43, 5, 5500],
  ['felgueiras lighthouse', -3437, 1768, 5, 13.7, 650],
  ['statue at city hall', 2140, 1443, 3, 6.4, 250],
  ['dragao stadium', 4407, 95, 122, 51.5, 8000],
  ['dragao arena', 4548, 7, 88, 15, 700],
  ['antas church', 3881, -189, 32, 38, 3000],
  ['antas tower', 4007, -299, 28, 72, 1500],
  ['bonfim', 3627, 1238, 34, 37, 6000],
  ['campanha station', 4262, 1540, 56, 18, 10000],
  ['campanha platforms', 4322, 1430, 232, 11, 1800],
  ['bus terminal', 4456, 1213, 168, 10, 2500],
  ['freixo palace', 5151, 2233, 24, 20, 8000],
  ['serra do pilar', 2394, 2710, 54, 37, 11000],
  ['serra do pilar long wing', 2479, 2660, 58, 12, 4000],
  ['santa marinha', 1810, 2942, 27, 27, 2400],
  ['corpus christi', 1556, 2922, 46, 20, 7000],
  ['beira-rio market', 1683, 2867, 38, 10.6, 2700],
  ['cable car upper station', 2237, 2751, 19, 9, 250],
  ['cruise terminal', -5530, -1647, 150, 33.5, 1700],
  ['harbour crane', -5135, -1829, 36, 17.5, 1000],
  ['matosinhos market', -4756, -2709, 56, 18, 3800],
  ['matosinhos town hall', -3913, -2288, 60, 18, 7000],
  ['bom jesus church', -3995, -2686, 37, 23.4, 5500],
  ['bom jesus chapels', -4030, -2680, 53, 8.3, 900],
  ['carmo', 1679, 1687, 19, 25.4, 3000],
  ['carmelitas', 1662, 1687, 22, 28.0, 2050],
  ['lions fountain', 1733, 1726, 5, 7.5, 900],
  ['pedro statue', 2086, 1800, 5, 10.3, 500],
  ['congregados', 2145, 1813, 23, 27.0, 1850],
  ['trindade', 2179, 1287, 42, 47.0, 5000],
  ['lapa', 2033, 607, 40, 42.6, 6350],
  ['capela das almas', 2576, 1424, 16, 19.1, 2050],
  ['coliseu', 2595, 1723, 53, 35.2, 2650],
  ['palacio da bolsa', 1714, 2372, 51, 39.7, 7100],
  ['sao francisco', 1725, 2411, 29, 20.8, 2200],
  ['ferreira borges', 1792, 2296, 34, 16.3, 1600],
  ['infante monument', 1792, 2372, 7, 14.4, 800],
  ['alfandega', 1223, 2178, 125, 21.5, 10400],
  ['bom sucesso market', 606, 758, 76, 19.3, 2400],
  ['foz church', -2725, 1516, 32, 21.7, 4050],
  ['quartel', 1985, 747, 91, 20.8, 11000],
  ['trindade station', 2256, 1134, 55, 13.3, 600],
  ['biblioteca', 2911, 1832, 44, 16.6, 7500],
  ['miradouro', 2846, 774, 18, 55.9, 1300],
  ['feup classrooms', 3355, -1659, 100, 22.1, 3500],
  ['feup departments', 3393, -1739, 117, 22.1, 5900],
  ['feup laboratories', 3431, -1802, 86, 18.6, 1800],
  ['feup entrance', 3238, -1735, 53, 19.8, 1900],
  ['feup library', 3445, -1667, 67, 34.3, 1050],
  ['silo auto', 2451, 1116, 14, 30, 350], // its stair tower: the rest is in silo.test.ts
  ['old prison', 1704, 2004, 48, 23.0, 3750],
  ['rectorate', 1720, 1797, 55, 19.2, 5150],
  ['lello', 1802, 1752, 14, 15.8, 950],
  ['rivoli', 2204, 1648, 44, 27.1, 1450],
  ['batalha', 2464, 1910, 23, 16.7, 1300],
  ['casa do infante', 1846, 2439, 34, 18.8, 2700],
  ['palacio atlantico', 2277, 1698, 22, 32.1, 1200],
  ['fernandina wall', 2276, 2291, 107, 18.4, 3400],
  ['funicular', 2280, 2342, 78, 17.9, 1600],
  ['marques church', 2552, 135, 33, 44.8, 5800],
  ['cedofeita church', 1225, 761, 15, 15.8, 2000],
  ['palace of justice', 1539, 1938, 55, 26.7, 3750],
  ['hospital sao joao', 2926, -2048, 140, 41.6, 12500],
  ['burgo', -733, 287, 44, 70.2, 2850],
  ['planetarium', -185, 1320, 43, 10.9, 1150],
  ['harmonia mill', 5196, 2270, 37, 28.4, 12350],
  ['military museum', 3456, 1886, 42, 16.9, 3200],
  ['paco episcopal', 2070, 2297, 41, 27.9, 9050],
  ['cardosas', 2073, 1869, 53, 24.7, 10150],
  ['comercio garage', 2043, 1614, 24, 27.5, 1650],
  ['soares dos reis', 1241, 1630, 48, 20.2, 4300],
  ['casa andresen', -528, 1005, 24, 18.5, 3200],
  ['architecture towers', 2, 1398, 62, 18.4, 2550],
  ['architecture wing', -18, 1360, 71, 9.5, 1050],
  ['tram museum', 311, 1622, 69, 14.4, 2200],
];

/** Calls visit with the middle, the highest point and the code of all triangles of a mesh. */
function triangles({ position: p, color, index }: MeshData, ix: number, iz: number, visit: (x: number, y: number, z: number, top: number, code: number) => void) {
  const ox = (ix + 0.5) * manifest.tileSize, oz = (iz + 0.5) * manifest.tileSize;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 4, index[i + 1] * 4, index[i + 2] * 4];
    visit(ox + ((p[a] + p[b] + p[c]) / 3) * UNIT, ((p[a + 1] + p[b + 1] + p[c + 1]) / 3) * UNIT, oz + ((p[a + 2] + p[b + 2] + p[c + 2]) / 3) * UNIT,
      Math.max(p[a + 1], p[b + 1], p[c + 1]) * UNIT, color[a + 3]);
  }
}
const close = (x: number, z: number, reach: number) => tiles.filter(([ix, iz]) => Math.hypot((ix + 0.5) * manifest.tileSize - x, (iz + 0.5) * manifest.tileSize - z) < reach + manifest.tileSize * 0.71);

/** How far away an outline is. 0: inside. */
function away(o: number[], x: number, z: number): number {
  let inside = false, least = Infinity;
  for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) {
    const ex = o[i] - o[j], ez = o[i + 1] - o[j + 1], u = Math.max(0, Math.min(1, ((x - o[j]) * ex + (z - o[j + 1]) * ez) / (ex * ex + ez * ez || 1)));
    least = Math.min(least, Math.hypot(x - o[j] - ex * u, z - o[j + 1] - ez * u));
    if (o[i + 1] > z !== o[j + 1] > z && x < o[j] + (ex * (z - o[j + 1])) / ez) inside = !inside;
  }
  return inside ? 0 : least;
}

/** Whether a wall stops a car at a place. */
function stopped(x: number, z: number): boolean {
  const y = terrain.at(x, z);
  let hit = false;
  walls.near(x, z, 0.8, (ax, az, bx, bz, bottom, top) => {
    const ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
    if (top > y + TUNING.bodyLow && bottom < y + TUNING.bodyHigh && Math.hypot(x - ax - ex * u, z - az - ez * u) < 0.8) hit = true;
  });
  return hit;
}

for (const [name, x, z, reach, high, least] of LANDMARKS) {
  test(`landmark: ${name}`, () => {
    const floor = terrain.at(x, z);
    let count = 0, top = -Infinity, old = 0;
    // closer to a landmark beside it than to this one
    const beside = manifest.landmarks.map((l) => [l.name === name, l.outline] as const).filter(([, o]) => Math.hypot(o[0] - x, o[1] - z) < reach + 300);
    const other = (tx: number, tz: number, free = 0) => { let mine = Infinity, theirs = Infinity; for (const [own, o] of beside) { const d = away(o, tx, tz); if (own) mine = Math.min(mine, d); else theirs = Math.min(theirs, d); } return theirs < Math.max(mine, free); };
    for (const [ix, iz, tile] of close(x, z, reach)) {
      triangles(tile.structures, ix, iz, (tx, _, tz, peak, code) => {
        if (!isLandmark(code) || Math.hypot(tx - x, tz - z) > reach || other(tx, tz)) return;
        count++; if (!other(tx, tz, 2)) top = Math.max(top, peak); // the roof next door can hang over
      });
      triangles(tile.buildings, ix, iz, (tx, _, tz) => { if (inLandmark(tx, tz, name)) old++; });
    }
    console.log(`${name}: ${count} triangles, its top is ${(top - floor).toFixed(1)} m above the ground in the middle, ${old} triangles of neighbours reach into it`);
    assert.ok(count > least, `only ${count} triangles`);
    assert.ok(Math.abs(top - floor - high) < Math.min(5, high * 0.25), `${(top - floor).toFixed(1)} m high`);
    assert.ok(old < 200, 'a building of the map is still inside');
    // its whole outline stops a car, except where the ground is higher than its steps
    let metres = 0, open = 0;
    const outlines = manifest.landmarks.filter((l) => l.name === name);
    assert.ok(outlines.length);
    for (const { outline: o } of outlines) {
      for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) {
        const n = Math.ceil(Math.hypot(o[i] - o[j], o[i + 1] - o[j + 1]));
        for (let k = 0; k < n; k++) { metres++; if (!stopped(o[j] + ((o[i] - o[j]) * (k + 0.5)) / n, o[j + 1] + ((o[i + 1] - o[j + 1]) * (k + 0.5)) / n)) open++; }
      }
    }
    assert.ok(open < metres * 0.01, `a car can get in along ${open} of ${metres} m`);
    // no street leads through it
    for (let e = 0; e < roads.kinds.length; e++) {
      const a = roads.edges[e * 2] * 3, b = roads.edges[e * 2 + 1] * 3, n = roads.nodes;
      if (Math.hypot(n[a] - x, n[a + 1] - z) > reach + 60 || n[a + 2] || n[b + 2]) continue;
      for (let k = 0; k <= 8; k++) assert.ok(!inLandmark(n[a] + ((n[b] - n[a]) * k) / 8, n[a + 1] + ((n[b + 1] - n[a + 1]) * k) / 8, name), `a street goes in at ${n[a].toFixed(0)},${n[a + 1].toFixed(0)}`);
    }
  });
}

test('landmark: Dom Luís I has its arch between its two decks', () => {
  const [x, z] = [2249, 2520]; // the middle of the river, below the upper deck
  let count = 0, low = Infinity, high = -Infinity;
  const ends = [0, 0]; // in the towers above the gates of the lower deck, on the Porto side and in Gaia
  for (const [ix, iz, tile] of close(x, z, 100)) {
    triangles(tile.structures, ix, iz, (tx, y, tz, _, code) => {
      if (!isLandmark(code) || Math.hypot(tx - x, tz - z) > 100 || y > 40) return; // the wires of the metro are higher up
      count++; low = Math.min(low, y); high = Math.max(high, y);
      if (Math.abs(tz - z) > 74 && y > 24 && y < 32) ends[tz < z ? 0 : 1]++;
    });
  }
  console.log(`Dom Luís I: ${count} triangles from ${low.toFixed(1)} to ${high.toFixed(1)} m, in its end towers ${ends}`);
  assert.ok(Math.min(...ends) > 80, 'a tower is missing');
  assert.ok(count > 5000 && low < 3 && high > 34 && high < 38);
});
