/* Tablet-specific enhancements: size-class tuning (7", 9", 10"), the upright table, finger dragging and long-press card inspection. */
import { openDetail } from '../desktop/ui/card.js';
import { sfx } from '../desktop/ui/core.js';
import { CH, CW, MH, MW, at, place } from '../desktop/ui/table.js';

const root = document.documentElement;

/* ---------- the table held upright ----------
   The desktop table is wide and short, so upright it filled a third of the screen. Here the same zones are laid again: three rows of two
   on each side of the Mech, as large as the screen allows. Only where the zones lie changes; the game goes on reading its own slots.
   Lengths are in px of a 16px rem, measured from the middle of the screen; UP is the width of the screen in rem. */
const UP = 84, GAP = 12, TOP = 9.6, LOW = 24, MID = 3.4;
const sheet = document.head.appendChild(document.createElement('style'));
function upright(w, h) {
  const u = w / UP, H = h / u, W = UP * 16, half = ((H - TOP - LOW - MID) / 2) * 16, mid = TOP * 16 + half + (MID * 8);
  const k = Math.min(1.72, (half - GAP * 4) / 3 / CH), sw = CW * k, sh = CH * k, pw = CW * 1.02;
  const edge = W / 2 - 14 - pw - GAP * 1.5; /* the piles stand outside this line */
  const km = Math.min((half - GAP * 2) / MH, ((edge - 2 * sw - 3 * GAP) * 2) / MW, 2.05), mw = MW * km;
  const spare = Math.max(0, edge - mw / 2 - 2 * sw) / 3, g = Math.min(spare, GAP * 2), x1 = mw / 2 + g + sw / 2, x2 = x1 + sw + GAP;
  const rule = [];
  for (const pid of ['e', 'p']) {
    const s = pid === 'p' ? 1 : -1, row = (i) => mid + s * (MID * 8 + GAP + sh / 2 + i * (sh + GAP)), c = mid + s * (MID * 8 + half / 2);
    const put = (sel, x, y, z) => rule.push(`html.tab-up ${sel}{transform:translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) scale(${z.toFixed(3)})!important}`);
    put(`.slot[data-slot^="${pid}:M:"]`, 0, c, km);
    for (const [t, x] of [['W', x1], ['A', x2], ['S', -x1], ['H', -x2]]) for (let i = 0; i < 3; i++) {
      put(`.slot[data-slot="${pid}:${t}:${i}"]`, x, row(i), k);
      /* a closed bay carries no name, only the place the desktop table gave it */
      put(`.half.${pid} .shut[style*="${at(...place(pid, t, i))}"]`, x, row(i), k);
    }
    const px = s * (W / 2 - 14 - pw / 2);
    put(`.pile[data-pile="${pid}:deck"]`, px, row(2), 1.02); put(`.pile[data-pile="${pid}:scrap"]`, px, row(0), 1.02);
  }
  sheet.textContent = rule.join('\n');
  const S = root.style;
  S.setProperty('--tk', (u / 16).toFixed(5));
  S.setProperty('--mid', (mid / 16).toFixed(2) + 'rem');
  S.setProperty('--half', (half / 16).toFixed(2) + 'rem');
  S.setProperty('--sk', (-Math.atan(12 / (H / 0.7 + 40)) * 180 / Math.PI).toFixed(3) + 'deg');
}

function tagSize() {
  const w = Math.max(window.innerWidth, window.innerHeight);
  const h = Math.min(window.innerWidth, window.innerHeight);
  root.classList.remove('tab-7', 'tab-9', 'tab-10');
  if (w <= 1040 && h <= 650) root.classList.add('tab-7');
  else if (w <= 1160) root.classList.add('tab-9');
  else root.classList.add('tab-10');
  const up = window.innerHeight > window.innerWidth && window.innerWidth >= 600;
  root.classList.toggle('tab-up', up);
  if (up) upright(window.innerWidth, window.innerHeight);
}

tagSize();
/* before the game's own resize handlers, which measure the table */
addEventListener('resize', tagSize, true);

/* Long-press (420ms) opens full card detail, on the table and in the hand, without needing a mouse right-click.
   Lifting the finger afterwards must not also play the card, so the press is swallowed until the next touch. */
(() => {
  let t = 0, x = 0, y = 0, held = false;
  const stop = () => { clearTimeout(t); t = 0; };
  /* the hand answers a finger leaving a card with its menu: keep that one answer back */
  const mute = () => { const B = window.__B; if (!B) return; B.clickHand = () => {}; setTimeout(() => { delete B.clickHand; }); };
  document.addEventListener('pointerdown', (e) => {
    stop(); held = false; x = e.clientX; y = e.clientY;
    if (e.pointerType === 'mouse') return;
    const c = e.target.closest && e.target.closest('[data-id]');
    if (!c || c.closest('.detail,.dragc')) return;
    const id = c.dataset.id;
    t = setTimeout(() => {
      t = 0; held = true;
      try { navigator.vibrate && navigator.vibrate(12); } catch {}
      sfx('flip');
      openDetail(id);
    }, 420);
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (held) { e.stopPropagation(); return; }
    if (t && Math.hypot(e.clientX - x, e.clientY - y) > 9) stop();
  }, true);
  document.addEventListener('pointerup', () => { stop(); if (held) mute(); }, true);
  document.addEventListener('scroll', stop, true);
  /* the system took the finger away in the middle of a drag: the card goes back to where it was lifted,
     in the hand or in the deck editor, instead of hanging over the screen */
  document.addEventListener('pointercancel', (e) => {
    stop();
    if (e.pointerType === 'mouse') return;
    mute();
    for (const k of ['pointermove', 'pointerup']) window.dispatchEvent(new PointerEvent(k, { clientX: x, clientY: y, pointerType: e.pointerType }));
  }, true);
  /* Android reports the same long press as a right click: one answer is enough */
  document.addEventListener('contextmenu', (e) => { if (t || held) { e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('click', (e) => {
    if (held) { held = false; e.stopPropagation(); e.preventDefault(); }
  }, true);
})();

/* a finger has no pointer to follow: the row under it turns orange while it is held */
(() => {
  const clear = () => document.querySelectorAll('.mm button.press').forEach((b) => b.classList.remove('press'));
  document.addEventListener('pointerdown', (e) => { clear(); const b = e.target.closest && e.target.closest('.title .mm button'); if (b) b.classList.add('press'); }, true);
  for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, clear, true);
})();
