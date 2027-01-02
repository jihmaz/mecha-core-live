/* The duel table: a flat card table, both commanders' cards laid out in zones, one hand, one inspector.
   The engine runs the match; this file draws it, answers the player's decisions and plays the table effects. */
import * as E from '../engine/index.js';
import { $, $$, K, N, S, SET, STANCE, T, X, ask, bar, clearMatchSnap, saveMatchSnap, dialog, esc, hideTip, ic, isAr, keyStack, on, sfx, stN, toast, wait, isFull, toggleFull } from './core.js';
import { GLOSS, ULT, ULTN, art, back, card, face, openDetail, pic, pos } from './card.js';
import { FX2D } from './fx2d.js';
import { SHOW } from './show.js';
import { STA } from './stance.js';
import { TOSS } from './toss.js';
import { CAM, CH, CW, MH, MW, at, place, solid } from './table.js';
import { L as trLog, why as W } from './logtr.js';
import { ambience } from '../audio.js';
const { C } = E;
const OPPN = { drone: ['الطائرة التدريبية T-0', 'TRAINING DRONE T-0'], baron: ['بارون الخردة رعد', 'SCRAP BARON RAAD'], ghost: ['بروتوكول الشبح', 'GHOST-PROTOCOL'], sentinel: ['الحارس الحديدي كاظم', 'IRON SENTINEL KAZIM'], aegis9: ['إيجيس-9', 'AEGIS-9'], widow: ['أرملة العاصفة', 'STORM WIDOW'], vex: ['الطليعي فيكس', 'VANGUARD VEX'], reaper: ['حاصد الفجر', 'DAWN REAPER'], architect: ['المعمار صفر', 'ARCHITECT ZERO'], overlord: ['نواة السيد الأعلى', 'OVERLORD CORE'], warden: ['حارسة الصحراء سهرا', 'DESERT WARDEN SAHRA'] };
export const oppName = (id) => { const c = E.COMMANDERS[id]; return isAr() && OPPN[id] ? OPPN[id][0] : c ? c.name : id; };
const PH = [['STANDBY', 'الاستعداد', 'Standby'], ['MAIN', 'الإعداد', 'Main'], ['COMBAT', 'القتال', 'Combat'], ['END', 'النهاية', 'End']];
const COL = { bal: '#ffb15c', eng: '#6fdcff', mel: '#ff7a8a', W: '#ff9142', A: '#5aaeff', S: '#54dd8f', proto: '#bd93ff', cmd: '#ffd46a' };
const SLT = { W: ['swords', 'سلاح', 'Weapon'], A: ['shield', 'درع', 'Armor'], S: ['gear', 'نظام', 'System'], H: ['mech', 'هانجر', 'Hangar'] };

/* is there still a weapon that can fire: if not, ending the turn is the obvious step */
const o4 = (b) => b.opts && !b.opts.why && b.opts.weapons.some((w) => !w.why);

export class Battle {
  constructor(host, o) {
    this.o = o;
    this.speed = SET.speed || 1;
    this.el = document.createElement('div');
    this.el.id = 'bt';
    this.el.className = o.theme || 'citadel';
    host.append(this.el);
    this.el.innerHTML = `<div class="sky"></div><div class="board"><div class="wd" style="transform:${CAM}"><div class="half e"></div><div class="half p"></div></div></div><div class="mid"></div><button class="xz" aria-hidden="true" tabindex="-1">${ic('play')} ${T('أفلتها هنا لتشغيلها', 'Drop here to run it')}</button><div class="b-tools"></div><div class="ehand"></div><div class="hand"></div><div class="rail"></div><div class="insp" hidden></div><div class="hint" hidden></div><canvas id="fx"></canvas>`;
    this.q = {};
    for (const k of ['insp', 'ehand', 'mid', 'hand', 'rail', 'hint', 'xz']) this.q[k] = $('.' + k, this.el);
    this.q.e = $('.half.e', this.el); this.q.p = $('.half.p', this.el); this.q.tools = $('.b-tools', this.el);
    this.fx2 = new FX2D($('#fx', this.el));
    (this.fitW = () => { $('.wd', this.el).style.transform = `scale(${(this.fx2.u / 16).toFixed(5)}) ${CAM}`; })(); addEventListener('resize', this.fitW);
    this.log = [];
    this.pick = null; // {kind:'slot'|'target', ...}
    this.G = o.resumeSnap ? E.unpackGame(o.resumeSnap) : E.newGame({ seed: o.seed, pDeck: o.pDeck, eDeck: o.eDeck, eName: E.COMMANDERS[o.opp] ? E.COMMANDERS[o.opp].name : o.opp, pName: 'You', points: o.points, challenge: o.challenge, perk: o.perk });
    this.G.fx = (t, d) => this.onFx(t, d);
    this.G.onLog = (l) => this.onLog(l);
    this.G.ctl.e = E.COMMANDERS[o.opp] && E.COMMANDERS[o.opp].thinks ? E.makeThinker(o.opp, { K: 6, H: 4, memory: true, seed: (this.G.seed % 1e6) + 1, breathe: () => new Promise((r) => setTimeout(r)) }) : E.makeAI(o.opp);
    this.human = { prompted: true, decide: (G, pid, k, d) => this.decide(k, d), main: () => this.phaseWait('main'), combat: () => this.phaseWait('combat') };
    this.G.ctl.p = o.auto ? E.makeAI('auto') : this.human;
    this.off = on(this.el, this.handlers());
    this.key = (e) => this.onKey(e);
    keyStack.push(this.key);
    /* after a click the preview closes, and opens again only once the pointer has moved: a pointer left where it was covers nothing */
    const over = (e) => { const p = this.rest; if (p && Math.hypot(e.clientX - p[0], e.clientY - p[1]) < 6) return; this.rest = null; const t = e.target.closest('[data-id]'); this.point(t && !t.closest('.insp,.show') ? t : null); };
    this.el.addEventListener('pointerover', over);
    this.el.addEventListener('pointermove', (e) => { if (this.rest) over(e); });
    for (const k of ['pointerdown', 'pointerup']) this.el.addEventListener(k, (e) => { this.rest = [e.clientX, e.clientY]; this.point(null); });
    this.el.addEventListener('pointerleave', () => this.point(null));
    this.el.addEventListener('contextmenu', (e) => { const t = e.target.closest('[data-id]'); if (t) { sfx('flip'); openDetail(t.dataset.id); } else this.cancel(); });
    this.el.addEventListener('pointerdown', (e) => { if (!e.button && this.dock && !this.tossEl && !e.target.closest('.dock,.insp,.b-tools,.logp,.menu,.show,.coach')) this.nudge(); this.dragStart(e); });
    this.q.hand.addEventListener('pointermove', (e) => this.tilt(e));
    this.tools(); this.render();
  }
  saveCheckpoint() {
    if (this.dead || !this.G || this.G.over || this.o.auto) return;
    if (this.G.active !== 'p' || this.G.phase !== 'MAIN') return;
    saveMatchSnap({
      o: {
        opp: this.o.opp,
        theme: this.o.theme,
        points: this.o.points || 0,
        challenge: !!this.o.challenge,
        perk: this.o.perk || null,
        kind: this.o.kind || 'quick',
        oppName: oppName(this.o.opp),
      },
      G: E.packGame(this.G),
    });
  }
  async run() {
    ambience('');
    const r = await E.runMatch(this.G);
    clearMatchSnap();
    return { over: r, G: this.G };
  }
  destroy() { const i = keyStack.indexOf(this.key); if (i >= 0) keyStack.splice(i, 1); this.off(); removeEventListener('resize', this.fitW); this.fx2.kill(); this.el.remove(); hideTip(); this.dead = 1; }
  ms(n) { return wait(n / this.speed); }

  /* ================= drawing ================= */
  tools() {
    this.q.tools.innerHTML = `<button class="tool" data-a="menu" data-tip="${T('القائمة', 'Menu')} (Esc)" aria-label="${T('القائمة', 'Menu')}">${ic('menu')}</button><button class="tool ${this.logOn ? 'on' : ''}" data-a="log" data-tip="${T('سجل المباراة', 'Match log')} (L)" aria-label="${T('سجل المباراة', 'Match log')}">${ic('book')}</button><button class="tool" data-a="rules" data-tip="${T('قواعد اللعب', 'Rules manual')} (H)" aria-label="${T('قواعد اللعب', 'Rules manual')}">${ic('alert')}</button><button class="tool" data-a="speed" data-tip="${T('سرعة العرض', 'Speed')}" aria-label="${T('سرعة العرض', 'Speed')}"><b class="num">${this.speed}×</b></button><button class="tool" data-a="full" data-tip="${T('ملء الشاشة', 'Full screen')} (F11)" aria-label="${T('ملء الشاشة', 'Full screen')}">${ic('full')}</button>`;
  }
  render() {
    if (this.dead) return;
    this.point(null);
    this.half('e'); this.half('p'); this.mid(); this.rail(); this.hand(); this.ehand(); this.hint(); this.auras();
    if (this.mode === 'main') this.saveCheckpoint();
  }
  /* one zone lying on the table */
  zone(pid, t, i, o) {
    const [x, y] = place(pid, t, i), m = t === 'M';
    return `<button class="slot ${t} ${o.cls || ''}" style="width:${m ? MW : CW}px;height:${m ? MH : CH}px;transform:${at(x, y, 0, o.r || 0)}" data-slot="${pid}:${t}:${i}" ${o.id ? `data-id="${o.id}"` : ''} ${o.act ? `data-a="${o.act}"${o.quiet ? ' data-quiet="1"' : ''}` : 'data-a="peek" data-quiet="1"'} ${o.tip ? `data-tip="${esc(o.tip)}"` : ''} aria-label="${esc(o.lab || '')}">${o.html ? solid(o.html, o.n || 1) : `<span class="zl">${o.lab || ''}</span>`}<i class="rg"></i></button>`;
  }
  /* the two hangar bays: what each is called and what it does */
  bayName(i) { return E.isLaunchBay(i) ? T('خانة الإنزال', 'Launch Bay') : T('خانة الدعم', 'Support Bay'); }
  bayDoes(i, id) {
    if (E.isLaunchBay(i)) return T(`إذا نزلت منها بدأت بحاجز ${E.BAY_N.launchBar} وطاقة إضافية ${E.BAY_N.launchNrg}، ولا تعطي أثرًا وهي فيها`, `Launching from here it starts with a ${E.BAY_N.launchBar}-point barrier and ${E.BAY_N.launchNrg} extra energy; it lends nothing while parked`);
    return { tank: T('تصلح نقطة هيكل كل دور، حتى 5', 'Repairs 1 hull a turn, up to 5'), recon: T('إخفاء الدرع أو استبداله أرخص 1، ورادار الخصم أقل بقطاع آمن', 'Hiding or refitting a plate costs 1 less, and the enemy radar has one safe sector less'), assault: T('أول ضربة في دورك أقوى 1', 'Your first hit each turn deals +1') }[id && C(id).frame] || T('الميكا فيها تعطي أثر فئتها لميكاك', 'The Mech in it lends the effect of its class');
  }
  pairText(k) { return k === 'same' ? T(`خانتان من فئة واحدة: +${E.BAY_N.pairNrg} طاقة قصوى`, `Both bays, one class: +${E.BAY_N.pairNrg} max energy`) : k === 'mixed' ? T(`خانتان من فئتين: أول ترقية مدفوعة في دورك أرخص ${E.BAY_N.pairSave}`, `Both bays, two classes: the first paid upgrade of your turn costs ${E.BAY_N.pairSave} less`) : ''; }
  bayTip(pid, i) { const b = this.G[pid].hangar[i], k = pid === 'p' ? E.bayPair(this.G, 'p') : null; return `<b>${this.bayName(i)}</b><br>${this.bayDoes(i, b.cid && (pid === 'p' || b.up) ? b.cid : '')}${k && i < 2 ? `<br>${this.pairText(k)}` : ''}`; }
  slot(pid, t, i) {
    const G = this.G, m = G[pid].pri, P0 = this.pick, lab = t === 'H' ? this.bayName(i) : T(SLT[t][1], SLT[t][2]);
    if (t === 'H') {
      const b = G[pid].hangar[i];
      if (!b) return '';
      const lg = P0 && P0.kind === 'slot' && pid === 'p' && P0.slots.includes('H' + i), see = b.cid && (pid === 'p' || b.up);
      return this.zone(pid, t, i, { lab: b.sealed ? T('مغلق', 'Sealed') : lab, cls: lg ? 'legal' : '', act: lg ? 'slot:H:' + i : '', id: see ? b.cid : '', tip: b.sealed ? '' : this.bayTip(pid, i), html: b.cid ? (see ? card(b.cid, { on: 1 }) : back('on')) + `<span class="rol">${this.bayName(i)}</span>` : '' });
    }
    if (i >= (m ? m[t].length : 3)) return this.shut(pid, t, i);
    const s = m && m[t][i], ov = t === 'W' && m && m.O[i];
    let cls = '', html = '', id = '', act = '', tip = '', bd = '';
    if (P0 && P0.kind === 'slot' && pid === 'p' && P0.slots.includes(t + i)) { cls += ' legal'; act = 'slot:' + t + ':' + i; }
    const tg = P0 && P0.kind === 'target' && pid === 'e' && P0.list.find((x) => x.i === i && ((x.t === 'A' && t === 'A') || (x.t === 'O' && t === 'W')));
    if (tg) { cls += ' aim'; act = `aim:${tg.t}:${tg.i}`; }
    const bp = P0 && P0.kind === 'boardPick' && pid === P0.pid && P0.list.find((x) => x.i === i && (x.t === t || (x.t === 'O' && t === 'W')));
    if (bp) { cls += ' ' + P0.tone; act = `bpick:${t}:${i}`; }
    if (s && t === 'W' && pid === 'p' && !m.reboot && E.fireCost(G, pid, m, s) > m.nrg) cls += ' poor';
    if (s) {
      const c = C(s.cid), see = E.canSee(G, 'p', pid, s), stn = E.stunned(m, t, i);
      if (stn) cls += ' stun';
      if (see) {
        id = s.cid;
        html = card(s.cid, { on: 1, s, cost: t === 'W' ? E.fireCost(G, pid, m, s) : null });
        if (t === 'W') bd += `<div class="am">${Array.from({ length: s.max }, (_, k) => `<i class="${k < s.dur ? 'f' : ''}"></i>`).join('')}</div>`;
        if (!s.up && pid === 'p') bd += `<span class="fd" title="${T('مقلوبة', 'Hidden')}">${ic('eyeoff')}</span>`;
      } else {
        html = back('on');
        tip = t === 'A' ? `<b>${T('درع مقلوب', 'Face-down plate')}</b><br>${T('العائلة', 'Family')}: ${K(E.famTag(s))}` : `<b>${T('بطاقة مقلوبة', 'Face-down card')}</b><br>${T('تنكشف عند استعمالها أو بالمسح', 'Revealed when it is used or scanned')}`;
        if (t === 'A') bd += `<span class="fam">${K(E.famTag(s))}</span>`;
      }
      if (stn) bd += `<span class="stn">${ic('zap')}</span>`;
      if (pid === 'p' && !act) {
        if (this.mode === 'combat' && t === 'W' && this.opts && !this.busy) { const w = this.opts.weapons.find((x) => x.i === i), k = P0 && P0.ws ? P0.ws.indexOf(i) : -1;
          if (k >= 0) bd += `<b class="sv num">${k + 1}</b>`;
          if (w && P0 && P0.can) {
            if (P0.ws.length === 1 && k < 0 && P0.can.includes(i) && !this.pairWay(P0.ws[0], i)) { act = 'nosalvo'; cls += ' out'; tip = W('Not enough NRG for both shots'); }
            else if (P0.can.includes(i)) { act = (P0.can.length > 2 ? 'duo:' : 'weapon:') + i; cls += k >= 0 ? ' chosen' : ' ready'; }
            else { act = 'nosalvo'; cls += ' out'; /* LV3, or not ready */ tip = w.why ? W(w.why) : T('الرشقة المزدوجة لأسلحة المستوى 1 و2', 'A dual salvo takes LV1 and LV2 weapons'); if (!w.why) bd += '<b class="sv no num">LV3</b>'; }
          } else if (w && !w.why) { act = 'weapon:' + i; cls += P0 && P0.w === i ? ' chosen' : ' ready'; } else if (w) { act = 'nope'; tip = W(w.why); } }
        if (this.mode === 'main' && !this.busy) { if ((t === 'S' && c.type === 'protocol') || (t === 'A' && E.armAct(G, 'p', i))) { act = `own:${t}:${i}`; if (t === 'S' ? !E.runRefuse(G, 'p', s.cid) : !E.armAct(G, 'p', i).why) cls += ' ready'; } }
      }
    }
    if (ov) { bd += `<div class="ov"><b class="num">${ov.integ}</b></div>`; id = id || ov.cid; if (!html) html = card(ov.cid, { on: 1, s: ov }); }
    return this.zone(pid, t, i, { cls, id, act, tip, lab: m && t === 'A' && !s && m.breached[i] ? T('محطمة', 'Breached') : lab, html: html && html.replace(/<\/div>$/, bd + '</div>') });
  }
  /* a bay this chassis does not have */
  shut(pid, t, i) { const [x, y] = place(pid, t, i); return `<i class="shut" style="width:${CW}px;height:${CH}px;transform:${at(x, y)}"></i>`; }
  half(pid) {
    const G = this.G, P = G[pid], R = (t, n) => Array.from({ length: n }, (_, i) => this.slot(pid, t, i)).join(''), top = P.grave[P.grave.length - 1];
    const pile = (t, html, n, tip, a, lab) => { const [x, y] = place(pid, t, 0); return `<button class="slot pile ${t}" style="width:${CW}px;height:${CH}px;transform:${at(x, y)}" data-pile="${pid}:${t}" data-a="${a}" ${a === 'peek' ? 'data-quiet="1"' : ''} data-tip="${tip}">${html ? solid(html, n) : `<span class="zl">${lab}</span>`}</button>`; };
    this.q[pid].innerHTML = R('A', 3) + R('W', 3) + R('S', 3) + R('H', Math.max(2, P.hangar.length)) + this.mechZone(pid)
      + pile('deck', P.deck.length ? back('on').replace(/<\/div>$/, `<b class="pn num">${P.deck.length}</b></div>`) : '', Math.max(1, P.deck.length * 0.3), `${T('المجموعة', 'Deck')}: ${P.deck.length}`, 'peek', T('فارغة', 'Empty'))
      + pile('scrap', top && C(top) ? card(top, { on: 1, cls: 'gr' }).replace(/<\/div>$/, `<b class="pn num">${P.grave.length}</b></div>`) : '', Math.max(1, Math.min(12, P.grave.length) * 0.3), `${T('الخردة', 'Scrap')}: ${P.grave.length}`, `scrap:${pid}`, T('الخردة', 'Scrap'));
  }
  mechZone(pid) {
    const G = this.G, m = G[pid].pri, P0 = this.pick;
    let cls = '', act = '';
    if (P0 && P0.kind === 'slot' && pid === 'p' && P0.slots.includes('M0')) { cls = 'legal'; act = 'slot:M:0'; }
    if (P0 && P0.kind === 'target' && pid === 'e' && !P0.list.length) { cls = 'aim'; act = 'aim:M:0'; }
    if (!m) return this.zone(pid, 'M', 0, { cls, act, lab: T('الميكا', 'Mech') });
    if (pid === 'p' && this.mode === 'main' && !this.busy && !act && m.cores.length) act = 'mech';
    const c = C(m.cid), od = E.odLine(m), lo = m.hull <= od, h = Math.max(0, m.hull);
    const html = `<div class="card v on mm t-mech r-${c.rar} ${m.reboot ? 'rb' : ''} ${m.od && !this.odHeld(pid) ? 'od' : ''}"><i class="vo"></i><div class="vi"><div class="ar">${pic(m.cid, 1)}<i class="fr4"></i></div><div class="sts">${m.stance ? `<span class="st solid" style="--k:var(${STANCE[m.stance].c})">${ic(STANCE[m.stance].ic)} ${stN(m.stance)}</span>` : ''}${this.chips(pid)}</div>${m.reboot ? `<div class="offl">${ic('reboot')}<span>${T('إعادة تشغيل', 'Rebooting')}</span></div>` : ''}
      <span class="mn4">${esc(N(m.cid))}</span><i class="hb ${lo ? 'lo' : ''}"><b style="width:${(h / m.maxHull) * 100}%"></b><u class="odl ${lo ? 'on' : ''}" style="inset-inline-start:${(od / m.maxHull) * 100}%"><s>${od}</s></u><u class="hfl ${E.soundHull(m) ? '' : 'dn2'}" style="inset-inline-start:${(E.dangerLine(m) / m.maxHull) * 100}%"><s>${E.dangerLine(m)}</s></u></i>
      <div class="mv"><span class="hv ${lo ? 'lo' : ''}"><b class="num">${h}<u>/${m.maxHull}</u></b><small>${T('هيكل', 'Hull')}</small></span><span class="nv"><b class="num">${m.nrg}<u>/${m.maxNrg}</u></b><small>${T('طاقة', 'Energy')}</small></span></div><i class="eb ${m.reboot ? 'ch' : ''}"><b style="width:${(m.nrg / Math.max(1, m.maxNrg)) * 100}%"></b></i></div></div>`;
    return this.zone(pid, 'M', 0, { cls: cls + ' live', act, id: m.cid, html, n: 1.4 });
  }
  chips(pid) {
    const m = this.G[pid].pri, P = this.G[pid], L = [], ch = (i, t, k, tip, solid) => L.push(`<span class="st ${solid ? 'solid' : ''}" style="--k:${k}" ${tip ? `data-tip="${esc(tip)}"` : ''}>${ic(i)} ${t}</span>`), g = (k) => `<b>${GLOSS[k][isAr() ? 0 : 1]}</b><br>${GLOSS[k][isAr() ? 2 : 3]}`;
    if (m.od && !this.odHeld(pid)) ch('flame', T('إنهاك', 'Overdrive'), '#ff6a4a', g('od'), 1);
    if (!m.reboot && (m.off || m.nrg <= 0)) ch('reboot', T('ستنطفئ', 'Shutting down'), '#7fe0ff', m.off ? (pid === 'p' ? T('أمرت بإطفائها: تنطفئ وتشحن في بداية دورك القادم، ولا تهاجم فيه', 'You ordered it: it goes offline and charges at the start of your next turn, and does not attack') : T('أمر الخصم بإطفائها: لن تهاجم في دوره القادم', 'The enemy ordered it: it will not attack in its next turn')) : T('المفاعل فارغ: تنطفئ وتشحن في بداية دورها القادم', 'The reactor is empty: it goes offline and charges at the start of its next turn'), 1);
    if (m.st.heat > 0) ch('lock', T('حرارة', 'Heat'), '#ff8a4a', g('heat'));
    if (m.st.stun.length) ch('zap', `${T('شلل', 'Stun')} ${m.st.stun.length}`, '#ffe08a', g('stun'));
    if (m.st.corr) ch('drop', `${T('تآكل', 'Corrosion')} ${m.st.corr.ticks}`, '#a8e04a', g('corrosion'));
    if (m.st.cryo > 0) ch('snow', T('تجميد', 'Cryo'), '#a8e8ff', T('الإطلاق القادم يكلف نقطة طاقة إضافية', 'The next shot costs 1 extra NRG'));
    if (m.st.lock > 0) ch('lock', T('الوضعية مقفلة', 'Stance locked'), '#ff9a8a');
    if (m.st.inv) ch('wind', T('فتح الوضعية', 'Stance broken'), '#ff9a8a');
    if (m.prime) ch('star', T('ضربة +2', 'Hit +2'), '#ffd46a', T('الهجوم القادم أقوى بـ2 لكل ضربة', 'The next attack deals +2 per hit'));
    if (m.bar) ch('shield', `${T('حاجز', 'Barrier')} ${m.bar}`, '#8fd0ff');
    if (m.cores.length) ch('link', m.cores.length > 1 ? T('نواتان', '2 cores') : T('نواة', 'Core'), '#ffd46a', m.cores.map((c) => `<b>${esc(N(c.cid))}</b><br>+${c.h} ${T('هيكل', 'hull')} · +${c.n} ${T('طاقة', 'NRG')} · +${c.r} ${T('شحن', 'recharge')} · +${c.d} ${T('ضرر', 'damage')}`).join('<br>'));
    P.auras.length && ch('hex', `${T('آثار', 'Effects')} ${P.auras.length}`, '#bd93ff', T('آثار مؤقتة من البروتوكولات والأوامر', 'Temporary effects from protocols and orders'));
    return L.join('');
  }
  mid() { this.q.mid.innerHTML = this.G.fields.map((f) => `<span class="chip" data-id="${f.id}">${ic('hex')} ${esc(N(f.id))} <b class="num">${f.left}</b></span>`).join(''); }
  rail() {
    const G = this.G, who = (pid) => {
      const P = G[pid], e = pid === 'e', m = P.pri, pt = e ? E.COMMANDERS[this.o.opp] && this.o.opp : 'player', h = m ? Math.max(0, m.hull) : 0;
      const score = G.pts ? `<span class="pts" data-tip="${T('النقاط: نزول المستوى 1 بنقطتين، و2 بثلاث، و3 بخمس', 'Points: fielding LV1 costs 2, LV2 costs 3, LV3 costs 5')}"><bdi dir="ltr"><b class="num">${G.pts[pid]}</b>/${G.ptsMax}</bdi></span>` : `<span class="pips" data-tip="${T('ميكا متبقية قبل الخسارة', 'Mechs left before defeat')}">${Array.from({ length: G.K }, (_, i) => `<i class="${i < G.K - P.lost ? '' : 'x0'}"></i>`).join('')}</span>`;
      return `<div class="who ${pid}"><i class="pt" style="background-image:url(${face(pt)})"></i><span class="wn">${e ? esc(oppName(this.o.opp)) : T('أنت', 'You')}</span>${score}<span class="hp4"><b class="num">${m ? h : '–'}</b></span><span class="en4"><span class="num"><b>${m ? m.nrg : 0}</b><u>/${m ? m.maxNrg : 0}</u></span><small>${T('طاقة', 'Energy')}</small></span><span class="hc" data-tip="${T('بطاقات في اليد', 'Cards in hand')}">${ic('cards')}<b class="num">${P.hand.length}</b></span><i class="hb4"><b style="width:${m ? (h / m.maxHull) * 100 : 0}%"></b></i></div>`;
    };
    const mine = G.active === 'p', live = !this.busy && this.mode, c = this.mode === 'combat';
    let acts = '';
    if (c && live) {
      const o = this.opts, u = E.canUlt(G, 'p');
      const b = (a, i, t, why) => `<button class="act a-${a} ${why ? 'dis' : ''}" data-a="${a}" ${why ? `data-why="${esc(W(why))}"` : ''}><span class="ai">${i.map(ic).join('')}</span><span class="at">${t}</span></button>`;
      acts = (G.p.pri && G.p.pri.od ? b('ult', ['star'], T('الضربة القصوى', 'Ultimate'), u) : '') + (o.salvo ? (this.pick && this.pick.ws ? b('salvo', ['close'], T('ألغِ الرشقة', 'Cancel salvo')) : b('salvo', ['bullet', 'bullet'], T('رشقة مزدوجة', 'Dual salvo'))) : o.salvoShort ? b('salvo', ['bullet', 'bullet'], T('رشقة مزدوجة', 'Dual salvo'), 'Not enough NRG for both shots') : '') + b('melee', ['swords'], `${T('التحام', 'Melee')} <em>${o.melee && o.melee.cost != null ? o.melee.cost : 2}${ic('bolt')}</em>`, o.why || (o.melee && o.melee.why));
    }
    if (live && !this.pick && !E.orderWhy(G, 'p')) {
      /* the shutdown for the next turn: always at hand in combat, and in setup once the reactor is half empty */
      const m = G.p.pri, short = m.nrg < E.nextTurn(G, 'p', () => E.leastCost(G, 'p'));
      if (c || m.off || m.nrg <= m.maxNrg / 2) acts += `<button class="act a-off ${m.off ? 'on' : short ? 'call' : ''}" data-a="off" aria-pressed="${!!m.off}" data-tip="${this.offTip()}"><span class="ai">${ic(m.off ? 'check' : 'reboot')}</span><span class="at">${m.off ? T('مأمورة بالإطفاء', 'Shutdown ordered') : T('أطفئ في دوري القادم', 'Shut down next turn')}</span></button>`;
    }
    const must = this.mode === 'main' && !G.p.pri && G.turn <= 2 && G.p.hand.some(E.isMech), ph = PH.find((p) => p[0] === G.phase), sub = `${T('الدور', 'Turn')} <b class="num">${G.turn}</b>${ph ? ` · ${T(ph[1], ph[2])}` : ''}`;
    const go = live ? `<button class="go ${must ? 'dis' : ''} ${c && !(o4(this)) ? 'calm' : ''}" data-a="next" data-why="${T('أنزل ميكا من يدك أولًا', 'Deploy a Mech from your hand first')}"><span>${c ? T('إنهاء الدور', 'End turn') : T('إلى القتال', 'To combat')}</span><small>${sub}</small></button>` : `<button class="go off dis ${mine ? '' : 'en'}"><span>${this.dock ? T('اختر أولًا', 'Choose first') : this.pick && this.pick.kind === 'boardPick' ? T('اختر خانة', 'Pick a bay') : mine ? T('جارٍ التنفيذ', 'Resolving') : T('دور الخصم', 'Enemy turn')}</span><small>${sub}</small></button>`;
    this.q.rail.innerHTML = `${who('e')}${who('p')}<div class="acts">${acts}</div>${go}`;
  }
  shortLine() { const n = this.G.p.pri.nrg; return T(`طاقتك ${n} لا تكفي أي هجوم.`, `Your ${n} NRG does not cover any attack.`); }
  /* a card or weapon that also drains, against a Mech that is charging */
  noDrain(id) { return E.charging(this.G, 'e') && ['PROTO_64_KILL_SWITCH', 'PROTO_47_ENERGY_SIPHON_BURST', 'w_drain_arc'].includes(id) ? ` <span class="toll">${T('خصمك يشحن الآن: لا تُسحب منه طاقة.', 'The enemy is charging now: no energy is drained.')}</span>` : ''; }
  /* what an ordered shutdown gives and what it costs, with the energy it would bring */
  offGain() { const g = E.cloneG(this.G, 'p'); return Math.min(g.p.pri.maxNrg - g.p.pri.nrg, E.rebootDraw(g, 'p')); }
  offTip() { return T(`تنطفئ ميكاك في بداية دورك القادم وتشحن فورًا (+${this.offGain()} طاقة)، ولا تهاجم فيه. خصمك يرى الأمر، ولا رجعة فيه بعد إنهاء الدور.`, `Your Mech goes offline at the start of your next turn and charges at once (+${this.offGain()} NRG), with no attack that turn. Your opponent sees the order, and once the turn has ended it stands.`); }
  ehand() { const n = this.G.e.hand.length; this.q.ehand.innerHTML = this.G.e.hand.map((_, i) => { const k = i - (n - 1) / 2; return back('', `style="--x:${(k * Math.min(4.6, 36 / Math.max(1, n))).toFixed(2)}rem;--r:${(-k * 2.6).toFixed(1)}deg;--y:${(-k * k * 0.12).toFixed(2)}rem"`); }).join(''); }
  hand() {
    const G = this.G, H = G.p.hand, n = H.length, dir = isAr() ? -1 : 1, step = Math.min(12.9, 59 / Math.max(1, n - 1)) * dir;
    this.q.hand.innerHTML = H.map((id, i) => {
      const k = i - (n - 1) / 2, live = this.mode && !this.busy, ok = live && this.handLegal(i);
      return card(id, { cls: `${live ? (ok ? 'ok' : 'no') : ''} ${this.up === i ? 'up' : ''}`, attrs: `tabindex="0" data-h="${i}" style="--x:${(k * step).toFixed(2)}rem;--r:${(k * dir * Math.min(2.6, 13 / n)).toFixed(2)}deg;--y:${(k * k * Math.min(0.34, 5 / (n * n))).toFixed(2)}rem;--z:${n - i}"` }).replace(/<\/div>$/, `<span class="hk num">${(i + 1) % 10}</span></div>`);
    }).join('');
  }
  hint(txt) {
    if (txt !== undefined) this.hintT = txt;
    let h = this.hintT, G = this.G;
    if (!h && this.pick && this.pick.kind === 'boardPick') h = this.pick.hint;
    if (!h && !this.busy) {
      const P0 = this.pick, duo = P0 && P0.ws && P0.ws.length === 2;
      if (P0 && P0.kind === 'salvo') h = P0.ws.length ? T('انقر السلاح الثاني، أو الأول مرة أخرى لتغييره', 'Click the second weapon, or the first again to change it') : T('رشقة مزدوجة: انقر السلاحين اللذين يطلقان معًا', 'Dual salvo: click the two weapons that fire together');
      else if (this.pick && this.pick.kind === 'target') h = this.pick.list.length ? T('اختر صفيحة الخصم التي تستهدفها', 'Choose the enemy plate to hit') : T('لا شيء يحميها: اختر ميكا الخصم', 'Nothing in the way: choose the enemy Mech');
      else if (this.pick) h = T('اختر الخانة المضيئة', 'Choose a glowing slot');
      else if (this.mode === 'main') h = G.p.pri ? T('العب بطاقاتك المضيئة: انقرها أو اسحبها إلى الطاولة', 'Play your glowing cards: click them or drag them onto the table') : T('أنزل ميكا من يدك إلى وسط الطاولة', 'Deploy a Mech from your hand to the centre');
      else if (this.mode === 'combat' && !this.opts.why && this.opts.short) h = this.shortLine() + (G.p.pri.off ? '' : ' ' + T('مُر ميكاك بالإطفاء لتشحن في دورك القادم.', 'Order the shutdown to charge in your next turn.'));
      else if (this.mode === 'combat') h = this.opts.why ? W(this.opts.why) : T('اختر سلاحًا مضيئًا من الطاولة للهجوم', 'Choose a glowing weapon on the table to attack');
      if (duo) h = this.pairLine(P0) + h;
      if (P0 && P0.kind === 'target' && P0.spec.kind === 'w') h += this.noDrain(G.p.pri.W[P0.spec.w].cid);
    }
    this.q.hint.hidden = !h || !!this.dock;
    this.q.hint.innerHTML = h || '';
  }
  /* resting the pointer on a card for a moment opens it large, on the side of the table away from the pointer */
  point(t) {
    const id = t && t.dataset.id;
    if (this.ptEl === t) return;
    this.ptEl = t; clearTimeout(this.ptT);
    if (!id || this.drag || this.menuEl) { this.q.insp.hidden = true; return; }
    const mini = t.matches('.hand .card');
    this.ptT = setTimeout(() => { if (this.ptEl === t && t.isConnected && !this.drag && !this.menuEl) this.inspect(id, t.closest('[data-slot]'), t, mini); }, Math.max(mini ? 420 : 260, (this.quiet || 0) - performance.now()));
  }
  inspect(id, slotEl, t) {
    const c = C(id);
    if (!c || !t) return;
    const i = isAr() ? 0 : 1, H = (h, x) => `<h4>${h}</h4><p>${x}</p>`, r = t.getBoundingClientRect(), R = this.el.getBoundingClientRect(), left = r.left + r.width / 2 - R.left > R.width / 2;
    let b = '';
    if (c.type === 'mech') { const cm = E.CMDS[c.cmd.id]; b = H(`${T('أمر عند التضحية بها', 'Order when sacrificed')}: ${esc(N(c.cmd.id))}`, `${esc(X(c.cmd.id))} <span class="dim">(${K(cm.win)})</span>`) + H(`${T('الضربة القصوى', 'Ultimate')}: ${isAr() ? ULTN[c.ult] : esc(c.ultName)}`, ULT[c.ult][i]); } else if (c.type === 'protocol') b = H(T('إذا وضعتها فخًا', 'If set as a trap'), esc(X(id, 'set')));
    const L = this.live(slotEl, c);
    this.q.insp.className = 'insp ' + (left ? 'l' : 'r'); this.q.insp.hidden = false;
    this.q.insp.innerHTML = `${card(id, { lg: 2.55 })}${L || b ? `<div class="it">${L}${b}</div>` : ''}`;
    this.clear(left, t, r, R);
  }
  /* the preview gives way to the training coach: to the other side of the table, or next to the coach when that would hide the card itself */
  clear(left, t, r, R) {
    const q = this.q.insp, el = $('.coach:not([hidden])', this.el), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    q.style.cssText = '';
    if (!el) return;
    const k = el.getBoundingClientRect();
    if (!hit(q.getBoundingClientRect(), k)) return;
    if (el.classList.contains('wide')) { q.style.top = k.bottom - R.top + 12 + 'px'; return; }
    q.className = 'insp ' + (left ? 'r' : 'l');
    if (t.matches('.hand .card') || !hit(q.getBoundingClientRect(), r)) return;
    q.className = 'insp ' + (left ? 'l' : 'r'); q.style[left ? 'left' : 'right'] = (left ? k.right - R.left : R.right - k.left) + 14 + 'px';
  }
  /* what is different about this copy on the table right now: cost, wear, statuses */
  live(el, c) {
    if (!el || !el.dataset.slot) return '';
    const [pid, t, i] = el.dataset.slot.split(':'), m = this.G[pid].pri, s = m && m[t] && m[t][+i], L = [];
    if (!m) return '';
    if (t === 'W' && s) { const f = E.fireCost(this.G, pid, m, s); L.push([T('كلفة الإطلاق الآن', 'Cost to fire now'), f === c.cost ? `${f}` : `<s>${c.cost}</s> ${f}`], [T('الذخيرة الباقية', 'Rounds left'), `${s.dur}/${s.max}`]); }
    if (t === 'A' && s) L.push([T('صلابة الصفيحة الآن', 'Plate integrity now'), `${s.integ}/${s.max}`]);
    return L.length ? `${L.map(([a, v]) => `<div class="lv"><span>${a}</span><b class="num">${v}</b></div>`).join('')}` : '';
  }
  /* ================= what a hand card can do now ================= */
  handLegal(hi) { return this.cardActions(hi).some((a) => !a.why); }
  cardActions(hi) {
    const G = this.G, P = G.p, m = P.pri, id = P.hand[hi], c = C(id), A = [];
    if (!c) return A;
    if (this.mode === 'main') {
      if (c.type === 'mech') {
        if (!m) { if (!P.lostAny) A.push({ t: T('أنزلها ميكا رئيسية', 'Deploy as your Mech'), sub: this.price(id), ic: 'mech', at: ['M0'], fn: async () => { E.deployPrimary(G, 'p', hi); await this.onFx('deploy', { pid: 'p' }); await E.arrive(this.G, 'p'); } }); return A; }
        const fb = P.hangar.map((b, i) => (!b.cid && !b.sealed ? i : -1)).filter((i) => i >= 0);
        if (!fb.length) A.push({ t: T('أرسلها إلى الهانجر', 'Station in the hangar'), ic: 'mech', at: [], why: T('الهانجر ممتلئ', 'Hangar full') });
        for (const i of fb) {
          const o = i < 2 && P.hangar[1 - i], k = o && o.cid ? (C(o.cid).frame === c.frame ? 'same' : 'mixed') : null;
          A.push({ t: E.isLaunchBay(i) ? T('إلى خانة الإنزال', 'To the Launch Bay') : T('إلى خانة الدعم', 'To the Support Bay'), sub: this.bayDoes(i, id) + (k ? ' · ' + this.pairText(k) : ''), ic: 'mech', at: ['H' + i], fn: async () => { E.station(G, 'p', hi, i); sfx('install'); } });
        }
        A.push({ t: T('الحمها نواة دعم', 'Weld as a Support Core'), sub: `+${Math.min(3, c.sup[0])} ${T('أقصى هيكل (دون علاج)', 'max hull (no heal)')} · +${c.sup[1]} ${T('أقصى طاقة', 'max NRG')} · +${c.sup[2]} ${T('شحن', 'recharge')} · +${c.sup[3]} ${T('ضرر', 'dmg')}`, ic: 'link', at: ['M0'], why: m.cores.length >= 2 ? T('نواتان كحد أقصى', 'Two cores at most') : null, fn: async () => { E.weldCore(G, 'p', hi); sfx('boot'); this.fx2.ring(this.pos('p:M:0'), COL.cmd, 9); this.floatAt('p:M:0', T('نواة دعم', 'Support Core'), 'txt'); } });
        const cm = E.CMDS[c.cmd.id];
        if (cm.win === 'MAIN') A.push(this.cmdAct(hi, c));
      } else {
        const t = { weapon: 'W', armor: 'A', system: 'S', protocol: 'S' }[c.type];
        if (c.type === 'protocol') { const why = E.runRefuse(G, 'p', id); A.push({ t: T('شغّلها الآن', 'Run it now'), sub: esc(X(id, 'run')) + this.noDrain(id), ic: 'play', cost: c.runCost, why: why && W(why), at: ['X'], fn: () => E.runProtocol(G, 'p', { hi }) }); }
        if (!m) return A;
        const mk = (up) => {
          const all = m[t].map((s, i) => ({ i, occ: !!s, r: E.canInstall(G, 'p', id, t, i, up) })), ok = all.filter((x) => x.r.ok), em = ok.filter((x) => !x.occ).sort((a, b) => a.r.cost - b.r.cost || a.i - b.i), rf = ok.filter((x) => x.occ).sort((a, b) => a.r.cost - b.r.cost || a.i - b.i);
          const trap = c.type === 'protocol', nameUp = up ? (trap ? T('ركّبها مكشوفة', 'Install face-up') : c.type === 'system' ? T('ركّبها وشغّلها', 'Install and boot') : T('ركّبها مكشوفة', 'Install face-up')) : trap ? T('ضعها فخًا مقلوبًا', 'Set it as a trap') : T('ركّبها مقلوبة', 'Install face-down');
          const ax = c.type === 'armor' && c.ax, need = E.HIDDEN_ONLY[ax], tell = !ax ? '' : up ? (need ? T('تأثيره لا يعمل وهو مكشوف', 'Its effect does not work face-up') : T('يراه خصمك ويقرأ تأثيره', 'The enemy sees it and can read its effect')) : need ? T('لا يعمل تأثيره إلا هكذا', 'Its effect only works this way') : T('لا يعرف خصمك أي درع هو حتى يضربه', 'The enemy cannot tell which plate it is until they hit it');
          const brSub = t === 'A' && em.length && m.breached[em[0].i] ? T('يشمل +1 طاقة لإصلاح خانة محطمة', 'Includes +1 NRG breached-bay surcharge') : '';
          const subTxt = [tell, brSub].filter(Boolean).join(' · ');
          if (em.length || !rf.length) A.push({ t: nameUp, sub: subTxt, up, ic: up ? 'eye' : 'eyeoff', cost: em.length ? em[0].r.cost : 0, at: em.map((x) => t + x.i), why: em.length ? null : W((all.find((x) => !x.occ) || all[0] || { r: { why: 'No such bay' } }).r.why || 'No such bay'), fn: (at) => E.install(G, 'p', hi, t, at ? +at.slice(1) : em[0].i, up) });
          if (rf.length) A.push({ t: `${nameUp} · ${T('استبدال', 'refit')}`, sub: T('تذهب البطاقة القديمة إلى الخردة', 'The old card goes to scrap'), up, ic: 'swap', cost: Math.min(...rf.map((x) => x.r.cost)), at: rf.map((x) => t + x.i), pick: 1, fn: (at) => E.install(G, 'p', hi, t, +at.slice(1), up) });
        };
        if (c.type === 'armor') { mk(true); mk(false); } else { mk(false); mk(true); }
        if (c.type === 'armor' && m.reboot) { const ok = m.O.map((_, i) => i).filter((i) => E.canInstall(G, 'p', id, 'O', i, true).ok); A.push({ t: T('غشاء فوق خانة سلاح', 'Overlay on a weapon slot'), ic: 'shield', cost: 0, at: ok.map((i) => 'W' + i), why: ok.length ? null : T('لا خانة متاحة', 'No free slot'), fn: (at) => E.install(G, 'p', hi, 'O', at ? +at.slice(1) : ok[0], true) }); }
      }
    } else if (this.mode === 'combat' && c.type === 'mech' && E.CMDS[c.cmd.id].win === 'COMBAT') A.push(this.cmdAct(hi, c));
    return A;
  }
  cmdAct(hi, c) { const why = E.cmdRefuse(this.G, 'p', c.cmd.id, null); return { t: `${T('ضحِّ بها', 'Sacrifice')}: ${esc(N(c.cmd.id))}`, sub: esc(X(c.cmd.id)), ic: 'flag', at: ['X'], why: why && W(why), fn: () => E.issueCommand(this.G, 'p', hi, null) }; }
  menu(list, x) {
    this.closeMenu();
    const el = document.createElement('div');
    el.className = 'menu pan';
    el.innerHTML = list.map((a, i) => `<button class="mi ${a.why ? 'dis' : ''}" data-m="${i}">${ic(a.ic)}<span>${a.t}${a.why ? `<small>${a.why}</small>` : a.sub ? `<small>${a.sub}</small>` : ''}</span>${a.cost ? `<em>${a.cost} ${ic('bolt')}</em>` : ''}</button>`).join('');
    this.el.append(el);
    const R = this.el.getBoundingClientRect(), u = this.fx2.u, w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(u, Math.min(R.width - w - u, x.left + x.width / 2 - w / 2)) + 'px';
    el.style.top = Math.max(u, Math.min(R.height - h - u, x.top - h - u * 0.6)) + 'px';
    this.menuEl = el;
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b) return; e.stopPropagation(); const a = list[+b.dataset.m]; if (a.why) { sfx('deny'); toast(a.why, 'bad'); return; } sfx('click'); this.closeMenu(); this.choose(a); });
  }
  closeMenu() { if (this.menuEl) { this.menuEl.remove(); this.menuEl = null; } if (this.up != null) { this.up = null; $$('.hand .up', this.el).forEach((x) => x.classList.remove('up')); } }
  choose(a) {
    if (a.pick && a.at.length > 1) { this.pick = { kind: 'slot', slots: a.at, fn: a.fn }; this.render(); return; }
    this.act(() => a.fn(a.at && a.at[0] !== 'X' && a.at[0] !== 'M0' ? a.at[0] : undefined));
  }
  cancel() { this.closeMenu(); if (this.pick && !this.pick.mandatory) { this.pick = null; sfx('back'); this.render(); } }
  async act(fn) {
    if (this.busy) return;
    this.pick = null; this.busy = true; this.closeMenu(); this.render();
    try { const r = await fn(); if (r && r.ok === false && r.why) { sfx('deny'); toast(W(r.why), 'bad'); } } catch (e) { console.error(e); }
    this.busy = false; this.hintT = null;
    if (this.mode === 'combat') this.opts = E.attackOptions(this.G, 'p');
    this.render();
    if (this.G.over || !this.G.p.pri && this.mode === 'combat') this.next(1);
    else if (this.mode === 'combat' && this.G.p.attacks > 0 && E.canUlt(this.G, 'p')) this.next(1);
  }
  /* ================= the player's decisions ================= */
  phaseWait(mode) {
    if (mode === 'main') this.saveCheckpoint();
    this.mode = mode; this.busy = false; this.pick = null; this.hintT = null;
    if (mode === 'combat') { this.opts = E.attackOptions(this.G, 'p'); if (this.opts.why && E.canUlt(this.G, 'p')) { this.mode = null; toast(W(this.opts.why)); this.render(); return this.ms(500); } }
    this.render();
    return new Promise((r) => (this.done = r));
  }
  next(force) {
    if (!this.done || (this.busy && !force)) return;
    const r = this.done; this.done = null; this.mode = null; this.pick = null; this.busy = true; this.closeMenu(); this.render(); r();
  }
  openDock(html, wire) {
    return new Promise((res) => {
      const el = document.createElement('div');
      el.className = 'dock pan';
      el.innerHTML = html;
      this.el.append(el); this.dock = el; this.hint(); this.rail();
      const done = (v) => { if (!this.dock) return; el.remove(); this.dock = null; this.dockKey = null; this.hint(); hideTip(); if (!this.dead) this.rail(); res(v); };
      const h = $('[data-min]', el);
      if (h) h.addEventListener('click', () => { sfx('click'); const m = el.classList.toggle('min'), t = m ? T('إظهار', 'Show') : T('إخفاء', 'Hide'); h.innerHTML = `${ic('eye')}<span>${m ? T('عُد إلى الاختيار', 'Back to the choice') : T('انظر إلى اللوحة', 'See the table')}</span>`; h.setAttribute('aria-expanded', !m); hideTip(); });
      wire(el, done);
    });
  }
  /* options panel: [{v,ic,t,tag,sub,k,why,off,cost,id}]. It lies on the middle of the table as glass (see .dock in new.css),
     so the cards under it and the whole hand stay in sight. */
  options(title, sub, L, o = {}) {
    const html = `<div class="dh"><i class="di">${ic(o.ic || 'hex')}</i><h3>${title}</h3><button class="dm" data-min aria-expanded="true">${ic('eye')}<span>${T('انظر إلى اللوحة', 'See the table')}</span></button></div>${sub ? `<div class="sub">${sub}</div>` : ''}<div class="opts ${L.length > 4 || (L.length > 3 && L.some((x) => x.id)) ? 'many' : ''}">${L.map((x, i) => `<button class="opt ${x.id ? 'pic' : ''} ${x.why || x.sub ? '' : 'nd'} ${x.why || x.off ? 'dis' : ''} ${x.on ? 'on' : ''}" data-o="${i}" ${x.id ? `data-id="${x.id}"` : ''} style="--n:${i}${x.k ? `;--k:${x.k}` : ''}"><span class="on4"><b>${x.t}</b>${x.tag ? `<em>${x.tag}</em>` : ''}${x.cost != null ? `<span class="cost"><span class="num">${x.cost}</span> ${ic('bolt')}</span>` : ''}${i < 9 ? `<i class="nk">${i + 1}</i>` : ''}</span><i class="oi" ${x.id ? `style="background-image:url(${art(x.id)});background-position:50% ${pos(x.id)}%"` : ''}>${x.id ? '' : ic(x.ic || 'hex')}</i><span class="ot">${x.why || x.sub || ''}</span><span class="oc"><span>${x.why || x.off ? T('غير متاح', 'Not available') : T('اختر', 'Choose')}</span></span></button>`).join('')}</div>${o.foot || ''}<div class="dn" role="status">${T('اختر من هنا أولًا لتكمل اللعب', 'Choose here first, then play on')}</div>`;
    return this.openDock(html, (el, done) => {
      if (o.tone) el.classList.add('t-' + o.tone);
      const go = (i) => { const x = L[i]; if (!x) return; if (x.why || x.off) { sfx('deny'); return; } sfx('click'); done(x.v); };
      el.addEventListener('click', (e) => { const b = e.target.closest('[data-o]'); if (b) go(+b.dataset.o); });
      this.dockKey = (e) => {
        if (/^[1-9]$/.test(e.key)) { go(+e.key - 1); return true; }
        const a = document.activeElement, f = el.contains(a) && a.matches(':focus-visible') ? a : null, B = $$('[data-o]', el);
        if (/^Arrow/.test(e.key) && !el.classList.contains('min')) { const n = B.length, i = B.indexOf(f), d = e.key === 'ArrowDown' || e.key === (isAr() ? 'ArrowLeft' : 'ArrowRight') ? 1 : -1; B[i < 0 ? (d > 0 ? 0 : n - 1) : (i + d + n) % n].focus(); return true; }
        if (f && (e.key === ' ' || (e.key === 'Enter' && f.tagName === 'BUTTON'))) { f.click(); return true; }
        if ((e.key === ' ' || e.key === 'Enter') && o.def != null) { go(o.def); return true; }
        return false;
      };
      o.wire && o.wire(el, done);
    });
  }
  /* pressed elsewhere while a choice is open: the window comes back if it was put aside, shakes and says that it comes first */
  nudge() {
    const el = this.dock, m = $('[data-min]', el); if (!m) return;
    if (el.classList.contains('min')) m.click();
    el.classList.remove('nud'); void el.offsetWidth; el.classList.add('nud'); sfx('deny');
  }
  async decide(k, d) {
    await this.holdShot(); if (!this.volley) await this.flush();
    this.render();
    const G = this.G, P = G.p, m = P.pri;
    switch (k) {
      case 'toss': return this.tossScene(oppName(this.o.opp), this.o.opp);
      case 'redraw': return this.options(T('لا ميكا في يدك', 'No Mech in your hand'), T('تُكشف اليد وتُسحب ست بطاقات جديدة', 'The hand is revealed and six new cards are drawn'), [{ v: true, ic: 'cards', t: T('اسحب يدًا جديدة', 'Draw a new hand'), k: COL.cmd }], { def: 0 });
      case 'confirmHand': this.hint(T('يدك جاهزة', 'Your hand is ready')); await this.ms(700); this.hint(null); return true;
      case 'launch': return this.options(d.bays.length > 1 ? T('أي ميكا تنطلق من الهانجر؟', 'Which reserve launches?') : T('إطلاق الميكا الاحتياطية من الهانجر', 'Launch reserve from the hangar'), T('دُمّرت ميكاك الرئيسية، وتنطلق الاحتياطية لتحلّ محلها', 'Your Primary fell; this reserve launches to replace it'), d.bays.map((i) => ({ v: i, id: P.hangar[i].cid, t: esc(N(P.hangar[i].cid)), sub: [this.statLine(P.hangar[i].cid), this.price(P.hangar[i].cid), E.isLaunchBay(i) ? T(`خانة الإنزال: حاجز ${E.BAY_N.launchBar} و+${E.BAY_N.launchNrg} طاقة`, `Launch Bay: ${E.BAY_N.launchBar}-point barrier, +${E.BAY_N.launchNrg} energy`) : ''].filter(Boolean).join(' · ') })), { ic: 'mech', def: 0 });
      case 'replaceHand': return this.options(d.indices.length > 1 ? T('اختر الميكا البديلة من يدك', 'Choose a replacement Mech from your hand') : T('إنزال الميكا البديلة من يدك', 'Deploy replacement Mech from your hand'), T('دُمّرت ميكاك الرئيسية والهانجر فارغ، فتدخل ميكا من يدك بدلًا منها', 'Your Primary fell and the hangar is empty; a Mech from your hand deploys next'), d.indices.map((i) => ({ v: i, id: P.hand[i], t: esc(N(P.hand[i])), sub: [this.statLine(P.hand[i]), this.price(P.hand[i])].filter(Boolean).join(' · ') })), { ic: 'mech', def: 0 });
      case 'rebootHold': return this.options(`${T('المفاعل', 'Reactor')} ${d.nrg}/${d.max}`, T('العودة الآن تعيد الأسلحة، والبقاء يواصل الشحن', 'Coming back restores the weapons, staying offline keeps charging'), [{ v: false, ic: 'play', t: T('عُد الآن', 'Come back online'), sub: d.nrg < E.leastCost(G, 'p') ? T('لكن طاقتك لا تكفي أي هجوم بعد', 'But your energy covers no attack yet') : T('الأسلحة جاهزة هذا الدور', 'Weapons ready this turn'), k: COL.S }, { v: true, ic: 'reboot', t: T('واصل الشحن', 'Keep charging'), sub: T('لا هجوم هذا الدور', 'No attack this turn'), k: COL.cmd }], { ic: 'reboot' });
      /* asked as the turn ends. No window unless the energy left covers no attack next turn; the button has said the rest */
      case 'shutdown': {
        if (m.off) return true;
        if (m.nrg >= E.nextTurn(G, 'p', () => E.leastCost(G, 'p'))) return false;
        return this.options(T(`طاقتك ${m.nrg} لا تكفي أي هجوم`, `${m.nrg} NRG covers no attack`), T('قرارك لدورك القادم، ويراه خصمك', 'Your decision for your next turn. Your opponent sees it'), [{ v: true, ic: 'reboot', t: T('أطفئ في دوري القادم', 'Shut down next turn'), sub: T(`تشحن فورًا (+${this.offGain()} طاقة)، ولا تهاجم فيه`, `Charges at once (+${this.offGain()} NRG), no attack that turn`), k: COL.S }, { v: false, ic: 'play', t: T('أبقها تعمل', 'Keep it running'), sub: T('لا تشحن، ولا تهاجم ما لم تزد طاقتها', 'No charge, and no attack unless its energy rises'), k: COL.cmd }], { ic: 'bolt', def: 0 });
      }
      case 'stance': {
        const Z = E.STANCE_N, V = await E.stanceView(G, 'p'), sound = E.soundHull(m), dl = E.dangerLine(m), mend = E.stanceMend(m), fix = E.mendOf(m), g0 = Z.guard[m.tier - 1], safe = E.safeSectors(G, 'e', 'p', null, 0, 'evasive'), noFist = !E.canMelee({ ...m, stance: 'aegis' }, P), op = Z.open[m.tier - 1];
        const law = {
          assault: [sound ? T(`كل طلقة لك أقوى بـ${m.tier + Z.fit}. وإن نزل هيكلك إلى ${dl} أو أقل، فبـ${m.tier} فقط.`, `Each of your shots hits ${m.tier + Z.fit} harder. With your hull at ${dl} or less, only ${m.tier}.`) : T(`كل طلقة لك أقوى بـ${m.tier}. وحين يزيد هيكلك على ${dl}، فبـ${m.tier + Z.fit}.`, `Each of your shots hits ${m.tier} harder. With your hull above ${dl}, ${m.tier + Z.fit}.`), m.frame === 'tank' ? T('ولأن ميكاك ثقيلة، تزيد 1 لغير أسلحة الطاقة.', 'Heavy frame: 1 more, energy weapons excepted.') : '', T(`كل إطلاق يكلف ${Z.cost} طاقة زيادة.`, `Each firing costs ${Z.cost} more energy.`), T(`أول طلقة من كل هجوم عليك أقوى بـ${op}.`, `The first shot of each attack on you hits ${op} harder.`)],
          aegis: [T(`يُخصم ${sound ? g0 : g0 + Z.firm} من كل هجوم عليك، مرة واحدة مهما تعددت طلقاته، وتمر من كل طلقة 1 على الأقل.`, `${sound ? g0 : g0 + Z.firm} is taken off each attack on you, once however many shots it has. At least 1 of each shot gets through.`), sound ? T(`إن نزل هيكلك إلى ${dl} أو أقل: يُخصم ${g0 + Z.firm}، ويُصلح ${fix} آخر كل دور لك.`, `With your hull at ${dl} or less: ${g0 + Z.firm} is taken off, and ${fix} is repaired at the end of each of your turns.`) : T(`يُصلح ${fix} آخر كل دور لك، حتى ${dl} لا أكثر.`, `${fix} is repaired at the end of each of your turns, up to ${dl}.`), T(`كل طلقة لك أضعف بـ${Z.weak}${noFist ? '، ولا التحام' : ''}.`, `Each of your shots hits ${Z.weak} softer${noFist ? ', and no melee' : ''}.`)],
          evasive: [T('مع كل هجوم عليك يدور رادار من 6 قطاعات. إن توقف عند قطاع آمن أخطأك الهجوم كله.', 'With each attack on you a radar of 6 sectors turns. If it stops on a safe one, the whole attack misses.'), T(`القطاعات الآمنة لك الآن: ${safe}. الأصل ${Z.safe} لهيكل فوق ${dl} بلا دروع، وإلا ${Z.safeLow}.`, `Safe sectors for you now: ${safe}. The rule is ${Z.safe} with a hull above ${dl} and no plates, otherwise ${Z.safeLow}.`), T(`شحن المفاعل أقل بـ${Z.slow}.`, `Your reactor recharges ${Z.slow} less.`)],
        };
        const D = {
          assault: { gain: T('ضربتك أقوى', 'you hit harder'), cost: V.hit.assault.why === 'poor' ? T('طاقتك لا تكفي', 'too little energy') : T('تتأذى أكثر', 'you take more') },
          aegis: { gain: mend ? T('تصلح نفسها', 'repairs itself') : T('تتأذى أقل', 'you take less'), cost: V.hit.aegis.why === 'fist' ? T('بلا التحام', 'no melee') : T('ضربتك أضعف', 'you hit softer') },
          evasive: { gain: T('قد لا تُصاب', 'hits may miss'), cost: T('شحنك أقل', 'less recharge') },
        };
        for (const v in D) { D[v].law = law[v].filter(Boolean); if (v === 'evasive' && E.stand(m, 'siege')) D[v].off = T('درع الحصار يمنعها', 'Siege plating forbids it'); }
        const s = await this.stancePick(m, D, V.best[0]);
        return { stance: s };
      }
      case 'response': {
        const x = d.ctx, inc = await E.simIncoming(G, x), rs = E.safeSectors(G, x.att, x.def, x.tgt, x.ghost50), tg = x.tgt ? E.getAbs(m, x.tgt) : null, L = [];
        if (!d.usedCmd) d.opts.cmds.forEach((c) => L.push({ v: { cmd: c.hi }, id: P.hand[c.hi], t: esc(N(c.cmd.id)), tag: T('تضحية', 'Sacrifice'), sub: `${T('تضحي بـ', 'Sacrifices ')}<b>${esc(N(P.hand[c.hi]))}</b> · ${esc(X(c.cmd.id))}`, why: c.why && W(c.why), k: COL.cmd }));
        d.opts.mods.forEach((c) => L.push({ v: { mod: { src: c.src, i: c.i, hi: c.hi } }, id: c.cid, t: esc(N(c.cid)), sub: esc(X(c.cid)), cost: c.cost, why: c.why && W(c.why), k: COL.S }));
        const r = await this.options(`${T('الخصم يهاجم بـ', 'Enemy attack')}: ${esc(N(x.wc.id))}`, `${T('الضرر المتوقع', 'Expected damage')} <b class="num" style="color:#ff9a7a">${inc.total}</b> ${x.pierce ? T('يخترق إلى الهيكل', 'piercing to the hull') : tg ? `${T('على', 'into')} ${esc(N(tg.cid))} (${tg.integ})${inc.hull ? T(`، يصل منه ${inc.hull} إلى الهيكل`, `, ${inc.hull} of it reaching the hull`) : ''}` : T('على الهيكل مباشرة', 'straight to the hull')}${inc.gamble ? T('، أو لا شيء، فالخصم يغامر بالشحن الزائد', ', or nothing: the enemy gambles on an overcharge') : ''}${rs ? ` · ${T('رادارك', 'your radar')}: ${rs} ${T('من 6 آمنة', 'of 6 safe')}` : ''}`, [...L, { v: { pass: 1 }, ic: 'close', t: T('لا رد', 'No response') }], { ic: 'alert', def: L.length, tone: 'red' });
        return r;
      }
      case 'protocols': {
        const TR = { ON_ATTACK_DECLARED: T('الخصم أعلن هجومًا', 'The enemy declared an attack'), ON_OPPONENT_STANDBY: T('بدأ دور الخصم', 'The enemy turn begins'), ON_ENTER_REBOOT: T('مفاعلك يدخل إعادة التشغيل', 'Your reactor is about to reboot') };
        const v = await this.options(T('هل تفعّل فخًا؟', 'Spring a trap?'), TR[d.trig] || '', [...d.list.map((x) => ({ v: [x], id: x.cid, t: esc(N(x.cid)), sub: esc(X(x.cid, 'set')), k: COL.proto })), ...(d.list.length > 1 ? [{ v: d.list.slice(), ic: 'hex', t: T('فعّلها كلها', 'Spring them all'), k: COL.proto }] : []), { v: [], ic: 'close', t: T('ليس الآن', 'Not now') }], { ic: 'hex', tone: 'vio', def: d.list.length + (d.list.length > 1 ? 1 : 0) });
        return v;
      }
      case 'tutor': case 'supply': {
        const src = k === 'tutor' ? d.list : d.top, ok = k === 'tutor' ? d.list : d.ok;
        return this.options(k === 'tutor' ? T('اختر سلاحًا من مجموعتك', 'Choose a weapon from your deck') : T('اختر بطاقة من أعلى المجموعة', 'Choose a card from the top of the deck'), '', src.map((id) => ({ v: id, id, t: esc(N(id)), sub: this.brief(id), cost: C(id).type === 'protocol' ? C(id).runCost : C(id).type === 'armor' ? C(id).plus || null : C(id).cost, off: !ok.includes(id), k: COL[{ weapon: 'W', armor: 'A', system: 'S', protocol: 'proto' }[C(id).type]] || COL.cmd })), { ic: 'cards' });
      }
      case 'pickBay': {
        const txt = d.kind === 'jam' ? T('انقر خانة النظام التي تشوّشها على ميكا الخصم', 'Click the enemy system bay to jam') : T('إصابة بالالتحام! انقر خانة السلاح أو النظام التي تشلّها', 'Melee hit! Click the enemy weapon or system bay to stun');
        return this.boardPick(d.target, d.list, txt, 'aim');
      }
      case 'retarget': {
        const txt = d.kind === 'photon' ? T('مرآة الفوتون: انقر صفيحة الخصم التي تعكس عليها الهجوم', 'Photon Mirror: click the enemy plate to reflect the attack onto') : T('توجيه الدفاع: انقر الصفيحة التي تستقبل الضربة', 'Redirect hit: click your plate that will take the blow');
        return this.boardPick(d.target, d.list, txt, d.kind === 'photon' ? 'aim' : 'legal');
      }
      case 'pickHandCard':
        return this.options(T('اختطاف الإشارة', 'Signal Hijack'), T('اختر بطاقة مقلوبة من يد الخصم ليرميها', 'Choose a hidden card in the enemy hand to scrap'), Array.from({ length: d.count }, (_, i) => ({ v: i, ic: 'cards', t: `${T('بطاقة', 'Card')} #${i + 1}`, sub: T('مقلوبة في يد الخصم', 'Face-down in enemy hand'), k: COL.proto })), { ic: 'hex', tone: 'vio', def: 0 });
    }
    return null;
  }
  boardPick(pid, list, hint, tone = 'aim') {
    return new Promise((res) => {
      this.lunge(null); this.closeMenu();
      this.pick = { kind: 'boardPick', pid, list, hint, tone, mandatory: true, fn: (t, i) => { const picked = list.find((q) => q.i === i && (q.t === t || (q.t === 'O' && t === 'W'))) || list[0]; this.pick = null; this.hintT = null; this.render(); res(picked); } };
      this.render();
    });
  }
  /* a card in one or two lines, for a list */
  brief(id) {
    const c = C(id), n = (v, ar, en) => `${T(ar, en)} <b class="num">${v}</b>`, x = X(id);
    const f = c.type === 'weapon' ? `${n(c.shots > 1 ? `${c.dmg}×${c.shots}` : c.dmg, 'ضرر', 'Damage')} · ${n(c.dur, 'ذخيرة', 'Rounds')}` : c.type === 'armor' ? n(c.abs, 'امتصاص', 'Absorb') : c.type === 'mech' ? this.statLine(id) : '';
    return [f, x ? esc(x) : ''].filter(Boolean).join('<br>');
  }
  /* what a Mech costs to field in the points mode, and what the player has left */
  price(id) { const G = this.G; if (!G.pts) return ''; const n = E.mechPts(id), s = E.pointCut(G, 'p', id); return s ? T(`كلفتها ${n} نقاط ورصيدك ${G.pts.p}، فتنزل أضعف`, `Costs ${n} points and you have ${G.pts.p}, so it comes down weaker`) : T(`تصرف ${n === 2 ? 'نقطتين' : n + ' نقاط'} من ${G.pts.p}`, `Costs ${n} of your ${G.pts.p} points`); }
  statLine(id) { const c = C(id); return `${ic('heart')} ${c.hull} · ${ic('bolt')} ${c.nrg}`; }
  /* ================= clicks, drag, keys ================= */
  handlers() {
    const G = () => this.G;
    return {
      peek: () => { if (!this.pick) this.closeMenu(); }, nope: (a, b) => {},
      bpick: (a) => { const [t, i] = a.split(':'), P = this.pick; if (P && P.kind === 'boardPick') P.fn(t, +i); },
      menu: () => this.pause(), rules: async () => (await import('./meta.js')).openManual(), full: () => toggleFull(), log: () => this.toggleLog(),
      speed: () => { this.speed = this.speed >= 3 ? 1 : this.speed + (this.speed < 2 ? 0.5 : 1); SET.speed = this.speed; this.fx2.speed = this.speed; this.tools(); },
      next: () => this.next(),
      scrap: (p) => { const L = G()[p].grave.slice().reverse(); dialog(`<h2>${T('الخردة', 'Scrap')} · ${L.length}</h2><div class="grid scroll" style="width:90rem;max-height:46rem">${L.map((id) => card(id)).join('') || T('فارغة', 'Empty')}</div><button class="x" data-v="">${ic('close')}</button>`); },
      slot: (a) => { const P = this.pick, at = a.replace(':', ''); if (P) this.act(() => P.fn(at)); },
      weapon: (i) => this.arm({ kind: 'w', w: +i }), melee: () => this.arm({ kind: 'melee' }),
      salvo: () => {
        if (this.pick && this.pick.ws) return this.cancel();
        /* the same weapons the rules count for a salvo: LV3 only under the emergency salvo order */
        const L = this.opts.weapons.filter((w) => !w.why && (C(w.cid).tier <= 2 || E.aura(this.G.p, 'esalvo'))).map((w) => w.i);
        this.duo(L.length > 2 ? [] : L, L);
      },
      duo: (a) => { const i = +a, { ws, can } = this.pick; this.duo(ws.includes(i) ? ws.filter((x) => x !== i) : [...ws.slice(0, 1), i], can); },
      nosalvo: (a, b) => { sfx('deny'); toast(b.dataset.tip || '', 'bad'); },
      off: () => { const m = G().p.pri, r = E.orderShutdown(G(), 'p', !m.off); if (!r.ok) { sfx('deny'); return toast(W(r.why), 'bad'); } sfx(m.off ? 'down' : 'back');  this.render(); },
      ult: async () => { const u = C(G().p.pri.cid), warn = u.ult === 'Systems Overload' && (!G().e.pri || !E.plates(G().e.pri).length) ? `<br><b style="color:var(--or)">${T('تنبيه: لا توجد دروع لدى الخصم الآن — سيكشف البطاقات المقلوبة فقط.', 'Warning: the enemy has no armor plates right now — it will only reveal hidden cards.')}</b>` : ''; if (await ask(T('الضربة القصوى', 'Ultimate'), `<b>${isAr() ? ULTN[u.ult] : u.ultName}</b><br>${ULT[u.ult][isAr() ? 0 : 1]} ${T('تُستعمل مرة واحدة.', 'It can be used once.')}${warn}`, T('أطلقها', 'Unleash it'))) this.act(() => E.ultimate(G(), 'p')); },
      aim: (a) => { const [t, i] = a.split(':'), P = this.pick; if (P) this.fire(P.spec, t === 'M' ? null : { t, i: +i }); },
      mech: (a, b) => { const m = G().p.pri, L = [...m.cores.map((c, ci) => ({ t: `${T('افصل النواة', 'Cut loose')}: ${esc(N(c.cid))}`, sub: T('تذهب إلى الخردة', 'It goes to scrap'), ic: 'link', fn: () => E.scrapCore(G(), 'p', ci) }))]; this.menu(L, b.getBoundingClientRect()); },
      own: (a, b) => { const [t, i] = a.split(':'), m = G().p.pri; if (t === 'S') { const id = m.S[+i].cid, why = E.runRefuse(G(), 'p', id); this.menu([{ t: T('شغّلها الآن', 'Run it now'), sub: esc(X(id, 'run')) + this.noDrain(id), ic: 'play', cost: C(id).runCost, why: why && W(why), fn: () => E.runProtocol(G(), 'p', { i: +i }) }], b.getBoundingClientRect()); } else { const x = E.armAct(G(), 'p', +i); this.menu([{ t: x.label === 'JETTISON' ? T('اقذف الصفيحة', 'Jettison') : T('أصلح الأسلحة', 'Mend weapons'), ic: 'shield', why: x.why && W(x.why), fn: () => E.runArmAct(G(), 'p', +i) }], b.getBoundingClientRect()); } },
    };
  }
  /* the pair of a dual salvo, in firing order. can: the weapons that may join; with only two there is nothing to choose */
  duo(ws, can) {
    const f = document.activeElement, key = f && this.el.contains(f) && f.matches(':focus-visible');
    if (ws.length === 2) { const w = this.pairWay(ws[0], ws[1]); if (!w) { sfx('deny'); toast(W('Not enough NRG for both shots'), 'bad'); return; } ws = w; }
    if (ws.length === 2) this.arm({ kind: 'salvo', a: { w: ws[0] }, b: { w: ws[1] } }, { ws, can });
    else { this.closeMenu(); this.pick = { kind: 'salvo', ws, can }; this.render(); }
    /* the table is drawn again, so the keyboard is put back on it */
    if (key) { const t = ws.length === 2 ? $('.slot.aim', this.el) : this.slotEl('p:W:' + can.find((i) => !ws.includes(i))); t && t.focus(); }
  }
  /* the order in which the reactor can pay for both, the player's own first; null when it cannot */
  pairWay(a, b) { return E.pairOk(this.G, 'p', a, b) ? [a, b] : E.pairOk(this.G, 'p', b, a) ? [b, a] : null; }
  /* what the pair costs, the second shot counted after the first */
  pairCost(ws) { const [a, b] = E.pairCosts(this.G, 'p', ws[0], ws[1]); return a + b; }
  pairLine(P) {
    return `<b class="num">1</b> + <b class="num">2</b>: ${T('الكلفة', 'cost')} <b class="num">${this.pairCost(P.ws)}</b> ${T('من', 'of')} <span class="num">${this.G.p.pri.nrg}</span> ${ic('bolt')} · `;
  }
  /* weapon chosen → light up what it can hit */
  arm(spec, more) {
    this.closeMenu();
    if (this.pick && this.pick.w === spec.w && spec.kind === 'w') return this.cancel();
    const em = this.G.e.pri, pierce = spec.kind === 'w' && C(this.G.p.pri.W[spec.w].cid).pierce;
    this.pick = { kind: 'target', spec, w: spec.kind === 'w' ? spec.w : undefined, list: pierce ? [] : E.aimable(em), ...more };
    this.render();
    this.forecast();
  }
  async forecast() {
    const P = this.pick; if (!P) return;
    for (const tg of P.list.length ? P.list : [null]) {
      const sp = P.spec.kind === 'salvo' ? { kind: 'salvo', a: { ...P.spec.a, tgt: tg }, b: { ...P.spec.b, tgt: tg } } : { ...P.spec, tgt: tg }, r = await E.simAttack(this.G, 'p', sp).catch(() => null);
      if (this.pick !== P || !r) return;
      const el = this.slotEl(tg ? `e:${tg.t === 'O' ? 'W' : 'A'}:${tg.i}` : 'e:M:0');
      const sf = E.safeSectors(this.G, 'p', 'e', tg, 0);
      const unk = tg && !E.canSee(this.G, 'p', 'e', E.getAbs(this.G.e.pri, tg));
      if (el) el.insertAdjacentHTML('beforeend', unk ? `<span class="fc unk num" data-tip="${T('صفيحة مخفية: الأثر الفعلي يظهر عند كشفها', 'Hidden plate: true effect reveals on impact')}">${sf ? `<em class="fcr">${T(`رادار ${sf}/6`, `radar ${sf}/6`)}</em>` : ''}${T('؟', '?')}${r.plate + r.hull ? ' ~' + (r.plate + r.hull) : ''}</span>` : `<span class="fc num">${sf ? `<em class="fcr">${T(`رادار ${sf}/6`, `radar ${sf}/6`)}</em>` : ''}${r.kill ? T('تدمير', 'KILL') : `${r.plate ? ic('shield') + '−' + r.plate : ''} ${r.hull ? ic('heart') + '−' + r.hull : ''}${!r.plate && !r.hull ? '0' : ''}`}</span>`);
    }
  }
  async fire(spec, tgt) {
    const G = this.G, s = spec.kind === 'salvo' ? { kind: 'salvo', a: { ...spec.a, tgt }, b: { ...spec.b, tgt } } : { ...spec, tgt }, m = G.p.pri;
    if (spec.kind === 'w') {
      const w = m.W[spec.w], c = C(w.cid);
      if (w.dur === 1) { const g = await this.options(T('آخر طلقة في هذا السلاح', 'The last round in this weapon'), '', [{ v: 0, ic: 'target', t: T('إطلاق عادي', 'Fire normally'), k: COL.S }, { v: 1, ic: 'burst', t: T('مغامرة الشحن الزائد', 'Overcharge gamble'), sub: T('50%: ضرر مضاعف، أو ارتداد نقطتين عليك', '50%: double damage, or 2 back into your hull'), k: COL.W }], { ic: 'bullet', def: 0 }); s.gamble = !!g; }
      const spare = m.nrg - E.fireCost(G, 'p', m, w);
      if (c.fx === 'coil' && spare > 0) s.extra = await this.options(T('اشحن الملف قبل الإطلاق', 'Charge the coil before firing'), '', [0, 1, 2].filter((n) => n <= spare).map((n) => ({ v: n, ic: 'bolt', t: `+${n}`, sub: T(`طاقة إضافية ${n}`, `${n} extra NRG`), k: COL.eng })), { def: 0 });
    }
    this.act(() => E.attack(G, 'p', s));
  }
  dragStart(e) {
    if (e.button) return;
    const c = e.target.closest('.hand .card');
    if (!c) { if (!e.target.closest('.menu,.dock')) this.closeMenu(); return; }
    const hi = +c.dataset.h, x0 = e.clientX, y0 = e.clientY; let g = null, over = null;
    const live = this.mode && !this.busy, A = live ? this.cardActions(hi) : [], ok = A.filter((a) => !a.why);
    const mv = (v) => {
      if (!g) { if (Math.hypot(v.clientX - x0, v.clientY - y0) < 9 || !ok.length) return; this.closeMenu(); this.drag = 1; g = c.cloneNode(true); g.className = c.className.replace(/\bup\b/, '') + ' dragc'; g.style.cssText = ''; this.el.append(g); c.classList.add('ghosted'); sfx('lift'); this.pick = { kind: 'slot', slots: [...new Set(ok.flatMap((a) => a.at))], fn: () => {} }; this.half('p'); this.point(null); if (ok.some((a) => a.at[0] === 'X')) this.q.xz.classList.add('legal'); }
      this.trail(g, v, c);
      const el = document.elementFromPoint(v.clientX, v.clientY), t = el && (el.closest('.legal')); if (t !== over) { over && over.classList.remove('over'); t && t.classList.add('over'); if (t) sfx('hover'); over = t; }
    };
    const up = () => {
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up);
      if (!g) { if (live) this.clickHand(hi, c); return; }
      g.remove(); this.q.xz.classList.remove('legal'); setTimeout(() => (this.drag = 0)); this.pick = null;
      const at = over && (over === this.q.xz ? 'X' : over.dataset.slot.slice(2).replace(':', ''));
      if (!at) { sfx('back'); this.render(); return; }
      const L = ok.filter((a) => a.at.includes(at));
      this.render();
      if (L.length === 1) this.act(() => L[0].fn(at === 'X' || at === 'M0' ? undefined : at)); else this.menu(L.map((a) => ({ ...a, pick: 0, at: [at] })), (at === 'X' ? this.q.xz : this.slotEl('p:' + at[0] + ':' + at.slice(1))).getBoundingClientRect());
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  }
  clickHand(hi, c) {
    if (this.up === hi) return this.closeMenu();
    this.closeMenu();
    if (this.pick) { this.pick = null; this.render(); c = $(`.hand [data-h="${hi}"]`, this.el); }
    const A = this.cardActions(hi);
    sfx('lift');
    if (!A.length) { toast(this.mode === 'combat' ? T('هذه البطاقة تُلعب في طور الإعداد', 'This card is played in the Main phase') : T('لا يمكن لعبها الآن', 'It cannot be played now'), 'bad'); return; }
    this.point(null); this.up = hi; c.classList.add('up');
    const r = c.getBoundingClientRect(), u = this.fx2.u;
    this.menu(A, { left: r.left - this.el.getBoundingClientRect().left, width: r.width, top: this.el.clientHeight - 25.6 * u });
    this.up = hi; c.classList.add('up');
  }
  onKey(e) {
    if (this.rdSkip && (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape')) { this.rdSkip(); return true; }
    if (this.dock && this.dockKey && this.dockKey(e)) return true;
    if (e.key === 'Escape') { if (this.menuEl || (this.pick && !this.pick.mandatory)) this.cancel(); else if (!this.pick) this.pause(); return true; }
    if (e.key === ' ' && !this.dock) { const m = this.mode === 'main' && !this.G.p.pri && this.G.turn <= 2 && this.G.p.hand.some(E.isMech); if (!m && this.mode) { sfx('click'); this.next(); } return true; }
    if (/^[lL]$/.test(e.key) || e.key === 'م') { this.toggleLog(); return true; }
    if (/^[hH?]$/.test(e.key)) { import('./meta.js').then((m) => m.openManual()); return true; }
    if (/^\d$/.test(e.key) && this.mode && !this.busy) { const i = (+e.key + 9) % 10, c = $(`.hand [data-h="${i}"]`, this.el); if (c) { this.inspect(c.dataset.id); this.clickHand(i, c); } return true; }
    if (e.key === 'Enter' && document.activeElement && document.activeElement.dataset.h && this.mode && !this.busy) { this.clickHand(+document.activeElement.dataset.h, document.activeElement); return true; }
    return false;
  }
  async pause() { if (this.o.onPause) this.o.onPause(this); }
  toggleLog() {
    this.logOn = !this.logOn; this.tools();
    if (!this.logOn) { this.logEl && this.logEl.remove(); this.logEl = null; return; }
    this.logEl = document.createElement('div'); this.logEl.className = 'logp pan'; this.logEl.innerHTML = `<h3>${T('سجل المباراة', 'Match log')}</h3><div class="scroll">${this.log.map((l) => this.logRow(l)).join('')}</div>`; this.el.append(this.logEl);
    const s = $('.scroll', this.logEl); s.scrollTop = s.scrollHeight;
  }
  logRow(l) { return `<div class="lg ${l.k === 'turn' ? 'turn' : l.pid || ''} ${l.k === 'good' || l.k === 'bad' ? l.k : ''}">${esc(trLog(l.msg, this.o.opp))}</div>`; }
  onLog(l) {
    this.log.push(l);
    if (this.pending()) (this.late ||= []).push(l); else this.tell(l);
  }
  tell(l) {
    if (this.logEl) { const s = $('.scroll', this.logEl); s.insertAdjacentHTML('beforeend', this.logRow(l)); s.scrollTop = s.scrollHeight; }
    if (this.busy !== false) { const h = trLog(l.msg, this.o.opp); if (!isAr() || h !== l.msg) this.hint(esc(h)); }
  }
  /* ================= table effects ================= */
  slotEl(k) { return this.el.querySelector(`[data-slot="${k}"]`); }
  pos(k) { const el = typeof k === 'string' ? this.slotEl(k) || this.el.querySelector(`[data-pile="${k}"]`) : k; if (!el) return { x: innerWidth / 2, y: innerHeight / 2 }; const r = el.getBoundingClientRect(), R = this.el.getBoundingClientRect(); return { x: r.left - R.left + r.width / 2, y: r.top - R.top + r.height / 2 }; }
}
Object.assign(Battle.prototype, SHOW, STA, TOSS);
