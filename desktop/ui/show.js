/* What the player sees happen: every event of a match, with its light, its movement and its sound. Mixed into Battle. */
import * as E from '../engine/index.js';
import { SET, K, N, T, X, esc, ic, isAr, sfx } from './core.js';
import { ULTN, art, back, card, large, pic, pos, scene } from './card.js';
const { C } = E, ME = '#2f6bea', IT = '#f0701e', $ = (s, r) => r.querySelector(s);
export const COL = { W: '#ff9d4a', A: '#5fa8ff', S: '#45d08a', proto: '#a578ff', cmd: '#ffc64a', bal: '#ff9d3a', eng: '#35c8ff', mel: '#ff5f6e' };
const side = (pid) => (pid === 'p' ? ME : IT);
export const SHOW = {
  floatAt(k, t, cls) { const p = this.pos(k), d = document.createElement('div'), lanes = ((this._fl ||= {})[k] ||= new Set()); let lane = 0; while (lanes.has(lane)) lane++; lanes.add(lane); d.className = 'fl ' + cls; d.innerHTML = t; d.style.left = p.x + 'px'; d.style.top = Math.max(24, p.y - lane * 34) + 'px'; if (cls === 'txt') d.style.direction = 'inherit'; this.el.append(d); setTimeout(() => { d.remove(); lanes.delete(lane); }, 1150); },
  shake(k) { const el = this.slotEl(k); if (el && !SET.calm) { el.classList.remove('shk'); void el.offsetWidth; el.classList.add('shk'); } },
  quake(big) { if (!SET.shake || SET.calm) return; const b = $('.board', this.el); b.classList.remove('quake', 'big'); void b.offsetWidth; b.classList.add('quake'); if (big) b.classList.add('big'); },
  dim(on) { this.el.classList.toggle('dim', !!on); },
  /* the card under the pointer leans toward it and catches the light */
  tilt(e) {
    const c = e.target.closest('.hand .card'); if (!c || SET.calm || this.drag) return;
    const r = c.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    c.style.setProperty('--ry', ((x - 0.5) * 16).toFixed(1) + 'deg'); c.style.setProperty('--rx', ((0.5 - y) * 12).toFixed(1) + 'deg'); c.style.setProperty('--mx', (x * 100).toFixed(0) + '%'); c.style.setProperty('--my', (y * 100).toFixed(0) + '%');
  },
  trail(g, v, c) {
    const R = this.el.getBoundingClientRect(), dx = v.clientX - (g.px ?? v.clientX), dy = v.clientY - (g.py ?? v.clientY); g.px = v.clientX; g.py = v.clientY;
    g.style.left = v.clientX + 'px'; g.style.top = v.clientY + 'px'; g.lean = (g.lean || 0) * 0.8 + dx * 0.25; g.style.setProperty('--rz', Math.max(-14, Math.min(14, g.lean)).toFixed(1) + 'deg');
    if (!SET.calm && (g.run = (g.run || 0) + Math.hypot(dx, dy)) > 26) { g.run = 0; this.fx2.ember({ x: v.clientX - R.left, y: v.clientY - R.top }, getComputedStyle(c).getPropertyValue('--ac').trim() || ME, 5, 9); }
  },
  auras() { for (const pid of ['p', 'e']) { const m = this.G[pid].pri; this.fx2.aura(pid, m && m.od && !m.reboot && !this.odHeld(pid) ? { c: '#ff6a2a', w: 5.5, h: 9, p: () => (this.dead ? null : this.pos(pid + ':M:0')) } : null); } },
  /* energy leaves the plate as small lights and goes to whatever it pays for */
  spend(pid, to) {
    const m = this.G[pid].pri, was = this.nrgWas && this.nrgWas[pid]; if (!m) return;
    (this.nrgWas ||= {})[pid] = m.nrg; if (was == null || was <= m.nrg) return;
    const el = $(`.who.${pid} .en4`, this.el); if (el) { el.classList.remove('sp'); void el.offsetWidth; el.classList.add('sp'); this.fx2.orbs(this.pos(el), to, '#35c8ff', was - m.nrg); }
  },
  mark(k, cls, t = 600) { const el = this.slotEl(k); if (!el) return; const i = document.createElement('i'); i.className = 'mk ' + cls; i.style.setProperty('--t', t / this.speed + 'ms'); el.append(i); setTimeout(() => i.remove(), t / this.speed); },
  move(k, frames, o) { const el = this.slotEl(k), tp = el && $('.tp', el); if (!tp || SET.calm) return Promise.resolve(); return tp.animate(frames, { ...o, duration: o.duration / this.speed }).finished.catch(() => {}); },
  async banner(h, p, k, t = 1000, cls = '') { const d = document.createElement('div'); d.className = 'banner ' + cls; d.style.cssText = `--k:${k || ME};--t:${t / this.speed}ms`; d.innerHTML = `<i class="bl"></i><h2>${h}</h2>${p ? `<p>${p}</p>` : ''}`; this.el.append(d); await this.ms(t); d.remove(); },
  /* the whole screen gives way to one picture for a moment */
  async cutin(id, title, name, k, t, pid = 'p') {
    if (SET.calm) return this.reveal(id, title, k, t);
    const d = document.createElement('div'), s = large(id); d.className = `cut ${pid}`; d.style.cssText = `--k:${k};--t:${t / this.speed}ms`;
    d.innerHTML = `<div class="cb"><i class="cl"></i><i class="ci" style="background-image:${s};background-position:50% ${Math.round(8 + pos(id) * 0.8)}%"></i><i class="cs"></i><div class="cx"><small>${title}</small><h2>${name}</h2></div></div>`;
    this.dim(1); this.el.append(d); sfx('cut'); await this.ms(t); d.remove(); this.dim(0);
  },
  async reveal(id, title, k, t = 1300) {
    const d = document.createElement('div'), cm = E.CMDS[id]; d.className = 'show'; d.style.cssText = `--k:${k};--t:${t / this.speed}ms`;
    d.innerHTML = `<i class="sh-l"></i>${cm ? `<div class="card v t-cmd r-Epic"><i class="vo"></i><div class="vi"><div class="ar">${pic(id, 0, 0, 2.9)}<i class="fr4"></i></div><i class="hd4"></i><i class="hi">${ic('flag')}</i><span class="nm4"><span>${esc(N(id))}</span></span><div class="st4"><b class="lv">${T('أمر', 'Order')}</b><span class="fm">${K(cm.win)}</span></div><div class="rl" style="--t:1"><p>${esc(X(id))}</p></div></div></div>` : card(id, { lg: 2.9 })}<h4>${title}</h4>`;
    this.dim(1); this.el.append(d); sfx('flip'); await this.ms(t); d.remove(); this.dim(0);
  },
  /* the emergency drop: cards leave the deck one after another, face up for both sides, until a Mech comes; then the others go back */
  async dropScene(x) {
    const me = x.pid === 'p', n = x.ids.length, d = document.createElement('div'), end = n - 1;
    d.className = `dropv ${n > 10 ? 'n3' : n > 5 ? 'n2' : ''}`; d.style.setProperty('--k', side(x.pid));
    d.innerHTML = `<h4>${ic('alert')} ${me ? T('إنزال طارئ', 'Emergency drop') : T('إنزال طارئ عند الخصم', 'Enemy emergency drop')}</h4><p>${me ? T('خصمك يرى كل بطاقة تُسحب حتى أول ميكا', 'Your opponent sees every card drawn until the first Mech') : T('ترى كل بطاقة يسحبها حتى أول ميكا', 'You see every card drawn until the first Mech')}</p><div class="dr">${x.ids.map((id, i) => `<div class="dc" data-i="${i}" data-id="${id}"></div>`).join('')}</div>`;
    this.dim(1); this.el.append(d); sfx('cut'); await this.ms(500);
    for (let i = 0; i < n && !this.dead; i++) { const c = d.querySelector(`[data-i="${i}"]`); c.innerHTML = card(x.ids[i]); c.classList.add('in'); sfx('flip'); if (i === end) { c.classList.add('hit'); sfx('install'); } await this.ms(i === end ? 900 : n > 8 ? 330 : 520); }
    await this.ms(n > 1 ? 700 : 200);
    if (n > 1 && !this.dead) { d.querySelector('p').textContent = T('تعود البطاقات الأخرى إلى المجموعة وتُخلط', 'The other cards go back into the deck, and it is shuffled'); d.classList.add('bk'); sfx('draw'); await this.ms(1000); }
    d.remove(); this.dim(0);
  },
  /* a card (or its back) travels between two places; flip: it turns over on the way */
  async fly(from, to, html, t = 260, s0 = 0.66, s1 = 0.66, o = {}) {
    const a = this.pos(from), b = this.pos(to), d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:0;top:0;z-index:28;pointer-events:none;transform-style:preserve-3d'; d.innerHTML = o.flip ? `<div class="fc2">${html}</div><div class="fc2 bk">${o.flip}</div>` : html; this.el.append(d);
    const w = d.offsetWidth / 2, h = d.offsetHeight / 2, m = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - Math.abs(a.x - b.x) * 0.06 - 26 }, tr = (p, s, r, z = 0) => `perspective(1600px) translate(${p.x - w}px,${p.y - h}px) rotateZ(${z}deg) rotateY(${r}deg) scale(${s})`, r1 = o.flip ? 180 : 0;
    await d.animate(SET.calm ? [{ transform: tr(b, s1, r1), opacity: 0 }, { transform: tr(b, s1, r1), opacity: 1 }] : [{ transform: tr(a, s0, 0), easing: 'cubic-bezier(.3,.6,.6,1)' }, { transform: tr(m, (s0 + s1) / 2 + 0.12, r1 / 2, (b.x - a.x) * 0.008), easing: 'cubic-bezier(.5,0,.6,.7)' }, { transform: tr(b, s1, r1) }], { duration: (SET.calm ? 140 : t) / this.speed, fill: 'both' }).finished.catch(() => {});
    d.remove();
  },
  /* each kind of card arrives in its own way */
  async land(k, type, hidden, pid) {
    this.quiet = performance.now() + 1100;
    const f = this.fx2, p = this.pos(k), z = 'var(--z)';
    if (type === 'mech') {
      this.move(k, [{ transform: 'translateZ(900px) rotateX(14deg)', opacity: 0 }, { transform: 'translateZ(700px) rotateX(10deg)', opacity: 1, offset: 0.25 }, { transform: `translateZ(${z})` }], { duration: 300, easing: 'cubic-bezier(.7,0,1,.6)' }); await this.ms(SET.calm ? 60 : 285);
      sfx('drop'); this.quake(1); this.mark(k, 'imp', 700); f.flash('#fff', 0.35, 0.16); f.ring(p, side(pid), 21, 0.6, 0.9); f.ring(p, '#fff', 13, 0.45, 0.5, 0.86, 0.07); f.puffs(p, 20, 13, 0.75, null, 0.95, 6); f.sparks(p, side(pid), 30, 19, 0.55); f.column(p, side(pid), 7, 36, 0.5);
      this.move(k, [{ transform: `translateZ(${z}) scale(1.05,.95)` }, { transform: 'translateZ(22px)' }, { transform: `translateZ(${z})` }], { duration: 230 }); return this.ms(420);
    }
    this.move(k, [{ transform: 'translateZ(150px)' }, { transform: `translateZ(${z})` }], { duration: 110, easing: 'cubic-bezier(.6,0,1,.7)' }); await this.ms(100); sfx(hidden ? 'set' : type === 'armor' ? 'plate' : 'install');
    if (hidden || type === 'protocol') { const c = type === 'protocol' ? COL.proto : COL.S; this.mark(k, 'snp', 520); this.slotEl(k)?.style.setProperty('--sc', hidden && pid === 'e' ? IT : c); f.seal(p, hidden && pid === 'e' ? '#d08a5f' : c, 5.6, 0.55); return this.ms(170); }
    const c = COL[type === 'weapon' ? 'W' : type === 'armor' ? 'A' : 'S']; this.slotEl(k)?.style.setProperty('--sc', c); this.mark(k, 'snp', 520);
    if (type === 'weapon') { const u = f.u; for (const s of [-1, 1]) f.sparks({ x: p.x + s * 3 * u, y: p.y + 2.4 * u }, c, 9, 6, 0.4, { a: s < 0 ? Math.PI + 0.5 : -0.5, sp: 0.9 }); f.star({ x: p.x, y: p.y }, c, 4.6, 0.2); } else if (type === 'armor') f.hex(p, c, 6.2, 0.55); else { this.mark(k, 'scn', 620); f.column(p, c, 3.2, 18, 0.5); }
    return this.ms(170);
  },
  /* Overdrive (with the trap it springs) and a card that flies home follow from an attack: they wait until its last hit has been shown, both weapons
     of a dual salvo included. The engine does not wait for these scenes, so whatever comes next waits here until they are over. */
  odHeld(pid) { return (this.held || []).some((x) => x.t === 'od' && x.d.pid === pid); },
  waits(t, d) { return t === 'od' || (this.volley && (t === 'fetch' || (t === 'proto' && E.setTrig(d.cid) === 'ON_OVERDRIVE_ENGAGED'))); },
  flush() {
    if (this.showing || !(this.held || []).length) return this.showing;
    return (this.showing = (async () => {
      await this.holdShot(); await this.ms(340); // the last number is read first
      while (this.held.length && !this.dead) { const x = this.held.shift(); if (x.t === 'fetch' || (x.m && this.G[x.d.pid || x.d.owner].pri === x.m)) await this.play(x.t, x.d); }
    })().finally(() => { this.showing = null; }));
  },
  async onFx(t, d) {
    if (this.dead) return;
    if (this.waits(t, d)) { (this.held ||= []).push({ t, d, m: this.G[d.pid || d.owner].pri }); return this.volley ? undefined : this.flush(); }
    if (t === 'volley' ? !d.on : t === 'ultDone' || t === 'end' || t === 'turn') { await this.holdShot(); this.volley = 0; }
    if (!this.volley) await this.flush();
    if (t === 'volley') { this.volley = d.on; return; }
    if (t === 'ult') this.volley = 1;
    return this.play(t, d);
  },
  async play(t, d) {
    if (this.dead) return;
    const G = this.G, f = this.fx2;
    f.speed = this.speed; f.dark = SET.look === 'dark'; f.calm = !!SET.calm;
    if (t === 'resolve') { this.vol = d; if (d.ult) this.atkK = `${d.att}:W:${d.wi}`; } else if (t !== 'inst') await this.holdShot();
    if (t === 'resolved' || t === 'declare' || t === 'turn') this.vol = null;
    if (this.dead) return;
    switch (t) {
      case 'toss': { if (this.tossEl) return this.tossShow(d); const mine = d.first === 'p'; sfx('coin'); await this.banner(d.flip === 'CORE' ? T('النواة', 'Core') : T('الدرع', 'Shell'), mine ? T('أنت تبدأ', 'You go first') : T('الخصم يبدأ', 'The enemy goes first'), mine ? ME : IT, 1400); return; }
      case 'turn': { const p = d.pid === 'p', c = side(d.pid), y = p ? 0.877 * f.H : 0.09 * f.H, s = p ? 1 : -1; this.busy = true; this.mode = null; this.hintT = null; this.nrgWas = null; this.render(); this.nrgWas = { p: G.p.pri && G.p.pri.nrg, e: G.e.pri && G.e.pri.nrg }; sfx('turn'); f.run({ x: f.W * (0.5 - 0.44 * s), y }, { x: f.W * (0.5 + 0.44 * s), y }, c, 0.75); await this.banner(p ? T('دورك', 'Your turn') : T('دور الخصم', 'Enemy turn'), `${T('الدور', 'Turn')} ${G.turn}`, c, 900, d.pid); return; }
      case 'phase': this.render(); sfx('phase'); if (G.phase === 'COMBAT' && G[d.pid].pri) { const p = this.pos(d.pid + ':M:0'); f.ring(p, side(d.pid), 11, 0.45, 0.4); await this.ms(180); } return;
      case 'draw': case 'fetch': { sfx('draw'); const p = d.pid === 'p', hel = p ? this.q.hand : this.q.ehand; if (d.src === 'deal') { this.hand(); this.ehand(); return this.ms(70); } if (d.src === 'scrap') { await this.fly(d.pid + ':scrap', hel, card(d.id), 460, 0.6, p ? 1.3 : 0.65); this.render(); return; } const a = this.pos(d.pid + ':deck'); if (p) f.sparks(a, '#ffd9a8', 7, 5, 0.3); await this.fly(d.pid + ':deck', hel, p ? back() : back(), p ? 360 : 200, 0.6, p ? 1.3 : 0.65, p ? { flip: card(d.id) } : {}); this.render(); return; }
      case 'redraw': sfx('draw'); this.render(); return this.ms(250);
      case 'drop': return this.dropScene(d);
      case 'catchup': { const L = [d.s && (d.s > 1 ? T('قطعتان من الخردة', 'two pieces from the scrap') : T('قطعة من الخردة', 'one piece from the scrap')), d.k && (d.k > 1 ? T('بطاقتان', 'two cards') : T('بطاقة', 'one card'))].filter(Boolean).join(T(' و', ' and ')); sfx('up'); await this.banner(d.pid === 'p' ? T('تعويض المتأخر', 'Catch-up') : T('تعويض للخصم المتأخر', 'Enemy catch-up'), L, side(d.pid), 1400, d.pid); return; }
      case 'deploy': { const m = G[d.pid].pri; await this.cutin(m.cid, d.launch != null ? T('تنطلق من الهانجر', 'Launches from the hangar') : d.drop ? T('إنزال طارئ', 'Emergency drop') : T('تدخل الساحة', 'Takes the field'), esc(N(m.cid)), side(d.pid), 1050, d.pid); this.render(); return this.land(d.pid + ':M:0', 'mech', false, d.pid); }
      case 'install': {
        const p = d.pid === 'p', k = `${d.pid}:${d.t === 'O' ? 'W' : d.t}:${d.i}`, ty = d.id ? C(d.id).type : 'system', hid = !d.up; this.spend(d.pid, this.pos(k));
        if (d.id) await this.fly(p ? this.q.hand : this.q.ehand, k, p ? card(d.id) : back(), 300, p ? 1.3 : 0.65, 0.5, hid && p ? { flip: back() } : !p && d.up ? { flip: card(d.id) } : {});
        this.render(); return this.land(k, d.t === 'O' ? 'armor' : hid && !p ? 'hidden' : ty, hid, d.pid);
      }
      case 'boot': { sfx('boot'); const k = `${d.pid}:S:${d.i}`; this.spend(d.pid, this.pos(k)); if (d.pid === 'e') await this.reveal(d.cid, T('الخصم يشغّل نظامًا', 'Enemy system boots'), COL.S, 900); this.render(); this.mark(k, 'scn', 620); f.column(this.pos(k), COL.S, 3.2, 20, 0.55); f.ring(this.pos(k), COL.S, 6, 0.5, 0.4); return this.ms(220); }
      case 'declare': return this.fxDeclare(d);
      case 'inst': return this.fxInst(d.ctx, d.inst);
      case 'void': { const k = this.defKey(d), p = this.pos(k); sfx('shield'); this.floatAt(k, T('أُلغيت الضربة', 'NEGATED'), 'txt'); f.hex(p, COL.A, 9, 0.7); f.ring(p, COL.A, 10, 0.5); this.lunge(null); return this.ms(500); }
      case 'radar': return this.radar(d);
      case 'gamble': return this.gambleRadar(d);
      case 'dodge': { const k = d.def + ':M:0'; this.missed(d); sfx('dodge'); this.floatAt(k, T('مراوغة!', 'DODGED!'), 'txt'); const p = this.pos(k); f.streak({ x: p.x - 14 * f.u, y: p.y }, { x: p.x + 12 * f.u, y: p.y - f.u }, '#8fd0ff', 0.5, 0.2); this.move(k, [{ transform: 'translateZ(var(--z))' }, { transform: 'translate3d(74px,-10px,30px) skewX(-6deg)', filter: 'brightness(1.8) blur(2px)' }, { transform: 'translateZ(var(--z))' }], { duration: 420, easing: 'ease-out' }); this.lunge(null); return this.ms(600); }
      case 'misfire': { const p = this.pos(d.att + ':M:0'); sfx('boom'); this.floatAt(d.att + ':M:0', T('ارتداد!', 'MISFIRE!'), 'txt'); f.puffs(p, 8, 7); this.shake(d.att + ':M:0'); await f.burst(p, '#ff8a4a', 26, 10); return; }
      case 'hull': if (d.o && d.o.src === 'attack') return; this.render(); if (d.d > 0) { const k = d.pid + ':M:0'; sfx('hit'); this.floatAt(k, '−' + d.d, 'hull'); this.shake(k); f.burst(this.pos(k), '#ff6a4a', 14, 7, 0.4); await this.ms(380); } return;
      case 'break': { const k = `${d.owner}:${d.tg.t === 'O' ? 'W' : 'A'}:${d.tg.i}`, el = this.slotEl(k), r = el && el.getBoundingClientRect(), p = this.pos(k); sfx('break'); if (r) f.shatter(r, scene(el.dataset.id || 'a_titanium'), COL.A); f.hex(p, COL.A, 7, 0.35); f.ring(p, COL.A, 10, 0.5, 0.5); f.flash('#dcecff', 0.3); this.floatAt(k, T('تحطمت', 'BREACH'), 'txt'); this.quake(); this.render(); return this.ms(480); }
      case 'shatter': { const k = `${d.pid}:W:${d.i}`, el = this.slotEl(k); if (el && el.dataset.id) { sfx('break'); f.shatter(el.getBoundingClientRect(), art(el.dataset.id), COL.W); f.puffs(this.pos(k), 6, 4, 0.5); } this.render(); return this.ms(320); }
      case 'status': { sfx('zap'); const L = { bal: T('تشويش', 'JAMMED'), eng: T('قفل حراري', 'HEAT LOCK'), mel: T('شلل', 'STUNNED') }, k = d.pid + ':M:0', p = this.pos(k), u = f.u; this.floatAt(k, L[d.fam], 'txt'); for (const s of [-1, 1]) f.zap({ x: p.x + s * 6 * u, y: p.y - 8 * u }, { x: p.x - s * 5 * u, y: p.y + 7 * u }, COL[d.fam], 0.45, 0.34); this.render(); return this.ms(420); }
      case 'od': { const k = d.pid + ':M:0'; this.render(); sfx('od'); await this.cutin(G[d.pid].pri.cid, esc(N(G[d.pid].pri.cid)), T('الإنهاك الأقصى', 'OVERDRIVE'), '#ff4a24', 1150, d.pid); const p = this.pos(k); f.flash('#ffb08a', 0.35); f.column(p, '#ff5a2a', 8, 40, 0.7); f.ring(p, '#ff5a2a', 20, 0.7, 0.8); f.burst(p, '#ff7a3a', 34, 16, 0.7); this.quake(); return this.ms(380); }
      case 'ult': { const m = G[d.pid].pri, p = this.pos(d.pid + ':M:0'); sfx('od'); this.dim(1); await f.implode(p, '#ffd46a', 16, 0.55); await this.cutin(m.cid, T('الضربة القصوى', 'Ultimate'), esc(isAr() ? ULTN[d.u] : C(m.cid).ultName), '#ffb82e', 1450, d.pid); f.flash('#fff3cf', 0.5, 0.3); f.ring(p, '#ffc83a', 24, 0.7, 1); f.lines(p, '#fff', 0.4, 12); this.quake(1); return this.ms(120); }
      case 'ultDone': case 'runDone': case 'cmdDone': case 'resolved': this.lunge(null); this.render(); return this.ms(160);
      case 'ko': {
        const k = d.pid + ':M:0', el = this.slotEl(k), id = el.dataset.id, p = this.pos(k), u = f.u; this.dim(1); this.shake(k); f.lines(p, '#fff', 0.45, 13); await this.ms(260); sfx('boom'); f.flash('#fff', 0.5, 0.3); this.quake(1);
        f.shatter(el.getBoundingClientRect(), art(id), '#ff8a4a'); el.style.visibility = 'hidden'; f.star(p, '#ff7a2a', 17, 0.5); f.ring(p, '#ff8a4a', 30, 0.8, 1.2); f.sparks(p, '#ffb04a', 46, 27, 0.9); f.puffs(p, 20, 15, 1.2, ['#5a5f6b', '#8d95a5'], 0.8);
        for (const [x, y, a] of [[-6, -5, 0.12], [6, 2, 0.2], [-3, 6, 0.3], [5, -7, 0.38]]) f.star({ x: p.x + x * u, y: p.y + y * u }, '#ff9a3a', 6.5, 0.28, a);
        await this.ms(620); this.dim(0); await this.banner(T('دُمّرت', 'DESTROYED'), esc(N(id)), d.pid === 'p' ? IT : ME, 1300, d.pid === 'p' ? 'e' : 'p'); return;
      }
      case 'proto': { const k = `${d.owner}:S:${d.i}`, p = this.pos(k), c = { x: f.W / 2, y: f.H * 0.47 }; sfx('proto'); f.seal(p, COL.proto, 8, 0.7); f.zap(p, c, COL.proto, 0.4, 0.45); await this.fly(k, this.el, back(), 300, 0.64, 1.9, { flip: card(d.cid) }); f.seal(c, COL.proto, 25, 1.3); f.flash('#d9c4ff', 0.35); return this.reveal(d.cid, d.owner === 'p' ? T('فخك انطلق!', 'Your trap springs!') : T('فخ الخصم انطلق!', 'Enemy trap springs!'), COL.proto, 1450); }
      case 'run': { sfx('proto'); const c = { x: f.W / 2, y: f.H * 0.47 }; this.spend(d.pid, c); if (d.pid === 'p') await this.fly(this.q.hand, this.el, card(d.cid), 260, 1.3, 1.9); f.seal(c, COL.proto, 25, 1.1); return this.reveal(d.cid, d.pid === 'p' ? T('شغّلت بروتوكولًا', 'You run a protocol') : T('الخصم شغّل بروتوكولًا', 'Enemy runs a protocol'), COL.proto, d.pid === 'p' ? 900 : 1500); }
      case 'cmd': { sfx('card'); this.hand(); const c = { x: f.W / 2, y: f.H * 0.47 }; f.lines(c, COL.cmd, 0.4, 20, 26, 0.5); f.ring(c, COL.cmd, 26, 0.6, 0.6, 1); return this.reveal(d.cmd.id, d.pid === 'p' ? T('أمر تكتيكي', 'Tactical order') : T('أمر من الخصم', 'Enemy order'), COL.cmd, d.pid === 'p' ? 1000 : 1500); }
      case 'reaction': sfx('shield'); f.hex({ x: f.W / 2, y: f.H * 0.47 }, COL.S, 22, 0.8); return this.reveal(d.cid, d.def === 'p' ? T('رددت على الهجوم', 'You respond') : T('الخصم يرد', 'Enemy responds'), COL.S, 1200);
      case 'reboot': { const k = d.pid + ':M:0', p = this.pos(k); sfx(d.on ? 'down' : 'up'); if (d.on) { this.move(k, [{ filter: 'brightness(1)' }, { filter: 'brightness(.25)' }, { filter: 'brightness(1.3)' }, { filter: 'brightness(.2)' }, { filter: 'brightness(.9)' }, { filter: 'brightness(.3)' }], { duration: 480 }); f.sparks(p, '#9fb6cd', 12, 8, 0.5); } else { f.column(p, '#35c8ff', 7, 32, 0.6); f.ring(p, '#35c8ff', 15, 0.6, 0.6); } await this.ms(d.on ? 300 : 60); this.render(); if (!d.on) this.mark(k, 'scn', 700); this.floatAt(k, d.on ? T('انطفأ المفاعل', 'OFFLINE') : T('عاد المفاعل', 'ONLINE'), 'txt'); return this.ms(520); }
      case 'order': { const k = d.pid + ':M:0'; this.render(); if (d.pid === 'e') sfx('down'); this.mark(k, 'scn', 700); this.floatAt(k, T('ستنطفئ في الدور القادم', 'Shuts down next turn'), 'txt'); return this.ms(d.pid === 'e' ? 620 : 260); }
      case 'shock': case 'standby': this.render(); return;
      case 'end': this.hintT = null; this.dim(0); this.render(); return this.ms(120);
    }
  },
  async radar(d) {
    const { n, at, away } = d.radar;
    d.rdAt = await this.spinRadar(d.def, d.att, n, at, away, {
      title: T('رادار التصويب', 'Targeting radar'),
      sub: `${n} ${T('من 6 آمنة', 'of 6 safe')}`,
      okH: T('قطاع آمن', 'Safe sector'), okP: T('انحرفت الضربة', 'Deflected'),
      noH: T('خارج القطاعات الآمنة', 'Outside the safe sectors'), noP: T('إصابة', 'Hit'),
    });
  },
  async gambleRadar(d) {
    const { at, hit } = d.gambleRadar;
    await this.spinRadar(d.att, d.att, 3, at, hit, {
      title: T('رادار الشحن الزائد', 'Overcharge radar'),
      sub: T('3 من 6 مضاعفة (50%)', '3 of 6 double (50%)'),
      okH: T('نجح الشحن الزائد', 'Overcharge hits'), okP: T('ضرر مضاعف 2×', '2× Damage'),
      noH: T('فشل الشحن الزائد', 'Overcharge misfires'), noP: T('ارتداد −2 هيكل', '2 Hull recoil'),
    });
  },
  async spinRadar(pid, att, n, at, ok, copy) {
    const k = pid + ':M:0', el = this.slotEl(k), p = this.pos(k), r = el ? el.getBoundingClientRect() : { width: 180, height: 250 }, W = this.fx2.W, H = this.fx2.H;
    const size = Math.max(r.width, r.height) * 1.5, half = size / 2, x = Math.max(half * 0.9, Math.min(W - half * 0.9, p.x)), y = Math.max(half * 0.92, Math.min(H - half * 0.92, p.y));
    const ord = [0, 2, 4, 1, 3, 5], stop = ord[at] * 60 + ((this.G.turn * 13 + at * 7 + n) % 29) - 14, c = side(att), pt = (a, q) => `${(q * Math.sin((a * Math.PI) / 180)).toFixed(1)} ${(-q * Math.cos((a * Math.PI) / 180)).toFixed(1)}`;
    const sec = (a, r0, r1, w) => `M${pt(a - w, r0)}L${pt(a - w, r1)}A${r1} ${r1} 0 0 1 ${pt(a + w, r1)}L${pt(a + w, r0)}A${r0} ${r0} 0 0 0 ${pt(a - w, r0)}Z`;
    let g = ''; for (let i = 0; i < 6; i++) { const on = i < n, a = ord[i] * 60; g += `<path class="rds ${on ? 'on' : ''}" data-s="${i}" d="${sec(a, 66, 90, 28)}"/>` + (on ? `<path class="rdk" d="M-5 -6L0 -8.5L5 -6V0C5 4 2.5 6.5 0 8C-2.5 6.5 -5 4 -5 0Z" transform="translate(${pt(a, 78)})"/>` : ''); }
    let tk = ''; for (let a = 0; a < 360; a += 10) tk += `M${pt(a, 94)}L${pt(a, a % 30 ? 96.5 : 98.5)}`;
    const v = document.createElement('div'); v.className = `rdr ${pid}`; v.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;--rc:${c}`;
    v.innerHTML = `<svg viewBox="-104 -104 208 208"><circle class="rd0" r="100"/><circle class="rd1" r="81"/><path class="rdt" d="${tk}"/>${g}<g class="rdb"><path class="rdw" d="M0 0L${pt(-30, 92)}A92 92 0 0 1 ${pt(0, 92)}Z"/><path class="rdl" d="M0 -14V-101"/><path class="rdh" d="M-5 -103H5L0 -92Z"/></g><circle class="rdc" r="13"/><path class="rdt" d="M-19 0H-8M19 0H8M0 -19V-8M0 19V8"/></svg><b class="rdn"><span>${copy.title}</span><em>${copy.sub}</em></b>`;
    this.el.append(v);
    const beam = v.querySelector('.rdb'), say = v.querySelector('.rdn'), still = SET.calm, spin = 1080 / this.speed, wait = (t) => new Promise((q) => setTimeout(q, t)), T0 = [];
    let skip; const cut = new Promise((q) => { skip = q; }); this.rdSkip = skip; const tap = () => skip(); setTimeout(() => this.el.addEventListener('pointerdown', tap, true), 0);
    beam.style.transform = `rotate(${stop}deg)`;
    if (!still && beam.animate) {
      const a0 = stop - 720 - 150, ease = (q) => 1 - (1 - q) ** 3, F = Array.from({ length: 41 }, (_, i) => ({ transform: `rotate(${(a0 + (stop - a0) * ease(i / 40)).toFixed(2)}deg)` }));
      const an = beam.animate(F, { duration: spin, delay: 120 / this.speed, fill: 'backwards' });
      for (let a = Math.ceil((a0 - 30) / 60) * 60 + 30; a < stop; a += 60) T0.push(setTimeout(() => sfx('rdtick'), (120 / this.speed) + spin * (1 - Math.cbrt(1 - (a - a0) / (stop - a0)))));
      await Promise.race([wait(120 / this.speed + spin), cut]); an.cancel();
    } else { sfx('rdtick'); await Promise.race([wait(350 / this.speed), cut]); }
    T0.forEach(clearTimeout); if (this.dead) { v.remove(); this.rdSkip = null; return; }
    v.classList.add('end', ok ? 'ok' : 'no'); v.querySelector(`[data-s="${at}"]`).classList.add('hit'); say.innerHTML = `<span>${ok ? copy.okH : copy.noH}</span><em>${ok ? copy.okP : copy.noP}</em>`; sfx(ok ? 'rdsafe' : 'rdlock');
    await Promise.race([wait((still ? 700 : 440) / this.speed), cut.then(() => wait(120))]);
    this.el.removeEventListener('pointerdown', tap, true); this.rdSkip = null; v.classList.add('out'); setTimeout(() => v.remove(), 180);
    return { x: x + Math.sin((stop * Math.PI) / 180) * half * 0.78, y: y - Math.cos((stop * Math.PI) / 180) * half * 0.78 };
  },
  missed(d) {
    const q = d.rdAt; if (!q || d.fam === 'mel') return; const f = this.fx2, a = this.pos(this.atkK || d.att + ':M:0'), c = COL[d.fam], w = Math.atan2(q.y - a.y, q.x - a.x) + (q.x < this.pos(d.def + ':M:0').x ? -0.8 : 0.8), L = 26 * f.u;
    sfx(d.fam === 'eng' ? 'beam' : 'gun'); f.streak(a, q, c, 0.5, 0.13); f.streak(q, { x: q.x + Math.cos(w) * L, y: q.y + Math.sin(w) * L }, '#8ff5d2', 0.4, 0.2); f.sparks(q, '#8ff5d2', 14, 8, 0.4); f.ring(q, '#5ef0c0', 5, 0.4, 0.4);
  },
  defKey(x) { return x.tgt ? `${x.def}:${x.tgt.t === 'O' ? 'W' : 'A'}:${x.tgt.i}` : x.def + ':M:0'; },
  lunge(el, to) {
    if (this.lg) { this.lg.style.transform = ''; this.lg.classList.remove('lunge'); this.lg = null; }
    const tp = el && $('.tp', el);
    if (tp && to && !SET.calm) { const a = this.pos(el), k = 16 / this.fx2.u, dx = (to.x - a.x) * 0.5 * k, dy = (to.y - a.y) * 0.55 * k; this.lg = tp; tp.classList.add('lunge'); tp.style.transform = `translate3d(${dx.toFixed(0)}px,${dy.toFixed(0)}px,60px)`; }
  },
  async fxDeclare(x) {
    this.render();
    const k = x.kind === 'w' ? `${x.att}:W:${x.wi}` : x.att + ':M:0', a = this.pos(k), b = this.pos(this.defKey(x)), c = COL[x.fam], f = this.fx2;
    this.atkK = k; this.spend(x.att, a);
    if (x.att === 'e') await this.reveal(x.wc.id, T('الخصم يهاجم', 'Enemy attacks'), '#ff8a78', 1100); else sfx('charge');
    const el = this.slotEl(k); if (el) el.classList.add('chosen');
    f.implode(a, c, 7, 0.34); await f.aimLine(a, b, x.att === 'p' ? ME : IT, 0.42);
  },
  /* The engine works a hit out before it announces it: a plate that breaks, a trap that springs or a weapon that shatters is reported first and the shot
     itself last. So the shot whose consequences begin to arrive is shown before the first of them; its numbers follow when the engine gives them. */
  pending() { const L = this.vol && this.vol.instances, i = L && L[L.length - 1]; return i && !(this.fired ||= new WeakSet()).has(i) ? i : null; },
  holdShot() { const i = this.pending(); return i ? this.shotOf(this.vol, i, 1) : undefined; },
  shotOf(x, i, early) {
    const M = (this.shots ||= new WeakMap());
    if (!M.has(i)) M.set(i, this.fxShot(x, i, early).then(() => { (this.fired ||= new WeakSet()).add(i); for (const l of (this.late || []).splice(0)) this.tell(l); }));
    return M.get(i);
  },
  async fxShot(x, i, early) {
    const f = this.fx2, from = this.pos(this.atkK || x.att + ':M:0'), dk = i.plate > 0 || i.decoy || (early && !x.pierce && (!x.broke || i.broke)) ? this.defKey(x) : x.def + ':M:0', hk = x.def + ':M:0', to = this.pos(i.decoy ? hk : i.hull && !i.plate ? hk : dk), c = COL[x.fam], id = x.wc.id || '', big = (i.hull || 0) + (i.plate || 0) >= 5, g = Math.atan2(to.y - from.y, to.x - from.x), hot = { a: g, sp: 1.5 }, u = f.u;
    const kick = () => this.move(this.atkK, [{ transform: 'translateZ(46px)' }, { transform: `translate3d(${(-Math.cos(g) * 26).toFixed(0)}px,${(-Math.sin(g) * 26).toFixed(0)}px,46px)` }, { transform: 'translateZ(46px)' }], { duration: 150 });
    if (x.fam === 'mel') { const el = this.slotEl(this.atkK); this.lunge(el, to); await this.ms(170); sfx(id === 'x_fist' ? 'punch' : 'slash'); if (id === 'x_fist') f.star(to, c, 8, 0.26); else { f.slash(to, c, i.k % 2 ? 0.7 : -0.7, big ? 15 : 11); f.sparks(to, '#ffd0a0', 14, 10, 0.4); } }
    else if (x.fam === 'eng') { sfx('beam'); if (/tesla|arc|emp|shock|volt|storm/i.test(id)) { f.zap(from, to, c, 0.4, 0.62); await this.ms(150); } else { f.beam(from, to, c, x.wc.tier > 2 ? 1.7 : 1.1, 0.48); await this.ms(150); } f.star(to, c, 6, 0.3); f.sparks(to, c, 18, 11, 0.45, hot); }
    else if (/missile|rocket|swarm|mortar|howitz|torp/i.test(id)) { sfx('missile'); kick(); f.puffs(from, 5, 3, 0.4); await f.arcShot(from, to, c, 0.4); sfx('boom'); f.star(to, '#ff8a2a', 8, 0.34); f.puffs(to, 9, 7, 0.7); f.sparks(to, '#ffb04a', 18, 11, 0.5); }
    else { sfx(x.shots > 3 ? 'gatling' : 'gun'); kick(); f.star({ x: from.x + Math.cos(g) * 3.4 * u, y: from.y + Math.sin(g) * 3.4 * u }, '#ffb02a', 3.6, 0.14); await f.streak(from, to, c, x.wc.tier > 2 ? 0.9 : 0.5, 0.13); f.star(to, c, big ? 6.5 : 4, 0.22); f.sparks(to, '#ffc46a', 14, 9, 0.4, hot); }
    if (early && !i.decoy) { if (i.plate > 0) { i.seen = 1; this.platehit(x, i); } await this.ms(170); }
  },
  platehit(x, i) { const k = this.defKey(x); sfx('plate'); this.floatAt(k, '−' + i.plate, 'plate'); this.shake(k); this.fx2.hex(this.pos(k), COL.A, 4.6, 0.32); },
  async fxInst(x, i) {
    await this.shotOf(x, i);
    if (this.dead) return;
    const f = this.fx2, hk = x.def + ':M:0', to = this.pos(this.defKey(x));
    if (i.decoy) { sfx('zap'); this.floatAt(hk, T('شرك', 'DECOY'), 'txt'); return this.ms(260); }
    if (i.soak) { sfx('zap'); this.floatAt(hk, `${T('شرك', 'DECOY')} −${i.soak}`, 'txt'); await this.ms(200); }
    if (i.plate > 0 && !i.seen) this.platehit(x, i);
    if (i.hull > 0) { const p = this.pos(hk); sfx('hit'); this.floatAt(hk, '−' + i.hull, 'hull'); this.shake(hk); this.mark(hk, 'hurt', 260); f.burst(p, '#ff5a3a', 16, 11, 0.42); if (i.hull >= 5) { f.lines(p, '#fff', 0.3, 13, 30, 0.7); f.flash('#fff', 0.32); this.quake(i.hull >= 8); await this.ms(70); } }
    if (!i.plate && !i.hull) { sfx('shield'); this.floatAt(this.defKey(x), '0', 'plate'); f.ring(to, COL.A, 5, 0.3, 0.3); }
    const el = this.lg; this.half(x.def); if (!el) this.half(x.att);
    return this.ms(i.seen && !i.hull ? 60 : x.shots > 3 ? 130 : 280);
  },
};
