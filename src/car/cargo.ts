/**
 * Special packages travel on the roof, where the player can see how they are: the cake leans over in the corners, the
 * francesinha steams while it is hot, and the rooster lifts its head when it wakes up. Larger than life, like the birds.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cartoon, vivid } from '../city/light.ts';
import type { SpecialId } from '../game/items.ts';

/** How a special package is: 0 to 1, and whether the rooster is awake. */
export interface State { condition: number; awake: boolean }
interface Load { root: Group; update(dt: number, side: number, state: State): void }

const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x201c1a });
cartoon(material);

/** A shape in one colour. */
function piece(g: BufferGeometry, colour: string) {
  const flat = g.index ? g.toNonIndexed() : g, n = flat.getAttribute('position').count, c = vivid(new Color(colour)), hue = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) hue.set([c.r, c.g, c.b], i * 3);
  for (const name of ['uv', 'normal']) flat.deleteAttribute(name);
  return flat.setAttribute('color', new BufferAttribute(hue, 3));
}
function group(...pieces: BufferGeometry[]) {
  const g = new Group();
  if (!pieces.length) return g;
  const shape = mergeGeometries(pieces);
  shape.computeVertexNormals();
  const m = new Mesh(shape, material);
  m.castShadow = m.receiveShadow = m.userData.shadow = true;
  return g.add(m);
}
const box = (colour: string, w: number, h: number, l: number, x: number, y: number, z: number) => piece(new BoxGeometry(w, h, l).translate(x, y, z), colour);
/** Stands on height y. */
const drum = (colour: string, bottom: number, top: number, h: number, y: number, sides = 14) => piece(new CylinderGeometry(top, bottom, h, sides).translate(0, y + h / 2, 0), colour);
const ball = (colour: string, r: number, x: number, y: number, z: number, detail = 0) => piece(new IcosahedronGeometry(r, detail).translate(x, y, z), colour);
const ease = (dt: number, speed: number) => 1 - Math.exp(-speed * dt);
const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v));

/** A few small things that rise one after another, grow and disappear. much: 0 to 1. */
function rising(root: Group, count: number, make: () => BufferGeometry[]) {
  const all = Array.from({ length: count }, () => { const g = group(...make()); g.children[0].castShadow = g.children[0].userData.shadow = false; root.add(g); return g; });
  return (time: number, much: number, from: number, side: number) => {
    for (const [i, g] of all.entries()) {
      const t = (time + i / count) % 1;
      g.position.set((i % 2 ? 0.06 : -0.06) + 0.05 * Math.sin(t * 7 + i * 2) + side * 0.006 * t, from + 0.55 * t, 0.3 * t);
      g.scale.setScalar(Math.max(0.001, much * Math.sin(Math.PI * t) * (0.7 + 0.6 * t)));
      g.visible = much > 0.03;
    }
  };
}

/** Three floors, each standing on the one below, so that they lean more and more. */
function weddingCake(): Load {
  const root = group(drum('#c9ccd4', 0.4, 0.42, 0.03, 0)), floors: Group[] = [];
  let under = root, y = 0.03;
  for (const [r, h, dots] of [[0.33, 0.23, 11], [0.235, 0.2, 8], [0.145, 0.17, 6]]) {
    const around = (count: number, at: number, size: number, high: number, colour: string) => Array.from({ length: count }, (_, i) => ball(colour, size, at * Math.cos((i / count) * Math.PI * 2), high, at * Math.sin((i / count) * Math.PI * 2)));
    const floor = group(drum('#fff1dc', r, r, h, 0), drum('#f08fa6', r * 1.02, r * 1.02, h * 0.2, h * 0.42), ...around(dots, r * 0.98, 0.036, h, '#ffffff'), ...around(dots, r * 1.02, 0.03, 0.02, '#ffffff'));
    floor.position.y = y;
    under.add(floor);
    floors.push(floor);
    under = floor; y = h;
  }
  // the couple
  under.add(group(...[[-0.045, '#26262e', '#26262e'], [0.045, '#ffffff', '#5a3620']].flatMap(([x, dress, hair]) => {
    const at = x as number;
    return [piece(new CylinderGeometry(at > 0 ? 0.018 : 0.028, at > 0 ? 0.05 : 0.026, 0.12, 7).translate(at, y + 0.06, 0), dress as string), ball('#eebf9a', 0.029, at, y + 0.145, 0, 1), piece(new IcosahedronGeometry(0.03, 0).scale(1, 0.7, 1).translate(at, y + 0.163, 0), hair as string)];
  })));
  let lean = 0, speed = 0, fallen = 0;
  return { root, update(dt, side, { condition }) {
    // it swings a little, and what has slid stays where it is
    if (Math.abs(side) > 5) fallen += (Math.sign(side) * (1 - condition) * 0.24 - fallen) * ease(dt, 2.5);
    fallen = clamp(fallen, (1 - condition) * 0.24);
    speed += ((clamp(side, 14) * 0.011 + fallen - lean) * 90 - speed * 7) * dt;
    lean = clamp(lean + speed * dt, 0.38);
    for (const [i, f] of floors.entries()) f.rotation.z = lean * [0.25, 0.8, 1][i];
  } };
}

/** On its plate, with an egg on top, chips around it and sauce over everything. */
function francesinha(): Load {
  const chips = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 13) * Math.PI * 2 + (i % 3) * 0.12, r = 0.31 + 0.02 * (i % 2);
    return piece(new BoxGeometry(0.042, 0.042, 0.2).rotateX(0.16 * ((i % 3) - 1)).rotateY(a * 2.3).translate(r * Math.cos(a), 0.085 + 0.02 * (i % 2), r * Math.sin(a)), i % 2 ? '#f4c84a' : '#ffdc6e');
  });
  const root = group(drum('#fffaf0', 0.36, 0.45, 0.04, 0, 18), drum('#d9731c', 0.4, 0.4, 0.02, 0.035, 18), box('#f0ae4a', 0.4, 0.2, 0.36, 0, 0.15, 0), box('#de7a26', 0.43, 0.05, 0.39, 0, 0.255, 0),
    ...[[-0.216, 0.05], [-0.216, -0.11], [0.216, 0], [0.216, 0.13]].map(([x, z]) => box('#de7a26', 0.02, 0.13, 0.07, x, 0.18, z)), ...[-0.12, 0.02, 0.13].map((x) => box('#de7a26', 0.07, 0.12, 0.02, x, 0.185, 0.194)),
    piece(new CylinderGeometry(0.15, 0.16, 0.022, 9).scale(1, 1, 0.86).translate(0.01, 0.29, 0), '#fffdf7'), piece(new IcosahedronGeometry(0.066, 1).scale(1, 0.75, 1).translate(0, 0.305, 0), '#ffb21e'), ...chips);
  const steam = rising(root, 4, () => [ball('#ffffff', 0.07, 0, 0, 0, 1)]);
  let time = 0;
  return { root, update(dt, side, { condition }) { time += dt * 0.75; steam(time, Math.max(0, Math.min(1, (condition - 0.62) / 0.3)), 0.36, side); } };
}

/** In a basket of straw. Asleep, its head lies on its chest. */
function rooster(): Load {
  const root = group(drum('#b98545', 0.27, 0.34, 0.2, 0, 12), drum('#8a5c2c', 0.355, 0.355, 0.045, 0.18, 12), drum('#8a5c2c', 0.305, 0.31, 0.03, 0.08, 12), drum('#f2cf6b', 0.3, 0.24, 0.05, 0.215, 9),
    ...[0.5, 1.7, 2.6, 4, 5.3].map((a) => piece(new BoxGeometry(0.02, 0.02, 0.2).rotateY(-a).rotateX(0.3).translate(0.3 * Math.cos(a), 0.25, 0.3 * Math.sin(a)), '#f2cf6b')),
    piece(new TorusGeometry(0.34, 0.022, 5, 12, Math.PI).scale(1, 1.55, 1).translate(0, 0.2, 0.03), '#8a5c2c'));
  const body = group(piece(new IcosahedronGeometry(1, 1).scale(0.17, 0.155, 0.225).rotateX(0.25).translate(0, 0.36, 0.02), '#b5432a'), piece(new IcosahedronGeometry(1, 0).scale(0.125, 0.13, 0.12).translate(0, 0.39, -0.13), '#e79a35'),
    ...[-1, 1].map((s) => piece(new IcosahedronGeometry(1, 0).scale(0.045, 0.1, 0.16).rotateX(0.3).translate(s * 0.165, 0.37, 0.05), '#7d2a20')),
    ...[[-0.06, 0.2], [0, 0], [0.06, -0.2]].flatMap(([x, turn], i) => [piece(new BoxGeometry(0.05, 0.26, 0.05).rotateX(0.55).rotateY(turn).translate(x, 0.5, 0.24), i % 2 ? '#2f7d6a' : '#1f4f58'), piece(new BoxGeometry(0.045, 0.17, 0.045).rotateX(1.75).rotateY(turn).translate(x * 1.5, 0.585, 0.37), i % 2 ? '#1f4f58' : '#2f7d6a')]));
  const neck = group(piece(new CylinderGeometry(0.06, 0.115, 0.17, 8).translate(0, 0.07, 0), '#e79a35'), ball('#e79a35', 0.082, 0, 0.18, -0.01, 1), piece(new ConeGeometry(0.03, 0.1, 5).rotateX(-Math.PI / 2).translate(0, 0.175, -0.12), '#f6d34a'),
    ...[[-0.055, 0.262, 0.05], [0, 0.282, 0.066], [0.055, 0.262, 0.05]].map(([z, y, h]) => box('#d8232a', 0.026, h + 0.03, 0.05, 0, y, z)), box('#d8232a', 0.03, 0.07, 0.03, 0, 0.105, -0.085));
  const open = group(...[-1, 1].flatMap((s) => [ball('#ffffff', 0.027, s * 0.066, 0.2, -0.045), ball('#26262e', 0.016, s * 0.084, 0.203, -0.055)])), shut = group(...[-1, 1].map((s) => box('#7a3a14', 0.012, 0.012, 0.05, s * 0.079, 0.19, -0.045)));
  neck.add(open, shut);
  neck.position.set(0, 0.42, -0.14);
  body.add(neck);
  body.rotation.y = 1.1; // so that its head shows from behind the car
  root.add(body);
  // zzz
  const dreams = rising(root, 3, () => [box('#ffffff', 0.16, 0.042, 0.03, 0, 0.07, 0), box('#ffffff', 0.16, 0.042, 0.03, 0, -0.07, 0), piece(new BoxGeometry(0.17, 0.042, 0.03).rotateZ(0.75), '#ffffff')]);
  let time = 0, up = 0;
  return { root, update(dt, side, { awake }) {
    time += dt;
    up += (Number(awake) - up) * ease(dt, awake ? 14 : 3);
    open.visible = up > 0.5; shut.visible = !open.visible;
    dreams(time * 0.4, 1 - up, 0.6, side);
    // breathes calmly, or crows
    const crow = up * Math.max(0, Math.sin(time * 5)) * 0.35;
    neck.rotation.set(-1.6 * (1 - up) + 0.05 * Math.sin(time * 1.6) + crow, up * 0.5 * Math.sin(time * 2.3), 0);
    body.scale.y = 1 + 0.025 * Math.sin(time * 1.6) + 0.12 * up;
    root.rotation.z = clamp(side, 12) * 0.006;
  } };
}

/** An upright piano, with its keys to the back, where the player sees them. */
function piano(): Load {
  const wood = '#5b3019', light = '#87502b', brass = '#e2b13c';
  const black = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12].map((k) => box('#26262e', 0.042, 0.03, 0.12, -0.45 + 0.075 * k, 0.51, 0.27));
  const root = group(box(wood, 1.16, 0.98, 0.32, 0, 0.53, -0.02), box(light, 1.22, 0.045, 0.38, 0, 1.03, -0.01), box(light, 0.98, 0.3, 0.02, 0, 0.8, 0.145), box(light, 0.98, 0.3, 0.02, 0, 0.26, 0.145),
    box(wood, 1.16, 0.07, 0.26, 0, 0.445, 0.25), box('#fff8ea', 1.02, 0.03, 0.2, 0, 0.485, 0.26), ...black, ...[-1, 1].flatMap((s) => [box(wood, 0.065, 0.1, 0.26, s * 0.545, 0.51, 0.25), box(wood, 0.07, 0.4, 0.07, s * 0.52, 0.22, 0.32), box(light, 0.1, 0.05, 0.5, s * 0.52, 0.025, 0.1),
      piece(new CylinderGeometry(0.022, 0.03, 0.15, 6).translate(s * 0.36, 0.92, 0.2), brass)]), ...[-0.07, 0.07].map((x) => box(brass, 0.045, 0.02, 0.1, x, 0.07, 0.17)), box('#fffdf7', 0.3, 0.19, 0.012, 0, 0.87, 0.165),
    // straps
    ...[-0.24, 0.24].flatMap((x) => [box('#35b3a8', 0.06, 0.01, 0.4, x, 1.06, -0.01), box('#35b3a8', 0.06, 1.05, 0.012, x, 0.53, -0.187)]));
  return { root, update() { /* nothing moves on it */ } };
}

const LOADS: Record<SpecialId, () => Load> = { weddingCake, francesinha, rooster, piano };

export class Cargo {
  readonly root = new Group();
  private loads: Partial<Record<SpecialId, Load>> = {};
  /** What is on the roof now. */
  id: SpecialId | null = null;

  /** low: without shadows. */
  show(id: SpecialId | null, low: boolean) {
    if (id === this.id) return;
    this.id = id;
    this.root.clear();
    if (!id) return;
    const load = (this.loads[id] ??= LOADS[id]());
    load.root.traverse((o) => { o.castShadow = !low && !!o.userData.shadow; });
    this.root.add(load.root);
  }
  /** side: how hard the car turns, in m/s². */
  update(dt: number, side: number, state: State | null) { if (this.id && state) this.loads[this.id]!.update(Math.min(dt, 0.05), side, state); }
}
