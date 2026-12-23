export interface Place { id: string; name: string; lat: number; lon: number }

export const PLACES: Place[] = [
  { id: 'aliados', name: 'Aliados', lat: 41.1484, lon: -8.611 },
  { id: 'ribeira', name: 'Ribeira', lat: 41.1412, lon: -8.6135 },
  { id: 'boavista', name: 'Boavista', lat: 41.1589, lon: -8.63 },
  { id: 'foz', name: 'Foz do Douro', lat: 41.1515, lon: -8.6745 },
  { id: 'matosinhos', name: 'Matosinhos', lat: 41.18, lon: -8.688 },
  { id: 'campanha', name: 'Campanhã', lat: 41.1492, lon: -8.5855 },
  { id: 'antas', name: 'Antas', lat: 41.1625, lon: -8.587 },
];

/** Map position of a place, in metres east (x) and south (z) of the map's origin. */
export function position(place: Place, [lat0, lon0]: [number, number]) {
  return { x: (place.lon - lon0) * 111320 * Math.cos((lat0 * Math.PI) / 180), z: -(place.lat - lat0) * 111100 };
}
