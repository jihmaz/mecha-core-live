/* Campaign, collection, shop and rewards. State lives in one plain object S (see save.js); everything here is DOM-free. */
import { C, CARDS, DECKS, cardLv, deckAdvice, maxCopies } from '../engine/cards.js';
import { isMech } from '../engine/state.js';
import { COMMANDERS, mechValue, plateValue, weaponValue } from '../engine/ai.js';
import { OPPS, RK, pool } from '../engine/opponents.js';
import { rnd } from './rng.js';

export const PRICE = { Common: 40, Rare: 110, Epic: 260, Legendary: 620 };
export const UNLOCK_LV = { Common: 1, Rare: 2, Epic: 4, Legendary: 7 };
export const MAXLV = 12;
export const PACKS = [
  { id: 'std', n: 3, price: 120, lv: 1, w: [60, 28, 10, 2] },
  { id: 'dawn', n: 3, price: 200, lv: 2, w: [45, 32, 17, 6], f: (c) => c.exp },
  { id: 'mech', n: 3, price: 220, lv: 2, w: [45, 32, 17, 6], f: (c) => c.type === 'mech' },
  { id: 'elite', n: 4, price: 480, lv: 4, w: [0, 55, 35, 10] },
];
export const needXP = (L) => (50 * (L - 1) * L) / 2;
export function levelOf(xp) {
  let L = 1;
  while (L < MAXLV && xp >= needXP(L + 1)) L++;
  return L;
}
export const plv = (S) => levelOf(S.xp);
export const own = (S, id) => S.col[id] || 0;
export const countOf = (d) => (d || []).reduce((m, id) => ((m[id] = (m[id] || 0) + 1), m), {});
export function cardPrice(id) {
  const c = C(id);
  let p = PRICE[c.rar] || 40;
  if (c.type === 'mech') p = Math.round(p * 1.3);
  return Math.round(p / 5) * 5;
}
export const sellPrice = (id) => Math.max(5, Math.round((cardPrice(id) * 0.35) / 5) * 5);
const mechTotal = (S) => Object.entries(S.col).reduce((a, [id, n]) => a + (C(id)?.type === 'mech' ? n : 0), 0);
export function sellable(S, id) {
  let n = own(S, id) - (countOf(S.deck)[id] || 0);
  if (C(id).type === 'mech') n = Math.min(n, mechTotal(S) - 13);
  return Math.max(0, n);
}
export function addCards(S, ids) {
  const fresh = [];
  ids.forEach((id) => {
    if (!own(S, id) && !fresh.includes(id)) fresh.push(id);
    S.col[id] = own(S, id) + 1;
  });
  return fresh;
}
/* fills in whatever a new or older save is missing */
export function campInit(S) {
  if (!S.col || !Object.keys(S.col).length) {
    S.col = {};
    DECKS.Starter.forEach((id) => (S.col[id] = own(S, id) + 1));
  }
  S.cr ??= 400;
  S.xp ??= 0;
  S.prog ??= {};
  S.lgb ??= { runs: 0, best: 0, champs: 0 };
  for (const id of Object.keys(S.col)) if (!C(id) || C(id).pseudo || C(id).plus) delete S.col[id];
  if (!S.deck) S.deck = DECKS.Starter.slice();
}
/* hard rules only; deckAdvice() holds the 30-card doctrine */
export function deckProblems(S, d) {
  const P = [];
  if (!Array.isArray(d)) return [{ k: 'none' }];
  if (d.length !== 30) P.push({ k: 'size', n: d.length });
  for (const [id, n] of Object.entries(countOf(d))) {
    if (!C(id)) P.push({ k: 'unknown' });
    else if (n > maxCopies(id)) P.push({ k: 'copies', id, max: maxCopies(id), lv: cardLv(id) });
    if (C(id) && S && n > own(S, id)) P.push({ k: 'own', id, n });
  }
  if (!d.some(isMech)) P.push({ k: 'mech' });
  return P;
}
export const deckValid = (S, d) => deckProblems(S, d).length === 0;
export { deckAdvice };
/* strongest doctrine-legal 30 from the collection */
export function autoBuild(S) {
  const ids = Object.keys(S.col).filter((id) => own(S, id) > 0 && C(id)),
    by = (t) => ids.filter((id) => C(id).type === t);
  const val = Object.fromEntries(
    ids.map((id) => {
      const c = C(id),
        r = (RK[c.rar] || 0) * 2;
      return [
        id,
        c.type === 'mech'
          ? mechValue(c) + r
          : c.type === 'weapon'
            ? weaponValue(c) + r
            : c.type === 'armor'
              ? plateValue(c) + r
              : r + (c.exp ? 0.5 : 0) + rnd() * 0.4,
      ];
    }),
  );
  const out = [],
    cnt = {},
    tc = { mech: 0, weapon: 0, armor: 0, system: 0, protocol: 0 },
    cap = { mech: 11, weapon: 9, armor: 6, system: 5, protocol: 2 };
  const add = (id, mx, loose) => {
    const t = C(id).type;
    if ((cnt[id] || 0) >= Math.min(mx, own(S, id), maxCopies(id))) return false;
    if (!loose && (tc[t] >= cap[t] || ((t === 'system' || t === 'protocol') && tc.system + tc.protocol >= 5))) return false;
    cnt[id] = (cnt[id] || 0) + 1;
    tc[t]++;
    out.push(id);
    return true;
  };
  const fill = (L, n, mx, loose) => {
    L.sort((a, b) => val[b] - val[a]);
    for (let g = 1; n > 0 && g < 9; g++) {
      let any = false;
      for (const id of L) {
        if (n <= 0) break;
        if (add(id, g <= 2 ? Math.min(2, mx) : mx, loose)) {
          n--;
          any = true;
        }
      }
      if (!any && g > 2) break;
    }
  };
  fill(by('mech'), 10, 3);
  const top = Math.max(1, ...out.filter((id) => C(id).type === 'mech').map((id) => C(id).tier || 1)),
    fit = (t) => by(t).filter((id) => cardLv(id) <= top);
  fill(fit('weapon'), 9, 3);
  fill(fit('armor'), 6, 3);
  fill(by('system'), 3, 3);
  fill(by('protocol'), 2, 1);
  for (const t of ['weapon', 'mech', 'armor', 'system', 'protocol']) if (out.length < 30) fill(by(t), 30 - out.length, 3);
  if (out.length < 30) fill(ids, 30 - out.length, 3, true);
  return out.slice(0, 30);
}
/* ---------- rewards ---------- */
const RN = ['Common', 'Rare', 'Epic', 'Legendary'];
export const rwCr = (n) => 60 + n * 20,
  rwXp = (n) => 40 + n * 10,
  firstCr = (n) => 100 + n * 25;
export function rollRar(w) {
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < 4; i++) {
    r -= w[i];
    if (r <= 0) return RN[i];
  }
  return 'Common';
}
export function randomCard(rar, f) {
  const L = pool().filter((c) => c.rar === rar && (!f || f(c)));
  return L.length ? L[Math.floor(rnd() * L.length)].id : null;
}
export function rollCards(n, w, f) {
  const o = [];
  for (let i = 0; i < n; i++) {
    let id = null;
    for (let k = 0; k < 9 && !id; k++) id = randomCard(rollRar(w), f);
    o.push(id || randomCard('Common', f) || randomCard('Common'));
  }
  return o;
}
export const oppIdx = (id) => OPPS.indexOf(id);
export const cleared = (S, id) => !!(S.prog[id] && S.prog[id].w > 0);
/* any later win also opens the ones before it, so a gap can never lock the ladder */
export function unlocked(S, id) {
  const i = oppIdx(id);
  if (i <= 0) return true;
  for (let j = i - 1; j < OPPS.length; j++) if (cleared(S, OPPS[j])) return true;
  return false;
}
export function rewardPreview(S, id) {
  const n = COMMANDERS[id].n,
    first = !cleared(S, id);
  return {
    first,
    cr: first ? rwCr(n) + firstCr(n) : Math.round(rwCr(n) * 0.6),
    xp: Math.round(rwXp(n) * (first ? 1.4 : 0.6)),
    cards: 2,
    bonus: first && n === 10 ? 'Legendary' : first && n % 3 === 0 ? 'Epic' : null,
  };
}
function gainXp(S, xp, cr) {
  const l0 = plv(S),
    lvUp = [];
  S.cr += cr;
  S.xp += xp;
  for (let L = l0 + 1; L <= plv(S); L++) {
    lvUp.push(L);
    S.cr += 80 * L;
  }
  return lvUp;
}
export function settle(S, id, winner) {
  const cm = COMMANDERS[id],
    n = cm.n,
    p = S.prog[id] || (S.prog[id] = { w: 0, l: 0 }),
    win = winner === 'p';
  let cr = 20,
    xp = 15,
    cards = [],
    first = false;
  if (win) {
    const pv = rewardPreview(S, id);
    ({ first, cr, xp } = pv);
    p.w++;
    const D = [...new Set(DECKS[cm.deck])],
      W = D.map((i) => (own(S, i) < 3 ? 3 : 1));
    let q = rnd() * W.reduce((a, b) => a + b, 0),
      k = 0;
    for (; k < D.length - 1; k++) {
      q -= W[k];
      if (q <= 0) break;
    }
    cards = [D[k], ...rollCards(1, [Math.max(10, 60 - 5 * n), 28 + n, 8 + 2 * n, 1 + Math.round(n * 0.6)])];
    if (pv.bonus) cards.push(randomCard(pv.bonus));
  } else p.l++;
  const lvUp = gainXp(S, xp, cr),
    fresh = addCards(S, cards);
  return { win, cr, xp, cards, fresh, lvUp, first };
}
export function claimPrize(S, pz) {
  const cards = pz.cards.map((r) => randomCard(r)).filter(Boolean),
    lvUp = gainXp(S, pz.xp, pz.cr);
  return { win: true, cr: pz.cr, xp: pz.xp, cards, fresh: addCards(S, cards), lvUp, first: false };
}
/* ---------- shop ---------- */
export function buyPack(S, id) {
  const p = PACKS.find((x) => x.id === id);
  if (plv(S) < p.lv) return { ok: false, k: 'level', lv: p.lv };
  if (S.cr < p.price) return { ok: false, k: 'credits' };
  S.cr -= p.price;
  const cards = rollCards(p.n, p.w, p.f);
  return { ok: true, cards, fresh: addCards(S, cards) };
}
export function buyCard(S, id) {
  const need = UNLOCK_LV[C(id).rar];
  if (plv(S) < need) return { ok: false, k: 'level', lv: need };
  if (S.cr < cardPrice(id)) return { ok: false, k: 'credits' };
  S.cr -= cardPrice(id);
  return { ok: true, fresh: addCards(S, [id]) };
}
export function sellCard(S, id) {
  if (sellable(S, id) < 1) return { ok: false, k: 'needed' };
  S.col[id]--;
  if (!S.col[id]) delete S.col[id];
  S.cr += sellPrice(id);
  return { ok: true };
}
export const allCards = () => Object.values(CARDS).filter((c) => !c.pseudo && !c.plus && c.rar);
