import type { DepotId, LandmarkId, PlaceId } from '../places.ts';
import type { ItemId, SpecialId } from '../game/items.ts';
import type { Happening } from '../game/special.ts';
import type { BridgeId, Medal, RunId } from '../game/runs.ts';
import type { AreaId, TileId } from '../game/tiles.ts';
import type { QuarterId } from '../game/quarters.ts';
import type { UpgradeId } from '../game/upgrades.ts';
import type { ColourId } from '../car/colours.ts';
import type { VehicleId } from '../car/vehicles.ts';

const landmarks = {
  saoBento: 'São Bento station', clerigos: 'Clérigos Tower', casaMusica: 'Casa da Música', bolhao: 'Bolhão market', camara: 'City Hall', campanhaStation: 'Campanhã station',
  se: 'Porto Cathedral', cristal: 'Crystal Palace gardens', santoAntonio: 'Santo António hospital', queijo: 'Castelo do Queijo', morro: 'Jardim do Morro',
  matosinhosMarket: 'Matosinhos market', stadium: 'The stadium', batalha: 'Praça da Batalha', marques: 'Praça do Marquês',
  pilar: 'Serra do Pilar monastery', beiraRio: 'Beira-Rio market', bomJesus: 'Bom Jesus church', matosinhosHall: 'Matosinhos town hall',
  carmo: 'Carmo church', trindade: 'Trindade church', lapa: 'Lapa church', almas: 'Capela das Almas', coliseu: 'Coliseu concert hall', bolsa: 'Palácio da Bolsa',
  alfandega: 'The old customs house', bomSucesso: 'Bom Sucesso market', fozChurch: 'Foz church',
  quartel: 'Praça da República barracks', trindadeStation: 'Trindade metro station', library: 'The public library', feup: 'Faculty of Engineering', silo: 'Silo Auto, on the roof',
  prison: 'The old prison', rectorate: 'University rectorate', lello: 'Lello bookshop', rivoli: 'Rivoli theatre', infanteHouse: 'Casa do Infante', guindais: 'Guindais funicular',
  cedofeitaChurch: 'Cedofeita church', justice: 'Palace of Justice', hospital: 'São João hospital', burgo: 'Burgo tower', planetarium: 'The planetarium', harmonia: 'Harmonia mill', military: 'Military Museum',
  paco: 'The bishops’ palace', cardosas: 'Palácio das Cardosas', comercio: 'The old newspaper garage', soaresReis: 'Soares dos Reis museum', botanic: 'The botanical garden',
  architecture: 'Faculty of Architecture', trams: 'Tram Museum',
} satisfies Record<LandmarkId, string> as Record<LandmarkId, string>;

const many = (one: string, more: string) => (count: number) => `${count} ${count === 1 ? one : more}`;

/** All the words in the game. pt.ts has the same ones in Portuguese. */
export const en = {
  locale: 'en-GB',
  other: 'Português', // the language you can switch to, in that language
  loading: 'Loading the city…',
  loadFailed: 'The city could not be loaded. Check your connection and reload the page.',
  speed: 'km/h',
  // title screen
  play: 'Play', playOn: (day: number) => `Continue: day ${day}`,
  howTitle: 'How to play', letsGo: 'Let’s go!',
  how: ['The first delivery is already in the car.', 'Follow the arrow, but choose your own streets: it points straight there, through walls and across the river.', 'Stop inside the ring to hand the package over. Be quick, and drive gently.', 'With several packages on board, you choose the order. The clock stops while you look at the map.', 'Close passes, long slides and jumps earn a tip, paid with the next delivery. Crash, and it is gone.', 'Some packages have a rule of their own, and pay better. The rule is on the card.'],
  startDay: (day: number, where: string) => `Start day ${day} ${where}`,
  freeDrive: 'Just drive around',
  best: (money: string) => `Best shift: ${money}`,
  controls: 'Controls',
  // settings
  settings: 'Settings',
  soundTitle: 'Sound', volume: 'Volume', volumes: ['Off', 'Low', 'Medium', 'Loud'], music: 'Music', musics: ['Off', 'Quiet', 'Normal'], engine: 'Your engine', engines: ['Off', 'Quiet', 'Normal'],
  graphics: 'Graphics', quality: 'Quality', automatic: 'Automatic', qualities: ['Best', 'High', 'Medium', 'Low'],
  qualityNow: (name: string) => `The game picks what runs smoothly on this computer. Now: ${name}.`,
  qualityWhat: ['Ink lines, soft shadows and the longest view.', 'Sharp, but without ink lines, and the haze is closer.', 'A slightly softer picture, and fewer people in the streets.', 'The fastest: a coarse picture, a short view, and the fewest people in the streets.'],
  difficulty: 'Difficulty', traffic: 'Traffic', traffics: ['Light', 'Normal', 'Heavy'],
  trafficWhat: ['Easier: fewer cars to get around.', 'The game as it is meant to be.', 'Harder: cars everywhere, and little room to overtake.'],
  // pause
  paused: 'Paused',
  keepDriving: 'Keep driving',
  endShift: 'End the shift',
  goTo: 'Go to',
  toTitle: 'Title screen',
  // on the road
  deliverTo: 'Deliver to',
  collectFrom: 'Collect from',
  timeOfDay: 'Time',
  shiftTime: 'Shift ends in',
  earned: 'Earned',
  timeLeft: 'Time left',
  lateBy: 'Late',
  package: 'Package',
  packageState: 'State of the package',
  map: 'City map',
  mapHint: 'The dashed line shows the direction, not the route.', mapRoute: 'The blue line is the route your GPS suggests.', mapChoose: { keyboard: 'Choose a package with a click or with its number.', gamepad: 'LB chooses another package.' },
  close: 'Close',
  creditMap: 'Map data ©', creditPeople: 'OpenStreetMap contributors', creditHeights: 'Heights:', creditChanged: 'adapted',
  // the credits page. Names and links are in index.html
  credits: 'Credits',
  creditBy: 'Concept and game design by', creditMade: 'Code, models, sounds and words made with Claude, by Anthropic.', creditMusic: 'Claude, after a theme by Eduardo Morais',
  creditMapTitle: 'Map', creditMapUse: 'Streets, buildings, trees, parks and walls, adapted for the game. House numbers are invented.',
  creditHills: '2 m ground model', creditHillsUse: 'Made smoother and lower for the game.', creditTrees: 'inventory of the trees on public land', creditTreesUse: 'Some moved a few metres to fit the streets of the game.',
  creditCodeTitle: 'Code', creditCode: 'The code is on', creditCodeLicence: 'under the MIT licence. 3D graphics:', creditThree: 'MIT licence.',
  creditInvented: 'Though the game is based on the real streets of Porto, Gaia, Matosinhos and other surrounding municipalities, we took some creative liberties. Do not use this game to find your way.',
  you: 'You',
  first: (item: string) => `${item} on board. Off you go!`,
  collected: (item: string) => `${item} on board`,
  several: (packages: number) => `${packages} packages on board. Choose your order!`,
  packages: (packages: number) => `${packages} packages`,
  another: { keyboard: 'E: another package', gamepad: 'LB: another package' },
  delivered: (money: string) => `Delivered! +${money}`,
  deliveredLate: (money: string) => `Delivered late. +${money}`,
  deliveredBroken: (money: string) => `Delivered, a bit battered. +${money}`,
  ruined: (item: string) => `${item}: ruined. No pay for that one.`,
  late: 'You are late. The pay is dropping.', lateOne: (item: string) => `${item}: late. The pay is dropping.`,
  lastMinute: 'One minute left in the shift',
  overtime: 'Time is up. Deliver this last one!', overtimeSeveral: 'Time is up. Deliver what is still on board!',
  knock: (percent: string) => `Careful! Package −${percent}`,
  broke: { lamp: 'Lamp post down', sign: 'Sign down', table: 'Table knocked over', chair: 'Chair knocked over', parasol: 'Parasol down', cart: 'Cart knocked over', barrier: 'Barrier down', cone: 'Cone knocked over' },
  // daring driving
  daring: 'Tip for daring', daringLost: (money: string) => `Tip gone: −${money}`,
  moves: { pass: (cm: string) => `Close one! ${cm} cm`, slide: (metres: string) => `Slide: ${metres} m`, jump: (metres: string) => `Jump: ${metres} m` },
  dared: { pass: many('close pass', 'close passes'), slide: many('slide', 'slides'), jump: many('jump', 'jumps') },
  bill: 'Bill for the damage',
  broken: { lamp: many('lamp post', 'lamp posts'), sign: many('sign', 'signs'), table: many('table', 'tables'), chair: many('chair', 'chairs'), parasol: many('parasol', 'parasols'), cart: many('cart', 'carts'), barrier: many('barrier', 'barriers'), cone: many('cone', 'cones') },
  // special packages: what they do on the way, their rules, what the bar shows, and how they arrive in poor condition
  happens: {
    cooling: () => 'The francesinha is getting cold!', waking: () => 'Don’t stop! The rooster is waking up', awake: () => 'The rooster is awake! Drive on!',
    leaned: (percent: string) => `The cake is leaning: −${percent}`, woken: (percent: string) => `He is asleep again: −${percent}`,
    bored: () => 'Faster! She is losing patience', sulked: (percent: string) => `She didn’t like that: −${percent}`, thrilled: (percent: string) => `She loved that! +${percent}`,
    shaken: (percent: string) => `The port is shaken up: −${percent}`, swung: (percent: string) => `The clock is losing time: −${percent}`,
    stung: () => 'The bees are out! Run, everybody!', calm: (percent: string) => `The bees are calm again: −${percent}`,
  } satisfies Record<Happening['what'], (percent: string) => string> as Record<Happening['what'], (percent: string) => string>,
  rules: {
    francesinha: 'It cools down: take it first', weddingCake: 'Take the corners slowly', rooster: 'Don’t stop, or he wakes up', piano: 'Heavy, and every knock puts it out of tune',
    guest: 'Be fast and daring: she hates to wait', oldPort: 'Stay on the road, with no jumps', clock: 'Set off and brake gently', beehive: 'No horn and no knocks',
  } satisfies Record<SpecialId, string> as Record<SpecialId, string>,
  states: { francesinha: 'Heat', weddingCake: 'Cake', rooster: 'Sleep', piano: 'Tuning', guest: 'Mood', oldPort: 'Port', clock: 'Clock', beehive: 'Bees' } satisfies Record<SpecialId, string> as Record<SpecialId, string>,
  arrived: {
    francesinha: (money: string) => `Delivered, but cold. +${money}`, weddingCake: (money: string) => `Delivered, but crooked. +${money}`,
    rooster: (money: string) => `Delivered, wide awake. +${money}`, piano: (money: string) => `Delivered, but out of tune. +${money}`,
    guest: (money: string) => `She got there, in a bad mood. +${money}`, oldPort: (money: string) => `Delivered, but shaken. +${money}`,
    clock: (money: string) => `Delivered, but running late. +${money}`, beehive: (money: string) => `Delivered, and buzzing. +${money}`,
  } satisfies Record<SpecialId, (money: string) => string> as Record<SpecialId, (money: string) => string>,
  // what does not break, but goes
  gone: { guest: 'She got out and walked. No pay for that trip.', beehive: 'The bees have moved out. No pay for that one.' } as Partial<Record<SpecialId, string>>,
  stopHere: 'Stop inside the ring',
  splash: 'Splash! Back to the road',
  edge: 'That is the edge of the map',
  // end of the shift
  dayOver: (day: number) => `Day ${day} is over`,
  newBest: 'Your best shift so far!',
  noDeliveries: 'No packages delivered this time.',
  columnPackage: 'Package', columnTo: 'To', columnTime: 'Time', columnState: 'State', columnPay: 'Pay',
  onTime: 'On time', wasLate: (time: string) => `${time} late`,
  total: 'Total',
  again: 'Next day',
  day: (day: number) => `Day ${day}`,
  savings: (money: string) => `Savings: ${money}`,
  // after the first day and after the second
  tomorrow: ['From tomorrow you carry two packages at once.', 'From tomorrow you carry up to three packages at once.'],
  startsAt: (where: string) => `Tomorrow you start ${where}.`,
  forecast: { rain: 'Forecast: rain and slippery streets.', fog: 'Forecast: fog by the river and the sea.', works: 'Roadworks: some streets will be closed.' },
  mapWorks: 'The yellow signs mark streets that are closed today.',
  reset: 'Start again from day 1', resetSure: 'This deletes your savings, cars, upgrades, customers and your good name. Press again to confirm',
  // the boss's request, and the regular customers
  request: 'Today’s request', requestDone: (bonus: string) => `done! +${bonus}`,
  requests: { onTime: (done: string, many: string) => `${done} of ${many} on time`, packages: (done: string, many: string) => `${done} of ${many} packages`, perfect: (done: string, many: string) => `${done} of ${many} without a scratch`, money: (done: string, many: string) => `${done} of ${many}` },
  customers: 'Customers', customersHow: 'Deliver on time and in good condition, and they tell you more and tip better.',
  unknown: 'Somebody you haven’t met yet', trust: (known: number, of: number) => `${known} of ${of} parts of the story`, present: 'with a present',
  regularCustomers: 'Regular customers',
  // a name in every quarter. Every star has its own word
  quarters: {
    ribeira: 'Ribeira', baixa: 'Baixa', cedofeita: 'Cedofeita', bonfim: 'Bonfim', campanha: 'Campanhã', paranhos: 'Paranhos', ramalde: 'Ramalde', lordelo: 'Lordelo', foz: 'Foz', matosinhos: 'Matosinhos', gaia: 'Gaia',
  } satisfies Record<QuarterId, string> as Record<QuarterId, string>,
  nameIn: 'Your name in the city', nameHow: (intact: string, tip: string, gift: string) => `Packages on time and above ${intact} make people talk. You get one new star a day at most, and each adds ${tip} to your tips there. With two, a shop sends you its packages. The third brings a present of ${gift}.`,
  known: ['Nobody knows you yet', 'A known face', 'A good name', 'One of us'], stars: (n: number, of: number) => `${n} of ${of} stars`,
  toNext: (n: number) => (n === 1 ? '1 good delivery to the next star' : `${n} good deliveries to the next star`),
  toGo: (n: number) => `${n} to go`,
  starTip: (percent: string) => `${percent} more in tips here`, starShop: (shop: string) => `New customer: ${shop}`, starGift: (gift: string) => `A present: +${gift}`,
  nameToday: 'People are talking',
  shops: {
    ribeira: { name: 'A Quinta Corda', what: 'guitar maker' }, baixa: { name: 'Papel Avulso', what: 'stationer' }, cedofeita: { name: 'Galeria Torta', what: 'art gallery' }, bonfim: { name: 'Barro & Filhos', what: 'pottery' },
    campanha: { name: 'Pão das Seis', what: 'bakery' }, paranhos: { name: 'Farmácia Ai Jesus', what: 'pharmacy' }, ramalde: { name: 'Parafuso a Menos', what: 'repair shop' }, lordelo: { name: 'Flores do Costume', what: 'florist' },
    foz: { name: 'Mais Uma Fatia', what: 'pastry shop' }, matosinhos: { name: 'Muita Lata', what: 'tinned fish' }, gaia: { name: 'Caves Soneca', what: 'port cellar' },
  } satisfies Record<QuarterId, { name: string; what: string }> as Record<QuarterId, { name: string; what: string }>,
  // timed runs
  runs: 'Timed runs', runsHow: 'From one place to another against the clock, by any way you like. The weather is fair and the traffic light every time. Your best try drives along as a ghost.',
  youDrive: (car: string) => `You drive: ${car}`,
  courses: {
    roof: 'Up to the roof', oldCity: 'The old streets', late: 'Late for class', bridges: 'Two bridges', train: 'Catch the train', sea: 'Along the sea', ring: 'The ring road', across: 'Right across town',
  } satisfies Record<RunId, string> as Record<RunId, string>,
  gates: { ...landmarks, arrabida: 'Arrábida bridge', luis: 'Luís I bridge, below', infante: 'Infante bridge', freixo: 'Freixo bridge' } satisfies Record<LandmarkId | BridgeId, string> as Record<LandmarkId | BridgeId, string>,
  medals: { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' } satisfies Record<Medal, string> as Record<Medal, string>,
  until: { gold: (time: string) => `Gold until ${time}`, silver: (time: string) => `Silver until ${time}`, bronze: (time: string) => `Bronze until ${time}` } satisfies Record<Medal, (time: string) => string> as Record<Medal, (time: string) => string>,
  noMedal: 'No medal', bestTime: (time: string) => `Best: ${time}`,
  finish: 'Finish', passBy: (n: number, of: number) => (of > 1 ? `Checkpoint ${n} of ${of}` : 'Checkpoint'), go: 'Go!',
  newBestTime: (apart: string) => `Your best time so far: ${apart}`, slower: (apart: string) => `Compared with your best: ${apart}`,
  runAgain: 'Again', otherRuns: 'Other runs', restart: 'Start again', giveUp: 'Give up the run',
  // lost tiles. The clues are from the grandfather's notebook: he wrote them for his wife
  tiles: 'Lost tiles', tilesShort: 'Tiles', tilesHow: 'Dona Odete’s grandfather hung 24 painted tiles around the city. Drive up to one and it is yours. The clues are from his notebook.',
  tilesFound: (n: number, of: number) => `${n} of ${of}`, notFound: 'Not found yet', tileNumber: (n: number) => `Tile ${n}`,
  gotTile: (name: string) => `Lost tile: ${name}`,
  showRoughly: 'Show me roughly where', mapTile: 'A lost tile hangs somewhere in the blue circle.',
  paintLater: (paint: string) => `All six: “${paint}” paint for your cars`, paintNow: (paint: string) => `“${paint}” paint is in the garage`, paintLocked: (paint: string, area: string) => `${paint}: find all six lost tiles of “${area}”`,
  paintFamous: (paint: string) => `${paint} paint: three stars in every quarter`,
  areas: { old: 'The old town', east: 'The north and the east', sea: 'Down to the sea', gaia: 'Gaia' } satisfies Record<AreaId, string> as Record<AreaId, string>,
  lost: {
    sunset: { name: 'The sunset', clue: 'A street called Virtues, and a wall to sit on. The sun goes down here every day, and people still clap.' },
    window: { name: 'The window', clue: 'There were cannons here once, and Victory got the street. Now there is only a window, as wide as the river.' },
    cat: { name: 'The cat', clue: 'The Codeçal stairs, close to the cathedral and the upper bridge. The car stops where the steps begin. The cat doesn’t.' },
    swallow: { name: 'The swallow', clue: 'A narrow street named after its view, below the old city wall. At the end of it, only those with wings go on.' },
    basil: { name: 'The pot of basil', clue: 'The Fontainhas promenade, high above the river. On the night of São João you smell the basil with your hand, never with your nose.' },
    snail: { name: 'The snail', clue: 'Round and round and round, up to the very top. This is where cars go to sleep. My head is still turning.' },
    star: { name: 'The star', clue: 'On the hill of Tadeu, at the end of a side street, the stars are so close that one of them stayed.' },
    fountain: { name: 'The fountain', clue: 'Beside the garden of Nova Sintra, where the city keeps its old fountains. It is the lane that goes down to nowhere.' },
    orange: { name: 'The orange', clue: 'An old estate in the east, Bonjóia, with a jewel in its name. The alley beside it is short, and so is the season for oranges.' },
    key: { name: 'The key', clue: 'Far to the east, past the railway station, a lane belongs to the saint who keeps the keys. He dropped one.' },
    watermill: { name: 'The watermill', clue: 'In the north, near São João hospital, a street is named after a watermill. The mill is gone, and so is the water. I painted both.' },
    spider: { name: 'The spider', clue: 'Out towards Rio Tinto there is a street called Ranha. Put an A in front of it, and in Portuguese it has eight legs.' },
    peacock: { name: 'The peacock', clue: 'Behind the Crystal Palace gardens, a street between two estates. The neighbour has a hundred eyes, and screams.' },
    shell: { name: 'The shell', clue: 'In old Foz, an alley with the name of a shellfish that never lets go of its rock. It is so narrow that your car won’t let go either.' },
    teacup: { name: 'The teacup', clue: 'In Foz, the English came to the beach in hats, and drank tea in the wind. The cup is still here.' },
    lighthouse: { name: 'The lighthouse', clue: 'The Hill of Light, in Foz, had a lamp for ships long before it had one for the street.' },
    duck: { name: 'The duck', clue: 'An alley called Carreiras, at the edge of the big city park. The ducks cross it without looking.' },
    sardine: { name: 'The sardine', clue: 'In Matosinhos, a little square called Ribeirinha. Follow the smell of the grill, and then follow the cats.' },
    barrel: { name: 'The barrel', clue: 'A steep lane up to the Serra, among the wine cellars. A full barrel goes down faster than you go up.' },
    boat: { name: 'The rabelo boat', clue: 'Up the river, on the Gaia side, there is a beach called Areinho. The wine came past it in boats like this one, and so did I.' },
    rooster: { name: 'The rooster', clue: 'Across the river from Fontainhas, some stairs are named after a factory. The whistle blew at six. The rooster was earlier.' },
    bridge: { name: 'The bridge', clue: 'Seen from Gaia, the Arrábida bridge is one single jump. I went to the end of the street of the north quay, to count lorries.' },
    laundry: { name: 'The washing', clue: 'In Afurada, the streets wear trousers. Go to the little square on the slope, and mind the socks.' },
    heron: { name: 'The heron', clue: 'Where the river meets the sea, on the Gaia side, an old estate looks down on the sand. Somebody there stands on one leg all day.' },
  } satisfies Record<TileId, { name: string; clue: string }> as Record<TileId, { name: string; clue: string }>,
  // the cars and vans
  garage: 'Garage', garageReady: 'Garage: upgrade ready', garageAll: 'Cars and vans',
  power: 'Power', turning: 'Agility', care: 'Smooth ride', marks: (n: number, of: number) => `${n} of ${of}`, takes: (packages: number) => `Takes up to ${packages} packages`,
  vehicles: {
    city: { name: 'City car', what: 'Turns in any street and stops in no time. It is so light that heavy packages slow it down.' },
    hatch: { name: 'Hatchback', what: 'A bit of everything: quick enough, small enough and tough enough.' },
    estate: { name: 'Estate', what: 'Long and calm. Packages travel softly, and it hardly notices their weight.' },
    van: { name: 'Small van', what: 'One more package in every round, and pianos too. Taller, and never in a hurry.' },
    bigVan: { name: 'Large van', what: 'Two more packages in every round, and pianos too. Wide and heavy: breathe in for the old streets.' },
  } satisfies Record<VehicleId, { name: string; what: string }> as Record<VehicleId, { name: string; what: string }>,
  colour: 'Colour',
  colours: {
    red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', turquoise: 'Turquoise', blue: 'Blue', wine: 'Port wine', pink: 'Pink', white: 'White', graphite: 'Graphite',
    azulejo: 'Tiles', calcada: 'Pavement', beach: 'Beach tent', grapes: 'Grapes', filigree: 'Filigree',
  } satisfies Record<ColourId, string> as Record<ColourId, string>,
  // the workshop
  upgradesTitle: 'Upgrades', forAll: 'for every car', notYet: (car: string) => `${car} · once you own it`,
  back: 'Back',
  buy: (price: string) => `Buy for ${price}`, fitted: 'Fitted', level: (level: number, of: number) => `level ${level} of ${of}`,
  upgrades: {
    boxes: { name: 'Padded boxes', what: 'Packages suffer much less when you hit something.' },
    gps: { name: 'GPS', what: 'Shows a good route to the package you choose, on both maps.' },
    tyres: { name: 'Better tyres and brakes', what: 'The car holds on in corners and stops sooner.' },
    engine: { name: 'Tuned engine', what: 'The car pulls away faster, even when it is full.' },
    rack: { name: 'Roof rack', what: 'Room for one more package in every round, close to the others.' },
  } satisfies Record<UpgradeId, { name: string; what: string }> as Record<UpgradeId, { name: string; what: string }>,
  hints: {
    keyboard: 'Drive: WASD or arrows · Handbrake: Space · Map: M · Another package: E · Horn: H · Camera: C · Back to the road: R · Menu: Esc',
    gamepad: 'Steer: left stick · Go: RT · Brake: LT · Handbrake: A · Map: X · Another package: LB · Horn: press the left stick · Camera: Y · Back to the road: View · Menu: Start',
  },
  items: {
    books: 'Books', cake: 'Birthday cake', flowers: 'Flowers', medicine: 'Medicine', tiles: 'Hand-painted tiles', crockery: 'Crockery', guitar: 'Portuguese guitar',
    computer: 'Computer', bread: 'Fresh bread', painting: 'Painting', washer: 'Washing machine', papers: 'Urgent papers', fish: 'Fresh fish',
    francesinha: 'Francesinha', weddingCake: 'Wedding cake', rooster: 'Sleeping rooster', piano: 'Piano', guest: 'Late wedding guest', oldPort: 'Barrel of old port', clock: 'Grandfather clock', beehive: 'Beehive', port: 'Port wine', tins: 'Tinned sardines',
  } satisfies Record<ItemId, string> as Record<ItemId, string>,
  places: {
    aliados: 'Aliados', ribeira: 'Ribeira', boavista: 'Boavista', foz: 'Foz do Douro', matosinhos: 'Matosinhos', campanha: 'Campanhã', antas: 'Antas', gaia: 'Gaia',
  } satisfies Record<PlaceId, string> as Record<PlaceId, string>,
  // where a day of work starts
  depots: {
    office: 'at the office', campanha: 'in Campanhã', boavista: 'in Boavista', gaia: 'in Gaia', antas: 'in Antas', foz: 'in Foz', matosinhos: 'in Matosinhos', paranhos: 'in Paranhos', ramalde: 'in Ramalde',
  } satisfies Record<DepotId, string> as Record<DepotId, string>,
  landmarks,
};
export type Text = typeof en;
