/** Lost tiles: painted ones that hang in alleys, on stairs and at viewpoints all over the city, for those who look around. */
import type { Roads } from '../city/roads.ts';
import { position } from '../places.ts';

/** Parts of the city. Whoever finds all the tiles of one gets a paint for the cars, see SPECIAL in src/car/colours.ts. */
export const AREAS = ['old', 'east', 'sea', 'gaia'] as const;
export type AreaId = (typeof AREAS)[number];

/** What is painted on them, and where they hang. y: the height of the map there, where there are other roads above or below. */
export const TILES = [
  { id: 'sunset', area: 'old', lat: 41.14388, lon: -8.6183 }, // Passeio das Virtudes
  { id: 'window', area: 'old', lat: 41.14319, lon: -8.61573 }, // Rua da Bataria da Vitória
  { id: 'cat', area: 'old', lat: 41.14264, lon: -8.60974 }, // Escadas do Codeçal
  { id: 'swallow', area: 'old', lat: 41.14173, lon: -8.60842 }, // Rua do Miradouro
  { id: 'basil', area: 'old', lat: 41.14206, lon: -8.60612 }, // Passeio das Fontaínhas
  { id: 'snail', area: 'old', lat: 41.1529, lon: -8.6068, y: 83.4 }, // the roof of Silo Auto
  { id: 'star', area: 'east', lat: 41.15632, lon: -8.6009 }, // Travessa do Monte de Tadeu
  { id: 'fountain', area: 'east', lat: 41.14478, lon: -8.58744 }, // Calçada do Rego Lameiro
  { id: 'orange', area: 'east', lat: 41.15302, lon: -8.57828 }, // Beco de Bonjóia
  { id: 'key', area: 'east', lat: 41.14807, lon: -8.57379 }, // Calçada de São Pedro
  { id: 'watermill', area: 'east', lat: 41.1814, lon: -8.61176 }, // Rua da Azenha
  { id: 'spider', area: 'east', lat: 41.17403, lon: -8.57057 }, // Calçada da Ranha
  { id: 'peacock', area: 'sea', lat: 41.14806, lon: -8.62717 }, // Rua de Entre Quintas
  { id: 'shell', area: 'sea', lat: 41.14779, lon: -8.66698 }, // Viela da Senhora da Lapa
  { id: 'teacup', area: 'sea', lat: 41.15198, lon: -8.67778 }, // Praia dos Ingleses
  { id: 'lighthouse', area: 'sea', lat: 41.15434, lon: -8.6773 }, // Monte da Luz
  { id: 'duck', area: 'sea', lat: 41.17064, lon: -8.67152 }, // Beco das Carreiras
  { id: 'sardine', area: 'sea', lat: 41.1866, lon: -8.68911 }, // Largo da Ribeirinha
  { id: 'barrel', area: 'gaia', lat: 41.13779, lon: -8.60981 }, // Calçada da Serra
  { id: 'boat', area: 'gaia', lat: 41.13771, lon: -8.58729 }, // Largo do Areinho
  { id: 'rooster', area: 'gaia', lat: 41.13576, lon: -8.59891 }, // Escadas da Fábrica
  { id: 'bridge', area: 'gaia', lat: 41.14438, lon: -8.64384 }, // Rua do Cais do Norte
  { id: 'laundry', area: 'gaia', lat: 41.14183, lon: -8.64603 }, // Largo da Encosta
  { id: 'heron', area: 'gaia', lat: 41.13635, lon: -8.65572 }, // Quinta Marques Gomes
] as const satisfies { id: string; area: AreaId; lat: number; lon: number; y?: number }[];
export type TileId = (typeof TILES)[number]['id'];

/** A tile in the city. y: the road below it. */
export interface Spot { id: TileId; area: AreaId; x: number; z: number; y: number }
export function spots(roads: Roads, origin: [number, number]): Spot[] {
  return TILES.map((t) => {
    const { x, z } = position(t, origin), on = roads.nearest(x, z, 15, true, 'y' in t ? t.y : undefined)!;
    return { id: t.id, area: t.area, x: on.x, z: on.z, y: on.y };
  });
}

/** Metres: how close the car has to come, and how far above or below it a tile may be. From seen on, the small map shows it. circle: how much of the city the album
 *  points out on the map, for those who don't know Porto. fee: euros for each. */
export const HUNT = { near: 3.6, high: 3, seen: 130, circle: 240, fee: 5 };

/** The ones that the player has. */
export type Found = readonly TileId[];
/** Reads what was saved. Anything damaged counts as nothing. */
export function readFound(words: string | null): TileId[] {
  try {
    const saved: unknown = JSON.parse(words ?? '');
    return Array.isArray(saved) ? TILES.map((t) => t.id).filter((id) => saved.includes(id)) : [];
  } catch { return []; }
}
export const writeFound = (found: Found) => JSON.stringify(found);

export const tilesOf = (area: AreaId) => TILES.filter((t) => t.area === area).map((t) => t.id as TileId);
export const complete = (found: Found, area: AreaId) => tilesOf(area).every((id) => found.includes(id));

/** The tile that the car has reached. */
export const reached = (all: readonly Spot[], found: Found, car: { x: number; y: number; z: number }) =>
  all.find((s) => Math.abs(s.x - car.x) < HUNT.near && Math.abs(s.z - car.z) < HUNT.near && Math.hypot(s.x - car.x, s.z - car.z) < HUNT.near && Math.abs(s.y - car.y) < HUNT.high && !found.includes(s.id));

/** A part of the city with the tile somewhere in it. It is never in the middle, but always in the same place. */
export function circleOf({ id, x, z }: Spot) {
  const i = TILES.findIndex((t) => t.id === id), angle = i * 2.4, away = HUNT.circle * (0.35 + 0.05 * ((i * 7) % 9));
  return { x: x + Math.cos(angle) * away, z: z + Math.sin(angle) * away, radius: HUNT.circle };
}
