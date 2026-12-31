/* Start-up, screen router and match flow of the phone version. */
import { LOGO2 } from './ui/logo.js';
import { initEngine } from './engine/index.js';
import { campInit } from './meta/campaign.js';
import { $, S, SET, T, applySettings, ask, clearMatchSnap, cloudSave, initTips, keyStack, loadMatchSnap, loadSave, longPress, save, saveNow, setAR, settle0, dialogs, sfx } from './ui/core.js';
import { Battle } from './ui/battle.js';
import { openDetail, art, scene } from './ui/card.js';
import { screens } from './ui/screens.js';
import * as E from './engine/index.js';
const app = $('#app'), root = document.documentElement;
let cur = null, inMatch = 0;
const LOAD = '<div class="load"><div><div class="logo">' + LOGO2 + '</div><span class="bar amb"><b id="ld" style="width:4%"></b></span></div></div>';
const drop = () => { if (cur && cur.leave) cur.leave(); if (cur && cur.key) { const i = keyStack.indexOf(cur.key); if (i >= 0) keyStack.splice(i, 1); } cur = null; };
export async function go(name, arg) {
  drop(); root.classList.remove('in-bt');
  const el = document.createElement('div');
  el.className = 'scr s-' + name;
  app.replaceChildren(el);
  cur = { name };
  if (name !== 'title') if (window.top === window && !window.desktop && !window.MechaApp) history.pushState({ mc: 1 }, '');
  Object.assign(cur, (await screens[name](el, arg, go)) || {});
  if (cur.key) keyStack.push(cur.key);
}
const img = (src) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = src; });
/* pictures of both decks first (small ones, about a megabyte), then the large paintings of the mechs while play goes on */
async function pictures(o) {
  const ids = o.resumeSnap ? [...new Set([...o.resumeSnap.p.deck, ...o.resumeSnap.p.hand, ...o.resumeSnap.e.deck, ...o.resumeSnap.e.hand])] : [...new Set([...o.pDeck, ...o.eDeck])], small = ids.map(art); let n = 0;
  const ld = () => { const l = $('#ld'); if (l) l.style.width = 4 + (n / small.length) * 96 + '%'; };
  await Promise.race([Promise.all(small.map((s) => img(s).then(() => { n++; ld(); }))), new Promise((r) => setTimeout(r, 12000))]);
  (async () => { for (const id of ids.filter((x) => E.C(x) && E.C(x).type === 'mech')) await img(scene(id)); })();
}
/* runs one match and resolves with {over, G} (or {quit:true}) */
export async function match(o) {
  drop();
  app.innerHTML = LOAD;
  await pictures(o); app.replaceChildren();
  root.classList.add('in-bt'); inMatch = 1;
  if (window.top === window && !window.desktop && !window.MechaApp) history.pushState({ mc: 1 }, '');
  return new Promise((res) => {
    const end = (r) => { inMatch = 0; if (r.quit) root.classList.remove('in-bt'); res(r); };
    const B = new Battle(app, { ...o, onPause: (b) => screens.pause(b, () => { clearMatchSnap(); b.destroy(); end({ quit: true, G: b.G }); }) });
    window.__B = B; if (o.onReady) o.onReady(B);
    B.run().then((r) => { if (!B.dead) end({ ...r, B }); });
  });
}
/* the phone's own back button: closes what is open, then steps back a screen. Returns false at the title, where the phone may leave the game */
export function back() {
  if (dialogs.length) { const D = dialogs[dialogs.length - 1]; if (!D.hard) { sfx('back'); D.close(null); } return true; }
  const e = { key: 'Escape', preventDefault() {} };
  for (let i = keyStack.length - 1; i >= 0; i--) if (keyStack[i](e)) return true;
  return !!(cur && cur.name !== 'title') || !!inMatch;
}
async function boot() {
  const ld = $('#ld'), step = (p) => ld && (ld.style.width = p + '%');
  const had = loadSave();
  if (!SET.lang) SET.lang = /^ar/i.test(navigator.language) || !/^en/i.test(navigator.language) ? 'ar' : 'ar';
  const J = (u) => fetch(u).then((r) => r.json());
  const [cards, ar] = await Promise.all([J('data/cards.json'), J('data/ar.json')]); step(30);
  initEngine(cards); setAR(ar); campInit(S); settle0(); applySettings(); initTips(); longPress(openDetail);
  step(60);
  await Promise.all([document.fonts.load('700 20px Oxa'), document.fonts.load('600 20px Chg', 'ميكا'), document.fonts.load('400 20px Plex', 'ميكا')]).catch(() => {});
  step(100);
  const flush = () => { saveNow(); if (inMatch && window.__B) window.__B.saveCheckpoint(); };
  addEventListener('beforeunload', (e) => {
    flush();
    if (inMatch && window.__B && !window.__B.dead && !window.__B.G.over) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  addEventListener('pagehide', flush);
  Object.assign(window, { __go: go, __match: match, __E: E, __S: S, __SET: SET, __back: back });
  await go('title');
  if (await cloudSave(had)) { campInit(S); if (cur && cur.name === 'title') await go('title'); }
  const snap = loadMatchSnap();
  if (snap) {
    const ok = await ask(
      T('استئناف المباراة الجارية؟', 'Resume active match?'),
      T(`توقفت في الدور ${snap.G.turn} ضد ${snap.o.oppName || snap.o.opp}. هل تريد الاستكمال من نفس اللحظة؟`, `You paused on Turn ${snap.G.turn} vs ${snap.o.oppName || snap.o.opp}. Resume from the same state?`),
      T('استئناف المباراة', 'Resume match'),
      T('تجاهل', 'Discard'),
    );
    if (ok) {
      const r = await match({ ...snap.o, resumeSnap: snap.G });
      if (snap.o.kind === 'campaign') {
        const M = await import('./meta/campaign.js');
        const w = r.quit ? 'e' : r.over.winner;
        M.settle(S, snap.o.opp, w); save();
        await screens.result(r, {});
        go('campaign', snap.o.opp);
      } else if (snap.o.kind === 'league' && S.lg) {
        const L_ = await import('./meta/league.js');
        const pr = L_.lgPlayerPair(S.lg);
        if (pr && !pr.done) {
          const o = pr.a === 'p' ? pr.b : pr.a;
          const res = r.quit ? { winner: 'b', ka: r.G.e.lost, kb: 3, da: r.G.p.stats.dmg, db: r.G.e.stats.dmg } : L_.lgResFromG(r.G);
          L_.lgRecord(S.lg, 'p', o, res); pr.done = 1; save();
        }
        await screens.result(r, {});
        go('league', { go: 1 });
      } else {
        await screens.result(r, {});
        go('title');
      }
    } else clearMatchSnap();
  }
  /* opened as a page of its own (not inside Claude): the back gesture stays in the game */
  if (window.top === window && !window.MechaApp) { history.pushState(1, ''); addEventListener('popstate', () => { if (back()) history.pushState(1, ''); else history.back(); }); }
}
boot();
