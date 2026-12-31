/* The gauntlet league: 12 commanders, 5 days, 3 rounds a day, two cut every evening. Rules live in meta/league.js. */
import * as E from '../engine/index.js';
import { $, $$, K, N, S, T, ask, dialog, esc, ic, isAr, num, on, save, sfx, toast } from './core.js';
import { art, card, large, openDetail, pos } from './card.js';
import { oppName } from './battle.js';
import { head, result } from './menu.js';
import { RIDE, doc, prizeBar, reveal } from './meta.js';
import * as L_ from '../meta/league.js';
import * as M from '../meta/campaign.js';
const { LG } = L_, { C } = E;
const PERK = { nrg: ['التشغيل البارد', 'Cold Start', 'bolt', 'أول ميكا لك تنزل بطاقة إضافية +1.', 'Your first Mech takes the field with +1 energy.'], cmdFree: ['تفويض ميداني', 'Field Authorization', 'flag', 'أول أمر في كل مباراة مجاني، وتعود الميكا إلى يدك.', 'Your first Order each match costs nothing: the Mech goes back to your hand.'], barrier: ['حاجز الاحتياط', 'Reserve Barrier', 'barrier', 'كل ميكا احتياط تنزل بحاجز من 3 نقاط.', 'Every reserve Mech arrives with a 3 point barrier.'], radar: ['رادار عميق', 'Deep Radar', 'radar', 'دروع الخصم مكشوفة لك من أول دور.', 'Enemy armor plates are revealed to you from turn one.'] };
const WHY = { 'FIRST WIN OVER THEM': ['أول فوز عليه', 'First win over them'], UPSET: ['فوز على الأعلى ترتيبًا', 'Upset'], 'DEFENSIVE STAND': ['دفاع ناجح عن التحدي', 'Defended the challenge'] };
const LAB = (r) => (r === 1 ? T('بطل الدوري', 'LEAGUE CHAMPION') : r === 2 ? T('الوصيف', 'RUNNER-UP') : r <= 4 ? T('المربع الذهبي', 'GOLDEN SQUARE') : T('خرجت من الدوري', 'ELIMINATED'));
const nameOf = (id) => (id === 'p' ? T('أنت', 'You') : esc(oppName(id)));
const face = (id) => `<i class="lf" style="background-image:url(art/${id === 'p' ? 'player' : id}.webp)"></i>`;

export function league(el, arg, go) {
  let busy = 0, dead = 0, msg = arg && arg.msg;
  const L = () => S.lg;
  const start = () => {
    const b = S.lgb;
    el.innerHTML = `<div class="felt"></div><div class="hrs"><i class="hr" style="background-image:${large('m_colossus')};background-position:50% 4%"></i></div><i class="hr-l"></i>${head(T('الدوري', 'League'), '')}
    <div class="cmpg lgs"><small class="sect">${T('اثنا عشر قائدًا · خمسة أيام · بطل واحد', 'Twelve commanders · five days · one champion')}</small><h1>${T('دوري القلعة', 'The Citadel League')}</h1>
    <ul><li>${ic('cards')}<span>${T('تبدأ بمجموعة عشوائية من 40 بطاقة، لا بمجموعتك في الحملة.', 'You start from a random pool of 40 cards, not from your campaign deck.')}</span></li><li>${ic('swords')}<span>${T('ثلاث مباريات كل يوم، وتختار من تتحداه. الفوز النظيف 3 نقاط.', 'Three matches a day, and you choose who to challenge. A clean win is 3 points.')}</span></li><li>${ic('cart')}<span>${T('نقاطك في الجدول هي مالك في سوق المساء، فاصرف بحساب.', 'Your table points are also your money in the evening market. Spend with care.')}</span></li><li>${ic('skullcore')}<span>${T('يخرج آخر اثنين كل مساء، واليوم الخامس للمربع الذهبي.', 'The bottom two leave every evening. Day five is the Golden Square.')}</span></li></ul>
    ${b && b.runs ? `<p class="lgr">${T('شاركت', 'Runs')} <b class="num">${b.runs}</b> · ${T('أفضل مركز', 'Best place')} <b class="num">${b.best}</b> · ${T('بطولات', 'Titles')} <b class="num">${b.champs}</b></p>` : ''}
    <div class="row"><button class="btn pri lg" data-a="new:points:12">${ic('trophy')} ${T('ابدأ: نقاط', 'Start: points')} <b class="num">12</b></button>${[8, 16].map((n) => `<button class="btn lg" data-a="new:points:${n}">${T('نقاط', 'Points')} <b class="num">${n}</b></button>`).join('')}<button class="btn lg" data-a="new:classic">${T('ثلاث ميكا', 'Three Mechs')}</button></div></div>`;
  };
  const table = () => {
    const l = L(), al = l.phase === 'done' ? l.final : [...L_.lgStand(l), ...Object.keys(l.out).sort((x, y) => l.out[y].day - l.out[x].day || l.out[x].pos - l.out[y].pos)], el2 = l.phase === 'play' && l.ch && !l.ch.set && !l.ch.offer ? L_.lgEligible(l) : [], cutAt = l.phase === 'play' && l.day < LG.DAYS ? l.alive.length - LG.CUT : -1;
    return `<section class="pan tb"><div class="tb-h"><span>#</span><span></span><span>${T('القائد', 'Commander')}</span><span>${T('نقاط', 'Pts')}</span><span>${T('تحطيم', 'Kills')}</span><span>${T('ف-ت-خ', 'W-D-L')}</span><span></span></div>${al.map((id, i) => { const t = l.table[id], o = l.phase !== 'done' && l.out[id], can = el2.includes(id); return `${i === cutAt ? `<div class="ctl">${T('يخرج من هنا الليلة', 'Out tonight')}</div>` : ''}<div class="tr ${id === 'p' ? 'me' : ''} ${o ? 'out' : ''} ${can ? 'can' : ''}"><b class="num">${i + 1}</b>${face(id)}<span class="tn">${nameOf(id)}</span><b class="num pt4">${t.pts}</b><span class="num">${t.kills}</span><span class="num" dir="ltr">${t.w}-${t.d}-${t.l}</span><span>${can ? `<button class="btn sm pri" data-a="ch:${id}">${T('واجهه', 'Challenge')}</button>` : o ? T('خرج', 'Out') : l.ch && l.ch.asked.includes(id) && l.phase === 'play' ? `<small>${T('رفض', 'Declined')}</small>` : ''}</span></div>`; }).join('')}</section>`;
  };
  const dots = () => { const l = L(); return `<div class="dy">${[1, 2, 3, 4, 5].map((d) => `<div class="${d < l.day || l.phase === 'done' ? 'ok' : d === l.day ? 'now' : ''}"><b>${d < 5 ? T('اليوم', 'Day') + ` <span class="num">${d}</span>` : T('النهائي', 'Final')}</b><i>${[0, 1, 2].map((r) => `<u class="${d < l.day || l.phase === 'done' || (d === l.day && r < l.round) || (d === l.day && l.phase !== 'play') ? 'on' : d === l.day && r === l.round ? 'cur' : ''}"></u>`).join('')}</i></div>`).join('')}</div>`; };
  const side = () => {
    const l = L();
    if (l.phase === 'play') {
      const ch = L_.lgBeginRound(l), pr = L_.lgPlayerPair(l), r = T(['الأولى', 'الثانية', 'الثالثة'][l.round], ['1', '2', '3'][l.round]), last = l.log.slice(-6).filter((e) => e.a !== 'p' && e.b !== 'p').slice(-4);
      const hint = last.length ? `<div class="lgx"><h4>${T('آخر النتائج', 'Latest results')}</h4>${last.map((e) => `<div><span>${nameOf(e.a)}</span><b class="num" dir="ltr">${isAr() ? `${e.kb} - ${e.ka}` : `${e.ka} - ${e.kb}`}</b><span>${nameOf(e.b)}</span></div>`).join('')}</div>` : '';
      if (busy) return `<div class="bz"><span class="spin"></span><h2>${T('بقية المباريات تجري الآن', 'The other matches are being played')}</h2><i class="bar amb"><b id="lp" style="width:2%"></b></i></div>`;
      if (ch.set && pr) { const o = pr.a === 'p' ? pr.b : pr.a, R = RIDE[o], how = { accepted: ch.defend ? T('قبلتَ تحديه. الفوز يزيدك نقطة.', 'You took the challenge. A win is worth one more point.') : T('قبل التحدي.', 'They accepted.'), assigned: T('عُيّن لك هذا الخصم.', 'You were assigned this opponent.') }[ch.how] || ''; return `<div class="vs"><i style="background-image:${large(R[0])};background-position:50% ${R[1]}%"></i><div><small>${T('الجولة', 'Round')} ${r} · ${how}</small><h2>${nameOf(o)}</h2><p>${esc(doc(o))}</p></div></div>${hint}<div class="row"><button class="btn pri lg grow" data-a="play">${ic('swords')} ${T('ابدأ المباراة', 'Start the match')}</button><button class="btn lg" data-a="deck">${ic('cards')} ${T('مجموعتي', 'My deck')}</button></div>`; }
      if (ch.offer) { const o = ch.offer, R = RIDE[o]; return `<div class="vs"><i style="background-image:${large(R[0])};background-position:50% ${R[1]}%"></i><div><small>${T('جاءك من يتحداك', 'A challenge has arrived')}</small><h2>${nameOf(o)}</h2><p>${T('إن قبلت وفزت أخذت نقطة إضافية. وإن رفضت تختار خصمك بنفسك.', 'Accept and win for an extra point. Decline and you choose your own opponent.')}</p></div></div>${hint}<div class="row"><button class="btn pri lg grow" data-a="acc">${T('أقبل التحدي', 'Accept')}</button><button class="btn lg" data-a="dec">${T('أرفض', 'Decline')}</button></div>`; }
      const bm = [...new Set(l.decks.p)].filter((id) => C(id).type === 'mech').sort((a, b) => L_.lgVal(C(b)) - L_.lgVal(C(a)))[0];
      return `<div class="vs sm"><i style="background-image:${large(bm)};background-position:50% 8%"></i></div><div class="pc"><small>${T('الجولة', 'Round')} ${r}</small><h2>${T('اختر من تتحداه', 'Choose who to challenge')}</h2><p>${T('تتحدى من حولك في الترتيب، مرة واحدة في اليوم. الأعلى منك يقبل غالبًا، والأدنى قد يرفض. بعد ثلاث مرات رفض يُعيّن لك خصم.', 'You can challenge those near you in the table, once a day each. Higher ones usually accept, lower ones may refuse. After three refusals you are assigned someone.')}</p></div>${hint}<div class="row"><button class="btn lg" data-a="deck">${ic('cards')} ${T('مجموعتي', 'My deck')}</button></div>`;
    }
    if (l.phase === 'shop') return `<div class="mk"><div class="mk-h"><div><small>${T('مساء اليوم', 'Evening of day')} <span class="num">${l.day}</span></small><h2>${T('سوق الهانجر', 'Hangar market')}</h2></div><span class="pu"><b class="num">${l.table.p.pts}</b> ${T('نقطة', 'points')}</span></div>
      <div class="mk-g">${l.stock.map((s, i) => `<div class="${s.sold ? 'sold' : ''}"><div data-a="see:${s.id}" data-snd="flip" data-id="${s.id}">${card(s.id)}</div><button class="btn sm pri" data-a="buy:${i}" ${s.sold ? 'disabled' : ''}>${s.sold ? T('اشتريتها', 'Bought') : `<b class="num">${s.price}</b> ${T('نقاط', 'pts')}`}</button></div>`).join('')}</div>
      <h4>${T('عقود لمباريات الغد', 'Contracts for tomorrow')}</h4><div class="pk4">${Object.entries(LG.PERKS).map(([k, p]) => `<button class="${l.perksNext[k] ? 'on' : ''}" data-a="perk:${k}" ${l.perksNext[k] ? 'disabled' : ''}>${ic(PERK[k][2])}<span><b>${T(PERK[k][0], PERK[k][1])}</b><small>${T(PERK[k][3], PERK[k][4])}</small></span><em class="num">${l.perksNext[k] ? ic('check') : p.price}</em></button>`).join('')}</div></div>
      <div class="row"><button class="btn pri lg grow" data-a="next">${l.day + 1 === LG.DAYS ? T('إلى المربع الذهبي', 'To the Golden Square') : T('إلى اليوم التالي', 'To the next day')} ${ic('fwd')}</button><button class="btn lg" data-a="deck">${ic('cards')} ${T('مجموعتي', 'My deck')}</button></div>`;
    if (l.phase === 'elim') return busy ? `<div class="bz"><span class="spin"></span><h2>${T('الدوري يُكمل بدونك', 'The league plays on without you')}</h2><i class="bar amb"><b id="lp" style="width:2%"></b></i></div>` : `<div class="pc"><h2>${T('خرجت الليلة', 'You are out tonight')}</h2><p>${T('كنت من آخر اثنين في الجدول. يُكمل الدوري مبارياته لتعرف البطل، ثم تستلم جائزتك.', 'You were in the bottom two. The league plays its remaining matches to find the champion, then you collect your prize.')}</p></div><div class="row"><button class="btn pri lg grow" data-a="rest">${T('أكمل الدوري واعرف البطل', 'Play it out')}</button></div>`;
    const z = L_.lgPrize(l), ch = l.final[0], R = RIDE[ch];
    return `<div class="vs"><i style="background-image:${large(R[0])};background-position:50% ${R[1]}%"></i><div><small>${T('البطل', 'Champion')}</small><h2>${nameOf(ch)}</h2></div></div><div class="pc"><h2>${LAB(l.rank)}</h2><p>${T('مركزك النهائي', 'Your final place')}: <b class="num">${l.rank}</b> / 12</p><p>${ic('coin')} <b class="num">${z.cr}</b> · ${ic('star')} <b class="num">${z.xp}</b> · ${z.cards.map((c) => K(c)).join(' + ')}</p></div><div class="row"><button class="btn pri lg grow" data-a="prize">${ic('trophy')} ${T('استلم الجائزة', 'Collect the prize')}</button></div>`;
  };
  const draw = () => {
    if (dead) return;
    if (!L()) return start();
    const top = $('.tb', el)?.scrollTop || 0, sd = side(); save();
    el.innerHTML = `<div class="felt"></div>${head(T('الدوري', 'League') + (L().mode === 'points' ? ` · ${T('نقاط', 'points')} ${L().ptsMax}` : ''), L().phase === 'done' ? '' : `<button class="btn ghost sm" data-a="drop">${T('انسحاب من الدوري', 'Leave the league')}</button>`)}<div class="bd lg4 ${L().phase === 'shop' ? 'ev' : ''}">${dots()}${table()}<aside class="pan sd">${sd}</aside></div>`;
    $('.tb', el).scrollTop = top;
  };
  const prog = (n, of) => { const b = $('#lp', el); if (b) b.style.width = Math.min(100, (n / of) * 100) + '%'; };
  const others = async () => {
    const l = L(); busy = 1; draw();
    const R = l.fixtures[l.round];
    await L_.lgSimRound(l, (n) => prog(n, R.length - 1)); L_.lgAdvance(l); busy = 0; save();
  };
  const evening = async () => {
    const l = L(), rw = l.rewards.p || [], c = l.cutNow.map(nameOf).join(T(' و', ' and '));
    if (l.phase === 'shop') await reveal(T(`انتهى اليوم ${l.day}`, `Day ${l.day} is over`), rw, [], `<p class="rv-p">${T(`خرج الليلة: ${c}. وهذه مكافأة يومك.`, `Out tonight: ${c}. This is your reward for the day.`)}</p>`);
  };
  const h = {
    back: () => go('title'), see: (id) => openDetail(id),
    new: async (a) => { const [m, n] = a.split(':'); S.lg = L_.lgNew({ mode: m, pts: +n || 12 }); L_.lgBeginRound(S.lg); save(); draw(); const l = L(), D = l.decks.p, m1 = [...new Set(D)].filter((id) => C(id).type === 'mech').sort((a, b) => L_.lgVal(C(b)) - L_.lgVal(C(a))).slice(0, 3); const d = dialog(`<h2>${T('هذه مجموعتك في الدوري', 'This is your league deck')}</h2><p class="dlg-p">${T('سُحبت لك 40 بطاقة عشوائية، وبُنيت منها أقوى 30. تعدّلها متى شئت، وأقوى ثلاث ميكا فيها:', '40 random cards were drawn for you, and the strongest 30 were built into a deck. Change it any time. Its three best Mechs:')}</p><div class="kc" style="justify-content:center">${m1.map((id) => `<div data-id="${id}">${card(id)}</div>`).join('')}</div><div class="row end"><button class="btn ghost" data-v="deck">${T('عدّلها الآن', 'Edit it now')}</button><button class="btn pri" data-v="ok" autofocus>${T('إلى الجدول', 'To the table')}</button></div>`, { cls: 'wide' }); if ((await d.done) === 'deck') h.deck(); },
    deck: () => { const l = L(); go('deck', { pool: L_.lgCount(l.pools.p), deck: l.decks.p, save: (d) => { const c = L_.lgCount(d), P = L_.lgCount(l.pools.p); if (d.length !== 30) return T(`المجموعة 30 بطاقة، وعندك ${d.length}`, `A deck is 30 cards, you have ${d.length}`); if (!d.some((id) => C(id).type === 'mech')) return T('تحتاج ميكا واحدة على الأقل', 'You need at least one Mech'); if (Object.entries(c).some(([id, n]) => n > (P[id] || 0) || n > E.maxCopies(id))) return T('نسخ أكثر من المسموح', 'Too many copies'); const r = L_.lgSetDeck(l, d); if (!r.ok) return T('الدوري يلتزم بالنسب: 10 إلى 11 ميكا، 8 إلى 9 أسلحة، 5 إلى 6 دروع، 4 إلى 5 أنظمة وبروتوكولات، بروتوكولان كحد أقصى.', 'The league keeps to the ratios: 10–11 Mechs, 8–9 weapons, 5–6 armor, 4–5 systems and protocols, at most two protocols.'); save(); return ''; }, back: () => go('league') }); },
    ch: (id) => { const r = L_.lgChallenge(L(), id); if (!r.ok) return; if (r.accepted) { sfx('install'); toast(`${nameOf(id)}: ${T('قبل التحدي', 'accepted')}`, 'good'); } else { sfx('deny'); toast(r.forced ? `${nameOf(id)}: ${T('رفض. عُيّن لك', 'refused. You were assigned')} ${nameOf(r.opp)}` : `${nameOf(id)}: ${T('رفض، اختر غيره', 'refused, choose another')}`, 'bad'); } draw(); },
    acc: () => { L_.lgAcceptOffer(L()); draw(); }, dec: () => { L_.lgDeclineOffer(L()); draw(); },
    play: async () => {
      const l = L(), pr = L_.lgPlayerPair(l), o = pr.a === 'p' ? pr.b : pr.a, { match } = await import('../app.js');
      const r = await match({ kind: 'league', opp: o, pDeck: l.decks.p.slice(), eDeck: l.decks[o].slice(), points: l.mode === 'points' ? l.ptsMax : 0, perk: Object.keys(l.perks).length ? l.perks : null, theme: ['rim', 'rim', 'foundry', 'citadel', 'citadel'][l.day - 1] });
      const res = r.quit ? { winner: 'b', ka: r.G.e.lost, kb: 3, da: r.G.p.stats.dmg, db: r.G.e.stats.dmg } : L_.lgResFromG(r.G), sc = L_.lgRecord(l, 'p', o, res); pr.done = 1; save();
      await result(r, { extra: `<div class="pz"><span>${ic('trophy')}<b class="num">+${sc.a}</b>${T('نقاط في الجدول', 'table points')}</span>${res.winner === 'a' && sc.why.length ? `<span>${sc.why.map((w) => T(...WHY[w])).join(' · ')}</span>` : ''}</div>` });
      go('league', { go: 1 });
    },
    buy: (i) => { const r = L_.lgBuyCard(L(), +i); if (r.ok) { sfx('coin'); toast(T('أضيفت إلى بطاقاتك في الدوري. ضعها في مجموعتك من «مجموعتي».', 'Added to your league pool. Put it in from “My deck”.'), 'good'); draw(); } else { sfx('deny'); toast(/max/.test(r.why) ? T('عندك أقصى عدد منها', 'You already hold the maximum') : T('نقاطك لا تكفي', 'Not enough points'), 'bad'); } },
    perk: (k) => { const r = L_.lgBuyPerk(L(), k); if (r.ok) { sfx('set'); draw(); } else { sfx('deny'); toast(T('نقاطك لا تكفي', 'Not enough points'), 'bad'); } },
    next: async () => { const l = L(); L_.lgNextDay(l); L_.lgBeginRound(l); save(); draw(); const nt = (l.night || []).filter((x) => x.id !== 'p' && x.spent > 0).sort((a, b) => b.spent - a.spent); if (l.showNight) { l.showNight = 0; dialog(`<h2>${T('كُشفت مشتريات الليلة', 'Last night revealed')}</h2><div class="ngt">${nt.length ? nt.map((x) => `<div>${face(x.id)}<span>${nameOf(x.id)}</span><b>${T('صرف', 'spent')} <span class="num">${x.spent}</span></b><small>${T('بقي له', 'left with')} <span class="num">${x.after}</span></small></div>`).join('') : `<p class="dlg-p">${T('لم يصرف أحد من منافسيك شيئًا.', 'None of your rivals spent anything.')}</p>`}</div><div class="row end"><button class="btn pri" data-v="ok" autofocus>${T('ابدأ اليوم', 'Start the day')}</button></div>`, { cls: 'small' }); } },
    rest: async () => { busy = 1; draw(); const l = L(), total = Math.max(1, (() => { let a = l.alive.length, n = 0; for (let d = l.day; d < 5; d++) { n += 3 * (a / 2); a -= 2; } return n; })()); let n = 0; await L_.lgAutoRest(l, () => prog(++n, total)); busy = 0; save(); draw(); },
    prize: async () => { const l = L(), z = L_.lgPrize(l), xp0 = S.xp, r = M.claimPrize(S, z), k = l.rank; S.lgb.runs++; S.lgb.best = S.lgb.best ? Math.min(S.lgb.best, k) : k; if (k === 1) S.lgb.champs++; S.lg = null; save(); if (k <= 2) sfx('win'); await reveal(LAB(k), r.cards, r.fresh, prizeBar(r, xp0)); go('league'); },
    drop: async () => { if (await ask(T('تنسحب من هذا الدوري؟', 'Leave this league?'), T('ينتهي بلا جائزة، ولا يؤثر على حملتك.', 'It ends with no prize. Your campaign is not affected.'), T('انسحب', 'Leave'), T('أكمل', 'Keep going'), { danger: 1 })) { S.lg = null; save(); draw(); } },
  };
  draw();
  /* the player's match is over: play the rest of the round, then the evening if the day ended */
  if (L() && L().phase === 'play') { const R = L().fixtures[L().round]; if (R && R.some((p) => p.done) && !L_.lgPlayerPair(L())) others().then(async () => { if (dead) return; draw(); await evening(); }); }
  const off = on(el, h);
  el.addEventListener('contextmenu', (e) => { const c = e.target.closest('[data-id]'); if (c) openDetail(c.dataset.id); });
  return { leave: () => { dead = 1; off(); }, key: (e) => { if (e.key === 'Escape' && !busy) { sfx('back'); go('title'); return true; } } };
}
