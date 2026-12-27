// Draws src/ui/title-city.webp, the picture inside the letters of the title: the city of the game itself as silhouettes in front of a sunset.
// Start the game with "npm run dev", open  /?at=ribeira&quiet&quality=0&traffic=0&people=0&time=21:30  and type this in the console of the browser:
//   (await import('/tools/title-city.js')).save()
import { DepthStencilFormat, DepthTexture, LinearSRGBColorSpace, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, UnsignedInt248Type, Vector2, Vector4, WebGLRenderTarget } from 'three';

/** Above the south bank, looking at Clérigos, the cathedral and the bridge. In metres: east, up and south. */
const EYE = [1900, 52, 2860], AIM = [2087, 48, 2396], FOV = 16.2;
const WIDE = 2208, HIGH = 486, FINER = 3;

const fragmentShader = /* glsl */ `varying vec2 p; uniform sampler2D shot; uniform highp sampler2D depth; uniform mat4 back; uniform vec3 eye; uniform vec2 px; uniform vec4 bridge;
vec3 at(vec2 q) { vec4 a = back * vec4(q * 2.0 - 1.0, texture2D(depth, q).r * 2.0 - 1.0, 1.0); return a.xyz / a.w; }
vec3 rgb(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
void main() {
  float down = 1.0 - p.y, d = texture2D(depth, p).r;
  vec3 a = at(p), c;
  if (d > 0.99999) {
    c = down < 0.24 ? mix(rgb(47., 127., 214.), rgb(143., 208., 240.), down / 0.24) : down < 0.36 ? mix(rgb(143., 208., 240.), rgb(255., 234., 180.), (down - 0.24) / 0.12) : mix(rgb(255., 234., 180.), rgb(255., 177., 61.), clamp((down - 0.36) / 0.12, 0.0, 1.0));
    float sun = length((p - vec2(0.262, 0.6)) * vec2(${(WIDE / HIGH).toFixed(3)}, 1.0));
    c = sun < 0.17 ? rgb(255., 251., 230.) : sun < 0.2465 ? mix(c, rgb(255., 243., 196.), 0.6) : c;
  } else if (a.y < -1.0) c = mix(rgb(255., 179., 71.), rgb(216., 68., 42.), clamp((down - 0.75) / 0.25, 0.0, 1.0));
  else {
    // which way the surface faces, from the places of the pixels beside it
    vec3 l = at(p - vec2(px.x, 0.0)), r = at(p + vec2(px.x, 0.0)), u = at(p + vec2(0.0, px.y)), b = at(p - vec2(0.0, px.y));
    vec3 n = normalize(cross(distance(a, l) < distance(a, r) ? a - l : r - a, distance(a, b) < distance(a, u) ? a - b : u - a));
    int face = n.y > 0.35 ? 2 : dot(n.xz, vec2(-0.8, 0.6)) > 0.0 ? 1 : 0; // on top, in the light, in the shade
    // the further away, the lighter
    float away = distance(a, eye), k = clamp(log(away / 260.0) / log(1500.0 / 260.0), 0.0, 1.0);
    vec3 near = rgb(94., 20., 44.), middle = rgb(150., 42., 46.), far = rgb(205., 88., 50.), last = rgb(240., 150., 72.);
    c = k < 0.33 ? mix(near, middle, k / 0.33) : k < 0.66 ? mix(middle, far, (k - 0.33) / 0.33) : mix(far, last, (k - 0.66) / 0.34);
    c *= face == 2 ? 1.16 : face == 0 ? 0.8 : 1.0;
    // lit windows
    vec3 lit = texture2D(shot, p).rgb;
    float glow = smoothstep(0.16, 0.4, min(lit.r, lit.g * 1.25) - lit.b * 0.9);
    // the bridge and the tower are darker, so that they stand out
    vec2 along = bridge.zw - bridge.xy, q = a.xz - bridge.xy;
    float t = clamp(dot(q, along) / dot(along, along), 0.0, 1.0);
    if (distance(q, along * t) < (t < 0.2 ? 5.5 : 13.0) && a.y > (t < 0.2 ? 26.0 : 4.0) && t > 0.085 && t < 1.0) { c = face == 2 ? middle : face == 0 ? rgb(58., 14., 34.) : rgb(84., 20., 42.); glow = 0.0; }
    if (abs(p.x - 0.1065) < 0.008 && p.y > 0.6 && away > 600.0 && away < 1400.0) c = face == 2 ? rgb(196., 72., 50.) : face == 0 ? rgb(122., 32., 42.) : rgb(165., 52., 47.);
    c = mix(c, rgb(255., 211., 107.), glow * 0.9);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export async function draw() {
  const { renderer, rig, scene, city, roads, streets } = window.game, camera = rig.camera, w = WIDE * FINER, h = HIGH * FINER;
  document.querySelector('dialog[open]')?.close();
  window.requestAnimationFrame = () => 0; // the game stands still after the frame that is on its way
  await new Promise((done) => setTimeout(done, 200));
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  Object.assign(camera, { aspect: WIDE / HIGH, fov: FOV, near: 40 });
  camera.updateProjectionMatrix();
  camera.position.set(...EYE); camera.lookAt(...AIM); camera.updateMatrixWorld();
  for (let i = 0; i < 160; i++) { city.update(EYE[0], EYE[2], AIM[0], AIM[2], 8); window.game.render(); await new Promise((done) => setTimeout(done, 25)); }
  for (const o of scene.children) if (o.renderOrder === 20 || (o.type === 'Group' && o.children.filter((c) => c.type === 'Group').length > 4)) o.visible = false; // the sky and the car
  // the two ends of the upper deck
  const ends = [];
  for (let e = 0; e < roads.kinds.length; e++) if (/^Ponte Luiz I .*superior/.test(streets.names[streets.name[e]] ?? '')) for (const k of [0, 1]) { const n = roads.edges[e * 2 + k] * 3; ends.push([roads.nodes[n], roads.nodes[n + 1]]); }
  let bridge = [ends[0], ends[0]];
  const long = ([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const a of ends) for (const b of ends) if (long([a, b]) > long(bridge)) bridge = [a, b];
  if (bridge[0][1] > bridge[1][1]) bridge.reverse();

  const depth = new DepthTexture(w, h, UnsignedInt248Type);
  depth.format = DepthStencilFormat;
  const shot = new WebGLRenderTarget(w, h, { stencilBuffer: true, depthTexture: depth });
  renderer.setRenderTarget(shot); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, camera);
  const sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthTest: false, depthWrite: false, fragmentShader, vertexShader: 'varying vec2 p; void main() { p = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    uniforms: { shot: { value: shot.texture }, depth: { value: depth }, back: { value: camera.matrixWorld.clone().multiply(camera.projectionMatrixInverse) }, eye: { value: camera.position }, px: { value: new Vector2(1 / w, 1 / h) }, bridge: { value: new Vector4(...bridge.flat()) } },
  }));
  sheet.frustumCulled = false;
  renderer.setRenderTarget(null); renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.render(new Scene().add(sheet), new OrthographicCamera(-1, 1, 1, -1, 0, 1));
  const small = Object.assign(document.createElement('canvas'), { width: WIDE, height: HIGH }), c = small.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.drawImage(renderer.domElement, 0, 0, WIDE, HIGH);
  return small;
}

export async function save() {
  const picture = await draw();
  Object.assign(document.createElement('a'), { download: 'title-city.webp', href: picture.toDataURL('image/webp', 0.86) }).click();
}
