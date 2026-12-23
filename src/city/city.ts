import { BufferAttribute, BufferGeometry, Group, Mesh, Sphere, Vector3, type Scene } from 'three';
import { buildingMaterial, groundMaterial, structureMaterial } from './materials.ts';
import { UNIT, parseTile, type Bounds, type Manifest, type MeshData, type TileData } from './tileFormat.ts';
import { WallMap } from './walls.ts';

const MAX_REQUESTS = 6;
/** Tiles closer than this must be ready before the car can reach them. */
export const SAFE_DISTANCE = 300;

interface Slot { key: string; x: number; z: number; state: 'none' | 'loading' | 'ready' | 'shown'; data?: TileData; group?: Group; retryAt: number }

/** Loads city tiles around the player and drops them again when they are far away. */
export class City {
  readonly walls: WallMap;
  private slots: Slot[];
  private loading = 0;
  private scene: Scene;
  private manifest: Manifest;
  viewDistance: number;

  constructor(scene: Scene, manifest: Manifest, viewDistance: number) {
    this.scene = scene;
    this.manifest = manifest;
    this.viewDistance = viewDistance;
    this.walls = new WallMap(manifest.tileSize);
    this.slots = manifest.tiles.map(([ix, iz]) => ({
      key: `${ix}_${iz}`, x: (ix + 0.5) * manifest.tileSize, z: (iz + 0.5) * manifest.tileSize, state: 'none', retryAt: 0,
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
      if (s.state === 'shown' && d > this.viewDistance + 500) this.drop(s);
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
    const { buildings, ground, structures, buildingSphere, structureSphere } = s.data!;
    const group = new Group();
    if (ground.index.length) {
      const m = new Mesh(geometry(ground, [0, 0, 0, this.manifest.tileSize * 0.71]), groundMaterial);
      m.renderOrder = 5;
      m.receiveShadow = true;
      group.add(m);
    }
    for (const [data, sphere, material] of [[buildings, buildingSphere, buildingMaterial], [structures, structureSphere, structureMaterial]] as const) {
      if (!data.index.length) continue;
      const m = new Mesh(geometry(data, sphere), material);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    }
    for (const m of group.children) {
      m.scale.setScalar(UNIT);
      m.position.set(s.x, 0, s.z);
      m.updateMatrixWorld();
      m.matrixAutoUpdate = false;
    }
    this.scene.add(group);
    this.walls.add(s.key, s.data!);
    s.group = group;
    s.data = undefined;
    s.state = 'shown';
  }

  private drop(s: Slot) {
    for (const m of s.group!.children as Mesh[]) m.geometry.dispose();
    this.scene.remove(s.group!);
    this.walls.remove(s.key);
    s.group = undefined;
    s.state = 'none';
  }
}

function geometry(data: MeshData, [x, y, z, radius]: Bounds) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(data.position, 4));
  g.setAttribute('color', new BufferAttribute(data.color, 4, true));
  g.setIndex(new BufferAttribute(data.index, 1));
  g.boundingSphere = new Sphere(new Vector3(x, y, z).divideScalar(UNIT), radius / UNIT);
  return g;
}
