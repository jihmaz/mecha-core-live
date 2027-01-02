/* Screens around the matches: deck editor, campaign, shop with pack opening, codex. (The league has a file of its own.) */
import { LOGO } from './logo.js';
import * as E from '../engine/index.js';
import { $, $$, K, N, S, SET, T, X, ask, dialog, esc, ic, isAr, num, on, save, sfx, toast, wait } from './core.js';
import { GLOSS, art, back, card, openDetail, large, pos, scene } from './card.js';
import { oppName } from './battle.js';
import { THEME, escBack, head, purse, result } from './menu.js';
import * as M from '../meta/campaign.js';
const { C, DECK_RULES, cardLv, deckComp, maxCopies } = E;
export const TYPES = [['mech', 'mech', 'ميكا', 'Mechs'], ['weapon', 'swords', 'أسلحة', 'Weapons'], ['armor', 'shield', 'دروع', 'Armor'], ['system', 'battery', 'أنظمة', 'Systems'], ['protocol', 'hex', 'بروتوكولات', 'Protocols']];
const RO = { Common: 0, Rare: 1, Epic: 2, Legendary: 3 }, TO = { mech: 0, weapon: 1, armor: 2, system: 3, protocol: 4 };
/* the machine each commander pilots: its picture stands for them */
export const RIDE = { drone: ['m_sentry', 16], baron: ['m_marauder', 6], ghost: ['m_phantasm', 4], sentinel: ['m_halberd', 6], aegis9: ['m_aegisprime', 4], widow: ['m_viper', 2], vex: ['m_tyrant', 8], reaper: ['m_reaper', 4], architect: ['m_nocturne', 10], overlord: ['m_harbinger', 4], warden: ['m_warhound', 4], p: ['m_lancer', 4] };
export const DOC = {
  drone: 'أوامر أساسية. تطلق ما لديها ونادرًا ما تخطط لما بعده.', baron: 'مدافع ثقيلة على هياكل خردة. ضربته قوية، وينهار أمام الدروع.', ghost: 'حرب معلومات. الشراك تمتص الضربة الأولى، والمسح يكشف المخفي، والهياكل الزائدة تصير نوى دعم.', sentinel: 'جدار من الدروع المتراكبة ورد نار صبور.', aegis9: 'استنزاف. أضخم الهياكل ودروع فوق دروع، وينجو من أدوار لا ينجو منها أحد.', widow: 'ضربات مراوغة وتشويش ومسح. ليست أبدًا حيث تصوّب.', vex: 'يسحقك قبل أن تتدرع. يخفي مدافعه الثقيلة ويفرغ مفاعله كل دور.', reaper: 'نماذج الفجر الحديدي. كل دور عنده ضربة شاملة.', architect: 'معلومات كاملة وتوقيت كامل. يلعب الطاولة كلها.', overlord: 'العقل الحاكم للقلعة. هياكل أسطورية ولعب بلا أخطاء.', warden: 'حارسة طرق الصحراء. تصبر حتى تفرغ ذخيرتك ثم تضرب.' };
export const doc = (id) => (isAr() ? DOC[id] : (E.COMMANDERS[id] || {}).doctrine) || '';
const SECT = [['حزام الحافة', 'The Rim'], ['المسبك', 'The Foundry'], ['القلعة', 'The Citadel'], ['عرش السيد', "The Throne"]];
export const hero = (id, y, c = '') => `<div class="hrs ${c}"><i class="hr" style="background-image:${large(id)};background-position:50% ${y}%"></i></div><i class="hr-l ${c}"></i>`;

/* ================= collection grid with filters, shared by the deck editor, the shop and the codex ================= */
const FS = {}; // the last filters of each screen
function filters(key) {
  const f = (FS[key] ||= { t: '', lv: 0, rar: '', q: '', own: key === 'deck', sort: 'type' });
  const seg = (k, L) => `<div class="seg" data-f="${k}">${L.map(([v, t]) => `<button data-fv="${v}" class="${String(f[k]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  return `<div class="flt"><div class="tys">${[['', 'list', 'الكل', 'All'], ...TYPES].map(([v, i, a, e]) => `<button data-ft="${v}" class="${f.t === v ? 'on' : ''}">${ic(i)}<span>${T(a, e)}</span></button>`).join('')}</div><div class="row">${seg('lv', [[0, T('كل المستويات', 'Any LV')], [1, 'LV1'], [2, 'LV2'], [3, 'LV3']])}${seg('sort', [['type', T('النوع', 'Type')], ['rar', T('الندرة', 'Rarity')], ['name', T('الاسم', 'Name')]])}<label class="srch">${ic('search')}<input type="search" id="fq-${key}" value="${esc(f.q)}" placeholder="${T('ابحث باسم أو تأثير', 'Search a name or effect')}"></label></div></div>`;
}
function pick(key, ids) {
  const f = FS[key], q = f.q.trim().toLowerCase();
  const L = ids.filter((id) => { const c = C(id); return (!f.t || c.type === f.t) && (!f.lv || cardLv(c) === f.lv) && (!q || (N(id) + ' ' + c.name + ' ' + X(id) + ' ' + (c.type === 'protocol' ? X(id, 'run') : '')).toLowerCase().includes(q)); });
  const nm = (a, b) => N(a).localeCompare(N(b), isAr() ? 'ar' : 'en'), by = { type: (a, b) => TO[C(a).type] - TO[C(b).type] || cardLv(C(a)) - cardLv(C(b)) || RO[C(a).rar] - RO[C(b).rar] || nm(a, b), rar: (a, b) => RO[C(b).rar] - RO[C(a).rar] || TO[C(a).type] - TO[C(b).type] || nm(a, b), name: nm };
  return L.sort(by[f.sort]);
}
function wireFilters(el, key, redraw) {
  const f = FS[key];
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-ft]'), s = e.target.closest('[data-fv]');
    if (t) { f.t = t.dataset.ft; $$('[data-ft]', el).forEach((b) => b.classList.toggle('on', b === t)); sfx('click'); redraw(1); }
    if (s) { const k = s.parentNode.dataset.f; f[k] = k === 'lv' ? +s.dataset.fv : s.dataset.fv; $$('[data-fv]', s.parentNode).forEach((b) => b.classList.toggle('on', b === s)); sfx('click'); redraw(1); }
  });
  el.addEventListener('input', (e) => { if (e.target.type === 'search') { f.q = e.target.value; redraw(1); } });
  el.addEventListener('contextmenu', (e) => { const c = e.target.closest('[data-id]'); if (c) { sfx('flip'); openDetail(c.dataset.id); } });
}

/* ================= deck editor =================
   o.pool: a fixed pool {id: n} (the league), o.deck + o.save(deck) to edit something other than the campaign deck, o.back */
export function deckLines(d) {
  const c = deckComp(d), R = DECK_RULES;
  return [['mech', c.mech, R.mech], ['weapon', c.weapon, R.weapon], ['armor', c.armor, R.armor], ['sp', c.sp, R.sp]].map(([k, v, r]) => ({ k, v, r, ok: v >= r[0] && v <= r[1] }));
}
export function deck(el, o, go) {
  o = o || {};
  const lg = !!o.pool, pool = lg ? o.pool : null, own = (id) => (lg ? pool[id] || 0 : M.own(S, id));
  let D = (o.deck || S.deck).filter((id) => C(id)).slice(), undo = [];
  const ids = () => (lg ? Object.keys(pool) : FS.deck.own ? Object.keys(S.col).filter((id) => M.own(S, id) > 0 && C(id)) : M.allCards().map((c) => c.id));
  const cnt = (id) => D.reduce((a, x) => a + (x === id), 0), room = (id) => Math.min(own(id), maxCopies(id)) - cnt(id);
  const keep = () => { if (!lg) { S.deck = D.slice(); save(); } };
  const push = () => { undo.push(D.slice()); if (undo.length > 60) undo.shift(); };
  el.innerHTML = `<div class="felt"></div>${head(lg ? T('مجموعتك في الدوري', 'Your league deck') : T('مجموعتي', 'My deck'), lg ? '' : purse())}<div class="bd dk"><section>${filters('deck')}<div class="gridw scroll"><div class="grid cg"></div></div></section><aside class="pan dl"></aside></div>`;
  const G = $('.cg', el), A = $('.dl', el);
  const tag = (id) => { const n = cnt(id), h = own(id), m = maxCopies(id); return `<b class="cq num ${n ? 'in' : ''} ${room(id) <= 0 ? 'fu' : ''}">${n}<u>/${Math.min(h, m)}</u></b>`; };
  const grid = (top) => { const L = pick('deck', ids()); G.innerHTML = L.length ? L.map((id) => `<div class="cw ${own(id) ? '' : 'no'} ${room(id) <= 0 ? 'fu' : ''}" draggable="true" data-a="add:${id}" data-quiet="1" data-w="${id}">${card(id)}${tag(id)}</div>`).join('') : `<p class="none">${T('لا بطاقات بهذه المرشحات.', 'No cards match these filters.')}</p>`; if (top) G.parentNode.scrollTop = 0; };
  const side = () => {
    const bad = lg ? [] : M.deckProblems(null, D).filter((p) => p.k === 'mech'), L = deckLines(D), names = { mech: T('ميكا', 'Mechs'), weapon: T('أسلحة', 'Weapons'), armor: T('دروع', 'Armor'), sp: T('أنظمة وبروتوكولات', 'Systems + protocols') };
    const rows = TYPES.map(([t, i, a, e]) => { const Q = [...new Set(D.filter((id) => C(id).type === t))].sort((x, y) => cardLv(C(x)) - cardLv(C(y)) || N(x).localeCompare(N(y))); return Q.length ? `<h4>${ic(i)} ${T(a, e)} <b class="num">${D.filter((id) => C(id).type === t).length}</b></h4>${Q.map((id) => `<button class="dr t-${t}" data-a="rem:${id}" data-id="${id}" data-quiet="1"><i style="background-image:url(${art(id)});background-position:50% ${pos(id)}%"></i><span>${esc(N(id))}</span><small class="num">LV${cardLv(C(id))}</small><b class="num">${cnt(id)}</b></button>`).join('')}` : ''; }).join('');
    const ok = D.length === 30 && D.some((id) => C(id).type === 'mech'), top = A.querySelector('.dls')?.scrollTop || 0;
    A.innerHTML = `<div class="dt"><h2><b class="num ${D.length === 30 ? '' : 'bad'}">${D.length}</b><u class="num">/30</u></h2><span class="st ${ok ? 'ok' : ''}">${ok ? ic('check') + T('جاهزة للعب', 'Ready to play') : D.length < 30 ? T(`ينقصها ${30 - D.length}`, `${30 - D.length} more needed`) : D.length > 30 ? T(`زائدة ${D.length - 30}`, `${D.length - 30} too many`) : T('تحتاج ميكا', 'Needs a Mech')}</span></div>
    <div class="cmp">${L.map((x) => `<div class="${x.ok ? 'ok' : ''}" data-tip="${T('الموصى به', 'Recommended')} ${x.r[0]}–${x.r[1]}"><span>${names[x.k]}</span><b class="num">${x.v}</b><i><u style="width:${Math.min(100, (x.v / x.r[1]) * 100)}%"></u></i></div>`).join('')}</div>
    <div class="dls scroll">${rows || `<p class="none">${T('انقر بطاقة أو اسحبها إلى هنا.', 'Click a card or drag it here.')}</p>`}</div>
    <div class="dbt"><button class="btn" data-a="auto">${ic('nanite')} ${T('بناء تلقائي', 'Auto build')}</button><button class="btn ghost" data-a="undo" ${undo.length ? '' : 'disabled'}>${ic('undo')} ${T('تراجع', 'Undo')}</button><button class="btn ghost" data-a="clear" ${D.length ? '' : 'disabled'}>${ic('trash')} ${T('إفراغ', 'Clear')}</button>${lg ? `<button class="btn pri wide" data-a="ok">${ic('check')} ${T('اعتماد المجموعة', 'Use this deck')}</button>` : ''}</div>`;
    const s = A.querySelector('.dls'); if (s) s.scrollTop = top;
  };
  const one = (id) => { const w = G.querySelector(`[data-w="${id}"]`); if (w) { w.querySelector('.cq').outerHTML = tag(id); w.classList.toggle('fu', room(id) <= 0); } };
  const add = (id) => {
    if (room(id) <= 0) { sfx('deny'); toast(!own(id) ? T('لا تملك هذه البطاقة. تجدها في المتجر أو جوائز الحملة.', 'You do not own this card. Find it in the shop or in campaign rewards.') : cnt(id) >= maxCopies(id) ? T(`الحد ${maxCopies(id)} من بطاقات المستوى ${cardLv(C(id))}`, `Limit: ${maxCopies(id)} copies of an LV${cardLv(C(id))} card`) : T('كل نسخك في المجموعة', 'All your copies are in the deck'), 'bad'); return; }
    if (D.length >= 40) { sfx('deny'); return; }
    push(); D.push(id); keep(); sfx('install'); side(); one(id); const r = A.querySelector(`.dr[data-id="${id}"]`); if (r) { r.scrollIntoView({ block: 'nearest' }); r.classList.add('new'); }
  };
  grid(); side(); wireFilters(el, 'deck', grid);
  if (!lg) $('.flt .row', el).insertAdjacentHTML('beforeend', `<button class="btn ghost sm" data-a="own"></button>`);
  const ob = () => { const b = $('[data-a=own]', el); if (b) b.innerHTML = FS.deck.own ? `${ic('eye')} ${T('أظهر ما لا أملكه', 'Show cards I lack')}` : `${ic('check')} ${T('بطاقاتي فقط', 'Only my cards')}`; }; ob();
  /* drag a card onto the deck, or a row out of it */
  let drag = null, gh = null;
  const mv = (e) => { if (!drag) return; if (!gh) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return; gh = document.createElement('div'); gh.className = 'gh'; gh.innerHTML = card(drag.id); document.body.append(gh); sfx('lift'); A.classList.add('drop'); } gh.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; };
  const up = (e) => { if (!drag) return; const d = drag, g = gh; drag = gh = null; A.classList.remove('drop'); if (g) { g.remove(); const over = A.contains(document.elementFromPoint(e.clientX, e.clientY)); if (d.from === 'g' && over) add(d.id); if (d.from === 'd' && !over) h.rem(d.id); skip = performance.now(); } };
  let skip = 0; const guard = (e) => { if (performance.now() - skip < 60) { e.stopPropagation(); e.preventDefault(); } };
  el.addEventListener('pointerdown', (e) => { if (e.button) return; const w = e.target.closest('[data-w]'), r = e.target.closest('.dr'); if (w) drag = { id: w.dataset.w, from: 'g', x: e.clientX, y: e.clientY }; else if (r) drag = { id: r.dataset.id, from: 'd', x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', mv); addEventListener('pointerup', up); el.addEventListener('click', guard, true);
  const h = {
    add, rem: (id) => { const i = D.lastIndexOf(id); if (i < 0) return; push(); D.splice(i, 1); keep(); sfx('back'); side(); one(id); },
    own: () => { FS.deck.own = !FS.deck.own; ob(); grid(1); },
    undo: () => { if (undo.length) { D = undo.pop(); keep(); side(); grid(); } },
    clear: () => { push(); D = []; keep(); side(); grid(); },
    auto: async () => { push(); D = lg ? (await import('../meta/league.js')).lgBuild(Object.entries(pool).flatMap(([id, n]) => Array(n).fill(id))) : M.autoBuild(S); keep(); side(); grid(); toast(T('بُنيت أقوى مجموعة من بطاقاتك. «تراجع» يعيد السابقة.', 'Built the strongest deck from your cards. Undo brings the old one back.'), 'good'); },
    ok: () => { const r = o.save(D.slice()); if (r) { sfx('deny'); toast(r, 'bad'); } else { sfx('set'); leaveTo(); } },
    back: () => leaveTo(),
  };
  const leaveTo = () => (o.back ? o.back() : go('title'));
  const off = on(el, h);
  return { leave: () => { off(); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); }, key: (e) => { if (e.key === 'Escape') { sfx('back'); leaveTo(); return true; } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { h.undo(); return true; } } };
}

/* ================= opening cards: face down, one click each, or all together ================= */
export async function reveal(title, cards, fresh = [], extra = '') {
  const seen = {}, d = dialog(`<div class="rv-h"><h1>${title}</h1>${extra}</div><div class="rv ${cards.length > 4 ? 'many' : ''}">${cards.map((id, i) => { const nw = fresh.includes(id) && !seen[id]; seen[id] = 1; return `<button class="rc r-${C(id).rar}" data-i="${i}" style="--i:${i}"><span class="rf">${card(id, { isNew: nw, big: 1 })}</span><span class="rb">${back()}</span><i class="rg"></i></button>`; }).join('')}</div><div class="rv-b"><button class="btn pri lg" data-all>${cards.length ? T('اقلبها كلها', 'Flip them all') : T('متابعة', 'Continue')}</button></div>`, { hard: 1, cls: 'rvd' });
  const B = $$('.rc', d.el), all = $('[data-all]', d.el);
  const flip = (b) => { if (b.classList.contains('on')) { openDetail(cards[+b.dataset.i]); return; } b.classList.add('on'); const r = RO[C(cards[+b.dataset.i]).rar]; sfx(r > 1 ? 'open' : 'flip'); if (B.every((x) => x.classList.contains('on'))) { all.textContent = T('متابعة', 'Continue'); } };
  d.el.addEventListener('click', async (e) => { const b = e.target.closest('.rc'); if (b) flip(b); else if (e.target.closest('[data-all]')) { const L = B.filter((x) => !x.classList.contains('on')); if (!L.length) { sfx('click'); d.close(1); } else for (const x of L) { flip(x); await wait(SET.calm ? 0 : 170); } } });
  d.key = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); all.click(); } };
  return d.done;
}
/* what a finished campaign match or league brought */
export function prizeBar(r, xp0) {
  const l0 = M.levelOf(xp0), l1 = M.plv(S), a = M.needXP(l1), b = M.needXP(l1 + 1), p = l1 >= M.MAXLV ? 100 : ((S.xp - a) / (b - a)) * 100;
  return `<div class="pz"><span>${ic('coin')}<b class="num">+${num(r.cr)}</b>${T('رصيد', 'credits')}</span><span>${ic('star')}<b class="num">+${num(r.xp)}</b>${T('خبرة', 'XP')}</span><div class="lvb"><small>${l1 > l0 ? `<em>${T('ارتقيت!', 'Level up!')}</em> ` : ''}${T('مستوى القائد', 'Commander level')} <b class="num">${l1}</b></small><i class="bar amb"><b style="width:${p}%"></b></i></div></div>`;
}

/* ================= campaign ================= */
export function campaign(el, arg, go) {
  const L = E.OPPS, next = L.find((id) => M.unlocked(S, id) && !M.cleared(S, id)) || L[L.length - 1];
  let cur = arg || next;
  const draw = () => {
    const c = E.COMMANDERS[cur], un = M.unlocked(S, cur), cl = M.cleared(S, cur), pv = M.rewardPreview(S, cur), pr = S.prog[cur] || { w: 0, l: 0 }, dk = [...new Set(E.DECKS[c.deck])].filter((id) => C(id).type !== 'protocol').sort((a, b) => RO[C(b).rar] - RO[C(a).rar] || TO[C(a).type] - TO[C(b).type]).slice(0, 4), ok = M.deckValid(S, S.deck);
    el.innerHTML = `<div class="felt"></div>${hero(...RIDE[cur], un ? '' : 'dim')}${head(T('الحملة', 'Campaign'), purse())}
    <div class="cmpg"><small class="sect">${T(...SECT[c.sector || 0])} · ${T('المواجهة', 'Duel')} <b class="num">${c.n}</b> / 10</small><h1>${esc(oppName(cur))}</h1><p>${esc(doc(cur))}</p>
      <div class="cf"><div><small>${T('الصعوبة', 'Difficulty')}</small><b class="dia">${'◆'.repeat(Math.max(1, Math.round(c.skill * 5)))}<u>${'◆'.repeat(5 - Math.max(1, Math.round(c.skill * 5)))}</u></b></div><div><small>${T('سجلك معه', 'Your record')}</small><b><span class="num">${pr.w}</span> ${T('فوز', 'won')} · <span class="num">${pr.l}</span> ${T('خسارة', 'lost')}</b></div>
      <div><small>${T('جائزة الفوز', 'For a win')}</small><b>${ic('coin')} <span class="num">${pv.cr}</span> · ${ic('star')} <span class="num">${pv.xp}</span> · ${ic('cards')} <span class="num">${pv.cards + (pv.bonus ? 1 : 0)}</span>${pv.bonus ? ` <em class="rar r-${pv.bonus}">${T('منها', 'incl.')} ${K(pv.bonus)}</em>` : ''}</b></div></div>
      <div class="kc">${dk.map((id) => `<div data-id="${id}" data-a="see:${id}" data-snd="flip">${card(id)}</div>`).join('')}</div>
      <div class="row md"><div class="seg">${[[12, T('نقاط', 'Points') + ' 12'], [8, T('نقاط', 'Points') + ' 8'], [16, T('نقاط', 'Points') + ' 16'], ['', T('ثلاث ميكا', 'Three Mechs')]].map(([v, t]) => `<button data-a="mode:${v}" class="${(SET.campPts || '') == v ? 'on' : ''}" ${v ? `data-tip="${T('كل ميكا تنزل تصرف من رصيدك: المستوى 1 نقطتين، والمستوى 2 ثلاثًا، والمستوى 3 خمسًا', 'Each Mech fielded costs points from your pool: 2 for LV1, 3 for LV2, 5 for LV3')}"` : ''}>${t}</button>`).join('')}</div></div>
      <div class="row">${un ? `<button class="btn pri lg" data-a="play">${ic('swords')} ${cl ? T('واجهه مجددًا', 'Fight again') : T('ابدأ المواجهة', 'Fight')}</button>` : `<button class="btn lg" disabled>${ic('lock')} ${T('اهزم من قبله أولًا', 'Beat the one before first')}</button>`}<button class="btn ghost" data-a="deck">${ic('cards')} ${T('مجموعتي', 'My deck')} <b class="num" style="color:${ok ? '#7fe0a8' : '#ff9a4d'}">${S.deck.length}/30</b></button></div></div>
    <nav class="route">${L.map((id, i) => { const u = M.unlocked(S, id), w = M.cleared(S, id), s = E.COMMANDERS[id].sector || 0, first = i === 0 || (E.COMMANDERS[L[i - 1]].sector || 0) !== s; return `${first ? `<em style="--n:${L.filter((x) => (E.COMMANDERS[x].sector || 0) === s).length}">${T(...SECT[s])}</em>` : ''}<button class="nd ${id === cur ? 'on' : ''} ${w ? 'won' : u ? 'open' : 'lock'}" data-a="sel:${id}" style="grid-column:${i + 1}"><i style="background-image:url(art/${id}.webp)"></i><b class="num">${i + 1}</b><span>${w ? ic('check') : u ? '' : ic('lock')}</span></button>`; }).join('')}</nav>`;
    let col = 1; $$('.route em', el).forEach((e) => { const n = +e.style.getPropertyValue('--n'); e.style.gridColumn = `${col} / span ${n}`; col += n; });
  };
  draw();
  const off = on(el, {
    back: () => go('title'), sel: (id) => { cur = id; draw(); }, see: (id) => openDetail(id), deck: () => go('deck', { back: () => go('campaign', cur) }), mode: (v) => { SET.campPts = +v || 0; save(); draw(); },
    play: async () => {
      if (!M.deckValid(S, S.deck)) { sfx('deny'); if (await ask(T('مجموعتك غير مكتملة', 'Your deck is not ready'), T('تحتاج 30 بطاقة تملكها، وفيها ميكا.', 'It needs 30 cards that you own, with at least one Mech.'), T('أصلحها الآن', 'Fix it now'))) go('deck', { back: () => go('campaign', cur) }); return; }
      const { match } = await import('../app.js'), c = E.COMMANDERS[cur], r = await match({ kind: 'campaign', opp: cur, pDeck: S.deck.slice(), eDeck: E.DECKS[c.deck].slice(), points: SET.campPts || 0, theme: THEME[c.sector || 0] });
      const w = r.quit ? 'e' : r.over.winner, xp0 = S.xp, had = L.every((x) => M.cleared(S, x)), z = M.settle(S, cur, w); save();
      await result(r, {});
      await reveal(z.win ? (z.first ? T('منطقة جديدة مفتوحة', 'The way is open') : T('غنائم المواجهة', 'Spoils')) : T('خرجت بشيء', 'Not empty-handed'), z.cards, z.fresh, prizeBar(z, xp0));
      if (!had && L.every((x) => M.cleared(S, x))) await ending();
      go('campaign', z.win && z.first ? undefined : cur);
    },
  });
  return { leave: off, key: (e) => { if (e.key === 'Escape') { sfx('back'); go('title'); return true; } const i = L.indexOf(cur), s = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (s) { const j = i + (isAr() ? -s : s); if (L[j]) { cur = L[j]; sfx('click'); draw(); } return true; } } };
}
async function ending() {
  sfx('win');
  const d = dialog(`<div class="fin-r"></div><i class="fin-p" style="background-image:${large('m_valk')}"></i><i class="fin-w"></i><div class="fin-t"><small>${T('اكتملت الحملة', 'Campaign complete')}</small><h1>${T('سقطت القلعة', 'THE CITADEL FALLS')}</h1><p>${T('هزمت القادة العشرة. الدوري ينتظرك الآن.', 'You beat all ten commanders. The league is next.')}</p><button class="btn pri lg" data-v="ok" autofocus>${T('متابعة', 'Continue')}</button></div>`, { hard: 1, cls: 'fin win' });
  await d.done;
}

/* ================= shop ================= */
const PK = { std: ['حزمة الميدان', 'Field Pack', 'ثلاث بطاقات من كل الأنواع', 'Three cards of any kind', 'm_ronin', 6], dawn: ['حزمة الفجر الحديدي', 'Iron Dawn Pack', 'ثلاث بطاقات من توسعة الفجر الحديدي', 'Three cards from the Iron Dawn expansion', 'm_reaper', 4], mech: ['حزمة الهانجر', 'Hangar Pack', 'ثلاث ميكا', 'Three Mechs', 'm_titan', 0], elite: ['حزمة النخبة', 'Elite Pack', 'أربع بطاقات، كلها نادرة فأعلى', 'Four cards, all Rare or better', 'm_hyperion', 8] };
export function shop(el, tab, go) {
  tab = tab || 'packs';
  const lv = () => M.plv(S);
  const draw = (keep) => {
    const tabs = [['packs', 'crate', T('الحزم', 'Packs')], ['buy', 'cart', T('بطاقات مفردة', 'Single cards')], ['sell', 'recycle', T('بيع الزائد', 'Sell spares')]], top = keep ? $('.gridw', el)?.scrollTop || 0 : 0;
    el.innerHTML = `<div class="felt"></div>${head(T('المتجر', 'Shop'), purse())}<div class="bd sh"><div class="tabs">${tabs.map(([k, i, t]) => `<button class="tab ${k === tab ? 'on' : ''}" data-a="tab:${k}">${ic(i)} ${t}</button>`).join('')}</div>${tab === 'packs' ? `<div class="pks">${M.PACKS.map((p) => { const q = PK[p.id], open = lv() >= p.lv, can = S.cr >= p.price; return `<article class="pk p-${p.id} ${open ? '' : 'lock'}"><div class="foil"><i style="background-image:url(${scene(q[4])});background-position:50% ${q[5]}%"></i><s></s><b>${LOGO}</b><em>${T(q[0], q[1])}</em></div><h3>${T(q[0], q[1])}</h3><p>${T(q[2], q[3])}</p><div class="od">${['Common', 'Rare', 'Epic', 'Legendary'].map((r, i) => (p.w[i] ? `<span class="r-${r}" data-tip="${K(r)}"><i></i>${p.w[i]}%</span>` : '')).join('')}</div>${open ? `<button class="btn pri ${can ? '' : 'dis'}" data-a="pack:${p.id}" data-why="${can ? '' : T(`ينقصك ${num(p.price - S.cr)} رصيد. تكسبه من الحملة والدوري.`, `You need ${num(p.price - S.cr)} more credits. Earn them in the campaign and the league.`)}">${ic('coin')} <b class="num">${p.price}</b> ${T('افتحها', 'Open')}</button>` : `<button class="btn" disabled>${ic('lock')} ${T('مستوى', 'Level')} <b class="num">${p.lv}</b></button>`}</article>`; }).join('')}</div>` : `${filters('shop')}<div class="gridw scroll"><div class="grid cg"></div></div>`}</div>`;
    if (tab !== 'packs') { grid(); $('.gridw', el).scrollTop = top; }
  };
  const grid = () => {
    const sell = tab === 'sell', ids = sell ? Object.keys(S.col).filter((id) => C(id) && M.sellable(S, id) > 0) : M.allCards().map((c) => c.id), L = pick('shop', ids);
    $('.cg', el).innerHTML = L.length ? L.map((id) => { const need = M.UNLOCK_LV[C(id).rar], open = lv() >= need, p = sell ? M.sellPrice(id) : M.cardPrice(id), can = sell || (open && S.cr >= p); return `<div class="cw ${sell || open ? '' : 'no'}"><div data-id="${id}" data-a="see:${id}" data-snd="flip">${card(id)}</div><div class="bu"><small>${sell ? T('زائد', 'Spare') + ' ' + M.sellable(S, id) : T('عندك', 'Own') + ' ' + M.own(S, id)}</small>${sell || open ? `<button class="btn sm ${sell ? '' : 'pri'} ${can ? '' : 'dis'}" data-a="${sell ? 'sell' : 'buy'}:${id}" data-why="${T('رصيدك لا يكفي', 'Not enough credits')}">${sell ? '+' : ''}<b class="num">${p}</b> ${ic('coin')}</button>` : `<span class="lk">${ic('lock')} ${T('مستوى', 'LV')} ${need}</span>`}</div></div>`; }).join('') : `<p class="none">${sell ? T('لا بطاقات زائدة عن مجموعتك.', 'No cards to spare beyond your deck.') : T('لا بطاقات بهذه المرشحات.', 'No cards match these filters.')}</p>`;
  };
  filters('shop'); draw(); wireFilters(el, 'shop', () => { if (tab !== 'packs') grid(); });
  const off = on(el, {
    back: () => go('title'), tab: (t) => { tab = t; draw(); }, see: (id) => openDetail(id),
    pack: async (id) => { const r = M.buyPack(S, id); if (!r.ok) return; save(); sfx('coin'); const b = $(`.p-${id} .foil`, el); if (b && !SET.calm) { b.classList.add('tear'); await wait(520); } await reveal(T(PK[id][0], PK[id][1]), r.cards, r.fresh); draw(); },
    buy: (id) => { const r = M.buyCard(S, id); if (r.ok) { save(); sfx('coin'); toast(`${esc(N(id))}: ${T('أضيفت إلى بطاقاتك', 'added to your cards')}`, 'good'); draw(1); } },
    sell: (id) => { const p = M.sellPrice(id), r = M.sellCard(S, id); if (r.ok) { save(); sfx('coin'); toast(`+${p} ${T('رصيد', 'credits')}`, 'good'); draw(1); } },
  });
  return { leave: off, key: escBack(go) };
}

/* ================= codex and manual ================= */
const MAN = [
  ['trophy', 'كيف تفوز', 'How to win', 'في نمط النقاط، وهو الأساسي، لكل لاعب 12 نقطة، وكل ميكا تنزل تصرف منها: المستوى 1 نقطتين، والمستوى 2 ثلاثًا، والمستوى 3 خمسًا. يخسر من تسقط ميكاه ولا نقاط عنده لغيرها. وفي نمط ثلاث ميكا يخسر من تسقط له ثلاث. وفي النمطين يخسر من تسقط ميكاه ولا بديل لها.', 'In the points mode, the main one, each side has 12 points and every Mech fielded costs some of them: 2 for LV1, 3 for LV2, 5 for LV3. You lose when a Mech falls with no points left for another. In the three-Mech mode you lose when three have fallen. In both, you lose when a Mech falls and nothing can replace it.'],
  ['alert', 'الإنزال الطارئ', 'Emergency drop', 'إن سقطت ميكاك في أدوارك العشرة الأولى ولا بديل في يدك ولا في الهانجر، فلا تخسر ما دامت في مجموعتك ميكا. في دورك التالي تسحب بطاقتك المعتادة، فإن لم تكن ميكا سُحبت بطاقات علنًا حتى أول ميكا. في أول 5 أدوار تنزل بكامل طاقتها، وبعد الدور 5 تنزل بطاقة 75%. يرى خصمك كل ما سُحب، ثم تعود البطاقات الأخرى إلى مجموعتك وتُخلط.', 'If your Mech falls in your first ten turns with no replacement in your hand or hangar, you do not lose while your deck still holds a Mech. On your next turn you draw as usual, and if that is no Mech, cards are drawn face-up until the first Mech appears. In your first 5 turns it arrives at full energy; after turn 5 it arrives at 75% energy. Your opponent sees every card drawn, and the others go back into your deck, which is shuffled.'],
  ['recycle', 'تعويض المتأخر', 'Catch-up', 'إن خسرت في ميكاك الساقطة أكثر مما خسر خصمك، جاء البديل ومعه عون. سقوط ميكا من المستوى 2 يعيد إلى يدك قطعة من الخردة ويسحب لك بطاقة، وسقوط ميكا من المستوى 3 يعطيك ضعف ذلك. القاعدة نفسها لخصمك. تُحسب الخسارة بالنقاط في نمط النقاط، وبعدد الميكا في نمط ثلاث ميكا.', 'If you have lost more in fallen Mechs than your opponent, help comes with the replacement. When an LV2 Mech falls, one piece of gear returns from your scrap and you draw one card. When an LV3 falls you get twice that. The same rule serves your opponent. Losses count in points in the points mode, and in Mechs in the three-Mech mode.'],
  ['hourglass', 'الدور', 'A turn', 'تسحب بطاقة، وتشحن ميكاك إن كانت مطفأة، ثم تختار الوضعية. الإعداد: تُنزل الميكا وتركّب العتاد. القتال: هجوم واحد. وقبل أن تنهي الدور لك أن تأمر بإطفائها في دورك القادم. اليد لا تزيد على عشر بطاقات.', 'Draw a card, recharge if your Mech is offline, then choose a stance. Main: field a Mech, install gear. Combat: one attack. Before you end the turn you may order a shutdown for your next one. A hand holds at most ten cards.'],
  ['mech', 'الميكا', 'Mechs', 'ميكا واحدة تقاتل، وخلفها هانجر فيه ميكا احتياط. مستوى الميكا يحدد مستوى السلاح والدرع الذي تحمله، ولكل هيكل عدد من خانات السلاح والدرع والنظام. ميكا في يدك يمكن أن تصير نواة دعم تُلحم بالمقاتلة، أو تُضحى بها لتنفيذ أمرها.', 'One Mech fights, with reserves behind it in the hangar. A Mech\'s level sets the level of the weapons and armor it can carry, and each chassis has its own weapon, armor and system bays. A Mech in your hand can also be welded to the fighter as a Support Core, or sacrificed to issue its Order.'],
  ['link', 'خانتا الهانجر', 'The two hangar bays', 'خانة الدعم: الميكا فيها تعطي أثر فئتها. الثقيلة تصلح نقطة هيكل كل دور حتى 5، والاستطلاع تجعل إخفاء الدرع أو استبداله أرخص 1 وتطفئ قطاعًا آمنًا من رادار الخصم، والهجومية تزيد أول ضربة في دورك 1. خانة الإنزال: لا تعطي أثرًا، لكن الميكا التي تنزل منها تبدأ بحاجز يمتص نقطتين وبطاقة إضافية 2. إذا امتلأت الخانتان بفئة واحدة زادت الطاقة القصوى لميكاك 1، وإذا كانتا من فئتين صارت أول ترقية مدفوعة تركّبها في دورك (سلاح أو درع أو نظام) أرخص 1. وعند صرف آخر نقطة يُغلق الهانجر، وتفكَّك كل ميكا مركونة فيه لتعطي المقاتلة +2 هيكل و+2 طاقة. مثال: رصيدك 3، وأنزلت ميكا من المستوى 2 وفي الهانجر ميكا أخرى: تنزل ميكاك بهيكل أعلى 2 وطاقة أعلى 2.', 'Support Bay: the Mech in it lends the effect of its class. A tank repairs 1 hull a turn, up to 5; a recon makes hiding or refitting a plate cost 1 less and puts out one safe sector of the enemy radar; an assault adds 1 to your first hit each turn. Launch Bay: it lends nothing, but a Mech that launches from it starts with a 2-point barrier and 2 extra energy. With both bays full, two Mechs of one class give yours +1 maximum energy, and two different classes make the first paid upgrade you install each turn (weapon, armor or system) cost 1 less. When your last point is spent the hangar closes, and every Mech parked in it is stripped to give the fighter +2 hull and +2 energy. Example: with 3 points left you field an LV2 Mech while another waits in the hangar: yours comes down with 2 more hull and 2 more energy.'],
  ['bolt', 'الطاقة وإعادة التشغيل', 'Energy and Reboot', 'كل هجوم يدفع كلفته كاملة: سلاح أو رشقة أو التحام لا تكفيه الطاقة لا يُستعمل. ولا تشحن الميكا إلا وهي مطفأة. تنطفئ في بداية دورك في حالين: وصلت طاقتها إلى الصفر، أو أمرت بإطفائها قبل أن تنهي دورك السابق. تشحن فورًا ولا تهاجم في ذلك الدور، ثم تشحن ثانية في بداية الذي يليه، وتختار أن تعود أو تواصل الشحن. وإن امتلأت عادت وحدها. الأمر يراه خصمك، ولا رجعة فيه بعد إنهاء الدور. وينتظر إن كان عليها قفل حراري، ويسقط إن امتلأ المفاعل أو سقطت الميكا. ولا يسحب شيء طاقة ميكا مطفأة تشحن.', 'Every attack pays its full cost: a weapon, salvo or melee strike that the energy does not cover cannot be used. A Mech only recharges while it is offline. It goes offline at the start of your turn in two cases: its energy has reached zero, or you ordered a shutdown before ending your last turn. It charges at once and does not attack that turn, charges again at the start of the next, and then you choose to come back or keep charging. Once full, it comes back by itself. Your opponent sees the order, and it stands once the turn has ended. It waits out a Heat Lock, and lapses if the reactor fills up or the Mech falls. Nothing drains a Mech that is offline and charging.'],
  ['swords', 'الهجوم والرشق المزدوج', 'Attacking and Dual Salvo', 'اختر سلاحًا وصفيحة من دروع الخصم. ودروع الرد التي يُكتب عليها «عن كل طلقة» ترد على كل طلقة تصيبها، فالرشقة من 3 طلقات قد توقظها 3 مرات. الحاجز والشرك يمتصّان أولًا، ثم الصفيحة المستهدفة، والزائد يتسرب إلى الهيكل. وإذا تحطمت صفيحة وقعت صدمة الاختراق: يخسر كل سلاح على تلك الميكا طلقة، وتركيب درع جديد في خانتها يكلف +1 طاقة. الاختراق (Pierce) يتجاوز الدروع إلى الهيكل مباشرة. الرشقة المزدوجة: تطلق سلاحين جاهزين معًا من المستوى 1 أو 2 (المستوى 3 بأمر «رشقة طارئة» فقط) إذا كفت طاقتك لهما، ويُحسب كل سلاح هجومًا مستقلًا أمام وضعية الدفاع. الالتحام لا يحتاج سلاحًا، كلفته طاقتان وضرره الأساسي 4 (+2 للهياكل الثقيلة). وفي آخر طلقة لأي سلاح يمكنك المخاطرة بالشحن الزائد عبر رادار 50% (3 قطاعات تضاعف الضرر، و3 ترتد بنقطتين على هيكلك).', 'Choose a weapon and one of the enemy plates. Reactive plates that say "every shot" answer each shot that hits them, so a burst of 3 can wake them 3 times. Barriers and decoys soak first, then the targeted plate, and overflow spills to the hull. When a plate breaks, Breach Shock strips 1 round from every weapon on that Mech and new armor in that slot costs +1 NRG. Pierce skips plates to hit bare hull. Dual Salvo: fires two ready LV1–LV2 weapons together (LV3 only via Emergency Salvo) if your reactor pays for both; each weapon counts as its own attack against Aegis. Basic melee needs no weapon, costs 2 NRG, and deals 4 base damage (+2 on heavy frames). On a weapon\'s last round you may trigger an Overcharge Gamble on a 50% radar (3 sectors double damage, 3 deal 2 recoil).'],
  ['shield', 'الوضعيات', 'Stances', 'لكل وضعية موقف تفيد فيه، وثمن. وعلى شريط هيكل الميكا علامة بنصفه، وعليها رقمه. الهجوم: كل طلقة لك أقوى بمستوى الميكا، وبـ2 فوقه ما دام الهيكل فوق العلامة. ثمنه: كل إطلاق أغلى بنقطة طاقة، وأول طلقة عليك أقوى بـ1 على ميكا المستوى 1، وبـ4 على المستويين 2 و3. الدفاع: يخصم 2 من كل هجوم عليك، مرة واحدة مهما تعددت طلقاته، وتمر من كل طلقة نقطة على الأقل. وكل سلاح في الرشقة المزدوجة هجوم. وإن نزل الهيكل إلى العلامة أو تحتها، خصم 4 بدل 2، وأصلح الهيكل في آخر دورك: 6 للثقيلة، و5 للهجومية، و4 للاستطلاع، إلى العلامة لا أكثر. ثمنه: كل طلقة لك أضعف بـ1، ولا التحام إلا للميكا الهجومية. المراوغة: حول الميكا رادار من 6 قطاعات، قطاعان آمنان ما دام الهيكل فوق العلامة وبلا دروع، وإلا فواحد (ولميكا الاستطلاع قطاع إضافي عند وجود وحدة مقلوبة). إن توقف شعاع المهاجم عند قطاع آمن انحرف الهجوم كله. ثمنها: شحن المفاعل أقل بـ3. الوضعية تبقى حتى تغيّرها.', 'Each stance has a moment when it pays, and a price. The hull bar of a Mech has a mark at half, with its figure. Assault: each of your shots hits harder by the Mech\'s level, and by 2 more while the hull is above the mark. Its price: each firing costs 1 more energy, and the first shot on you hits 1 harder at LV1 and 4 harder at LV2–3. Aegis: takes 2 off each attack on you, once however many shots it has, and at least 1 of each shot gets through. Each weapon of a dual salvo is an attack. With the hull at the mark or below it takes 4, and mends at turn end: 6 heavy, 5 assault, 4 recon, up to the mark. Its price: own shots −1, no melee except assault frames. Evasive: a 6-sector radar surrounds the Mech; 2 sectors safe above half hull with no plates, else 1 (+1 for Recon with a hidden module). Deflects the whole attack on a safe stop. Its price: reactor recharge −3. A stance stays until changed.'],
  ['eyeoff', 'المقلوب والمكشوف', 'Face-down and face-up', 'الدرع يُركّب مكشوفًا مجانًا، وإخفاؤه بنقطة طاقة. والسلاح في خانة فارغة مجاني مكشوفًا أو مقلوبًا. والنظام يعمل فورًا بكلفته إن رُكّب مكشوفًا، وإن رُكّب مقلوبًا عمل في بداية دورك التالي ودفعها حينها (وأنظمة الردّ المركّبة مقلوبة تكلّف طاقة أقل بـ1 عند التفعيل من اليد). البطاقة المقلوبة لا يعرفها خصمك حتى تُستعمل أو تُصاب أو يكشفها. والبروتوكول يُشغّل من يدك، أو يُوضع فخًا ينتظر لحظته.', 'A plate goes on face-up for free, and hiding it costs 1 energy. A weapon in an empty bay is free either way. A system installed face-up works at once for its cost; face-down, it starts on your next turn and pays then (face-down Reaction systems cost 1 less NRG to trigger than from hand). The enemy cannot read a face-down card until it is used, hit or revealed. A protocol runs from your hand, or is set as a trap that waits for its moment.'],
  ['flame', 'العلل والشلل', 'Statuses and Stun', 'حين يصل ضرر إلى الهيكل العاري تترك الضربة أثر فصيلتها: الطاقة تترك قفلًا حراريًا (يمنع الشحن وإعادة التشغيل)، والمقذوفات تشوّش الأنظمة (تكشف كل البطاقات المقلوبة والهانجر)، والالتحام يسبّب الشلل: يختار المهاجم خانة سلاح أو نظام فتتعطل دورًا كاملًا. ووجود أي صفيحة درع قائمة يحمي خانات السلاح من الشلل (غطاء الترسانة)، فلا يُشلّ حينها إلا النظام. وقد تترك أسلحة خاصة تآكلًا (نزيف هيكل لدورين) أو تجميدًا (+1 كلفة للهجوم القادم).', 'When damage reaches bare hull, the weapon leaves its brand: Energy applies Heat Lock (blocks charging and Reboot), Ballistic triggers System Jamming (reveals all hidden cards and the hangar), and Melee applies Module Stun: the attacker chooses a weapon or system bay to disable for a turn. Any standing armor plate shields weapon bays from stun (Arsenal Cover), leaving only system bays vulnerable. Special weapons may also inflict Corrosion or Cryo (+1 NRG on the next attack).'],
  ['star', 'الإنهاك الأقصى', 'Overdrive', 'حين يصل الهيكل إلى 30% أو أقل (مع تجاهل الكسر، مثل 20 ← 6، و30 ← 9؛ والرقم مطبوع بالذهبي على شريط الهيكل) تدخل الميكا الإنهاك الأقصى: تزول عللها وتُفتح ضربتها القصوى مرة واحدة.', 'At 30% hull or less (rounded down, e.g. 20 → 6, 30 → 9; shown in gold on the hull bar), a Mech enters Overdrive: its statuses clear and its Ultimate unlocks, once.'],
  ['cards', 'بناء المجموعة والأوراق المسموحة', 'Deck building and limits', 'حجم المجموعة 30 بطاقة بالضبط، منها ميكا واحدة على الأقل. الحد الأقصى للنسخ المتشابهة من البطاقة نفسها حسب مستواها (أو ندرتها): المستوى 1 / الشائعة 3 نسخ، المستوى 2 / النادرة والملحمية نسختان، المستوى 3 / الأسطورية نسخة واحدة. التوزيع الموصى به في الحملة والمباراة السريعة — والإلزامي في الدوري: 10–11 ميكا، 8–9 أسلحة، 5–6 دروع، و4–5 أنظمة وبروتوكولات (بحد أقصى بروتوكولين). وأثناء اللعب لا تحمل الميكا سلاحًا أو درعًا أعلى من مستواها.', 'A deck must hold exactly 30 cards with at least one Mech. Maximum copies of the same card depend on level/rarity: LV1 (Common) up to 3 copies, LV2 (Rare/Epic) up to 2 copies, LV3 (Legendary) 1 copy. Recommended for Campaign/Quick Duel — and mandatory in League: 10–11 Mechs, 8–9 Weapons, 5–6 Armor plates, and 4–5 Systems & Protocols (max 2 Protocols). In play, a Mech cannot mount weapons or armor above its own level.'],
];
export function openManual() {
  const i = isAr() ? 0 : 1;
  return dialog(`<h2>${T('قواعد اللعب', 'Rules manual')}</h2><div class="rules-m scroll">${MAN.map(([k, a, b, da, db]) => `<div class="r-it"><h3>${ic(k)} ${i ? b : a}</h3><p>${i ? db : da}</p></div>`).join('')}</div><div class="row end" style="margin-top:1.2rem"><button class="btn pri" data-v="">${T('إغلاق', 'Close')}</button></div>`, { cls: 'tall' }).done;
}
export function codex(el, tab, go) {
  tab = tab || 'cards';
  const draw = () => {
    const tabs = [['cards', 'cards', T('البطاقات', 'Cards')], ['rules', 'book', T('قواعد اللعب', 'The rules')], ['terms', 'list', T('المصطلحات', 'Terms')], ['foes', 'mask', T('القادة', 'Commanders')]], i = isAr() ? 0 : 1, all = M.allCards(), have = all.filter((c) => M.own(S, c.id)).length;
    el.innerHTML = `<div class="felt"></div>${head(T('الموسوعة والدليل', 'Codex and manual'), `<span>${ic('cards')} <b class="num">${have}/${all.length}</b> ${T('في مجموعتك', 'collected')}</span>`)}<div class="bd sh"><div class="tabs">${tabs.map(([k, g, t]) => `<button class="tab ${k === tab ? 'on' : ''}" data-a="tab:${k}">${ic(g)} ${t}</button>`).join('')}<button class="tab tl" data-a="learn">${ic('play')} ${T('مباراة تعليمية', 'Training match')}</button></div>${
      tab === 'cards' ? `${filters('codex')}<div class="gridw scroll"><div class="grid cg"></div></div>`
      : tab === 'rules' ? `<div class="mn scroll">${MAN.map(([g, a, e, ta, te]) => `<article class="pan"><h3>${ic(g)} ${T(a, e)}</h3><p>${T(ta, te)}</p></article>`).join('')}</div>`
      : tab === 'terms' ? `<div class="mn scroll">${Object.values(GLOSS).map((g) => `<article class="pan"><h3>${esc(g[i])}</h3><p>${esc(g[2 + i])}</p></article>`).join('')}</div>`
      : `<div class="fo scroll">${[...E.OPPS, 'warden'].map((id) => `<article class="pan"><i style="background-image:url(${scene(RIDE[id][0])});background-position:50% ${RIDE[id][1]}%"></i><div><h3>${esc(oppName(id))}</h3><small class="dia">${'◆'.repeat(Math.max(1, Math.round(E.COMMANDERS[id].skill * 5)))}</small><p>${esc(doc(id))}</p></div></article>`).join('')}</div>`}</div>`;
    if (tab === 'cards') grid();
  };
  const grid = (top) => { const L = pick('codex', M.allCards().map((c) => c.id)); $('.cg', el).innerHTML = L.map((id) => `<div class="cw ${M.own(S, id) ? '' : 'gh0'}" data-id="${id}" data-a="see:${id}" data-snd="flip">${card(id)}</div>`).join('') || `<p class="none">${T('لا بطاقات بهذه المرشحات.', 'No cards match these filters.')}</p>`; if (top) $('.gridw', el).scrollTop = 0; };
  filters('codex'); draw(); wireFilters(el, 'codex', () => tab === 'cards' && grid(1));
  const off = on(el, { back: () => go('title'), tab: (t) => { tab = t; draw(); }, see: (id) => openDetail(id), learn: () => go('learn') });
  return { leave: off, key: escBack(go) };
}
