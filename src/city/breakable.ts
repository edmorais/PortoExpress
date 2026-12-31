/** Things in the streets that give way when a car hits them hard enough. How they fall is in wrecks.ts. */

/**
 * What kinds there are. sturdy: how fast a hatchback has to be to knock it over, in m/s. tall: metres. thick: how far it
 * reaches from its middle. flies: from this speed on it does not topple forwards, but is torn off and flies over the car.
 * lies: how high its foot and its top are above the ground when it lies there.
 */
export const MAKES = {
  lamp: { sturdy: 10, tall: 4.4, thick: 0.1, flies: 13, lies: [0.1, 0.14] },
  sign: { sturdy: 5.5, tall: 2.75, thick: 0.1, flies: 13, lies: [0.1, 0.14] },
  table: { sturdy: 2.8, tall: 0.74, thick: 0.36, flies: 5, lies: [0.22, 0.36] },
  chair: { sturdy: 1.3, tall: 0.86, thick: 0.22, flies: 3.5, lies: [0.21, 0.08] },
  parasol: { sturdy: 2.5, tall: 2.4, thick: 0.05, flies: 7, lies: [0.1, 0.75] },
  barrier: { sturdy: 4.2, tall: 1.05, thick: 0.34, flies: 8, lies: [0.16, 0.2] },
  cone: { sturdy: 0.8, tall: 0.7, thick: 0.17, flies: 3, lies: [0.17, 0.06] },
  cart: { sturdy: 6.5, tall: 1.5, thick: 0.58, flies: 15, lies: [0.4, 0.5] },
} as const;
export type Make = keyof typeof MAKES;
/** Who they belong to, and sends the bill. */
export const OWNERS = { city: ['lamp', 'sign'], cafe: ['table', 'chair', 'parasol', 'cart'], works: ['barrier', 'cone'] } as const satisfies Record<string, readonly Make[]>;
export type Owner = keyof typeof OWNERS;
export const ownerOf = (make: Make) => (Object.keys(OWNERS) as Owner[]).find((o) => (OWNERS[o] as readonly Make[]).includes(make))!;

/** dx, dz: where its front points. down: it has been knocked over, and is in nobody's way until it stands again. */
export interface Breakable { make: Make; x: number; y: number; z: number; dx: number; dz: number; down: boolean }

/** How fast a car of this weight has to be, in m/s. The same energy breaks it, so a heavy van needs less speed. */
export const enough = (make: Make, weight: number) => MAKES[make].sturdy / Math.sqrt(weight);
