import { BasicShadowMap, DirectionalLight, Fog, HemisphereLight, Mesh, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { CameraRig } from './camera.ts';
import { Autopilot } from './car/autopilot.ts';
import { CarModel } from './car/model.ts';
import { Car } from './car/physics.ts';
import { IDS, VEHICLES, type VehicleId } from './car/vehicles.ts';
import { City, SAFE_DISTANCE } from './city/city.ts';
import { Ground } from './city/ground.ts';
import { keepFlatFast } from './city/facades.ts';
import { FILL_GAPS, farLandMaterial, grainMap, setLowDetail, smoothFences } from './city/materials.ts';
import { dayAt, HOUR, onClock, pace, readHour, TIMES, WORK, workingHour, type Time } from './city/day.ts';
import { cartoonSky, lampsLit, light, moveSun, rehearse, setLight, sunward, turnLight } from './city/light.ts';
import { Lamps } from './city/lamps.ts';
import { FULL_REACH, LOW_REACH, setTreeReach, treesSeenFrom } from './city/trees.ts';
import { Limit } from './city/limit.ts';
import { Roads, Water } from './city/roads.ts';
import { Terrain } from './city/terrain.ts';
import { WATER, type Manifest } from './city/tileFormat.ts';
import { FrameLog } from './frameLog.ts';
import { Ink } from './ink.ts';
import { RULES, Shift, seeded, type ShiftEvent, type World } from './game/shift.ts';
import { Streets, type Stop, type StreetData } from './game/streets.ts';
import { Input } from './input.ts';
import { LEVELS, QualityPicker } from './quality.ts';
import { dress, Figures, lookOf } from './people/figures.ts';
import { People, type Person } from './people/people.ts';
import { Walks } from './people/walks.ts';
import { Zones } from './people/zones.ts';
import { DEPOT, LANDMARKS, PLACES, position } from './places.ts';
import type { SoundName } from './sound/recipes.ts';
import type { Moment } from './sound/sound.ts';
import { NORMAL, Speaker } from './sound/speaker.ts';
import { Ambience } from './sound/surroundings.ts';
import { Cars } from './traffic/cars.ts';
import { Lanes } from './traffic/lanes.ts';
import { Parked } from './traffic/parked.ts';
import { knock, Traffic } from './traffic/traffic.ts';
import { address, money, firstLanguage, language, setLanguage, text } from './text/index.ts';
import { CityMap, type Goal } from './ui/cityMap.ts';
import { announce, onBoard, fillWords, notice, showGarage, showResults, showShift, showSpeed, showStreet, showCustomers, showTime, showWorkshop } from './ui/hud.ts';
import { Marker } from './ui/marker.ts';
import { afterShift, counts, NOTHING, readProgress, writeProgress, type Progress } from './game/progress.ts';
import { Gps } from './game/gps.ts';
import { readFriends, type RegularId } from './game/regulars.ts';
import { comments, goodMorning, splash, Talking } from './ui/talk.ts';
import { buy, buyVan, canBuy, canBuyAny, canBuyVan, drive, fit, mayDrive, MOST_ROOM, readOwned, type UpgradeId } from './game/upgrades.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const STEP = 1 / 120;
const VIEW_DISTANCE = LEVELS[0].view;
/** The few notes that go with what happens in a shift. */
const SIGNALS: Partial<Record<ShiftEvent['type'], SoundName>> = { collected: 'collected', delivered: 'delivered', ruined: 'ruined', late: 'late', lastMinute: 'hurry', overtime: 'hurry' };

function recall(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
function remember(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* private browsing */ } }

const params = new URLSearchParams(location.search);
let progress = readProgress(recall('progress'), recall('best'));
/** ?day=3, ?savings=500, ?upgrades=all or gps,tyres1, ?car=city, hatch, estate, van or bigVan and ?regulars=4 or graca2,bia5 try things out. Nothing is saved then. */
const trial = ['day', 'savings', 'upgrades', 'regulars', 'car'].some((key) => params.has(key));
if (trial) {
  const number = (key: string, otherwise: number) => (params.has(key) ? Math.max(0, Number(params.get(key)) || 0) : otherwise);
  progress = { ...progress, days: Math.max(1, Math.floor(number('day', progress.days + 1))) - 1, savings: number('savings', progress.savings), upgrades: params.has('upgrades') ? readOwned(params.get('upgrades')!) : progress.upgrades, regulars: params.has('regulars') ? readFriends(params.get('regulars')!) : progress.regulars };
  const id = IDS.find((v) => v === params.get('car'));
  if (id) progress = { ...progress, vehicle: id, vans: mayDrive(progress, id) ? progress.vans : [...progress.vans, id] };
}
const day = () => progress.days + 1;
let fittings = fit(progress.upgrades, progress.vehicle);
function keep(p: Progress) {
  progress = p;
  fittings = fit(p.upgrades, p.vehicle);
  if (!trial) remember('progress', writeProgress(p));
}
/** The button that starts again from the first day was pressed once. */
let sure = false;
/** Remembered so a weak computer starts at the right level next time. ?quality=0 to 3 overrides it. */
const saved = Number(params.get('quality') ?? recall('quality') ?? 0);
const quality = new QualityPicker(LEVELS[saved] ? saved : 0);
/** The volume is remembered. ?quiet starts without sound, and does not remember that. */
const speaker = new Speaker(params.has('quiet') ? 0 : Number(recall('volume') ?? NORMAL));
setLanguage(firstLanguage(params.get('lang') ?? recall('language'), navigator.languages));
fillWords(language(), 'keyboard');
$('loading-text').textContent = text().loading;
/** ?time=morning, noon, dusk, night or an hour such as 18:30 stops the clock there. Speed is always measured at noon. */
const stopped = readHour(params.get('time')) ?? (params.has('drive') || params.has('bench') ? HOUR.noon : null);
let hour = stopped ?? 10;
const canvas = $<HTMLCanvasElement>('view');
/** Without transparency, the browser needs less time to put the picture on the page. */
const looks: WebGLContextAttributes = { alpha: false, antialias: !LEVELS[quality.level].low, depth: true, stencil: true, powerPreference: params.has('lowpower') ? 'low-power' : 'high-performance' };
const renderer = new WebGLRenderer({ canvas, context: canvas.getContext('webgl2', looks)!, ...looks });
keepFlatFast(canvas, renderer.getContext());
smoothFences(renderer.getContextAttributes().antialias === true);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;

const scene = new Scene();
scene.fog = new Fog(0); // only so that the shaders know the distance: the haze is in light.ts
const camera = new PerspectiveCamera(58, 1, 0.25, VIEW_DISTANCE + 1200);

// Where the sun is and its shadows. How bright and which colour everything gets is in light.ts
const sun = new DirectionalLight();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 400 });
sun.shadow.bias = -0.0015;
sun.shadow.normalBias = 0.12;
scene.add(sun, sun.target, new HemisphereLight());

const sky = cartoonSky(FILL_GAPS, grainMap.value);
scene.add(sky);

const file = async (name: string) => {
  const r = await fetch(`./city/${name}`);
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r;
};

async function start() {
  const [manifest, roadData, waterData, terrainData, distantData, walkData, streetData] = await Promise.all([
    file('manifest.json').then((r) => r.json() as Promise<Manifest>),
    file('roads.bin').then((r) => r.arrayBuffer()),
    file('water.bin').then((r) => r.arrayBuffer()),
    file('terrain.bin').then((r) => r.arrayBuffer()),
    file('distant.bin').then((r) => r.arrayBuffer()),
    file('walks.bin').then((r) => r.arrayBuffer()),
    file('streets.json').then((r) => r.json() as Promise<StreetData>),
  ]);
  const water = new Water(waterData, manifest), terrain = new Terrain(terrainData, distantData, manifest, water), roads = new Roads(roadData, manifest.classes, terrain, water);
  const limit = new Limit(manifest), streets = new Streets(streetData, roads, manifest.origin, manifest.classes), map = new CityMap(roads, water, streets, manifest.classes, limit), markers = Array.from({ length: Math.max(...RULES.rounds.flat()) + MOST_ROOM }, () => new Marker());
  const surfaces = new Ground(manifest.tileSize, terrain, water, roads), city = new City(scene, manifest, terrain, surfaces, VIEW_DISTANCE);
  const land = new Mesh(terrain.far(), farLandMaterial);
  land.renderOrder = 11;
  land.frustumCulled = false;
  scene.add(land);
  const car = new Car(), model = new CarModel(), rig = new CameraRig(camera), input = new Input(), log = new FrameLog();
  scene.add(model.root, ...markers.map((m) => m.root));
  let low = false, scale = 1, shadowTiles = -1, qualityChanged = false, rehearsed = false;
  const ink = new Ink();
  city.shade(renderer, sun);
  const lanes = new Lanes(roads, limit, city.walls), traffic = new Traffic(lanes, surfaces, params.has('seed') ? seeded(Number(params.get('seed'))) : Math.random), others = new Cars(scene);
  /** The player's car, as the other drivers see it. */
  const me = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8, turn: 0, horn: false };
  const lamps = new Lamps(scene, roads, terrain, city.walls, manifest.classes);
  const crowds = [...PLACES, ...LANDMARKS].map((p) => ({ ...position(p, manifest.origin), many: 1 }));
  const people = new People(new Walks(lanes, surfaces, city.walls, water, limit, new Zones(walkData, terrain)), surfaces, city.walls, crowds, params.has('seed') ? seeded(Number(params.get('seed')) + 1) : Math.random), figures = new Figures(scene);
  traffic.people = people.onRoad;
  const parked = new Parked(lanes, surfaces, city.walls, limit, [position(DEPOT, manifest.origin)]);
  // the churches that ring, each with a bell of its own
  speaker.place(([['se', 0.84], ['clerigos', 1.12], ['marques', 1], ['camara', 1.26]] as const).map(([id, pitch]) => ({ ...position(LANDMARKS.find((l) => l.id === id)!, manifest.origin), pitch })));
  const ambience = new Ambience(roads, water, (x, z, reach) => city.trees(x, z, reach));
  /** What there is to hear since the last frame. */
  const heard: Moment = { ear: { x: 0, z: 0, rx: 1, rz: 0, inside: false }, car, throttle: 0, brake: 0, handbrake: false, horn: false, impact: 0, struck: 'wall', touching: false, others: traffic.cars, people: people.all, cries: [], around: ambience.now, mix: dayAt(hour).mix };
  function listen(): Moment {
    const e = camera.matrixWorld.elements, c = input.controls;
    Object.assign(heard.ear, { x: camera.position.x, z: camera.position.z, rx: e[0], rz: e[2], inside: rig.view === 'bonnet' });
    ambience.update(car.x, car.z, car.y);
    return Object.assign(heard, { throttle: c.throttle, brake: c.brake, handbrake: c.handbrake, horn: input.horn, cries: people.cries.map(({ x, z, look }) => { const who = dress(look); return { x, z, high: who.woman || who.child, pitch: who.child ? 1.22 : who.old ? 0.94 : 1 }; }) });
  }
  let lightHour = -1, shadowHour = -1;
  /** Changes the hour, and with it the light, the lamps, the sounds, and how many people and cars are out. */
  function setHour(h: number, now = false) {
    hour = onClock(h);
    moveSun(hour);
    if (!now && Math.abs(hour - lightHour) < 0.01) return; // the colours change too slowly to see that
    const day = dayAt(hour);
    setLight(day, city.viewDistance);
    lamps.on = lampsLit();
    people.busy = day.people;
    traffic.busy = day.cars;
    heard.mix = day.mix;
    lightHour = hour;
  }
  const setTime = (t: Time) => setHour(HOUR[t], true);
  setHour(hour, true);
  /** T while driving around: hurries to the next time of day. */
  let hurry: Time | null = null;
  /** Lets time pass. */
  function passTime(dt: number) {
    if (shift && stopped === null) { hurry = null; setHour(workingHour(shift.left, RULES.length)); return; }
    if (hurry) {
      const left = onClock(HOUR[hurry] - hour), step = Math.min(left, dt * 2.5);
      setHour(hour + step);
      if (left - step < 0.001) hurry = null;
    } else if (stopped === null) setHour(hour + dt * pace(hour, RULES.length));
  }
  /** Draws the city as it is now. */
  function render() {
    city.look(camera);
    lamps.update(renderer, camera, [car, ...traffic.cars], city.shown);
    light.inked.value = low ? 0 : 1;
    if (low) renderer.render(scene, camera);
    else ink.render(renderer, scene, camera);
  }

  const last = { x: 0, y: 0, z: 0, yaw: 0 }; // car position one physics step ago
  const dialog = (id: string) => $<HTMLDialogElement>(id), opened = () => document.querySelector<HTMLDialogElement>('dialog[open]');
  const loading = $('loading'), hud = $('hud');
  let playing = false, pilot: Autopilot | null = null, openedAt = 0;
  let shift: Shift | null = null, target: Stop | null = null, auto = params.has('auto'); // ?auto: the computer drives the shift

  /** Puts the car in the right lane of the nearest road, facing along it. */
  function toRoad(x: number, z: number, yaw = car.yaw) {
    const p = roads.nearest(x, z, 60, true, car.y) ?? roads.nearest(x, z, 1500, true);
    if (!p) return;
    const ahead = Math.atan2(-p.dx, -p.dz), e = p.edge, back = roads.allows(e, roads.edges[e * 2]) && (roads.oneWay(e) || Math.cos(ahead - yaw) >= 0) ? 0 : 1;
    const run = e * 2 + back, right = lanes.offset(run, lanes.lanes(run) - 1) * (back ? -1 : 1);
    car.place(p.x - p.dz * right, p.z + p.dx * right, ahead + back * Math.PI, p.y);
    traffic.clear(car.x, car.z, 9);
    Object.assign(last, { x: car.x, y: car.y, z: car.z, yaw: car.yaw });
    rig.snap(car.yaw);
  }

  /** Moves somewhere else, showing the loading screen until the area is ready. */
  async function travel(place: () => void) {
    playing = speaker.playing = false;
    opened()?.close();
    loading.hidden = false;
    hud.hidden = true;
    place();
    for (;;) {
      city.update(car.x, car.z, car.x, car.z, 6);
      const ready = city.readiness(car.x, car.z, Math.min(900, city.viewDistance)); // tiles beyond the view never load
      $<HTMLProgressElement>('progress').value = ready;
      if (ready === 1) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    sizeChanged();
    parked.update(car.x, car.z, city.shown);
    traffic.fill(Object.assign(me, { x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: 0, vz: 0, turn: 0 }));
    people.fill(me);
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
    const changed = level.low !== low || level.view !== city.viewDistance;
    city.viewDistance = level.view;
    traffic.most = Math.min(100, Number(params.get('traffic') ?? (testing || auto ? 0 : level.cars)));
    parked.reach = traffic.most ? level.parked : 0;
    people.most = Math.min(130, Number(params.get('people') ?? (testing || auto ? 0 : level.people)));
    people.reach = level.low ? 90 : 120;
    if (level.low !== low) {
      low = level.low;
      setLowDetail(low);
      model.setLowDetail(low);
      others.setLowDetail(low);
      figures.setLowDetail(low);
      lamps.setLowDetail(low);
      city.simpleTrees = low;
      setTreeReach(low ? LOW_REACH : FULL_REACH);
      // at low quality, building shadows are redrawn only when the car has moved on a little
      renderer.shadowMap.autoUpdate = !low;
      renderer.shadowMap.type = low ? BasicShadowMap : PCFShadowMap;
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
      shadowTiles = -1;
    }
    if (changed) { setHour(hour, true); rehearsed = false; } // the haze ends where the city ends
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
    speaker.playing = false;
    input.clear();
    document.body.classList.toggle('in-shift', !!shift);
    dialog(id).showModal();
    openedAt = performance.now();
  }
  function pause() { if (playing && !opened()) open('menu'); }
  function resume() { opened()?.close(); input.clear(); before = performance.now(); log.skip(); }

  function openMap() {
    open('big-map');
    drawMap();
  }
  function drawMap() {
    if (fittings.gps) gps.update(0, car, target);
    map.large($<HTMLCanvasElement>('map-view'), car, goals(), gps.path);
    $('map-hint').textContent = `${gps.path.length ? text().mapRoute : target ? text().mapHint : ''} ${choice() ? text().mapChoose[input.device] : ''}`;
  }
  /** Where one can go now. */
  function goals(): Goal[] {
    if (!shift || shift.phase === 'over') return [];
    if (shift.phase === 'collect') return [{ ...shift.target, number: 0, aimed: true, collect: true, label: address(shift.target) }];
    return shift.jobs.map((j) => ({ x: j.to.x, z: j.to.z, number: choice() ? j.number : 0, aimed: j === shift!.job, collect: false, label: address(j.to) }));
  }
  const choice = () => shift?.phase === 'deliver' && shift.jobs.length > 1;
  /** Points the arrow at another package, if a key for it was pressed. */
  function choose() {
    const number = (['one', 'two', 'three', 'four', 'five', 'six'] as const).findIndex((a) => input.pressed.has(a)) + 1;
    if (!choice() || (!number && !input.pressed.has('next'))) return false;
    shift!.choose(number || undefined);
    return true;
  }
  $('map-view').addEventListener('click', (e) => {
    const number = choice() && map.spotAt(e.offsetX, e.offsetY);
    if (number) { shift!.choose(number); drawMap(); }
  });

  // ---------------------------------------------------------------- the shift
  const random = params.has('seed') ? seeded(Number(params.get('seed'))) : Math.random;
  const world: World = { stops: streets.stops, landmarks: streets.landmarks, regulars: streets.regulars, plan: (a, b) => roads.plan(a, b), random };

  const gps = new Gps((a, b) => roads.plan(a, b));
  const talking = new Talking(() => speaker.jingle('talk'));
  /** What was bought since the last shift. */
  let bought: Parameters<typeof goodMorning>[1] = [];
  /** The regular customer who waits at the door. */
  let host: { id: RegularId; person: Person | null; wait: number } | null = null;
  function welcome(dt: number) {
    const job = shift?.phase === 'deliver' ? shift.jobs.find((j) => j.to.regular) : null, id = job?.to.regular;
    if (host && host.id !== id) { if (host.person) people.part(host.person, 9); host = null; }
    if (!job || !id) return;
    host ??= { id, person: null, wait: 0 };
    if (host.person && !people.all.includes(host.person)) host.person = null;
    if (host.person || (host.wait -= dt) > 0) return;
    host.wait = 0.5;
    const { doorX, doorZ, x, z } = job.to;
    if (Math.hypot(x - car.x, z - car.z) < people.reach) host.person = people.meet(lookOf(id), doorX, surfaces.surface(x, z, terrain.at(x, z) + 1.5), doorZ);
  }

  async function startShift() {
    shift = null;
    aim();
    if (stopped === null) setHour(WORK[0], true);
    sure = false;
    const p = position(DEPOT, manifest.origin);
    await travel(() => toRoad(p.x, p.z));
    shift = new Shift(world, car, day(), fittings, progress.regulars);
    talking.hush();
    talking.say(...goodMorning(shift, bought));
    bought = [];
    aim();
    notice(shift.jobs.length > 1 ? onBoard(shift.jobs) : text().first(text().items[shift.job.item.id]), false, 5);
    speaker.jingle('start');
  }

  let arranged = '';
  /** Shows where to go now. */
  function aim() {
    const before = target;
    arranged = arrangement();
    target = shift && shift.phase !== 'over' ? shift.target : null;
    car.load = shift?.load ?? 0;
    model.carry(shift?.phase === 'deliver' ? shift.jobs.length : 0);
    const places = goals();
    for (const [i, m] of markers.entries()) {
      m.root.visible = i < places.length;
      if (places[i]) m.place(places[i].x, places[i].z, (x, z) => surfaces.surface(x, z, terrain.at(x, z) + 1.5), !places[i].collect);
    }
    if (auto && target && (!pilot || target !== before)) pilot = new Autopilot(roads.route(car, target)!, 15);
  }

  /** Changes when a ring or the arrow has to move. */
  const arrangement = () => (shift ? `${shift.phase} ${shift.job.number} ${shift.jobs.map((j) => j.number)} ${shift.results.length}` : '');

  function endShift() {
    if (!shift) return;
    const done = shift, { best } = progress, kept = !auto && counts(done);
    shift = null;
    aim();
    showShift(null, car, 0);
    talking.hush();
    if (kept) { keep(afterShift(progress, done)); words(); }
    showResults(done, kept && best > 0 && done.money > best, kept ? progress : null);
    open('over');
    speaker.jingle('over');
  }

  /** Gets into the car or van that was chosen, and puts in what was bought. */
  function refit() {
    const vehicle = VEHICLES[progress.vehicle];
    car.vehicle = vehicle;
    rig.seat = vehicle.view;
    [me.wide, me.long] = vehicle.body;
    if (model.id !== vehicle.id) model.change(vehicle.id);
    Object.assign(car.tune, { power: fittings.power, topSpeed: fittings.topSpeed, grip: fittings.grip, braking: fittings.braking });
    model.fit(progress.upgrades);
    model.carry(0);
    if (!fittings.gps) gps.update(0, car, null);
  }
  refit();
  /** The car or van that the menus describe. */
  let look = progress.vehicle;
  /** Shows another one, and takes it if it is the player's. */
  function pick(id: VehicleId) {
    look = id;
    if (mayDrive(progress, id) && id !== progress.vehicle) { keep(drive(progress, id)); refit(); }
    words();
    opened()?.querySelector<HTMLElement>(`[data-car=${id}]`)?.focus();
  }
  function purchaseVan(id: VehicleId) {
    if (!canBuyVan(progress, id)) return;
    keep(buyVan(progress, id));
    if (id === 'van' || id === 'bigVan') bought.push(id);
    refit();
    speaker.jingle('delivered');
    pick(id);
  }
  /** The menu from which the workshop was opened. */
  let cameFrom = 'menu';
  function purchase(id: UpgradeId) {
    if (!canBuy(progress, id)) return;
    keep(buy(progress, id));
    bought.push(id);
    refit();
    words();
    speaker.jingle('delivered');
    // the button is gone or has another price now
    (document.querySelector<HTMLElement>(`#shop [data-buy=${id}]:not(:disabled)`) ?? document.querySelector<HTMLElement>('#shop .main')!).focus();
  }

  const actions: Record<string, () => void> = {
    workshop: () => { cameFrom = opened()?.id ?? 'menu'; look = progress.vehicle; showGarage(progress, look); showWorkshop(progress); open('shop'); },
    customers: () => { cameFrom = opened()?.id ?? 'menu'; showCustomers(progress); open('customers'); },
    back: () => open(cameFrom),
    resume, shift: startShift, end: endShift,
    free: () => { shift = null; talking.hush(); aim(); resume(); },
    language: () => {
      setLanguage(language() === 'pt' ? 'en' : 'pt');
      remember('language', language());
      words();
    },
    reset: () => {
      if (sure) { keep(NOTHING); look = NOTHING.vehicle; refit(); bought = []; }
      sure = !sure;
      words();
      if (!sure) document.querySelector<HTMLElement>('#start .main')!.focus();
    },
    sound: () => { speaker.next(); remember('volume', String(speaker.level)); words(); },
  };
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do], [data-place], [data-buy], [data-car], [data-van]');
    if (!b || performance.now() - openedAt < 350) return; // not a key pressed for driving
    if (b.dataset.buy) purchase(b.dataset.buy as UpgradeId);
    else if (b.dataset.car) pick(b.dataset.car as VehicleId);
    else if (b.dataset.van) purchaseVan(b.dataset.van as VehicleId);
    else if (b.dataset.place) goTo(b.dataset.place);
    else actions[b.dataset.do!]();
  });
  /** Escape closes a dialog, except where there is a choice to make. */
  function leave(d: HTMLElement) {
    if ('back' in d.dataset) actions.back();
    else if (!('stay' in d.dataset)) resume();
  }
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('cancel', (e) => { e.preventDefault(); leave(d); });
  $('places').append(...PLACES.map((p) => { const b = document.createElement('button'); b.dataset.place = p.id; return b; }));

  function words() {
    fillWords(language(), input.device);
    const t = text();
    document.body.classList.toggle('known', progress.days > 0);
    $('so-far').textContent = progress.days ? [t.day(day()), t.savings(money(progress.savings)), ...(progress.best ? [t.best(money(progress.best))] : [])].join(' · ') : '';
    for (const b of document.querySelectorAll<HTMLElement>('[data-do=reset]')) { b.hidden = !progress.days; b.textContent = sure ? t.resetSure : t.reset; }
    const ready = canBuyAny(progress);
    for (const b of document.querySelectorAll('[data-do=workshop]')) b.textContent = ready ? t.workshopReady : t.workshop;
    if ($('savings').textContent) $('savings').textContent = t.savings(money(progress.savings));
    showGarage(progress, look);
    if (opened()?.id === 'shop') showWorkshop(progress);
    talking.again();
    for (const b of document.querySelectorAll('[data-do=sound]')) b.textContent = text().sound(text().volumes[speaker.level]);
  }
  words();
  const testing = params.has('drive');
  addEventListener('blur', () => { if (testing) return; pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && !testing) pause(); });
  input.onDevice = words;

  // -------------------------------------------------------------- each frame
  let before = performance.now(), left = 0, settled = false;

  const spot = new Vector3();
  function draw(dt: number, mix: number) {
    const x = last.x + (car.x - last.x) * mix, y = last.y + (car.y - last.y) * mix, z = last.z + (car.z - last.z) * mix, yaw = last.yaw + (car.yaw - last.yaw) * mix;
    model.root.position.set(x, y, z);
    model.root.rotation.y = yaw;
    model.root.visible = rig.view === 'chase';
    model.update(dt, { speed: car.speed, slope: car.bodySlope, bank: car.bodyBank, lift: car.lift, steer: car.steer, forward: car.forwardAcceleration, side: car.sideAcceleration, braking: input.controls.brake > 0 && car.speed > 0.3 });
    rig.update(dt, x, y + car.lift, z, car.bodySlope, yaw, car.speed, input.look, city.walls, (a, b) => surfaces.surface(a, b, y + 1.5));
    sky.position.copy(camera.position);
    treesSeenFrom(camera.position);
    others.begin(camera);
    for (const c of traffic.cars) others.add(c, c.braking ? 2 : 1, camera);
    for (const c of parked.cars) others.add(c, 0, camera);
    others.end();
    figures.draw(people.all, camera, x, z, people.reach);
    // move the shadow area in whole texels, so shadow edges do not shimmer
    const texel = 180 / 2048, fx = x - Math.sin(yaw) * 45, fz = z - Math.cos(yaw) * 45;
    const redraw = !low || shadowTiles !== city.shown || Math.hypot(sun.target.position.x - fx, sun.target.position.z - fz) > 20;
    // The sun moves on in small steps: if it moved a little in every frame, the edges of shadows would shimmer. Weak computers
    // wait for a moment when the shadows are drawn again anyway, unless the car stands still for long.
    const turned = Math.abs(hour - shadowHour) > (redraw ? 0.02 : 0.06);
    if (turned) { turnLight(hour); shadowHour = hour; }
    if (redraw || turned) {
      sun.target.position.set(Math.round(fx / texel) * texel, Math.round(y / 8) * 8, Math.round(fz / texel) * texel);
      sun.position.copy(sun.target.position).addScaledVector(sunward, 200);
      shadowTiles = city.shown;
      renderer.shadowMap.needsUpdate = true;
    }
    if (!rehearsed) {
      rehearsed = true;
      rehearse(() => { lamps.on = !lamps.on; render(); lamps.on = !lamps.on; });
    }
    render();
  }

  /** Whether the player would see something appear at a place. */
  function seen(x: number, y: number, z: number) {
    const p = camera.position;
    spot.set(x, y + 1, z).project(camera);
    return spot.z < 1 && Math.abs(spot.x) < 1.15 && Math.abs(spot.y) < 1.3 && city.walls.firstHit(p.x, p.z, x, z, y + 1.2) === 1;
  }

  function menuFrame(d: HTMLDialogElement) {
    const buttons = [...d.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')].filter((b) => b.offsetParent);
    if (input.menuStep) {
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(i + input.menuStep + buttons.length) % buttons.length].focus();
    }
    if (d.id === 'big-map' && choose()) drawMap();
    if (input.confirm) (document.activeElement as HTMLElement)?.click();
    else if (input.pressed.has('pause') || input.pressed.has('back') || (d.id === 'big-map' && input.pressed.has('map'))) leave(d);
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
    choose();
    if (input.pressed.has('reset')) toRoad(car.x, car.z);
    if (input.pressed.has('time') && !shift) { const from = hurry ? HOUR[hurry] : hour; hurry = TIMES.find((t) => HOUR[t] > from + 0.1) ?? TIMES[0]; }
    if (input.pressed.has('stats')) $('stats').hidden = !$('stats').hidden;

    Object.assign(heard, { impact: 0, touching: false });
    const ready = city.readiness(car.x, car.z, 1) === 1; // never drive into a street that is not there yet
    if (ready) {
      left += dt;
      while (left >= STEP) {
        Object.assign(last, { x: car.x, y: car.y, z: car.z, yaw: car.yaw });
        car.step(STEP, pilot ? Object.assign(input.controls, pilot.drive(car, STEP)) : input.controls, city.walls, surfaces);
        traffic.bump(car);
        for (const c of parked.cars) if (Math.abs(c.x - car.x) < 6 && Math.abs(c.z - car.z) < 6) knock(car, c);
        if (car.impact > 0) { heard.touching = true; if (car.impact > heard.impact) { heard.impact = car.impact; heard.struck = car.struck; } }
        if (car.impact > 2) { input.rumble(car.impact / 15); shift?.hit(car.impact); }
        shift?.update(STEP, car);
        left -= STEP;
      }
      car.suspend(dt, surfaces);
      traffic.step(dt, Object.assign(me, { x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: car.vx, vz: car.vz, turn: car.yawRate, horn: input.horn }), seen);
      // where people can walk depends on the houses, so look again when the last of them have loaded
      const built = city.readiness(car.x, car.z, people.reach + 60) === 1;
      if (built && !settled) people.walks.forget();
      settled = built;
      if (built) { welcome(dt); people.step(dt, me, traffic.cars, parked.cars, seen); }
      parked.update(car.x, car.z, city.shown);
    } else log.stalls++;
    passTime(dt);
    talking.update(dt);

    const ground = terrain.at(car.x, car.z);
    if ((water.at(car.x, car.z) ? car.y < WATER + 1.2 : water.pond(car.x, car.z) && car.y < ground + 0.5) && !roads.onRoad(car.x, car.z, 3)) { notice(text().splash); if (shift && !talking.busy) talking.say(splash(shift.day)); toRoad(car.x, car.z); }
    else if (limit.passed(car.x, car.z)) { notice(text().edge); toRoad(car.x, car.z); }
    if (shift) {
      for (const e of announce(shift)) {
        const name = SIGNALS[e.type], lines = comments(e, shift, progress.regulars);
        if (name) speaker.jingle(name);
        if (lines.length) talking.say(...lines);
      }
      if (shift.phase === 'over') { endShift(); return; }
      if (arrangement() !== arranged) aim();
      for (const [i, j] of shift.jobs.entries()) {
        const to = shift.stopOf(j);
        markers[i]?.update(now, Math.hypot(to.x - car.x, to.z - car.z), shift.at === j ? shift.held : 0, j === shift.job);
        if (shift.phase === 'collect') break; // one ring for all of them
      }
    }

    city.update(car.x, car.z, car.x + car.vx * 8, car.z + car.vz * 8);
    if (qualityChanged) { qualityChanged = false; applyQuality(); }
    draw(dt, left / STEP);
    speaker.playing = true;
    speaker.update(dt, listen);
    people.cries.length = 0;
    showSpeed(car.speed);
    showShift(shift, car, now);
    showTime(hour);
    if (fittings.gps) gps.update(dt, car, target);
    if (log.frames % 2 === 0) map.small($<HTMLCanvasElement>('minimap'), car, goals(), gps.path);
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
  if (import.meta.env.DEV || testing) Object.assign(window, { game: { car, roads, surfaces, terrain, city, log, renderer, rig, scene, sun, get pilot() { return pilot; }, get scale() { return scale; }, get shift() { return shift; }, set auto(on: boolean) { auto = on; pilot = null; aim(); }, streets, traffic, parked, lanes, others, markers, map, get progress() { return progress; }, gps, talking, get host() { return host; }, startShift, tick, render, sunward, lamps, setTime, setHour, get hour() { return hour; }, speaker, ambience, heard, listen, people, figures } });
  if (!params.has('bench')) requestAnimationFrame(frame); // tools/bench.js calls tick itself
}

start().catch((error) => {
  console.error(error);
  $('loading-text').textContent = text().loadFailed;
  $('progress').hidden = true;
});
