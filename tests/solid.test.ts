// Checks the whole city: there is an even surface under every wheel, nothing hangs in the way,
// and what looks like a wall stops the car.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ground, manifest, roads, terrain, tiles, walls, inLandmark } from './city.ts';
import { LEVEL } from '../src/city/ground.ts';
import { TUNING } from '../src/car/physics.ts';
import { FENCE, RAILING, UNIT, type MeshData } from '../src/city/tileFormat.ts';

const { nodes, edges, kinds, full } = roads;

/** Groups what is wrong by place, largest first. */
class Faults {
  private places = new Map<string, { n: number; text: string }>();
  count = 0;
  add(kind: string, x: number, z: number, by: number, y: number) {
    const k = `${kind} ${Math.round(x / 25)},${Math.round(z / 25)}`, p = this.places.get(k);
    this.count++;
    if (p) p.n++; else this.places.set(k, { n: 1, text: `${kind} ${x.toFixed(1)},${z.toFixed(1)},${y.toFixed(1)} by ${by.toFixed(2)}` });
  }
  list(n: number) { return [...this.places.values()].sort((a, b) => b.n - a.n).slice(0, n).map((p) => `${p.n} x ${p.text}`); }
  report(what: string, all: number, share: number) {
    console.log(`${what}: ${all}, ${this.count} wrong (${((100 * this.count) / all).toFixed(3)}%) in ${this.places.size} places`);
    if (process.env.VERBOSE) for (const f of this.list(Number(process.env.VERBOSE))) console.log('  ', f);
    assert.ok(this.count / all < share, this.list(10).join('\n'));
  }
}

/** Barriers are this thick, and stand on the edge of a road when another one is right beside it. */
const BARRIER = 0.35;

/** Visits points across every road that is not simply on the ground, and gives the height of its middle there.
 *  edge: whether it is so close to the edge that a barrier can stand there. */
function points(visit: (x: number, z: number, y: number, edge: boolean) => void) {
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2], b = edges[e * 2 + 1], x0 = nodes[a * 3], z0 = nodes[a * 3 + 1], ex = nodes[b * 3] - x0, ez = nodes[b * 3 + 1] - z0, l = Math.hypot(ex, ez);
    if (!nodes[a * 3 + 2] && !nodes[b * 3 + 2]) continue;
    const w = full[e] / 10 - 0.15, across = Math.max(2, Math.round((2 * w) / 0.8));
    for (let s = 0.3; s < l; s += 0.8) for (let i = 0; i <= across; i++) {
      const o = -w + (2 * w * i) / across, x = x0 + (ex * s - ez * o) / l, z = z0 + (ez * s + ex * o) / l;
      if (!roads.owns(e, x, z)) continue;
      const further = o + Math.sign(o) * BARRIER, edge = Math.abs(o) > w + 0.15 - BARRIER || !roads.owns(e, x0 + (ex * s - ez * further) / l, z0 + (ez * s + ex * further) / l);
      visit(x, z, roads.y[a] + ((roads.y[b] - roads.y[a]) * s) / l, edge);
    }
  }
}

test('there is a surface where the road should be, and nothing above it', () => {
  const faults = new Faults();
  let n = 0;
  points((x, z, y, edge) => {
    n++;
    const s = roads.surface(x, z, y + 0.5), h = ground.drawn(x, z, s + 0.3);
    if (h < s - 0.3) { if (!edge) faults.add(h > -Infinity ? 'hole' : 'nothing', x, z, h - s, s); }
    else if (!edge) {
      const above = ground.drawn(x, z, s + 1.6);
      if (above > h + 0.35) faults.add('in the way', x, z, above - h, s);
    }
  });
  faults.report('points on ramps, bridges and in tunnels', n, 0.0005);
});

test('there are no steps to trip over', () => {
  const faults = new Faults();
  let n = 0;
  for (let e = 0; e < kinds.length; e++) {
    const a = edges[e * 2], b = edges[e * 2 + 1], x0 = nodes[a * 3], z0 = nodes[a * 3 + 1], ex = nodes[b * 3] - x0, ez = nodes[b * 3 + 1] - z0, l = Math.hypot(ex, ez);
    const special = nodes[a * 3 + 2] || nodes[b * 3 + 2] || roads.ramp(a) || roads.ramp(b);
    if (!special || l < 0.5) continue;
    for (const o of [-0.85, 0, 0.85]) {
      let before = NaN;
      for (let s = 0; s <= l; s += 0.4) {
        const x = x0 + (ex * s - ez * o) / l, z = z0 + (ez * s + ex * o) / l;
        const y = nodes[a * 3 + 2] || nodes[b * 3 + 2] ? roads.y[a] + ((roads.y[b] - roads.y[a]) * s) / l : terrain.at(x, z);
        const h = ground.surface(x, z, (Number.isNaN(before) ? y : before) + 0.5);
        n++;
        if (Math.abs(h - before) > 0.22) faults.add('step', x, z, h - before, h);
        before = h;
      }
    }
  }
  faults.report('points along the middle of the road', n, 0.0002);
});

test('what looks like a wall is one', () => {
  const faults = new Faults();
  let faces = 0;
  for (const [ix, iz, tile] of tiles) {
    const ox = (ix + 0.5) * manifest.tileSize, oz = (iz + 0.5) * manifest.tileSize;
    const read = ({ position: p, color, index }: MeshData, what: string) => {
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i] * 4, b = index[i + 1] * 4, c = index[i + 2] * 4;
        const low = Math.min(p[a + 1], p[b + 1], p[c + 1]) * UNIT, high = Math.max(p[a + 1], p[b + 1], p[c + 1]) * UNIT;
        if (high - low < 0.5 || (what === 'road' && (color[a + 3] === FENCE || color[a + 3] === RAILING))) continue;
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz), m = Math.hypot(nx, nz);
        if (l < 200 || Math.abs(ny) > LEVEL * l) continue;
        // the middle of the face at the height of a car in front of it
        const x = ox + ((p[a] + p[b] + p[c]) / 3) * UNIT, z = oz + ((p[a + 2] + p[b + 2] + p[c + 2]) / 3) * UNIT;
        if (inLandmark(x, z)) continue; // out of reach: landmarks.test.ts checks that their outlines stop the car
        for (const side of [1, -1]) {
          const px = x + (side * nx * 0.9) / m, pz = z + (side * nz * 0.9) / m, s = ground.drawn(px, pz, high - 0.5);
          if (s === -Infinity || low > s + 1.2 || inLandmark(px, pz)) continue;
          // not on the ceiling of a passage or the arch of a bridge
          if (Math.abs(s - terrain.at(px, pz)) > 1.5 && Math.abs(s - roads.surface(px, pz, s + 1)) > 1) continue;
          // a face can lean, so look at where a car touches it: the middle of the line at that height
          const y = Math.max(low + 0.01, Math.min(high - 0.01, s + (TUNING.bodyLow + TUNING.bodyHigh) / 2)) / UNIT;
          let tx = 0, tz = 0;
          for (const [i, j] of [[a, b], [b, c], [c, a]]) {
            const u = (y - p[i + 1]) / (p[j + 1] - p[i + 1]);
            if (u >= 0 && u < 1) { tx += (p[i] + u * (p[j] - p[i])) / 2; tz += (p[i + 2] + u * (p[j + 2] - p[i + 2])) / 2; }
          }
          tx = ox + tx * UNIT; tz = oz + tz * UNIT;
          let solid = false;
          walls.near(tx, tz, 0.8, (x0, z0, x1, z1, bottom, top) => {
            const ex = x1 - x0, ez = z1 - z0, u = Math.max(0, Math.min(1, ((tx - x0) * ex + (tz - z0) * ez) / (ex * ex + ez * ez)));
            if (top > s + TUNING.bodyLow && bottom < s + TUNING.bodyHigh && Math.hypot(tx - x0 - ex * u, tz - z0 - ez * u) < 0.6) solid = true;
          });
          faces++;
          if (!solid) { faults.add(`${what} without a wall`, tx, tz, high - s, s); break; }
          if (what === 'building') break; // their backs are inside
        }
      }
    };
    read(tile.structures, 'road');
    read(tile.buildings, 'building');
  }
  faults.report('upright faces that a car can reach', faces, 0.002);
});
