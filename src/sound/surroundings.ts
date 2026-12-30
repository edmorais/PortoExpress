/** What there is to hear at a place: the sea, the river, birds, bells, a tunnel. */
import type { Roads, Water } from '../city/roads.ts';

/** From 0 (not at all) to 1. */
export interface Surroundings {
  tunnel: number;
  sea: number;
  river: number;
  /** Trees around. */
  green: number;
  /** Streets around. */
  town: number;
  /** Off the road. */
  rough: number;
}
export interface Bell { x: number; z: number; /** Compared with the bell in recipes.ts. */ pitch: number }

const RINGS = [12, 30, 55, 85, 125, 170, 220], SIDES = 12;

export class Ambience {
  readonly now: Surroundings = { tunnel: 0, sea: 0, river: 0, green: 0, town: 0, rough: 0 };
  private at = { x: Infinity, z: Infinity, y: 0 };
  private wide = { x: Infinity, z: Infinity };
  private roads: Roads;
  private water: Water;
  private trees: (x: number, z: number, reach: number) => number;

  /** trees: how many stand within reach of a point. */
  constructor(roads: Roads, water: Water, trees: (x: number, z: number, reach: number) => number) { this.roads = roads; this.water = water; this.trees = trees; }

  /** Looks around again when the car has moved on. */
  update(x: number, z: number, y: number): Surroundings {
    const { now, roads } = this;
    if (Math.hypot(x - this.at.x, z - this.at.z) > 2 || Math.abs(y - this.at.y) > 2) {
      this.at = { x, z, y };
      const p = roads.nearest(x, z, 14, false, y);
      now.tunnel = !p ? 0 : roads.covered[p.edge] ? 1 : roads.indoors(p.edge) ? 0.5 : 0;
      // the asphalt is a little wider where streets meet
      now.rough = p ? Math.max(0, Math.min(1, (p.distance - roads.half[p.edge] / 10) / 1.5)) : 1;
    }
    if (Math.hypot(x - this.wide.x, z - this.wide.z) > 15) {
      this.wide = { x, z };
      const near = this.shore(x, z), sea = near > 0 && this.open(x, z);
      now.sea = sea ? near : 0;
      now.river = sea ? 0 : near;
      // half the streets have fewer than 23 trees around them, one in ten more than 51
      now.green = Math.max(0, Math.min(1, (this.trees(x, z, 60) - 15) / 65));
      let metres = 0;
      for (const e of roads.within(x - 150, z - 150, x + 150, z + 150)) {
        const a = roads.edges[e * 2] * 3, b = roads.edges[e * 2 + 1] * 3;
        metres += Math.hypot(roads.nodes[a] - roads.nodes[b], roads.nodes[a + 1] - roads.nodes[b + 1]);
      }
      now.town = Math.max(0, Math.min(1, (metres - 1200) / 3800));
    }
    return now;
  }

  /** How close the water is: 1 beside it, 0 from 220 m. */
  private shore(x: number, z: number) {
    for (const [i, r] of RINGS.entries()) {
      let wet = 0;
      for (let k = 0; k < SIDES; k++) { const a = (k / SIDES) * Math.PI * 2 + i; if (this.water.at(x + Math.cos(a) * r, z + Math.sin(a) * r)) wet++; }
      if (wet) return (1 - i / RINGS.length) * Math.min(1, 0.55 + wet / SIDES);
    }
    return 0;
  }

  /** The sea, not the river or a dock: nothing but water to the west. */
  private open(x: number, z: number) { return [-350, 0, 350].every((side) => [700, 1000].every((far) => this.water.at(x - far, z + side))); }
}
