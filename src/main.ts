import { BasicShadowMap, DirectionalLight, Fog, HemisphereLight, Mesh, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { CameraRig, VIEWS } from './camera.ts';
import { Autopilot } from './car/autopilot.ts';
import { GhostCar } from './car/ghostCar.ts';
import { COLOUR_IDS, COLOURS, type ColourId } from './car/colours.ts';
import { CarModel } from './car/model.ts';
import { Car } from './car/physics.ts';
import { IDS, VEHICLES, type VehicleId } from './car/vehicles.ts';
import { City, SAFE_DISTANCE } from './city/city.ts';
import { Ground } from './city/ground.ts';
import { keepFlatFast } from './city/facades.ts';
import { FILL_GAPS, farLandMaterial, grainMap, setLowDetail, smoothFences } from './city/materials.ts';
import { dayAt, HOUR, onClock, pace, readHour, TIMES, WORK, workingHour, type Time } from './city/day.ts';
import { cartoonSky, lampsLit, light, lookThroughFog, moveSun, rehearse, setLight, sunward, turnLight } from './city/light.ts';
import { Rain } from './city/rain.ts';
import { fogAt, inWeather, WET } from './city/weather.ts';
import { kindOf, readKind, type DayKind } from './game/days.ts';
import type { Make } from './city/breakable.ts';
import { Debris } from './city/debris.ts';
import { Wake } from './car/wake.ts';
import { Lamps } from './city/lamps.ts';
import { FULL_REACH, LOW_REACH, setTreeReach, treesSeenFrom } from './city/trees.ts';
import { Limit } from './city/limit.ts';
import { load, loadJson } from './city/load.ts';
import { Roads, Water } from './city/roads.ts';
import { Terrain } from './city/terrain.ts';
import { Tracks, type TrackData } from './city/tracks.ts';
import { TunnelLamps, type TunnelData } from './city/tunnelLamps.ts';
import { WATER, type Manifest } from './city/tileFormat.ts';
import { FrameLog } from './frameLog.ts';
import { Daring } from './game/daring.ts';
import { Trail } from './game/ghost.ts';
import { COURSES, gateAt, readBests, Run, writeBests, type RunId } from './game/runs.ts';
import { Ink } from './ink.ts';
import type { SpecialId } from './game/items.ts';
import type { Happening } from './game/special.ts';
import { RULES, Shift, seeded, type Job, type ShiftEvent, type World } from './game/shift.ts';
import { Streets, type StreetData } from './game/streets.ts';
import { Input } from './input.ts';
import { LEVELS, QualityPicker } from './quality.ts';
import { Bustle, sights } from './people/bustle.ts';
import { Figures } from './people/figures.ts';
import { dress, lookOf } from './people/looks.ts';
import { People, type Person } from './people/people.ts';
import { Walks } from './people/walks.ts';
import { Zones } from './people/zones.ts';
import { DEPOTS, depotOf, LANDMARKS, PLACES, position } from './places.ts';
import type { SoundName } from './sound/recipes.ts';
import type { Moment } from './sound/sound.ts';
import { FULL, NORMAL, Speaker } from './sound/speaker.ts';
import { Ambience } from './sound/surroundings.ts';
import { SignPosts, type SignData } from './city/signPosts.ts';
import { Crossings } from './city/crossings.ts';
import { Signs } from './city/signs.ts';
import { Wrecks } from './city/wrecks.ts';
import { Cafes, type CafeData } from './city/cafes.ts';
import { cafeKit, Furniture } from './city/furniture.ts';
import { Roadworks } from './city/roadworks.ts';
import { worksKit } from './city/worksKit.ts';
import { Birds } from './birds/flocks.ts';
import { Plumage } from './birds/plumage.ts';
import { Cars, HIDDEN, ROOFS } from './traffic/cars.ts';
import { MIDDLE, PANTOGRAPH, POLE } from './traffic/kinds.ts';
import { InTheWay } from './traffic/inTheWay.ts';
import { Lanes } from './traffic/lanes.ts';
import { Parked } from './traffic/parked.ts';
import { knock, NORMAL_TRAFFIC, TRAFFIC, Traffic } from './traffic/traffic.ts';
import { Trams } from './traffic/trams.ts';
import { Funicular } from './city/funicular.ts';
import { HangingTiles } from './city/hangingTiles.ts';
import { circleOf, HUNT, reached, readFound, spots, TILES, writeFound, type TileId } from './game/tiles.ts';
import { fameFrom, Quarters, starsIn, type QuarterData } from './game/quarters.ts';
import { address, apart, money, racing, firstLanguage, language, setLanguage, text } from './text/index.ts';
import { CityMap, type Goal } from './ui/cityMap.ts';
import { Garage } from './ui/garage.ts';
import { announce, showMove, onBoard, fillWords, notice, showGarage, showResults, showSettings, showShift, showSpeed, showStreet, showCustomers, showTime, type Setting } from './ui/hud.ts';
import { Marker } from './ui/marker.ts';
import { pageNow, showNames, showQuarter, showStar, turnTo } from './ui/quarters.ts';
import { count, showRun, showRunOver, showRuns } from './ui/runs.ts';
import { next } from './ui/steps.ts';
import { chosenTile, chooseTile, showCount, showFound, showTiles } from './ui/tiles.ts';
import { lettering } from './ui/lettering.ts';
import { EVENING, GULLS, PARKED, titleView } from './ui/titleView.ts';
import { afterShift, colourOf, counts, gift, NOTHING, paint, readProgress, writeProgress, type Progress } from './game/progress.ts';
import { Gps } from './game/gps.ts';
import { readFriends, type RegularId } from './game/regulars.ts';
import { aboutTiles, comments, goodMorning, splash, Talking, type Bought } from './ui/talk.ts';
import { buy, buyCar, canBuy, canBuyAny, canBuyCar, drive, fit, inside, mayDrive, MOST_ROOM, only, readOwned, timesBought, type UpgradeId } from './game/upgrades.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
for (const id of ['lettering', 'loading-name']) $(id).innerHTML = lettering(id);
const STEP = 1 / 120;
const VIEW_DISTANCE = LEVELS[0].view;
/** The few notes that go with what happens in a shift. */
const SIGNALS: Partial<Record<ShiftEvent['type'], SoundName>> = { collected: 'collected', delivered: 'delivered', ruined: 'ruined', late: 'late', lastMinute: 'hurry', overtime: 'hurry', tipLost: 'tipLost' };
const HAPPENS: Record<Happening['what'], SoundName | null> = { cooling: 'tipLost', waking: 'cluck', awake: 'rooster', leaned: 'squelch', woken: null, bored: 'hmph', sulked: null, thrilled: 'cheer', shaken: 'slosh', swung: 'chime', stung: 'buzz', calm: null };

/** On itch.io many games share one address, so what is kept has names of its own. While the game is being made, what was saved under the short names before still counts. */
const OURS = 'porto-delivery-ace.';
function recall(key: string) { try { return localStorage.getItem(OURS + key) ?? (import.meta.env.DEV ? localStorage.getItem(key) : null); } catch { return null; } }
function remember(key: string, value: string) { try { localStorage.setItem(OURS + key, value); } catch { /* private browsing */ } }

const params = new URLSearchParams(location.search);
let progress = readProgress(recall('progress'), recall('best'));
/** ?day=3, ?savings=500, ?upgrades=all or gps,tyres1, ?car=city, hatch, estate, van or bigVan, ?colour=blue, ?today=rain, fog, works or fair, ?tiles=all, 5 or cat,boat, ?regulars=4 or graca2,bia5, and ?fame=5 or bonfim9,foz2 try things out. Nothing is saved then. */
const trial = ['day', 'today', 'savings', 'upgrades', 'regulars', 'fame', 'tiles', 'car', 'colour'].some((key) => params.has(key));
if (trial) {
  const number = (key: string, otherwise: number) => (params.has(key) ? Math.max(0, Number(params.get(key)) || 0) : otherwise);
  progress = { ...progress, days: Math.max(1, Math.floor(number('day', progress.days + 1))) - 1, savings: number('savings', progress.savings), regulars: params.has('regulars') ? readFriends(params.get('regulars')!) : progress.regulars, fame: params.has('fame') ? fameFrom(params.get('fame')!) : progress.fame };
  const id = IDS.find((v) => v === params.get('car'));
  if (id) progress = { ...progress, vehicle: id, fleet: mayDrive(progress, id) ? progress.fleet : [...progress.fleet, id] };
  if (params.has('upgrades')) progress = { ...progress, upgrades: only(progress.vehicle, readOwned(params.get('upgrades')!)) };
  const colour = COLOUR_IDS.find((c) => c === params.get('colour'));
  if (colour) progress = paint(progress, progress.vehicle, colour);
}
const day = () => progress.days + 1;
/** What is different about the next day of work. ?today= makes every day like that, and driving around too. */
const wished = readKind(params.get('today')), kindToday = () => wished ?? kindOf(day());
let fittings = fit(inside(progress, progress.vehicle), progress.vehicle);
function keep(p: Progress) {
  progress = p;
  fittings = fit(inside(p, p.vehicle), p.vehicle);
  if (!trial) remember('progress', writeProgress(p));
}
/** The lost tiles that the player has. Starting again from the first day leaves them alone. */
let found: readonly TileId[] = readFound(recall('tiles'));
if (params.has('tiles')) { const ids = TILES.map((t) => t.id), wish = params.get('tiles')!; found = ids.filter((id, i) => wish === 'all' || i < Number(wish) || wish.split(',').includes(id)); }
/** The best times of the timed runs, and how the car drove then. Starting again from the first day leaves them alone. */
let bests = readBests(recall('runs'));
const trails: Partial<Record<RunId, Trail | null>> = {};
/** The button that starts again from the first day was pressed once. */
let sure = false;
/** How much traffic there is, which is how difficult the game is: one of TRAFFIC. Remembered. ?traffic=N overrides it. */
let jam = Number(recall('traffic') ?? NORMAL_TRAFFIC);
if (TRAFFIC[jam] === undefined) jam = NORMAL_TRAFFIC;
/** Remembered so a weak computer starts at the right level next time. ?quality=0 to 3 overrides it. */
const saved = Number(params.get('quality') ?? recall('quality') ?? 0);
const quality = new QualityPicker(LEVELS[saved] ? saved : 0, !params.has('quality') && recall('graphics') === 'fixed');
/** The volume is remembered. ?quiet starts without sound, and does not remember that. */
const speaker = new Speaker(params.has('quiet') ? 0 : Number(recall('volume') ?? NORMAL), Number(recall('engine') ?? FULL), Number(recall('music') ?? FULL));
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
smoothFences(true);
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

async function start() {
  const [manifest, roadData, waterData, terrainData, distantData, walkData, streetData, trackData, busData, signData, crossingData, cafeData, bustleData, tunnelData, quarterData] = await Promise.all([
    loadJson<Manifest>('manifest.json'),
    load('roads.bin'),
    load('water.bin'),
    load('terrain.bin'),
    load('distant.bin'),
    load('walks.bin'),
    loadJson<StreetData>('streets.json'),
    loadJson<TrackData>('tracks.json'),
    loadJson<{ stops: number[] }>('buses.json'),
    loadJson<SignData>('signs.json'),
    loadJson<{ crossings: number[] }>('crossings.json'),
    loadJson<CafeData>('cafes.json'),
    load('bustle.bin'),
    loadJson<TunnelData>('tunnels.json'),
    loadJson<QuarterData>('quarters.json'),
  ]);
  const water = new Water(waterData, manifest), terrain = new Terrain(terrainData, distantData, manifest, water), tracks = new Tracks(trackData), roads = new Roads(roadData, manifest.classes, terrain, water, tracks);
  const limit = new Limit(manifest), streets = new Streets(streetData, roads, manifest.origin, manifest.classes), map = new CityMap(roads, water, streets, manifest.classes, limit, manifest.carPark), markers = Array.from({ length: Math.max(...RULES.rounds.flat()) + MOST_ROOM }, () => new Marker());
  const quarters = new Quarters(quarterData);
  quarters.mark(streets.stops, streets.regulars, streets.landmarks, streets.shops);
  const surfaces = new Ground(manifest.tileSize, terrain, water, roads), city = new City(scene, manifest, terrain, surfaces, VIEW_DISTANCE);
  const land = new Mesh(terrain.far(), farLandMaterial);
  land.renderOrder = 11;
  land.frustumCulled = false;
  scene.add(land);
  const car = new Car(), model = new CarModel(), rig = new CameraRig(camera), input = new Input(), log = new FrameLog();
  rig.view = VIEWS.find((v) => v === recall('camera')) ?? rig.view;
  const ghost = new GhostCar(), rings = [new Marker(8), new Marker(8)];
  const hunt = new HangingTiles(scene, spots(roads, manifest.origin), (x, z, y) => surfaces.surface(x, z, y));
  scene.add(model.root, ghost.root, ...[...markers, ...rings].map((m) => m.root));
  let low = false, scale = 1, shadowTiles = -1, qualityChanged = false, rehearsed = false;
  /** The picture has been cleared, and has to be drawn again even if the game stands still. */
  let cleared = false;
  const ink = new Ink(), garage = new Garage(renderer, ink, $('stage'));
  city.shade(renderer, sun);
  const lanes = new Lanes(roads, limit, city.walls), traffic = new Traffic(lanes, surfaces, params.has('seed') ? seeded(Number(params.get('seed'))) : Math.random), others = new Cars(scene), inTheWay = new InTheWay(), tunnelLamps = new TunnelLamps(roads, tunnelData, manifest.carPark);
  others.tunnels = tunnelLamps;
  lanes.addStops(busData.stops);
  const trams = new Trams(tracks, lanes);
  traffic.trams = trams.near;
  const funicular = manifest.funicular && new Funicular(manifest.funicular);
  /** The player's car, as the other drivers see it. */
  const me = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, long: 1.95, wide: 0.8, turn: 0, horn: false, bees: false };
  const daring = new Daring();
  /** Everything on the road that moves by itself, and what it belongs to. */
  function* moving() { for (const c of traffic.cars) yield [c, c] as const; for (const t of trams.near) for (const p of t.parts) if (!p.hidden) yield [p, t] as const; }
  const lamps = new Lamps(scene, roads, terrain, city.walls, manifest.classes), signPosts = new SignPosts(signData), signs = new Signs(scene, signPosts), lampPosts = city.walls.posts!;
  const cafes = new Cafes(cafeData), furniture = new Furniture(scene, cafeKit(cafes));
  const crossings = new Crossings(crossingData), depots = DEPOTS.map((d) => position(d, manifest.origin));
  const works = new Roadworks(lanes, limit, (x, z) => terrain.at(x, z), [...depots, ...streets.landmarks, ...streets.regulars, ...streets.shops], crossings), site = new Furniture(scene, worksKit(works));
  city.walls.posts = (x, z, reach, visit) => { lampPosts(x, z, reach, visit); signPosts.near(x, z, reach, visit); cafes.near(x, z, reach, visit); works.near(x, z, reach, visit); };
  const wrecks = new Wrecks(surfaces, city.walls, Math.random), debris = new Debris(scene, lamps, signs), smashed: Make[] = [];
  const crowds = sights(manifest.origin);
  const zones = new Zones(walkData, terrain), birds = new Birds({ roads, walls: city.walls, water, limit, zones, surface: surfaces, classes: manifest.classes }, params.has('seed') ? seeded(Number(params.get('seed')) + 2) : Math.random), plumage = new Plumage(scene);
  const people = new People(new Walks(lanes, surfaces, city.walls, water, limit, zones, crossings, cafes), surfaces, city.walls, crowds, params.has('seed') ? seeded(Number(params.get('seed')) + 1) : Math.random, cafes), figures = new Figures(scene);
  people.bustle = new Bustle(bustleData);
  traffic.people = people.onRoad;
  traffic.walkers = people.atStripes; traffic.crossings = crossings;
  people.trams = trams.near;
  const parked = new Parked(lanes, surfaces, city.walls, limit, depots, crossings, manifest.carPark?.places);
  // the churches that ring, each with a bell of its own
  speaker.place(([['se', 0.84], ['clerigos', 1.12], ['marques', 1], ['camara', 1.26]] as const).map(([id, pitch]) => ({ ...position(LANDMARKS.find((l) => l.id === id)!, manifest.origin), pitch })));
  const ambience = new Ambience(roads, water, (x, z, reach) => city.trees(x, z, reach));
  /** What there is to hear since the last frame. */
  const heard: Moment = { ear: { x: 0, z: 0, rx: 1, rz: 0, inside: false }, car, throttle: 0, brake: 0, handbrake: false, horn: false, impact: 0, struck: 'wall', touching: false, broke: [], others: traffic.cars, trams: trams.near, rings: trams.rings, people: people.all, cries: [], birds: birds.sounds, around: ambience.now, rain: 0, fog: 0, mix: dayAt(hour).mix };
  function listen(): Moment {
    const e = camera.matrixWorld.elements, c = input.controls;
    Object.assign(heard.ear, { x: camera.position.x, z: camera.position.z, rx: e[0], rz: e[2], inside: rig.view === 'bonnet' });
    ambience.update(car.x, car.z, car.y);
    return Object.assign(heard, { rain: kind === 'rain' ? 1 : 0, fog: kind === 'fog' ? fogAt(car.y) : 0, throttle: c.throttle, brake: c.brake, handbrake: c.handbrake, horn: input.horn, cries: people.cries.map(({ x, z, look }) => { const who = dress(look); return { x, z, high: who.woman || who.child, pitch: who.child ? 1.22 : who.old ? 0.94 : 1 }; }) });
  }
  /** Rain, fog, or roadworks today. */
  let kind: DayKind = 'fair';
  const rain = new Rain(scene), wake = new Wake(scene, surfaces);
  /** The hour and the height that the light is made for. */
  let lightHour = -1, lightHeight = 0, shadowHour = -1;
  /** Changes the hour, and with it the light, the lamps, the sounds, and how many people and cars are out. */
  function setHour(h: number, now = false) {
    hour = onClock(h);
    moveSun(hour);
    if (!now && Math.abs(hour - lightHour) < 0.01 && !(kind === 'fog' && Math.abs(car.y - lightHeight) > 1.5)) return; // the colours change too slowly to see that
    const day = inWeather(dayAt(hour), kind, car.y);
    setLight(day, city.viewDistance);
    lamps.on = lampsLit();
    people.busy = day.people; people.hour = hour;
    birds.awake = (1 - day.mix.night) * (kind === 'rain' ? 0.35 : 1);
    traffic.busy = day.cars;
    heard.mix = day.mix;
    lightHour = hour; lightHeight = car.y;
  }
  /** Changes the weather, or closes some streets around a place. The player has to travel somewhere after this. */
  function setKind(to: DayKind, from: { x: number; z: number }) {
    kind = to;
    if (to === 'works') works.dig(day(), from, streets.stops); else works.end();
    world.stops = works.sites.length ? streets.stops.filter((s) => !works.blocks(s)) : streets.stops;
    map.digUp(works.sites);
    people.posts = works.sites.flatMap((s) => s.posts);
    site.refresh(); parked.forget();
    people.rain = figures.rain = kind === 'rain';
    rehearsed = false;
    tune();
    setHour(hour, true);
  }
  const setTime = (t: Time) => setHour(HOUR[t], true);
  setHour(hour, true);
  /** T while driving around: hurries to the next time of day. */
  let hurry: Time | null = null;
  /** Lets time pass. */
  function passTime(dt: number) {
    if (run) return; // always in the same light
    if (shift && stopped === null) { hurry = null; setHour(workingHour(shift.left, RULES.length)); return; }
    if (hurry) {
      const left = onClock(HOUR[hurry] - hour), step = Math.min(left, dt * 2.5);
      setHour(hour + step);
      if (left - step < 0.001) hurry = null;
    } else if (stopped === null) setHour(hour + dt * pace(hour, RULES.length));
  }
  /** Draws the city as it is now. */
  function render() {
    ink.fog = lookThroughFog(camera.position.y, ambience.now.tunnel);
    city.look(camera);
    lamps.update(renderer, camera, [car, ...traffic.cars, ...trams.near.filter((t) => !t.parts[0].hidden).map((t) => t.parts[0])], city.shown);
    signs.update(camera.position.x, camera.position.z);
    light.inked.value = low ? 0 : 1;
    if (low) renderer.render(scene, camera);
    else ink.render(renderer, scene, camera);
  }

  const last = { x: 0, y: 0, z: 0, yaw: 0 }; // car position one physics step ago
  const dialog = (id: string) => $<HTMLDialogElement>(id), opened = () => document.querySelector<HTMLDialogElement>('dialog[open]');
  const loading = $('loading'), hud = $('hud');
  /** What the picture behind a menu shows: the road where the player is, the title or the garage. The city is made ready around the title too. */
  let behind: 'road' | 'title' | 'garage' = 'road', staged = false;
  let playing = false, pilot: Autopilot | null = null, openedAt = 0;
  let shift: Shift | null = null, target: { x: number; y?: number; z: number } | null = null, auto = params.has('auto'); // ?auto: the computer drives the shift

  /** The lost tile that the map helps to find. */
  let wanted: TileId | null = null;
  /** The boss has told the story of the tiles. */
  let hinted = false;
  /** The timed run that is going on, how the car drives now, and the one it started with. */
  let run: Run | null = null, trail: Trail | null = null, again: RunId = COURSES[0].id;

  /** Puts the car in the right lane of the nearest road, facing along it. */
  function toRoad(x: number, z: number, yaw = car.yaw) {
    const p = roads.nearest(x, z, 60, true, car.y, true) ?? roads.nearest(x, z, 1500, true, undefined, true);
    if (!p) return;
    const ahead = Math.atan2(-p.dx, -p.dz), e = p.edge, back = roads.allows(e, roads.edges[e * 2]) && (roads.oneWay(e) || Math.cos(ahead - yaw) >= 0) ? 0 : 1;
    const run = e * 2 + back, right = lanes.offset(run, lanes.lanes(run) - 1) * (back ? -1 : 1);
    car.place(p.x - p.dz * right, p.z + p.dx * right, ahead + back * Math.PI, p.y);
    traffic.clear(car.x, car.z, 9);
    daring.clear();
    Object.assign(last, { x: car.x, y: car.y, z: car.z, yaw: car.yaw });
    rig.snap(car.yaw);
  }

  /** Moves somewhere else, showing the loading screen until the area is ready. title: to show it behind the title. */
  async function travel(place: () => void, title = false) {
    playing = speaker.playing = false;
    opened()?.close();
    show('road');
    staged = title;
    loading.hidden = false;
    hud.hidden = true;
    place();
    wrecks.clear();
    for (;;) {
      city.update(car.x, car.z, car.x, car.z, 6);
      const ready = city.readiness(car.x, car.z, Math.min(900, city.viewDistance)); // tiles beyond the view never load
      $<HTMLProgressElement>('progress').value = ready;
      if (ready === 1) break;
      await new Promise((r) => setTimeout(r, 15));
    }
    sizeChanged();
    parked.update(car.x, car.z, city.shown, car.y);
    traffic.fill(Object.assign(me, { x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: 0, vz: 0, turn: 0 }));
    people.fill(me);
    birds.fill(me);
    if (title) show('title'); else draw(0, 1);
    loading.hidden = true;
    hud.hidden = title;
    before = performance.now();
    log.reset();
    playing = true;
  }

  const goTo = (id: string) => travel(() => {
    const p = position(PLACES.find((q) => q.id === id) ?? PLACES[0], manifest.origin);
    toRoad(p.x, p.z);
  });

  /** A timed run is as difficult for everybody, every time. */
  function setTraffic() { traffic.most = Math.min(100, Number(params.get('traffic') ?? (testing || auto ? 0 : TRAFFIC[run ? 0 : jam]))); }

  function applyQuality() {
    const level = LEVELS[quality.level];
    scale = Math.min(devicePixelRatio, level.low ? 1 : 1.5) * level.scale;
    const changed = level.low !== low || level.view !== city.viewDistance;
    city.viewDistance = level.view;
    setTraffic();
    parked.reach = traffic.most ? level.parked : 0;
    people.most = Math.min(130, Number(params.get('people') ?? (testing || auto ? 0 : level.people)));
    people.guests = Math.round(people.most * 0.45);
    people.reach = level.low ? 90 : 120;
    Object.assign(birds, testing ? { most: 0, gulls: 0 } : level.low ? { most: 3, gulls: 5, reach: 80, sky: 160 } : { most: 6, gulls: 9, reach: 105, sky: 230 });
    if (level.low !== low) {
      low = level.low;
      setLowDetail(low);
      smoothFences(!low || looks.antialias === true); // at the best level the ink lines come with smooth edges of their own
      model.setLowDetail(low);
      garage.setLowDetail(low);
      others.setLowDetail(low);
      figures.setLowDetail(low);
      plumage.setLowDetail(low);
      lamps.setLowDetail(low);
      rain.setLowDetail(low); wake.setLowDetail(low);
      signs.setLowDetail(low);
      furniture.setLowDetail(low); site.setLowDetail(low);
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
    cleared = true;
  }
  addEventListener('resize', sizeChanged);

  function open(id: string) {
    opened()?.close();
    speaker.playing = false;
    input.clear();
    document.body.classList.toggle('in-shift', !!shift);
    document.body.classList.toggle('in-run', !!run);
    dialog(id).showModal();
    dialog(id).scrollTop = 0; // a long one would begin at the button that gets the focus, at its end
    openedAt = performance.now();
  }
  function pause() { if (playing && !opened()) { way.length = 0; open('menu'); } }
  function resume() { opened()?.close(); show('road'); input.clear(); before = performance.now(); log.skip(); }

  function openMap() {
    open('big-map');
    drawMap();
  }
  /** Back to the album, if the player looked at the map from the title or the garage. */
  function closeMap() { if (behind === 'road') resume(); else { actions.back(); $('tile-search').focus(); } }
  /** Which lost tiles the maps show. There are none during a timed run. */
  function markTiles() {
    const spot = wanted && !shift && !run ? hunt.spots.find((s) => s.id === wanted) : null;
    Object.assign(map.tiles, { near: run || behind !== 'road' ? [] : hunt.around(car.x, car.z, found), mine: run ? [] : hunt.spots.filter((s) => found.includes(s.id)), circle: spot ? circleOf(spot) : null });
  }
  function drawMap() {
    if (fittings.gps) gps.update(0, car, target);
    markTiles();
    map.large($<HTMLCanvasElement>('map-view'), car, goals(), gps.path);
    $('map-hint').textContent = [gps.path.length ? text().mapRoute : target ? text().mapHint : '', works.sites.length ? text().mapWorks : '', map.tiles.circle ? text().mapTile : '', choice() ? text().mapChoose[input.device] : ''].filter(Boolean).join(' ');
  }
  /** Where one can go now. */
  function goals(): Goal[] {
    if (run) { const { at, gates } = run, last = gates.length - 1; return gates.flatMap((g, i) => (i < at ? [] : [{ x: g.x, y: g.y, z: g.z, number: last > 1 ? i : 0, aimed: i === at, collect: i < last, label: text().gates[g.id] }])); }
    if (!shift || shift.phase === 'over') return [];
    if (shift.phase === 'collect') return [{ ...shift.target, number: 0, aimed: true, collect: true, label: address(shift.target) }];
    return shift.jobs.map((j) => ({ x: j.to.x, y: j.to.y, z: j.to.z, number: choice() ? j.number : 0, aimed: j === shift!.job, collect: false, label: address(j.to) }));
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
  const world: World = { stops: streets.stops, landmarks: streets.landmarks, regulars: streets.regulars, shops: streets.shops, plan: (a, b) => roads.plan(a, b), onRoad: (p) => roads.onRoad(p.x, p.z, 0.8), random };

  const gps = new Gps((a, b) => roads.plan(a, b));
  const talking = new Talking(() => speaker.jingle('talk'));
  /** What was bought since the last shift. */
  let bought: Bought[] = [];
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
    const { doorX, doorZ, x, z, y } = job.to;
    if (Math.hypot(x - car.x, z - car.z) < people.range) host.person = people.meet(lookOf(id), doorX, surfaces.surface(x, z, (y ?? terrain.at(x, z)) + 1.5), doorZ);
  }

  async function startShift() {
    leaveRun();
    shift = null;
    aim();
    if (stopped === null) setHour(WORK[0], true);
    sure = false;
    const from = depot();
    setKind(kindToday(), position(from, manifest.origin));
    await toDepot(from);
    shift = new Shift(world, car, day(), fittings, progress.regulars, progress.specials, progress.fame);
    talking.hush();
    talking.say(...goodMorning(shift, bought, from.id, kind));
    bought = [];
    aim();
    notice(shift.jobs.length > 1 ? onBoard(shift.jobs) : text().first(text().items[shift.job.item.id]), false, 5);
    speaker.jingle('start');
  }

  /** The gates of a timed run, and everything as it always is there. */
  async function startRun(id: RunId) {
    const course = COURSES.find((c) => c.id === id)!, gates = course.gates.map((g) => gateAt(g, roads, streets)), [from, to] = gates;
    shift = null;
    talking.hush();
    again = id;
    run = new Run(course, gates, bests[id] ?? null);
    trail = null;
    way.length = 0;
    const best = run.best && (trails[id] ??= Trail.read(recall(`ghost-${id}`)));
    if (best) ghost.change(best.car); else trails[id] = null;
    setTraffic();
    aim();
    if (stopped === null) setHour(course.hour, true);
    setKind(wished ?? 'fair', from);
    await travel(() => {
      // facing the way to the first gate
      const ahead = roads.plan(from, to)!.points.find(([x, z]) => Math.hypot(x - from.x, z - from.z) > 8) ?? [to.x, to.z];
      car.y = from.y;
      toRoad(from.x, from.z, Math.atan2(from.x - ahead[0], from.z - ahead[1]));
    });
    trail = new Trail(progress.vehicle);
    if (auto) { pilot = null; aim(); }
    before = performance.now();
  }
  function leaveRun() {
    if (!run) return;
    run = trail = null;
    ghost.show(null);
    showRun(null, car);
    setTraffic();
    aim();
  }
  function endRun() {
    if (!run) return;
    const done = run, { id } = done.course, drove = trail;
    leaveRun();
    way.length = 0;
    if (done.record && drove) {
      bests = { ...bests, [id]: done.result(progress.vehicle) };
      trails[id] = drove;
      if (!trial && !auto) { remember('runs', writeBests(bests)); remember(`ghost-${id}`, drove.write()); }
    }
    showRunOver(done);
    open('run-over');
  }
  /** Says what has happened in the run since the last frame. */
  function followRun() {
    const t = text();
    for (const e of run!.events.splice(0)) {
      if (e.type === 'count') { count(String(e.left)); speaker.jingle('count'); }
      else if (e.type === 'go') { count(t.go); speaker.jingle('go'); }
      else {
        const words = `${racing(e.time)}${e.behind === null ? '' : ` (${apart(e.behind)})`}`;
        if (e.type === 'gate') { notice(`${t.gates[e.gate.id]}: ${words}`, (e.behind ?? 0) > 0, 4); speaker.jingle('collected'); aim(); }
        else { notice(`${e.medal ? t.medals[e.medal] : t.finish}! ${words}`, false, 4); speaker.jingle(e.medal ? 'delivered' : 'tipLost'); aim(); }
      }
    }
  }
  /** How long the way of the GPS is, for the list. */
  const lengths = new Map<RunId, number>();
  function lengthOf(c: (typeof COURSES)[number]) {
    if (!lengths.has(c.id)) { const g = c.gates.map((id) => gateAt(id, roads, streets)); lengths.set(c.id, g.slice(1).reduce((sum, to, i) => sum + roads.plan(g[i], to)!.metres, 0)); }
    return lengths.get(c.id)!;
  }

  /** Where a lost tile hangs. */
  function tileStreet(id: TileId) {
    const s = hunt.spots.find((t) => t.id === id)!, p = roads.nearest(s.x, s.z, 12, false, s.y);
    return p ? streets.of(p.edge) : '';
  }
  /** The two pages about the customers: the people, and the map with the player's name. */
  function showPage(to = pageNow()) {
    turnTo(to);
    if (to === 'regulars') showCustomers(progress);
    else { const fame = shift?.fame ?? progress.fame; showNames(fame); map.quarters($<HTMLCanvasElement>('names-map'), quarterData, fame, (id) => text().quarters[id]); }
  }
  function takeTile(id: TileId) {
    found = [...found, id];
    hunt.take(id);
    if (wanted === id) wanted = null;
    keep(gift(progress, HUNT.fee));
    if (!trial) remember('tiles', writeFound(found));
    showFound(id, found);
    speaker.jingle('tile');
    talking.say(...aboutTiles(id, found));
    hinted = true;
  }

  let arranged = '';
  /** The special package on board. */
  let onRoof: Job | null = null;
  /** Shows where to go now. */
  function aim() {
    const before = target;
    arranged = arrangement();
    target = run ? (run.finished ? null : run.gate) : shift && shift.phase !== 'over' ? shift.target : null;
    car.load = shift?.load ?? 0;
    onRoof = (shift?.phase === 'deliver' && shift.jobs.find((j) => j.care)) || null;
    model.carry(shift?.phase === 'deliver' ? shift.jobs.length : 0, onRoof && onRoof.item.id as SpecialId);
    for (const [i, m] of rings.entries()) {
      const g = run?.gates[run.at + i];
      m.root.visible = !!g;
      if (g) m.place(g.x, g.z, (x, z) => surfaces.surface(x, z, g.y + 1.5), g === run!.gates.at(-1));
    }
    const places = run ? [] : goals();
    for (const [i, m] of markers.entries()) {
      m.root.visible = i < places.length;
      if (places[i]) m.place(places[i].x, places[i].z, (x, z) => surfaces.surface(x, z, (places[i].y ?? terrain.at(x, z)) + 1.5), !places[i].collect);
    }
    if (auto && target && (!pilot || target !== before)) pilot = new Autopilot(roads.route(car, target)!, Number(params.get('cruise') ?? 15));
  }

  /** Changes when a ring or the arrow has to move. */
  const arrangement = () => (shift ? `${shift.phase} ${shift.job.number} ${shift.jobs.map((j) => j.number)} ${shift.results.length}` : '');

  function endShift() {
    if (!shift) return;
    shift.settle();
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

  /** How the car goes: from what it is, what was bought, and the weather. */
  function tune() {
    const wet = kind === 'rain' ? WET : { grip: 1, braking: 1 };
    Object.assign(car.tune, { power: fittings.power, topSpeed: fittings.topSpeed, grip: fittings.grip * wet.grip, braking: fittings.braking * wet.braking });
  }
  /** Gets into the car or van that was chosen, and puts in what was bought. */
  function refit() {
    const vehicle = VEHICLES[progress.vehicle];
    car.vehicle = vehicle;
    rig.seat = vehicle.view;
    [me.wide, me.long] = vehicle.body;
    if (model.id !== vehicle.id) model.change(vehicle.id);
    model.pattern(colourOf(progress, vehicle.id));
    model.colour(COLOURS[colourOf(progress, vehicle.id)]);
    tune();
    model.fit(inside(progress, progress.vehicle));
    model.carry(0);
    if (!fittings.gps) gps.update(0, car, null);
  }
  refit();
  /** The car or van on show in the garage. */
  let look = progress.vehicle;
  /** Shows another one, and takes it if it is the player's. */
  function pick(id: VehicleId) {
    look = id;
    if (mayDrive(progress, id) && id !== progress.vehicle) { keep(drive(progress, id)); refit(); }
    words();
    $('fleet').querySelector<HTMLElement>(`[data-car=${id}]`)?.focus();
  }
  function spray(colour: ColourId) {
    keep(paint(progress, look, colour));
    refit();
    words();
    $('colours').querySelector<HTMLElement>(`[data-colour=${colour}]`)?.focus();
  }
  function purchaseCar(id: Exclude<VehicleId, 'city' | 'hatch'>) {
    if (!canBuyCar(progress, id)) return;
    keep(buyCar(progress, id));
    bought.push({ what: id, times: 1 });
    refit();
    speaker.jingle('delivered');
    pick(id);
  }
  /** The menus before this one, for the way back. */
  const way: string[] = [];
  /** Somewhere the player came through is not a new place, or the way back would go round in circles. */
  function visit(id: string) {
    const i = way.indexOf(id);
    if (i < 0) way.push(opened()?.id ?? 'menu'); else way.length = i;
    enter(id);
  }
  function enter(id: string) {
    if (id === 'title' || id === 'garage') show(id);
    else if (id === 'menu' || id === 'over' || id === 'run-over') show('road');
    open(id);
  }
  /** Changes the picture behind the menus. */
  function show(what: typeof behind) {
    const before = behind;
    if (what === before) return;
    behind = what;
    speaker.play(what === 'road' ? null : what);
    log.skip();
    if (what === 'garage') { garage.show(look, colourOf(progress, look), inside(progress, look)); garage.enter(); }
    else if (before === 'garage') { setHour(hour, true); if (what === 'road' && playing) draw(0, 1); }
    if (what === 'title' && before === 'road') { titleTime = 0; car.y = last.y = surfaces.surface(car.x, car.z, PARKED.high); drawTitle(0); }
  }
  // the letters come in once, not every time a menu closes
  $('title').addEventListener('close', () => $('title').classList.remove('arriving'));
  let titleTime = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), mouse = { x: 0, y: 0, slowX: 0, slowY: 0 };
  addEventListener('pointermove', (e) => { mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = (e.clientY / innerHeight) * 2 - 1; });
  /** Whether the houses around the player are there. Where people can walk depends on them, so that is looked at again when the last ones have loaded. */
  function built() {
    const all = city.readiness(car.x, car.z, people.reach + 60) === 1;
    if (all && !settled) people.walks.forget();
    return (settled = all);
  }
  /** The city behind the title: it goes on living, while the car waits. */
  function drawTitle(dt: number) {
    titleTime += dt;
    const ease = 1 - Math.exp(-2.5 * dt);
    mouse.slowX += (mouse.x - mouse.slowX) * ease; mouse.slowY += (mouse.y - mouse.slowY) * ease;
    if (dt) {
      Object.assign(me, { x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: 0, vz: 0, turn: 0, horn: false, bees: false });
      moveTrams(dt);
      traffic.step(dt, me, seen);
      if (built()) people.step(dt, me, traffic.cars, parked.cars, seen);
      birds.step(dt, me, traffic.cars, people.all, seen);
      people.cries.length = trams.rings.length = birds.sounds.length = 0;
    }
    city.update(car.x, car.z, car.x, car.z);
    model.root.position.set(car.x, car.y, car.z);
    model.root.rotation.y = car.yaw;
    model.root.visible = true;
    model.update(dt, { speed: 0, slope: 0, bank: 0, lift: 0, steer: -0.35, forward: 0, side: 0, braking: false });
    titleView(camera, titleTime, car.y, mouse.slowX, mouse.slowY, calm.matches);
    paintCity(car.x, car.y, car.z, car.yaw, dt);
  }
  const toTitle = async () => {
    leaveRun();
    shift = null;
    aim();
    way.length = 0;
    if (stopped === null) setHour(EVENING, true);
    setKind('fair', car);
    await travel(() => { car.place(PARKED.x, PARKED.z, PARKED.yaw, PARKED.high); Object.assign(last, { x: car.x, y: car.y, z: car.z, yaw: car.yaw }); }, true);
    if (birds.gulls) for (const g of GULLS) birds.circle(g.x, car.y + g.high, g.z, g.round);
    $('title').classList.add('arriving');
    enter('title');
  };
  function purchase(id: UpgradeId) {
    if (!canBuy(progress, id, look)) return;
    keep(buy(progress, id, look));
    bought.push({ what: id, times: timesBought(progress, id) });
    refit();
    words();
    speaker.jingle('delivered');
    // the button is gone or has another price now
    ($('upgrades').querySelector<HTMLElement>(`[data-buy=${id}]:not(:disabled)`) ?? $('start-day')).focus();
  }

  let told = false;
  /** ?start=foz: all shifts start there. */
  const start = DEPOTS.find((d) => d.id === params.get('start')), depot = () => start ?? depotOf(day());
  const toDepot = (d: (typeof DEPOTS)[number]) => travel(() => { const p = position(d, manifest.origin); toRoad(p.x, p.z); });
  const actions: Record<string, () => void> = {
    garage: () => { look = progress.vehicle; visit('garage'); words(); },
    customers: () => { turnTo(pageNow()); visit('customers'); showPage(); },
    names: () => { turnTo('quarters'); visit('customers'); showPage(); },
    runs: () => { showRuns(bests, progress.vehicle, lengthOf); visit('runs'); $('runs-list').querySelector<HTMLElement>(`[data-run=${again}]`)!.focus(); },
    tiles: () => { showTiles(found, tileStreet); visit('tiles'); $('wall').querySelector<HTMLElement>(`[data-tile=${chosenTile()}]`)!.focus(); },
    search: () => { wanted = chosenTile(); visit('big-map'); drawMap(); },
    'close-map': closeMap,
    rerun: () => { startRun(again); },
    'give-up': () => { leaveRun(); way.length = 0; actions.runs(); },
    credits: () => visit('credits'),
    settings: () => { showOptions(); visit('settings'); $('traffic').querySelector<HTMLElement>('[aria-pressed=true]')!.focus(); },
    how: () => { $('how-done').dataset.do = 'back'; visit('how'); words(); },
    back: () => { const from = opened()?.id; enter(way.pop() ?? 'menu'); opened()?.querySelector<HTMLElement>(`[data-do=${from}]`)?.focus(); },
    // those who play for the first time read how it goes first
    shift: () => { if (progress.days || told) startShift(); else { told = true; $('how-done').dataset.do = 'shift'; visit('how'); words(); } },
    title: toTitle, resume, end: endShift,
    free: async () => {
      leaveRun();
      shift = null;
      talking.hush();
      aim();
      if (!staged) { resume(); return; }
      if (stopped === null) setHour(10, true);
      setKind(wished ?? 'fair', depots[0]);
      await toDepot(DEPOTS[0]);
      if (!found.length && !hinted) { hinted = true; talking.say(...aboutTiles('none', found)); }
    },
    language: () => {
      setLanguage(language() === 'pt' ? 'en' : 'pt');
      remember('language', language());
      words();
    },
    reset: () => {
      if (sure) { keep(NOTHING); look = NOTHING.vehicle; refit(); bought = []; }
      sure = !sure;
      words();
      if (!sure) $('play').focus();
    },
  };
  const showOptions = () => showSettings(jam, speaker.level, speaker.music, speaker.engine, quality);
  function set(what: Setting, value: number) {
    if (what === 'traffic') { jam = value; remember('traffic', String(value)); qualityChanged = true; }
    else if (what === 'volume') { speaker.setVolume(value); remember('volume', String(value)); }
    else if (what === 'music') { speaker.setMusic(value); remember('music', String(value)); }
    else if (what === 'engine') { speaker.setEngine(value); remember('engine', String(value)); }
    else {
      quality.choose(value < 0 ? null : value);
      qualityChanged = true;
      remember('graphics', quality.fixed ? 'fixed' : 'automatic');
      remember('quality', String(quality.level));
      log.recent.length = 0;
    }
    showOptions();
  }
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do], [data-run], [data-place], [data-buy], [data-car], [data-own], [data-colour], [data-set], [data-tile], [data-page]');
    if (!b || performance.now() - openedAt < 350) return; // not a key pressed for driving
    if (b.dataset.buy) purchase(b.dataset.buy as UpgradeId);
    else if (b.dataset.car) pick(b.dataset.car as VehicleId);
    else if (b.dataset.own) purchaseCar(b.dataset.own as Exclude<VehicleId, 'city' | 'hatch'>);
    else if (b.dataset.colour) spray(b.dataset.colour as ColourId);
    else if (b.dataset.tile) { if (!found.includes(b.dataset.tile as TileId)) $('tile-search').focus(); }
    else if (b.dataset.page) showPage(b.dataset.page as ReturnType<typeof pageNow>);
    else if (b.dataset.run) startRun(b.dataset.run as RunId);
    else if (b.dataset.place) goTo(b.dataset.place);
    else if (b.dataset.set) set(b.dataset.set as Setting, Number(b.dataset.value));
    else actions[b.dataset.do!]();
  });
  /** Escape closes a dialog, except where there is a choice to make. */
  function leave(d: HTMLElement) {
    if (d.id === 'big-map') closeMap();
    else if ('back' in d.dataset) actions.back();
    else if (!('stay' in d.dataset)) resume();
  }
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('cancel', (e) => { e.preventDefault(); leave(d); });
  // what the mouse, the keys or the gamepad are on is shown beside the wall
  $('wall').addEventListener('focusin', (e) => { const id = (e.target as HTMLElement).dataset.tile; if (id) chooseTile(id as TileId, found, tileStreet); });
  $('found').addEventListener('animationend', () => { $('found').hidden = true; });
  $('places').append(...PLACES.map((p) => { const b = document.createElement('button'); b.dataset.place = p.id; return b; }));

  function words() {
    fillWords(language(), input.device);
    document.body.classList.toggle('pad', input.device === 'gamepad');
    const t = text();
    $('so-far').textContent = progress.days || progress.savings ? [t.savings(money(progress.savings)), ...(progress.best ? [t.best(money(progress.best))] : [])].join(' · ') : '';
    for (const b of document.querySelectorAll<HTMLElement>('[data-do=reset]')) { b.hidden = !progress.days; b.textContent = sure ? t.resetSure : t.reset; }
    const ready = canBuyAny(progress);
    for (const b of document.querySelectorAll('[data-do=garage]:not(.main)')) b.textContent = ready ? t.garageReady : t.garage;
    $('play').textContent = progress.days ? t.playOn(day()) : t.play;
    $('free').textContent = way.includes('menu') ? t.keepDriving : t.freeDrive;
    $('how-done').textContent = $('how-done').dataset.do === 'back' ? t.back : t.letsGo;
    if ($('savings').textContent) $('savings').textContent = t.savings(money(progress.savings));
    if (behind === 'garage') { showGarage(progress, look, depot().id, kindToday(), found); garage.show(look, colourOf(progress, look), inside(progress, look)); }
    talking.again();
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
    model.root.visible = rig.view !== 'bonnet';
    model.update(dt, { speed: car.speed, slope: car.bodySlope, bank: car.bodyBank, lift: car.lift, steer: car.steer, forward: car.forwardAcceleration, side: car.sideAcceleration, braking: input.controls.brake > 0 && car.speed > 0.3, shine: tunnelLamps.shine(x, z, y), special: onRoof && { condition: onRoof.condition, awake: !!onRoof.care?.awake, hurt: !!onRoof.care?.hurt, speed: car.speed, forward: car.forwardAcceleration, hour } });
    if (run) {
      const t = run.phase === 'count' ? 0 : run.clock - STEP * (1 - mix), old = trails[run.course.id], pose = old && t < old.length + 0.5 ? old.pose(t) : null;
      ghost.show(pose, pose ? Math.hypot(pose.x - x, pose.z - z) : 0);
    }
    rig.update(dt, x, y + car.lift, z, car.bodySlope, yaw, car.speed, input.look, city.walls, surfaces);
    paintCity(x, y, z, yaw, dt, rig.view !== 'bonnet');
  }

  /** Draws everything around the player's car, seen from where the camera is. watched: nothing may stand between the camera and the car. */
  function paintCity(x: number, y: number, z: number, yaw: number, dt: number, watched = false) {
    sky.position.copy(camera.position);
    const { body, roof } = car.vehicle, middle = watched ? { x, y: y + roof * 0.6, z } : null;
    treesSeenFrom(camera.position);
    city.clearView(camera, watched ? { x, y, z, yaw, body, roof } : null);
    others.begin(camera);
    inTheWay.look(camera.position, middle);
    for (const c of traffic.cars) others.add(c, inTheWay.hides(c) ? HIDDEN : c.braking ? 2 : 1, camera);
    for (const c of parked.cars) others.add(c, inTheWay.hides(c) ? HIDDEN : 0, camera);
    for (const t of trams.all) for (const p of t.parts) {
      if (p.hidden || Math.hypot(p.x - camera.position.x, p.z - camera.position.z) > city.viewDistance) continue;
      const gone = inTheWay.hides(p);
      others.add(p, gone ? HIDDEN : t.speed < 0.2 ? 2 : 1, camera);
      const top = ROOFS[t.kind];
      if (t.kind === 'old' || (p.kind === MIDDLE && p === t.parts[1])) others.add(p, gone ? HIDDEN : 0, camera, t.kind === 'old' ? POLE : PANTOGRAPH, top, Math.max(0.05, p.wire - top));
    }
    if (funicular && Math.hypot(funicular.cabin.x - camera.position.x, funicular.cabin.z - camera.position.z) < city.viewDistance) { others.add(funicular.cabin, 1, camera); others.add(funicular.frame, 1, camera); }
    others.end();
    figures.draw(people.all, camera, x, z, people.range);
    plumage.draw(birds, camera, x, z);
    debris.draw(dt, wrecks, camera);
    wake.draw(dt, { x, y, z, yaw, vx: car.vx, vz: car.vz, jumping: car.jumping, sliding: car.sliding, id: car.vehicle.id }, kind === 'rain' ? 1 - ambience.now.tunnel : 0);
    furniture.draw(x, z, wrecks); site.draw(x, z, wrecks);
    hunt.draw(dt, x, z, found, !run && behind === 'road');
    light.moment.value = (light.moment.value + dt) % 3600;
    rain.draw(dt, kind === 'rain' ? 1 - ambience.now.tunnel : 0, camera, car.vx, car.vz, renderer.domElement.height);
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
      hunt.sample.visible = true;
      rehearse(() => { lamps.on = !lamps.on; render(); lamps.on = !lamps.on; });
      hunt.sample.visible = false;
    }
    render();
  }

  /** The trams and the funicular go on everywhere, but only while the game does. */
  function moveTrams(dt: number) { trams.step(dt, me, traffic.cars); funicular?.step(dt); }

  /** Whether the player would see something appear at a place. */
  function seen(x: number, y: number, z: number) {
    const p = camera.position;
    spot.set(x, y + 1, z).project(camera);
    return spot.z < 1 && Math.abs(spot.x) < 1.15 && Math.abs(spot.y) < 1.3 && city.walls.firstHit(p.x, p.z, x, z, p.y, y + 1.2) === 1;
  }

  function menuFrame(d: HTMLDialogElement) {
    const { x, y } = input.step;
    if (x || y) {
      const all = [...d.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')].filter((b) => b.offsetParent && b !== document.activeElement), now = document.activeElement?.closest('dialog') === d && document.activeElement !== d ? document.activeElement! : null;
      const i = now ? next(now.getBoundingClientRect(), all.map((b) => b.getBoundingClientRect()), x, y) : 0;
      if (all[i]) all[i].focus();
      else d.scrollBy({ top: y * 90 });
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

  /** Changes the quality when the pictures take too long, or go so fast that there is room for more. */
  function adapt() {
    if (log.recent.length < 90 || testing) return;
    if (quality.measure([...log.recent].sort((a, b) => a - b)[60])) {
      qualityChanged = true; // applied just before the next drawing, because it clears the picture
      if (!params.has('quality')) remember('quality', String(quality.level));
    }
    log.recent.length = 0;
  }

  function tick(real: number, now: number) {
    const dt = Math.min(0.1, Math.max(0, real));
    input.update();
    const d = opened();
    if (d) {
      menuFrame(d);
      if (qualityChanged) { qualityChanged = false; applyQuality(); if (d.id === 'settings') showOptions(); }
      if (behind === 'garage') garage.draw(dt, input.look);
      else if (behind === 'title') { drawTitle(dt); log.add(real * 1000, true); adapt(); }
      else if (cleared || d.id === 'settings') { city.update(car.x, car.z, car.x, car.z); draw(0, 1); }
      cleared = false;
      return;
    }
    if (input.pressed.has('pause')) { pause(); return; }
    if (input.pressed.has('map')) { openMap(); return; }
    if (input.pressed.has('camera')) { rig.toggle(); remember('camera', rig.view); }
    choose();
    if (input.pressed.has('reset') && (!run || run.free)) toRoad(car.x, car.z);
    if (input.pressed.has('time') && !shift && !run) { const from = hurry ? HOUR[hurry] : hour; hurry = TIMES.find((t) => HOUR[t] > from + 0.1) ?? TIMES[0]; }
    if (input.pressed.has('stats')) $('stats').hidden = !$('stats').hidden;

    Object.assign(heard, { impact: 0, touching: false, broke: smashed });
    smashed.length = 0;
    const ready = city.readiness(car.x, car.z, 1) === 1; // never drive into a street that is not there yet
    if (ready) {
      left += dt;
      while (left >= STEP) {
        Object.assign(last, { x: car.x, y: car.y, z: car.z, yaw: car.yaw });
        if (run && !run.free) Object.assign(input.controls, { throttle: 0, brake: car.speed > 1 ? 0.7 : 0, handbrake: car.speed <= 1 });
        else if (pilot) Object.assign(input.controls, pilot.drive(car, STEP));
        if (run?.phase !== 'count') car.step(STEP, input.controls, city.walls, surfaces);
        traffic.bump(car);
        for (const c of parked.cars) if (Math.abs(c.x - car.x) < 6 && Math.abs(c.z - car.z) < 6 && Math.abs(c.y - car.y) < 2) knock(car, c);
        for (const s of works.sites) if (Math.hypot(s.x - car.x, s.z - car.z) < s.reach + 5) for (const o of s.solids) knock(car, o);
        for (const t of trams.near) for (const p of t.parts) if (Math.abs(p.x - car.x) < 9 && Math.abs(p.z - car.z) < 9) knock(car, p);
        for (const { thing, vx, vz, hard } of car.broke.splice(0)) {
          wrecks.add(thing, vx, vz);
          debris.hit(thing.x, car.y + 0.7, thing.z, vx, vz, hard);
          smashed.push(thing.make);
          shift?.broke(thing.make);
        }
        if (car.impact > 0) { heard.touching = true; if (car.impact > heard.impact) { heard.impact = car.impact; heard.struck = car.struck; } }
        if (car.impact > 2) { input.rumble(car.impact / 15); shift?.hit(car.impact, car.struck === 'ground'); }
        daring.move(STEP, car);
        shift?.update(STEP, car);
        if (!run && !auto && !testing) { const s = reached(hunt.spots, found, car); if (s) takeTile(s.id); }
        if (run) { run.update(STEP, car); if (run.phase !== 'count') trail?.add(run.clock, car); }
        left -= STEP;
      }
      car.suspend(dt, surfaces);
      moveTrams(dt);
      if (input.horn) shift?.startle();
      traffic.step(dt, Object.assign(me, { x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: car.vx, vz: car.vz, turn: car.yawRate, horn: input.horn, bees: onRoof?.item.rule === 'bees' && !!onRoof.care?.awake }), seen);
      daring.pass(me, moving());
      if (built()) { welcome(dt); people.step(dt, me, traffic.cars, parked.cars, seen); }
      birds.step(dt, me, traffic.cars, people.all, seen);
      wrecks.step(dt, car.x, car.z, seen);
      parked.update(car.x, car.z, city.shown, car.y);
    } else log.stalls++;
    if (kind === 'rain' || kind === 'fog') ambience.update(car.x, car.z, car.y); // no rain in tunnels, also when the sound is off
    passTime(dt);
    talking.update(dt);

    const ground = terrain.at(car.x, car.z);
    if ((water.at(car.x, car.z) ? car.y < WATER + 1.2 : water.pond(car.x, car.z) && car.y < ground + 0.5) && !roads.onRoad(car.x, car.z, 3)) { notice(text().splash); shift?.loseTip(); if (shift && !talking.busy) talking.say(splash(shift.day)); toRoad(car.x, car.z); }
    else if (limit.passed(car.x, car.z)) { notice(text().edge); toRoad(car.x, car.z); }
    for (const m of daring.done.splice(0)) { const worth = shift?.dare(m) ?? 0; showMove(m, worth); if (worth) speaker.jingle('dared'); }
    if (daring.sliding) showMove({ kind: 'slide', size: daring.sliding }, 0, true);
    if (run) {
      followRun();
      if (run.phase === 'over') { endRun(); return; }
      for (const [i, m] of rings.entries()) { const g = run.gates[run.at + i]; if (g) m.update(now, Math.hypot(g.x - car.x, g.z - car.z), 0, !i); }
    }
    if (shift) {
      for (const e of announce(shift)) {
        const name = e.type === 'special' ? HAPPENS[e.what] : e.type === 'knock' && shift.jobs.some((j) => j.item.rule === 'big') ? 'jangle' : SIGNALS[e.type], lines = comments(e, shift, progress.regulars);
        if (name) speaker.jingle(name);
        if (e.type === 'known') { showStar(e.quarter, e.stars); speaker.jingle('star'); }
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
    people.cries.length = trams.rings.length = birds.sounds.length = 0;
    showSpeed(car.speed);
    showShift(shift, car, now);
    showRun(run, car);
    showCount(found, !shift && !run);
    showTime(hour);
    if (fittings.gps) gps.update(dt, car, target);
    if (log.frames % 2 === 0) { markTiles(); map.small($<HTMLCanvasElement>('minimap'), car, goals(), gps.path); }
    if (log.frames % 20 === 0) { const p = roads.nearest(car.x, car.z, 12, false, car.y); showStreet(p ? streets.of(p.edge) : ''); const q = quarters.at(car.x, car.z), fame = shift?.fame ?? progress.fame; people.known = starsIn(fame, q); showQuarter(q, fame); }

    log.add(real * 1000, city.readiness(car.x, car.z, SAFE_DISTANCE) === 1);
    adapt();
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
    setKind(wished ?? 'fair', { x, z });
    await travel(() => { car.y = y + terrain.at(x, z); toRoad(x, z, (degrees * Math.PI) / 180); });
  } else if (params.has('at')) { setKind(wished ?? 'fair', depots[0]); await goTo(params.get('at')!); }
  else if (auto) await startShift();
  else await toTitle();
  if (params.has('stats')) $('stats').hidden = false;
  if (import.meta.env.DEV || testing) Object.assign(window, { game: { car, daring, birds, wrecks, cafes, works, furniture, input, signPosts, roads, surfaces, terrain, city, log, renderer, rig, scene, sun, get pilot() { return pilot; }, get scale() { return scale; }, get run() { return run; }, hunt, get found() { return found; }, ghost, trails, get shift() { return shift; }, set auto(on: boolean) { auto = on; pilot = null; aim(); }, streets, traffic, parked, lanes, others, markers, map, get progress() { return progress; }, gps, talking, get host() { return host; }, startShift, tick, render, sunward, lamps, setTime, setHour, get hour() { return hour; }, speaker, ambience, heard, listen, people, figures, trams, paintCity, setKind, get kind() { return kind; } } });
  if (!params.has('bench')) requestAnimationFrame(frame); // tools/bench.js calls tick itself
}

start().catch((error) => {
  console.error(error);
  $('loading-text').textContent = text().loadFailed;
  $('progress').hidden = true;
});
