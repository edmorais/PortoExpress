// Loads the exported city for the tests.
import { readFileSync } from 'node:fs';
import { parseTile, type Manifest } from '../src/city/tileFormat.ts';
import { WallMap } from '../src/city/walls.ts';
import { Roads, Water } from '../src/city/roads.ts';

const read = (name: string) => {
  const b = readFileSync(new URL(`../public/city/${name}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
export const manifest: Manifest = JSON.parse(Buffer.from(read('manifest.json')).toString());
export const roads = new Roads(read('roads.bin'), manifest.classes);
export const water = new Water(read('water.bin'), manifest);
export const walls = new WallMap(manifest.tileSize);
for (const [ix, iz] of manifest.tiles) walls.add(`${ix}_${iz}`, parseTile(read(`${ix}_${iz}.bin`), manifest.tileSize));
