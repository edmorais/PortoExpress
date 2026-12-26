import type { RequestKind } from '../game/boss.ts';
import type { RegularId } from '../game/regulars.ts';
import type { UpgradeId } from '../game/upgrades.ts';
import type { VehicleId } from '../car/vehicles.ts';

/** Everything that the boss and the regular customers say. talk.pt.ts has the same in Portuguese. */
interface Boss {
  name: string;
  /** At the start of the first three days. */
  mornings: string[];
  /** What she asks for: how many packages, or how much money, and what she pays for it. */
  requests: Record<RequestKind, ((many: string, bonus: string) => string)[]>;
  requestDone: ((bonus: string) => string)[];
  ruined: string[];
  splash: string[];
  /** After the first meeting with a regular customer, and when all the stories have been told. */
  regulars: string; everyone: string;
  /** On the day after something was bought. */
  upgrades: Record<UpgradeId | Extract<VehicleId, 'van' | 'bigVan'>, string>;
  /** At the end of a day, from poor to excellent. */
  verdicts: string[][];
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
    regulars: 'That was one of our regulars. Treat them well: they tip better every time, and they’ll tell you things that they never tell me.',
    everyone: 'All six regulars now ask for you by name. The cat and I have talked about it. You can stay.',
    upgrades: {
      gps: 'A GPS? In my day we opened the window and asked somebody’s granny. The granny was never wrong.',
      boxes: 'Padded boxes! I tested one with an egg, from the second floor. We still had an omelette, but a smaller one.',
      tyres: 'New tyres, at last. The old ones were balder than my accountant.',
      engine: 'I heard the new engine from the office. So did the cat. It’s still under the cupboard.',
      rack: 'A roof rack! One more package every round. Mind the low branches and the ambitious seagulls.',
      van: 'A van of our own! Now we look like a serious company. Just don’t let anybody see the office.',
      bigVan: 'That isn’t a van, it’s a flat on wheels. The cat has already chosen a room. Mind the narrow streets!',
    },
    verdicts: [
      ['Everybody has a bad day. Preferably not two in a row.', 'I’ve had better days too. In 1987, for instance.', 'Let’s call it a warm-up.'],
      ['A decent day. The car only smells of fish a little.', 'Not bad. The cat opened one eye.', 'That pays for the petrol and a coffee. A small one.'],
      ['Good work. People are starting to know your car.', 'A good day! I nearly smiled. Ask the cat.', 'Keep this up and I’ll have the sign painted.'],
      ['Excellent. The whole city got its post.', 'I should frame a day like this. First I’d have to buy a frame.', 'Magnificent! Tomorrow I’ll buy the good biscuits.'],
    ],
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
  },
};
