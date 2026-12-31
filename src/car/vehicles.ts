/** What the player can drive: how big it is, how it handles, and what it carries. What it looks like is in shapes.ts. */
export type VehicleId = 'city' | 'hatch' | 'estate' | 'van' | 'bigVan';

/** Metres, seconds and radians. Power, top speed, grip, braking and care are compared with the hatchback. */
export interface Vehicle {
  id: VehicleId;
  /** Euros. Two cars belong to the firm, and the player can take either of them. */
  price: number;
  /** What its upgrades cost, compared with those of the hatchback. */
  parts: number;
  /** Half the width and length, and the height. */
  body: [number, number]; roof: number;
  /** Circles of this size, at these places along the middle, stand in for the body when it meets walls. */
  radius: number; circles: number[];
  /** Compared with the hatchback. The heavier it is, the slower it can be to knock something over. */
  weight: number;
  /** How hard it is to spin round. */
  inertia: number;
  wheelbase: number; maxSteer: number;
  power: number; topSpeed: number; grip: number; braking: number;
  /** How much of a knock reaches the packages. */
  care: number;
  /** More packages in every round. */
  room: number;
  /** How much weight makes it feel full. */
  space: number;
  /** How many packages travel inside when there is a rack on the roof. */
  inside: number;
  /** How high its engine sounds, and whether it knocks like a diesel. */
  pitch: number; diesel?: boolean;
  /** The camera: how far behind and above, and where the driver's eyes are (ahead of the middle, and above the road). */
  view: { far: number; up: number; eye: [number, number] };
}

export const VEHICLES: Record<VehicleId, Vehicle> = {
  city: {
    id: 'city', price: 0, parts: 0.8, body: [0.75, 1.65], roof: 1.45, radius: 0.75, circles: [-0.9, 0, 0.9], weight: 0.8, inertia: 1.15, wheelbase: 2.12, maxSteer: 0.68,
    power: 1.06, topSpeed: 0.88, grip: 1.03, braking: 1.04, care: 1.15, room: 0, space: 0.8, inside: 1, pitch: 1.12, view: { far: 5.3, up: 2.3, eye: [0.5, 1.24] },
  },
  hatch: {
    id: 'hatch', price: 0, parts: 1, body: [0.8, 1.95], roof: 1.44, radius: 0.8, circles: [-1.15, 0, 1.15], weight: 1, inertia: 1.6, wheelbase: 2.4, maxSteer: 0.62,
    power: 1, topSpeed: 1, grip: 1, braking: 1, care: 1, room: 0, space: 1, inside: 1, pitch: 1, view: { far: 5.6, up: 2.35, eye: [0.55, 1.22] },
  },
  estate: {
    id: 'estate', price: 280, parts: 1.1, body: [0.84, 2.19], roof: 1.45, radius: 0.84, circles: [-1.34, -0.45, 0.45, 1.34], weight: 1.2, inertia: 2, wheelbase: 2.64, maxSteer: 0.62,
    power: 0.91, topSpeed: 1.03, grip: 0.96, braking: 0.96, care: 0.75, room: 0, space: 1.5, inside: 2, pitch: 0.95, view: { far: 5.9, up: 2.4, eye: [0.62, 1.22] },
  },
  van: {
    id: 'van', price: 450, parts: 1.2, body: [0.83, 2.05], roof: 1.86, radius: 0.83, circles: [-1.22, -0.41, 0.41, 1.22], weight: 1.35, inertia: 1.8, wheelbase: 2.56, maxSteer: 0.63,
    power: 0.85, topSpeed: 0.92, grip: 0.92, braking: 0.93, care: 0.88, room: 1, space: 2, inside: 3, pitch: 0.92, diesel: true, view: { far: 6.2, up: 2.75, eye: [0.72, 1.32] },
  },
  bigVan: {
    id: 'bigVan', price: 900, parts: 1.4, body: [0.92, 2.45], roof: 2.24, radius: 0.92, circles: [-1.53, -0.51, 0.51, 1.53], weight: 1.9, inertia: 2.5, wheelbase: 3, maxSteer: 0.65,
    power: 0.77, topSpeed: 0.86, grip: 0.85, braking: 0.88, care: 0.85, room: 2, space: 3, inside: 4, pitch: 0.82, diesel: true, view: { far: 7, up: 3.2, eye: [1.3, 1.72] },
  },
};
export const IDS = Object.keys(VEHICLES) as VehicleId[];
/** Without a choice, the player drives this one. */
export const FIRST: VehicleId = 'hatch';

/** One to five, for the garage. */
export function ratings(v: Vehicle) {
  const score = (n: number) => Math.max(1, Math.min(5, Math.round(n)));
  return { power: score(4 - (1 - v.power) / 0.08), turning: score(5 - (v.wheelbase / Math.tan(v.maxSteer) - 2.65) / 0.55 - (1 - v.grip) * 5), care: score(3 + (1 - v.care) * 8) };
}
