// Reads the files written by tools/export_map.py. Change both together.

export const UNIT = 0.02;
export const CELL = 10;
/** Level of the river and the sea. The quays are at 0. Also in tools/terrain.py. */
export const WATER = -2;
const MAGIC = 0x35585050;
/** Fourth colour value of fences, and of lines painted on roads outside and inside tunnels. Also in greenery.py and road_sheets.py. */
export const FENCE = 204;
/** The walls of a tunnel. They can only be seen from its own side, because another tunnel can be right behind them. */
export const TUNNEL_WALL = 132;
export const isMarking = (code: number) => code === 250 || code === 120;

export interface MeshData {
  position: Int16Array; // x, y, z, and a fourth number: ground floor height for buildings, slope for the ground
  color: Uint8Array; // linear r, g, b, seed
  index: Uint16Array | Uint32Array;
}

export type Bounds = [x: number, y: number, z: number, radius: number];

export interface TileData {
  buildings: MeshData;
  ground: MeshData;
  /** The painted ground in larger pieces, for when the tile is far away. */
  farGround: MeshData;
  /** Raised roads and tunnels: decks, banks, barriers, pillars, walls and ceilings. */
  structures: MeshData;
  buildingSphere: Bounds;
  structureSphere: Bounds;
  /** Ground around openings such as tunnel ramps: triangles of x, y, z and slope, replacing the ones numbered in cut. */
  rim: Int16Array;
  cut: Uint16Array;
  /** x, y, z and a code per tree: see tools/greenery.py. */
  trees: Int16Array;
  walls: Int16Array; // x0, z0, x1, z1, bottom, top per wall
  cellStart: Uint32Array;
  cellItems: Uint16Array;
}

export interface Manifest {
  tileSize: number;
  bounds: [number, number, number, number];
  waterCell: number;
  origin: [number, number]; // latitude, longitude
  classes: string[];
  terrainGrid: number;
  /** The ground in the distance has its own grid, and uses every n-th point of it. */
  distantGrid: number;
  terrainFar: number;
  /** Tiles where the distant ground uses every grid point, because of cliffs. */
  rough: [number, number][];
  tiles: [number, number, number][];
}

export function parseTile(buffer: ArrayBuffer, tileSize: number): TileData {
  const u = new Uint32Array(buffer, 0, 28);
  const f = new Float32Array(buffer, 0, 28);
  if (u[0] !== MAGIC) throw new Error('Not a Porto Express tile');
  const [, nBV, nBI, bWide, nGV, nGI, gWide, nSV, nSI, sWide, nWalls, nItems] = u;
  const [nFV, nFI, fWide, nRim, nCut, nTrees] = u.subarray(20);
  const cells = (tileSize / CELL) ** 2;
  let at = 112;
  const take = <T>(make: (offset: number) => T, bytes: number): T => {
    const array = make(at);
    at += bytes;
    return array;
  };
  const i16 = (n: number) => take((o) => new Int16Array(buffer, o, n), n * 2);
  const u8 = (n: number) => take((o) => new Uint8Array(buffer, o, n), n);
  const index = (n: number, wide: number) =>
    wide
      ? take((o) => new Uint32Array(buffer, o, n), n * 4)
      : take((o) => new Uint16Array(buffer, o, n), Math.ceil(n / 2) * 4);

  const bPosition = i16(nBV * 4), bColor = u8(nBV * 4);
  const gPosition = i16(nGV * 4), gColor = u8(nGV * 4);
  const sPosition = i16(nSV * 4), sColor = u8(nSV * 4);
  const fPosition = i16(nFV * 4), fColor = u8(nFV * 4);
  const rim = i16(nRim * 4), trees = i16(nTrees * 4), walls = i16(nWalls * 6);
  const cellStart = take((o) => new Uint32Array(buffer, o, cells + 1), (cells + 1) * 4);
  const bIndex = index(nBI, bWide), gIndex = index(nGI, gWide), sIndex = index(nSI, sWide), fIndex = index(nFI, fWide);
  const cellItems = take((o) => new Uint16Array(buffer, o, nItems), nItems * 2);
  const cut = take((o) => new Uint16Array(buffer, o, nCut), nCut * 2);
  return {
    rim, cut, trees,
    buildings: { position: bPosition, color: bColor, index: bIndex },
    ground: { position: gPosition, color: gColor, index: gIndex },
    farGround: { position: fPosition, color: fColor, index: fIndex },
    structures: { position: sPosition, color: sColor, index: sIndex },
    buildingSphere: [f[12], f[13], f[14], f[15]],
    structureSphere: [f[16], f[17], f[18], f[19]],
    walls, cellStart, cellItems,
  };
}
