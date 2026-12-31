/**
 * Packs the game for itch.io: `npm run itch`. Makes release/porto-delivery-ace-itch.zip, which is what to upload, and the same files
 * unzipped in release/game. Nothing is sent anywhere.
 *
 * The files of the city are packed with gzip. Together they would be close to the limit of itch.io, and it only packs files such as .js by itself.
 */
import { spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { crc32, deflateRawSync, gzip } from 'node:zlib';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url)), city = join(root, 'public/city'), out = join(root, 'release/game'), zip = join(root, 'release/porto-delivery-ace-itch.zip');
/** What itch.io takes: https://itch.io/docs/creators/html5 */
const MOST = { files: 1000, all: 500e6, one: 200e6, name: 240 };
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;

const types = spawnSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', root], { stdio: 'inherit' });
if (types.status) process.exit(1);
await build({ root, logLevel: 'warn', build: { outDir: out, emptyOutDir: true, copyPublicDir: false } });

mkdirSync(join(out, 'city'));
const names = readdirSync(city), pack = promisify(gzip);
let before = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let name; (name = names.pop());) {
    const data = readFileSync(join(city, name));
    if (data[0] === 0x1f && data[1] === 0x8b) throw new Error(`${name} looks as if it were packed already, so the game would unpack it once too often`);
    before += data.length;
    writeFileSync(join(out, 'city', name), await pack(data, { level: 9 }));
  }
}));
const text = (file) => readFileSync(join(root, file), 'utf8').replaceAll('\r\n', '\n');
writeFileSync(join(out, 'LICENCES.txt'), [text('LICENSE'), text('NOTICE.md'), `Three.js\n\n${text('node_modules/three/LICENSE')}`].join(`\n${'-'.repeat(80)}\n\n`));

const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(out, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
const sizes = files.map((f) => statSync(join(out, f)).size), all = sizes.reduce((sum, n) => sum + n, 0);
const wrong = [
  !files.includes('index.html') && 'there is no index.html',
  files.length > MOST.files && `${files.length} files`,
  all > MOST.all && `${mb(all)} in all`,
  ...files.map((f, i) => (sizes[i] > MOST.one || f.length > MOST.name) && `${f}: ${mb(sizes[i])}`),
  /(?:src|href)="\//.test(readFileSync(join(out, 'index.html'), 'utf8')) && 'index.html has a path that begins with /',
].filter(Boolean);
if (wrong.length) { console.error(`itch.io would not take this: ${wrong.join(', ')}`); process.exit(1); }

/** Writes a zip file. What is packed already goes in as it is. */
function write() {
  const to = openSync(zip, 'w'), list = [], now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let at = 0;
  const put = (b) => { for (let done = 0; done < b.length;) done += writeSync(to, b, done); at += b.length; };
  for (const f of files) {
    const data = readFileSync(join(out, f)), gz = data[0] === 0x1f && data[1] === 0x8b, body = gz ? data : deflateRawSync(data, { level: 9 }), name = Buffer.from(f), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(gz ? 0 : 8, 4); h.writeUInt16LE(time, 6); h.writeUInt16LE(date, 8);
    h.writeUInt32LE(crc32(data), 10); h.writeUInt32LE(body.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(name.length, 22);
    const place = Buffer.alloc(16);
    place.writeUInt32LE(at, 12);
    list.push(Buffer.from('PK\x01\x02'), Buffer.from([20, 0]), h, place.subarray(2), name);
    put(Buffer.concat([Buffer.from('PK\x03\x04'), h, name]));
    put(body);
  }
  const start = at, end = Buffer.alloc(22);
  put(Buffer.concat(list));
  end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(at - start, 12); end.writeUInt32LE(start, 16);
  put(end);
  closeSync(to);
}
write();
console.log(`${files.length} files, ${mb(all)} (the city was ${mb(before)} before packing). To upload: release/porto-delivery-ace-itch.zip, ${mb(statSync(zip).size)}`);
