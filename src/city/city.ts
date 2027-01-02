import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, Sphere, Vector3, type DirectionalLight, type Material, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import type { Ground } from './ground.ts';
import { buildingMaterial } from './facades.ts';
import { load } from './load.ts';
import { buildingShape, groundMaterial, landMaterial, railings, structureMaterials, terrainShape } from './materials.ts';
import { Pieces, sidesOf, type Part } from './pieces.ts';
import { setPoints, type Terrain } from './terrain.ts';
import { groves, treeReach, type Grove } from './trees.ts';
import { TreesInTheWay, type Seen } from './treesInTheWay.ts';
import { FENCE, FINE, RAILING, TUNNEL_WALL, UNIT, isLandmark, isMarking, parseTile, type Bounds, type Manifest, type MeshData, type TileData } from './tileFormat.ts';
import { WallMap } from './walls.ts';

const MAX_REQUESTS = 6;
/** Tiles closer than this must be ready before the car can reach them. */
export const SAFE_DISTANCE = 300;
/** Tiles further away than this share of the view show their ground in larger pieces. */
const DETAIL = 0.16, LEAST_DETAIL = 200;
/** Tiles closer than this share of the view show balconies, awnings and chimneys. */
const BALCONIES = 0.12;
/** Tiles closer than this show the bars of balconies. Further away they are only painted. */
const RAILINGS = 60;
/** Trees in tiles closer than this have more corners, and shadows. */
const CLOSE_TREES = 120;

/** What a tile draws in pieces: paint near and far, buildings, and structures. */
interface Cut { near?: Pieces; far?: Pieces; houses?: Pieces; structures?: Pieces }
interface Slot { key: string; ix: number; iz: number; x: number; z: number; state: 'none' | 'loading' | 'ready' | 'shown'; data?: TileData; group?: Group; near?: Group; far?: Group; trees?: Grove[]; plants?: Int16Array; railings?: Mesh; cut: Cut; details: boolean; retryAt: number }

/** Sorts triangles: level and sloping ones first, then upright ones, fences, painted lines, tunnel walls, landmarks, their details, and railings. Returns how many index values each part has. */
function flatFirst({ position: p, color, index }: MeshData) {
  const level = new Uint8Array(p.length / 4), slivers: number[] = [], flat: number[] = [], upright: number[] = [], fences: number[] = [], lines: number[] = [], tunnels: number[] = [], landmarks: number[] = [], details: number[] = [], railings: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 4, b = index[i + 1] * 4, c = index[i + 2] * 4;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (color[a + 3] === FENCE) fences.push(index[i], index[i + 1], index[i + 2]);
    else if (color[a + 3] === RAILING) railings.push(index[i], index[i + 1], index[i + 2]);
    else if (isLandmark(color[a + 3])) (FINE.includes(color[a + 3]) ? details : landmarks).push(index[i], index[i + 1], index[i + 2]);
    else if (isMarking(color[a + 3])) lines.push(index[i], index[i + 1], index[i + 2]);
    else if (color[a + 3] === TUNNEL_WALL) tunnels.push(index[i], index[i + 1], index[i + 2]);
    else if (Math.abs(ny) > 0.5 * Math.hypot(nx, ny, nz)) { flat.push(index[i], index[i + 1], index[i + 2]); level[index[i]] = level[index[i + 1]] = level[index[i + 2]] = 1; }
    else slivers.push(index[i], index[i + 1], index[i + 2]);
  }
  // very thin pieces of a road or ceiling can seem to stand upright. All their corners belong to level ones, and they have to stay together: see materials.ts
  for (let i = 0; i < slivers.length; i += 3) (level[slivers[i]] && level[slivers[i + 1]] && level[slivers[i + 2]] ? flat : upright).push(slivers[i], slivers[i + 1], slivers[i + 2]);
  let at = 0;
  return [flat, upright, fences, lines, tunnels, landmarks, details, railings].map((part) => { index.set(part, at); at += part.length; return part.length; });
}

/** Loads city tiles around the player and drops them again when they are far away. */
export class City {
  readonly walls: WallMap;
  private slots: Slot[];
  private loading = 0;
  private scene: Scene;
  private manifest: Manifest;
  private terrain: Terrain;
  private ground: Ground;
  viewDistance: number;
  private view = new Matrix4();
  private sides = new Float64Array(16);
  private treesInTheWay = new TreesInTheWay();
  /** Plainer trees without shadows, for weak computers. */
  simpleTrees = false;

  constructor(scene: Scene, manifest: Manifest, terrain: Terrain, ground: Ground, viewDistance: number) {
    this.ground = ground;
    this.terrain = terrain;
    this.scene = scene;
    this.manifest = manifest;
    this.viewDistance = viewDistance;
    this.walls = new WallMap(manifest.tileSize);
    this.slots = manifest.tiles.map(([ix, iz]) => ({
      key: `${ix}_${iz}`, ix, iz, x: (ix + 0.5) * manifest.tileSize, z: (iz + 0.5) * manifest.tileSize, state: 'none', cut: {}, details: false, retryAt: 0,
    }));
  }

  /** Distance from a point to the nearest edge of a tile. */
  private distance(s: Slot, x: number, z: number) {
    const h = this.manifest.tileSize / 2;
    return Math.hypot(Math.max(0, Math.abs(x - s.x) - h), Math.max(0, Math.abs(z - s.z) - h));
  }

  /** Share of the tiles within a distance that are on screen. */
  readiness(x: number, z: number, within: number) {
    const wanted = this.slots.filter((s) => this.distance(s, x, z) < within);
    return wanted.length ? wanted.filter((s) => s.state === 'shown').length / wanted.length : 1;
  }

  /** How many trees, without bushes, stand within reach of a point. */
  trees(x: number, z: number, reach: number) {
    let n = 0;
    for (const s of this.slots) {
      if (!s.plants || Math.abs(s.x - x) > this.manifest.tileSize / 2 + reach || Math.abs(s.z - z) > this.manifest.tileSize / 2 + reach) continue;
      const { plants } = s, px = (x - s.x) / UNIT, pz = (z - s.z) / UNIT, far = (reach / UNIT) ** 2;
      for (let i = 0; i < plants.length; i += 4) if ((plants[i + 3] & 3) !== 3 && (plants[i] - px) ** 2 + (plants[i + 2] - pz) ** 2 < far) n++;
    }
    return n;
  }

  /** Before every picture: no tree may hide the player's car from the camera. car: null if nobody has to see it. */
  clearView(camera: PerspectiveCamera, car: Seen | null) {
    this.treesInTheWay.look(car ? this.slots.flatMap((s) => (s.trees && this.distance(s, car.x, car.z) < 40 ? s.trees : [])) : [], camera, car);
  }

  get shown() { return this.slots.filter((s) => s.state === 'shown').length; }

  /** aheadX and aheadZ: where the player will be shortly, so those tiles load first. */
  update(x: number, z: number, aheadX: number, aheadZ: number, perFrame = 1) {
    const now = performance.now();
    let next: Slot | undefined, nextD = this.viewDistance, ready: Slot | undefined, readyD = Infinity;
    for (const s of this.slots) {
      const d = Math.min(this.distance(s, x, z), this.distance(s, aheadX, aheadZ));
      if (s.state === 'none' && d < nextD && now >= s.retryAt) { next = s; nextD = d; }
      if (s.state === 'ready' && d < readyD) { ready = s; readyD = d; }
      if (s.state === 'shown') {
        if (d > this.viewDistance + 500) this.drop(s);
        else {
          s.far!.visible = !(s.near!.visible = d < Math.max(this.viewDistance * DETAIL, LEAST_DETAIL));
          if (s.railings) s.railings.visible = d < RAILINGS;
          s.details = d < this.viewDistance * BALCONIES;
          if (s.trees) {
            const quarter = this.manifest.tileSize / 4, away = (t: Grove, px: number, pz: number) => Math.hypot(Math.max(0, Math.abs(px - t.x) - quarter), Math.max(0, Math.abs(pz - t.z) - quarter));
            for (const t of s.trees) {
              const far = Math.min(away(t, x, z), away(t, aheadX, aheadZ));
              t.full.visible = !this.simpleTrees && far < CLOSE_TREES;
              t.plain.visible = !t.full.visible && far < treeReach();
            }
          }
        }
      }
    }
    if (next && this.loading < MAX_REQUESTS) this.fetch(next);
    if (ready) {
      this.show(ready); // one tile at a time keeps every frame short
      if (perFrame > 1) this.update(x, z, aheadX, aheadZ, perFrame - 1);
    } else if (next && this.loading < MAX_REQUESTS && perFrame > 1) this.update(x, z, aheadX, aheadZ, perFrame - 1);
  }

  /** Picks the parts of the tiles that a camera sees, just before drawing. */
  look(camera: PerspectiveCamera) {
    camera.updateMatrixWorld();
    sidesOf(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), this.sides);
    const { x, z } = camera.position;
    for (const s of this.slots) if (s.state === 'shown') {
      const { near, far, houses, structures } = s.cut;
      (s.near!.visible ? near : far)?.see(this.sides, x, z, this.viewDistance, true);
      houses?.see(this.sides, x, z, this.viewDistance, s.details);
      structures?.see(this.sides, x, z, this.viewDistance, s.details);
    }
  }

  /** Lets the shadows of the sun use their own parts of the tiles. */
  shade(renderer: WebGLRenderer, sun: DirectionalLight) {
    const map = renderer.shadowMap, draw = map.render, sides = new Float64Array(16), view = new Matrix4();
    map.render = (...given) => {
      if (!map.enabled || (!map.autoUpdate && !map.needsUpdate)) return draw.apply(map, given);
      sun.shadow.updateMatrices(sun);
      sidesOf(view.multiplyMatrices(sun.shadow.camera.projectionMatrix, sun.shadow.camera.matrixWorldInverse), sides);
      const cuts = this.slots.filter((s) => s.state === 'shown');
      for (const { cut, details } of cuts) { cut.houses?.castShadows(sides, details); cut.structures?.castShadows(sides, details); }
      draw.apply(map, given);
      for (const { cut } of cuts) { cut.houses?.back(); cut.structures?.back(); }
    };
  }

  private async fetch(s: Slot) {
    s.state = 'loading';
    this.loading++;
    try {
      s.data = parseTile(await load(`${s.key}.bin`), this.manifest.tileSize);
      s.state = 'ready';
    } catch (error) {
      console.warn(`Tile ${s.key} failed, trying again soon`, error);
      s.state = 'none';
      s.retryAt = performance.now() + 2000;
    } finally {
      this.loading--;
    }
  }

  private show(s: Slot) {
    const { buildings, ground, farGround, structures, buildingSphere, structureSphere, trees } = s.data!;
    const group = new Group(), size = this.manifest.tileSize;
    const cut = (g: BufferGeometry, data: MeshData, parts: Part[], layered = false) => new Pieces(g, data.position, data.index, parts, size, UNIT, s.x, s.z, layered ? data.color : undefined);
    const land = (paint: MeshData, far: boolean) => {
      const part = new Group(), shape = this.terrain.tile(s.ix, s.iz, size, far, s.data!);
      shape.computeBoundingSphere();
      const add = (g: BufferGeometry, material: Material, order: number) => {
        const m = new Mesh<BufferGeometry, Material | Material[]>(g, material);
        g.boundingSphere = shape.boundingSphere;
        m.renderOrder = order;
        m.receiveShadow = !far;
        part.add(m);
        return m;
      };
      add(shape, terrainShape, 4);
      add(shape, landMaterial, 10);
      if (paint.index.length) {
        const g = geometry(paint, undefined, 'normal');
        add(g, groundMaterial, 5).material = [groundMaterial];
        s.cut[far ? 'far' : 'near'] = cut(g, paint, [{ count: paint.index.length, material: 0 }], true);
      }
      part.visible = far;
      return part;
    };
    s.near = land(ground, false);
    s.far = land(farGround, true);
    for (const [data, sphere, material] of [[buildings, buildingSphere, [buildingMaterial]], [structures, structureSphere, structureMaterials]] as const) {
      if (!data.index.length) continue;
      const parts = data === structures ? flatFirst(data) : [];
      const shape = geometry(data, sphere, 'along');
      if (data === buildings) {
        for (const name of ['grid', 'door', 'lines'] as const) shape.setAttribute(name, new BufferAttribute(buildings[name], 4));
      }
      const bars = parts.pop(), from = data.index.length - (bars ?? 0);
      if (bars) {
        const g = new BufferGeometry();
        for (const name of ['position', 'color']) g.setAttribute(name, shape.getAttribute(name));
        g.setIndex(new BufferAttribute(data.index.slice(from), 1));
        g.boundingSphere = shape.boundingSphere;
        s.railings = new Mesh(g, railings);
        s.railings.renderOrder = 4.5; // after the shape of the ground, before its colours
        group.add(s.railings);
      }
      const m = new Mesh(shape, [...material] as Material[]);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      if (data === buildings) {
        s.cut.houses = cut(shape, data, [{ count: buildings.plain, material: 0 }, { count: data.index.length - buildings.plain, material: 0, fine: true }]);
        const first = new Mesh(shape, [buildingShape]);
        first.renderOrder = -1;
        group.add(first);
      } else s.cut.structures = cut(shape, data, parts.map((count, i) => ({ count, material: Math.min(i, structureMaterials.length - 1), fine: i === structureMaterials.length })));
    }
    if (trees.length) {
      s.trees = groves(trees, s.x, s.z, size);
      s.plants = trees;
      for (const t of s.trees) group.add(t.full, t.plain);
    }
    for (const m of [...group.children, ...s.near.children, ...s.far.children]) {
      m.scale.setScalar(UNIT);
      m.position.set(s.x, 0, s.z);
      m.updateMatrixWorld();
      m.matrixAutoUpdate = false;
    }
    group.add(s.near, s.far);
    this.scene.add(group);
    this.walls.add(s.key, s.data!);
    this.ground.add(s.key, s.data!);
    s.group = group;
    s.data = undefined;
    s.state = 'shown';
  }

  private drop(s: Slot) {
    s.group!.traverse((m) => { if (m instanceof Mesh) m.geometry.dispose(); });
    this.scene.remove(s.group!);
    this.walls.remove(s.key);
    this.ground.remove(s.key);
    s.group = s.near = s.far = s.trees = s.plants = s.railings = undefined;
    s.cut = {};
    s.state = 'none';
  }
}

function geometry(data: MeshData, sphere?: Bounds, extra?: string) {
  const g = new BufferGeometry();
  if (extra) setPoints(g, data.position, extra);
  else g.setAttribute('position', new BufferAttribute(data.position, 4));
  g.setAttribute('color', new BufferAttribute(data.color, 4, true));
  g.setIndex(new BufferAttribute(data.index, 1));
  if (sphere) g.boundingSphere = new Sphere(new Vector3(sphere[0], sphere[1], sphere[2]).divideScalar(UNIT), sphere[3] / UNIT);
  return g;
}
