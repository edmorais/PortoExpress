/** The garage: a room of its own, with what the player drives on a turntable. The menu around it is in index.html. */
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Fog, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, SRGBColorSpace, TorusGeometry, Vector3, type WebGLRenderer } from 'three';
import { COLOURS, SPECIAL, type ColourId } from '../car/colours.ts';
import { CarModel } from '../car/model.ts';
import type { VehicleId } from '../car/vehicles.ts';
import { dayAt, type Day, type RGB } from '../city/day.ts';
import { cartoon, light, setLight, vivid } from '../city/light.ts';
import type { Owned } from '../game/upgrades.ts';
import type { Ink } from '../ink.ts';

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
/** Light from above, from the left and from where the player looks in: there is no wall there. */
const LIGHT = new Vector3(-0.55, 1, 0.7).normalize();
const INDOORS: Day = { ...dayAt(12), from: LIGHT.toArray() as RGB, light: { rgb: rgb('#fff0d2'), k: 1.2 }, shade: { rgb: rgb('#a99cd0'), k: 0.74 }, floor: { rgb: rgb('#a094cc'), k: 0.78 }, haze: [900, 2000, 0] };

/** How far around the car one should see, in metres: across and up. */
const AROUND = [6.1, 3.9] as const;
const DISTANCE = 11, TOP = 0.1;

/** Many simple shapes in one: each with its colour. */
class Pieces {
  private points: number[] = [];
  private colours: number[] = [];
  private put(g: BufferGeometry, hex: number, m: Matrix4) {
    const flat = (g.index ? g.toNonIndexed() : g).applyMatrix4(m), p = flat.getAttribute('position').array, c = vivid(new Color(hex));
    for (let i = 0; i < p.length; i += 3) { this.points.push(p[i], p[i + 1], p[i + 2]); this.colours.push(c.r, c.g, c.b); }
  }
  /** x, z: the middle. y: the bottom. */
  box(hex: number, w: number, h: number, l: number, x: number, y: number, z: number, turn = 0, tilt = 0) {
    this.put(new BoxGeometry(w, h, l), hex, new Matrix4().makeRotationY(turn).multiply(new Matrix4().makeRotationZ(tilt)).setPosition(x, y + h / 2, z));
    return this;
  }
  tube(hex: number, r: number, h: number, x: number, y: number, z: number, { top = r, sides = 20, lie = 0 } = {}) {
    this.put(new CylinderGeometry(top, r, h, sides), hex, new Matrix4().makeRotationX(lie).setPosition(x, y + (lie ? 0 : h / 2), z));
    return this;
  }
  ring(hex: number, r: number, thick: number, x: number, y: number, z: number, flat = true) {
    this.put(new TorusGeometry(r, thick, 8, 24), hex, new Matrix4().makeRotationX(flat ? Math.PI / 2 : 0).setPosition(x, y, z));
    return this;
  }
  /** A cardboard box with tape over it. */
  parcel(w: number, h: number, l: number, x: number, y: number, z: number, turn = 0, hex = 0xc9955a) { return this.box(hex, w, h, l, x, y, z, turn).box(0xe8cf9e, Math.min(0.09, w * 0.2), h + 0.012, l + 0.012, x, y, z, turn); }

  mesh(material: MeshLambertMaterial) {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.points), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.colours), 3));
    g.computeVertexNormals();
    const m = new Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

/** One glazed tile, blue on white, that makes a pattern with its neighbours. */
function tile() {
  const c = document.createElement('canvas'), q = c.getContext('2d')!, S = 128;
  c.width = c.height = S;
  q.fillStyle = '#f3efe0'; q.fillRect(0, 0, S, S);
  q.strokeStyle = '#2c5ba8'; q.lineWidth = 6;
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S]]) { q.beginPath(); q.arc(x, y, 42, 0, 7); q.stroke(); q.beginPath(); q.arc(x, y, 18, 0, 7); q.fillStyle = '#1f4a92'; q.fill(); }
  q.fillStyle = '#2c5ba8'; q.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 18 : 46; q.lineTo(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); }
  q.fill();
  q.beginPath(); q.arc(S / 2, S / 2, 13, 0, 7); q.fillStyle = '#eebf3e'; q.fill();
  q.strokeStyle = '#c4bca6'; q.lineWidth = 3; q.strokeRect(0, 0, S, S);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const WALL = 0xeed9b4, GREY = 0x8b8794, STEEL = 0xb9bcc0, BLACK = 0x2a2830, WOOD = 0xb07a48, RED = 0xc23b2c;
const BACK = -5.2, SIDE = 8.4, HIGH = 5, DOOR = [-6.6, -1.5, 3.25] as const; // from, to, height

function room() {
  const p = new Pieces(), [from, to, top] = DOOR;
  // floor, walls and beams
  p.box(0xb8a794, 2 * SIDE, 0.2, 18, 0, -0.2, 3.8).box(WALL, from + SIDE, HIGH, 0.3, (from - SIDE) / 2, 0, BACK - 0.15).box(WALL, SIDE - to, HIGH, 0.3, (SIDE + to) / 2, 0, BACK - 0.15).box(WALL, to - from, HIGH - top, 0.3, (from + to) / 2, top, BACK - 0.15);
  for (const s of [-1, 1]) p.box(WALL, 0.3, HIGH, 18, s * (SIDE + 0.15), 0, 3.8);
  for (const x of [-7.6, -0.7, 6.8]) p.box(0xd9be93, 0.36, HIGH, 0.16, x, 0, BACK + 0.08);
  p.box(0x7d5638, 2 * SIDE, 0.3, 0.34, 0, HIGH - 0.75, BACK + 0.18);
  // the door is rolled up
  p.box(STEEL, to - from + 0.3, 0.46, 0.44, (from + to) / 2, top - 0.08, BACK + 0.2).box(GREY, to - from, 0.1, 0.08, (from + to) / 2, top - 0.2, BACK + 0.12);
  for (const x of [from, to]) p.box(GREY, 0.14, top, 0.2, x, 0, BACK + 0.08);
  // yellow lines and old stains on the floor
  for (const s of [-1, 1]) p.box(0xe6b437, 0.12, 0.012, 8.4, s * 3.7, 0, 0.6);
  p.box(0xe6b437, 7.52, 0.012, 0.12, 0, 0, -3.6);
  for (const [x, z, r] of [[-5.3, 1.6, 0.5], [-4.7, 2.2, 0.24], [4.9, 2.7, 0.42], [3.1, 4.4, 0.3], [-2.2, 4.5, 0.36]]) p.tube(0xa39280, r, 0.008, x, 0, z);

  // the street outside
  p.box(0xa9a3a6, 16, 0.1, 5, -4, -0.12, -8).box(0xd8cdb8, 16, 0.12, 1.2, -4, 0, -10.2);
  for (const [i, [hex, tall, frame]] of ([[0xe4ab3c, 5.6, 0xfff6e9], [0x4b83b8, 6.4, 0xfff6e9], [0xf0e6d2, 5.2, 0xb8472f], [0xc9553a, 6, 0xfff6e9], [0x6fa27a, 5.4, 0xfff6e9]] as const).entries()) {
    const x = -9 + i * 2.3, z = -11;
    p.box(hex, 2.26, tall, 0.4, x, 0, z).box(0xc4452a, 2.4, 0.3, 0.7, x, tall, z);
    for (const s of [-0.55, 0.55]) for (let y = 2.1; y < tall - 1; y += 1.6) {
      p.box(frame, 0.66, 1.16, 0.06, x + s, y - 0.06, z + 0.22).box(0x31506a, 0.48, 0.98, 0.04, x + s, y + 0.03, z + 0.25).box(frame, 0.05, 0.98, 0.04, x + s, y + 0.03, z + 0.27).box(BLACK, 0.8, 0.05, 0.3, x + s, y - 0.12, z + 0.34).box(BLACK, 0.8, 0.04, 0.04, x + s, y + 0.3, z + 0.48);
      for (let k = -3; k < 4; k++) p.box(BLACK, 0.025, 0.42, 0.025, x + s + k * 0.12, y - 0.1, z + 0.48);
    }
    p.box(frame, 0.8, 1.72, 0.06, x + (i % 2 ? 0.55 : -0.55), 0, z + 0.22).box(i % 2 ? 0x7a2f28 : 0x1f5b4e, 0.62, 1.6, 0.04, x + (i % 2 ? 0.55 : -0.55), 0, z + 0.25).box(frame, 0.7, 0.9, 0.06, x - (i % 2 ? 0.55 : -0.55), 0.7, z + 0.22).box(0x31506a, 0.54, 0.74, 0.04, x - (i % 2 ? 0.55 : -0.55), 0.78, z + 0.25);
  }

  // workbench, with a vice, a radio and a tool box
  p.box(WOOD, 3.7, 0.1, 0.85, 1.6, 0.86, BACK + 0.62).box(RED, 1.1, 0.84, 0.72, 0.4, 0, BACK + 0.6).box(0x7d5638, 3.5, 0.06, 0.66, 1.6, 0.22, BACK + 0.6);
  for (const x of [1.2, 3.34]) p.box(0x7d5638, 0.1, 0.86, 0.66, x, 0, BACK + 0.6);
  for (const y of [0.1, 0.35, 0.6]) p.box(0xa02d22, 0.98, 0.2, 0.03, 0.4, y, BACK + 0.97).box(STEEL, 0.4, 0.035, 0.05, 0.4, y + 0.12, BACK + 0.99);
  p.parcel(0.6, 0.36, 0.44, 1.75, 0.28, BACK + 0.6, 0.1).parcel(0.44, 0.28, 0.4, 2.6, 0.28, BACK + 0.62, -0.16);
  p.box(0x3f6fa8, 0.26, 0.2, 0.34, 0.2, 0.96, BACK + 0.72).box(0x3f6fa8, 0.36, 0.1, 0.1, 0.2, 1.12, BACK + 0.9).tube(STEEL, 0.02, 0.42, 0.2, 1.04, BACK + 1.02, { sides: 8 });
  p.box(BLACK, 0.66, 0.32, 0.18, 1.35, 0.96, BACK + 0.5).box(STEEL, 0.5, 0.03, 0.03, 1.35, 1.36, BACK + 0.5).box(0xe6b437, 0.2, 0.07, 0.02, 1.35, 1.14, BACK + 0.6);
  for (const s of [-0.19, 0.19]) p.tube(GREY, 0.105, 0.03, 1.35 + s, 1.12, BACK + 0.6, { lie: Math.PI / 2 }).box(STEEL, 0.03, 0.11, 0.03, 1.35 + s * 1.2, 1.27, BACK + 0.5);
  p.box(RED, 0.6, 0.26, 0.28, 2.5, 0.96, BACK + 0.6).box(0xa02d22, 0.62, 0.05, 0.3, 2.5, 1.2, BACK + 0.6).box(BLACK, 0.3, 0.05, 0.05, 2.5, 1.29, BACK + 0.6);
  p.tube(0x3d8f5a, 0.09, 0.22, 3.05, 0.96, BACK + 0.6).tube(0x3d8f5a, 0.09, 0.1, 3.05, 1.18, BACK + 0.6, { top: 0.02 });

  // tools on a board
  const z = BACK + 0.12;
  p.box(0x7d5638, 3.3, 1.42, 0.05, 1.55, 1.72, BACK + 0.05).box(0xdcb983, 3.18, 1.3, 0.06, 1.55, 1.78, BACK + 0.06);
  for (const [i, l] of [0.86, 0.74, 0.62, 0.5].entries()) { const x = 0.24 + i * 0.22, y = 2.94 - l; p.box(STEEL, 0.055, l - 0.16, 0.04, x, y + 0.08, z).box(STEEL, 0.15, 0.13, 0.04, x, y, z).box(STEEL, 0.15, 0.13, 0.04, x, y + l - 0.13, z).box(0xdcb983, 0.055, 0.09, 0.05, x, y + l - 0.08, z); }
  for (const [i, c] of [RED, 0xe6b437, 0x3f6fa8, 0x3d8f5a].entries()) p.box(c, 0.075, 0.24, 0.06, 1.2 + i * 0.17, 2.68, z).box(STEEL, 0.03, 0.3 + i * 0.04, 0.03, 1.2 + i * 0.17, 2.38 - i * 0.04, z);
  p.box(WOOD, 0.06, 0.62, 0.05, 2.08, 2.2, z).box(BLACK, 0.34, 0.13, 0.09, 2.08, 2.8, z).box(WOOD, 0.24, 0.2, 0.06, 2.42, 2.66, z).box(STEEL, 0.72, 0.17, 0.02, 2.76, 2.7, z, 0, -0.06);
  p.ring(BLACK, 0.17, 0.028, 2.5, 2.24, z + 0.02, false).ring(0xe07a26, 0.14, 0.03, 2.9, 2.22, z + 0.02, false);

  // shelves full of parcels
  const sx = 5.35, sz = BACK + 0.62;
  for (const x of [-1.35, 1.35]) for (const d of [-0.34, 0.34]) p.box(0x3f6fa8, 0.07, 3.1, 0.07, sx + x, 0, sz + d);
  for (const y of [0.16, 1.12, 2.08, 3.0]) p.box(STEEL, 2.8, 0.06, 0.78, sx, y, sz);
  for (const [x, y, w, h, l, turn] of [[-0.85, 0.22, 0.78, 0.6, 0.6, 0.06], [0.05, 0.22, 0.66, 0.44, 0.6, -0.05], [0.85, 0.22, 0.7, 0.72, 0.6, 0.03], [-0.95, 1.18, 0.56, 0.5, 0.52, -0.08], [-0.3, 1.18, 0.5, 0.36, 0.5, 0.1], [-0.32, 1.54, 0.4, 0.26, 0.4, -0.12], [0.62, 1.18, 0.98, 0.42, 0.6, 0.02],
    [-0.7, 2.14, 0.9, 0.34, 0.56, 0.03], [0.32, 2.14, 0.5, 0.56, 0.5, -0.06], [0.95, 2.14, 0.46, 0.4, 0.46, 0.12], [-0.5, 3.06, 0.7, 0.44, 0.56, 0.05], [0.5, 3.06, 0.62, 0.3, 0.5, -0.1]]) p.parcel(w, h, l, sx + x, y, sz, turn, y > 2.1 && x > 0.9 ? 0xb5814c : undefined);

  // tyres, an oil drum, a gas bottle and a cone
  for (const [x, zz, n] of [[-7.6, -3.9, 4], [-7.55, -2.75, 3]]) for (let i = 0; i < n; i++) p.ring(BLACK, 0.31, 0.12, x + (i % 2) * 0.05, 0.12 + i * 0.235, zz);
  p.tube(0x2c6b74, 0.33, 0.96, 7.55, 0, -3.5).ring(0x24565e, 0.335, 0.025, 7.55, 0.33, -3.5).ring(0x24565e, 0.335, 0.025, 7.55, 0.66, -3.5);
  p.tube(0xe07a26, 0.2, 0.62, 7.6, 0, -2.5).tube(0xe07a26, 0.2, 0.14, 7.6, 0.62, -2.5, { top: 0.08 }).tube(STEEL, 0.06, 0.12, 7.6, 0.76, -2.5);
  for (const [x, zz] of [[-4.5, -2.9], [-6.9, 0.2]]) p.box(0xd8591f, 0.42, 0.04, 0.42, x, 0, zz).tube(0xe0642a, 0.16, 0.24, x, 0.04, zz, { top: 0.115 }).tube(0xfff6e9, 0.115, 0.14, x, 0.28, zz, { top: 0.085 }).tube(0xe0642a, 0.085, 0.2, x, 0.42, zz, { top: 0.03 });
  // ready to load
  p.parcel(0.8, 0.5, 0.62, 5.2, 0, -1.4, 0.3).parcel(0.56, 0.4, 0.5, 5.12, 0.5, -1.36, 0.05).parcel(0.5, 0.36, 0.44, 6.05, 0, -1.1, -0.2);
  // the sign of the firm: a parcel
  p.tube(0x2b2430, 0.52, 0.05, -0.02 + 4.1, 3.86, BACK + 0.06, { lie: Math.PI / 2, sides: 32 }).tube(0xffc247, 0.47, 0.06, 4.08, 3.86, BACK + 0.07, { lie: Math.PI / 2, sides: 32 }).box(0xb5763a, 0.5, 0.4, 0.05, 4.08, 3.66, BACK + 0.1).box(0xf0dcb0, 0.09, 0.4, 0.06, 4.08, 3.66, BACK + 0.1);
  // a clock
  p.tube(BLACK, 0.27, 0.05, -1.1 + 0.02, 3.9, BACK + 0.24, { lie: Math.PI / 2 }).tube(0xfff6e9, 0.23, 0.06, -1.08, 3.9, BACK + 0.25, { lie: Math.PI / 2 }).box(BLACK, 0.025, 0.17, 0.03, -1.08, 3.9, BACK + 0.29).box(BLACK, 0.12, 0.025, 0.03, -1.03, 3.89, BACK + 0.29);
  return p;
}

export class Garage {
  private scene = new Scene();
  private camera = new PerspectiveCamera(30, 1, 0.25, 1500);
  /** Paints with a pattern have it on the roof, so for those the camera goes up. above: 1 if it should, rise: how far it is. */
  private above = 0;
  private rise = 0;
  private sun = new DirectionalLight();
  private car = new CarModel();
  private table = new Group();
  private renderer: WebGLRenderer;
  private ink: Ink;
  private stage: HTMLElement;
  /** Where the stage is on the screen. It stays the same while another menu is on top. */
  private place = new DOMRect(0, 0, innerWidth, innerHeight);
  private low = false;
  private now = new Color();
  private want = new Color();
  private hop = 9;
  private spin = 0;
  private idle = 9;
  private time = 0;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');

  /** stage: the part of the menu that leaves the car in sight. Dragging there turns it. */
  constructor(renderer: WebGLRenderer, ink: Ink, stage: HTMLElement) {
    this.renderer = renderer; this.ink = ink; this.stage = stage;
    const { scene, sun, table } = this, plain = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    cartoon(plain);
    scene.background = new Color('#8fc4e4');
    scene.fog = new Fog(0); // as in the city, so that the same shaders fit
    sun.position.copy(LIGHT).multiplyScalar(20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 45 });
    sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.03;
    const walls = room().mesh(plain);
    // tiles on the lower part of the walls
    const glazed = new MeshLambertMaterial({ map: tile() }), high = 1.4, size = 0.35;
    cartoon(glazed);
    const panel = (long: number, x: number, z: number, turn: number) => {
      const g = new PlaneGeometry(long, high), uv = g.getAttribute('uv');
      for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * Math.round(long / size), uv.getY(i) * (high / size));
      const m = new Mesh(g, glazed), edge = new Mesh(new BoxGeometry(long, 0.07, 0.05), trim);
      m.position.set(x, high / 2, z); m.rotation.y = edge.rotation.y = turn;
      edge.position.set(x, high + 0.035, z);
      m.receiveShadow = edge.receiveShadow = true;
      scene.add(m, edge);
    };
    const trim = new MeshLambertMaterial({ color: vivid(new Color(0x1f4a92)), flatShading: true });
    cartoon(trim);
    panel(DOOR[0] + SIDE, (DOOR[0] - SIDE) / 2, BACK + 0.012, 0);
    panel(SIDE - DOOR[1], (SIDE + DOOR[1]) / 2, BACK + 0.012, 0);
    panel(16, -SIDE + 0.012, 3, Math.PI / 2);
    panel(16, SIDE - 0.012, 3, -Math.PI / 2);
    // the turntable
    const disc = new Pieces().tube(0xe6b437, 2.82, TOP - 0.03, 0, 0, 0, { sides: 56 }).tube(0x77727f, 2.7, TOP, 0, 0, 0, { sides: 56 });
    for (let i = 0; i < 12; i++) disc.box(0x8b8693, 0.05, 0.01, 2.2, Math.sin((i * Math.PI) / 6) * 1.5, TOP - 0.003, Math.cos((i * Math.PI) / 6) * 1.5, (i * Math.PI) / 6);
    table.add(disc.mesh(plain), this.car.root);
    table.rotation.y = 2.62;
    this.car.root.position.y = TOP;
    scene.add(sun, sun.target, new HemisphereLight(), walls, table);
    // two lamps
    for (const x of [-2.9, 3.4]) {
      const shade = new Pieces().tube(0x1f6f78, 0.42, 0.26, x, 3.5, -2.6, { top: 0.1 }).tube(BLACK, 0.015, 2.4, x, 3.75, -2.6, { sides: 6 }).mesh(plain), bulb = new Mesh(new CylinderGeometry(0.33, 0.33, 0.03, 20), new MeshBasicMaterial({ color: '#fff3c4', fog: false }));
      bulb.position.set(x, 3.5, -2.6);
      shade.castShadow = false;
      scene.add(shade, bulb);
    }
    this.listen();
  }

  private listen() {
    const { stage } = this;
    let at: number | null = null;
    stage.addEventListener('pointerdown', (e) => { at = e.clientX; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', (e) => {
      if (at === null) return;
      const turn = (e.clientX - at) * 0.0095;
      this.table.rotation.y += turn;
      this.spin = turn * 40; this.idle = 0;
      at = e.clientX;
    });
    for (const end of ['pointerup', 'pointercancel'] as const) stage.addEventListener(end, () => { at = null; });
  }

  /** What stands on the turntable. */
  show(id: VehicleId, colour: ColourId, owned: Owned) {
    this.want.set(COLOURS[colour]);
    if (this.car.id !== id) { this.car.change(id); this.now.copy(this.want); this.hop = 0; }
    this.car.pattern(colour);
    this.above = SPECIAL[colour] ? 1 : 0;
    this.car.fit(owned);
    this.car.carry(0);
    this.car.setLowDetail(this.low);
    this.renderer.shadowMap.needsUpdate = true;
  }

  setLowDetail(low: boolean) {
    this.low = low;
    this.car.setLowDetail(low);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
  }

  /** Switches the light from that of the city to that of the garage. */
  enter() {
    setLight(INDOORS, 2000);
    this.now.copy(this.want);
    this.idle = 9; this.spin = 0; this.hop = 9; this.rise = this.above;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** turn: from the right stick, -1 to 1. */
  draw(dt: number, turn: number) {
    const { camera, table, car, stage } = this, W = innerWidth, H = innerHeight, calm = this.calm.matches;
    if (stage.offsetParent) this.place = stage.getBoundingClientRect();
    const r = this.place;
    this.time += dt; this.hop += dt;
    if (turn) { this.spin = turn * 2.6; this.idle = 0; } else this.idle += dt;
    this.spin += ((this.idle > 2.5 && !calm ? 0.16 : 0) - this.spin) * (1 - Math.exp(-(this.idle > 2.5 ? 1.5 : 4) * dt));
    if (this.idle > 0) table.rotation.y += this.spin * dt;
    this.now.lerp(this.want, 1 - Math.exp(-9 * dt));
    this.rise = calm ? this.above : this.rise + (this.above - this.rise) * (1 - Math.exp(-4 * dt));
    car.colour(this.now.getHex());
    // drops the last bit onto the turntable
    car.root.position.y = TOP + (calm ? 0 : 0.34 * Math.exp(-6.5 * this.hop) * Math.abs(Math.cos(this.hop * 11)));
    car.update(dt, { speed: 0, slope: 0, bank: 0, lift: calm ? 0 : -0.05 * Math.exp(-5 * this.hop) * Math.sin(this.hop * 16), steer: 0.3, forward: 0, side: 0, braking: false });

    // the car stands in the middle of the stage, and all of it can be seen
    const metre = Math.max(20, Math.min(r.width / AROUND[0], r.height / AROUND[1])), sway = calm ? 0 : Math.sin(this.time * 0.21) * 0.5;
    camera.fov = (2 * Math.atan(H / metre / 2 / DISTANCE) * 180) / Math.PI;
    camera.aspect = W / H;
    camera.position.set(sway, 2.75 + 2.2 * this.rise, DISTANCE);
    camera.lookAt(0, 1.05, 0);
    camera.setViewOffset(W, H, W / 2 - (r.left + r.width / 2), H / 2 - (r.top + r.height / 2), W, H);
    light.inked.value = this.low ? 0 : 1;
    if (this.low) this.renderer.render(this.scene, camera);
    else this.ink.render(this.renderer, this.scene, camera);
  }
}
