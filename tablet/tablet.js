/* Tablet-specific enhancements: size-class tuning (7", 9", 10") and long-press card inspection. */
import { openDetail } from '../desktop/ui/card.js';
import { sfx } from '../desktop/ui/core.js';

const root = document.documentElement;

function tagSize() {
  const w = Math.max(window.innerWidth, window.innerHeight);
  const h = Math.min(window.innerWidth, window.innerHeight);
  root.classList.remove('tab-7', 'tab-9', 'tab-10');
  if (w <= 1040 && h <= 650) root.classList.add('tab-7');
  else if (w <= 1160) root.classList.add('tab-9');
  else root.classList.add('tab-10');
}

tagSize();
addEventListener('resize', tagSize);

/* Long-press (420ms) opens full card detail on tablets without needing a mouse right-click. */
(() => {
  let t = 0, x = 0, y = 0, ate = 0;
  const stop = () => { clearTimeout(t); t = 0; };
  document.addEventListener('pointerdown', (e) => {
    stop();
    if (e.pointerType === 'mouse') return;
    const c = e.target.closest && e.target.closest('[data-id]');
    if (!c || c.closest('.hand,.detail,.dragc')) return;
    x = e.clientX; y = e.clientY;
    const id = c.dataset.id;
    t = setTimeout(() => {
      ate = performance.now();
      try { navigator.vibrate && navigator.vibrate(12); } catch {}
      sfx('flip');
      openDetail(id);
    }, 420);
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (t && Math.hypot(e.clientX - x, e.clientY - y) > 10) stop();
  }, true);
  for (const k of ['pointerup', 'pointercancel', 'scroll']) document.addEventListener(k, stop, true);
  document.addEventListener('click', (e) => {
    if (ate && performance.now() - ate < 1000) { ate = 0; e.stopPropagation(); e.preventDefault(); }
    ate = 0;
  }, true);
})();
