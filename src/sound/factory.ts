/** Makes all the sounds beside the game, so that the loading screen keeps moving. */
import { RECIPES, type Sample, type SoundName } from './recipes.ts';

export interface Made { name: SoundName; sample: Sample }
for (const name of Object.keys(RECIPES) as SoundName[]) {
  const sample = RECIPES[name]();
  postMessage({ name, sample } satisfies Made, { transfer: sample.channels.map((c) => c.buffer) });
}
postMessage(null);
