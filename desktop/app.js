/* Start-up, screen router and match flow. */
import { LOGO2 } from './ui/logo.js';
import { initEngine } from './engine/index.js';
import { campInit } from './meta/campaign.js';
import { $, S, SET, applySettings, initTips, loadSave, saveNow, setAR, keyStack } from './ui/core.js';
import { Battle } from './ui/battle.js';
import { screens } from './ui/screens.js';
import { loadPacks, packsDone, packsReady } from './ui/packs.js';
import * as E from './engine/index.js';
const app = $('#app');
let cur = null;
export async function go(name, arg) {
  if (cur && cur.leave) cur.leave();
  if (cur && cur.key) { const i = keyStack.indexOf(cur.key); if (i >= 0) keyStack.splice(i, 1); }
  const el = document.createElement('div');
  el.className = 'scr';
  app.replaceChildren(el);
  cur = { name };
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
  return new Promise((res) => {
    const B = new Battle(app, { ...o, onPause: (b) => screens.pause(b, () => { b.destroy(); res({ quit: true, G: b.G }); }) });
    window.__B = B; if (o.onReady) o.onReady(B);
    B.run().then((r) => { if (!B.dead) res({ ...r, B }); });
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
  addEventListener('beforeunload', saveNow);
  Object.assign(window, { __go: go, __match: match, __E: E, __S: S, __SET: SET });
  go('title');
}
boot();
