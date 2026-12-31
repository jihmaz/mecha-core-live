/* Choosing a stance (Full-Circle 3x120° Tactical Radar Wheel): mirrors the Evasive targeting radar around the player's Mech.
   The 3 stances occupy the entire 360° circle (120° each), with 360° degree ticks, inner Mech window, and live rotating sweep beam. */
import { $, $$, STANCE, T, esc, ic, isAr, sfx, stN, SET } from './core.js';
const V3 = ['assault', 'aegis', 'evasive'], PHONE = 'p' === 'p', DEG = Math.PI / 180, f1 = (n) => n.toFixed(1);
const COL3 = { assault: '#ff6a3d', aegis: '#5fb8ff', evasive: '#5ef0c0' };
/* 0 deg = 12 o'clock clockwise, matching show.js radar() */
const pt = (a, q) => `${f1(q * Math.sin(a * DEG))} ${f1(-q * Math.cos(a * DEG))}`;
const xy = (a, q) => [q * Math.sin(a * DEG), -q * Math.cos(a * DEG)];
/* Annular 120° sector path (r0..r1, centered at angle a, half-width hw) */
const sec = (a, r0, r1, hw) => {
  const big = hw * 2 > 180 ? 1 : 0;
  return `M${pt(a - hw, r0)}L${pt(a - hw, r1)}A${r1} ${r1} 0 ${big} 1 ${pt(a + hw, r1)}L${pt(a + hw, r0)}A${r0} ${r0} 0 ${big} 0 ${pt(a - hw, r0)}Z`;
};

export const STA = {
  /* D: { v: { gain, cost, law: [..], off: why not } }, fit: the stance that suits the Mech now */
  stancePick(m, D, fit) {
    /* Three equal 120° thirds covering the full 360° radar circle:
       RTL: Assault (top-right 60°), Aegis (bottom 180°), Evasive (top-left 300°)
       LTR: Assault (top-left 300°), Aegis (bottom 180°), Evasive (top-right 60°) */
    const ang = isAr() ? [60, 180, 300] : [300, 180, 60];
    const R_SVG = 104;
    const sizeRem = PHONE ? 34.4 : 36.8; // full diameter in rem (fits cleanly inside 390px phone & 1440x900 desktop)
    const scale = sizeRem / (2 * R_SVG); // rem per SVG unit
    const rMid = 70; // radial center of the 46..92 sector band
    const yOff = PHONE ? -0.6 : -1.0;

    let tk = '';
    for (let a = 0; a < 360; a += 10) tk += `M${pt(a, 94.5)}L${pt(a, a % 30 ? 97 : 99.5)}`;
    const wedges = V3.map((v, i) => `<path class="sr-sec ${v} ${D[v].off ? 'dis' : ''}" data-o="${i}" data-si="${i}" d="${sec(ang[i], 46, 92, 58.2)}"/>`).join('');

    const labels = V3.map((v, i) => {
      const [sx, sy] = xy(ang[i], rMid);
      const lx = sx * scale, ly = sy * scale + yOff;
      return `<button class="sr ${v} ${v === fit ? 'fit' : ''} ${D[v].off ? 'dis' : ''}" data-o="${i}" style="left:${lx.toFixed(2)}rem;top:${ly.toFixed(2)}rem" aria-label="${esc(stN(v))}"><span class="sr-hd"><i class="gy">${ic(STANCE[v].ic)}</i><b>${stN(v)}${m.stance === v ? `<small>${T('الحالية', 'now')}</small>` : ''}</b></span><span class="sr-meta">${D[v].off ? `<em>${D[v].off}</em>` : `<em><i>+</i>${D[v].gain}</em><em class="c"><i>${D[v].costMark || '−'}</i>${D[v].cost}</em>`}</span></button>`;
    }).join('');

    const html = `<i class="stdm"></i><div class="bow rdr-st rdr-3"><svg class="sr-svg" viewBox="-104 -104 208 208" style="width:${sizeRem.toFixed(2)}rem;height:${sizeRem.toFixed(2)}rem;top:${yOff}rem" aria-hidden="true"><circle class="sr-rd0" r="100"/><path class="sr-rdt" d="${tk}"/>${wedges}<g class="sr-rdb"><path class="sr-rdw" d="M0 0L${pt(-28, 92)}A92 92 0 0 1 ${pt(0, 92)}Z"/><path class="sr-rdl" d="M0 -15V-101"/><path class="sr-rdh" d="M-4.8 -103.5H4.8L0 -92Z"/></g><circle class="sr-rd1" r="45"/><circle class="sr-rdc" r="13"/><path class="sr-rdt sr-ret" d="M-19 0H-8M19 0H8M0 -19V-8M0 19V8"/></svg><b class="sr-rdn" style="top:${(-sizeRem / 2 + yOff - 2.6).toFixed(2)}rem"><span>${T('رادار الوضعية', 'Stance radar')}</span><em></em></b>${labels}</div>`;

    return this.openDock(html, (el, done) => {
      el.classList.add('own');
      const B = $$('button.sr[data-o]', el), S = $$('[data-si]', el), bow = $('.bow', el), beam = $('.sr-rdb', el), badge = $('.sr-rdn em', el);
      const held = this.stanceHold(el, D, (i) => { hv = i; point(i); });
      const place = () => {
        const p = this.pos('p:M:0'), a = this.el.getBoundingClientRect(), b = el.getBoundingClientRect();
        const x = p.x + a.left - b.left, y = p.y + a.top - b.top;
        /* Keep the full radar circle inside the viewport with safe margins */
        const pad = (sizeRem / 2 + 2.2) * parseFloat(getComputedStyle(document.documentElement).fontSize);
        const cx = Math.max(pad * 0.85, Math.min(b.width - pad * 0.85, x));
        const cy = Math.max(pad * 0.95, Math.min(b.height - pad * 0.92, y));
        bow.style.left = cx + 'px'; bow.style.top = cy + 'px';
        el.style.setProperty('--mx', cx + 'px'); el.style.setProperty('--my', cy + 'px');
      };
      const point = (i) => {
        const v = V3[i];
        B.forEach((b, j) => b.classList.toggle('hot', j === i));
        S.forEach((s, j) => s.classList.toggle('hot', j === i));
        bow.style.setProperty('--rc', COL3[v]);
        beam.style.transform = `rotate(${ang[i]}deg)`;
        if (badge) badge.textContent = stN(v);
      };
      place(); addEventListener('resize', place);
      const home = Math.max(0, V3.indexOf(fit));
      point(home); let hv = home;
      const go = async (i) => {
        const b = B[i]; if (!b || el.gone) return;
        if (D[V3[i]].off) { sfx('deny'); return; }
        el.gone = 1; sfx('click'); point(i); b.classList.add('won'); el.classList.add('gone');
        await this.ms(SET.calm ? 30 : 180);
        removeEventListener('resize', place);
        done(V3[i]);
      };
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-o]'); if (b && !held()) go(+b.dataset.o); });
      el.addEventListener('pointerover', (e) => {
        if (e.pointerType === 'touch' || el.gone) return;
        const b = e.target.closest('[data-o]');
        if (!b) return;
        const i = +b.dataset.o;
        if (i !== hv && !D[V3[i]].off) { hv = i; point(i); sfx('hover'); }
      });
      let k = home;
      this.dockKey = (e) => {
        if (/^[1-3]$/.test(e.key)) { go(+e.key - 1); return true; }
        if (/^Arrow/.test(e.key)) {
          const d = e.key === 'ArrowDown' || e.key === (isAr() ? 'ArrowLeft' : 'ArrowRight') ? 1 : -1;
          do k = (k + d + 3) % 3; while (D[V3[k]].off);
          point(k); hv = k; sfx('hover'); return true;
        }
        if (e.key === ' ' || e.key === 'Enter') { go(hv); return true; }
        if (e.key === 'i' || e.key === 'I' || e.key === 'ه') { this.stanceLaw(el, D, V3[hv]); return true; }
        return false;
      };
    });
  },
  stanceLaw(el, D, v) { const b0 = $('.slaw', el), was = b0 && b0.dataset.v; if (b0) b0.remove(); if (!v || was === v) return; const b = document.createElement('div'); b.className = 'slaw'; b.dataset.v = v; b.innerHTML = `<h4>${ic(STANCE[v].ic)} ${stN(v)}</h4>${D[v].law.map((x) => `<p>${x}</p>`).join('')}`; el.append(b); sfx('hover'); },
  stanceHold(el, D, show) {
    let t = 0, held = 0; const stop = () => clearTimeout(t);
    el.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-o]'); held = 0; stop(); this.stanceLaw(el, D, null); if (!b || e.button) return; t = setTimeout(() => { held = 1; show(+b.dataset.o); this.stanceLaw(el, D, V3[+b.dataset.o]); }, 420); });
    for (const n of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(n, stop);
    el.addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-o]'); e.preventDefault(); stop(); if (b && !held) this.stanceLaw(el, D, V3[+b.dataset.o]); });
    return () => { const h = held; held = 0; return h; };
  },
};
