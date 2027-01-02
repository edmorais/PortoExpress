// Reads the files written by tools/export_map.py. Change both together.

export const UNIT = 0.02;
export const CELL = 10;
/** Level of the river and the sea. The quays are at 0. Also in tools/terrain.py. */
export const WATER = -2;
const MAGIC = 0x36585050;
/** Fourth colour value of fences, and of lines painted on roads outside and inside tunnels. Also in greenery.py and road_sheets.py. */
export const FENCE = 204;
/** The same for the railings of balconies, which are only drawn nearby. Also in facades.py. */
export const RAILING = 203;
/** The walls of a tunnel. They can only be seen from its own side, because another tunnel can be right behind them. */
export const TUNNEL_WALL = 132;
/** The ceiling of a tunnel, after tools/tunnels.ts has painted it. */
export const TUNNEL_CEILING = 129;
/** Grass, and bare earth, behind the kerb of a road. See tools/kerbs.ts. */
export const VERGE = 253, EARTH = 254;
/** Landmarks: windows from 205, then iron, stone and roofs. The numbers in FINE are small details. See tools/model_kit.py. */
export const isLandmark = (code: number) => code >= 205 && code <= 235;
export const FINE = [221, 226, 231];
export const isMarking = (code: number) => code === 250 || code === 120;

export interface MeshData {
  position: Int16Array; // x, y, z, and a fourth number: distance along the wall for buildings, slope for the ground
  color: Uint8Array; // linear r, g, b, seed
  index: Uint16Array | Uint32Array;
}

/** Four numbers per point that say how the wall it belongs to is painted. See tools/facades.py. */
export interface FacadeData {
  /** Width of the window grid in 5 cm steps, how many windows, how many floors above the first, and the style. */
  grid: Uint8Array;
  /** Which window is a door, after how many there is another one, what the ground floor is for, and a colour. */
  door: Uint8Array;
  /** Height of the first floor, height of each floor, and the ground at both ends of the grid. */
  lines: Int16Array;
}

export type Bounds = [x: number, y: number, z: number, radius: number];

export interface TileData {
  /** plain: how many of the index values come before the balconies, awnings and chimneys. */
  buildings: MeshData & FacadeData & { plain: number };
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
  /** x, y, z and a code per tree: see treeForms.ts. */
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
  /** The line around the part of the map that is open to the player: x, z, x, z, … Older maps do not have it. */
  limit?: number[];
  /** Outlines of the detailed landmarks: x, z, x, z, … Some have two, one of them for the steps. Only for the tests. */
  landmarks: { name: string; outline: number[] }[];
  /** Where motorways turn back at that line: x, z of their points. Only for the tests. */
  turns: [number, number][][];
  /** The round car park whose ramps cars can drive up: tools/car_park.py. x, z: its middle. floor, roof: heights. places: x, y, z and direction of the cars parked inside. */
  carPark?: { name: string; x: number; z: number; radius: number; floor: number; roof: number; places: [number, number, number, number][] };
  /** The line of the funicular, from the river up: x, height of the rails and z of its points. From tools/landmarks_slope.py. */
  funicular?: [number, number, number][];
  classes: string[];
  terrainGrid: number;
  /** The ground in the distance has its own grid, and uses every n-th point of it. */
  distantGrid: number;
  terrainFar: number;
  /** Tiles where the distant ground uses every grid point, because of cliffs. */
  rough: [number, number][];
  tiles: [number, number, number][];
}

/** The file has every plan once, but the graphics card needs it at every corner of a wall. */
function plans(which: ArrayLike<number>, table: Uint32Array): FacadeData {
  const n = which.length, grid = new Uint32Array(n), door = new Uint32Array(n), lines = new Uint32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const k = which[i] * 4;
    grid[i] = table[k];
    door[i] = table[k + 1];
    lines[i * 2] = table[k + 2];
    lines[i * 2 + 1] = table[k + 3];
  }
  return { grid: new Uint8Array(grid.buffer), door: new Uint8Array(door.buffer), lines: new Int16Array(lines.buffer) };
}

export function parseTile(buffer: ArrayBuffer, tileSize: number): TileData {
  const u = new Uint32Array(buffer, 0, 28);
  const f = new Float32Array(buffer, 0, 28);
  if (u[0] !== MAGIC) throw new Error('Not a tile of this game');
  const [, nBV, nBI, bWide, nGV, nGI, gWide, nSV, nSI, sWide, nWalls, nItems] = u;
  const [nFV, nFI, fWide, nRim, nCut, nTrees, plain, nPlans] = u.subarray(20);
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

  const bPosition = i16(nBV * 4), bColor = u8(nBV * 4), which = index(nBV, 0);
  const { grid, door, lines } = plans(which, take((o) => new Uint32Array(buffer, o, nPlans * 4), nPlans * 16));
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
    buildings: { position: bPosition, color: bColor, index: bIndex, grid, door, lines, plain },
    ground: { position: gPosition, color: gColor, index: gIndex },
    farGround: { position: fPosition, color: fColor, index: fIndex },
    structures: { position: sPosition, color: sColor, index: sIndex },
    buildingSphere: [f[12], f[13], f[14], f[15]],
    structureSphere: [f[16], f[17], f[18], f[19]],
    walls, cellStart, cellItems,
  };
}
