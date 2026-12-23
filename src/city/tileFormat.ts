// Reads the files written by tools/export_map.py. Change both together.

export const UNIT = 0.02;
export const CELL = 10;
const MAGIC = 0x32585050;

export interface MeshData {
  position: Int16Array; // x, y, z, unused
  color: Uint8Array; // linear r, g, b, seed
  index: Uint16Array | Uint32Array;
}

export type Bounds = [x: number, y: number, z: number, radius: number];

export interface TileData {
  buildings: MeshData;
  ground: MeshData;
  /** Raised roads: decks, banks, barriers and pillars. */
  structures: MeshData;
  buildingSphere: Bounds;
  structureSphere: Bounds;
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
  tiles: [number, number, number][];
}

export function parseTile(buffer: ArrayBuffer, tileSize: number): TileData {
  const u = new Uint32Array(buffer, 0, 24);
  const f = new Float32Array(buffer, 0, 24);
  if (u[0] !== MAGIC) throw new Error('Not a Porto Express tile');
  const [, nBV, nBI, bWide, nGV, nGI, gWide, nSV, nSI, sWide, nWalls, nItems] = u;
  const cells = (tileSize / CELL) ** 2;
  let at = 96;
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
  const walls = i16(nWalls * 6);
  const cellStart = take((o) => new Uint32Array(buffer, o, cells + 1), (cells + 1) * 4);
  const bIndex = index(nBI, bWide), gIndex = index(nGI, gWide), sIndex = index(nSI, sWide);
  const cellItems = take((o) => new Uint16Array(buffer, o, nItems), nItems * 2);
  return {
    buildings: { position: bPosition, color: bColor, index: bIndex },
    ground: { position: gPosition, color: gColor, index: gIndex },
    structures: { position: sPosition, color: sColor, index: sIndex },
    buildingSphere: [f[12], f[13], f[14], f[15]],
    structureSphere: [f[16], f[17], f[18], f[19]],
    walls, cellStart, cellItems,
  };
}
