/* Start-up, screen router and match flow. */
import { LOGO2 } from './ui/logo.js';
import { initEngine } from './engine/index.js';
import { campInit } from './meta/campaign.js';
import { $, S, SET, T, applySettings, ask, clearMatchSnap, dialogs, initTips, loadMatchSnap, loadSave, save, saveNow, setAR, sfx, keyStack } from './ui/core.js';
import { Battle } from './ui/battle.js';
import { screens } from './ui/screens.js';
import { loadPacks, packsDone, packsReady } from './ui/packs.js';
import * as E from './engine/index.js';
const app = $('#app');
let cur = null, inMatch = 0;
export async function go(name, arg) {
  if (cur && cur.leave) cur.leave();
  if (cur && cur.key) { const i = keyStack.indexOf(cur.key); if (i >= 0) keyStack.splice(i, 1); }
  const el = document.createElement('div');
  el.className = 'scr';
  app.replaceChildren(el);
  cur = { name };
  if (name !== 'title') if (window.top === window && !window.desktop && !window.MechaApp) history.pushState({ mc: 1 }, '');
  Object.assign(cur, (await screens[name](el, arg, go)) || {});
  if (cur.key) keyStack.push(cur.key);
}
/* runs one match full-window and resolves with {over, G} (or {quit:true}) */
export async function match(o) {
  if (cur && cur.leave) cur.leave();
  if (cur && cur.key) { const i = keyStack.indexOf(cur.key); if (i >= 0) keyStack.splice(i, 1); }
  cur = null;
  app.replaceChildren();
  if (packsDone() < 1 && window.PACKS) {
    app.innerHTML = '<div class="load"><div><div class="logo">' + LOGO2 + '</div><span class="bar amb"><b id="ld" style="width:4%"></b></span></div></div>';
    const iv = setInterval(() => { const l = $('#ld'); if (l) l.style.width = 4 + packsDone() * 96 + '%'; }, 120);
    await packsReady(); clearInterval(iv); app.replaceChildren();
  }
  inMatch = 1;
  if (window.top === window && !window.desktop && !window.MechaApp) history.pushState({ mc: 1 }, '');
  return new Promise((res) => {
    const end = (r) => { inMatch = 0; res(r); };
    const B = new Battle(app, { ...o, onPause: (b) => screens.pause(b, () => { clearMatchSnap(); b.destroy(); end({ quit: true, G: b.G }); }) });
    window.__B = B; if (o.onReady) o.onReady(B);
    B.run().then((r) => { if (!B.dead) end({ ...r, B }); });
  });
}
async function boot() {
  const ld = $('#ld'), step = (p) => ld && (ld.style.width = p + '%');
  const j = async (u) => (await fetch(u)).json();
  const [cards, ar] = await Promise.all([j('data/cards.json'), j('data/ar.json')]);
  step(40);
  loadPacks(window.PACKS);
  initEngine(cards); setAR(ar);
  loadSave(); campInit(S);
  if (!SET.lang) SET.lang = /^ar/i.test(navigator.language) ? 'ar' : 'ar';
  applySettings(); initTips();
  step(60);
  await Promise.all([document.fonts.load('700 20px Chakra'), document.fonts.load('700 20px ChangaA', 'ميكا'), document.fonts.load('400 20px Plex', 'ميكا'), ...['m_ronin', 'player'].map((x) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = x === 'player' ? 'art/player.webp' : `paint/${x}.webp`; }))]).catch(() => {});
  step(100);
  const back = () => {
    if (dialogs.length) { const D = dialogs[dialogs.length - 1]; if (!D.hard) { sfx('back'); D.close(null); } return true; }
    const e = { key: 'Escape', preventDefault() {} };
    for (let i = keyStack.length - 1; i >= 0; i--) if (keyStack[i](e)) return true;
    return !!(cur && cur.name !== 'title') || !!inMatch;
  };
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
  if (window.top === window && !window.desktop) {
    history.pushState({ mc: 1 }, '');
    addEventListener('popstate', () => { if (back()) history.pushState({ mc: 1 }, ''); else history.back(); });
  }
  Object.assign(window, { __go: go, __match: match, __E: E, __S: S, __SET: SET, __back: back });
  await go('title');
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
}
boot();
