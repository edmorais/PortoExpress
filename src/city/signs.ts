/** Draws the traffic signs around the camera, all in one go. What is on the boards comes from one small picture. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Mesh, MeshLambertMaterial, SRGBColorSpace, type Scene } from 'three';
import { cartoon } from './light.ts';
import { POLE, type Sign, type SignPosts } from './signPosts.ts';

const ACROSS = 4, DOWN = 5, CELL = 128;
const SPEEDS = [20, 30, 40, 50, 60, 70, 80, 90, 100, 120];
const RED = '#cf2c2b', BLUE = '#1f62ad', WHITE = '#f8f5ec', INK = '#23202e', METAL = [0.42, 0.45, 0.47];
/** The first cell is white, for poles and backs. */
const cellOf = (s: Sign) => (s.kind === 'speed' ? 7 + Math.max(0, SPEEDS.indexOf(s.value)) : 1 + ['stop', 'giveWay', 'noEntry', 'oneWay', 'crossing', 'roundabout'].indexOf(s.kind));
/** Outlines of the boards, from -1 to 1. Up is positive. */
const round = (n: number, turn = 0) => Array.from({ length: n }, (_, i) => [Math.cos(((i + turn) / n) * 2 * Math.PI), Math.sin(((i + turn) / n) * 2 * Math.PI)]);
const DISC = round(18), OCTAGON = round(8, 0.5), SQUARE = [[0.86, 0.86], [-0.86, 0.86], [-0.86, -0.86], [0.86, -0.86]], TRIANGLE = [[0.94, 0.78], [-0.94, 0.78], [-1, 0.68], [-0.07, -0.92], [0.07, -0.92], [1, 0.68]];
const OUTLINE: Record<Sign['kind'], number[][]> = { stop: OCTAGON, giveWay: TRIANGLE, noEntry: DISC, oneWay: SQUARE, crossing: SQUARE, roundabout: DISC, speed: DISC };
/** Half the size of a board, and how high its middle is. A little larger than real ones, to be read from a car. */
const HALF = 0.42, MIDDLE = 2.3;

function picture(): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = ACROSS * CELL; c.height = DOWN * CELL;
  g.fillStyle = WHITE; g.fillRect(0, 0, c.width, c.height);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const path = (points: number[][], size = 1) => { g.beginPath(); for (const [x, y] of points) g.lineTo(x * size * 64, -y * size * 64); g.closePath(); };
  const draw = (cell: number, back: string, paint: () => void) => {
    g.save();
    g.beginPath(); g.rect((cell % ACROSS) * CELL, Math.floor(cell / ACROSS) * CELL, CELL, CELL); g.clip();
    g.translate((cell % ACROSS + 0.5) * CELL, (Math.floor(cell / ACROSS) + 0.5) * CELL);
    g.fillStyle = back; g.fillRect(-64, -64, CELL, CELL);
    paint();
    g.restore();
  };
  const word = (text: string, size: number, colour: string, wide: number) => { g.fillStyle = colour; g.font = `800 ${size}px "Arial Narrow", Arial, sans-serif`; g.fillText(text, 0, size * 0.05, wide); };
  draw(1, WHITE, () => { g.fillStyle = RED; path(OCTAGON, 0.92); g.fill(); word('STOP', 46, WHITE, 96); });
  draw(2, RED, () => { g.fillStyle = WHITE; path([[0.62, 0.55], [-0.62, 0.55], [0, -0.52]]); g.fill(); });
  draw(3, WHITE, () => { g.fillStyle = RED; path(DISC, 0.94); g.fill(); g.fillStyle = WHITE; g.fillRect(-42, -11, 84, 22); });
  draw(4, WHITE, () => { g.fillStyle = BLUE; path(SQUARE, 0.93); g.fill(); g.fillStyle = WHITE; path([[0, 0.66], [0.42, 0.18], [0.15, 0.18], [0.15, -0.64], [-0.15, -0.64], [-0.15, 0.18], [-0.42, 0.18]]); g.fill(); });
  draw(5, WHITE, () => { // somebody walks over the stripes
    g.fillStyle = BLUE; path(SQUARE, 0.93); g.fill();
    g.fillStyle = WHITE; path([[0, 0.7], [0.72, -0.62], [-0.72, -0.62]]); g.fill();
    g.fillStyle = g.strokeStyle = INK; g.lineCap = 'round';
    g.beginPath(); g.arc(1, -21, 5.5, 0, 7); g.fill();
    g.lineWidth = 8; g.beginPath(); g.moveTo(0, -11); g.lineTo(-1, 9); g.stroke();
    g.lineWidth = 5.5; g.beginPath(); g.moveTo(-1, 9); g.lineTo(-11, 29); g.moveTo(-1, 9); g.lineTo(9, 18); g.lineTo(11, 29); g.moveTo(0, -9); g.lineTo(-10, 4); g.moveTo(0, -9); g.lineTo(10, 1); g.stroke();
    for (const x of [-32, -12, 8, 28]) g.fillRect(x - 5, 32, 12, 6);
  });
  draw(6, WHITE, () => { // three arrows chase each other
    g.fillStyle = BLUE; path(DISC, 0.94); g.fill();
    g.strokeStyle = g.fillStyle = WHITE; g.lineWidth = 11;
    for (let i = 0; i < 3; i++) {
      g.save(); g.rotate((i * 2 * Math.PI) / 3);
      g.beginPath(); g.arc(0, 0, 32, -0.1, -1.35, true); g.stroke();
      g.rotate(-1.35); g.beginPath(); g.moveTo(18, 2); g.lineTo(46, 2); g.lineTo(32, -20); g.closePath(); g.fill();
      g.restore();
    }
  });
  SPEEDS.forEach((v, i) => draw(7 + i, RED, () => { g.fillStyle = WHITE; path(DISC, 0.76); g.fill(); word(String(v), v > 99 ? 52 : 64, INK, 82); }));
  return c;
}

export class Signs {
  private posts: SignPosts;
  private mesh: Mesh<BufferGeometry, MeshLambertMaterial>;
  private at = { x: Infinity, z: Infinity };
  private reach = 260;

  constructor(scene: Scene, posts: SignPosts) {
    this.posts = posts;
    const map = new CanvasTexture(picture());
    map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
    const material = new MeshLambertMaterial({ map, vertexColors: true, flatShading: true, emissive: 0x2a2a2a, emissiveMap: map }); // signs throw light back, so they are never quite dark
    cartoon(material);
    this.mesh = new Mesh(new BufferGeometry(), material);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.setLowDetail(false);
  }

  setLowDetail(low: boolean) { this.mesh.castShadow = !low; this.reach = low ? 150 : 260; this.at.x = Infinity; }

  /** Looks again which of them stand. */
  refresh() { this.at.x = Infinity; }

  /** A sign that lies in the street, as if it stood at 0, 0 and looked towards -z. */
  fallen(s: Sign): { shape: BufferGeometry; paint: MeshLambertMaterial } { return { shape: this.shape([{ ...s, x: 0, y: 0, z: 0, dx: 0, dz: -1 }], 0), paint: this.mesh.material }; }

  update(x: number, z: number) {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 35) return;
    this.at = { x, z };
    const all = this.posts.within(x, z, this.reach + 35).filter((s) => !s.down);
    this.mesh.geometry.dispose();
    this.mesh.geometry = this.shape(all, -0.3);
    this.mesh.visible = all.length > 0;
  }

  /** foot: how high the poles begin. */
  private shape(all: Sign[], foot: number): BufferGeometry {
    const p: number[] = [], uv: number[] = [], c: number[] = [];
    const corner = (s: Sign, side: number, up: number, front: number, u: number, v: number, tint: readonly number[]) => {
      p.push(s.x - s.dz * side - s.dx * front, s.y + up, s.z + s.dx * side - s.dz * front); uv.push(u, v); c.push(...tint);
    };
    for (const s of all) {
      const cell = cellOf(s), cu = (cell % ACROSS + 0.5) / ACROSS, cv = 1 - (Math.floor(cell / ACROSS) + 0.5) / DOWN, shape = OUTLINE[s.kind];
      const blank = [0.5 / ACROSS, 1 - 0.5 / DOWN] as const;
      // the board: its picture for those who come, and bare metal behind. For them, right is where side is positive
      for (let i = 1; i + 1 < shape.length; i++) for (const front of [true, false]) for (const k of front ? [0, i, i + 1] : [0, i + 1, i]) {
        const [a, b] = shape[k];
        if (front) corner(s, a * HALF, MIDDLE + b * HALF, 0.07, cu + (a * 0.49) / ACROSS, cv + (b * 0.49) / DOWN, [1, 1, 1]); else corner(s, a * HALF, MIDDLE + b * HALF, 0.045, ...blank, METAL);
      }
      const r = 0.035;
      for (let i = 0; i < 4; i++) {
        const [a0, b0] = [[-r, -r], [r, -r], [r, r], [-r, r]][i], [a1, b1] = [[r, -r], [r, r], [-r, r], [-r, -r]][i];
        for (const [a, b, h] of [[a0, b0, foot], [a1, b1, POLE], [a1, b1, foot], [a0, b0, foot], [a0, b0, POLE], [a1, b1, POLE]]) corner(s, a, h, -b, ...blank, METAL);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3));
    g.computeVertexNormals();
    return g;
  }
}
