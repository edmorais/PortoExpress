// Runs Blender in the background to turn blender/Porto.blend into public/city/.
// Then ground-patches.ts mends the painted ground, finish-map.ts closes open lots and puts barriers wherever a car could fall, crossings.ts paints pedestrian crossings, signs.ts puts up the traffic signs, cafes.ts puts out café tables and vending carts, tunnels.ts paints the insides of tunnels, kerbs.ts puts kerbs along roads that end a little above grass or earth, busy.ts works out how busy every part of the city is, and quarters.ts writes down where its quarters begin and end.
// Set BLENDER to the full path of blender.exe if it is not found automatically.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const base = 'C:/Program Files/Blender Foundation';
  if (existsSync(base)) {
    const versions = readdirSync(base).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const v of versions) {
      const exe = join(base, v, 'blender.exe');
      if (existsSync(exe)) return exe;
    }
  }
  return 'blender';
}

const result = spawnSync(findBlender(), [
  '-b', '--factory-startup', '--disable-autoexec', join(root, 'blender/Porto.blend'),
  '--python-exit-code', '1', '--python', join(root, 'tools/export_map.py'), '--', join(root, 'public/city'),
], { stdio: 'inherit' });
if (result.error) console.error(result.error.message);
if (result.status !== 0) process.exit(result.status ?? 1);
for (const step of ['ground-patches', 'finish-map', 'crossings', 'signs', 'cafes', 'tunnels', 'kerbs', 'busy', 'quarters']) {
  const { status } = spawnSync(process.execPath, [join(root, `tools/${step}.ts`)], { stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
}
