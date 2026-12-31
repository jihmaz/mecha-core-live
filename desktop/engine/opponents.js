import { C, CARDS, DECKS, DECK_RULES, cardLv, legalizeDeck, maxCopies } from './cards.js';
import { nm } from './state.js';
import { COMMANDERS } from './ai.js';

/* ===================== CAMPAIGN OPPONENTS & DECK GENERATOR ===================== */
export const RK = { Common: 0, Rare: 1, Epic: 2, Legendary: 3 };
export function mul32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function pool() {
  return Object.values(CARDS).filter((c) => !c.pseudo && !c.plus && c.rar && c.type !== 'cmd');
}
export function genDeck(seed, p) {
  const R = mul32(seed),
    all = pool().filter((c) => RK[c.rar] <= p.maxR),
    cnt = {},
    out = [];
  const take = (c, mx) => {
    if ((cnt[c.id] || 0) >= Math.min(mx, maxCopies(c.id))) return false;
    cnt[c.id] = (cnt[c.id] || 0) + 1;
    out.push(c.id);
    return true;
  };
  const pick = (type, n, mx, f) => {
    const L = all.filter((c) => c.type === type && (!f || f(c)));
    if (!L.length) return;
    let g = 0;
    const W = L.map(
      (c) => (c.fac === p.fac ? 3 : c.fac === 'Neutral' ? 1.6 : 1) * (c.exp ? 1 + (p.exp || 0) * 2 : 1) * (1 + RK[c.rar] * (p.bias || 0)),
    );
    const T = W.reduce((a, b) => a + b, 0);
    while (n > 0 && g++ < 600) {
      let r = R() * T,
        i = 0;
      for (; i < L.length - 1; i++) {
        r -= W[i];
        if (r <= 0) break;
      }
      if (take(L[i], mx)) n--;
    }
  };
  /* deck doctrine: one of the four legal 30-card splits; at most 2 protocols (singletons), main guns and chassis in 3s/2s */
  const [nm, nw, na, ns] = DECK_RULES.combos[Math.floor(R() * DECK_RULES.combos.length)],
    np = Math.min(DECK_RULES.proto, ns - 2, R() < 0.5 ? 2 : 1);
  pick('mech', nm, 3, (c) => (c.tier || 1) <= p.tier);
  pick('weapon', nw, 3, (c) => cardLv(c) <= p.tier);
  pick('armor', na, 2, (c) => cardLv(c) <= p.tier);
  pick('system', ns - np, 2);
  pick('protocol', np, 1);
  /* a thin pool (early rarity caps) can leave a type short: top up the same type with looser copy limits, never cross types */
  const cntT = (t) => out.filter((id) => C(id).type === t).length,
    need = { mech: nm, weapon: nw, armor: na, system: ns - np, protocol: np };
  for (const t of Object.keys(need)) {
    let g = 0;
    while (cntT(t) < need[t] && g++ < 400) {
      const L = all.filter((c) => c.type === t && (t !== 'mech' || (c.tier || 1) <= p.tier));
      if (!L.length) break;
      take(L[Math.floor(R() * L.length)], 3);
    }
  }
  let g = 0;
  const rest = all.filter((c) => c.type === 'weapon' || c.type === 'armor');
  while (out.length < 30 && g++ < 800) take(rest[Math.floor(R() * rest.length)], 3);
  return out;
}
/* order = progression. existing commanders keep their hand-built decks */
export const OPP_LIST = [
  {
    id: 'drone',
    name: 'TRAINING DRONE T-0',
    cls: 'ROOKIE',
    portrait: 'pilot',
    col: '#7fd8a0',
    sector: 0,
    doctrine: 'Basic scripts. Fires what it has and rarely plans ahead.',
    app: { W: 6, A: 4, S: 3 },
    imp: 0.5,
    overlay: 0,
    stance: 'assault',
    skill: 0.22,
    gen: { maxR: 0, tier: 1, fac: 'Neutral', exp: 0, bias: 0 },
  },
  {
    id: 'baron',
    name: 'SCRAP BARON RAAD',
    cls: 'RAIDER',
    portrait: 'raad',
    col: '#e0a83a',
    sector: 0,
    doctrine: 'Heavy guns bolted onto salvage frames. Hits hard, folds when plated.',
    app: { W: 9, A: 3, S: 3 },
    imp: 0.8,
    overlay: 0,
    stance: 'assault',
    skill: 0.38,
    gen: { maxR: 0, tier: 1, fac: 'Vanguard', exp: 0, bias: 0 },
  },
  { id: 'ghost', sector: 0 },
  {
    id: 'sentinel',
    name: 'IRON SENTINEL KAZIM',
    cls: 'WARDEN',
    portrait: 'kazim',
    col: '#9af0ff',
    sector: 1,
    doctrine: 'A wall of stacked plating and patient counter-fire.',
    app: { W: 5, A: 9, S: 5 },
    imp: 0.6,
    overlay: 1,
    stance: 'aegis',
    skill: 0.55,
    gen: { maxR: 1, tier: 3, fac: 'Aegis', exp: 0.3, bias: 0.2 },
  },
  { id: 'aegis9', sector: 1 },
  {
    id: 'widow',
    name: 'STORM WIDOW',
    cls: 'HUNTER',
    portrait: 'lian',
    col: '#ffd25f',
    sector: 1,
    doctrine: 'Evasive strikes, jamming and scans. Never where you aim.',
    app: { W: 7, A: 4, S: 9 },
    imp: 0.8,
    overlay: 0,
    stance: 'evasive',
    skill: 0.66,
    gen: { maxR: 2, tier: 3, fac: 'Ghost', exp: 0.5, bias: 0.3 },
  },
  { id: 'vex', sector: 2 },
  {
    id: 'reaper',
    name: 'DAWN REAPER',
    cls: 'ELITE',
    portrait: 'shadow',
    col: '#ff3b5c',
    sector: 2,
    doctrine: 'Iron Dawn prototypes. Every turn is an alpha strike.',
    app: { W: 11, A: 3, S: 5 },
    imp: 1,
    overlay: 0,
    stance: 'assault',
    skill: 0.8,
    gen: { maxR: 2, tier: 3, fac: 'Vanguard', exp: 1.2, bias: 0.5 },
  },
  {
    id: 'architect',
    name: 'NULL ARCHITECT',
    cls: 'MASTER',
    portrait: 'pilot',
    col: '#c08aff',
    sector: 2,
    doctrine: 'Perfect information, perfect timing. Plays the whole board.',
    app: { W: 8, A: 7, S: 8 },
    imp: 0.9,
    overlay: 1,
    stance: 'aegis',
    skill: 0.92,
    gen: { maxR: 3, tier: 3, fac: 'Neutral', exp: 0.8, bias: 0.6 },
  },
  {
    id: 'overlord',
    name: 'OVERLORD CORE',
    cls: 'BOSS',
    portrait: 'shadow',
    col: '#ffffff',
    sector: 3,
    doctrine: "The citadel's sovereign intelligence. Legendary chassis, flawless play.",
    app: { W: 10, A: 9, S: 9 },
    imp: 1,
    overlay: 1,
    stance: 'assault',
    skill: 1,
    gen: { maxR: 3, tier: 3, fac: 'Neutral', exp: 1, bias: 1.2 },
  },
];
/* league-only rival (not part of the campaign ladder) */
export const LEAGUE_EXTRA = [
  {
    id: 'warden',
    name: 'DESERT WARDEN SAHRA',
    cls: 'RANGER',
    portrait: 'pilot',
    col: '#7fe0c8',
    doctrine: 'A patient frontier ranger: mixed arms, steady plating and clean timing.',
    app: { W: 8, A: 6, S: 6 },
    imp: 0.8,
    overlay: 0,
    stance: 'aegis',
    skill: 0.7,
    gen: { maxR: 2, tier: 3, fac: 'Neutral', exp: 0.5, bias: 0.35 },
  },
];
export const SECTORS = ['OUTER RIM', 'FOUNDRY BELT', 'CORE CITADEL', 'THE SOVEREIGN'];
export const OPPS = OPP_LIST.map((o) => o.id);
export function setupOpps() {
  for (const k in DECKS) DECKS[k] = legalizeDeck(DECKS[k]);
  OPP_LIST.forEach((o, i) => {
    if (o.gen) {
      const dn = 'Opp_' + o.id;
      DECKS[dn] = genDeck(1000 + i * 77, o.gen);
      COMMANDERS[o.id] = {
        id: o.id,
        name: o.name,
        cls: o.cls,
        deck: dn,
        doctrine: o.doctrine,
        app: o.app,
        imp: o.imp,
        overlay: o.overlay,
        stance: o.stance,
        skill: o.skill,
        col: o.col,
        portrait: o.portrait,
      };
    }
    COMMANDERS[o.id].n = i + 1;
    COMMANDERS[o.id].sector = o.sector;
  });
  LEAGUE_EXTRA.forEach((o, i) => {
    const dn = 'Opp_' + o.id;
    DECKS[dn] = genDeck(5000 + i * 91, o.gen);
    COMMANDERS[o.id] = {
      id: o.id,
      name: o.name,
      cls: o.cls,
      deck: dn,
      doctrine: o.doctrine,
      app: o.app,
      imp: o.imp,
      overlay: o.overlay,
      stance: o.stance,
      skill: o.skill,
      col: o.col,
      portrait: o.portrait,
      n: 5,
      sector: 1,
    };
  });
  /* the last five of the campaign think before they act (think.js), wherever they are met */
  for (const id of OPPS.slice(-5)) COMMANDERS[id].thinks = 1;
  COMMANDERS.ghost.skill = 0.55;
  COMMANDERS.aegis9.skill = 0.7;
  COMMANDERS.vex.skill = 0.85;
}
