// The link contains a compressed copy of the same versioned JSON used for file exchange.
// Stay within a fixed budget even if a damaged link expands to very large output.
const maxEncoded = 16384;
const maxDecoded = 100000;
export const prefix = '#layout=';
const hosted = 'https://maxihuang123-svg.github.io/room-layout/';

export async function makeLink(json, page) {
  const url = new URL(page);
  const base = ['http:', 'https:'].includes(url.protocol) ? url.origin + url.pathname : hosted;
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  if (bytes.length > maxEncoded * 3 / 4) throw new Error('Layout too large for sharing');
  const code = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return base + prefix + code;
}

export async function readLink(hash) {
  const code = hash.slice(prefix.length);
  if (!hash.startsWith(prefix) || code.length > maxEncoded || !/^[\w-]+$/.test(code))
    throw new Error('Invalid link');
  const binary = atob(code.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const output = new Uint8Array(maxDecoded);
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.length > maxDecoded) throw new Error('Layout too large');
      output.set(value, length);
      length += value.length;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(output.subarray(0, length));
}
