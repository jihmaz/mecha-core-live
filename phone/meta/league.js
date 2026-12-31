import { C, DECK_RULES, cardLv, deckAdvice, maxCopies } from '../engine/cards.js';
import { newGame, nm } from '../engine/state.js';
import { runMatch } from '../engine/turn.js';
import { COMMANDERS, makeAI, mechValue, plateValue, weaponValue } from '../engine/ai.js';
import { LEAGUE_EXTRA, OPP_LIST, RK, pool } from '../engine/opponents.js';
import { rnd } from './rng.js';
/* ===================== GAUNTLET LEAGUE — logic =====================
   12 competitors (you + 11 AI personas), 5 virtual days, 3 matches a day. After days 1-4 the two lowest on the
   cumulative table are eliminated; day 5 is the Golden Square (4 left). Match points follow the margin of victory:
   3-0 -> 3 pts, 3-1 -> 2 pts, 3-2 -> 1 pt to the winner and 1 pt to the loser. Ties: total kills, head-to-head,
   least hull damage taken. Table points are also the purse: whatever a commander spends in the evening Hangar
   Phase comes off the table. Every commander starts from a random rarity-weighted draft pool and builds from it;
   all commanders shop at the same time, and rival balances are only revealed when the next day starts. */
export const LG = {
  DAYS: 5,
  ROUNDS: 3,
  CUT: 2,
  AI: ['drone', 'baron', 'ghost', 'sentinel', 'aegis9', 'widow', 'vex', 'reaper', 'architect', 'overlord', 'warden'],
  GEAR: { Rare: 3, Epic: 4, Legendary: 6 },
  PERKS: {
    nrg: { name: 'COLD START', price: 2, text: 'Your first Mech takes the field with +1 NRG (reactor capacity and charge).' },
    cmdFree: { name: 'FIELD AUTHORIZATION', price: 2, text: 'Your first Order each match costs nothing — the Mech card goes back to your hand.' },
    barrier: { name: 'RESERVE BARRIER', price: 2, text: 'Every reserve Mech you launch or auto-deploy arrives with a 3 HP barrier.' },
    radar: {
      name: 'DEEP RADAR CONTRACT',
      price: 3,
      text: 'Enemy armor plates are revealed on the field from turn one, and you get an armor intel report before each match.',
    },
  },
};
export const lgKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
export const lgName = (id) => (id === 'p' ? 'YOU' : COMMANDERS[id] ? COMMANDERS[id].name : id);
export function lgShuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function lgNew(o) {
  o = o || {};
  const ids = ['p', ...LG.AI],
    table = {},
    pools = {},
    decks = {};
  ids.forEach((id) => {
    table[id] = { pts: 0, earned: 0, spent: 0, kills: 0, hdt: 0, w: 0, l: 0, d: 0, pl: 0, h2h: {} };
    pools[id] = lgDraftPool(id);
    decks[id] = lgBuild(pools[id]);
  });
  const L = {
    v: 2,
    mode: o.mode === 'points' ? 'points' : 'classic',
    ptsMax: o.pts || 12,
    seed: (rnd() * 1e9) >>> 0,
    day: 1,
    round: 0,
    alive: ids.slice(),
    table,
    pools,
    decks,
    rewards: {},
    bought: [],
    snap: null,
    night: null,
    showDraft: 1,
    played: {},
    fixtures: [],
    log: [],
    perks: {},
    perksNext: {},
    stock: [],
    phase: 'play',
    out: {},
    final: null,
    rank: null,
    rw: null,
    cutNow: [],
  };
  L.fixtures = lgFixtures(L);
  return L;
}
/* three disjoint pairings of the living competitors; avoid rematches (today first, then earlier days) */
export function lgFixtures(L) {
  const ids = L.alive.slice();
  let best = null,
    bs = 1e9;
  for (let t = 0; t < 500 && bs > 0; t++) {
    const rounds = [],
      used = {};
    let score = 0;
    for (let r = 0; r < LG.ROUNDS; r++) {
      const sh = lgShuffle(ids),
        pairs = [];
      for (let i = 0; i < sh.length; i += 2) {
        const a = sh[i],
          b = sh[i + 1],
          k = lgKey(a, b);
        if (used[k]) score += 1000;
        used[k] = 1;
        score += (L.played[k] || 0) * 5;
        pairs.push({ a, b, done: 0 });
      }
      rounds.push(pairs);
    }
    if (score < bs) {
      bs = score;
      best = rounds;
    }
  }
  return best;
}
export function lgScore(res) {
  if (!res.winner) return { a: 1, b: 1 };
  const kl = res.winner === 'a' ? res.kb : res.ka,
    w = kl <= 0 ? 3 : kl === 1 ? 2 : 1,
    l = kl >= 2 ? 1 : 0;
  return res.winner === 'a' ? { a: w, b: l } : { a: l, b: w };
}
export function lgRecord(L, a, b, res) {
  const sc = lgScore(res),
    A = L.table[a],
    B = L.table[b];
  sc.why = [];
  if (res.winner) {
    const w = res.winner,
      W = w === 'a' ? a : b,
      X = w === 'a' ? b : a,
      st = lgStand(L),
      bn = [];
    if (!(L.table[W].h2h[X] > 0)) bn.push('FIRST WIN OVER THEM');
    if (st.indexOf(W) >= 0 && st.indexOf(X) >= 0 && st.indexOf(X) < st.indexOf(W)) bn.push('UPSET');
    if (W === 'p' && L.ch && L.ch.defend && L.ch.key === L.day * 10 + L.round) bn.push('DEFENSIVE STAND');
    sc[w] += bn.length;
    sc.why = bn;
  }
  A.pl++;
  B.pl++;
  A.kills += res.ka;
  B.kills += res.kb;
  A.hdt += res.db;
  B.hdt += res.da;
  A.pts += sc.a;
  B.pts += sc.b;
  A.earned += sc.a;
  B.earned += sc.b;
  if (res.winner === 'a') {
    A.w++;
    B.l++;
    A.h2h[b] = (A.h2h[b] || 0) + 1;
  } else if (res.winner === 'b') {
    B.w++;
    A.l++;
    B.h2h[a] = (B.h2h[a] || 0) + 1;
  } else {
    A.d++;
    B.d++;
  }
  const k = lgKey(a, b);
  L.played[k] = (L.played[k] || 0) + 1;
  L.log.push({
    day: L.day,
    round: L.round,
    a,
    b,
    w: res.winner === 'a' ? a : res.winner === 'b' ? b : null,
    pa: sc.a,
    pb: sc.b,
    ka: res.ka,
    kb: res.kb,
  });
  return sc;
}
/* cumulative table order: points, total kills, head-to-head among the tied, fewest hull damage taken */
export function lgStand(L, ids) {
  ids = (ids || L.alive).slice();
  const T = L.table,
    grp = {};
  ids.forEach((id) => {
    const k = T[id].pts + '/' + T[id].kills;
    (grp[k] = grp[k] || []).push(id);
  });
  return ids.sort((x, y) => {
    const a = T[x],
      b = T[y];
    if (a.pts !== b.pts) return b.pts - a.pts;
    if (a.kills !== b.kills) return b.kills - a.kills;
    const g = grp[a.pts + '/' + a.kills],
      h = (id) => g.reduce((s, o) => s + (o !== id ? T[id].h2h[o] || 0 : 0), 0),
      hx = h(x),
      hy = h(y);
    if (hx !== hy) return hy - hx;
    if (a.hdt !== b.hdt) return a.hdt - b.hdt;
    return x < y ? -1 : 1;
  });
}
export function lgResFromG(G) {
  const w = G.over && G.over.winner;
  return { winner: w === 'p' ? 'a' : w === 'e' ? 'b' : null, ka: G.e.lost, kb: G.p.lost, da: G.p.stats.dmg, db: G.e.stats.dmg };
}
/* headless AI-vs-AI match (a in seat p, b in seat e) */
/* fixed seed per league/day/round/pairing, so the background matches are reproducible */
export function lgSeed(L, a, b) {
  let h = (L.seed || 1) ^ (L.day * 7919 + L.round * 104729);
  const k = lgKey(a, b);
  for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619);
  return h >>> 0;
}
export async function lgSim(L, a, b) {
  const mk = (id) => (id === 'p' ? { deck: L.decks.p, ai: 'auto', name: 'Commander' } : { deck: L.decks[id], ai: id, name: COMMANDERS[id].name });
  const A = mk(a),
    B = mk(b),
    G = newGame({ seed: lgSeed(L, a, b), pDeck: A.deck, eDeck: B.deck, pName: A.name, eName: B.name, points: L.mode === 'points' ? L.ptsMax : 0 });
  G.ctl.p = makeAI(A.ai);
  G.ctl.e = makeAI(B.ai);
  await runMatch(G);
  return lgResFromG(G);
}
export const lgTick = () => new Promise((r) => setTimeout(r, 0));
/* simulate every unplayed pairing of the current round that does not involve the human (or all, if `all`) */
export async function lgSimRound(L, onProg, all) {
  const R = L.fixtures[L.round];
  let n = 0;
  for (const pr of R) {
    if (pr.done) continue;
    if (!all && (pr.a === 'p' || pr.b === 'p')) continue;
    const res = await lgSim(L, pr.a, pr.b);
    lgRecord(L, pr.a, pr.b, res);
    pr.done = 1;
    n++;
    if (onProg) onProg(n);
    await lgTick();
  }
}
export function lgRoundDone(L) {
  return L.fixtures[L.round].every((p) => p.done);
}
export function lgPlayerPair(L) {
  return L.phase === 'play' ? L.fixtures[L.round].find((p) => !p.done && (p.a === 'p' || p.b === 'p')) : null;
}
/* close the round; at the end of a day cut the bottom two (days 1-4) or crown the champion (day 5) */
export function lgAdvance(L) {
  if (!lgRoundDone(L)) return false;
  L.round++;
  if (L.round < LG.ROUNDS) return true;
  L.cutNow = [];
  const st = lgStand(L);
  if (L.day < LG.DAYS) {
    const cut = st.slice(-LG.CUT);
    cut.forEach((id) => {
      L.out[id] = { day: L.day, pos: st.indexOf(id) };
    });
    L.cutNow = cut.slice();
    L.alive = L.alive.filter((id) => !cut.includes(id));
    lgRewards(L);
    L.snap = {};
    L.alive.forEach((id) => (L.snap[id] = L.table[id].pts));
    L.bought = [];
    if (cut.includes('p')) L.phase = 'elim';
    else {
      L.phase = 'shop';
      L.stock = lgStock(L, 'p');
    }
  } else lgFinish(L, st);
  return true;
}
export function lgFinish(L, st) {
  const outs = Object.keys(L.out).sort((x, y) => L.out[y].day - L.out[x].day || L.out[x].pos - L.out[y].pos);
  L.final = st.concat(outs);
  L.rank = L.final.indexOf('p') + 1;
  L.phase = 'done';
}
/* dawn: every rival's shopping (decided blind, from last night's table) lands now, and all balances are revealed */
export function lgNextDay(L) {
  if (L.phase !== 'shop' && L.phase !== 'elim') return false;
  const snap = L.snap || {};
  L.night = [];
  L.alive.forEach((id) => {
    const T = L.table[id],
      r = id === 'p' ? { spent: (snap.p || 0) - T.pts, bought: L.bought.length } : lgAISpend(L, id);
    L.night.push({
      id,
      before: snap[id] != null ? snap[id] : T.pts + r.spent,
      spent: r.spent,
      after: T.pts,
      bought: r.bought,
      rewards: (L.rewards[id] || []).length,
    });
  });
  L.day++;
  L.round = 0;
  L.perks = L.alive.includes('p') ? L.perksNext : {};
  L.perksNext = {};
  L.fixtures = lgFixtures(L);
  L.phase = 'play';
  L.cutNow = [];
  L.snap = null;
  L.stock = [];
  L.showNight = L.alive.includes('p') ? 1 : 0;
  return true;
}
/* the player is out: play every remaining match between the AIs and finish the table */
export async function lgAutoRest(L, onProg) {
  while (L.phase !== 'done') {
    if (L.phase === 'shop' || L.phase === 'elim') lgNextDay(L);
    while (L.phase === 'play' && L.round < LG.ROUNDS) {
      await lgSimRound(L, onProg, true);
      lgAdvance(L);
      if (L.round >= LG.ROUNDS || L.phase !== 'play') break;
    }
    if (L.phase === 'elim' && L.day >= LG.DAYS) break;
  }
}
/* ---- draft pools, rewards and the card market ---- */
LG.RAR = { draft: [50, 32, 14, 4], shop: [28, 42, 23, 7] };
LG.PRICE = { Common: 1, Rare: 2, Epic: 3, Legendary: 5 };
LG.POOL = { mech: 14, weapon: 12, armor: 8, system: 4, protocol: 2 };
LG.RWT = { mech: 0.3, weapon: 0.3, armor: 0.2, system: 0.15, protocol: 0.05 };
export const LG_RN = ['Common', 'Rare', 'Epic', 'Legendary'];
export function lgRoll(w) {
  const T = w.reduce((a, b) => a + b, 0);
  let r = rnd() * T;
  for (let i = 0; i < 4; i++) {
    r -= w[i];
    if (r <= 0) return LG_RN[i];
  }
  return 'Common';
}
export function lgGen(id) {
  const o = [...OPP_LIST, ...LEAGUE_EXTRA].find((x) => x.id === id);
  return (o && o.gen) || {};
}
export const lgCount = (P) => {
  const c = {};
  (P || []).forEach((id) => (c[id] = (c[id] || 0) + 1));
  return c;
};
/* one card of a type, rarity rolled by weight, never past the copy limit already in the pool (a rival leans to its faction) */
export function lgDrawCard(type, w, have, fac, skip) {
  const cnt = lgCount(have);
  for (let g = 0; g < 40; g++) {
    const r = lgRoll(w),
      L = pool().filter((c) => c.type === type && c.rar === r && (cnt[c.id] || 0) < maxCopies(c.id) && !(skip && skip.has(c.id)));
    if (!L.length) continue;
    const W = L.map((c) => (fac && c.fac === fac ? 2 : 1)),
      T = W.reduce((a, b) => a + b, 0);
    let x = rnd() * T,
      i = 0;
    for (; i < L.length - 1; i++) {
      x -= W[i];
      if (x <= 0) break;
    }
    return L[i].id;
  }
  const L = pool().filter((c) => c.type === type && (cnt[c.id] || 0) < maxCopies(c.id) && !(skip && skip.has(c.id)));
  return L.length ? L[Math.floor(rnd() * L.length)].id : null;
}
export function lgDraftPool(id) {
  const fac = id === 'p' ? null : lgGen(id).fac,
    out = [];
  for (const [t, n] of Object.entries(LG.POOL))
    for (let k = 0; k < n; k++) {
      const c = lgDrawCard(t, LG.RAR.draft, out, fac);
      if (c) out.push(c);
    }
  return out;
}
/* best doctrine-legal 30 from a pool: try every legal split, mechs first, weapons only if a chosen chassis can carry them */
export function lgVal(c) {
  const r = (RK[c.rar] || 0) * 2;
  return c.type === 'mech'
    ? mechValue(c) + r
    : c.type === 'weapon'
      ? weaponValue(c) + r
      : c.type === 'armor'
        ? plateValue(c) + r
        : r + (c.exp ? 0.5 : 0) + 1;
}
export function lgBuild(P) {
  const av = lgCount(P),
    copies = (t) => {
      const o = [];
      Object.keys(av).forEach((id) => {
        const c = C(id);
        if (c && c.type === t) for (let k = 0; k < Math.min(av[id], maxCopies(id)); k++) o.push(id);
      });
      return o;
    };
  let best = null,
    bv = -1e9;
  for (const [nm_, nw, na, ns] of DECK_RULES.combos) {
    const M = copies('mech')
      .sort((a, b) => lgVal(C(b)) - lgVal(C(a)))
      .slice(0, nm_);
    if (M.length < nm_) continue;
    const tiers = M.map((id) => C(id).tier || 1),
      fit = (c) => tiers.filter((t) => t >= cardLv(c)).length / tiers.length;
    const W = copies('weapon')
      .sort((a, b) => {
        const A = C(a),
          B = C(b);
        return (fit(B) ? lgVal(B) * (0.5 + fit(B) / 2) : -99) - (fit(A) ? lgVal(A) * (0.5 + fit(A) / 2) : -99);
      })
      .slice(0, nw);
    const A = copies('armor')
      .sort((a, b) => {
        const A_ = C(a),
          B_ = C(b),
          fa = tiers.filter((t) => t >= cardLv(A_)).length / tiers.length,
          fb = tiers.filter((t) => t >= cardLv(B_)).length / tiers.length;
        return (fb ? lgVal(B_) * (0.5 + fb / 2) : -99) - (fa ? lgVal(A_) * (0.5 + fa / 2) : -99);
      })
      .slice(0, na);
    const pr = copies('protocol')
        .sort((a, b) => lgVal(C(b)) - lgVal(C(a)))
        .slice(0, DECK_RULES.proto),
      sp = copies('system')
        .concat(pr)
        .sort((a, b) => lgVal(C(b)) - lgVal(C(a)));
    const SP = [];
    let np = 0;
    for (const id of sp) {
      if (SP.length >= ns) break;
      if (C(id).type === 'protocol') {
        if (np >= DECK_RULES.proto) continue;
        np++;
      }
      SP.push(id);
    }
    if (W.length < nw || A.length < na || SP.length < ns) continue;
    const d = M.concat(W, A, SP),
      v = d.reduce((s, id) => s + lgVal(C(id)), 0);
    if (v > bv) {
      bv = v;
      best = d;
    }
  }
  return best || P.slice(0, 30);
}
export function lgDeckProblems(d, P) {
  const w = [];
  if (d.length !== 30) w.push('Deck must hold exactly 30 cards (' + d.length + ' now)');
  const cnt = lgCount(d),
    pc = lgCount(P);
  for (const [id, n] of Object.entries(cnt)) {
    if (n > maxCopies(id)) w.push(nm(id) + ': max ' + maxCopies(id) + ' (level ' + cardLv(id) + ')');
    else if (n > (pc[id] || 0)) w.push(nm(id) + ': only ' + (pc[id] || 0) + ' in your pool');
  }
  return w.concat(deckAdvice(d));
}
/* end of day: every survivor draws reward cards — one, plus one per win today — rarer as the days go on */
export function lgRewards(L) {
  L.rewards = {};
  const d = L.day;
  L.alive.forEach((id) => {
    const wins = L.log.filter((e) => e.day === d && e.w === id).length,
      n = 1 + wins,
      got = [],
      w = [Math.max(20, 50 - 6 * d), 32, 14 + 3 * d, 4 + 3 * d];
    for (let k = 0; k < n; k++) {
      const ts = Object.keys(LG.RWT);
      let r = rnd(),
        t = ts[0];
      for (const x of ts) {
        r -= LG.RWT[x];
        if (r <= 0) {
          t = x;
          break;
        }
      }
      const c = lgDrawCard(t, w, L.pools[id], id === 'p' ? null : lgGen(id).fac);
      if (c) {
        L.pools[id].push(c);
        got.push(c);
      }
    }
    L.rewards[id] = got;
  });
}
/* tonight's market: six offers, rarer than the draft; each commander sees a different market */
export function lgStock(L, id) {
  const P = L.pools[id],
    used = new Set(),
    out = [];
  ['mech', 'mech', 'weapon', 'weapon', 'armor', rnd() < 0.7 ? 'system' : 'protocol'].forEach((t) => {
    const c = lgDrawCard(t, LG.RAR.shop, P, null, used);
    if (c) {
      used.add(c);
      out.push({ id: c, price: LG.PRICE[C(c).rar] || 1, sold: 0 });
    }
  });
  return out;
}
export function lgSpend(L, id, n) {
  const T = L.table[id];
  T.pts -= n;
  T.spent += n;
}
export function lgBuyCard(L, idx) {
  const s = L.stock[idx],
    T = L.table.p;
  if (!s || s.sold) return { ok: false, why: 'Sold' };
  if (T.pts < s.price) return { ok: false, why: 'Not enough points' };
  if ((lgCount(L.pools.p)[s.id] || 0) >= maxCopies(s.id)) return { ok: false, why: 'Your pool already holds the maximum copies' };
  lgSpend(L, 'p', s.price);
  L.pools.p.push(s.id);
  L.bought.push(s.id);
  s.sold = 1;
  return { ok: true };
}
export function lgBuyPerk(L, k) {
  const p = LG.PERKS[k];
  if (!p || L.perksNext[k]) return { ok: false, why: 'Already contracted' };
  if (L.table.p.pts < p.price) return { ok: false, why: 'Not enough points' };
  lgSpend(L, 'p', p.price);
  L.perksNext[k] = 1;
  return { ok: true };
}
export function lgSetDeck(L, d) {
  const w = lgDeckProblems(d, L.pools.p);
  if (w.length) return { ok: false, why: w[0] };
  L.decks.p = d.slice();
  return { ok: true };
}
/* a rival's evening, decided blind from last night's table: spend only the cushion above the cut line, scaled by temperament */
export function lgTemper(id) {
  let h = 7;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 0.35 + (h % 50) / 100;
}
export function lgAISpend(L, id) {
  const T = L.table[id],
    snap = L.snap || {},
    ids = L.alive.slice().sort((a, b) => (snap[b] || 0) - (snap[a] || 0)),
    me = snap[id] != null ? snap[id] : T.pts;
  const last = L.day + 1 >= LG.DAYS,
    line = last ? snap[ids[ids[0] === id ? 1 : 0]] || 0 : ids.length > LG.CUT ? snap[ids[ids.length - LG.CUT]] || 0 : 0;
  const ag = lgTemper(id),
    cushion = last ? me - line : me - line - 1;
  let budget = Math.min(T.pts, Math.max(0, Math.floor(cushion * ag * 0.6)) + (rnd() < ag * 0.35 ? 1 : 0)),
    spent = 0,
    bought = 0;
  const deck = L.decks[id],
    worst = (t) => {
      const v = deck.filter((x) => C(x).type === t).map((x) => lgVal(C(x)));
      return v.length ? Math.min(...v) : 0;
    };
  const offers = lgStock(L, id)
    .map((o) => ({ ...o, gain: lgVal(C(o.id)) - worst(C(o.id).type) }))
    .filter((o) => o.gain > 0)
    .sort((a, b) => b.gain / b.price - a.gain / a.price);
  for (const o of offers) {
    if (o.price > budget) continue;
    budget -= o.price;
    spent += o.price;
    bought++;
    lgSpend(L, id, o.price);
    L.pools[id].push(o.id);
  }
  L.decks[id] = lgBuild(L.pools[id]);
  return { spent, bought };
}
/* final prize by finishing place */
export function lgPrize(L) {
  const R = L.rank,
    d = L.out.p ? L.out.p.day : LG.DAYS;
  if (R === 1) return { cr: 700, xp: 300, cards: ['Legendary', 'Epic'], label: 'CHAMPION' };
  if (R === 2) return { cr: 450, xp: 200, cards: ['Epic', 'Rare'], label: 'RUNNER-UP' };
  if (R <= 4) return { cr: 300, xp: 140, cards: ['Epic'], label: 'GOLDEN SQUARE' };
  return { cr: 50 + 40 * d, xp: 25 * d, cards: ['Rare'], label: 'ELIMINATED DAY ' + d };
}
/* ---- daily challenges: you pick the rival (or answer a challenge), within ±3 table places, once per rival per day ---- */
LG.GAP = 3;
LG.OFFER = 0.3;
LG.REFUSALS = 3;
export const lgToday = (L) => L.log.filter((e) => e.day === L.day && (e.a === 'p' || e.b === 'p')).map((e) => (e.a === 'p' ? e.b : e.a));
export function lgPool(L, g, withAsked) {
  const st = lgStand(L),
    me = st.indexOf('p'),
    td = lgToday(L),
    asked = (L.ch && L.ch.asked) || [];
  return st.filter((id) => id !== 'p' && !td.includes(id) && Math.abs(st.indexOf(id) - me) <= g && (withAsked || !asked.includes(id)));
}
/* the legal bracket is ±3; if everyone inside it is already fought (or refused) it widens one place at a time until someone is available */
export function lgRange(L, withAsked) {
  for (let g = LG.GAP; g < 12; g++) if (lgPool(L, g, withAsked).length) return g;
  return LG.GAP;
}
export function lgEligible(L, withAsked) {
  return lgPool(L, lgRange(L, withAsked), withAsked);
}
/* one random perfect matching of the living, avoiding repeats (today first) */
export function lgMatch(L) {
  const ids = L.alive.slice(),
    td = {};
  L.log.filter((e) => e.day === L.day).forEach((e) => (td[lgKey(e.a, e.b)] = 1));
  let best = null,
    bs = 1e9;
  for (let t = 0; t < 300 && bs > 0; t++) {
    const sh = lgShuffle(ids),
      pairs = [];
    let sc = 0;
    for (let i = 0; i < sh.length; i += 2) {
      const k = lgKey(sh[i], sh[i + 1]);
      if (td[k]) sc += 1000;
      sc += (L.played[k] || 0) * 5;
      pairs.push({ a: sh[i], b: sh[i + 1], done: 0 });
    }
    if (sc < bs) {
      bs = sc;
      best = pairs;
    }
  }
  return best;
}
/* start of a round: fresh pairings for everybody else, and the dice decide whether a challenge is waiting for you */
export function lgBeginRound(L) {
  const key = L.day * 10 + L.round;
  if (L.ch && L.ch.key === key) return L.ch;
  L.fixtures[L.round] = lgMatch(L);
  const el = lgEligible(L, true);
  let offer = null;
  if (el.length && rnd() < LG.OFFER) offer = el[Math.floor(rnd() * el.length)];
  L.ch = { key, offer, asked: [], set: 0, how: null, declined: 0 };
  if (!el.length) lgAssign(L);
  return L.ch;
}
export function lgPair(L, opp) {
  const R = L.fixtures[L.round],
    i = R.findIndex((q) => q.a === 'p' || q.b === 'p'),
    j = R.findIndex((q) => q.a === opp || q.b === opp);
  if (i < 0 || j < 0) return false;
  if (i !== j) {
    const x = R[i].a === 'p' ? R[i].b : R[i].a,
      y = R[j].a === opp ? R[j].b : R[j].a;
    R[j] = { a: x, b: y, done: 0 };
  }
  R[i] = { a: 'p', b: opp, done: 0 };
  L.ch.set = 1;
  return true;
}
export function lgAcceptOffer(L) {
  const id = L.ch.offer;
  L.ch.how = 'accepted';
  L.ch.defend = 1;
  return lgPair(L, id);
}
export function lgDeclineOffer(L) {
  const ch = L.ch;
  if (ch.offer) ch.asked.push(ch.offer);
  ch.offer = null;
  ch.declined = 1;
  if (!lgEligible(L).length) {
    const id = lgAssign(L);
    return { forced: true, opp: id };
  }
  return null;
}
/* the other commander may say no — a stronger one is likelier to take you on */
export function lgAIAccepts(L, opp) {
  const st = lgStand(L),
    me = st.indexOf('p'),
    them = st.indexOf(opp);
  return rnd() < (them < me ? 0.85 : them > me ? 0.55 : 0.7);
}
export function lgAssign(L) {
  let pool = lgEligible(L, true);
  if (!pool.length) {
    const td = lgToday(L);
    pool = L.alive.filter((id) => id !== 'p' && !td.includes(id));
  }
  if (!pool.length) pool = L.alive.filter((id) => id !== 'p');
  const id = pool[Math.floor(rnd() * pool.length)];
  L.ch.how = 'assigned';
  lgPair(L, id);
  return id;
}
export function lgChallenge(L, opp) {
  const ch = L.ch;
  if (ch.set || !lgEligible(L).includes(opp)) return { ok: false, why: 'Not a legal challenge' };
  if (lgAIAccepts(L, opp)) {
    ch.how = 'accepted';
    lgPair(L, opp);
    return { ok: true, accepted: true, opp };
  }
  ch.asked.push(opp);
  if (ch.asked.length >= LG.REFUSALS || !lgEligible(L).length) {
    const id = lgAssign(L);
    return { ok: true, accepted: false, forced: true, opp: id };
  }
  return { ok: true, accepted: false, opp };
}
