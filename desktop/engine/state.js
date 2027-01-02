import { C } from './cards.js';
import { ecmUp, nullSig, stand } from './armor.js';

/* ---------- seeded randomness ---------- */
export function mulberry(a) {
  const fn = function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  fn.state = () => a >>> 0;
  return fn;
}
export function packGame(G) {
  const { rng, ctl, fx, onLog, _resume, ...rest } = G;
  const snap = JSON.parse(JSON.stringify(rest));
  snap.rngState = rng && rng.state ? rng.state() : G.seed;
  return snap;
}
export function unpackGame(snap) {
  const G = JSON.parse(JSON.stringify(snap));
  G.rng = mulberry(G.rngState != null ? G.rngState : G.seed);
  delete G.rngState;
  G.ctl = {};
  G.fx = async () => {};
  G._resume = true;
  return G;
}
export function shuffle(G, a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(G.rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/* ---------- creation ---------- */
export function mkPlayer(G, id, deck, name) {
  return {
    id,
    name,
    deck: shuffle(G, deck.slice()),
    hand: [],
    grave: [],
    pri: null,
    hangar: Array(G.H)
      .fill(0)
      .map(() => ({ cid: null, sealed: false, up: false, dmg: 0, ticks: 0 })),
    lost: 0,
    fatigue: 0,
    loopQ: [],
    auras: [],
    cmdSpent: false,
    attacks: 0,
    tax: 0,
    lostAny: false,
    phaseFirst: true,
    precision: false,
    launchBonus: false,
    pairT: 0,
    stats: { dmg: 0, shots: 0, cmds: 0, resp: 0 },
  };
}
/* legacyFields: the newest web build's timing of two fields, switched on only by the comparison test */
export const RULES = { legacyFields: false };
/* What each side has been made to show, for an opponent that remembers: cards that went back into the deck, and stances. Imagined matches carry no memory. */
const mem0 = () => ({ seen: [], at: 0, st: {}, bare: 0 });
export function noteReveal(G, owner, ids, bare) {
  const M = G.memo && G.memo[owner === 'p' ? 'e' : 'p'];
  if (!M) return;
  const n = (L) => L.reduce((o, id) => ((o[id] = (o[id] || 0) + 1), o), {}),
    a = n(M.seen),
    b = n(ids);
  for (const id in b) a[id] = Math.max(a[id] || 0, b[id]);
  M.seen = Object.keys(a).flatMap((id) => Array(a[id]).fill(id));
  M.at = G[owner].deck.length;
  M.bare = bare ? 1 : 0; // no Mech was in the hand at that moment
}
export function noteStance(G, owner, s) {
  const M = G.memo && G.memo[owner === 'p' ? 'e' : 'p'];
  if (M) M.st[s] = (M.st[s] || 0) + 1;
}
export function newGame(o) {
  const G = {
    seed: o.seed || Date.now() % 1e9,
    turn: 0,
    active: null,
    first: null,
    phase: 'SETUP',
    fields: [],
    log: [],
    over: null,
    K: o.challenge ? 4 : 3,
    H: o.challenge ? 3 : 2,
    ctl: {},
    fx: async () => {},
    uid: 1,
    memo: { p: mem0(), e: mem0() },
  };
  G.rng = mulberry(G.seed);
  if (o.points > 0) {
    G.mode = 'points';
    G.ptsMax = o.points;
    G.pts = { p: o.points, e: o.points };
  }
  if (o.perk) G.perk = { p: Object.assign({}, o.perk) };
  G.p = mkPlayer(G, 'p', o.pDeck, o.pName || 'Commander');
  G.e = mkPlayer(G, 'e', o.eDeck, o.eName || 'AI');
  return G;
}
/* STANCES. Each has a gain that depends on the state of the Mech, and a price. Whole numbers only; all of them are in STANCE_N, by level (LV1, LV2, LV3) or by frame.
   Assault: +level damage a shot, `fit` more while its hull is above half. Price: each shot costs `cost` more energy, and the first shot of every enemy attack hits harder (`open`).
   Aegis: every attack loses `guard` (and `firm` more with the hull at half or below), once however many shots it has, and at least 1 of each shot gets through; each weapon of a dual salvo is an attack; the hull mends at the end of the turn by frame, up to half (`mend`). Price: its own shots lose `weak`, and no melee, assault frames excepted.
   Evasive: the targeting radar has six sectors around the Mech; `safe` of them deflect the whole attack while its hull is above half and no plate stands, `safeLow` otherwise. Price: the reactor recharges by `slow` less. */
export const STANCE_N = {cost: 1, fit: 2, open: [1, 4, 4], guard: [2, 2, 2], firm: 2, mend: {tank: 6, assault: 5, recon: 4}, weak: 1, safe: 2, safeLow: 1, slow: 3};
export const dangerLine = (m) => Math.floor(m.maxHull / 2);
export const soundHull = (m) => m.hull > dangerLine(m);
/* what Aegis takes off each attack */
export const stanceGuard = (m) => (m.stance === 'aegis' && !m.st.inv ? STANCE_N.guard[m.tier - 1] + (soundHull(m) ? 0 : STANCE_N.firm) : 0);
export const stanceOpen = (m) => (m.stance === 'assault' ? STANCE_N.open[m.tier - 1] : 0);
export const stanceMend = (m) => Math.max(0, Math.min(dangerLine(m) - m.hull, mendOf(m)));
export const mendOf = (m) => STANCE_N.mend[m.frame];
export const openMech = (m) => soundHull(m) && !plates(m).length;
export const safeBase = (m) => (openMech(m) ? STANCE_N.safe : STANCE_N.safeLow);
export function mkMech(G, cid) {
  const c = C(cid);
  return {
    uid: G.uid++,
    cid,
    hull: c.hull,
    maxHull: c.hull,
    nrg: c.nrg,
    maxNrg: c.nrg,
    rch: c.rch,
    dmgB: 0,
    tier: c.tier,
    frame: c.frame,
    trait: c.trait,
    perk: c.perk,
    bar: c.perk === 'crate' ? 3 : 0,
    W: Array(c.bays[0]).fill(null),
    A: Array(c.bays[1]).fill(null),
    S: Array(c.bays[2]).fill(null),
    O: Array(c.bays[0]).fill(null),
    breached: Array(c.bays[1]).fill(false),
    cores: [],
    stance: null,
    st: { heat: 0, stun: [], corr: null, cryo: 0, inv: 0, lock: 0 },
    od: false,
    ultUsed: false,
    reboot: false,
    off: 0,
    rebootFresh: false,
    ledger: 0,
    lastDmg: 0,
    momentum: false,
    hitRun: 0,
    untouchable: false,
    freeFire: 0,
    ovc: null,
    deployedTurn: G.turn,
  };
}
/* ---------- logging & helpers ---------- */
export function log(G, msg, pid, k) {
  G.log.push({ t: G.turn, msg, pid, k });
  if (G.log.length > 400) G.log.shift();
  if (G.onLog) G.onLog(G.log[G.log.length - 1]);
}
export const nm = (id) => (C(id) ? C(id).name : id);
export function who(G, pid) {
  return pid === 'p' ? 'You' : G.e.name;
}
export function aura(P, k) {
  return P.auras.find((a) => a.k === k);
}
export function addAura(P, k, left, data) {
  const a = P.auras.find((x) => x.k === k);
  if (a) {
    a.left = Math.max(a.left, left);
    Object.assign(a, data || {});
    return a;
  }
  const n = { k, left, ...(data || {}) };
  P.auras.push(n);
  return n;
}
export function takeAura(P, k) {
  const i = P.auras.findIndex((a) => a.k === k);
  if (i < 0) return null;
  return P.auras.splice(i, 1)[0];
}
export function field(G, k) {
  return G.fields.find((f) => f.id === k);
}
export const isMech = (id) => C(id) && C(id).type === 'mech';
export function liveW(m) {
  return m.W.map((s, i) => (s ? i : -1)).filter((i) => i >= 0);
}
export function stunned(m, t, i) {
  return m.st.stun.some((s) => s.t === t && s.i === i);
}
/* Takes up to n energy out of a Mech's reactor and answers how much came out. While the Mech is offline and charging nothing can take any:
   every effect that drains goes through here */
export function drain(m, n) {
  if (!m || m.reboot) return 0;
  const d = Math.max(0, Math.min(n, m.nrg));
  m.nrg -= d;
  return d;
}
export const CHARGING = 'The enemy Mech is offline and charging: nothing drains it';
export const charging = (G, pid) => !!(G[pid].pri && G[pid].pri.reboot);
export function phantom(G, pid) {
  const P = G[pid],
    m = P.pri;
  if (!m) return false;
  return m.trait === 'Phantom Shielding' || !!aura(P, 'ghostproto') || !!aura(P, 'radarjam') || ecmUp(m);
}
export function hasRadar(G, pid) {
  const P = G[pid],
    m = P.pri;
  if (!m || aura(P, 'blind')) return false;
  return m.S.some((s, i) => s && s.on && C(s.cid).kind === 'RADAR' && !stunned(m, 'S', i));
}
/* what viewer may see of owner's slot */
export function canSee(G, viewer, owner, slot) {
  if (!slot) return false;
  if (viewer === owner) return true;
  if (G.perk && G.perk[viewer] && G.perk[viewer].radar && slot.integ !== undefined && !phantom(G, owner)) return true;
  if (slot.up && !(slot.dur !== undefined && G[owner].pri && nullSig(G[owner].pri))) return true;
  return hasRadar(G, viewer) && !phantom(G, owner);
}
export function thrOD(m) {
  return m.S.some((s) => s && s.on && C(s.cid).kind === 'BOOST_OVERDRIVE_THRESHOLD') ? 0.4 : 0.3;
}
export function odLine(m) {
  return Math.floor(m.maxHull * thrOD(m) + 1e-9);
}
export function plates(m) {
  const L = [];
  m.O.forEach((s, i) => {
    if (s && s.integ > 0) L.push({ t: 'O', i });
  });
  m.A.forEach((s, i) => {
    if (s && s.integ > 0) L.push({ t: 'A', i });
  });
  return L;
}
export function slotOf(m, t) {
  return t === 'O' ? m.O[t.i] : m.A[t.i];
}
export function getAbs(m, tg) {
  return tg.t === 'O' ? m.O[tg.i] : m.A[tg.i];
}
export function mechsInHand(P) {
  return P.hand.filter(isMech);
}
export function loadedBays(P) {
  return P.hangar.map((b, i) => (b.cid && !b.sealed ? i : -1)).filter((i) => i >= 0);
}
/* HANGAR BAYS. The first bay is the Support Bay: the Mech in it lends the aura of its class. The second is the Launch Bay: no aura, but the Mech
   that launches from it arrives with more energy and a barrier. A third bay, in the long match, is another Support Bay.
   With both bays full, two Mechs of one class raise the Primary's maximum energy, and two different classes take 1 off the first upgrade
   that costs anything in each of one's turns. When the last point is spent, whatever is still parked is stripped for the Primary. */
export const BAY_N = { launchNrg: 2, launchBar: 2, salvageHull: 2, salvageNrg: 2, pairNrg: 1, pairSave: 1 };
export const isLaunchBay = (i) => i === 1;
export function hangarAura(G, pid, frame) {
  const P = G[pid];
  if (aura(P, 'hangarSupp')) return 0;
  return P.hangar.filter((b, i) => b.cid && !b.sealed && !isLaunchBay(i) && C(b.cid).frame === frame).length;
}
/* 'same' | 'mixed' | null */
export function bayPair(G, pid) {
  const P = G[pid],
    [a, b] = P.hangar;
  if (!a || !b || !a.cid || !b.cid || a.sealed || b.sealed || aura(P, 'hangarSupp')) return null;
  return C(a.cid).frame === C(b.cid).frame ? 'same' : 'mixed';
}
/* keeps the Primary's maximum energy in step with the pair; called wherever the bays, the Primary or the suppression can change */
export function syncBays(G, pid) {
  const m = G[pid].pri;
  if (!m) return;
  const on = bayPair(G, pid) === 'same';
  if (on === !!m.pairN) return;
  if (on) {
    m.pairN = BAY_N.pairNrg;
    m.maxNrg += m.pairN;
    log(G, 'Hangar pair of one class: +' + m.pairN + ' max NRG.', pid, 'good');
  } else {
    const n = m.pairN;
    m.maxNrg -= n;
    if (m.nrg > m.maxNrg) m.nrg = Math.max(m.maxNrg, m.nrg - n);
    m.pairN = 0;
    log(G, 'Hangar pair broken: −' + n + ' max NRG.', pid);
  }
}
export function dmgBonusMounted(m) {
  let b = m.dmgB + (stand(m, 'sponson') ? 1 : 0);
  m.S.forEach((s, i) => {
    if (s && s.on && !stunned(m, 'S', i) && C(s.cid).kind === 'TARGETING') b += C(s.cid).amt;
  });
  if (m.ovc) b += m.ovc.dmg;
  return b;
}
export function meleeAmp(m) {
  let b = 0;
  m.S.forEach((s, i) => {
    if (s && s.on && !stunned(m, 'S', i) && C(s.cid).kind === 'BUFF_MELEE_DAMAGE') b += C(s.cid).amt;
  });
  return b;
}
export function spare(m, fam) {
  const L = liveW(m);
  if (L.length < 2) return 0;
  return L.slice(1).filter((i) => C(m.W[i].cid).fam === fam).length;
}
