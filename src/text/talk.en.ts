import type { RequestKind } from '../game/boss.ts';
import type { Owner } from '../city/breakable.ts';
import type { Unusual } from '../game/days.ts';
import type { SpecialId } from '../game/items.ts';
import type { RegularId } from '../game/regulars.ts';
import type { QuarterId } from '../game/quarters.ts';
import type { DepotId } from '../places.ts';
import type { Medal } from '../game/runs.ts';
import type { AreaId } from '../game/tiles.ts';
import type { UpgradeId } from '../game/upgrades.ts';
import type { VehicleId } from '../car/vehicles.ts';

/** Everything that the boss and the regular customers say. talk.pt.ts has the same in Portuguese. */
interface Boss {
  name: string;
  /** At the start of the first three days. */
  mornings: string[];
  /** Where the day starts, from the second day on. */
  depots: Record<DepotId, string[]>;
  /** What she asks for: how many packages, or how much money, and what she pays for it. */
  requests: Record<RequestKind, ((many: string, bonus: string) => string)[]>;
  requestDone: ((bonus: string) => string)[];
  ruined: string[];
  splash: string[];
  /** On a day with rain, fog or roadworks. The first line explains it, and comes the first time. */
  kinds: Record<Unusual, string[]>;
  /** The first thing that is knocked over on a day, by whose it was: a lamp post or a sign, what belongs to a café or a cart, or a barrier. */
  broke: Record<Owner, string[]>;
  /** The first time on a day that daring driving earns a tip. */
  daring: string[];
  /** When a special package comes on board (the first line explains it, and comes only once), and how it went. */
  special: Record<SpecialId, { on: string[]; good: string; bad: string }>;
  /** To somebody who has never driven a van. */
  noVan: string;
  /** After the first meeting with a regular customer, and when all the stories have been told. */
  regulars: string; everyone: string;
  /** A name in every quarter: when the player is known in a second one, when the first shop comes (and then each of the shops), after a third star, and when there are no more stars to get. */
  names: { first: string; shop: string; shops: Record<QuarterId, string>; third: string[]; all: string };
  /** On the day after something was bought. The first line is for the first time, and the others for the same thing again, better or in another car. */
  upgrades: Record<UpgradeId | Extract<VehicleId, 'estate' | 'van' | 'bigVan'>, string[]>;
  /** At the end of a day, from poor to excellent. */
  verdicts: string[][];
  /** After a timed run: which medal it was, or that an earlier try was quicker. */
  runs: Record<Medal | 'none' | 'slower', string[]>;
  /** Lost tiles: to somebody who drives around and has none yet, after the first one, after the last one of a part of the city, and after the very last one. */
  tiles: { none: string; first: string; areas: Record<AreaId, string>; all: string };
}
interface Customer {
  name: string;
  /** For the list of customers. */
  about: string;
  /** One part for every package that pleases them. The last one comes with a present. src/game/regulars.ts says what is in each package. */
  story: string[];
  /** When the story is over. */
  later: string[];
  late: string; battered: string;
}
export interface Talk { boss: Boss; regulars: Record<RegularId, Customer> }

export const en: Talk = {
  boss: {
    name: 'Dona Odete',
    mornings: [
      'Good morning! I’m Dona Odete and I run this company. The company is you, me and the cat. Bring the car back in one piece.',
      'You came back! The cat lost the bet. From today you carry two packages at once.',
      'Up to three packages at once from today. The car can take it. As for you, we’ll see.',
    ],
    depots: {
      office: ['Today you start here at the office. The cat has warmed your seat. Have a good look before you sit down.', 'You start at the office today. There’s coffee. On Monday it was fresh.'],
      campanha: ['Today you start in Campanhã, beside the station. The parcels come by train, and the train comes when it likes.', 'Campanhã again. If somebody asks you about platform seven, you don’t work there.'],
      boavista: ['Today you start in Boavista. My sister-in-law lends us a corner of her flower shop. Tell her that it smells nice.', 'It’s Boavista today. If you go round the roundabout three times, nobody minds. I’ve done it for years.'],
      gaia: ['Today you start in Gaia. A wine cellar lends us a corner. The barrels aren’t for delivery, I’ve asked.', 'It’s Gaia today. You get the best view and the steepest streets. That’s fair.'],
      antas: ['Today you start in Antas, near the stadium. If you hear fifty thousand people shouting, it isn’t about you.', 'It’s Antas today. If there’s a match, don’t tell anybody which club the cat supports.'],
      foz: ['Today you start in Foz. We share a kiosk with the ice-cream man. If a parcel is cold, it isn’t ours.', 'It’s Foz today. The sea air is free. Bring back as much as fits in the car.'],
      matosinhos: ['Today you start in Matosinhos, where the fish is. The cat offered to go in your place.', 'It’s Matosinhos today. If something moves in the car, it’s probably lunch.'],
      paranhos: ['Today you start in Paranhos, beside the university. The students lend us a corner. Don’t ask how long they’ve been there.', 'It’s Paranhos today. If they give you a thesis to deliver, don’t hurry. It has been late since 2019.'],
      ramalde: ['Today you start in Ramalde. A garage lends us a corner. If the car is missing a wheel, it was them.', 'It’s Ramalde today. Half of the streets go round a factory. The other half go round the first half.'],
    },
    requests: {
      onTime: [
        (many, bonus) => `${many} packages on time today and there’s ${bonus} extra for you. Somebody once called us punctual. I’d like to hear it again.`,
        (many, bonus) => `I want ${many} packages on time today, for ${bonus} extra. The clock in the office is fast, by the way. I did that on purpose.`,
        (many, bonus) => `I’ve promised that ${many} packages will arrive on time. Don’t make a liar of me and you get ${bonus} more.`,
      ],
      packages: [
        (many, bonus) => `There’s a mountain of parcels here and the cat is asleep on top. Deliver ${many} and I’ll add ${bonus}.`,
        (many, bonus) => `${many} packages today, please, and ${bonus} extra if you manage. If not, my sister-in-law also has a driving licence.`,
        (many, bonus) => `Today I want ${many} packages out of my sight. That’s worth ${bonus} to me.`,
      ],
      perfect: [
        (many, bonus) => `${many} packages without a scratch today, for ${bonus} extra. Yesterday somebody got a jigsaw puzzle. They had ordered a vase.`,
        (many, bonus) => `“Fragile” is not a decoration. ${many} packages without a scratch and I’ll give you ${bonus} more.`,
        (many, bonus) => `Drive as if I were in the back with soup on my lap. ${many} packages without a scratch: ${bonus} extra.`,
      ],
      money: [
        (many, bonus) => `The electricity bill has come. Earn ${many} today and I’ll add ${bonus}.`,
        (many, bonus) => `If you earn ${many} today, I’ll add ${bonus}. The cat thinks I’m too soft.`,
        (many, bonus) => `I dreamt that we earned ${many} in one day. Make it come true and you get ${bonus} more.`,
      ],
    },
    requestDone: [
      (bonus) => `That’s what I asked for! ${bonus} for you. Don’t tell the cat.`,
      (bonus) => `Well, well. ${bonus} for you. I knew it. I almost knew it.`,
      (bonus) => `Done already? ${bonus} for you. Next time I’ll have to ask for more.`,
    ],
    ruined: [
      'What was that noise? No, don’t tell me. On the form I’ll write “lost in the fog”.',
      'That package won’t complain any more. The customer will, and they have my number.',
      'I told them it was the seagulls. They didn’t believe me.',
    ],
    splash: ['A car is not a boat. I’ve checked the papers.', 'If you see my umbrella down there, bring it back.'],
    kinds: {
      rain: ['It’s raining. The tyres will slide and the brakes will take their time, so take yours as well.', 'Rain again. The cat looked out of the window and called in sick. Brake early.', 'It’s pouring. Today the city is a mirror: lovely to look at, terrible to stop on.'],
      fog: ['There’s fog on the river. Up in the hills it clears, but down there you’ll need the map more than your eyes.', 'Fog again. The foghorn kept me up all night. Look at the map, because you won’t see the corners.', 'This morning I couldn’t find the office. I was in it. Mind the fog by the river.'],
      works: ['They’re digging up some streets today. A yellow sign on your map means closed. Find a way around, and leave the barriers alone.', 'Roadworks again. Last week they buried a pipe, and today they want to know where. The map shows which streets are closed.', 'More holes in the streets. The city calls it progress. Progress has closed a few streets, so look at the map.'],
    },
    broke: {
      city: ['The city council has just phoned. They count their lamp posts, you know. Every single one.', 'Something fell over, I heard it from here. The city sends the bill, and I pass it on.', 'Streets are for driving on. The furniture stays where it is.'],
      cafe: ['A café owner has just phoned. They asked whether the car would like a coffee too.', 'A table is for putting a cup on. It is not for putting a car on.', 'Chairs are flying through the streets, says the radio. I do hope it’s the wind.'],
      works: ['The roadworks people have just phoned. The barrier was there for a reason. The reason is a hole.', '“Closed” means closed. It doesn’t mean “closed for everybody else”.', 'They want a new barrier, and they want you to pay for it. I told them that the old one was very old.'],
    },
    daring: ['A customer says that you fly. I told them it was the wind. They paid extra, so let it be the wind.', 'You got a tip for going round a corner sideways? In my day we got tips for arriving.', 'I don’t want to know how you earned that tip. The cat does. The cat wants every detail.'],
    special: {
      francesinha: {
        on: ['That’s a francesinha, and it’s hot. It won’t be for long. Take it there first, the other customers can wait.', 'Another francesinha. The sauce is a secret, so no licking the lid. And hurry, it’s getting cold.', 'A francesinha for somebody who is very hungry. They’re already at the window. Go, go, go!'],
        good: 'Still hot! They burned their tongue and said thank you.', bad: 'Cold sauce and hard cheese. They say that it keeps the door open very well.',
      },
      weddingCake: {
        on: ['A wedding cake, three floors high. Take the corners slowly, or the groom ends up in the custard.', 'Another wedding! Take the corners as if my mother were in the back, holding the cake.', 'This cake is for two hundred guests. If a floor is missing, somebody will count.'],
        good: 'The cake arrived straight! Straighter than the groom, I’m told.', bad: 'It left with three floors and arrived with two. I told them that it’s the modern style.',
      },
      rooster: {
        on: ['There’s a rooster asleep in that basket. The ride rocks him to sleep, so don’t stop. If he wakes up, the whole city will know.', 'The rooster again. He asked about you. Keep moving, and he’ll dream all the way.', 'The rooster is moving house once more. The neighbours paid for the trip. Let him sleep!'],
        good: 'He slept all the way! The cat wants to know how you do it.', bad: 'I heard him from here. Half of Gaia got up and had breakfast.',
      },
      piano: {
        on: ['A piano! That’s what vans are for. Don’t hit anything: I’ll hear about it, and so will the whole street.', 'Another piano. The customer lives on the fourth floor, of course. On the ground floor nobody ever plays.', 'This piano is older than I am, so treat it with respect. Small knocks count as well.'],
        good: 'Perfectly in tune! They played me something over the phone. The cat left the room.', bad: 'That piano only knows sad songs now. And it knows them badly.',
      },
      guest: {
        on: ['That’s no parcel, that’s a wedding guest, and she’s late! Drive fast, squeeze past things, take a jump. She likes that. Today, so do I.', 'Another wedding, and another guest who’s late. If you slow down, she sulks. If you fly, she sings.', 'She says she’s been ready for an hour. The hat was ready before she was. Step on it!'],
        good: 'She was there before the bride! She wants you to drive at her own wedding.', bad: 'She got there in time for the cake, and told everybody why. At least there was cake.',
      },
      oldPort: {
        on: ['That barrel of port is older than the three of us, cat included. Stay on the road and don’t jump, because it mustn’t be shaken.', 'Old port again. It has slept for forty years, so don’t wake it up now. Roads, not lawns.', 'Shaken, this is soup. Unshaken, it’s a fortune. Mind the hilltops.'],
        good: 'Not one bubble! They opened it and cried a little.', bad: 'They say it’s cloudy, and they don’t mean the weather. Forty years of peace, and then you came.',
      },
      clock: {
        on: ['A grandfather clock, and it’s always right. Set off gently and brake early, or it will tell stories instead of the time.', 'Another grandfather clock. Brake as if my coffee were on the dashboard.', 'This clock was wrong only once in its life, and the last driver still says sorry. No fast starts.'],
        good: 'Right to the second! I’ve set my watch by it. The cat has set its dinner by it.', bad: 'That clock struck thirteen. They asked me what to do with the extra hour.',
      },
      beehive: {
        on: ['A beehive! If you keep the peace, so will they. Don’t use the horn and don’t hit anything, or the whole street will run.', 'The bees are moving house again. Hands off the horn. They think it’s a challenge.', 'Thirty thousand bees, and every one of them has a temper. One knock, and you’ll have the pavement to yourself.'],
        good: 'Not one sting! They sent us a jar of honey. The cat is stuck to it.', bad: 'I have a list of the people who were stung. It’s in alphabetical order, and it has two pages.',
      },
    },
    noVan: 'Somebody wants a piano moved. I said yes. Then I looked at your car and said no. Pianos only travel by van.',
    regulars: 'That was one of our regulars. Treat them well: they tip better every time, and they’ll tell you things that they never tell me.',
    everyone: 'All our regulars now ask for you by name. The cat and I have talked about it. You can stay.',
    names: {
      first: 'Somebody asked me for “the one who drives for Dona Odete”. That’s you! Deliver well, and the whole city will learn your name.',
      shop: 'With a good name, the shops come to you. They pay better than the rest, but only one of them has packages each day.',
      shops: {
        ribeira: 'A guitar maker will only work with you. He listened to you taking the corners. He says they’re in D minor.',
        baixa: 'A stationer will only send paper with you. They need your signature three times. Then they’ll sell you the pen.',
        cedofeita: 'A gallery has hired us! If a painting looks crooked, leave it. Last time somebody straightened one, and it lost half its value.',
        bonfim: 'A pottery wants you to carry its plates. They watched you drive, and nobody cried. We’ve never had a better reference.',
        campanha: 'A bakery wants to work with you! They open at six. The cat is already wearing an apron.',
        paranhos: 'A pharmacy has hired us. I told them how you drive. They sell something for that, too.',
        ramalde: 'A repair shop wants to work with us. They mend everything, and there’s always one screw left over. Don’t ask where it came from.',
        lordelo: 'A florist wants you to bring the flowers! It’s my sister-in-law’s rival. Not a word at Sunday lunch.',
        foz: 'A pastry shop in Foz trusts you with its cakes. Count them when you leave. When you arrive, they count them.',
        matosinhos: 'A cannery in Matosinhos wants to work with you. The cat read the contract twice, and signed it with his paw.',
        gaia: 'A port cellar in Gaia wants you to take the bottles. This time they really are for delivery. I asked twice.',
      },
      third: ['A present from the whole quarter! All that I ever got from them was a parking ticket.', 'They wave when you drive past. When I drive past, they take their children inside.', 'They talk about you at the café, and they only say nice things. I checked. Twice, with cake.'],
      all: 'The whole city knows your name now. Even the cat does. There’s a new paint in the garage, gold on black: filigree, as is only right.',
    },
    upgrades: {
      boxes: [
        'Padded boxes! I tested one with an egg, from the second floor. We still had an omelette, but a smaller one.',
        'More padding! Now the egg lands, looks around and asks to go again.',
      ],
      gps: [
        'A GPS? In my day we opened the window and asked somebody’s granny. The granny was never wrong.',
        'Another GPS? Park the cars side by side and let them argue. The garage was too quiet anyway.',
        'One more GPS! The grannies’ union called. They want to know what they did wrong.',
      ],
      tyres: [
        'New tyres, at last. The old ones were balder than my accountant.',
        'More new tyres! The old ones went to my cousin’s farm. Now nobody can overtake his goats.',
        'Tyres again? You change shoes more often than I do. And I go dancing on Saturdays.',
      ],
      engine: [
        'I heard the new engine from the office. So did the cat. It’s still under the cupboard.',
        'More horses under the bonnet! The neighbour already says good morning to you. From very far away.',
        'Another tuned engine! The windows here all shake in the same key. The cat prefers the radio.',
      ],
      rack: [
        'A roof rack! One more package every round. Mind the low branches and the ambitious seagulls.',
        'Another roof rack! The seagulls have asked me for the timetable.',
        'A rack again! You carry more on the roof than my aunt did when she came home for the holidays.',
      ],
      estate: ['The estate is ours! My cousin made a good price. Don’t ask what was in the back. The cat already did.'],
      van: ['A van of our own! Now we look like a serious company. Just don’t let anybody see the office.'],
      bigVan: ['That isn’t a van, it’s a flat on wheels. The cat has already chosen a room. Mind the narrow streets!'],
    },
    verdicts: [
      ['Everybody has a bad day. Preferably not two in a row.', 'I’ve had better days too. In 1987, for instance.', 'Let’s call it a warm-up.'],
      ['A decent day. The car only smells of fish a little.', 'Not bad. The cat opened one eye.', 'That pays for the petrol and a coffee. A small one.'],
      ['Good work. People are starting to know your car.', 'A good day! I nearly smiled. Ask the cat.', 'Keep this up and I’ll have the sign painted.'],
      ['Excellent. The whole city got its post.', 'I should frame a day like this. First I’d have to buy a frame.', 'Magnificent! Tomorrow I’ll buy the good biscuits.'],
    ],
    runs: {
      gold: ['Gold! If a customer asks, you never drove like that.', 'Gold! I’ll hang it above the desk, where the licence should be.', 'Gold! And to think I pay you by the package.'],
      silver: ['Silver! One good short cut, and it turns to gold.', 'Silver suits you. Gold would suit the office.', 'Silver! The cat wants to know what you were waiting for.'],
      bronze: ['Bronze! Now the same again, with less brake.', 'A bronze one is still a medal. I checked.', 'Bronze! Look at the map first. It is free.'],
      none: ['No medal, but you got there. The post can’t always say that.', 'I made two coffees while you were out. I drank both.', 'Now you know the way. Next time, use a shorter one.'],
      slower: ['You have done better. Your ghost is waiting at the finish, looking bored.', 'Beaten by yourself. At least it stays in the family.', 'Slower this time. We’ll say it was the wind.'],
    },
    tiles: {
      none: 'No packages today? Then look into the alleys. My grandfather painted tiles, and he hung twenty-four of them around the city.',
      first: 'One of my grandfather’s tiles! He hung them up so that my grandmother would go for walks with him. Five euros for each one you find.',
      areas: {
        old: 'The whole old town! Those six go on the kitchen wall. I’ve left a new paint in the garage for you. Tiles, what else?',
        east: 'North and east, all six! Grandfather got lost there every Sunday. There’s a paint like our pavements in the garage. Don’t walk on it.',
        sea: 'All six down to the sea! They still smell of salt. There’s a paint in the garage that looks like a beach tent.',
        gaia: 'Gaia is complete! Grandfather always came home from there singing. There’s a paint with grapes on it in the garage.',
      },
      all: 'All twenty-four! My grandmother gave up at nine, because of her feet. If I cry, it’s the onions. The cat will say the same.',
    },
  },
  regulars: {
    graca: {
      name: 'Dona Graça', about: 'Retired seamstress. Never in a hurry.',
      story: [
        'You’re new! The last driver never rang the bell. He just shouted. I like you already, my angel.',
        'The flowers aren’t for me. They’re for Senhor Adriano, upstairs. Don’t tell him who sends them.',
        'He thinks the parish sends them. The parish! Forty years on the same stairs, and he suspects the parish.',
        'The cake is for two. Last night he knocked on my door with a coffee pot in his hand. We talked until midnight.',
        'These are for the wedding! In June, at eighty-four. Take this, my angel. Half of it is your doing.',
      ],
      later: ['Adriano sends his regards. He sends them very loudly, he’s a little deaf.', 'You are coming to the wedding, aren’t you? Bring the car. It already smells of flowers.'],
      late: 'You’re late, my angel. No harm done, I’ve learned to wait. But the tea has gone cold.',
      battered: 'This box has seen better days. So have I, but nobody dropped me.',
    },
    baltasar: {
      name: 'Baltasar', about: 'Cook. Always in a hurry, and tips well for speed.',
      story: [
        'Fish! At last. I open in forty minutes and I’ve had a revolutionary idea. Don’t ask.',
        'All right, ask. A francesinha, with fish. Don’t make that face. The critics will make it for you.',
        'Three people have tried it. One of them cried. I’ve decided that it was joy.',
        'I needed new plates. The old ones took part in a discussion with a critic.',
        'It’s on the menu, and they queue in the rain for it! I named it after your car: the Express. This is your share.',
      ],
      later: ['The Express is sold out again! Come by after eleven. I always keep one for you.', 'Now they want one with meat. Meat, in a francesinha! People have no respect.'],
      late: 'Late! The customers wait for the plate, the plate waits for me, and I wait for nobody!',
      battered: 'What have you done to this? I’m the one who does the chopping here!',
    },
    tome: {
      name: 'Tomé', about: 'Plays the Portuguese guitar, mostly at night.',
      story: [
        'My guitar! The man who mended it wrote “handle with love” on the box. You did, didn’t you?',
        'A letter from the neighbours. All of them have signed it. This one looks like the dog.',
        'I’m playing on Saturday! My first concert that isn’t on a staircase.',
        'The neighbours again. They want to know when I practise… so that they can open their windows.',
        'Flowers? For me? “From the whole building.” Take this, please. It’s from my first concert, and I’d only spend it on strings.',
      ],
      later: ['Yesterday the first floor complained. I had stopped playing too early.', 'I’m writing a song about your horn. It only has one note, but what a note.'],
      late: 'Were you late? I only got up just now.',
      battered: 'I can hear from the box that something is out of tune.',
    },
    helena: {
      name: 'Professor Helena', about: 'Historian. Writes about every street in Porto.',
      story: [
        'Careful with these. They’re older than your car. Not by much, I admit.',
        'I’m writing a book about every street in Porto. I started in 1989. I’ve reached the letter B.',
        'If you’re ever caught going the wrong way up a street, say that it was legal in 1887. I have the document.',
        'My great-grandfather. He delivered parcels too, with an ox. In the rush hour he was faster than you.',
        'The first copies! Page 212: “a small red car, always in a hurry”. That’s you. You’re history now. So is this banknote, take it.',
      ],
      later: ['I’ve started on volume two. It’s about the streets that you drive down the wrong way.', 'My students ask me whether you really exist. I tell them to look both ways.'],
      late: 'In 1755 the post was late too. But they’d had an earthquake.',
      battered: 'I love old things that show their age. This one was new.',
    },
    quintela: {
      name: 'Senhor Quintela', about: 'Retired engineer. Notices every scratch.',
      story: [
        'You arrived in good time. I’ll make a note of it. I make a note of everything.',
        'No, I don’t need a washing machine. I need its motor. It’s for a project. I’ve said too much.',
        'The prototype works! It has found eleven socks. None of them are mine.',
        'There was an incident with the other motor. The garage has no door now. On the other hand, it has a lot of light.',
        'The patent! The first machine in the world that finds the other sock. This is for you: I’ve calculated your share.',
      ],
      later: ['Two hundred socks this month. And you, on time again. I’ve noted down both.', 'Next, a machine that finds the lids of plastic boxes. That one could take ten years.'],
      late: 'Late. I’ve noted it down. In red.',
      battered: 'There’s a scratch here. And here. I’ll send you the drawing.',
    },
    bia: {
      name: 'Bia', about: 'Nine years old. Runs the street’s newspaper.',
      story: [
        'I’m Bia, I’m nine and I run this street’s newspaper. My gran signs for the parcels. I sign the articles.',
        'A question for our readers: how many wing mirrors have you lost? People have a right to know.',
        'We sold fourteen copies! Thirteen of them to my gran.',
        'The cake is for the editorial meeting. That’s me and Gran’s cat. The cat votes against everything.',
        'Special edition! You’re on the front page! And Gran says this is for you, for services to the press.',
      ],
      later: ['We’re up to thirty copies! I’ve hired my brother. He’s four. He does the horoscope.', 'Is it true that a cat runs your company? I have a source.'],
      late: 'Tomorrow’s headline: “Parcel late, street in despair”. It’s already at the printer’s.',
      battered: 'Tomorrow’s headline: “Car attacks box”. Would you like to comment?',
    },
    salgado: {
      name: 'Captain Salgado', about: 'Retired ship’s captain. Steers his flat by the stars.',
      story: [
        'Permission to come aboard! These are the plans for my new boat. I’m building it in the living room.',
        '“Boats for beginners.” Forty years at sea, and nobody ever told me how to make one. We only had to keep them wet on the outside.',
        'The bow now reaches the kitchen. I have lunch on deck. The plates slide about, just like old times.',
        'The boat is finished! Nine metres. The door is eighty centimetres. Have some cake while I think.',
        'The flowers are for the bow. She floats! We had to take out the front wall, but what a view. Here, your share of the treasure.',
      ],
      later: ['The council wants the wall back. I’ve explained that it has sailed.', 'Low tide at six, parcel at five. There’s a place for you in my crew.'],
      late: 'Late! At sea we’d have eaten the cabin boy by now.',
      battered: 'This one has been through a storm. Which storm? The sea was like glass today.',
    },
    zulmira: {
      name: 'Dona Zulmira', about: 'Sells fish. Has never needed a telephone.',
      story: [
        'NEW CUPS! The old ones broke when I called my son in to lunch. He works in Espinho.',
        'A letter from the opera! A gentleman heard me selling sardines and thought it was Verdi.',
        'It’s in Italian! I don’t understand a word, so I sing the price of hake. They cry all the same.',
        'It’s for my throat. The doctor told me to whisper. The neighbours rang to ask who had died.',
        'Flowers! For me! Three curtain calls, and in the interval I sold forty kilos of sardines. This is for you, MY LOVE!',
      ],
      later: ['On Sunday I’m singing in Lisbon. I’m not going there. I’ll just open the window.', 'They want an encore. First they can buy the mackerel.'],
      late: 'LATE! Didn’t you hear me calling? They heard me in Vigo!',
      battered: 'Just look at this! If a hake looked like this, I’d give it to the cat. And the cat would complain.',
    },
    leonor: {
      name: 'Leonor', about: 'Architect. Everything in her house is white.',
      story: [
        'Finally! No, it isn’t empty. It’s white. On white. Please don’t breathe on it.',
        'White tiles for the white bathroom. A guest went in on Tuesday. We can still hear him.',
        'Flowers from my mother. With colours. I’ve put them in the wardrobe. The wardrobe looks… happy.',
        'My mother again: a ceramic cockerel. It’s hideous. I’ve moved it only six times today. It looks best by the window.',
        'I’ve won the prize! “For her bold use of a cockerel.” My mother is unbearable. Take this, it’s far too colourful for my house.',
      ],
      later: ['I’m going to paint one wall yellow. Don’t tell the magazines.', 'My mother has three clients now. They used to be mine.'],
      late: 'Time is a line. Yours turned out very long.',
      battered: 'A slanting corner. Interesting. But it wasn’t in the plans.',
    },
    fonseca: {
      name: 'Senhor Fonseca', about: 'Referee of children’s football. Never off duty.',
      story: [
        'The new rule book! Page one: the referee is always right. I wrote that page myself.',
        'It’s for my throat. Eleven against eleven, all of them seven years old, and twenty-two mothers who know the rules better than I do.',
        'On Sunday I showed my own mother the red card. She was shouting from the stand. The flowers are for her.',
        'The flowers came back. With a note: “Offside.” I’m trying again with a cake.',
        'Her licence! My mother is my assistant now. She has a flag, and nobody argues. Here’s your win bonus. I’ve checked: it isn’t a bribe.',
      ],
      later: ['Yesterday my mother sent off the ice-cream man. Quite right too.', 'Good delivery. Clean, fair and inside the box.'],
      late: 'Time-wasting! Yellow card.',
      battered: 'Foul! And from behind! I’ll have to look at that again on video.',
    },
    ingrid: {
      name: 'Ingrid', about: 'Student from Norway. Came for six months, three years ago.',
      story: [
        'Thank you! I came for six months. That was three years ago. My thesis is nearly finished. It’s been nearly finished since spring.',
        'A grammar! In the café I order in perfect Portuguese, and they answer in English. This is war.',
        'Cod! In Norway we catch it. Here there are a thousand recipes. I’ve tried the first one. The firemen were very kind.',
        'Today I complained about the weather, the bus and the price of bread, all in one sentence. The baker gave me a discount.',
        'My thesis is bound! And somebody asked me the way. I didn’t know it, so I explained for ten minutes. I’m from Porto now! For you.',
      ],
      later: ['My mother came to visit. I corrected the way she says “francesinha”. She was so proud.', 'It’s eighteen degrees. In Norway that’s July. I’m wearing two jumpers.'],
      late: 'In Norway this would be late. Here I believe the words are “I’m just around the corner”.',
      battered: 'At school I learned the word “dented”. Thank you for the example.',
    },
    valdemar: {
      name: 'The Great Valdemar', about: 'Magician. Sometimes things disappear.',
      story: [
        'Flowers for my sleeve! Yesterday I pulled out a cauliflower. They clapped, but it isn’t the same.',
        'I pull away the tablecloth, and the plates stay on the table. In theory. See you on Thursday, with more plates.',
        '“Lost: white rabbit.” I’ve had posters made. On Saturday I made him disappear, and he took it seriously.',
        'The rabbit has written! He’s in Gaia, and he has met somebody. The cake is for when they come home. It’s carrot.',
        'Posters for the new show: “Nine Rabbits and a Hat”! He’s back, with a wife and seven children. Look behind your ear: that’s for you.',
      ],
      later: ['We need a bigger hat. Do you deliver hats too?', 'The rabbits have asked for a contract. The eldest reads the small print.'],
      late: 'Late? You appeared out of nowhere. That’s my job.',
      battered: 'Every night I saw a box in half. But afterwards I put it back together.',
    },
    rosario: {
      name: 'Rosário', about: 'Tastes Port wine. Her nose is insured.',
      story: [
        'Quick, the drops! I have a cold, and tomorrow I taste two hundred wines. My nose is insured, but not against colds.',
        'Hold the fish closer. Closer. More. Nothing. It doesn’t smell of anything! Make a note: still ill.',
        'The results are in. With my cold, I gave the gold medal to barrel nineteen. Nineteen is the vinegar.',
        'The vinegar has sold out! In Paris they drink it from tall glasses. I needed new ones, and a straight face.',
        'I can smell the flowers! My nose is back. The vinegar still tastes wonderful, that’s what worries me. Here’s your commission.',
      ],
      later: ['You had grilled sardines for lunch. With peppers. Don’t make that face, it’s my job.', '“Notes of petrol, cat and hurry.” That’s you. It’s a compliment.'],
      late: 'Wine gets better with time. Parcels don’t.',
      battered: 'Full-bodied, with a rough finish. I’m talking about the box.',
    },
    martim: {
      name: 'Martim', about: 'Surfing instructor. Has never been in the water.',
      story: [
        '“Surfing in ten lessons.” I’m on lesson three. My pupils are on lesson four, so I have to hurry.',
        'My swimming certificate! Look closely. It says that I didn’t pass. But the stamp is lovely.',
        'It’s for seasickness. I was on the sand. But I was looking at the waves.',
        'The cake is from my pupils. They think I’m calm. I’m not calm, I’m terrified. From the beach it looks the same.',
        'A pupil painted it: me, standing on a wave! It was an accident, but I was standing. The whole beach clapped. Here, this is for you.',
      ],
      later: ['Today I swam to the buoy. Somebody had brought it closer. I pretended not to notice.', 'Lesson ten! It says: “Now forget the book.” I’d underlined everything.'],
      late: 'No stress, the waves are late too. Stay a bit longer, actually. My pupils want me to go in.',
      battered: 'This looks like me after lesson two.',
    },
    lurdes: {
      name: 'Lurdes', about: 'Runs the lost property office at the station. Nobody ever comes.',
      story: [
        'Labels, at last! I run the lost property office at the station. I have 412 umbrellas and a parrot. Nobody asks for the parrot.',
        'The drops are for the parrot. He caught a cold on the platform, in the draught. He coughs in three languages.',
        'He eats bread and announces the trains. Yesterday he announced one that doesn’t exist. Sixty people went to the platform.',
        'A letter from the management! Since the parrot started, there are fewer complaints. They want to give him a contract. I never got one.',
        'The cake is for the party: he’s the voice of the station now! And somebody came for an umbrella. One! This is your reward.',
      ],
      later: ['Only 411 umbrellas left. It’s going to rain on Thursday. I’m full of hope.', 'The parrot asked for a platform of his own. They gave him number seven.'],
      late: 'I was about to put a label on you: “parcel, lost, no owner”.',
      battered: 'I get suitcases that have fallen off a train. They look better than this.',
    },
    nelo: {
      name: 'Nelo', about: 'Night watchman at a factory. Nothing ever happens.',
      story: [
        'Crime novels! I’m the night watchman at the factory. Nineteen years, and nothing has ever happened. In the books it’s always the watchman.',
        'It’s for the new camera. At night, somebody steals my sandwiches. I suspect everybody who was there. That was only me.',
        'The photos of the thief! Red hair, four legs and a tail. It’s a fox! She looked straight at the camera, with my ham in her mouth.',
        'I make sandwiches for two now. She keeps watch until three, and I do the rest. Since then, nobody has stolen anything.',
        'Employee of the month! It’s her portrait. She gets the frame, and I got the bonus. Half of it is for you.',
      ],
      later: ['Last night she wouldn’t let the director in. He’d forgotten his card. She’s very strict.', 'She has brought two trainees. They’re this big, and they sleep on duty. They’ll go far.'],
      late: 'I saw on the camera that you were late. I’ve watched it four times. It’s the best film of the week.',
      battered: 'Dented on the left, and no witnesses. I’m opening an investigation.',
    },
  },
};
