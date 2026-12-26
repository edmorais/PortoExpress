import type { LandmarkId, PlaceId } from '../places.ts';
import type { ItemId } from '../game/items.ts';
import type { UpgradeId } from '../game/upgrades.ts';
import type { VehicleId } from '../car/vehicles.ts';

/** All the words in the game. pt.ts has the same ones in Portuguese. */
export const en = {
  locale: 'en-GB',
  other: 'Português', // the language you can switch to, in that language
  loading: 'Loading the city…',
  loadFailed: 'The city could not be loaded. Check your connection and reload the page.',
  speed: 'km/h',
  // start screen
  tagline: 'Eight minutes, a few packages and a city full of front doors.',
  how: ['The first delivery is already in the car.', 'Follow the arrow, but choose your own streets: it points straight there, through walls and across the river.', 'Stop inside the ring to hand the package over. Be quick, and drive gently.', 'With several packages on board, you choose the order. The clock stops while you look at the map.'],
  startShift: 'Start the shift',
  freeDrive: 'Just drive around',
  best: (money: string) => `Best shift: ${money}`,
  controls: 'Controls',
  sound: (volume: string) => `Sound: ${volume}`,
  volumes: ['off', 'low', 'medium', 'loud'],
  // pause
  paused: 'Paused',
  keepDriving: 'Keep driving',
  endShift: 'End the shift',
  goTo: 'Go to',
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
  tomorrow: ['Tomorrow you start with two packages on board.', 'Tomorrow you will carry up to three packages at once.'],
  reset: 'Start again from day 1', resetSure: 'This deletes your savings, vans, upgrades and customers. Press again to confirm',
  // the boss's request, and the regular customers
  request: 'Today’s request', requestDone: (bonus: string) => `done! +${bonus}`,
  requests: { onTime: (done: string, many: string) => `${done} of ${many} on time`, packages: (done: string, many: string) => `${done} of ${many} packages`, perfect: (done: string, many: string) => `${done} of ${many} without a scratch`, money: (done: string, many: string) => `${done} of ${many}` },
  customers: 'Customers', customersHow: 'Deliver on time and in good condition, and they tell you more and tip better.',
  unknown: 'Somebody you haven’t met yet', trust: (known: number, of: number) => `${known} of ${of} parts of the story`, present: 'with a present',
  // the cars and vans
  garage: 'Your car', garageAll: 'Cars and vans', inUse: 'in use',
  power: 'Power', turning: 'Agility', care: 'Smooth ride', marks: (n: number, of: number) => `${n} of ${of}`, takes: (packages: number) => `Takes up to ${packages} packages`,
  vehicles: {
    city: { name: 'City car', what: 'Turns in any street and stops in no time. It is so light that heavy packages slow it down.' },
    hatch: { name: 'Hatchback', what: 'A bit of everything: quick enough, small enough and tough enough.' },
    estate: { name: 'Estate', what: 'Long and calm. Packages travel softly, and it hardly notices their weight.' },
    van: { name: 'Small van', what: 'One more package in every round, close to the others. Taller, and never in a hurry.' },
    bigVan: { name: 'Large van', what: 'Two more packages in every round. Wide and heavy: breathe in for the old streets.' },
  } satisfies Record<VehicleId, { name: string; what: string }> as Record<VehicleId, { name: string; what: string }>,
  // the workshop
  workshop: 'Workshop', workshopReady: 'Workshop: upgrade ready',
  back: 'Back',
  buy: (price: string) => `Buy for ${price}`, fitted: 'Fitted', level: (level: number, of: number) => `level ${level} of ${of}`,
  upgrades: {
    gps: { name: 'GPS', what: 'Shows a good route to the package you choose, on both maps.' },
    boxes: { name: 'Padded boxes', what: 'Packages suffer much less when you hit something.' },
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
  } satisfies Record<ItemId, string> as Record<ItemId, string>,
  places: {
    aliados: 'Aliados', ribeira: 'Ribeira', boavista: 'Boavista', foz: 'Foz do Douro', matosinhos: 'Matosinhos', campanha: 'Campanhã', antas: 'Antas', gaia: 'Gaia',
  } satisfies Record<PlaceId, string> as Record<PlaceId, string>,
  landmarks: {
    saoBento: 'São Bento station', clerigos: 'Clérigos Tower', casaMusica: 'Casa da Música', bolhao: 'Bolhão market', camara: 'City Hall', campanhaStation: 'Campanhã station',
    se: 'Porto Cathedral', cristal: 'Crystal Palace gardens', santoAntonio: 'Santo António hospital', queijo: 'Castelo do Queijo', morro: 'Jardim do Morro',
    matosinhosMarket: 'Matosinhos market', stadium: 'The stadium', batalha: 'Praça da Batalha', marques: 'Praça do Marquês',
    pilar: 'Serra do Pilar monastery', beiraRio: 'Beira-Rio market', bomJesus: 'Bom Jesus church', matosinhosHall: 'Matosinhos town hall',
  } satisfies Record<LandmarkId, string> as Record<LandmarkId, string>,
};
export type Text = typeof en;
