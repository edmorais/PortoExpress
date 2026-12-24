import { ACESFilmicToneMapping, BackSide, BasicShadowMap, Color, DirectionalLight, Fog, HemisphereLight, Mesh, PCFShadowMap, PerspectiveCamera, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer } from 'three';
import { CameraRig } from './camera.ts';
import { Autopilot } from './car/autopilot.ts';
import { CarModel } from './car/model.ts';
import { Car } from './car/physics.ts';
import { City, SAFE_DISTANCE } from './city/city.ts';
import { Ground } from './city/ground.ts';
import { FILL_GAPS, farLandMaterial, setLowDetail, smoothFences } from './city/materials.ts';
import { FULL_REACH, LOW_REACH, setTreeReach, treesSeenFrom } from './city/trees.ts';
import { Roads, Water } from './city/roads.ts';
import { Terrain } from './city/terrain.ts';
import { WATER, type Manifest } from './city/tileFormat.ts';
import { FrameLog } from './frameLog.ts';
import { Shift, seeded, type World } from './game/shift.ts';
import { Streets, type Stop, type StreetData } from './game/streets.ts';
import { Input } from './input.ts';
import { LEVELS, QualityPicker } from './quality.ts';
import { DEPOT, PLACES, position } from './places.ts';
import { address, money, firstLanguage, language, setLanguage, text } from './text/index.ts';
import { CityMap } from './ui/cityMap.ts';
import { announce, fillWords, notice, showResults, showShift, showSpeed, showStreet } from './ui/hud.ts';
import { Marker } from './ui/marker.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const STEP = 1 / 120;
const VIEW_DISTANCE = 2200;
const LOW_VIEW_DISTANCE = 1300;
const HAZE = new Color(0xe9c39c);

function recall(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
function remember(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* private browsing */ } }

const params = new URLSearchParams(location.search);
/** Remembered so a weak computer starts at the right level next time. ?quality=0 to 3 overrides it. */
const saved = Number(params.get('quality') ?? recall('quality') ?? 0);
const quality = new QualityPicker(LEVELS[saved] ? saved : 0);
setLanguage(firstLanguage(params.get('lang') ?? recall('language'), navigator.languages));
fillWords(language(), 'keyboard');
$('loading-text').textContent = text().loading;
const canvas = $<HTMLCanvasElement>('view');
const renderer = new WebGLRenderer({ canvas, antialias: !LEVELS[quality.level].low, stencil: true, powerPreference: params.has('lowpower') ? 'low-power' : 'high-performance' });
smoothFences(renderer.getContextAttributes().antialias === true);
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

const scene = new Scene();
const fog = new Fog(HAZE, 250, VIEW_DISTANCE);
scene.fog = fog;
const camera = new PerspectiveCamera(58, 1, 0.25, VIEW_DISTANCE + 1200);

// late afternoon sun from the south-west, over the sea
const SUN = new Vector3(-0.62, 0.52, 0.58).normalize();
const sun = new DirectionalLight(0xffd9a8, 3.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 400 });
sun.shadow.bias = -0.0015;
sun.shadow.normalBias = 0.12;
scene.add(sun, sun.target, new HemisphereLight(0xb9cfe6, 0x9c7f62, 1.9));

const sky = new Mesh(new SphereGeometry(1000, 24, 12), new ShaderMaterial({
  side: BackSide, fog: false, ...FILL_GAPS,
  uniforms: { haze: { value: HAZE }, high: { value: new Color(0x5f93bd) }, sun: { value: SUN } },
  vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww; }',
  fragmentShader: `varying vec3 d; uniform vec3 haze, high, sun;
    void main() {
      vec3 n = normalize(d);
      vec3 c = mix(haze, high, smoothstep(0.0, 0.55, n.y));
      c += vec3(1.0, 0.75, 0.45) * (0.35 * pow(max(dot(n, sun), 0.0), 12.0) + 2.0 * smoothstep(0.9993, 0.9997, dot(n, sun)));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
sky.renderOrder = 20;
sky.frustumCulled = false;
scene.add(sky);

const file = async (name: string) => {
  const r = await fetch(`./city/${name}`);
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r;
};

async function start() {
  const [manifest, roadData, waterData, terrainData, distantData, streetData] = await Promise.all([
    file('manifest.json').then((r) => r.json() as Promise<Manifest>),
    file('roads.bin').then((r) => r.arrayBuffer()),
    file('water.bin').then((r) => r.arrayBuffer()),
    file('terrain.bin').then((r) => r.arrayBuffer()),
    file('distant.bin').then((r) => r.arrayBuffer()),
    file('streets.json').then((r) => r.json() as Promise<StreetData>),
  ]);
  const water = new Water(waterData, manifest), terrain = new Terrain(terrainData, distantData, manifest, water), roads = new Roads(roadData, manifest.classes, terrain, water);
  const streets = new Streets(streetData, roads, manifest.origin, manifest.classes), map = new CityMap(roads, water, streets, manifest.classes), marker = new Marker();
  const surfaces = new Ground(manifest.tileSize, terrain, water, roads), city = new City(scene, manifest, terrain, surfaces, VIEW_DISTANCE);
  const land = new Mesh(terrain.far(), farLandMaterial);
  land.renderOrder = 11;
  land.frustumCulled = false;
  scene.add(land);
  const car = new Car(), model = new CarModel(), rig = new CameraRig(camera), input = new Input(), log = new FrameLog();
  scene.add(model.root, marker.root);

  const last = { x: 0, y: 0, z: 0, yaw: 0 }; // car position one physics step ago
  const dialog = (id: string) => $<HTMLDialogElement>(id), opened = () => document.querySelector<HTMLDialogElement>('dialog[open]');
  const loading = $('loading'), hud = $('hud');
  let playing = false, pilot: Autopilot | null = null, openedAt = 0;
  let shift: Shift | null = null, target: Stop | null = null, auto = params.has('auto'); // ?auto: the computer drives the shift
  let low = false, scale = 1, shadowTiles = -1, qualityChanged = false;

  /** Puts the car on the nearest road, facing along it. */
  function toRoad(x: number, z: number, yaw = car.yaw) {
    const p = roads.nearest(x, z, 60, true, car.y) ?? roads.nearest(x, z, 1500, true);
    if (!p) return;
    const along = Math.atan2(-p.dx, -p.dz);
    car.place(p.x, p.z, Math.cos(along - yaw) >= 0 ? along : along + Math.PI, p.y);
    Object.assign(last, { x: car.x, y: car.y, z: car.z, yaw: car.yaw });
    rig.snap(car.yaw);
  }

  /** Moves somewhere else, showing the loading screen until the area is ready. */
  async function travel(place: () => void) {
    playing = false;
    opened()?.close();
    loading.hidden = false;
    hud.hidden = true;
    place();
    for (;;) {
      city.update(car.x, car.z, car.x, car.z, 6);
      const ready = city.readiness(car.x, car.z, 900);
      $<HTMLProgressElement>('progress').value = ready;
      if (ready === 1) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    sizeChanged();
    draw(0, 1);
    loading.hidden = true;
    hud.hidden = false;
    before = performance.now();
    log.reset();
    playing = true;
  }

  const goTo = (id: string) => travel(() => {
    const p = position(PLACES.find((q) => q.id === id) ?? PLACES[0], manifest.origin);
    toRoad(p.x, p.z);
  });

  function applyQuality() {
    const level = LEVELS[quality.level];
    scale = Math.min(devicePixelRatio, level.low ? 1 : 1.5) * level.scale;
    if (level.low !== low) {
      low = level.low;
      setLowDetail(low);
      model.setLowDetail(low);
      city.simpleTrees = low;
      setTreeReach(low ? LOW_REACH : FULL_REACH);
      city.viewDistance = fog.far = low ? LOW_VIEW_DISTANCE : VIEW_DISTANCE;
      // at low quality, building shadows are redrawn only when the car has moved on a little
      renderer.shadowMap.autoUpdate = !low;
      renderer.shadowMap.type = low ? BasicShadowMap : PCFShadowMap;
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
      shadowTiles = -1;
    }
    sizeChanged();
  }

  function sizeChanged() {
    renderer.setPixelRatio(scale);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', sizeChanged);

  function open(id: string) {
    opened()?.close();
    input.clear();
    document.body.classList.toggle('in-shift', !!shift);
    dialog(id).showModal();
    openedAt = performance.now();
  }
  function pause() { if (playing && !opened()) open('menu'); }
  function resume() { opened()?.close(); input.clear(); before = performance.now(); log.skip(); }

  function openMap() {
    open('big-map');
    map.large($<HTMLCanvasElement>('map-view'), car, target, target ? address(target) : '', shift?.phase === 'collect');
  }

  // ---------------------------------------------------------------- the shift
  const random = params.has('seed') ? seeded(Number(params.get('seed'))) : Math.random;
  const world: World = { stops: streets.stops, landmarks: streets.landmarks, plan: (a, b) => roads.plan(a, b), random };

  async function startShift() {
    shift = null;
    aim();
    const p = position(DEPOT, manifest.origin);
    await travel(() => toRoad(p.x, p.z));
    shift = new Shift(world, car);
    aim();
    notice(text().first(text().items[shift.job.item.id]), false, 5);
  }

  /** Shows where to go now. */
  function aim() {
    target = shift && shift.phase !== 'over' ? shift.target : null;
    car.load = shift?.load ?? 0;
    marker.root.visible = !!target;
    if (!target) return;
    marker.place(target.x, target.z, (x, z) => surfaces.surface(x, z, terrain.at(x, z) + 1.5), shift!.phase === 'deliver');
    if (auto) pilot = new Autopilot(roads.route(car, target)!, 15);
  }

  function endShift() {
    if (!shift) return;
    const done = shift, best = Number(recall('best') ?? 0);
    shift = null;
    aim();
    showShift(null, car, 0);
    if (done.money > best && !auto) remember('best', String(done.money));
    showResults(done, !auto && best > 0 && done.money > best);
    open('over');
  }

  const actions: Record<string, () => void> = {
    resume, shift: startShift, end: endShift,
    free: () => { shift = null; aim(); resume(); },
    language: () => {
      setLanguage(language() === 'pt' ? 'en' : 'pt');
      remember('language', language());
      words();
    },
  };
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do], [data-place]');
    if (!b || performance.now() - openedAt < 350) return; // not a key pressed for driving
    if (b.dataset.place) goTo(b.dataset.place);
    else actions[b.dataset.do!]();
  });
  // Escape closes a dialog, except where there is a choice to make
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('cancel', (e) => { e.preventDefault(); if (!('stay' in d.dataset)) resume(); });
  $('places').append(...PLACES.map((p) => { const b = document.createElement('button'); b.dataset.place = p.id; return b; }));

  function words() {
    fillWords(language(), input.device);
    const best = Number(recall('best') ?? 0);
    $('best').textContent = best ? text().best(money(best)) : '';
  }
  words();
  const testing = params.has('drive');
  addEventListener('blur', () => { if (testing) return; pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !testing) pause(); });
  input.onDevice = words;

  // -------------------------------------------------------------- each frame
  let before = performance.now(), left = 0;

  function draw(dt: number, mix: number) {
    const x = last.x + (car.x - last.x) * mix, y = last.y + (car.y - last.y) * mix, z = last.z + (car.z - last.z) * mix, yaw = last.yaw + (car.yaw - last.yaw) * mix;
    model.root.position.set(x, y, z);
    model.root.rotation.y = yaw;
    model.root.visible = rig.view === 'chase';
    model.update(dt, { speed: car.speed, slope: car.bodySlope, bank: car.bodyBank, lift: car.lift, steer: car.steer, forward: car.forwardAcceleration, side: car.sideAcceleration, braking: input.controls.brake > 0 && car.speed > 0.3 });
    rig.update(dt, x, y + car.lift, z, car.bodySlope, yaw, car.speed, input.look, city.walls, (a, b) => surfaces.surface(a, b, y + 1.5));
    sky.position.copy(camera.position);
    treesSeenFrom(camera.position);
    // move the shadow area in whole texels, so shadow edges do not shimmer
    const texel = 180 / 2048, fx = x - Math.sin(yaw) * 45, fz = z - Math.cos(yaw) * 45;
    if (!low || shadowTiles !== city.shown || Math.hypot(sun.target.position.x - fx, sun.target.position.z - fz) > 20) {
      sun.target.position.set(Math.round(fx / texel) * texel, Math.round(y / 8) * 8, Math.round(fz / texel) * texel);
      sun.position.copy(sun.target.position).addScaledVector(SUN, 200);
      shadowTiles = city.shown;
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }

  function menuFrame(d: HTMLDialogElement) {
    const buttons = [...d.querySelectorAll('button')].filter((b) => b.offsetParent);
    if (input.menuStep) {
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(i + input.menuStep + buttons.length) % buttons.length].focus();
    }
    if (input.confirm) (document.activeElement as HTMLElement)?.click();
    else if (!('stay' in d.dataset) && (input.pressed.has('pause') || input.pressed.has('back') || (d.id === 'big-map' && input.pressed.has('map')))) resume();
  }

  function frame(now: number) {
    requestAnimationFrame(frame);
    if (!playing) return;
    const real = (now - before) / 1000;
    before = now;
    tick(real, now);
  }

  function tick(real: number, now: number) {
    const dt = Math.min(0.1, Math.max(0, real));
    input.update();
    const d = opened();
    if (d) { menuFrame(d); return; }
    if (input.pressed.has('pause')) { pause(); return; }
    if (input.pressed.has('map')) { openMap(); return; }
    if (input.pressed.has('camera')) rig.toggle();
    if (input.pressed.has('reset')) toRoad(car.x, car.z);
    if (input.pressed.has('stats')) $('stats').hidden = !$('stats').hidden;

    const ready = city.readiness(car.x, car.z, 1) === 1; // never drive into a street that is not there yet
    if (ready) {
      left += dt;
      while (left >= STEP) {
        Object.assign(last, { x: car.x, y: car.y, z: car.z, yaw: car.yaw });
        car.step(STEP, pilot ? Object.assign(input.controls, pilot.drive(car, STEP)) : input.controls, city.walls, surfaces);
        if (car.impact > 2) { input.rumble(car.impact / 15); shift?.hit(car.impact); }
        shift?.update(STEP, car);
        left -= STEP;
      }
      car.suspend(dt, surfaces);
    } else log.stalls++;

    const [x0, z0, x1, z1] = manifest.bounds;
    const ground = terrain.at(car.x, car.z);
    if ((water.at(car.x, car.z) ? car.y < WATER + 1.2 : water.pond(car.x, car.z) && car.y < ground + 0.5) && !roads.onRoad(car.x, car.z, 3)) { notice(text().splash); toRoad(car.x, car.z); }
    else if (car.x < x0 || car.z < z0 || car.x > x1 || car.z > z1) { notice(text().edge); toRoad(car.x, car.z); }
    if (shift) {
      announce(shift);
      if (shift.phase === 'over') { endShift(); return; }
      if (shift.target !== target) aim();
      marker.update(now, Math.hypot(shift.target.x - car.x, shift.target.z - car.z), shift.held);
    }

    city.update(car.x, car.z, car.x + car.vx * 8, car.z + car.vz * 8);
    if (qualityChanged) { qualityChanged = false; applyQuality(); }
    draw(dt, left / STEP);
    showSpeed(car.speed);
    showShift(shift, car, now);
    if (log.frames % 2 === 0) map.small($<HTMLCanvasElement>('minimap'), car, target, shift?.phase === 'collect');
    if (log.frames % 20 === 0) { const p = roads.nearest(car.x, car.z, 12, false, car.y); showStreet(p ? streets.of(p.edge) : ''); }

    log.add(real * 1000, city.readiness(car.x, car.z, SAFE_DISTANCE) === 1);
    if (log.recent.length === 90 && !testing) {
      if (quality.measure([...log.recent].sort((a, b) => a - b)[60])) {
        qualityChanged = true; // applied just before the next drawing, because it clears the picture
        remember('quality', String(quality.level));
      }
      log.recent.length = 0;
    }
    if (!$('stats').hidden && log.frames % 15 === 0) {
      const { triangles, calls } = renderer.info.render;
      $('stats').textContent = `${log.summary()}\n${(triangles / 1e6).toFixed(2)} M triangles, ${calls} draws\n${city.shown} tiles, quality ${quality.level}\n${car.x.toFixed(0)}, ${car.z.toFixed(0)}, height ${car.y.toFixed(1)}`;
    }
    if (pilot?.done) { Object.assign(window, { finished: true }); }
  }

  applyQuality();

  // ?drive=foz,campanha runs the autopilot between two places and records frame times
  const [from, to] = (params.get('drive') ?? '').split(',');
  if (testing) {
    const at = (id: string) => position(PLACES.find((p) => p.id === id)!, manifest.origin);
    const route = roads.route(at(from), at(to))!;
    pilot = new Autopilot(route, Number(params.get('cruise') ?? 25));
    $('stats').hidden = false;
    await travel(() => { car.place(...pilot!.start, pilot!.startYaw, roads.nearest(...pilot!.start, 20)?.y); rig.snap(car.yaw); });
  } else if (/^-?\d/.test(params.get('at') ?? '')) { // ?at=x,z,height above ground,degrees: a spot on the map, for checking
    const [x, z, y = 0, degrees = 0] = params.get('at')!.split(',').map(Number);
    await travel(() => { car.y = y + terrain.at(x, z); toRoad(x, z, (degrees * Math.PI) / 180); });
  } else if (params.has('at')) await goTo(params.get('at')!);
  else if (auto) await startShift();
  else {
    const p = position(DEPOT, manifest.origin);
    await travel(() => toRoad(p.x, p.z));
    open('start');
  }
  if (params.has('stats')) $('stats').hidden = false;
  if (import.meta.env.DEV || testing) Object.assign(window, { game: { car, roads, surfaces, terrain, city, log, renderer, rig, scene, sun, get pilot() { return pilot; }, get scale() { return scale; }, get shift() { return shift; }, set auto(on: boolean) { auto = on; pilot = null; aim(); }, streets, marker, map, startShift, tick } });
  if (!params.has('bench')) requestAnimationFrame(frame); // tools/bench.js calls tick itself
}

start().catch((error) => {
  console.error(error);
  $('loading-text').textContent = text().loadFailed;
  $('progress').hidden = true;
});
