export interface Place<Id extends string = string> { id: Id; lat: number; lon: number }

/** Areas to start in. Their names, like those of the landmarks, are in src/text. */
export const PLACES = [
  { id: 'aliados', lat: 41.1484, lon: -8.611 },
  { id: 'ribeira', lat: 41.1412, lon: -8.6135 },
  { id: 'boavista', lat: 41.1589, lon: -8.63 },
  { id: 'foz', lat: 41.1515, lon: -8.6745 },
  { id: 'matosinhos', lat: 41.18, lon: -8.688 },
  { id: 'campanha', lat: 41.1492, lon: -8.5855 },
  { id: 'antas', lat: 41.1625, lon: -8.587 },
  { id: 'gaia', lat: 41.1371, lon: -8.616 },
] as const satisfies Place[];
export type PlaceId = (typeof PLACES)[number]['id'];

/** Well-known places that packages go to and come from. */
export const LANDMARKS = [
  { id: 'saoBento', lat: 41.1456, lon: -8.6103 },
  { id: 'clerigos', lat: 41.1458, lon: -8.6139 },
  { id: 'casaMusica', lat: 41.1589, lon: -8.6307 },
  { id: 'bolhao', lat: 41.1493, lon: -8.607 },
  { id: 'camara', lat: 41.1499, lon: -8.6107 },
  { id: 'campanhaStation', lat: 41.1488, lon: -8.5857 },
  { id: 'se', lat: 41.1428, lon: -8.6112 },
  { id: 'cristal', lat: 41.1484, lon: -8.6255 },
  { id: 'santoAntonio', lat: 41.1473, lon: -8.619 },
  { id: 'queijo', lat: 41.1685, lon: -8.6903 },
  { id: 'morro', lat: 41.1379, lon: -8.6094 },
  { id: 'matosinhosMarket', lat: 41.1872, lon: -8.693 },
  { id: 'stadium', lat: 41.1617, lon: -8.5836 },
  { id: 'batalha', lat: 41.1457, lon: -8.6065 },
  { id: 'marques', lat: 41.161, lon: -8.6044 },
  { id: 'pilar', lat: 41.1381, lon: -8.6082 },
  { id: 'beiraRio', lat: 41.137, lon: -8.6162 },
  { id: 'bomJesus', lat: 41.1867, lon: -8.6844 },
  { id: 'matosinhosHall', lat: 41.183, lon: -8.6834 },
  { id: 'carmo', lat: 41.14727, lon: -8.61625 },
  { id: 'trindade', lat: 41.15073, lon: -8.61056 },
  { id: 'lapa', lat: 41.15704, lon: -8.61234 },
  { id: 'almas', lat: 41.14983, lon: -8.60572 },
  { id: 'coliseu', lat: 41.14677, lon: -8.60563 },
  { id: 'bolsa', lat: 41.1413, lon: -8.61538 },
  { id: 'alfandega', lat: 41.14326, lon: -8.62143 },
  { id: 'bomSucesso', lat: 41.15579, lon: -8.62957 },
  { id: 'fozChurch', lat: 41.14878, lon: -8.66862 },
  { id: 'quartel', lat: 41.15521, lon: -8.61261 },
  { id: 'trindadeStation', lat: 41.15236, lon: -8.60965 },
  { id: 'library', lat: 41.14608, lon: -8.6019 },
  { id: 'feup', lat: 41.17778, lon: -8.59762 },
  { id: 'silo', lat: 41.15278, lon: -8.60668 },
  { id: 'prison', lat: 41.14458, lon: -8.61561 },
  { id: 'rectorate', lat: 41.14665, lon: -8.61543 },
  { id: 'lello', lat: 41.14669, lon: -8.61487 },
  { id: 'rivoli', lat: 41.14767, lon: -8.61027 },
  { id: 'infanteHouse', lat: 41.14058, lon: -8.61453 },
  { id: 'guindais', lat: 41.14092, lon: -8.60949 },
  { id: 'cedofeitaChurch', lat: 41.15574, lon: -8.62182 },
  { id: 'justice', lat: 41.14521, lon: -8.61761 },
  { id: 'hospital', lat: 41.1816, lon: -8.60099 },
  { id: 'burgo', lat: 41.16021, lon: -8.64507 },
  { id: 'planetarium', lat: 41.15067, lon: -8.6389 },
  { id: 'harmonia', lat: 41.1424, lon: -8.57412 },
  { id: 'military', lat: 41.14597, lon: -8.59527 },
  { id: 'paco', lat: 41.14221, lon: -8.61163 },
  { id: 'cardosas', lat: 41.14595, lon: -8.61155 },
  { id: 'comercio', lat: 41.14814, lon: -8.61213 },
  { id: 'soaresReis', lat: 41.14762, lon: -8.62155 },
  { id: 'botanic', lat: 41.15374, lon: -8.64251 },
  { id: 'architecture', lat: 41.15, lon: -8.63654 },
  { id: 'trams', lat: 41.14758, lon: -8.633 },
] as const satisfies Place[];
export type LandmarkId = (typeof LANDMARKS)[number]['id'];

/** Where shifts start: at the office on the first day, and at another place every day after that. What the boss says about them is in src/text/talk.*.ts. */
export const DEPOTS = [
  { id: 'office', lat: 41.15119, lon: -8.61206 },
  { id: 'campanha', lat: 41.1492, lon: -8.5855 },
  { id: 'boavista', lat: 41.1589, lon: -8.63 },
  { id: 'gaia', lat: 41.1371, lon: -8.616 },
  { id: 'antas', lat: 41.1625, lon: -8.587 },
  { id: 'foz', lat: 41.1515, lon: -8.6745 },
  { id: 'matosinhos', lat: 41.18, lon: -8.688 },
  { id: 'paranhos', lat: 41.1757, lon: -8.6001 },
  { id: 'ramalde', lat: 41.1655, lon: -8.644 },
] as const satisfies Place[];
export type DepotId = (typeof DEPOTS)[number]['id'];
/** Where a day starts. The first day is 1. */
export const depotOf = (day: number) => DEPOTS[(Math.max(1, day) - 1) % DEPOTS.length];

/** Map position of a place, in metres east (x) and south (z) of the map's origin. */
export function position(place: { lat: number; lon: number }, [lat0, lon0]: [number, number]) {
  return { x: (place.lon - lon0) * 111320 * Math.cos((lat0 * Math.PI) / 180), z: -(place.lat - lat0) * 111100 };
}
