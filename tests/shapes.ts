// Looks at the shapes of the city, for the tests.
import { manifest, tiles } from './city.ts';
import { UNIT, type MeshData } from '../src/city/tileFormat.ts';

export type P = [number, number, number];
/** Calls visit with the corners and the code of all triangles of a mesh within a box. */
export function triangles(kind: 'buildings' | 'structures', [x0, z0, x1, z1]: number[], visit: (a: P, b: P, c: P, code: number) => void) {
  const size = manifest.tileSize;
  for (const [ix, iz, tile] of tiles) {
    if ((ix + 1) * size < x0 - size || ix * size > x1 + size || (iz + 1) * size < z0 - size || iz * size > z1 + size) continue;
    const { position: p, color, index }: MeshData = tile[kind], at = (i: number): P => [(ix + 0.5) * size + p[i * 4] * UNIT, p[i * 4 + 1] * UNIT, (iz + 0.5) * size + p[i * 4 + 2] * UNIT];
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [at(index[i]), at(index[i + 1]), at(index[i + 2])], x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3;
      if (x > x0 && x < x1 && z > z0 && z < z1) visit(a, b, c, color[index[i] * 4 + 3]);
    }
  }
}
/** The surface of a triangle seen from above, and how much it slopes. */
export function flat(a: P, b: P, c: P) {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  return { area: ny / 2, slope: Math.hypot(nx, nz) / Math.max(1e-9, ny) };
}
