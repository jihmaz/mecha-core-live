import { CHARGING, addAura, aura, charging, drain, log, nm, plates } from './state.js';
import { C, CMDS, OPP } from './cards.js';
import { mostDamagedPlate, retargetPlate } from './protocols.js';
import { drawCards, revealAll, salvage, toHand } from './turn.js';
import { aimable, stand } from './armor.js';

/* ---------- Tactical Commands ---------- */
export const CFX = {
  CMD_01_KINETIC_PIERCE: { fn: (G, p) => addAura(G[p], 'kpierce', 1) },
  CMD_02_EMERGENCY_SALVO: {
    can: (G, p) => (G[p].pri.W.filter((w) => w).length >= 2 ? null : 'Needs two mounted barrels'),
    fn: (G, p) => addAura(G[p], 'esalvo', 1),
  },
  CMD_03_LASER_GUIDANCE: { fn: (G, p) => addAura(G[p], 'guide', 1) },
  CMD_04_MELT_BLADE: { fn: (G, p) => addAura(G[p], 'melt', 1) },
  CMD_05_FRAGMENT_BURST: {
    can: (G, p) => (G[OPP(p)].pri && plates(G[OPP(p)].pri).length >= 2 ? null : 'Needs two enemy plates up'),
    fn: (G, p) => addAura(G[p], 'frag', 1),
  },
  CMD_06_GEAR_BREAKER: { fn: (G, p) => addAura(G[p], 'gear', 1) },
  CMD_07_EMERGENCY_CAPACITOR: {
    can: (G, p) => (G[p].pri.nrg < G[p].pri.maxNrg ? null : 'Reactor already full'),
    fn: (G, p) => {
      const m = G[p].pri;
      m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 2));
    },
  },
  CMD_10_OVERSPEED: { can: (G, p) => (G[p].pri.W.some((w) => w) ? null : 'No mounted weapon'), fn: (G, p) => addAura(G[p], 'overspeed', 1) },
  CMD_11_FREQUENCY_BALANCE: { fn: (G, p) => addAura(G[p], 'freq', 1) },
  CMD_12_EMP_PULSE: {
    can: (G, p) => (!G[OPP(p)].pri ? 'No enemy Primary' : charging(G, OPP(p)) ? CHARGING : null),
    fn: (G, p) => {
      const d = drain(G[OPP(p)].pri, 3);
      log(G, 'EMP Grid Pulse burns ' + d + ' NRG out of the enemy reactor.', p);
    },
  },
  CMD_13_KINETIC_BARRIER: {
    resp: 1,
    fn: (G, p, x) => {
      x.barrier += 2;
    },
  },
  CMD_14_SCRAP_PLATING: {
    can: (G, p) => (G[p].pri.A.some((s) => !s) ? null : 'No empty armor bay'),
    fn: (G, p) => {
      const m = G[p].pri,
        i = m.A.findIndex((s) => !s);
      m.A[i] = { cid: 'x_scrapweld', up: true, integ: 1, max: 1 };
    },
  },
  CMD_15_FIELD_WELD: {
    can: (G, p) => (G[p].pri.hull < G[p].pri.maxHull ? null : 'Hull is full'),
    fn: (G, p) => {
      const m = G[p].pri;
      m.hull = Math.min(m.maxHull, m.hull + 2);
    },
  },
  CMD_16_SHOCK_ARMOR: {
    resp: 1,
    can: (G, p, x) => (x && x.pierce ? 'Refused against PIERCE' : x && !x.tgt ? 'No plate in the line of fire' : null),
    fn: (G, p, x) => {
      x.shock = 1;
    },
  },
  CMD_17_SPILL_BRAKE: {
    resp: 1,
    can: (G, p, x) => (x && (x.pierce || !x.tgt) ? 'No plate to spill from' : null),
    fn: (G, p) => addAura(G[p], 'spillBrake', 1),
  },
  CMD_18_PLATE_RECALIBRATION: {
    can: (G, p) => (mostDamagedPlate(G[p].pri) ? null : 'No damaged plate'),
    fn: (G, p) => {
      const m = G[p].pri,
        t = mostDamagedPlate(m),
        s = m.A[t.i];
      s.integ = Math.min(s.max, s.integ + 3);
    },
  },
  CMD_20_AUTOLOADER: {
    can: (G, p) => (G[p].pri.W.some((w) => w && C(w.cid).fam === 'bal' && w.dur < w.max) ? null : 'No spent ballistic barrel'),
    fn: (G, p) => {
      G[p].pri.W.forEach((w) => {
        if (w && C(w.cid).fam === 'bal') w.dur = Math.min(w.max, w.dur + 1);
      });
    },
  },
  CMD_22_SCRAP_RECOVERY: {
    can: (G, p) => (G[p].grave.some((id) => ['weapon', 'armor'].includes(C(id).type) && !C(id).pseudo) ? null : 'Nothing in the scrap pile'),
    fn: (G, p) => {
      const id = salvage(G[p], G);
      log(G, nm(id) + ' recovered.', p);
    },
  },
  CMD_24_CACHE_RECYCLE: {
    can: (G, p) => (G[p].hand.length - 1 <= 1 ? null : 'Only into a thin hand (1 other card or fewer)'),
    fn: async (G, p) => {
      await drawCards(G, p, 1, 'cmd');
    },
  },
  CMD_25_DEEP_PULSE: {
    fn: (G, p) => {
      const n = revealAll(G, OPP(p), { hangar: true });
      log(G, n + ' enemy cards burned out of stealth.', p);
    },
  },
  CMD_26_SMOKE_CLOUD: {
    can: (G, p) => {
      const m = G[p].pri;
      return [...m.A, ...m.S].some((s) => s && s.up && !C(s.cid).pseudo) ? null : 'Nothing revealed to hide';
    },
    fn: (G, p) => {
      const m = G[p].pri;
      const s = [...m.A, ...m.S].find((s) => s && s.up && !C(s.cid).pseudo);
      s.up = false;
    },
  },
  CMD_27_THERMAL_SPOOF: {
    resp: 1,
    can: (G, p, x) => (aimable(G[p].pri).length >= 2 ? (x && x.pierce ? 'Nothing to spoof' : null) : 'Needs two plates'),
    fn: (G, p, x) => retargetPlate(G, p, G[p].pri, x),
  },
  CMD_28_GUIDANCE_JAM: {
    can: (G, p) => (G[OPP(p)].pri ? null : 'No enemy Primary'),
    fn: (G, p) => {
      const em = G[OPP(p)].pri;
      if (!stand(em, 'gyro')) em.st.lock = Math.max(1, em.st.lock);
      else log(G, 'Gyro-stabilizer shrugs off the guidance jam.', OPP(p), 'good');
    },
  },
  CMD_30_COMMAND_INTERCEPT: { fn: (G, p) => addAura(G[p], 'readStance', 2) },
  CMD_34_SUPPLY_PULL: {
    can: (G, p) => (G[p].deck.slice(-3).some((id) => ['weapon', 'armor'].includes(C(id).type)) ? null : 'No weapon or armor in the top 3'),
    fn: async (G, p) => {
      const P = G[p];
      const top = P.deck.slice(-3).reverse();
      const ok = top.filter((id) => ['weapon', 'armor'].includes(C(id).type));
      let pick = await G.ctl[p].decide(G, p, 'supply', { top, ok });
      if (!ok.includes(pick)) pick = ok[0];
      const k = P.deck.lastIndexOf(pick);
      P.deck.splice(k, 1);
      await toHand(G, p, pick, 'Supply Pull');
      log(G, 'Supply Pull: ' + (p === 'p' ? nm(pick) : 'a card') + ' taken from the top 3.', p);
    },
  },
};
export function cmdRefuse(G, pid, cid, ctx) {
  const P = G[pid],
    m = P.pri,
    c = CMDS[cid],
    f = CFX[cid];
  if (!m) return 'Needs a Primary';
  if (aura(P, 'noCmd')) return 'Orders scrambled this turn';
  if (P.cmdSpent) return 'One command per turn cycle';
  if (c.win === 'RESPONSE') {
    if (!ctx) return 'Only when attacked';
  } else if (c.win === 'MAIN') {
    if (G.active !== pid || G.phase !== 'MAIN') return 'MAIN phase only';
  } else if (c.win === 'COMBAT') {
    if (G.active !== pid || G.phase !== 'COMBAT') return 'Attack phase only';
    if (P.attacks > 0) return 'The attack is already spent';
  }
  return f.can ? f.can(G, pid, ctx) : null;
}
export async function issueCommand(G, pid, hi, ctx) {
  const P = G[pid],
    id = P.hand[hi];
  const c = C(id).cmd;
  const why = cmdRefuse(G, pid, c.id, ctx);
  if (why) return { ok: false, why };
  P.hand.splice(hi, 1);
  {
    const pk = G.perk && G.perk[pid];
    if (pk && pk.cmdFree && !pk.cmdUsed) {
      pk.cmdUsed = 1;
      P.hand.push(id);
      log(G, 'Field Authorization: this Order is free — the Mech card returns to your hand.', pid, 'good');
    } else P.grave.push(id);
  }
  P.cmdSpent = true;
  P.stats.cmds++;
  log(G, (pid === 'p' ? 'You sacrifice ' : G[pid].name + ' sacrifices ') + nm(id) + ' — COMMAND: ' + c.name + '.', pid, 'cmd');
  await G.fx('cmd', { pid, cmd: c, id });
  await CFX[c.id].fn(G, pid, ctx);
  await G.fx('cmdDone', { pid });
  return { ok: true };
}
