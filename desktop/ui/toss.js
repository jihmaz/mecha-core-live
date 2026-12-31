/* The coin toss: a scene of its own, before the table is seen. Both commanders face each other across a seam, the coin is called and thrown,
   the winner's side sweeps over the screen, and the scene folds away toward the winner's half of the table. Mixed into Battle. */
import { SET, T, esc, ic, isAr, sfx } from './core.js';
import { face } from './card.js';
const FACE = { CORE: ['hex', '#ffd46a'], SHELL: ['shield', '#5aaeff'] }, $ = (s, r) => r.querySelector(s);
export const TOSS = {
  /* draws the scene and resolves with the called face; the scene stays up for tossShow */
  tossScene(enemy, foe) {
    const ar = isAr(), names = { p: T('أنت', 'You'), e: esc(enemy) }, el = document.createElement('div');
    /* the player stands where reading starts, and always aims at the seam */
    const half = (pid, side) => `<div class="ts-h ${pid} ${side}"><i class="ts-r"></i><span class="ts-i"><i style="background-image:url(${face(pid === 'p' ? 'player' : foe)})" class="${pid === 'p' && ar ? 'fl2' : ''}"></i></span><b class="ts-n">${names[pid]}</b></div>`;
    const coin = `<div class="ts-coin"><div class="ts-id"><div class="ts-sp">${[-3, -2, -1, 0, 1, 2, 3].map((z) => `<i class="ce" style="transform:translateZ(${z * 0.09}rem)"></i>`).join('')}<i class="cf core">${ic('hex')}</i><i class="cf shell">${ic('shield')}</i></div></div></div>`;
    el.className = 'toss'; el.style.setProperty('--s', 1 / this.speed);
    el.innerHTML = `${half(ar ? 'e' : 'p', 'l')}${half(ar ? 'p' : 'e', 'r')}<i class="ts-l"></i><div class="ts-m"><h2>${T('من يبدأ؟', 'Who goes first?')}</h2><p>${T('اختر وجه القطعة', 'Call the coin')}</p>${coin}<div class="ts-o">${[['CORE', T('النواة', 'Core')], ['SHELL', T('الدرع', 'Shell')]].map(([v, t], i) => `<button class="ts-b hoversfx" data-o="${i}" data-f="${v}" style="--k:${FACE[v][1]}">${ic(FACE[v][0])}<span>${t}</span><i class="num">${i + 1}</i></button>`).join('')}</div></div><div class="ts-w" aria-live="polite"></div>`;
    this.el.append(el); this.tossEl = el; this.dock = el; this.hint();
    const sp = $('.ts-sp', el), B = [...el.querySelectorAll('[data-o]')], turn = (f) => { el.turn = f === 'SHELL' ? 180 : 0; sp.style.transform = `rotateX(${el.turn}deg)`; };
    turn('CORE');
    for (const b of B) { b.addEventListener('pointerenter', () => turn(b.dataset.f)); b.addEventListener('focus', () => turn(b.dataset.f)); }
    return new Promise((res) => {
      const call = (i) => { if (el.called || !B[i]) return; el.called = B[i].dataset.f; B[i].classList.add('on'); sfx('click'); el.skip = new Promise((r) => (el.skipIt = r)); this.dockKey = (e) => { if (e.key === ' ' || e.key === 'Enter') { el.skipIt(); return true; } return false; }; res(el.called); };
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-o]'); if (b && !el.called) call(+b.dataset.o); else if (el.called) el.skipIt(); });
      this.dockKey = (e) => {
        if (e.key === '1' || e.key === '2') { call(+e.key - 1); return true; }
        const i = B.indexOf(document.activeElement);
        if (/^Arrow/.test(e.key)) { B[i < 0 ? 0 : 1 - i].focus(); return true; }
        if (e.key === 'Enter' || e.key === ' ') { if (i >= 0) call(i); return true; }
        return false;
      };
    });
  },
  /* the throw, the winner, and the way to the table; a click, Space or Enter hurries it */
  async tossShow(d) {
    const el = this.tossEl, mine = d.first === 'p', f = this.fx2, S = this.speed, calm = SET.calm, c = FACE[d.flip][1], nap = (t) => Promise.race([this.ms(t), el.skip || new Promise(() => {})]);
    const fname = d.flip === 'CORE' ? T('النواة', 'Core') : T('الدرع', 'Shell');
    try {
      const co = $('.ts-coin', el), sp = $('.ts-sp', el), end = 2160 + (d.flip === 'SHELL' ? 180 : 0);
      el.classList.add('ts-go'); sfx('coin');
      if (!calm) {
        const a = sp.animate([{ transform: `rotateX(${el.turn || 0}deg)` }, { transform: `rotateX(${end}deg)` }], { duration: 1500 / S, easing: 'cubic-bezier(.25,.55,.55,1)' });
        const b = co.animate([{ transform: 'translateY(0) scale(1)', easing: 'cubic-bezier(.15,.7,.4,1)' }, { transform: 'translateY(-15rem) scale(1.3)', offset: 0.52, easing: 'cubic-bezier(.6,0,.85,.3)' }, { transform: 'translateY(0) scale(1)' }], { duration: 1500 / S });
        await nap(1480); a.cancel && a.cancel(); b.cancel && b.cancel();
      }
      sp.style.transition = 'none'; sp.style.transform = `rotateX(${end % 360}deg)`;
      if (this.dead) return;
      const p = this.pos(co); sfx('drop'); f.star(p, c, 12, 0.3); f.ring(p, c, 22, 0.6, 0.9, 1); f.ring(p, '#fff', 14, 0.45, 0.5, 1, 0.06); f.sparks(p, c, 34, 19, 0.6);
      await nap(calm ? 500 : 520);
      const w = mine ? T('أنت', 'You') : $('.ts-h.e .ts-n', el).innerHTML;
      $('.ts-w', el).innerHTML = `<small>${T('استقرت القطعة على', 'The coin shows')} ${fname}</small><h1 class="${w.length > 9 ? 'lg' : ''}">${w}</h1><p>${mine ? T('فزت بالقرعة والدور الأول لك', 'You win the toss and go first') : T('القرعة والدور الأول للخصم', 'The enemy wins the toss and goes first')}</p>`;
      el.classList.add('ts-won', mine === !isAr() ? 'wl' : 'wr', mine ? 'wp' : 'we'); sfx('cut'); f.flash('#fff', 0.35, 0.2);
      await nap(calm ? 1300 : 2300);
      el.classList.add('ts-out'); sfx('turn'); await this.ms(calm ? 60 : 520);
    } finally { el.remove(); this.tossEl = null; this.dock = null; this.dockKey = null; this.hint(); }
  },
};
