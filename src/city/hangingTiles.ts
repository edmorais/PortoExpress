/** The lost tiles in the streets: each turns slowly above the road until somebody takes it. */
import { BoxGeometry, CanvasTexture, CircleGeometry, DataTexture, Group, Mesh, MeshBasicMaterial, SRGBColorSpace, type Scene } from 'three';
import { HUNT, type Found, type Spot, type TileId } from '../game/tiles.ts';
import { tilePicture } from '../ui/tilePictures.ts';

/** Metres: how wide a tile is, how high its middle hangs, and from where it is drawn. */
const WIDE = 1.7, HIGH = 1.9, REACH = 320, SIZE = 256;
/** Seconds in which a tile flies away. */
const LEAVES = 0.7;

export class HangingTiles {
  readonly spots: readonly Spot[];
  private surface: (x: number, z: number, y: number) => number;
  private hung = new Map<TileId, { root: Group; tile: Mesh; gone: number }>();
  private scene: Scene;
  private shape = new BoxGeometry(WIDE, WIDE, 0.16);
  private side = new MeshBasicMaterial({ color: 0x2f68b4, fog: false, toneMapped: false });
  private light = new CircleGeometry(1.8, 28).rotateX(-Math.PI / 2);
  private glow = new MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.4, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 });
  private time = 0;
  /** Never seen: with it, the graphics card gets to know the tiles before the first one comes in sight. */
  readonly sample: Mesh;

  constructor(scene: Scene, spots: readonly Spot[], surface: (x: number, z: number, y: number) => number) {
    this.scene = scene; this.spots = spots; this.surface = surface;
    const map = new DataTexture(new Uint8Array(4), 1, 1);
    map.colorSpace = SRGBColorSpace;
    map.needsUpdate = true;
    this.sample = new Mesh(this.shape, [this.side, this.side, this.glow, this.glow, new MeshBasicMaterial({ map, fog: false, toneMapped: false }), this.side]);
    this.sample.scale.setScalar(0.001); this.sample.position.y = -500; this.sample.frustumCulled = false; this.sample.visible = false;
    scene.add(this.sample);
  }

  private hang(s: Spot) {
    const root = new Group(), face = new MeshBasicMaterial({ fog: false, toneMapped: false }), tile = new Mesh(this.shape, [this.side, this.side, this.side, this.side, face, face]), light = new Mesh(this.light, this.glow), picture = new Image(SIZE, SIZE);
    picture.onload = () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
      canvas.getContext('2d')!.drawImage(picture, 0, 0, SIZE, SIZE);
      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 4;
      face.map = map;
      face.needsUpdate = true;
    };
    picture.src = `data:image/svg+xml,${encodeURIComponent(tilePicture(s.id))}`;
    root.position.set(s.x, this.surface(s.x, s.z, s.y + 1.5), s.z);
    light.position.y = 0.12;
    light.renderOrder = 27;
    root.add(tile, light);
    this.scene.add(root);
    const t = { root, tile, gone: -1 };
    this.hung.set(s.id, t);
    return t;
  }

  /** The player has taken one. */
  take(id: TileId) { const t = this.hung.get(id); if (t) t.gone = 0; }

  /** x, z: where the player is. shown: there are none during a timed run. */
  draw(dt: number, x: number, z: number, found: Found, shown: boolean) {
    this.time += dt;
    for (const s of this.spots) {
      const near = shown && Math.abs(s.x - x) < REACH && Math.abs(s.z - z) < REACH, leaving = (this.hung.get(s.id)?.gone ?? -1) >= 0;
      const t = near && (leaving || !found.includes(s.id)) ? this.hung.get(s.id) ?? this.hang(s) : this.hung.get(s.id);
      if (!t) continue;
      if (leaving && (t.gone += dt) > LEAVES) t.gone = -1;
      t.root.visible = near && (t.gone >= 0 || !found.includes(s.id));
      if (!t.root.visible) continue;
      const k = Math.max(0, t.gone) / LEAVES;
      t.tile.position.y = HIGH + 0.1 * Math.sin(this.time * 2) + 3.2 * k * k;
      t.tile.rotation.y = this.time * 1.1 + 14 * k * k;
      t.tile.scale.setScalar(Math.max(0.001, 1 - k * k * k));
      t.root.children[1].visible = t.gone < 0;
    }
  }

  /** Those that the small map shows, because they are close by. */
  around(x: number, z: number, found: Found) { return this.spots.filter((s) => Math.hypot(s.x - x, s.z - z) < HUNT.seen && !found.includes(s.id)); }
}
