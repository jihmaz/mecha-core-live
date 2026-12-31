/* Shared interface plumbing: language, settings, save, sound hooks, tooltips, dialogs, toasts, keyboard. */
import { C, CMDS } from '../engine/index.js';
import { glyphSvg } from '../gfx/glyphs.js';
import { play, setVol, unlock, vol } from '../audio.js';
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const ic = glyphSvg;
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const sfx = play;
/* a short tick in the hand, where the phone allows it */
export const buzz = (ms) => { if (SET.buzz) try { navigator.vibrate && navigator.vibrate(ms); } catch { /* not here */ } };
export { unlock };

/* ---- settings and save ---- */
export const SET = { lang: null, quality: null, fps: 60, shake: true, speed: 1, look: 'light', calm: matchMedia('(prefers-reduced-motion: reduce)').matches, vMaster: 0.8, vSfx: 0.9, vAmb: 0.5, hints: true, confirmEnd: true, textBig: false, buzz: true };
export const S = {}; // campaign save: cr, xp, col, deck, prog, lgb, lg, rec
const KEY = 'mecha-core-mobile-v1';
const MATCH_KEY = 'mecha-core-active-match-v1';
export function saveMatchSnap(data) {
  try { localStorage.setItem(MATCH_KEY, JSON.stringify({ v: 1, at: Date.now(), ...data })); } catch {}
}
export function loadMatchSnap() {
  try {
    const raw = localStorage.getItem(MATCH_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || d.v !== 1 || !d.G || !d.o || d.G.over || Date.now() - (d.at || 0) > 86400000) {
      localStorage.removeItem(MATCH_KEY);
      return null;
    }
    return d;
  } catch { return null; }
}
export function clearMatchSnap() {
  try { localStorage.removeItem(MATCH_KEY); } catch {}
}
/* Progress is kept on this phone, and beside the page itself when it is opened in Claude (a private copy only its owner can read),
   so it is still there on another device or after the browser's data is cleared. `at` moves only when the progress itself does. */
let kept = '', at = 0, cloud = null, cloudT = 0, cloudBusy = 0;
export function loadSave() {
  let t = null;
  try { t = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { t = null; }
  if (t && t.S) { Object.assign(S, t.S); Object.assign(SET, t.SET || {}); at = t.at || 0; }
  /* a level used to cost 1, 2 or 3 points from a pool of 4, 6 or 8; it now costs 2, 3 or 6 from 8, 12 or 16, and points are the main way to play */
  if (SET.ptsV !== 2) { SET.ptsV = 2; SET.campPts = SET.campPts ? SET.campPts * 2 : 12; }
  points2();
  return !!(t && t.S);
}
/* a league begun under the old prices doubles its pool, once. The mark travels with the progress, so a copy kept in Claude or on another phone is
   read rightly too. `code`: a pasted progress code, which carries no mark when it comes from the desktop: there only 4 and 6 are surely old */
export function points2(code) {
  const l = S.lg; if (S.ptsV === 2) return;
  if (l && l.mode === 'points' && (code ? [4, 6] : [4, 6, 8]).includes(l.ptsMax)) l.ptsMax *= 2;
  S.ptsV = 2;
}
export const settle0 = () => { kept = JSON.stringify(S); };
let sv = 0;
export function save() {
  clearTimeout(sv);
  sv = setTimeout(saveNow, 120);
}
export function saveNow() {
  clearTimeout(sv);
  S.ptsV = 2; const k = JSON.stringify(S), moved = k !== kept;
  if (moved) { kept = k; at = Date.now(); }
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, at, S, SET })); } catch { /* storage unavailable: the cloud copy or the session still works */ }
  if (moved && cloud) { clearTimeout(cloudT); cloudT = setTimeout(push, 1500); }
}
async function push() {
  if (cloudBusy) { cloudT = setTimeout(push, 1500); return; }
  cloudBusy = 1;
  try { await cloud.set({ v: 1, at, S: JSON.stringify(S) }); } catch (e) { console.warn('cloud save', e && e.message); }
  cloudBusy = 0;
}
/* had: this phone already held a save. A newer copy from elsewhere replaces what is here; returns true if it did */
export async function cloudSave(had) {
  try {
    const cl = window.claude; if (!cl || !cl.use) return false;
    const [db, user] = await Promise.all([cl.use('db'), cl.use('user')]); if (!db || !user) return false;
    const id = await user.id(); if (!id) return false;
    const doc = db.doc(`data/users/${id}/mecha-core-save`), snap = await doc.get(); cloud = doc;
    const d = snap.exists ? snap.data() : null;
    if (d && d.S && (d.at > at || (!had && !at))) { let o = null; try { o = JSON.parse(d.S); } catch { /* unreadable copy */ } if (o && o.col) { for (const k of Object.keys(S)) delete S[k]; Object.assign(S, o); points2(); kept = JSON.stringify(S); at = d.at; saveNow(); return true; } }
    if (at && (!d || at > d.at)) push();
  } catch (e) { console.warn('cloud', e && e.message); }
  return false;
}
export function applySettings() {
  vol.master = SET.vMaster; vol.sfx = SET.vSfx; vol.amb = SET.vAmb;
  setVol();
  const d = document.documentElement;
  d.lang = SET.lang || 'en';
  d.dir = SET.lang === 'ar' ? 'rtl' : 'ltr';
  d.classList.toggle('big', !!SET.textBig); d.classList.toggle('calm', !!SET.calm); d.dataset.look = SET.look === 'dark' ? 'dark' : 'light';
}

/* ---- language ---- */
export let AR = { n: {}, t: {}, s: {} }; // names, texts, set-texts
export const setAR = (d) => (AR = d);
export const isAr = () => SET.lang === 'ar';
export const T = (ar, en) => (SET.lang === 'ar' ? ar : en);
/* display name of a card, order or pseudo-card */
export function N(id) {
  const c = C(id) || CMDS[id];
  if (!c) return id;
  return (isAr() && (c.ar || AR.n[id.replace(/\+\d*$/, '')])) || c.name;
}
export function X(id, part) {
  const c = C(id) || CMDS[id];
  if (!c) return '';
  const b = id.replace(/\+\d*$/, '');
  if (isAr()) { const L = part === 'set' ? AR.s : AR.t; if (L[b]) return L[b]; }
  return part ? c[part] : c.text || c.run || '';
}
/* the four abilities etc. that the data stores as English keys */
export const KW = {
  Common: ['شائعة', 'Common'], Rare: ['نادرة', 'Rare'], Epic: ['ملحمية', 'Epic'], Legendary: ['أسطورية', 'Legendary'],
  Neutral: ['محايد', 'Neutral'], Vanguard: ['الطليعة', 'Vanguard'], Aegis: ['الدرع', 'Aegis'], Ghost: ['الشبح', 'Ghost'],
  bal: ['مقذوفات', 'Ballistic'], eng: ['طاقة', 'Energy'], mel: ['التحام', 'Melee'],
  assault: ['هجومي', 'Assault'], tank: ['ثقيل', 'Heavy Tank'], recon: ['استطلاع', 'Recon'],
  mech: ['ميكا', 'Mech'], weapon: ['سلاح', 'Weapon'], armor: ['درع', 'Armor'], system: ['نظام', 'System'], protocol: ['بروتوكول', 'Protocol'], cmd: ['أمر', 'Order'],
  ablative: ['تضحوي', 'Ablative'], reactive: ['تفاعلي', 'Reactive'], siphon: ['ممتص', 'Siphon'], bulkhead: ['حاجز ثقيل', 'Bulkhead'], phase: ['طوري', 'Phase'], nanite: ['نانوي', 'Nanite'],
  'Kinetic Combat': ['قتال حركي', 'Kinetic Combat'], 'Energy Dynamics': ['ديناميكا الطاقة', 'Energy Dynamics'], 'Plating Logistics': ['لوجستيات التصفيح', 'Plating Logistics'], 'Stealth Ew': ['تخفٍّ وحرب إلكترونية', 'Stealth & EW'], 'Core Hangar Survival': ['بقاء النواة والهانجر', 'Core & Hangar Survival'],
  MAIN: ['طور الإعداد', 'Main'], COMBAT: ['طور القتال', 'Combat'], RESPONSE: ['رد على هجوم', 'Response'],
};
export const K = (k) => (KW[k] ? KW[k][isAr() ? 0 : 1] : k);
export const STANCE = {
  assault: { ar: 'هجوم', en: 'Assault', ic: 'swords', c: '--weapon' }, aegis: { ar: 'دفاع', en: 'Aegis', ic: 'shield', c: '--armor' }, evasive: { ar: 'مراوغة', en: 'Evasive', ic: 'wind', c: '--system' },
};
export const stN = (s) => (s ? T(STANCE[s].ar, STANCE[s].en) : T('بلا وضعية', 'No stance'));

/* ---- tooltips: any element with data-tip (HTML) ---- */
let tipEl, tipFor, tipT;
export function initTips() {
  tipEl = document.createElement('div');
  tipEl.id = 'tip';
  document.body.append(tipEl);
  document.addEventListener('click', (e) => { const t = e.target.closest && e.target.closest('[data-tip]:not([data-a])'); if (t && t !== tipFor) { tipFor = t; showTip(t); clearTimeout(tipT); tipT = setTimeout(hideTip, 3200); } });
  document.addEventListener('pointerdown', hideTip, true);
}
function showTip(t) {
  const s = t.getAttribute('data-tip');
  if (!s) return hideTip();
  tipEl.innerHTML = s;
  tipEl.className = 'on';
  const r = t.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight, m = 8;
  let x = r.left + r.width / 2 - w / 2, y = r.top - h - m;
  if (y < m) y = r.bottom + m;
  if (y + h > innerHeight - m) y = Math.max(m, r.top - h - m);
  tipEl.style.left = Math.max(m, Math.min(innerWidth - w - m, x)) + 'px';
  tipEl.style.top = y + 'px';
}
export function hideTip() { if (tipEl) tipEl.className = ''; tipFor = null; }

/* ---- toasts ---- */
export function toast(html, kind = '') {
  let h = $('#toasts');
  if (!h) { h = document.createElement('div'); h.id = 'toasts'; h.setAttribute('role', 'status'); document.body.append(h); }
  const d = document.createElement('div');
  d.className = 'toast ' + kind;
  d.innerHTML = html;
  h.append(d);
  while (h.children.length > 3) h.firstChild.remove();
  setTimeout(() => d.classList.add('off'), 2600);
  setTimeout(() => d.remove(), 3000);
}

/* ---- dialogs: returns {el, close, done}. Escape and the backdrop close it unless `hard` ---- */
export const dialogs = [];
export function dialog(html, o = {}) {
  const el = document.createElement('div');
  el.className = 'dlg ' + (o.cls || '');
  el.innerHTML = `<div class="dlg-in" role="dialog" aria-modal="true">${html}</div>`;
  document.body.append(el);
  let res;
  const done = new Promise((r) => (res = r)), D = { el, done, hard: o.hard, close: (v) => { if (D.shut) return; D.shut = 1; const i = dialogs.indexOf(D); if (i >= 0) dialogs.splice(i, 1); el.classList.add('off'); setTimeout(() => el.remove(), 180); hideTip(); res(v); } };
  dialogs.push(D);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (b && !b.disabled && !b.classList.contains('dis')) { sfx('click'); D.close(b.dataset.v); } else if (e.target === el && !o.hard) { sfx('back'); D.close(null); }
  });
  requestAnimationFrame(() => el.classList.add('on'));
  const f = el.querySelector('[autofocus]:not(textarea)');
  if (f) f.focus({ preventScroll: true });
  return D;
}
export async function ask(title, text, yes, no, o = {}) {
  const d = dialog(`<h2>${title}</h2><p class="dlg-p">${text}</p><div class="row end"><button class="btn ghost" data-v="0">${no || T('رجوع', 'Back')}</button><button class="btn ${o.danger ? 'danger' : 'pri'}" data-v="1" autofocus>${yes}</button></div>`, { cls: 'small' });
  return (await d.done) === '1';
}

/* ---- keyboard: the top handler that returns true wins ---- */
export const keyStack = [];
document.addEventListener('keydown', (e) => {
  if (e.target.matches && e.target.matches('input,textarea,select') && e.key !== 'Escape') return;
  if (dialogs.length) {
    const D = dialogs[dialogs.length - 1];
    if (e.key === 'Escape' && !D.hard) { e.preventDefault(); sfx('back'); D.close(null); }
    else if (D.key) D.key(e);
    return;
  }
  for (let i = keyStack.length - 1; i >= 0; i--) if (keyStack[i](e)) { e.preventDefault(); return; }
});
document.addEventListener('contextmenu', (e) => { if (!(e.target.matches && e.target.matches('input,textarea'))) e.preventDefault(); });
/* a long touch on any card opens it in full */
export function longPress(open) {
  let t = 0, x = 0, y = 0, ate = 0;
  const stop = () => { clearTimeout(t); t = 0; };
  document.addEventListener('pointerdown', (e) => {
    stop(); const c = e.target.closest && e.target.closest('[data-id]'); if (!c || c.closest('.hand,.detail,.dragc')) return;
    x = e.clientX; y = e.clientY; 
    /* two frames later, so a release that is still waiting on a busy phone is heard before the card opens */
    const f = (n, id) => requestAnimationFrame(() => { if (t !== id) return; if (n) return f(n - 1, id); ate = performance.now(); buzz(12); sfx('flip'); open(c.dataset.id); });
    t = setTimeout(() => f(1, t), 420);
  }, true);
  document.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 9) stop(); }, true);
  for (const k of ['pointerup', 'pointercancel', 'scroll']) document.addEventListener(k, stop, true);
  document.addEventListener('click', (e) => { if (ate && performance.now() - ate < 1200) { ate = 0; e.stopPropagation(); e.preventDefault(); } ate = 0; }, true);
}
document.addEventListener('dragstart', (e) => e.preventDefault());
/* sound on every button, one place */
document.addEventListener('pointerdown', () => unlock(), { capture: true });
document.addEventListener('keydown', () => unlock(), { capture: true });

/* ---- full screen ---- */
export const canFull = () => !!(document.fullscreenEnabled && document.documentElement.requestFullscreen);
export const isFull = () => (!!document.fullscreenElement);
export async function toggleFull(on = !isFull()) {
  try {
    if (on) { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); try { await screen.orientation.lock('portrait'); } catch { /* the phone decides */ } }
    else if (document.fullscreenElement) await document.exitFullscreen();
  } catch { toast(T('المتصفح لم يسمح بملء الشاشة هنا', 'This window does not allow full screen'), 'bad'); }
}
/* event delegation: handlers = {name:(arg, el, ev)=>…} for elements with data-a="name:arg" */
export function on(root, handlers) {
  const f = (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || !root.contains(b) || b.disabled || b.classList.contains('dis')) { if (b && b.dataset.why) { sfx('deny'); toast(b.dataset.why, 'bad'); } return; }
    const [n, ...r] = b.dataset.a.split(':');
    if (handlers[n]) { if (!b.dataset.quiet) sfx(b.dataset.snd || 'click'); handlers[n](r.join(':'), b, e); }
  };
  root.addEventListener('click', f);
  return () => root.removeEventListener('click', f);
}
export const num = (n) => Number(n).toLocaleString('en-US');
export const bar = (v, m, cls = '') => `<i class="bar ${cls}"><b style="width:${Math.max(0, Math.min(100, (v / Math.max(1, m)) * 100))}%"></b></i>`;
