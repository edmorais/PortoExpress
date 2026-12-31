import type { Roads } from '../city/roads.ts';
import { LANDMARKS, position, type LandmarkId } from '../places.ts';
import type { QuarterId } from './quarters.ts';
import { REGULARS, type RegularId } from './regulars.ts';
import { SHOPS } from './shops.ts';

/** Written by tools/streets.py. */
export interface StreetData {
  names: string[]; edges: number[]; stops: number[];
  /** Landmarks where cars drive up to the door, high above the street: x, y, z of the place to stop, and x, z of the door. */
  above?: Partial<Record<LandmarkId, [x: number, y: number, z: number, doorX: number, doorZ: number]>>;
}

/** Somewhere to collect or deliver a package. The car stops at x, z; the door is where the customer is. y: the height, if it is not on the ground. */
export interface Stop { x: number; z: number; y?: number; doorX: number; doorZ: number; street: string; number: number; landmark?: LandmarkId; regular?: RegularId; shop?: QuarterId; quarter?: QuarterId }

/** Street names and addresses. */
export class Streets {
  readonly names: string[];
  readonly stops: Stop[] = [];
  readonly landmarks: Stop[] = [];
  /** Where the regular customers live. */
  readonly regulars: Stop[] = [];
  /** The shops. Somebody may live above them: their addresses are among the others too. */
  readonly shops: Stop[] = [];
  /** Which name every piece of road has. 0 is none. */
  readonly name: Uint16Array;

  constructor(data: StreetData, roads: Roads, origin: [number, number], classes: string[]) {
    this.names = data.names;
    this.name = new Uint16Array(roads.kinds.length);
    for (let i = 0, e = 0; i < data.edges.length; i += 2) { this.name.fill(data.edges[i], e, e + data.edges[i + 1]); e += data.edges[i + 1]; }
    for (let i = 0; i < data.stops.length; i += 6) {
      const [x, z, doorX, doorZ, name, number] = data.stops.slice(i, i + 6);
      if (roads.nearest(x / 10, z / 10, 9, true)) this.stops.push({ x: x / 10, z: z / 10, doorX: doorX / 10, doorZ: doorZ / 10, street: data.names[name], number });
    }
    /** The address of a street that is closest to a point. */
    const find = (place: { street: string; lat: number; lon: number }) => {
      const at = position(place, origin), away = (s: Stop) => Math.hypot(s.x - at.x, s.z - at.z);
      return this.stops.filter((s) => s.street === place.street).reduce<Stop | null>((a, b) => (a && away(a) < away(b) ? a : b), null);
    };
    for (const r of REGULARS) {
      const home = find(r);
      if (!home) continue;
      home.regular = r.id;
      this.regulars.push(home);
      this.stops.splice(this.stops.indexOf(home), 1);
    }
    for (const s of SHOPS) { const door = find(s); if (door) this.shops.push({ ...door, shop: s.id }); }
    for (const l of LANDMARKS) {
      const high = data.above?.[l.id];
      if (high) {
        const [x, y, z, doorX, doorZ] = high, p = roads.nearest(x, z, 20, true, y);
        if (p) this.landmarks.push({ x, y, z, doorX, doorZ, street: this.of(p.edge), number: 0, landmark: l.id });
        continue;
      }
      const at = position(l, origin), p = streetNear(roads, this, at.x, at.z, classes);
      if (!p) continue;
      const side = Math.sign((at.x - p.x) * -p.dz + (at.z - p.z) * p.dx) || 1, kerb = Math.max(0, roads.half[p.edge] / 10 - 1.3) * side;
      this.landmarks.push({ x: p.x - p.dz * kerb, z: p.z + p.dx * kerb, doorX: at.x, doorZ: at.z, street: data.names[this.name[p.edge]], number: 0, landmark: l.id });
    }
  }

  of(edge: number) { return this.names[this.name[edge]]; }
}

/** Closest street with a name, at ground level and part of the main network. */
function streetNear(roads: Roads, streets: Streets, x: number, z: number, classes: string[]) {
  const { nodes, edges } = roads, reach = 260;
  let best = null, least = reach;
  for (const edge of roads.within(x - reach, z - reach, x + reach, z + reach)) {
    const a = edges[edge * 2] * 3, b = edges[edge * 2 + 1] * 3;
    if (!streets.name[edge] || !roads.connected(edge) || roads.covered[edge] || Math.abs(nodes[a + 2]) > 1 || Math.abs(nodes[b + 2]) > 1 || /^(Túnel|Ponte|Viaduto)/.test(streets.of(edge)) || /motorway|trunk|service/.test(classes[roads.kinds[edge]])) continue;
    const ex = nodes[b] - nodes[a], ez = nodes[b + 1] - nodes[a + 1], length = Math.hypot(ex, ez);
    const t = Math.max(0, Math.min(1, ((x - nodes[a]) * ex + (z - nodes[a + 1]) * ez) / length ** 2));
    const px = nodes[a] + ex * t, pz = nodes[a + 1] + ez * t, d = Math.hypot(px - x, pz - z);
    if (d < least) { least = d; best = { edge, x: px, z: pz, dx: ex / length, dz: ez / length }; }
  }
  return best;
}
