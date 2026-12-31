/* The browser version carries most card pictures in a few packs (paint/pack-N.json, one [id, base64 webp] per line of an array),
   so that opening it needs a handful of requests and not hundreds. The desktop version reads the picture files themselves. */
export const packed = new Map();
let ready = Promise.resolve(), got = 0;
export const packsReady = () => ready;
export const packsDone = () => got;
export function loadPacks(n) {
  if (!n) return;
  let done = 0;
  ready = Promise.all(Array.from({ length: n }, async (_, i) => {
    const L = await (await fetch(`paint/pack-${i}.json?v=345`)).json();
    for (const [id, b] of L) { const s = atob(b), u = new Uint8Array(s.length); for (let j = 0; j < s.length; j++) u[j] = s.charCodeAt(j); packed.set(id, URL.createObjectURL(new Blob([u], { type: 'image/webp' }))); }
    got = ++done / n;
  })).catch((e) => console.warn('packs', e));
}
