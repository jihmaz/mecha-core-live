import { stunned, BAY_N, CHARGING, aura, bayPair, charging, hangarAura, isMech, log, mkMech, nm, syncBays } from './state.js';
import { C, TIERN, cardLv, fitsChassis } from './cards.js';
import { applyLegacy, bootSystem, mkW } from './turn.js';
import { armInstall, harmonize, stand } from './armor.js';
import { checkODsync } from './damage.js';
import { trigger } from './protocols.js';

/* ---------- deployment, cores, hangar ---------- */
/* ---------- POINTS MODE: every Mech fielded as Primary spends the price of its level (2, 3 or 5) from the side's point pool.
   The Mech that spends the last point is the last stand: the hangar seals, what is parked in it is stripped for that Mech, and its destruction ends the match. ---------- */
export function perkBarrier(G, pid) {
  const pk = G.perk && G.perk[pid];
  if (pk && pk.nrg && !pk.nrgUsed && G[pid].pri) {
    pk.nrgUsed = 1;
    G[pid].pri.maxNrg++;
    G[pid].pri.nrg++;
    log(G, 'Cold Start contract: ' + nm(G[pid].pri.cid) + ' takes the field with +1 NRG.', pid, 'good');
  }
  if (!pk || !pk.barrier || !G[pid].pri || !G[pid].lost) return;
  const m = G[pid].pri;
  if (m.O.length && !m.O[0]) {
    m.O[0] = { cid: 'x_overlay3', up: true, integ: 3, max: 3 };
    log(G, 'Reserve Barrier contract: ' + nm(m.cid) + ' arrives behind a 3 HP barrier.', pid, 'good');
  }
}
export function mechLv(cid) {
  return Math.max(1, Math.min(3, cardLv(cid)));
}
/* what a level costs, and the pool a side starts with unless the match says otherwise */
export const PRICE = [2, 3, 5],
  POOL = 12;
export function mechPts(cid) {
  return PRICE[mechLv(cid) - 1];
}
export function ptsLeft(G, pid) {
  return G.pts ? G.pts[pid] : null;
}
export function pointCut(G, pid, cid) {
  if (!G.pts) return 0;
  return Math.max(0, mechPts(cid) - G.pts[pid]);
}
export function chargeMech(G, pid, cid) {
  if (!G.pts) return 0;
  const P = G[pid],
    lv = mechLv(cid),
    full = mechPts(cid),
    c = Math.min(full, G.pts[pid]),
    d = full - c;
  G.pts[pid] -= c;
  log(
    G,
    (pid === 'p' ? 'You commit ' : G[pid].name + ' commits ') +
      nm(cid) +
      ' (LV' +
      lv +
      '): ' +
      c +
      ' point' +
      (c > 1 ? 's' : '') +
      ' spent — ' +
      G.pts[pid] +
      ' left.',
    pid,
    'good',
  );
  /* under-pointed Mech: short by d points -> loses that share of its hull and reactor and fights at the highest lower level the points paid would buy (cannot mount heavier weapons) */
  if (d > 0 && P.pri && P.pri.cid === cid) {
    const m = P.pri,
      f = 1 - d / full;
    m.cut = d;
    m.fullTier = m.tier;
    m.tier = Math.max(1, PRICE.filter((n, i) => n <= c && i < lv - 1).length);
    m.maxHull = Math.max(1, Math.round(m.maxHull * f));
    m.hull = m.maxHull;
    m.maxNrg = Math.max(1, Math.round(m.maxNrg * f));
    m.nrg = m.maxNrg;
    log(
      G,
      nm(cid) +
        ' is UNDER-POINTED: LV' +
        lv +
        ' → LV' +
        m.tier +
        ', −' +
        Math.round((d / full) * 100) +
        '% hull and reactor (' +
        m.maxHull +
        ' HP / ' +
        m.maxNrg +
        ' NRG). No gear above LV' +
        m.tier +
        '.',
      pid,
      'bad',
    );
  }
  if (G.pts[pid] <= 0) sealHangar(G, pid);
  return c;
}
export function sealHangar(G, pid) {
  const P = G[pid];
  let n = 0;
  P.hangar.forEach((b) => {
    if (b.cid) {
      P.grave.push(b.cid);
      b.cid = null;
      b.bonus = null;
      n++;
    }
    b.sealed = true;
  });
  log(
    G,
    (pid === 'p' ? 'LAST STAND — your points are spent. ' : G[pid].name + ': LAST STAND — points spent. ') +
      'The hangar seals; if this Mech falls the match is over.',
    pid,
    'bad',
  );
  /* the Mech has just come down with a full hull and reactor, so the hull grows with its maximum and the energy goes above it */
  if (n && P.pri) {
    const h = n * BAY_N.salvageHull,
      e = n * BAY_N.salvageNrg;
    P.pri.maxHull += h;
    P.pri.hull += h;
    P.pri.nrg += e;
    log(G, 'Emergency salvage: the parked reserves are stripped for ' + nm(P.pri.cid) + ', +' + h + ' hull and +' + e + ' NRG.', pid, 'good');
  }
}
export function deployPrimary(G, pid, hi) {
  const P = G[pid];
  const id = P.hand.splice(hi, 1)[0];
  P.pri = mkMech(G, id);
  P.pri.deployedTurn = G.turn;
  chargeMech(G, pid, id);
  applyLegacy(G, pid); // after the points: a Mech that comes down short is at a lower level
  perkBarrier(G, pid);
  if (G.turn >= 1) log(G, (pid === 'p' ? 'You deploy ' : G[pid].name + ' deploys ') + nm(id) + ' as Primary.', pid);
  return P.pri;
}
export function canWeld(G, pid) {
  const m = G[pid].pri;
  return m && m.cores.length < 2;
}
export function weldCore(G, pid, hi) {
  const P = G[pid],
    m = P.pri;
  const id = P.hand[hi];
  if (!isMech(id) || !m || m.cores.length >= 2) return false;
  P.hand.splice(hi, 1);
  const s = C(id).sup,
    h = Math.min(3, s[0]);
  m.cores.push({ cid: id, h, n: s[1], r: s[2], d: s[3] });
  if (m.S.some((q, j) => q && q.on && !stunned(m, 'S', j) && C(q.cid).kind === 'WELD_SYNC')) {
    m.hull = Math.min(m.maxHull, m.hull + 3);
    m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 2));
  }
  m.maxHull += h;
  m.maxNrg += s[1];
  m.rch += s[2];
  m.dmgB += s[3];
  log(
    G,
    (pid === 'p' ? 'You weld ' : G[pid].name + ' welds ') +
      nm(id) +
      ' as a Support Core (+' +
      h +
      ' max hull, +' +
      s[1] +
      ' max NRG, +' +
      s[2] +
      ' recharge, +' +
      s[3] +
      ' dmg).',
    pid,
  );
  harmonize(m);
  checkODsync(G, pid);
  return true;
}
export async function scrapCore(G, pid, ci) {
  const P = G[pid],
    m = P.pri,
    c = m.cores.splice(ci, 1)[0];
  if (!c) return false;
  m.maxHull = Math.max(C(m.cid).hull, m.maxHull - c.h);
  m.hull = Math.min(m.hull, m.maxHull);
  m.maxNrg -= c.n;
  m.nrg = Math.min(m.nrg, m.maxNrg);
  m.rch -= c.r;
  m.dmgB -= c.d;
  P.grave.push(c.cid);
  log(G, 'Support Core ' + nm(c.cid) + ' cut loose.', pid);
  await trigger(G, pid, 'ON_SUPPORT_SCRAPPED', { core: c });
  return true;
}
export function station(G, pid, hi, bi) {
  const P = G[pid],
    id = P.hand[hi];
  if (!isMech(id) || !P.pri) return false;
  const b = bi == null ? P.hangar.find((x) => !x.cid && !x.sealed) : P.hangar[bi];
  if (!b || b.cid || b.sealed) return false;
  P.hand.splice(hi, 1);
  b.cid = id;
  b.up = false;
  b.dmg = 0;
  b.ticks = 0;
  log(G, pid === 'p' ? 'You station ' + nm(id) + ' in the Hangar.' : G[pid].name + ' stations a reserve in the Hangar.', pid);
  syncBays(G, pid);
  return true;
}
/* ---------- installing gear ----------
   A plate goes on face-up for nothing. Hiding one costs HIDE_COST, the same for every plate. Weapons hide for free.
   `plus` is what a card hauled back by the salvage loop has gained. */
export const HIDE_COST = 1;
/* plates that only work while face-down */
export const HIDDEN_ONLY = { photon: 1, chaff: 1, ecm: 1, sniper: 1 };
/* a mixed pair in the hangar: the first upgrade of one's turn that costs anything is cheaper */
export function pairSaves(G, pid, id) {
  return G.active === pid && G[pid].pairT !== G.turn && ['weapon', 'armor', 'system'].includes(C(id).type) && bayPair(G, pid) === 'mixed';
}
export function installCost(G, pid, id, t, i, up, noPair) {
  const P = G[pid],
    m = P.pri,
    c = C(id);
  const occ = t === 'O' ? m.O[i] : m[t][i];
  let cost = 0;
  const refit = !!occ && t !== 'O';
  const hide = c.type !== 'armor' || up || m.trait === 'Reactive Plating Rig' ? 0 : HIDE_COST;
  if (c.type === 'armor') {
    cost += (c.plus || 0) + hide;
    if (t === 'A' && m.breached[i]) cost += 1;
  } else if (c.type === 'system' || c.type === 'protocol') {
    if (up) cost += c.cost || 0;
  } else if (c.type === 'weapon') {
    if (refit) cost += c.cost;
  }
  if (refit) {
    let sur = 2;
    if ((c.type === 'armor' && (aura(P, 'snap') || aura(P, 'waiveRefit'))) || stand(m, 'quicklatch')) sur = 0;
    cost += sur;
  }
  if (c.type === 'armor' && (refit || hide) && hangarAura(G, pid, 'recon')) cost = Math.max(0, cost - 1);
  if (c.ax === 'droppod' && !occ && up) cost = 0;
  if (c.type === 'system' && up && c.kind !== 'REACTION' && c.kind !== 'DECOY' && m.S.some((q, j) => q && q.on && !stunned(m, 'S', j) && C(q.cid).kind === 'OVERCLOCK_BUS')) cost = Math.max(0, cost - 1);
  if (!noPair && cost > 0 && t !== 'O' && pairSaves(G, pid, id)) cost -= BAY_N.pairSave;
  return cost;
}
/* can card id be installed into bay t,i ? returns {ok, cost, why} */
export function canInstall(G, pid, id, t, i, up) {
  const P = G[pid],
    m = P.pri,
    c = C(id);
  if (!m) return { ok: false, why: 'No Primary' };
  if (t === 'O') {
    if (c.type !== 'armor') return { ok: false, why: 'Overlays are armor cards' };
    if (!fitsChassis(m, id)) return { ok: false, why: 'LV' + cardLv(c) + ' plate — needs a ' + TIERN[cardLv(c)] + ' (LV' + cardLv(c) + ') chassis' };
    if (aura(G[pid], 'noArmor')) return { ok: false, why: 'Armor clamped this turn' };
    if (!m.reboot) return { ok: false, why: 'Overlays only while rebooting' };
    if (i >= m.O.length || m.O[i]) return { ok: false, why: 'Overlay slot occupied' };
    return { ok: true, cost: 0 };
  }
  const need = { weapon: 'W', armor: 'A', system: 'S', protocol: 'S' }[c.type];
  if (need !== t) return { ok: false, why: 'Wrong bay type' };
  if (i >= m[t].length) return { ok: false, why: 'No such bay' };
  const occ = m[t][i];
  if (occ && t === 'S') return { ok: false, why: 'System bays cannot be refitted' };
  if (occ && m.reboot) return { ok: false, why: 'No refits while rebooting' };
  if ((c.type === 'weapon' || c.type === 'armor') && !fitsChassis(m, id))
    return { ok: false, why: 'LV' + cardLv(c) + ' card — needs a ' + TIERN[cardLv(c)] + ' (LV' + cardLv(c) + ') chassis' };
  if (c.type === 'armor' && aura(G[pid], 'noArmor')) return { ok: false, why: 'Armor clamped this turn' };
  if (c.ax === 'droppod' && !occ && !up) return { ok: false, why: 'This plate always lands face-up' };
  if (c.type === 'protocol' && !up && !c.fd) return { ok: false, why: 'Cannot be set face-down' };
  if (up && c.kind === 'ENERGY_SIPHON' && charging(G, pid === 'p' ? 'e' : 'p')) return { ok: false, why: CHARGING };
  const cost = installCost(G, pid, id, t, i, up);
  if (cost > m.nrg) return { ok: false, why: 'Needs ' + cost + ' NRG' };
  return { ok: true, cost };
}
export async function install(G, pid, hi, t, i, up) {
  const P = G[pid],
    m = P.pri,
    id = P.hand[hi],
    c = C(id);
  const chk = canInstall(G, pid, id, t, i, up);
  if (!chk.ok) return chk;
  if (t !== 'O' && chk.cost < installCost(G, pid, id, t, i, up, true)) {
    P.pairT = G.turn;
    log(G, 'Mixed hangar pair: this upgrade costs 1 NRG less.', pid, 'good');
  }
  P.hand.splice(hi, 1);
  m.nrg -= chk.cost;
  const occ = t === 'O' ? null : m[t][i];
  if (occ) {
    P.grave.push(occ.cid);
    log(G, 'Refit: ' + nm(occ.cid) + ' scrapped.', pid);
  }
  if (t === 'O') {
    m.O[i] = { cid: id, up: true, integ: c.abs, max: c.abs };
    log(G, (pid === 'p' ? 'You lay ' : G[pid].name + ' lays ') + nm(id) + ' as a Shield Overlay.', pid);
  } else if (c.type === 'weapon') {
    m.W[i] = mkW(m, id, up);
  } else if (c.type === 'armor') {
    const abs = c.abs + (m.perk === 'temper' ? 1 : 0);
    m.A[i] = { cid: id, up: c.ax === 'droppod' && !occ && chk.cost === 0 ? true : up, integ: abs, max: abs };
    armInstall(G, pid, i, m.A[i], occ);
  } else {
    m.S[i] = { cid: id, up, on: false, played: G.turn, set: c.type === 'protocol' ? true : undefined, charges: c.hp || 0 };
    if (c.type === 'system' && up && c.kind !== 'REACTION') {
      if (c.kind === 'DECOY') m.S[i].on = true;
      else await bootSystem(G, pid, i);
    }
    if (c.type === 'system' && up && c.kind === 'REACTION') m.S[i].on = true;
  }
  if (t !== 'O')
    log(
      G,
      pid === 'p'
        ? 'You install ' + nm(id) + (up ? ' face-up' : ' face-down') + (chk.cost ? ' (−' + chk.cost + ' NRG).' : '.')
        : G[pid].name + ' installs ' + (up ? nm(id) : 'a module face-down') + '.',
      pid,
    );
  await G.fx('install', { pid, t, i, id, up });
  return { ok: true };
}
