// Files of the city arrive the same, whether they are packed for itch.io or not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { unpack } from '../src/city/load.ts';

test('a file is unpacked if it is still packed, and left alone if it is not', async () => {
  const plain = Uint8Array.from({ length: 50000 }, (_, i) => (i * i) % 251), packed = gzipSync(plain), copy = (b: Uint8Array) => Uint8Array.from(b).buffer;
  assert.ok(packed.length < plain.length);
  for (const b of [plain, packed]) assert.deepEqual(new Uint8Array(await unpack(copy(b))), plain);
  for (const b of [[], [0x1f], [0x1f, 0x8a, 3]]) assert.deepEqual([...new Uint8Array(await unpack(copy(Uint8Array.from(b))))], b);
});
