/* The table in perspective. The deck is one path-traced picture; the cards lie on it through the same camera.
   Positions are in field units (x to the right, y up the table), one unit is 100px of the 1920 by 1080 stage. */
const K = { tilt: 27, ppu: 118, fov: 27, lift: 58 }, U = 100;
export const WX = [1.98, 3.22, 4.46], CW = 102, CH = 142.8, MW = 206, MH = 288.4;
function camera() {
  const k = K, t = (k.tilt * Math.PI) / 180, s = Math.sin(t), c = Math.cos(t), f = 540 / Math.tan((k.fov * Math.PI) / 360), d = f / k.ppu, oy = 540 - k.lift;
  const x = [f / U, (960 * -s) / U, (-960 * c) / U, 960 * d], y = [0, (oy * -s + f * c) / U, (oy * -c - f * s) / U, oy * d], w = [0, -s / U, -c / U, d], z = [0, 0, 0, 1000 * d], M = [];
  for (let i = 0; i < 4; i++) M.push(x[i], y[i], z[i], w[i]);
  return `matrix3d(${M.map((v) => (v / d).toFixed(9)).join(',')})`;
}
export const CAM = camera();
/* where each zone lies; pid 'e' is the far half */
export function place(pid, t, i) {
  const s = pid === 'p' ? -1 : 1;
  if (t === 'M') return [0, s * 1.76];
  if (t === 'W') return [WX[i], s];
  if (t === 'A') return [WX[i], s * 2.52];
  if (t === 'S') return [-WX[i], s];
  if (t === 'H') return [-WX[i], s * 2.52];
  return [pid === 'p' ? 5.78 : -5.78, t === 'deck' ? s * 2.52 : s];
}
export const at = (x, y, z = 0, r = 0) => `translate3d(${(x * U).toFixed(1)}px,${(-y * U).toFixed(1)}px,${(z * U).toFixed(1)}px) translate(-50%,-50%) rotateZ(${r}deg)`;
/* a card with thickness and the shadow it throws: goes inside a zone of the same size */
export function solid(html, n = 1) {
  const th = 3 * n, st = Math.max(2, Math.round(th / 1.3));
  let s = `<i class="sd" style="--h:${th.toFixed(1)}"></i>`;
  for (let i = 0; i < st; i++) s += `<i class="ed" style="transform:translateZ(${((th * i) / st).toFixed(1)}px)"></i>`;
  return s + `<div class="tp" style="--z:${th.toFixed(1)}px">${html}</div>`;
}
