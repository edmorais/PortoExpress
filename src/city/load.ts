/** Loads a file of the city. */
export async function load(name: string): Promise<ArrayBuffer> {
  const r = await fetch(`./city/${name}`);
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return unpack(await r.arrayBuffer());
}
export const loadJson = async <T>(name: string) => JSON.parse(new TextDecoder().decode(await load(name))) as T;

/** On itch.io the files are packed (see tools/pack-itch.mjs). Some servers say so, and then the browser has unpacked them already. Others don't. */
export async function unpack(data: ArrayBuffer): Promise<ArrayBuffer> {
  const [a, b] = new Uint8Array(data, 0, Math.min(2, data.byteLength));
  return a === 0x1f && b === 0x8b ? new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data;
}
