/** Makes all the sounds beside the game, so that the loading screen keeps moving. Then the music, which takes longer. */
import { TUNES, type TuneName } from './music.ts';
import { RECIPES, type Sample, type SoundName } from './recipes.ts';

export interface Made { name: SoundName | TuneName; sample: Sample }
const send = (name: Made['name'], sample: Sample) => postMessage({ name, sample } satisfies Made, { transfer: sample.channels.map((c) => c.buffer) });
for (const name of Object.keys(RECIPES) as SoundName[]) send(name, RECIPES[name]());
postMessage('sounds');
for (const name of Object.keys(TUNES) as TuneName[]) send(name, TUNES[name]());
postMessage('music');
