import { BufferAttribute, BufferGeometry, Group, Mesh, Sphere, Vector3, type Material, type Scene } from 'three';
import type { Ground } from './ground.ts';
import { buildingMaterial } from './facades.ts';
import { buildingShape, groundMaterial, landMaterial, railings, structureMaterials, terrainShape } from './materials.ts';
import { setPoints, type Terrain } from './terrain.ts';
import { treeMesh, treeReach } from './trees.ts';
import { FENCE, RAILING, TUNNEL_WALL, UNIT, isMarking, parseTile, type Bounds, type Manifest, type MeshData, type TileData } from './tileFormat.ts';
import { WallMap } from './walls.ts';

const MAX_REQUESTS = 6;
/** Tiles closer than this must be ready before the car can reach them. */
export const SAFE_DISTANCE = 300;
/** Tiles further away than this share of the view show their ground in larger pieces. */
const DETAIL = 0.16;
/** Tiles closer than this share of the view show balconies, awnings and chimneys. */
const BALCONIES = 0.12;
/** Tiles closer than this show the bars of balconies. Further away they are only painted. */
const RAILINGS = 60;
/** Trees in tiles closer than this have more corners, and shadows. */
const CLOSE_TREES = 120;

interface Slot { key: string; ix: number; iz: number; x: number; z: number; state: 'none' | 'loading' | 'ready' | 'shown'; data?: TileData; group?: Group; near?: Group; far?: Group; trees?: Mesh; shrubs?: Mesh; houses?: Mesh; railings?: Mesh; plain: number; retryAt: number }

/** Sorts triangles: level and sloping ones first, then upright ones, fences, painted lines, tunnel walls and railings. Returns how many index values each part has. */
function flatFirst({ position: p, color, index }: MeshData) {
  const flat: number[] = [], upright: number[] = [], fences: number[] = [], lines: number[] = [], tunnels: number[] = [], railings: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 4, b = index[i + 1] * 4, c = index[i + 2] * 4;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (color[a + 3] === FENCE) fences.push(index[i], index[i + 1], index[i + 2]);
    else if (color[a + 3] === RAILING) railings.push(index[i], index[i + 1], index[i + 2]);
    else if (isMarking(color[a + 3])) lines.push(index[i], index[i + 1], index[i + 2]);
    else if (color[a + 3] === TUNNEL_WALL) tunnels.push(index[i], index[i + 1], index[i + 2]);
    else (Math.abs(ny) > 0.5 * Math.hypot(nx, ny, nz) ? flat : upright).push(index[i], index[i + 1], index[i + 2]);
  }
  let at = 0;
  return [flat, upright, fences, lines, tunnels, railings].map((part) => { index.set(part, at); at += part.length; return part.length; });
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
      key: `${ix}_${iz}`, ix, iz, x: (ix + 0.5) * manifest.tileSize, z: (iz + 0.5) * manifest.tileSize, state: 'none', plain: 0, retryAt: 0,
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
          s.far!.visible = !(s.near!.visible = d < this.viewDistance * DETAIL);
          if (s.railings) s.railings.visible = d < RAILINGS;
          s.houses?.geometry.setDrawRange(0, d < this.viewDistance * BALCONIES ? Infinity : s.plain);
          if (s.trees) {
            s.trees.visible = !this.simpleTrees && d < CLOSE_TREES;
            s.shrubs!.visible = !s.trees.visible && d < treeReach();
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

  private async fetch(s: Slot) {
    s.state = 'loading';
    this.loading++;
    try {
      const r = await fetch(`./city/${s.key}.bin`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      s.data = parseTile(await r.arrayBuffer(), this.manifest.tileSize);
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
    const land = (paint: MeshData, far: boolean) => {
      const part = new Group(), shape = this.terrain.tile(s.ix, s.iz, size, far, s.data!);
      shape.computeBoundingSphere();
      const add = (g: BufferGeometry, material: Material, order: number) => {
        const m = new Mesh(g, material);
        g.boundingSphere = shape.boundingSphere;
        m.renderOrder = order;
        m.receiveShadow = !far;
        part.add(m);
      };
      add(shape, terrainShape, 4);
      add(shape, landMaterial, 10);
      if (paint.index.length) add(geometry(paint, undefined, 'normal'), groundMaterial, 5);
      part.visible = far;
      return part;
    };
    s.near = land(ground, false);
    s.far = land(farGround, true);
    for (const [data, sphere, material] of [[buildings, buildingSphere, buildingMaterial], [structures, structureSphere, structureMaterials]] as const) {
      if (!data.index.length) continue;
      const parts = data === structures ? flatFirst(data) : [];
      const shape = geometry(data, sphere, data === buildings ? 'along' : undefined);
      if (data === buildings) {
        for (const name of ['grid', 'door', 'lines'] as const) shape.setAttribute(name, new BufferAttribute(buildings[name], 4));
      }
      let from = 0;
      const bars = parts.pop();
      parts.forEach((n, k) => { if (n) shape.addGroup(from, n, k); from += n; });
      if (bars) {
        const g = new BufferGeometry();
        for (const name of ['position', 'color']) g.setAttribute(name, shape.getAttribute(name));
        g.setIndex(new BufferAttribute(data.index.slice(from), 1));
        g.boundingSphere = shape.boundingSphere;
        s.railings = new Mesh(g, railings);
        s.railings.renderOrder = 4.5; // after the shape of the ground, before its colours
        group.add(s.railings);
      }
      const m = new Mesh(shape, material as Material | Material[]);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      if (data === buildings) {
        s.houses = m;
        s.plain = buildings.plain;
        const first = new Mesh(shape, buildingShape);
        first.renderOrder = -1;
        group.add(first);
      }
    }
    if (trees.length) {
      s.trees = treeMesh(trees, false);
      s.shrubs = treeMesh(trees, true);
      s.trees.castShadow = true;
      group.add(s.trees, s.shrubs);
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
    s.group = s.near = s.far = s.trees = s.shrubs = s.houses = s.railings = undefined;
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
