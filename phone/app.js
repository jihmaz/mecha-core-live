/* Start-up, screen router and match flow of the phone version. */
import { LOGO2 } from './ui/logo.js';
import { initEngine } from './engine/index.js';
import { campInit } from './meta/campaign.js';
import { $, S, SET, applySettings, cloudSave, initTips, keyStack, loadSave, longPress, saveNow, setAR, settle0, dialogs, sfx } from './ui/core.js';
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
  Object.assign(cur, (await screens[name](el, arg, go)) || {});
  if (cur.key) keyStack.push(cur.key);
}
const img = (src) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = src; });
/* pictures of both decks first (small ones, about a megabyte), then the large paintings of the mechs while play goes on */
async function pictures(o) {
  const ids = [...new Set([...o.pDeck, ...o.eDeck])], small = ids.map(art); let n = 0;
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
  return new Promise((res) => {
    const end = (r) => { inMatch = 0; if (r.quit) root.classList.remove('in-bt'); res(r); };
    const B = new Battle(app, { ...o, onPause: (b) => screens.pause(b, () => { b.destroy(); end({ quit: true, G: b.G }); }) });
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
  addEventListener('beforeunload', saveNow); document.addEventListener('visibilitychange', () => document.hidden && saveNow());
  Object.assign(window, { __go: go, __match: match, __E: E, __S: S, __SET: SET, __back: back });
  go('title');
  if (await cloudSave(had)) { campInit(S); if (cur && cur.name === 'title') go('title'); }
  /* opened as a page of its own (not inside Claude): the back gesture stays in the game */
  if (window.top === window && !window.MechaApp) { history.pushState(1, ''); addEventListener('popstate', () => { if (back()) history.pushState(1, ''); else history.back(); }); }
}
boot();
