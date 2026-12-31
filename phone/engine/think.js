/* The thinking opponent. Before it picks a stance, a main-phase plan or an attack it plays each option out a few turns ahead
   on private copies of the match and keeps the one that ends best. It works only from what a person in its seat could know:
   public cards, face-up gear, stances already shown, and (with memory) every card the other side was made to reveal.
   Hidden cards are dealt anew for each imagined match; cards it remembers are dealt where they can still be. */
import { C, OPP, cardLv, fitsChassis, maxCopies } from './cards.js';
import { canSee, isMech, loadedBays, mechsInHand, mulberry } from './state.js';
import { famTag, aimable } from './armor.js';
import { attack, attackOptions, pairOk } from './attack.js';
import { canUlt, ultimate } from './damage.js';
import { COMMANDERS, aiMain, makeAI } from './ai.js';
import { pool } from './opponents.js';
import { endPhase, takeTurn } from './turn.js';

const cp = (x) => JSON.parse(JSON.stringify(x));
const ST = ['assault', 'aegis', 'evasive'];
const mix = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cnt = (L) => L.reduce((o, id) => ((o[id] = (o[id] || 0) + 1), o), {});

/* ---------- one possible truth, seen from `me` ---------- */
const TYPES = { mech: 10, weapon: 9, armor: 6, system: 4, protocol: 1 };
let POOL = null;
export function imagine(G, me, r, o) {
  const O = OPP(me), g = { ...G, p: cp(G.p), e: cp(G.e), fields: cp(G.fields), pts: G.pts && { ...G.pts }, memo: undefined, log: [], onLog: null, fx: async () => {}, over: null };
  const E = g[O], m = E.pri, T = G[O];
  mix(g[me].deck, r);
  if (o.cheat) { const L = mix([...E.hand, ...E.deck], r); E.hand = L.splice(0, E.hand.length); E.deck = L; }
  else {
    POOL ||= pool().reduce((a, c) => ((a[c.type] ||= []).push(c), a), {});
    const pub = [...E.grave], hid = [];
    if (m) {
      pub.push(m.cid, ...m.cores.map((c) => c.cid), ...m.O.filter((s) => s && !C(s.cid).pseudo).map((s) => s.cid));
      for (const t of ['W', 'A', 'S']) m[t].forEach((s, i) => { if (s && !C(s.cid).pseudo) (canSee(G, me, O, T.pri[t][i]) ? pub.push(s.cid) : hid.push([t, i, s])); });
    }
    const have = cnt(pub), byT = {};
    pub.forEach((id) => { const t = C(id).type; byT[t] = (byT[t] || 0) + 1; });
    /* remembered cards not yet out in the open: still in the deck, or drawn since */
    const inDeck = [], drawn = [];
    if (o.memory && G.memo) {
      const M = G.memo[me], left = { ...have }, p = M.at ? Math.min(1, E.deck.length / M.at) : 0;
      for (const id of M.seen) { if (left[id]) { left[id]--; continue; } (r() < p ? inDeck : drawn).push(id); have[id] = (have[id] || 0) + 1; byT[C(id).type] = (byT[C(id).type] || 0) + 1; }
    }
    const deal = (type, ok) => {
      for (let k = 0; k < 40; k++) { const L = POOL[type], c = L[Math.floor(r() * L.length)]; if ((!ok || ok(c)) && (have[c.id] || 0) < maxCopies(c.id)) { have[c.id] = (have[c.id] || 0) + 1; byT[type] = (byT[type] || 0) + 1; return c.id; } }
      const L = POOL[type].filter((c) => !ok || ok(c)); return (L.length ? L[Math.floor(r() * L.length)] : POOL[type][0]).id;
    };
    const any = (bare) => { const w = Object.keys(TYPES).map((t) => (bare && t === 'mech' ? 0 : Math.max(0.3, TYPES[t] - (byT[t] || 0)))); let x = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) if ((x -= w[i]) <= 0) return deal(Object.keys(TYPES)[i]); return deal('weapon'); };
    /* face-down gear */
    for (const [t, i] of hid) {
      const s = m[t][i], fam = t === 'A' ? famTag(T.pri.A[i]) : null;
      const ok = (c) => (t === 'S' ? c.type === 'system' || (c.type === 'protocol' && c.fd) : c.type === (t === 'W' ? 'weapon' : 'armor')) && (t === 'S' || fitsChassis(m, c.id)) && (!fam || c.family === fam);
      const j = drawn.findIndex((id) => ok(C(id)));
      const id = j >= 0 && r() < 0.6 ? drawn.splice(j, 1)[0] : t === 'S' && r() < 0.2 ? deal('protocol', ok) : deal(t === 'W' ? 'weapon' : t === 'A' ? 'armor' : 'system', ok), c = C(id);
      s.cid = id;
      if (t === 'A') { const u = s.max - s.integ; s.max = c.abs; s.integ = Math.max(1, c.abs - u); }
      if (t === 'W') { const u = s.max - s.dur; s.max = c.dur; s.dur = Math.max(1, c.dur - (u || 0)); }
      if (t === 'S') { s.charges = c.hp || 0; s.set = c.type === 'protocol' ? true : undefined; }
    }
    E.hangar.forEach((b) => { if (b.cid && !b.up) b.cid = deal('mech'); });
    const nh = E.hand.length, nd = E.deck.length;
    while (drawn.length > nh) inDeck.push(drawn.pop());
    /* nothing to bring down a moment ago: only cards drawn since can be Mechs */
    const M = o.memory && G.memo ? G.memo[me] : null, fresh = M && M.bare ? Math.max(0, M.at - nd) : 99;
    E.hand = [...drawn]; while (E.hand.length < nh) E.hand.push(any(E.hand.length >= fresh));
    while (inDeck.length > nd) inDeck.pop();
    E.deck = [...inDeck]; while (E.deck.length < nd) E.deck.push(any());
    mix(E.deck, r);
  }
  if (m && m.stance && !m.stRev) { const f = (G.memo && G.memo[me].st) || {}, w = ST.map((s) => 1 + (f[s] || 0)); let x = r() * (w[0] + w[1] + w[2]); m.stance = ST.find((s, i) => (x -= w[i]) <= 0) || 'aegis'; }
  return g;
}
/* roughly what one more Mech costs in the points mode */
const PER = 3.4;
const side = (g, P) => { const left = g.pts ? g.pts[P.id] / PER : g.K - P.lost - 1, res = mechsInHand(P).length + loadedBays(P).length; return Math.min(left, res + 0.7) + (P.pri ? P.pri.hull / 26 + P.pri.A.reduce((a, x) => a + (x ? x.integ : 0), 0) / 60 : 0.75); };
const worth = (g, me) => (g.over ? (g.over.winner === me ? 1 : g.over.winner ? 0 : 0.5) : 1 / (1 + Math.exp(-1.9 * (side(g, g[me]) - side(g, g[OPP(me)])))));

export function makeThinker(profile, o = {}) {
  const K = o.K || 6, H = o.H || 6, use = o.use || { stance: 1, main: 1, combat: 1 }, base = makeAI(profile), PR = COMMANDERS[profile] || COMMANDERS.auto, r = mulberry(o.seed || 7), st = o.stats || {}, rest0 = makeAI('auto');
  const plans = { own: PR, weld: { ...PR, id: 'ghost' }, noArmor: { ...PR, app: { ...PR.app, A: -20 } }, noSys: { ...PR, app: { ...PR.app, S: -20 } }, idle: null };
  async function rest(g, me, from) {
    const t0 = g.turn;
    if (from === 'MAIN') { g.phase = 'MAIN'; await g.ctl[me].main(g, me); if (g.over) return; }
    if (from !== 'END') { g.phase = 'COMBAT'; if (g[me].pri) await g.ctl[me].combat(g, me); if (g.over) return; }
    g.phase = 'END'; await endPhase(g, me); if (g.over) return; g.active = OPP(me);
    while (!g.over && g.turn - t0 < H) { await takeTurn(g, g.active); g.active = OPP(g.active); }
  }
  async function best(G, me, L, apply) {
    if (L.length < 2) return L[0];
    const v = L.map(() => 0);
    for (let k = 0; k < K; k++) {
      const w = imagine(G, me, r, o), s = Math.floor(r() * 1e9);
      for (let i = 0; i < L.length; i++) {
        const g = { ...w, p: cp(w.p), e: cp(w.e), fields: cp(w.fields), pts: w.pts && { ...w.pts }, log: [], rng: mulberry(s), ctl: { p: rest0, e: rest0 } };
        try { await apply(g, L[i]); v[i] += worth(g, me); } catch (e) { v[i] += 0.5; st.err = (st.err || 0) + 1; st.last = e.stack; }
      }
      if (o.breathe) await o.breathe();
    }
    return L[v.indexOf(Math.max(...v))];
  }
  return {
    ...base,
    async decide(G, pid, k, d) {
      const a = await base.decide(G, pid, k, d);
      if (k !== 'stance' || !use.stance || !G[pid].pri) return a;
      return { ...a, stance: await best(G, pid, ST, async (g, s) => { g[pid].pri.stance = s; g[pid].pri.stRev = false; await rest(g, pid, 'MAIN'); }) };
    },
    async main(G, pid) {
      if (!use.main || !G[pid].pri) return base.main(G, pid);
      const n = await best(G, pid, Object.keys(plans), async (g, n) => { g.phase = 'MAIN'; if (plans[n]) await aiMain(g, pid, plans[n]); if (!g.over) await rest(g, pid, 'COMBAT'); });
      if (plans[n]) await aiMain(G, pid, plans[n]);
    },
    async combat(G, pid) {
      const O = OPP(pid);
      if (!use.combat || !G[pid].pri || !G[O].pri) return base.combat(G, pid);
      const op = attackOptions(G, pid), L = ['own', 'none'];
      if (!op.why) {
        const T = aimable(G[O].pri), tg = T.length ? T : [null], W = op.weapons.filter((x) => !x.why);
        for (const t of tg) { for (const w of W) L.push({ kind: 'w', w: w.i, tgt: t }); if (!op.melee.why) L.push({ kind: 'melee', tgt: t }); }
        if (op.salvo) for (let a = 0; a < W.length; a++) for (let b = a + 1; b < W.length; b++) { const p = pairOk(G, pid, W[a].i, W[b].i) ? [a, b] : [b, a]; if (pairOk(G, pid, W[p[0]].i, W[p[1]].i)) L.push({ kind: 'salvo', a: { w: W[p[0]].i, tgt: tg[0] }, b: { w: W[p[1]].i, tgt: tg[0] } }); }
      }
      const run = async (g, c) => { if (c === 'none') return; if (c === 'own') return base.combat(g, pid); if (!canUlt(g, pid)) { await ultimate(g, pid); if (g.over || !g[pid].pri || !g[O].pri) return; } await attack(g, pid, cp(c)); };
      const c = await best(G, pid, L, async (g, x) => { g.phase = 'COMBAT'; await run(g, x); if (!g.over) await rest(g, pid, 'END'); });
      await run(G, c);
    },
  };
}
