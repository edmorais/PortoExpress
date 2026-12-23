// Reads the files written by tools/export_map.py. Change both together.

export const UNIT = 0.02;
export const CELL = 10;
const MAGIC = 0x31585050;

export interface MeshData {
  position: Int16Array; // x, y, z, unused
  color: Uint8Array; // linear r, g, b, seed
  index: Uint16Array | Uint32Array;
}

export interface TileData {
  buildings: MeshData;
  ground: MeshData;
  centre: [number, number, number];
  radius: number;
  walls: Int16Array; // x0, z0, x1, z1 per wall
  cellStart: Uint32Array;
  cellItems: Uint16Array;
}

export interface Manifest {
  tileSize: number;
  bounds: [number, number, number, number];
  waterCell: number;
  origin: [number, number]; // latitude, longitude
  classes: { name: string; halfWidth: number }[];
  tiles: [number, number, number][];
}

export function parseTile(buffer: ArrayBuffer, tileSize: number): TileData {
  const u = new Uint32Array(buffer, 0, 16);
  const f = new Float32Array(buffer, 0, 16);
  if (u[0] !== MAGIC) throw new Error('Not a Porto Express tile');
  const [, nBV, nBI, bWide, nGV, nGI, gWide, nWalls, nItems] = u;
  const cells = (tileSize / CELL) ** 2;
  let at = 64;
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
  const walls = i16(nWalls * 4);
  const cellStart = take((o) => new Uint32Array(buffer, o, cells + 1), (cells + 1) * 4);
  const bIndex = index(nBI, bWide), gIndex = index(nGI, gWide);
  const cellItems = take((o) => new Uint16Array(buffer, o, nItems), nItems * 2);
  return {
    buildings: { position: bPosition, color: bColor, index: bIndex },
    ground: { position: gPosition, color: gColor, index: gIndex },
    centre: [f[9], f[10], f[11]],
    radius: f[12],
    walls, cellStart, cellItems,
  };
}
