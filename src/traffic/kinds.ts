/** Everything on wheels or rails that is not the player. The numbers say which shape in cars.ts it is. */

/** Half the length and width of every kind of car, and the distance between its axles. often: how common it is. high: its roof, without what
 *  stands on it, and how far ahead of its middle that begins: in front of that is only a bonnet. */
export const KINDS = [
  { name: 'hatchback', long: 1.95, wide: 0.82, axles: 2.4, often: 14, high: 1.44, ahead: 0.55 },
  { name: 'city car', long: 1.74, wide: 0.76, axles: 2.14, often: 10, high: 1.51, ahead: 0.65 },
  { name: 'tall city car', long: 1.7, wide: 0.75, axles: 2.2, often: 9, high: 1.64, ahead: 0.85 },
  { name: 'round city car', long: 1.73, wide: 0.77, axles: 2.12, often: 9, high: 1.51, ahead: 0.5 },
  { name: 'old hatchback', long: 1.9, wide: 0.81, axles: 2.34, often: 10, high: 1.4, ahead: 0.6 },
  { name: 'smooth hatchback', long: 2.02, wide: 0.85, axles: 2.48, often: 9, high: 1.42, ahead: 0.5 },
  { name: 'large hatchback', long: 2.2, wide: 0.87, axles: 2.6, often: 7, high: 1.42, ahead: 0.65 },
  { name: 'saloon', long: 2.25, wide: 0.86, axles: 2.65, often: 8, high: 1.42, ahead: 0.7 },
  { name: 'old saloon', long: 2.17, wide: 0.84, axles: 2.54, often: 7, high: 1.43, ahead: 0.75 },
  { name: 'large saloon', long: 2.44, wide: 0.89, axles: 2.86, often: 6, high: 1.46, ahead: 0.7 },
  { name: 'estate', long: 2.28, wide: 0.86, axles: 2.66, often: 6, high: 1.47, ahead: 0.75 },
  { name: 'SUV', long: 2.15, wide: 0.9, axles: 2.56, often: 8, high: 1.72, ahead: 0.75 },
  { name: 'coupé', long: 2.15, wide: 0.86, axles: 2.5, often: 5, high: 1.28, ahead: 0.25 },
  { name: 'pickup', long: 2.4, wide: 0.88, axles: 2.9, often: 4, high: 1.61, ahead: 0.9 },
  { name: 'small van', long: 2.06, wide: 0.82, axles: 2.48, often: 7, high: 1.82, ahead: 0.3 },
  { name: 'van', long: 2.45, wide: 0.93, axles: 2.95, often: 8, high: 1.97, ahead: 1.3 },
  { name: 'taxi', long: 2.25, wide: 0.86, axles: 2.65, often: 7, high: 1.42, ahead: 0.7 },
  { name: 'bus', long: 5.6, wide: 1.2, axles: 5.6, often: 0, high: 2.97, ahead: 5.5 }, // see BUSES in traffic.ts
];
const named = (name: string) => KINDS.findIndex((k) => k.name === name);
/** Some of these have a roof in another colour. */
export const CITY = named('city car');
/** From PICKUP on, they have a diesel engine and a deep horn. */
export const PICKUP = named('pickup'), TAXI = named('taxi'), BUS = named('bus');
/** The pieces of the metro, old trams, what touches the wire above them, and the funicular. */
export const FRONT = BUS + 1, MIDDLE = BUS + 2, REAR = BUS + 3, OLD = BUS + 4, PANTOGRAPH = BUS + 5, POLE = BUS + 6, CABIN = BUS + 7, FRAME = BUS + 8;
/** What is parked along the streets: every kind as many times as it is common. Taxis and buses do not park there. */
export const MIX = KINDS.flatMap((k, i) => (i === TAXI ? [] : Array<number>(k.often).fill(i)));
/** How many colours there are: PAINTS in cars.ts. */
export const PAINTS = 18;
