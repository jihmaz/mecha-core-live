export const CARDS = {},
  CMDS = {};
export let DECKS = {};
export const C = (id) => CARDS[id];
export const OPP = (p) => (p === 'p' ? 'e' : 'p');
export const FAMN = { bal: 'Ballistic', eng: 'Energy', mel: 'Melee' };
export const BRAND = { eng: 'Heat Lock', bal: 'System Jamming', mel: 'Module Stun' };
export const STN = { assault: 'Assault', aegis: 'Aegis', evasive: 'Evasive' };
export const FRN = { assault: 'Assault', tank: 'Heavy Tank', recon: 'Recon' };
export const TIERN = ['', 'Light', 'Medium', 'Heavy'];
/* RULE: a weapon or armor plate may only ever sit on a Mech whose level (tier, after any points-mode cut) is at least the card's level */
export function fitsChassis(m, cid) {
  return !!m && cardLv(cid) <= (m.tier || 1);
}
export function loadCards(D) {
  [...D.mechs, ...D.weapons, ...D.armor, ...D.systems, ...D.protos].forEach((c) => (CARDS[c.id] = c));
  D.cmds.forEach((c) => (CMDS[c.id] = c));
  D.mechs.forEach((m) => {
    m.cmd = m.cmdId ? CMDS[m.cmdId] : D.cmds.find((c) => c.on === m.name);
  });
  // special abilities as shared keywords (fx) so any card can carry them
  const LEG = {
    w_executioner: ['exec'],
    w_overload_coil: ['coil'],
    w_flurry: ['flurry'],
    w_drain_arc: ['drain', 2],
    w_nanite_injector: ['corrode', 2],
    w_cryo_beam: ['cryo'],
    s_tactical_telemetry: ['peek'],
  };
  for (const id in LEG) {
    const c = CARDS[id];
    if (c && !c.fx) {
      c.fx = LEG[id][0];
      if (LEG[id][1] != null) c.fxv = LEG[id][1];
      if (LEG[id][2]) c.fxfam = LEG[id][2];
    }
  }
  DECKS = D.decks;
  // pseudo plates created by rules (never in decks)
  CARDS.x_scrapweld = { id: 'x_scrapweld', type: 'armor', name: 'Scrap Weld', abs: 1, cost: 0, text: 'Emergency 1-integrity weld.', pseudo: 1 };
  CARDS.x_overlay3 = { id: 'x_overlay3', type: 'armor', name: 'Scramble Shield', abs: 3, cost: 0, text: '3 HP launch shield overlay.', pseudo: 1 };
  CARDS.x_bloom = {
    id: 'x_bloom',
    type: 'armor',
    name: 'Bloom Overlay',
    abs: 2,
    cost: 0,
    text: 'Vented plasma shield. Turns blades away.',
    pseudo: 1,
    ward: 1,
  };
  CARDS.x_unk = { id: 'x_unk', type: 'armor', name: 'Unknown Plate', abs: 3, cost: 0, text: 'Face-down plate (identity hidden).', pseudo: 1 };
  CARDS.x_fist = {
    id: 'x_fist',
    type: 'weapon',
    name: 'Basic Melee Strike',
    fam: 'mel',
    dmg: 4,
    shots: 1,
    cost: 2,
    dur: 0,
    tier: 1,
    pierce: false,
    pseudo: 1,
  };
}
/* ---------- deck-building level: tier for Mechs & Weapons, rarity otherwise. Copies: LV1 ×3, LV2 ×2, LV3 ×1 ---------- */
export function cardLv(c) {
  if (typeof c === 'string') c = C(c);
  if (!c) return 1;
  if (c.tier) return Math.max(1, Math.min(3, c.tier));
  return { Common: 1, Rare: 2, Epic: 2, Legendary: 3 }[c.rar] || 1;
}
export function maxCopies(id) {
  return [0, 3, 2, 1][cardLv(id)];
}
/* deck doctrine (Weapon-Forward): 30 cards = Mech 10-11, Weapon 8-9, Armor 5-6, Systems+Protocols 4-5 (max 2 Protocols).
   Copies: LV1 x3, LV2 x2, LV3 x1. Each combo below sums to 30. */
export const DECK_RULES = {
  mech: [10, 11],
  weapon: [8, 9],
  armor: [5, 6],
  sp: [4, 5],
  proto: 2,
  combos: [
    [10, 9, 6, 5],
    [11, 9, 6, 4],
    [11, 9, 5, 5],
    [11, 8, 6, 5],
  ],
};
export function deckComp(d) {
  const c = { mech: 0, weapon: 0, armor: 0, system: 0, protocol: 0 };
  (d || []).forEach((id) => {
    const k = C(id);
    if (k && k.type in c) c[k.type]++;
  });
  c.sp = c.system + c.protocol;
  return c;
}
export function deckAdvice(d) {
  const c = deckComp(d),
    R = DECK_RULES,
    w = [];
  const chk = (lbl, v, r) => {
    if (v < r[0] || v > r[1]) w.push(lbl + ' ' + v + ' (aim ' + r[0] + '-' + r[1] + ')');
  };
  chk('Mech', c.mech, R.mech);
  chk('Weapon', c.weapon, R.weapon);
  chk('Armor', c.armor, R.armor);
  chk('Systems+Protocols', c.sp, R.sp);
  if (c.protocol > R.proto) w.push('Protocols ' + c.protocol + ' (max ' + R.proto + ')');
  return w;
}
export function legalizeDeck(d) {
  const cnt = {},
    out = [],
    cut = [];
  for (const id of d) {
    if (!C(id)) continue;
    cnt[id] = (cnt[id] || 0) + 1;
    if (cnt[id] <= maxCopies(id)) out.push(id);
    else cut.push(id);
  }
  const fac = {};
  out.forEach((id) => {
    const f = C(id).fac;
    fac[f] = (fac[f] || 0) + 1;
  });
  for (const id of cut) {
    const c = C(id);
    const L = Object.values(CARDS)
      .filter(
        (x) =>
          !x.pseudo &&
          x.rar &&
          x.type === c.type &&
          (cnt[x.id] || 0) < maxCopies(x.id) &&
          cardLv(x) <= cardLv(c) &&
          (c.type !== 'mech' || x.frame === c.frame || true),
      )
      .sort(
        (a, b) =>
          (fac[b.fac] || 0) - (fac[a.fac] || 0) ||
          (b.type === 'mech' && b.frame === c.frame) - (a.type === 'mech' && a.frame === c.frame) ||
          cardLv(b) - cardLv(a) ||
          (a.exp ? 1 : 0) - (b.exp ? 1 : 0) ||
          a.id.localeCompare(b.id),
      );
    const r = L[0];
    if (r) {
      out.push(r.id);
      cnt[r.id] = (cnt[r.id] || 0) + 1;
    }
  }
  return out;
}
