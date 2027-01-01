/**
 * Special packages travel on the roof, where the player can see how they are: the cake leans over in the corners, the
 * francesinha steams while it is hot, and the rooster lifts its head when it wakes up. Larger than life, like the birds.
 * The passenger leans out of the window, and only their luggage is on the roof.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshLambertMaterial, Object3D, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cartoon, vivid } from '../city/light.ts';
import type { SpecialId } from '../game/items.ts';

/** How a special package is: 0 to 1, and whether the rooster is awake or the bees are out. hurt: its rule is being broken. And how the car drives, and the time. */
export interface State { condition: number; awake: boolean; hurt: boolean; speed: number; forward: number; hour: number }
/** window: what is not on the roof, but in the window of the front door on the right. */
interface Load { root: Group; window?: Group; update(dt: number, side: number, state: State): void }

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

/** A barrel of old port on two blocks, with its tap to the back. Shaken, it rocks, and some of it gets away. */
function oldPort(): Load {
  const lying = (colour: string, from: number, to: number, z0: number, z1: number) => piece(new CylinderGeometry(to, from, z1 - z0, 16).rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2), colour), iron = '#3a3b42';
  const root = group(...[-0.24, 0.24].flatMap((z) => [box('#6b4423', 0.56, 0.07, 0.1, 0, 0.035, z), ...[-1, 1].map((s) => piece(new BoxGeometry(0.16, 0.1, 0.1).rotateZ(s * 0.6).translate(s * 0.2, 0.1, z), '#6b4423'))]));
  const grapes = [[-0.05, 0.06], [0, 0.06], [0.05, 0.06], [-0.026, 0.015], [0.026, 0.015], [0, -0.03]].map(([x, y]) => ball('#7a2a63', 0.032, x, y - 0.01, 0.405, 1));
  const barrel = group(lying('#a9672f', 0.222, 0.268, -0.4, -0.2), lying('#b57238', 0.268, 0.285, -0.2, 0), lying('#a9672f', 0.285, 0.268, 0, 0.2), lying('#b57238', 0.268, 0.222, 0.2, 0.4),
    ...[[-0.39, 0.235], [-0.19, 0.281], [0.19, 0.281], [0.39, 0.235]].map(([z, r]) => lying(iron, r, r, z - 0.022, z + 0.022)), lying('#dca468', 0.2, 0.2, -0.418, 0.418),
    ...grapes, piece(new BoxGeometry(0.075, 0.04, 0.012).rotateZ(0.5).translate(0.035, 0.105, 0.422), '#4f9a45'), piece(new CylinderGeometry(0.022, 0.022, 0.1, 7).rotateX(Math.PI / 2).translate(0, -0.13, 0.46), '#e2b13c'), box('#e2b13c', 0.075, 0.02, 0.02, 0, -0.1, 0.48),
    piece(new CylinderGeometry(0.04, 0.05, 0.05, 8).translate(0, 0.295, 0), '#6b4423'));
  barrel.position.y = 0.345;
  root.add(barrel);
  const drops = Array.from({ length: 7 }, () => { const g = group(ball('#8e1f4a', 0.042, 0, 0, 0)); g.children[0].castShadow = g.children[0].userData.shadow = false; root.add(g); return g; });
  let time = 0, shake = 0;
  return { root, update(dt, side, { hurt }) {
    time += dt;
    shake += (Number(hurt) - shake) * ease(dt, hurt ? 12 : 3);
    barrel.rotation.z = shake * 0.2 * Math.sin(time * 17) - clamp(side, 12) * 0.008;
    barrel.position.y = 0.345 + shake * 0.05 * Math.abs(Math.sin(time * 21));
    for (const [i, g] of drops.entries()) {
      const t = (time * 1.9 + i / drops.length) % 1, a = i * 2.4;
      g.visible = shake > 0.15;
      g.position.set(0.34 * t * Math.cos(a), 0.66 + 1.5 * t - 2 * t * t, 0.34 * t * Math.sin(a) + 0.4 * t);
      g.scale.setScalar(Math.max(0.001, shake * (1 - 0.5 * t)));
    }
  } };
}

/** A tall clock that shows the time in the city, until somebody drives too wildly. Its face looks back, to the player. */
function clock(): Load {
  const wood = '#7a3f1f', light = '#a65f2e', brass = '#e9b93f', round = (r: number, deep: number, colour: string, y: number, z: number) => piece(new CylinderGeometry(r, r, deep, 20).rotateX(Math.PI / 2).translate(0, y, z), colour);
  const root = new Group(), tall = group(box(wood, 0.4, 0.05, 0.28, 0, 0.025, 0), box(light, 0.36, 0.17, 0.24, 0, 0.13, 0), box(wood, 0.29, 0.44, 0.19, 0, 0.43, 0), box('#2a1710', 0.2, 0.37, 0.012, 0, 0.43, 0.095),
    box(light, 0.42, 0.035, 0.28, 0, 0.66, 0), box(wood, 0.37, 0.3, 0.24, 0, 0.82, 0), box(light, 0.42, 0.035, 0.28, 0, 0.98, 0), ...[-1, 1].map((s) => piece(new BoxGeometry(0.235, 0.035, 0.26).rotateZ(-s * 0.42).translate(s * 0.1, 1.035, 0), wood)),
    ball(brass, 0.036, 0, 1.11, 0, 1), ...[-1, 1].flatMap((s) => [ball(brass, 0.028, s * 0.18, 1.02, 0, 1), box(brass, 0.02, 0.26, 0.02, s * 0.165, 0.82, 0.125)]),
    round(0.142, 0.02, brass, 0.82, 0.125), round(0.125, 0.02, '#fffaf0', 0.82, 0.135),
    ...Array.from({ length: 12 }, (_, i) => piece(new BoxGeometry(0.012, i % 3 ? 0.018 : 0.032, 0.008).translate(0, 0.102, 0).rotateZ((i * Math.PI) / 6).translate(0, 0.82, 0.148), '#26262e')),
    // straps
    ...[0.3, 0.72].flatMap((y) => [box('#35b3a8', 0.4, 0.035, 0.01, 0, y, -0.126), ...[-1, 1].map((s) => box('#35b3a8', 0.01, 0.035, 0.25, s * 0.2, y, 0))]));
  const hand = (wide: number, long: number, z: number) => { const g = group(box('#26262e', wide, long, 0.008, 0, long / 2 - 0.012, 0)); g.position.set(0, 0.82, z); tall.add(g); return g; };
  const hours = hand(0.022, 0.075, 0.158), minutes = hand(0.015, 0.11, 0.168), pendulum = group(box(brass, 0.013, 0.25, 0.008, 0, -0.125, 0), piece(new CylinderGeometry(0.048, 0.048, 0.012, 14).rotateX(Math.PI / 2).translate(0, -0.26, 0), brass));
  pendulum.position.set(0, 0.595, 0.112);
  tall.add(pendulum);
  root.add(tall);
  let time = 0, wild = 0, lean = 0;
  return { root, update(dt, side, { condition, hurt, forward, hour }) {
    time += dt;
    wild += (Number(hurt) - wild) * ease(dt, hurt ? 9 : 1.5);
    lean += (clamp(forward, 12) * 0.013 - lean) * ease(dt, 7);
    tall.rotation.set(lean + 0.03 * wild * Math.sin(time * 15), 0, clamp(side, 12) * 0.007);
    pendulum.rotation.z = Math.max(-0.33, Math.min(0.33, (0.2 + 0.4 * wild) * Math.sin(time * 5.2) + wild * 0.14 * Math.sin(time * 13) + clamp(side, 12) * 0.008));
    const shown = hour + (1 - condition) * 9;
    hours.rotation.z = (-shown / 12) * Math.PI * 2;
    minutes.rotation.z = -shown * Math.PI * 2;
  } };
}

/** A hive of straw. A few bees are always around it, and after a knock all of them. */
const BEES = { all: 54, few: 8 };
function beehive(): Load {
  const rings = [0.3, 0.318, 0.31, 0.282, 0.235, 0.165, 0.08], high = 0.082;
  const root = group(box('#8a5c2c', 0.78, 0.045, 0.74, 0, 0.022, 0), ...rings.map((r, i) => drum(i % 2 ? '#d9a23c' : '#f0c25a', r, (r + (rings[i + 1] ?? 0.03)) / 2 + 0.012, high, 0.045 + i * high, 15)), ...rings.slice(0, 6).map((r, i) => piece(new TorusGeometry(r, 0.02, 5, 15).rotateX(Math.PI / 2).translate(0, 0.05 + i * high, 0), '#b27a26')),
    piece(new CylinderGeometry(0.085, 0.085, 0.05, 12).rotateX(Math.PI / 2).translate(0, 0.13, 0.3), '#2a1710'), box('#b27a26', 0.22, 0.025, 0.12, 0, 0.055, 0.36), ...[-1, 1].map((s) => box('#35b3a8', 0.01, 0.1, 0.5, s * 0.39, 0.03, 0)));
  const bee = mergeGeometries([piece(new IcosahedronGeometry(1, 1).scale(0.028, 0.027, 0.045), '#ffc62e'), piece(new CylinderGeometry(0.03, 0.03, 0.014, 8).rotateX(Math.PI / 2).translate(0, 0, -0.002), '#26262e'), piece(new CylinderGeometry(0.023, 0.023, 0.014, 8).rotateX(Math.PI / 2).translate(0, 0, 0.028), '#26262e'), ball('#26262e', 0.021, 0, 0.003, -0.045),
    ...[-1, 1].map((s) => piece(new BoxGeometry(0.06, 0.006, 0.032).rotateZ(s * 0.45).rotateY(s * 0.4).translate(s * 0.036, 0.032, 0.004), '#f4f8ff'))]);
  bee.computeVertexNormals();
  const swarm = new InstancedMesh(bee, material, BEES.all), one = new Object3D();
  swarm.instanceMatrix.setUsage(DynamicDrawUsage);
  swarm.frustumCulled = false;
  root.add(swarm);
  let time = 0, out = 0, trail = 0;
  const at = (i: number, t: number): [number, number, number] => {
    const own = (i * 0.618) % 1, wide = 0.42 + 0.14 * own + out * (0.25 + 1.5 * ((i * 0.37) % 1)), a = t * (1.5 + 1.3 * own) * (i % 2 ? 1 : -1) + i * 2.4, w = t * (2.1 + own) + i;
    return [wide * Math.cos(a) + 0.07 * Math.sin(w * 3.1), 0.38 + 0.2 * Math.sin(w) * (1 + 1.5 * out) + 0.35 * out + 0.04 * Math.sin(w * 4.3), wide * Math.sin(a) + 0.07 * Math.cos(w * 2.7) + trail * own];
  };
  return { root, update(dt, side, { awake, speed }) {
    out += (Number(awake) - out) * ease(dt, awake ? 6 : 1.6);
    time += dt * (1 + 0.7 * out);
    trail += (Math.max(0, Math.min(18, speed)) * (0.015 + 0.09 * out) - trail) * ease(dt, 3);
    for (let i = 0; i < BEES.all; i++) {
      const [x, y, z] = at(i, time), [x1, , z1] = at(i, time + 0.03);
      one.position.set(x, y, z);
      one.rotation.y = Math.atan2(x - x1, z - z1);
      one.scale.setScalar(i < BEES.few ? 1 : Math.max(0.001, Math.min(1, out * 1.6 - (i / BEES.all) * 0.5)));
      one.updateMatrix();
      swarm.setMatrixAt(i, one.matrix);
    }
    swarm.instanceMatrix.needsUpdate = true;
    root.rotation.z = clamp(side, 12) * 0.004;
  } };
}

/** Somebody on the way to a wedding: a suitcase and a present on the roof, and a large hat in the window. */
function guest(): Load {
  const root = group(box('#9a5a2c', 0.72, 0.19, 0.46, 0, 0.1, 0), ...[-0.22, 0.22].map((x) => box('#5f3417', 0.05, 0.2, 0.47, x, 0.1, 0)), box('#e2b13c', 0.14, 0.03, 0.03, 0, 0.14, 0.24),
    box('#fff6ea', 0.44, 0.27, 0.36, -0.06, 0.33, 0), box('#e8467c', 0.07, 0.276, 0.367, -0.06, 0.33, 0), box('#e8467c', 0.447, 0.276, 0.07, -0.06, 0.33, 0),
    ...[-1, 1].flatMap((s) => [piece(new IcosahedronGeometry(1, 1).scale(0.1, 0.055, 0.05).rotateZ(s * 0.5).translate(-0.06 + s * 0.085, 0.51, 0), '#e8467c'), piece(new BoxGeometry(0.05, 0.012, 0.14).rotateY(s * 0.6).translate(-0.06 + s * 0.06, 0.475, 0.1), '#c42d62')]), ball('#c42d62', 0.036, -0.06, 0.495, 0, 1));
  // the one in the window: from the sill up and out
  const window = new Group(), skin = '#f0bd94', dress = '#8f5ad0';
  const body = group(piece(new IcosahedronGeometry(1, 1).scale(0.14, 0.2, 0.125).rotateZ(-0.4).translate(0.05, 0.1, 0), dress), piece(new CylinderGeometry(0.036, 0.04, 0.09, 7).rotateZ(-0.3).translate(0.135, 0.265, 0), skin),
    piece(new CylinderGeometry(0.034, 0.04, 0.24, 7).rotateZ(0.5).rotateX(-0.9).translate(0.13, 0.08, -0.15), dress), ball(skin, 0.042, 0.1, 0.02, -0.25));
  const head = group(ball(skin, 0.112, 0, 0.09, 0, 1), piece(new IcosahedronGeometry(1, 1).scale(0.122, 0.11, 0.1).translate(0, 0.1, 0.035), '#6b3a1e'), ball('#6b3a1e', 0.06, 0, 0.06, 0.13, 1), ...[-1, 1].map((s) => ball('#26262e', 0.015, s * 0.045, 0.1, -0.103)), box('#c42d4a', 0.05, 0.016, 0.02, 0, 0.045, -0.104), ball(skin, 0.022, 0, 0.078, -0.115),
    piece(new CylinderGeometry(0.235, 0.25, 0.022, 16).translate(0, 0.17, 0), '#ffd24a'), piece(new CylinderGeometry(0.095, 0.125, 0.1, 12).translate(0, 0.225, 0), '#ffd24a'), piece(new CylinderGeometry(0.124, 0.13, 0.035, 12).translate(0, 0.195, 0), '#e8467c'),
    ...[0, 1, 2, 3, 4].map((i) => ball('#ffffff', 0.034, 0.1 + 0.045 * Math.cos(i * 1.257), 0.215 + 0.045 * Math.sin(i * 1.257), 0.095)), ball('#e8467c', 0.03, 0.11, 0.215, 0.11, 1));
  head.position.set(0.165, 0.3, 0);
  // an arm with a handkerchief, which turns at the shoulder
  const arm = group(piece(new CylinderGeometry(0.03, 0.04, 0.2, 7).translate(0, 0.1, 0), dress), piece(new CylinderGeometry(0.026, 0.03, 0.17, 7).translate(0, 0.27, 0), skin), ball(skin, 0.04, 0, 0.37, 0, 1)), cloth = group(piece(new BoxGeometry(0.015, 0.16, 0.2).translate(0, 0.05, 0.1), '#ffffff'), piece(new BoxGeometry(0.014, 0.12, 0.1).rotateX(0.5).translate(0, 0.02, 0.22), '#e6ecf5'));
  cloth.position.y = 0.4;
  arm.add(cloth);
  arm.position.set(0.14, 0.17, 0.06);
  body.add(head, arm);
  window.add(body);
  let time = 0, cheer = 0, sulk = 0, wind = 0, before = 1;
  return { root, window, update(dt, side, { condition, hurt, speed }) {
    time += dt;
    // a little better all of a sudden: that was fun
    if (condition > before + 0.02) cheer = 1;
    before = condition;
    cheer = Math.max(0, cheer - dt / 2.2);
    sulk += (Number(hurt) - sulk) * ease(dt, 5);
    wind += (clamp(speed, 25) / 25 - wind) * ease(dt, 4);
    const joy = Math.max(0, Math.min(1, (condition - 0.35) / 0.6)) * (1 - sulk);
    body.rotation.set(wind * 0.22 + 0.03 * Math.sin(time * 9) * wind, 0, clamp(side, 12) * 0.012 - 0.1 * cheer);
    body.position.y = 0.05 * cheer * Math.abs(Math.sin(time * 9));
    head.rotation.set(wind * 0.12 - 0.3 * cheer, sulk * 0.65 * Math.sin(time * 6.5), -0.08);
    // up in the air, or in the lap
    arm.rotation.set(0.25 * wind, 0, -0.5 - 1.5 * (1 - joy) + (0.14 + 0.35 * joy + 0.25 * cheer) * Math.sin(time * (4 + 3 * joy + 5 * cheer)) * (1 - sulk));
    cloth.rotation.set(0.25 * Math.sin(time * 13), 0.35 * Math.sin(time * 10), 0);
  } };
}

const LOADS: Record<SpecialId, () => Load> = { weddingCake, francesinha, rooster, piano, guest, oldPort, clock, beehive };

export class Cargo {
  readonly root = new Group();
  /** In the window of the front door on the right. */
  readonly window = new Group();
  private loads: Partial<Record<SpecialId, Load>> = {};
  /** What is on the roof now. */
  id: SpecialId | null = null;

  /** low: without shadows. */
  show(id: SpecialId | null, low: boolean) {
    if (id === this.id) return;
    this.id = id;
    this.root.clear();
    this.window.clear();
    if (!id) return;
    const load = (this.loads[id] ??= LOADS[id]());
    this.root.add(load.root);
    if (load.window) this.window.add(load.window);
    for (const g of [load.root, load.window]) g?.traverse((o) => { o.castShadow = !low && !!o.userData.shadow; });
  }
  /** side: how hard the car turns, in m/s². */
  update(dt: number, side: number, state: State | null) { if (this.id && state) this.loads[this.id]!.update(Math.min(dt, 0.05), side, state); }
}
