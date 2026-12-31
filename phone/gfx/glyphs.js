/* One icon language for the whole game: flat SVG in the interface, extruded holograms in card art and on armor.
   Coordinates are a 24-unit box, y down. p = polygon, l = stroke, o = disc, r = ring, a = arc (radians). */
const n = (s) => s.trim().split(/\s+/).map(Number);
const p = (s) => ['p', n(s)], l = (w, s) => ['l', w, n(s)], o = (x, y, r) => ['o', x, y, r], r = (x, y, q, w) => ['r', x, y, q, w], a = (x, y, q, w, s, e) => ['a', x, y, q, w, s, e];
export const GLYPH = {
  shield: [p('12 2 20 5 19 14 12 22 5 14 4 5')],
  barrier: [l(1.8, '12 2 20 6.5 20 15.5 12 21 4 15.5 4 6.5 12 2'), p('12 7 16 9.2 16 14 12 16.5 8 14 8 9.2')],
  bolt: [p('14 1 5 13 11 13 9 23 19 10 13 10')],
  battery: [l(1.8, '4 6 18 6 18 18 4 18 4 6'), p('19 9.5 22 9.5 22 14.5 19 14.5'), p('6.4 8.4 9.6 8.4 9.6 15.6 6.4 15.6'), p('11 8.4 14.2 8.4 14.2 15.6 11 15.6')],
  flame: [p('12 1 18 9 19.5 15 16.5 21 12 23 7.5 21 4.5 15 7 11 9 13 9.5 7')],
  snow: [l(1.7, '12 2 12 22'), l(1.7, '3.4 7 20.6 17'), l(1.7, '20.6 7 3.4 17'), l(1.4, '9 4 12 7 15 4'), l(1.4, '9 20 12 17 15 20'), l(1.4, '3.6 11 7.7 9.5 7 5.2'), l(1.4, '20.4 13 16.3 14.5 17 18.8'), l(1.4, '20.4 11 16.3 9.5 17 5.2'), l(1.4, '3.6 13 7.7 14.5 7 18.8')],
  target: [r(12, 12, 7.6, 1.8), o(12, 12, 2.2), l(1.8, '12 1 12 6'), l(1.8, '12 18 12 23'), l(1.8, '1 12 6 12'), l(1.8, '18 12 23 12')],
  eye: [l(1.8, '1.5 12 6 7 12 5 18 7 22.5 12 18 17 12 19 6 17 1.5 12'), o(12, 12, 3.4)],
  eyeoff: [l(1.7, '1.5 12 6 7 12 5 18 7 22.5 12 18 17 12 19 6 17 1.5 12'), o(12, 12, 2.6), l(2.2, '4 21 20 3')],
  radar: [r(12, 12, 9.6, 1.7), r(12, 12, 5, 1.4), p('12 12 19.6 6 21 11'), o(8, 9, 1.4)],
  sword: [p('21 2 22 3 11.5 15 9 12.5'), p('6.5 11.5 12.5 17.5 11 19 5 13'), p('7 15 9 17 4 22 2 20')],
  swords: [p('2 2 5 2.6 16 14.4 14.4 16'), p('22 2 19 2.6 8 14.4 9.6 16'), l(2, '4.5 14.5 9.5 19.5'), l(2, '19.5 14.5 14.5 19.5'), l(2.2, '6.8 17.2 3 21'), l(2.2, '17.2 17.2 21 21')],
  hammer: [p('4 3 15 3 20 8 20 11 4 11'), p('9.6 11.5 13.2 11.5 13.2 22 9.6 22')],
  wrench: [a(16.5, 7.5, 4.2, 2.8, -0.35, 3.4), l(3, '13.4 10.6 4 20')],
  cross: [p('9 3 15 3 15 9 21 9 21 15 15 15 15 21 9 21 9 15 3 15 3 9 9 9')],
  recycle: [a(12, 12, 8, 2, 0.5, 2.9), a(12, 12, 8, 2, 3.65, 6.05), p('21.8 9.5 17 12.5 22.6 15.4'), p('2.2 14.5 7 11.5 1.4 8.6')],
  reboot: [a(12, 12, 8, 2.2, -1.1, 4.1), p('4 2 5 10 11.5 5.6')],
  up: [p('12 2 21 12 15.5 12 15.5 22 8.5 22 8.5 12 3 12')],
  chevrons: [l(2.6, '4 11 12 4 20 11'), l(2.6, '4 17 12 10 20 17'), l(2.6, '4 23 12 16 20 23')],
  swap: [l(2.2, '3 8 17 8'), p('16 3.5 22.5 8 16 12.5'), l(2.2, '21 17 7 17'), p('8 12.5 1.5 17 8 21.5')],
  redirect: [l(2.2, '2 19 9 19 14 7 18 7'), p('17 2.5 23 7 17 11.5'), l(1.8, '2 7 7 7')],
  magnet: [a(12, 11, 7, 4, 3.14, 6.29), p('3 11.5 7 11.5 7 16 3 16'), p('17 11.5 21 11.5 21 16 17 16'), p('3 17.6 7 17.6 7 21 3 21'), p('17 17.6 21 17.6 21 21 17 21')],
  spikes: [p('2 20 5 6 8 20'), p('8.5 20 12 1.5 15.5 20'), p('16 20 19 6 22 20'), p('1 21 23 21 23 23 1 23')],
  bricks: [p('2 4 10.8 4 10.8 8.6 2 8.6'), p('12.6 4 22 4 22 8.6 12.6 8.6'), p('2 10.2 6 10.2 6 14.8 2 14.8'), p('7.8 10.2 16.4 10.2 16.4 14.8 7.8 14.8'), p('18.2 10.2 22 10.2 22 14.8 18.2 14.8'), p('2 16.4 10.8 16.4 10.8 21 2 21'), p('12.6 16.4 22 16.4 22 21 12.6 21')],
  drop: [p('12 1.5 18 10 19 15 16.5 20 12 22.5 7.5 20 5 15 6 10')],
  wave: [a(5, 12, 5, 2, -0.9, 0.9), a(5, 12, 10, 2, -0.9, 0.9), a(5, 12, 15, 2, -0.9, 0.9), o(4.5, 12, 2)],
  mirror: [p('11 2 13 2 13 22 11 22'), l(2, '2 5 9 12 2 19'), p('16 12 22 6 22 18')],
  cloud: [o(8, 14, 5), o(14, 10.5, 6), o(18, 15.5, 4), p('7 14 18 14 18 19.4 7 19')],
  hex: [l(2, '12 2 20.6 7 20.6 17 12 22 3.4 17 3.4 7 12 2')],
  gear: [r(12, 12, 6.4, 3.2), ...Array.from({ length: 8 }, (_, i) => { const t = (i * Math.PI) / 4, c = Math.cos(t), s = Math.sin(t); return l(3, `${12 + c * 7} ${12 + s * 7} ${12 + c * 10.4} ${12 + s * 10.4}`); })],
  link: [l(2.2, '10 8 6 8 3 12 6 16 10 16'), l(2.2, '14 8 18 8 21 12 18 16 14 16'), l(2.2, '8 12 16 12')],
  lock: [a(12, 9, 5, 2.2, 3.14, 6.29), p('4.5 10 19.5 10 19.5 21.5 4.5 21.5')],
  mech: [p('8 2 16 2 17 7 15 9.5 9 9.5 7 7'), p('3 9 6.5 8 8 11 16 11 17.5 8 21 9 22 15 18 15 17 21 13.4 21 12 17 10.6 21 7 21 6 15 2 15')],
  hangar: [l(2.2, '2 22 2 9 12 2.5 22 9 22 22'), p('6 13 18 13 18 15 6 15'), p('6 16.5 18 16.5 18 18.5 6 18.5'), p('6 20 18 20 18 22 6 22')],
  drone: [r(4.6, 6, 3.4, 1.6), r(19.4, 6, 3.4, 1.6), l(1.8, '5 6.5 12 13 19 6.5'), p('8 11 16 11 17.5 16 14 19.5 10 19.5 6.5 16')],
  cards: [p('3 6 11 3.8 11 20 5.5 20.6'), p('12.6 3 21.6 5.6 17.6 21 12.6 20')],
  bullet: [p('9 9 9 6 12 1.5 15 6 15 9'), p('9 10.6 15 10.6 15 19 9 19'), p('8 20.4 16 20.4 16 22.6 8 22.6')],
  beam: [p('2 10.4 14 11.2 14 12.8 2 13.6'), o(17.5, 12, 3), l(1.6, '17.5 3 17.5 7'), l(1.6, '17.5 17 17.5 21'), l(1.5, '20.4 9 23 6.4'), l(1.5, '20.4 15 23 17.6')],
  burst: [p('12 1 14.4 7.4 20 4 17.6 10 23 12 17.6 14 20 20 14.4 16.6 12 23 9.6 16.6 4 20 6.4 14 1 12 6.4 10 4 4 9.6 7.4')],
  hourglass: [p('4 2 20 2 20 4.5 4 4.5'), p('4 19.5 20 19.5 20 22 4 22'), p('6 5.5 18 5.5 13 12 18 18.5 6 18.5 11 12')],
  crown: [p('2 6 7.5 11 12 3 16.5 11 22 6 20 18 4 18'), p('4 19.6 20 19.6 20 22 4 22')],
  flag: [p('4 2 6.2 2 6.2 22.5 4 22.5'), p('7.4 3 21 5 17.5 9 21 13 7.4 13')],
  anchor: [r(12, 4.6, 2.8, 1.8), l(2.2, '12 7 12 21'), l(2, '7.5 10.5 16.5 10.5'), a(12, 12.5, 8.6, 2.2, 0.35, 2.8)],
  wind: [l(2.1, '2 8 14 8 17 5.5 14.5 3'), l(2.1, '2 12.4 20 12.4 22 15 19.5 17'), l(2.1, '2 16.8 12 16.8 14 19.5 11.5 21.5')],
  nanite: [o(12, 12, 3), o(4.5, 7, 2.2), o(19.5, 7, 2.2), o(12, 21, 2.2), o(12, 3, 1.6), l(1.5, '12 12 4.5 7'), l(1.5, '12 12 19.5 7'), l(1.5, '12 12 12 21'), o(4, 17, 1.6), o(20, 17, 1.6)],
  antenna: [a(12, 8, 9, 1.8, 3.9, 5.5), a(12, 8, 5, 1.8, 3.9, 5.5), o(12, 8, 2), p('11 9 13 9 17.5 22.5 14.9 22.5 12 13.5 9.1 22.5 6.5 22.5')],
  coin: [r(12, 12, 9.6, 2.2), p('12 6 16.5 12 12 18 7.5 12')],
  wall: [p('2 8 6 8 6 5 10 5 10 8 14 8 14 5 18 5 18 8 22 8 22 21 2 21')],
  sun: [o(12, 12, 4.6), ...Array.from({ length: 8 }, (_, i) => { const t = (i * Math.PI) / 4, c = Math.cos(t), s = Math.sin(t); return l(2, `${12 + c * 7} ${12 + s * 7} ${12 + c * 10.6} ${12 + s * 10.6}`); })],
  gravity: [o(12, 12, 2.6), a(12, 12, 6, 1.8, 0.3, 4.6), a(12, 12, 9.8, 1.7, 2.6, 7.2)],
  mask: [p('4 3 20 3 21 11 16.5 20 12 22.5 7.5 20 3 11'), ],
  scope: [r(12, 12, 9.4, 1.8), l(1.5, '12 4 12 10'), l(1.5, '12 14 12 20'), l(1.5, '4 12 10 12'), l(1.5, '14 12 20 12')],
  skullcore: [p('12 2 19 6 19 13 16 15.5 16 19 8 19 8 15.5 5 13 5 6'), p('9 20.4 15 20.4 15 22.4 9 22.4')],
  heart: [p('12 21.5 2.5 11.5 3 5.5 7.5 3 12 6.8 16.5 3 21 5.5 21.5 11.5')],
  gauge: [a(12, 14, 9, 2.4, 3.14, 6.29), l(2.2, '12 14 17 7.6'), o(12, 14, 2.2), p('3 17 21 17 21 19.4 3 19.4')],
  crate: [l(2, '3 7 12 2.5 21 7 21 17 12 21.5 3 17 3 7'), l(2, '3 7 12 11.5 21 7'), l(2, '12 11.5 12 21')],
  fuse: [o(10, 15, 6.6), l(2.2, '14.5 10 18 6'), p('19 1 20.2 4 23 5 20.2 6.2 19 9 17.8 6.2 15 5 17.8 4')],
  split: [l(2.2, '2 12 9 12'), l(2.2, '9 12 15 5 18 5'), l(2.2, '9 12 15 19 18 19'), p('17 1.6 22.5 5 17 8.4'), p('17 15.6 22.5 19 17 22.4')],
  play: [p('5 2.5 21 12 5 21.5')], pause: [p('5 3 9.6 3 9.6 21 5 21'), p('14.4 3 19 3 19 21 14.4 21')], close: [l(2.6, '4 4 20 20'), l(2.6, '20 4 4 20')], check: [l(3, '3 13 9 19 21 5')],
  book: [p('2 4 11 6 11 21 2 19'), p('22 4 13 6 13 21 22 19')], cart: [l(2, '1.5 3.5 5 3.5 8 15 19 15 22 6.5 6 6.5'), o(9.5, 19.5, 2), o(17.5, 19.5, 2)], trophy: [p('6 2 18 2 18 9 15 14 13.2 14.6 13.2 18 17 18 17 21.5 7 21.5 7 18 10.8 18 10.8 14.6 9 14 6 9'), l(1.8, '5.5 4 2 4 2.6 9 6.5 10.5'), l(1.8, '18.5 4 22 4 21.4 9 17.5 10.5')],
  map: [p('2 5 8 2.5 8 19 2 21.5'), p('9.4 2.5 14.6 5 14.6 21.5 9.4 19'), p('16 5 22 2.5 22 19 16 21.5')], exit: [l(2.2, '13 3 4 3 4 21 13 21'), l(2.4, '9 12 18 12'), p('16.5 6.5 23 12 16.5 17.5')], list: [l(2.4, '8 5.5 22 5.5'), l(2.4, '8 12 22 12'), l(2.4, '8 18.5 22 18.5'), o(3.5, 5.5, 1.8), o(3.5, 12, 1.8), o(3.5, 18.5, 1.8)],
  search: [r(10, 10, 7.4, 2.2), l(3, '15.5 15.5 21.5 21.5')], sound: [p('2 8.5 6.5 8.5 12 3.5 12 20.5 6.5 15.5 2 15.5'), a(12, 12, 5.4, 2, -0.8, 0.8), a(12, 12, 9.6, 2, -0.8, 0.8)], screen: [l(2, '2 4 22 4 22 17 2 17 2 4'), p('8 19 16 19 17.5 22 6.5 22')], user: [o(12, 7, 5), p('2.5 22 4 16 8 13.6 16 13.6 20 16 21.5 22')], help: [a(12, 8, 5, 2.6, 3.3, 7.4), l(2.6, '14.4 12 12 14 12 16.4'), o(12, 20.6, 1.8)], star: [p('12 1.5 15 9 23 9.4 16.8 14.4 19 22.2 12 17.8 5 22.2 7.2 14.4 1 9.4 9 9')], plus: [p('10 3 14 3 14 10 21 10 21 14 14 14 14 21 10 21 10 14 3 14 3 10 10 10')], minus: [p('3 10 21 10 21 14 3 14')], trash: [p('3 4.5 21 4.5 21 7 3 7'), p('9 2 15 2 15 4 9 4'), l(2, '5.5 8.5 7 22 17 22 18.5 8.5'), l(1.8, '10 10.5 10 19'), l(1.8, '14 10.5 14 19')], save: [p('3 3 17 3 21 7 21 21 3 21')], undo: [a(12, 14, 7, 2.4, 3.3, 7.8), p('1 9 11 9 5 16.5')], full: [l(2.2, '9 3 3 3 3 9'), l(2.2, '15 3 21 3 21 9'), l(2.2, '9 21 3 21 3 15'), l(2.2, '15 21 21 21 21 15')], fwd: [p('3 3 12 12 3 21'), p('12 3 21 12 12 21')], mouse: [l(2, '12 2 18 5 18.5 15 16 20.5 12 22 8 20.5 5.5 15 6 5 12 2'), l(2.2, '12 6 12 11')], menu: [p('3 4 21 4 21 7 3 7'), p('3 10.5 21 10.5 21 13.5 3 13.5'), p('3 17 21 17 21 20 3 20')], zap: [p('14 1 5 13 11 13 9 23 19 10 13 10')], crack: [l(1.8, '12 2 20 5 19 14 12 22 5 14 4 5 12 2'), l(1.8, '12 3 9.5 9 14 12 10.5 16 12 21')], alert: [l(2, '12 2 22.5 21 1.5 21 12 2'), l(2.4, '12 9 12 14.5'), o(12, 17.8, 1.4)], clock: [r(12, 12, 9.6, 2), l(2, '12 6 12 12 16.5 14.5')], fist: [p('4 9 7 5 18 5 21 9 21 15 17 20 8 20 4 15')],
  scrap: [r(12, 12, 6.4, 3.2), l(3, '12 1 12 5'), l(3, '12 19 12 23'), l(3, '1 12 5 12'), l(3, '19 12 23 12')], keyboard: [l(2, '2 6 22 6 22 18 2 18 2 6'), l(2, '7 15 17 15'), o(6.5, 10.4, 1.2), o(10.2, 10.4, 1.2), o(13.8, 10.4, 1.2), o(17.5, 10.4, 1.2)],
};
/* ---- SVG ---- */
const pts = (L) => { let s = ''; for (let i = 0; i < L.length; i += 2) s += (i ? 'L' : 'M') + L[i] + ' ' + L[i + 1]; return s; };
const f2 = (x) => +x.toFixed(2);
export function glyphSvg(id, cls = '') {
  const G = GLYPH[id] || GLYPH.hex;
  return `<svg class="gi ${cls}" viewBox="0 0 24 24" aria-hidden="true">${G.map((g) => {
    if (g[0] === 'p') return `<path d="${pts(g[1])}Z"/>`;
    if (g[0] === 'l') return `<path d="${pts(g[2])}" class="st" stroke-width="${g[1]}"/>`;
    if (g[0] === 'o') return `<circle cx="${g[1]}" cy="${g[2]}" r="${g[3]}"/>`;
    if (g[0] === 'r') return `<circle cx="${g[1]}" cy="${g[2]}" r="${f2(g[3] - g[4] / 2)}" class="st" stroke-width="${g[4]}"/>`;
    const [, x, y, q, w, s, e] = g;
    return `<path class="st" stroke-width="${w}" d="M${f2(x + Math.cos(s) * q)} ${f2(y + Math.sin(s) * q)}A${q} ${q} 0 ${e - s > Math.PI ? 1 : 0} 1 ${f2(x + Math.cos(e) * q)} ${f2(y + Math.sin(e) * q)}"/>`;
  }).join('')}</svg>`;
}
/* ---- extruded model: adds the glyph to a rig, `size` units tall, centred ---- */
export function glyphParts(kit, id, size, depth, put) {
  const k = size / 24, X = (v) => (v - 12) * k, Y = (v) => (12 - v) * k;
  const seg = (x0, y0, x1, y1, w) => {
    const dx = X(x1) - X(x0), dy = Y(y1) - Y(y0), L = Math.hypot(dx, dy);
    put(kit.box(L + w * k * 0.7, w * k, depth, { c: Math.min(0.05, w * k * 0.2) }), [(X(x0) + X(x1)) / 2, (Y(y0) + Y(y1)) / 2, 0], [0, 0, Math.atan2(dy, dx)]);
  };
  for (const g of GLYPH[id] || GLYPH.hex) {
    if (g[0] === 'p') { const P = []; for (let i = 0; i < g[1].length; i += 2) P.push([X(g[1][i]), Y(g[1][i + 1])]); put(kit.plate(P, depth, Math.min(0.05, depth * 0.3))); }
    else if (g[0] === 'l') for (let i = 0; i + 3 < g[2].length; i += 2) seg(g[2][i], g[2][i + 1], g[2][i + 2], g[2][i + 3], g[1]);
    else if (g[0] === 'o') put(kit.cyl(g[3] * k, depth, 18), [X(g[1]), Y(g[2]), 0], [Math.PI / 2, 0, 0]);
    else {
      const [, x, y, q, w, s = 0, e = Math.PI * 2] = g, rr = g[0] === 'r' ? q - w / 2 : q, N = Math.max(5, Math.ceil(((e - s) * rr) / 3));
      for (let i = 0; i < N; i++) { const t0 = s + ((e - s) * i) / N, t1 = s + ((e - s) * (i + 1)) / N; seg(x + Math.cos(t0) * rr, y + Math.sin(t0) * rr, x + Math.cos(t1) * rr, y + Math.sin(t1) * rr, w); }
    }
  }
}
/* ---- which icon stands for which card ---- */
export const ARMOR_GLYPH = {
  ceramic: 'hex', foam: 'cloud', prism: 'split', segmented: 'bricks', vapor: 'wind', vacuum: 'gravity', jettison: 'up', plasma: 'sun', glass: 'star', droppod: 'crate',
  era: 'burst', arc: 'bolt', spall: 'flame', hydraulic: 'spikes', flare: 'eyeoff', magsnare: 'lock', sonic: 'wave', counterbattery: 'target', abrasive: 'gear', cryovent: 'snow',
  inductive: 'battery', piezo: 'gauge', copper: 'reboot', ordnance: 'bullet', radsiphon: 'magnet', slag: 'drop', ionic: 'recycle', pulse: 'heart', photon: 'mirror', overdrive: 'chevrons',
  titanium: 'shield', fortress: 'wall', sponson: 'plus', prow: 'sword', bastion: 'barrier', uranium: 'skullcore', gyro: 'scope', symmetric: 'swap', collar: 'coin', siege: 'anchor',
  chaff: 'fuse', cloak: 'mask', thermal: 'eye', ecm: 'antenna', holo: 'cards', blackout: 'eyeoff', dazzler: 'beam', hopper: 'redirect', sniper: 'target', nullsig: 'lock',
  bionanite: 'nanite', magnet: 'magnet', quicklatch: 'link', hangarlink: 'hangar', loop: 'recycle', hive: 'drone', harmonizer: 'mech', mend: 'wrench', molecular: 'gear', legacy: 'crown',
};
/* protocols and commands: [main icon, support icon] */
export const PROTO_GLYPH = {
  1: 'redirect shield', 2: 'burst shield', 3: 'wave target', 4: 'mirror flame', 5: 'hammer redirect', 6: 'target bolt', 7: 'battery up', 8: 'magnet battery', 9: 'flame barrier', 10: 'snow flame', 11: 'wave battery', 12: 'reboot bolt', 13: 'nanite shield', 14: 'up crate', 15: 'link shield', 16: 'swap gear', 17: 'magnet recycle', 18: 'barrier chevrons', 19: 'mask cards', 20: 'radar eye', 21: 'eyeoff mask', 22: 'cloud target', 23: 'flag antenna', 24: 'antenna redirect', 25: 'hangar up', 26: 'chevrons bolt', 27: 'gauge mech', 28: 'nanite cross', 29: 'heart shield', 30: 'skullcore burst',
  35: 'bolt cloud', 36: 'cloud wall', 37: 'gravity up', 38: 'sun flame', 39: 'drop cloud', 40: 'spikes hammer', 41: 'gauge beam', 42: 'barrier bullet', 43: 'wave bolt', 44: 'shield up', 45: 'bullet chevrons', 46: 'drone hangar', 47: 'battery magnet', 48: 'redirect mask', 49: 'nanite bricks', 50: 'flame up', 51: 'antenna eyeoff', 52: 'barrier recycle', 53: 'burst heart', 54: 'wrench recycle', 60: 'drone wrench', 61: 'anchor bolt', 62: 'wind mask', 63: 'hex barrier', 64: 'lock battery', 65: 'swords flame', 66: 'magnet bullet', 67: 'snow lock', 68: 'magnet gear', 69: 'heart bolt', 70: 'radar mask', 71: 'hammer spikes', 72: 'recycle beam', 73: 'shield flame', 74: 'burst wave', 75: 'beam sun', 76: 'wall shield', 77: 'mirror mask', 78: 'chevrons battery', 79: 'cross nanite', 80: 'flag antenna', 81: 'fuse bullet', 82: 'drop battery', 83: 'lock barrier', 84: 'mirror bullet', 85: 'antenna cards', 86: 'flag sword', 87: 'lock bullet', 88: 'bullet close', 89: 'beam close', 90: 'sword close', 91: 'shield lock', 92: 'chevrons lock', 93: 'antenna close', 94: 'gear eyeoff',
};
export const CMD_GLYPH = { 1: 'bullet shield', 2: 'swords bullet', 3: 'scope beam', 4: 'flame lock', 5: 'burst bricks', 6: 'gear bullet', 7: 'battery bolt', 10: 'gauge flame', 11: 'wave battery', 12: 'bolt wave', 13: 'barrier shield', 14: 'bricks wrench', 15: 'wrench cross', 16: 'spikes shield', 17: 'wall drop', 18: 'shield wrench', 20: 'bullet recycle', 22: 'recycle crate', 24: 'cards recycle', 25: 'radar wave', 26: 'cloud mask', 27: 'flame redirect', 28: 'lock antenna', 30: 'eye antenna', 34: 'crate cards', 40: 'target redirect', 41: 'hex shield', 42: 'wind swap', 43: 'bolt chevrons', 44: 'lock shield', 45: 'target flag', 46: 'gear close', 47: 'crate up', 48: 'snow drop', 49: 'bullet plus' };
const num = (id) => +String(id).split('_')[1];
export const protoGlyphs = (id) => (PROTO_GLYPH[num(id)] || 'hex gear').split(' ');
export const cmdGlyphs = (id) => (CMD_GLYPH[num(id)] || 'mech star').split(' ');
