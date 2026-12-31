/* Title, main menu, quick duel, settings, pause and result screens. */
import { LOGO, LOGO2, LOGO_AR } from './logo.js';
import * as E from '../engine/index.js';
import { $, $$, K, N, S, SET, T, X, applySettings, ask, bar, dialog, esc, ic, isAr, isFull, num, on, save, sfx, toast, toggleFull } from './core.js';
import { card, full, large, scene } from './card.js';
import { oppName } from './battle.js';
import { isFemAr } from './logtr.js';
import { campInit, deckValid, levelOf, needXP, settle } from '../meta/campaign.js';
export const head = (t, right = '') => `<div class="hd"><button class="btn ghost" data-a="back">${ic(isAr() ? 'fwd' : 'undo')} ${T('رجوع', 'Back')} <span class="kbd">Esc</span></button><h1>${t}</h1><div class="res-l">${right}</div></div>`;
export const purse = () => `<span data-tip="${T('الرصيد', 'Credits')}" style="color:var(--amber)">${ic('coin')} <i class="num" style="font-style:normal">${num(S.cr)}</i></span><span data-tip="${T('مستوى القائد', 'Commander level')}">${ic('star')} ${T('مستوى', 'LV')} <i class="num" style="font-style:normal">${levelOf(S.xp)}</i></span>`;
export const escBack = (go, to = 'title') => (e) => { if (e.key === 'Escape') { sfx('back'); go(to); return true; } };
export const THEME = ['rim', 'foundry', 'citadel', 'sovereign'];

/* the menu shows what is built; a screen joins this list when it is ready */
export const READY = new Set(['quick', 'settings', 'campaign', 'deck', 'shop', 'codex', 'league']);
const HERO = [['m_hyperion', 14], ['m_aegisprime', 6], ['m_tyrant', 10], ['m_nocturne', 12], ['m_valk', 16], ['m_phantasm', 6], ['m_corsair', 8], ['m_leviathan', 34], ['m_viper', 4], ['m_glacier', 10]];
export function title(el, _, go) {
  let h = Math.floor(Date.now() / 36e5) % HERO.length;
  const m = (a, i, t, s, c = '') => (a.startsWith('go:') && !READY.has(a.slice(3)) ? `<button disabled class="soon">${ic(i)}<span>${t}<small>${T('قيد البناء', 'In the works')}</small></span></button>` : `<button data-a="${a}" class="hoversfx ${c}">${ic(i)}<span>${t}<small>${s}</small></span></button>`), hero = ([id, y], c = '', im = large(id)) => `<i class="hr ${c}" data-id="${id}" style="background-image:${im};background-position:50% ${y}%"></i>`;
  el.innerHTML = `<div class="felt"></div><div class="hrs">${hero(HERO[h])}</div><i class="hr-l"></i><button class="hr-n" data-a="who" data-quiet="1">${ic('mech')} <span></span></button>
  <div class="title"><div class="logo">${isAr() ? LOGO + LOGO_AR : LOGO2}</div><p class="logo-s">${T('لعبة بطاقات الميكا القتالية', 'The mech battle card game')}</p><nav class="mm">
  ${m('go:quick', 'swords', T('مبارزة سريعة', 'Quick duel'), T('اختر خصمك وابدأ فورًا', 'Pick an opponent and play'), 'big')}
  ${m('go:campaign', 'map', T('الحملة', 'Campaign'), `${Object.values(S.prog).filter((x) => x.w > 0).length} / ${E.OPPS.length} ${T('خصمًا هزمتهم', 'opponents beaten')}`)}
  ${m('go:league', 'trophy', T('الدوري', 'League'), T('اثنا عشر قائدًا وكأس واحدة', 'Twelve commanders, one cup'))}
  ${m('go:deck', 'cards', T('مجموعتي', 'My deck'), `${S.deck.length} / 30 ${T('بطاقة', 'cards')}`)}
  ${m('go:shop', 'cart', T('المتجر', 'Shop'), `${num(S.cr)} ${T('رصيد', 'credits')}`)}
  ${m('go:codex', 'book', T('الموسوعة والدليل', 'Codex and manual'), T('345 بطاقة وقواعد اللعب', '345 cards and the rules'))}
  ${m('go:settings', 'gear', T('الإعدادات', 'Settings'), T('اللغة والصوت والشاشة', 'Language, sound, display'))}</nav></div>
  <div class="foot"><span>${T('مستوى القائد', 'Commander level')} <b class="num">${levelOf(S.xp)}</b></span><span class="row">${window.desktop ? `<button class="btn ghost sm" data-a="quit">${ic('exit')} ${T('خروج', 'Exit')}</button>` : ''}<button class="btn ghost sm" data-a="look">${ic('sun')} ${SET.look === 'dark' ? T('نهاري', 'Day') : T('داكن', 'Dark')}</button><button class="btn ghost sm" data-a="lang">${isAr() ? 'English' : 'العربية'}</button></span></div>`;
  const box = $('.hrs', el), nameIt = () => { $('.hr-n span', el).textContent = N(HERO[h][0]); };
  nameIt();
  /* the picture changes every few seconds; the next one is loaded first */
  const iv = setInterval(async () => { const n = (h + 1) % HERO.length, i = new Image(); let im = full(HERO[n][0]); i.src = im; await i.decode().catch(() => { i.src = im = scene(HERO[n][0]); return i.decode().catch(() => {}); }); if (!box.isConnected) return; h = n; box.insertAdjacentHTML('beforeend', hero(HERO[h], 'in', `url(${im})`)); nameIt(); setTimeout(() => { while (box.children.length > 1) box.firstChild.remove(); }, 900); }, 9000);
  const off = on(el, { go: async (n) => { if (['campaign', 'quick'].includes(n) && (await (await import('./learn.js')).offerLearn(go, n))) return; go(n); }, who: async () => { sfx('flip'); (await import('./card.js')).openDetail(HERO[h][0]); }, look: () => { SET.look = SET.look === 'dark' ? 'light' : 'dark'; applySettings(); save(); go('title'); }, lang: () => { SET.lang = isAr() ? 'en' : 'ar'; applySettings(); save(); go('title'); }, quit: async () => { if (await ask(T('الخروج من اللعبة؟', 'Leave the game?'), T('تقدمك محفوظ.', 'Your progress is saved.'), T('خروج', 'Exit'))) window.desktop.quit(); } });
  return { leave: () => { clearInterval(iv); off(); } };
}

/* ---- settings ---- */
export function settingsHtml() {
  const seg = (k, L) => `<div class="seg" data-seg="${k}">${L.map(([v, t]) => `<button data-v2="${v}" class="${String(SET[k]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`, sw = (k) => `<button class="sw ${SET[k] ? 'on' : ''}" data-sw="${k}" role="switch" aria-checked="${!!SET[k]}"></button>`, rg = (k) => `<input type="range" min="0" max="100" value="${Math.round(SET[k] * 100)}" data-rg="${k}">`, r = (t, s, c) => `<div><span>${t}${s ? `<small>${s}</small>` : ''}</span>${c}</div>`;
  return `<div class="set">${r(T('اللغة', 'Language'), '', seg('lang', [['ar', 'العربية'], ['en', 'English']]))}${r(T('ملء الشاشة', 'Full screen'), 'F11', `<button class="sw ${isFull() ? 'on' : ''}" data-full role="switch"></button>`)}${r(T('مظهر الساحة', 'Arena look'), '', seg('look', [['light', T('نهاري', 'Day')], ['dark', T('داكن', 'Dark')]]))}${r(T('نص أكبر', 'Larger text'), '', sw('textBig'))}${r(T('سرعة العرض في المباراة', 'Match speed'), '', seg('speed', [[1, '1×'], [1.5, '1.5×'], [2, '2×'], [3, '3×']]))}${r(T('اهتزاز الشاشة', 'Screen shake'), '', sw('shake'))}${r(T('تقليل الحركة', 'Reduce motion'), T('بلا وميض ولا مشاهد متحركة', 'No flashes and no moving scenes'), sw('calm'))}${r(T('الصوت العام', 'Master volume'), '', rg('vMaster'))}${r(T('المؤثرات الصوتية', 'Sound effects'), '', rg('vSfx'))}</div>`;
}
export function wireSettings(el, redraw) {
  el.addEventListener('click', (e) => {
    const s = e.target.closest('[data-v2]'), w = e.target.closest('[data-sw]'), f = e.target.closest('[data-full]');
    if (s) { const k = s.parentNode.dataset.seg, v = s.dataset.v2; SET[k] = k === 'speed' ? +v : v; sfx('click'); applySettings(); save(); redraw(k); } else if (w) { SET[w.dataset.sw] = !SET[w.dataset.sw]; w.classList.toggle('on'); sfx('click'); applySettings(); save(); } else if (f) { sfx('click'); toggleFull().then(() => f.classList.toggle('on', isFull())); }
  });
  el.addEventListener('input', (e) => { const k = e.target.dataset.rg; if (k) { SET[k] = e.target.value / 100; applySettings(); save(); } });
  el.addEventListener('change', (e) => e.target.dataset.rg && sfx('gun'));
}
export function settings(el, _, go) {
  el.innerHTML = `<div class="felt"></div>${head(T('الإعدادات', 'Settings'))}<div class="bd scroll"><div class="pan" style="max-width:72rem;margin:0 auto;padding:1.4rem 2.2rem" id="sb">${settingsHtml()}</div><div class="pan" style="max-width:72rem;margin:1.4rem auto;padding:1.4rem 2.2rem"><h3 style="margin-bottom:.6rem">${ic('keyboard')} ${T('اختصارات لوحة المفاتيح', 'Keyboard shortcuts')}</h3><div class="set">${[['␣', T('المرحلة التالية', 'Next phase')], ['1 – 0', T('اختيار بطاقة من اليد أو خيار', 'Pick a hand card or an option')], [T('الزر الأيمن', 'Right click'), T('عرض البطاقة كاملة', 'Full card view')], ['L', T('سجل المباراة', 'Match log')], ['Esc', T('رجوع أو إيقاف مؤقت', 'Back or pause')], ['F11', T('ملء الشاشة', 'Full screen')]].map(([k, t]) => `<div><span>${t}</span><span class="kbd" style="font-size:1rem">${k}</span></div>`).join('')}</div></div></div>`;
  wireSettings(el, (k) => (k === 'lang' ? go('settings') : ($('#sb', el).innerHTML = settingsHtml())));
  $('.bd', el).insertAdjacentHTML('beforeend', `<div class="pan" style="max-width:72rem;margin:1.4rem auto;padding:1.4rem 2.2rem"><h3 style="margin-bottom:.6rem">${ic('save')} ${T('تقدمك', 'Your progress')}</h3><div class="set"><div><span>${T('نقل التقدم إلى جهاز آخر', 'Move your progress to another device')}<small>${T('انسخ الرمز هنا والصقه في اللعبة هناك', 'Copy the code here and paste it into the game there')}</small></span><span class="btns"><button class="btn sm" data-a="exp">${T('نسخ', 'Copy')}</button><button class="btn sm" data-a="imp">${T('لصق', 'Paste')}</button></span></div><div><span>${T('ابدأ من الصفر', 'Start over')}<small>${T('يمسح البطاقات والرصيد والحملة والدوري', 'Clears cards, credits, campaign and league')}</small></span><button class="btn sm danger" data-a="wipe">${T('مسح التقدم', 'Erase progress')}</button></div></div></div>`);
  return { leave: on(el, { back: () => go('title'), ...saveTools(go) }), key: escBack(go) };
}
/* a pasted save may only hold plain names and numbers */
const clean = (v) => (typeof v === 'string' ? /^[\w|+. -]*$/.test(v) : v && typeof v === 'object' ? Object.entries(v).every(([k, x]) => clean(k) && clean(x)) : true);
/* a save as one line of text: to carry it from the browser to the Windows app, or back */
const saveTools = (go) => ({
  exp: async () => { const t = btoa(unescape(encodeURIComponent(JSON.stringify(S)))); try { await navigator.clipboard.writeText(t); toast(T('نُسخ رمز تقدمك', 'Your progress code is copied'), 'good'); } catch { dialog(`<h2>${T('رمز تقدمك', 'Your progress code')}</h2><textarea class="svx" readonly>${t}</textarea><div class="row end" style="margin-top:1rem"><button class="btn pri" data-v="">${T('إغلاق', 'Close')}</button></div>`, { cls: 'small' }).el.querySelector('textarea').select(); } },
  imp: async () => {
    const d = dialog(`<h2>${T('الصق رمز التقدم', 'Paste a progress code')}</h2><textarea class="svx" autofocus></textarea><div class="row end" style="margin-top:1rem"><button class="btn ghost" data-v="">${T('رجوع', 'Back')}</button><button class="btn pri" data-v="ok">${T('استعمله', 'Use it')}</button></div>`, { cls: 'small' }), x = d.el.querySelector('textarea');
    if ((await d.done) !== 'ok') return;
    let o = null; try { o = JSON.parse(decodeURIComponent(escape(atob(x.value.trim())))); } catch {}
    if (!o || typeof o !== 'object' || !o.col || !Array.isArray(o.deck) || typeof o.cr !== 'number' || typeof o.xp !== 'number' || !clean(o)) { sfx('deny'); toast(T('الرمز غير صحيح. لم يتغير شيء.', 'That code is not valid. Nothing changed.'), 'bad'); return; }
    if (await ask(T('تستبدل تقدمك الحالي؟', 'Replace your current progress?'), T('يحل التقدم الملصوق محل ما عندك الآن.', 'The pasted progress takes the place of what you have now.'), T('استبدل', 'Replace'), '', { danger: 1 })) { for (const k of Object.keys(S)) delete S[k]; for (const k of ['cr', 'xp', 'col', 'deck', 'prog', 'lgb', 'lg', 'rec']) if (o[k] != null) S[k] = o[k]; S.deck = S.deck.filter((id) => E.C(id)); campInit(S); save(); sfx('set'); go('title'); }
  },
  wipe: async () => { if (await ask(T('تمسح كل تقدمك؟', 'Erase all your progress?'), T('لا يمكن التراجع عن هذا. انسخ رمز التقدم أولًا إن أردت العودة إليه.', 'This cannot be undone. Copy your progress code first if you may want it back.'), T('امسح', 'Erase'), '', { danger: 1 })) { for (const k of Object.keys(S)) delete S[k]; campInit(S); save(); go('title'); } },
});
export async function pause(b, quit) {
  const d = dialog(`<h2>${T('توقف مؤقت', 'Paused')}</h2><div id="ps">${settingsHtml()}</div><div class="row end" style="margin-top:1.6rem;gap:.6rem;flex-wrap:wrap"><button class="btn ghost" data-v="rules">${ic('book')} ${T('قواعد اللعب', 'Rules manual')}</button><button class="btn danger" data-v="quit">${T('انسحاب من المباراة', 'Forfeit the match')}</button><button class="btn pri" data-v="">${T('متابعة اللعب', 'Resume')}</button></div>`, { cls: 'small' });
  wireSettings(d.el, (k) => { if (k === 'lang') { b.tools(); b.render(); b.insId = null; b.inspect(null); } b.speed = SET.speed; b.tools(); $('#ps', d.el).innerHTML = settingsHtml(); });
  const v = await d.done;
  if (v === 'rules') { await (await import('./meta.js')).openManual(); return pause(b, quit); }
  if (v === 'quit' && (await ask(T('تنسحب من المباراة؟', 'Forfeit this match?'), T('تُحتسب خسارة.', 'It counts as a loss.'), T('انسحب', 'Forfeit'), T('أكمل اللعب', 'Keep playing'), { danger: 1 }))) quit();
}
/* ---- quick duel ---- */
export function quick(el, _, go) {
  const st = (quick.st ||= { opp: 'drone', mode: 'points', pts: 12 }), D = Object.keys(E.COMMANDERS).filter((x) => x !== 'auto');
  const draw = () => {
    const c = E.COMMANDERS[st.opp];
    el.innerHTML = `<div class="felt"></div>${head(T('مبارزة سريعة', 'Quick duel'))}<div class="bd" style="display:grid;grid-template-columns:1fr 34rem;gap:2rem"><div class="opps scroll" style="align-content:start;padding:.4rem">${D.map((id) => `<button class="opc ${id === st.opp ? 'on' : ''}" data-a="opp:${id}"><div class="pt" style="background-image:url(art/${id}.webp)"></div><div><b>${esc(oppName(id))}</b><small>${T('الصعوبة', 'Difficulty')} ${'◆'.repeat(Math.max(1, Math.round(E.COMMANDERS[id].skill * 5)))}</small></div></button>`).join('')}</div>
    <div class="pan" style="padding:1.6rem;display:flex;flex-direction:column;gap:1rem"><h2>${esc(oppName(st.opp))}</h2><div style="height:17rem;background:url(art/${st.opp}.webp) center 25%/cover;border:1px solid var(--line2)"></div><div class="set"><div><span>${T('نمط المباراة', 'Match type')}</span><div class="seg"><button data-a="mode:points" class="${st.mode === 'points' ? 'on' : ''}">${T('نقاط', 'Points')}</button><button data-a="mode:classic" class="${st.mode === 'classic' ? 'on' : ''}">${T('ثلاث ميكا', 'Three Mechs')}</button></div></div>${st.mode === 'points' ? `<div><span>${T('رصيد النقاط', 'Point pool')}<small>${T('نزول المستوى 1 بنقطتين، و2 بثلاث، و3 بخمس', 'LV1 costs 2, LV2 costs 3, LV3 costs 5')}</small></span><div class="seg">${[8, 12, 16].map((n) => `<button data-a="pts:${n}" class="${st.pts === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>` : ''}</div><p class="dim">${T('المباراة السريعة تدريب: لا جوائز ولا خسارة تقدم.', 'Quick duels are practice: no rewards and nothing to lose.')}</p><button class="btn pri lg" data-a="play" style="margin-top:auto">${ic('swords')} ${T('ابدأ المبارزة', 'Start the duel')}</button></div></div>`;
  };
  draw();
  const off = on(el, {
    back: () => go('title'), opp: (v) => { st.opp = v; draw(); }, mode: (v) => { st.mode = v; draw(); }, pts: (v) => { st.pts = +v; draw(); },
    play: async () => {
      const { match } = await import('../app.js'), c = E.COMMANDERS[st.opp];
      const r = await match({ kind: 'quick', opp: st.opp, pDeck: (deckValid(S, S.deck) ? S.deck : E.DECKS.Starter).slice(), eDeck: E.DECKS[c.deck].slice(), points: st.mode === 'points' ? st.pts : 0, theme: THEME[c.sector || 0] });
      await result(r, {}); go('quick');
    },
  });
  return { leave: off, key: escBack(go) };
}
/* ---- end of match: shown over the table, returns when dismissed ---- */
export async function result(r, o) {
  if (r.quit) return;
  const G = r.G, w = r.over.winner === 'p', WHY = { kills: T('دُمّرت كل الميكا', 'Every Mech destroyed'), points: T('سقطت آخر ميكا بلا نقاط', 'The last Mech fell with no points left'), 'no replacement': T('لا ميكا بديلة', 'No replacement Mech'), 'out of Mechs': T('لا ميكا متبقية', 'No Mechs left'), forfeit: T('انسحاب', 'Forfeit') };
  sfx(w ? 'win' : 'lose');
  const hero = (w ? G.p : G.e).pri || {}, id = hero.cid || (w ? 'm_valk' : 'm_reaper'), pic1 = large(id), st = [[G.e.lost, T('ميكا دمّرتها', 'Mechs destroyed')], [G.p.lost, T('ميكا خسرتها', 'Mechs lost')], [G.p.stats.shots, T('هجمات', 'Attacks')], [G.p.stats.cmds, T('أوامر', 'Orders')]];
  const fem = isFemAr(N(id)), d = dialog(`<div class="fin-r"></div><i class="fin-p" style="background-image:${pic1}"></i><i class="fin-w"></i><div class="fin-t"><small>${WHY[r.over.why] || ''} · ${T('الدور', 'Turn')} ${G.turn}</small><h1>${w ? T('انتصار', 'VICTORY') : T('هزيمة', 'DEFEAT')}</h1><p>${w ? (fem ? T('صمدت', 'Still standing') : T('صمد', 'Still standing')) : (fem ? T('حسمتها', 'Decided by') : T('حسمها', 'Decided by'))} <b>${esc(N(id))}</b></p><div class="fin-s">${st.map(([n, t], i) => `<span style="--i:${i}"><b>${n}</b>${t}</span>`).join('')}</div>${o.extra || ''}<button class="btn pri lg" data-v="ok" autofocus>${T('متابعة', 'Continue')}</button></div>`, { hard: 1, cls: 'fin ' + (w ? 'win' : 'lose') });
  d.key = (e) => { if (e.key === ' ') d.close('ok'); };
  await d.done;
  r.B && r.B.destroy();
}
