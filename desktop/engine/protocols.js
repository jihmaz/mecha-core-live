import { C, OPP } from './cards.js';
import { aimable, stunPush } from './armor.js';
import { addAura, drain, getAbs, isMech, loadedBays, log, mechsInHand, nm, plates, stunned, RULES, syncBays } from './state.js';
import { breakPlate, hullHit } from './damage.js';
import { afterAttack } from './attack.js';
import { drawCards, exitReboot, revealAll, salvage } from './turn.js';
import { station } from './board.js';

/* ===================== PROTOCOLS, COMMANDS, FIELDS ===================== */
export function mostDamagedPlate(m) {
  let best = null,
    bv = -1;
  m.A.forEach((s, i) => {
    if (s && s.integ > 0 && s.max - s.integ > bv) {
      bv = s.max - s.integ;
      best = { t: 'A', i };
    }
  });
  return bv > 0 ? best : null;
}
export function sturdiest(m) {
  let best = null,
    bv = -1;
  m.A.forEach((s, i) => {
    if (s && s.integ > bv) {
      bv = s.integ;
      best = i;
    }
  });
  return best;
}
export function weakest(m, not) {
  let best = null,
    bv = 1e9;
  m.A.forEach((s, i) => {
    if (s && i !== not && s.integ > 0 && s.integ < bv) {
      bv = s.integ;
      best = i;
    }
  });
  return best;
}
export function costliestW(m) {
  let bi = -1,
    bv = -1;
  m.W.forEach((w, i) => {
    if (w && C(w.cid).cost > bv) {
      bv = C(w.cid).cost;
      bi = i;
    }
  });
  return bi;
}
export async function retargetPlate(G, pid, dm, ctx) {
  const all = aimable(dm);
  if (!all.length) return;
  const other = ctx.tgt ? all.filter((q) => q.t !== ctx.tgt.t || q.i !== ctx.tgt.i) : all;
  const L = other.length ? other : all;
  if (L.length === 1 || G.sim) {
    ctx.tgt = L[0];
    return;
  }
  const p = await G.ctl[pid].decide(G, pid, 'retarget', { target: pid, list: L, kind: 'redirect' });
  ctx.tgt = (p && L.find((q) => q.t === p.t && q.i === p.i)) || L[0];
}
export function plateCount(m) {
  return m.A.filter((s) => s && s.integ > 0).length;
}
/* ---------- protocol definitions ----------
   run: {can(G,pid)->why|null, fn(G,pid)}     set: {elig(G,owner,ctx)->bool, fn(G,owner,ctx)}  */
/* one weapon family switched off: run → through their next turn; set → the declared shot −2 and the family is off through their next turn */
export function LG_BAN(fam) {
  const L = { bal: 'Ballistic', eng: 'Energy', mel: 'Melee' }[fam];
  return {
    run: {
      can: (G, p) => (G[OPP(p)].pri ? null : 'No enemy Primary'),
      ai: (G, p) => {
        const em = G[OPP(p)].pri;
        if (!em) return false;
        const W = em.W.filter((w) => w).map((w) => C(w.cid).fam);
        return fam === 'mel'
          ? W.length === 0 || W.filter((f) => f === 'mel').length * 2 >= W.length
          : W.filter((f) => f === fam).length * 2 >= Math.max(1, W.length);
      },
      fn: (G, p) => {
        addAura(G[OPP(p)], 'ban_' + fam, 2);
        log(G, L + ' weapons' + (fam === 'mel' ? ' (and the Basic Melee Strike)' : '') + ' are disabled for the enemy next turn.', p);
      },
    },
    set: {
      elig: (G, o, x) => x.fam === fam,
      fn: (G, o, x) => {
        x.reduce = (x.reduce || 0) + 2;
        addAura(G[x.att], 'ban_' + fam, 3);
        log(G, L + ' attack smothered: −2, and their ' + L.toLowerCase() + ' weapons are off through their next turn.', o, 'good');
      },
    },
  };
}
export const PFX = {
  PROTO_93_CORE_OVERLOAD: {
    run: {
      ai: (G, p) => G[p].pri && G[p].pri.cores.length >= 1,
      fn(G, p) {
        const m = G[p].pri, k = m ? Math.max(1, m.cores.length) : 1;
        if (m) {
          m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + k * 2));
          m.prime = 1;
        }
        log(G, 'Core Ignition: +' + (k * 2) + ' NRG and next attack +2 per hit.', p, 'good');
      },
    },
    set: {
      trig: 'ON_ATTACK_DECLARED',
      elig: (G, o) => G[o].pri && G[o].pri.cores.length >= 1,
      fn(G, o) {
        const m = G[o].pri;
        m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 3));
        m.bar += 2;
        log(G, 'Core Ignition trap: +3 NRG and 2-point barrier.', o, 'good');
      },
    },
  },
  PROTO_91_SHIELD_SLAM: {
    run: {
      ai: (G, p) => G[p].pri && plates(G[p].pri).length >= 2,
      async fn(G, p) {
        const m = G[p].pri, em = G[OPP(p)].pri;
        if (!m || !em) return;
        const tot = Math.min(10, m.A.reduce((a, s) => a + (s && s.integ > 0 ? s.integ : 0), 0));
        if (tot > 0) await hullHit(G, OPP(p), tot, { pierce: 0, src: 'shieldslam' });
        log(G, 'Shield-Slam Counter: ' + tot + ' damage from intact armor.', p, 'good');
      },
    },
    set: {
      trig: 'ON_ATTACK_DECLARED',
      elig: (G, o) => G[o].pri && plates(G[o].pri).length >= 2,
      async fn(G, o, ctx) {
        ctx.reduce = (ctx.reduce || 0) + 3;
        if (G[ctx.att].pri) await hullHit(G, ctx.att, 2, { pierce: 1, src: 'shieldslam' });
        log(G, 'Shield-Slam Counter trap: −3 incoming damage and 2 pierce back.', o, 'good');
      },
    },
  },
  PROTO_92_GRID_SURGE: {
    run: {
      ai: (G, p) => G[p].pri && G[p].pri.S.filter((s) => s && s.on).length >= 2,
      async fn(G, p) {
        const m = G[p].pri, n = m ? m.S.filter((s) => s && s.on).length : 0;
        const d = Math.min(9, n * 3);
        if (d > 0 && G[OPP(p)].pri) await hullHit(G, OPP(p), d, { pierce: 1, src: 'gridsurge' });
        await drawCards(G, p, 1, 'Grid Convergence');
        log(G, 'Grid Convergence: ' + d + ' pierce damage and draw 1.', p, 'good');
      },
    },
  },
  PROTO_01_KIN_SHUNT: {
    run: {
      can: (G, p) => (plateCount(G[p].pri) >= 2 ? null : 'Needs two plates'),
      fn: (G, p) => {
        const m = G[p].pri;
        const a = sturdiest(m),
          b = weakest(m, a);
        const sa = m.A[a],
          sb = m.A[b];
        const n = Math.min(2, sa.integ - 1, sb.max - sb.integ);
        if (n > 0) {
          sa.integ -= n;
          sb.integ += n;
        }
        log(G, 'Kinetic Shunt: ' + n + ' integrity moved between plates.', p);
      },
    },
    set: {
      elig: (G, o, x) => x.tgt && aimable(G[o].pri).length >= 2,
      fn: (G, o, x) => {
        const L = aimable(G[o].pri).filter((t) => !(t.t === x.tgt.t && t.i === x.tgt.i));
        x.tgt = L[0];
        x.reduce = (x.reduce || 0) + 1;
        log(G, 'Kinetic Shunt redirects the attack to another plate, −1 damage.', o, 'good');
      },
    },
  },
  PROTO_02_SPALL_TRAP: {
    run: {
      can: (G, p) => (G[p].pri.A.some((s) => s && s.integ < s.max) ? null : 'Needs a damaged plate'),
      fn: async (G, p) => {
        const m = G[p].pri;
        const i = m.A.findIndex((s) => s && s.integ < s.max);
        log(G, 'Spall Trap detonates a spent plate: 2 PIERCE.', p);
        await breakPlate(G, p, { t: 'A', i }, null, { noShock: 1 });
        if (!G[p].pri) return;
        await hullHit(G, OPP(p), 2, { pierce: 1, src: 'proto' });
        await afterAttack(G, p);
      },
    },
    set: {
      trig: 'ON_ARMOR_BREACHED',
      elig: (G, o, x) => !x.noAttack,
      fn: async (G, o, x) => {
        x.spill = 0;
        log(G, 'Reactive Spall Trap: spillover negated, 2 back at the attacker.', o, 'good');
        await hullHit(G, OPP(o), 2, { pierce: 1, src: 'proto' });
      },
    },
  },
  PROTO_03_PD_PULSE: {
    run: {
      fn: (G, p) => {
        addAura(G[p], 'multi', 1, { v: 1 });
        log(G, 'Point-Defense Pulse: multi-shot weapons +1 per shot this turn.', p);
      },
    },
    set: {
      elig: (G, o, x) => x.shots > 1,
      fn: (G, o, x) => {
        x.pdCut = (x.pdCut || 0) + 1;
        log(G, 'Point-Defense Pulse: −1 on every incoming shot.', o, 'good');
      },
    },
  },
  PROTO_04_THERMAL_MIRROR: {
    run: {
      fn: (G, p) => {
        addAura(G[p], 'tmirror', 1);
        log(G, 'Thermal Mirror: your next Energy attack Heat-Locks even through plating.', p);
      },
    },
    set: {
      elig: (G, o, x) => x.fam === 'eng',
      fn: (G, o, x) => {
        x.void = true;
        x.voidWhy = 'Thermal Mirror';
        G[x.att].tax += 2;
        log(G, 'Thermal Reflection Matrix negates the beam; attacker taxed 2 NRG.', o, 'good');
      },
    },
  },
  PROTO_05_GRAPPLE_COUNTER: {
    run: {
      fn: (G, p) => {
        addAura(G[p], 'fistFree', 1);
        log(G, 'Counter-Thrust: Basic Melee Strike +2 and free this turn.', p);
      },
    },
    set: {
      elig: (G, o, x) => x.fam === 'mel',
      fn: async (G, o, x) => {
        x.void = true;
        x.voidWhy = 'Counter-Thrust';
        log(G, 'Counter-Thrust Actuator catches the blow: 2 recoil.', o, 'good');
        await hullHit(G, x.att, 2, { src: 'proto' });
      },
    },
  },
  PROTO_06_COUNTER_LOCK: {
    run: {
      fn: (G, p) => {
        addAura(G[p], 'tlock', 1);
        log(G, 'Targeting Override: your attack ignores Evasive this turn.', p);
      },
    },
    set: {
      elig: (G, o, x) => !!x.gamble,
      fn: (G, o, x) => {
        x.gamble = 'miss';
        x.gambleForced = true;
        log(G, 'Targeting Override forces the Overcharge Gamble to MISFIRE.', o, 'good');
      },
    },
  },
  PROTO_07_EMERGENCY_CAP: {
    run: {
      can: (G, p) => null,
      fn: async (G, p) => {
        log(G, 'Emergency Capacitance: 3 PIERCE.', p);
        await hullHit(G, OPP(p), 3, { pierce: 1, src: 'proto' });
        await afterAttack(G, p);
      },
    },
    set: {
      trig: 'ON_ENTER_REBOOT',
      elig: () => true,
      fn: (G, o, x) => {
        const m = G[o].pri;
        m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 3));
        if (x.why === 'dry') x.skip = true;
        log(G, 'Emergency Capacitance Buffer: +3 NRG' + (x.why === 'dry' ? ' — the lock is averted.' : '.'), o, 'good');
      },
    },
  },
  PROTO_08_SURGE_SIPHON: {
    run: {
      can: (G, p) => (G[p].pri.hull > 2 ? null : 'Hull too low'),
      fn: (G, p) => {
        const m = G[p].pri;
        m.hull -= 2;
        m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 3));
        log(G, 'Surge Siphon: −2 hull, +3 NRG.', p);
      },
    },
    set: {
      trig: 'ON_OPPONENT_STANDBY',
      elig: (G, o, x) => G[x.target].pri && G[x.target].pri.nrg >= 8,
      fn: (G, o, x) => {
        const em = G[x.target].pri;
        const d = drain(em, 2);
        const w = costliestW(em);
        if (w >= 0) stunPush(G, em, { t: 'W', i: w, n: 1 });
        log(G, d ? 'Resonant Surge Siphon: drains 2 and disables their costliest weapon.' : 'Resonant Surge Siphon: disables their costliest weapon, and drains nothing.', o, 'good');
      },
    },
  },
  PROTO_09_PLASMA_BLOOM: {
    run: {
      can: (G, p) => (plates(G[OPP(p)].pri || { O: [], A: [] }).length ? null : 'No enemy plates'),
      fn: async (G, p) => {
        const m = G[p].pri,
          O = OPP(p),
          em = G[O].pri;
        const v = Math.max(2, m.nrg);
        m.nrg = 0;
        log(G, 'Plasma Bloom vents ' + v + ' into every enemy plate.', p);
        for (const L of plates(em)) {
          const s = getAbs(em, L);
          s.integ -= v;
          s.up = true;
          if (s.integ <= 0) await breakPlate(G, O, L, null);
        }
      },
    },
    set: {
      trig: 'ON_ENTER_REBOOT',
      elig: (G, o, x) => x.why === 'voluntary',
      fn: (G, o, x) => {
        const m = G[o].pri;
        const v = Math.min(8, m.nrg + 2);
        const i = m.O.findIndex((s) => !s);
        if (i >= 0) m.O[i] = { cid: 'x_bloom', up: true, integ: v, max: v };
        addAura(G[o], 'meleeWard', 2);
        log(G, 'Plasma Bloom: a ' + v + '-point overlay and a ward against blades.', o, 'good');
      },
    },
  },
  PROTO_10_CRYO_COOLANT: {
    run: {
      fn: (G, p) => {
        G[p].pri.st.heat = 0;
        addAura(G[p], 'surge', 4, { v: 2 });
        log(G, 'Cryo-Coolant: Heat Lock cleansed, next recharge +2.', p);
      },
    },
    set: {
      trig: 'ON_HEAT_LOCK',
      elig: () => true,
      fn: (G, o, x) => {
        x.quench = true;
        const m = G[o].pri;
        m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 1));
        log(G, 'Cryo-Coolant Purge nullifies the Heat Lock, +1 NRG.', o, 'good');
      },
    },
  },
  PROTO_11_GRID_JAMMER: {
    run: {
      can: (G, p) => {
        const em = G[OPP(p)].pri;
        return em && em.S.some((s) => s && !s.on && C(s.cid).type === 'system') ? null : 'No dormant enemy system';
      },
      fn: (G, p) => {
        const em = G[OPP(p)].pri;
        const s = em.S.find((s) => s && !s.on && C(s.cid).type === 'system');
        s.extra = (s.extra || 0) + 2;
        log(G, 'Grid Disruptor: an enemy system will cost +2 to boot.', p);
      },
    },
    set: {
      trig: 'ON_OPPONENT_STANDBY',
      elig: (G, o, x) => G[x.target].pri && G[x.target].pri.reboot,
      fn: (G, o, x) => {
        addAura(G[x.target], 'noRecharge', 1);
        log(G, 'Harmonic Grid Disruptor: their recharge is suppressed.', o, 'good');
      },
    },
  },
  PROTO_12_AUX_CORE_BYPASS: {
    run: {
      can: (G, p) => (G[p].pri.reboot ? null : 'Only while rebooting'),
      fn: async (G, p) => {
        const m = G[p].pri;
        m.nrg = Math.max(m.nrg, Math.floor(m.maxNrg / 2));
        await exitReboot(G, p, 'bypass');
      },
    },
    set: {
      trig: 'ON_ENTER_REBOOT',
      elig: (G, o, x) => x.why === 'dry',
      fn: (G, o, x) => {
        G[o].pri.nrg = 2;
        x.skip = true;
        log(G, 'Auxiliary Core Bypass retains 2 NRG — no Reboot.', o, 'good');
      },
    },
  },
  PROTO_13_NANO_HARDEN: {
    run: {
      can: (G, p) => (mostDamagedPlate(G[p].pri) ? null : 'No damaged plate'),
      fn: (G, p) => {
        const m = G[p].pri,
          t = mostDamagedPlate(m),
          s = m.A[t.i];
        s.integ = Math.min(s.max, s.integ + 2);
        log(G, 'Nanite Hardening: +2 integrity.', p);
      },
    },
    set: {
      elig: (G, o, x) => !!x.tgt && !x.pierce,
      fn: (G, o, x) => {
        x.harden = 2;
        log(G, 'Nanite Hardening: the plate gains −2 resistance.', o, 'good');
      },
    },
  },
  PROTO_14_SACRIFICE_BAY: {
    run: {
      can: (G, p) => (G[p].pri.W.some((w) => w && w.dur > 1) ? null : 'Needs a weapon with 2+ rounds'),
      fn: (G, p) => {
        const m = G[p].pri;
        const w = m.W.find((w) => w && w.dur > 1);
        w.dur = 1;
        m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 3));
        log(G, 'Bay Jettison: ' + nm(w.cid) + ' down to its last round, +3 NRG.', p);
      },
    },
    set: {
      elig: (G, o, x) => {
        const m = G[o].pri;
        return m.W.some((w) => w) || m.S.filter((s) => s).length > 1;
      },
      fn: (G, o, x, bi) => {
        const m = G[o].pri,
          P = G[o];
        let i = m.W.findIndex((w) => w);
        if (i >= 0) {
          P.grave.push(m.W[i].cid);
          m.W[i] = null;
        } else {
          i = m.S.findIndex((s, j) => s && j !== bi);
          P.grave.push(m.S[i].cid);
          m.S[i] = null;
        }
        x.void = true;
        x.voidWhy = 'Bay Jettison';
        log(G, "Emergency Bay Jettison: a module is thrown into the attack's path.", o, 'good');
      },
    },
  },
  PROTO_15_ABLATIVE_SNAP: {
    run: {
      fn: (G, p) => {
        addAura(G[p], 'snap', 1);
        log(G, 'Ablative Fast-Coupler: armor refits skip the surcharge this turn.', p);
      },
    },
    set: {
      trig: 'ON_ARMOR_BREACHED',
      elig: () => true,
      fn: async (G, o) => {
        log(G, 'Ablative Fast-Coupler: draw 1.', o, 'good');
        await drawCards(G, o, 1, 'proto');
      },
    },
  },
  PROTO_16_CHASSIS_REALIGN: {
    run: {
      can: (G, p) => (G[p].pri.A.filter((s) => s).length >= 2 ? null : 'Needs two plates'),
      fn: (G, p) => {
        const m = G[p].pri;
        const L = m.A.map((s, i) => (s ? i : -1)).filter((i) => i >= 0);
        [m.A[L[0]], m.A[L[1]]] = [m.A[L[1]], m.A[L[0]]];
        log(G, 'Chassis Realignment: plates swapped.', p);
      },
    },
    set: {
      elig: (G, o, x) => !plates(G[o].pri).length,
      fn: (G, o, x) => {
        x.barrier2 = (x.barrier2 || 0) + 2;
        log(G, 'Hydraulic Realignment: a 2 HP kinetic barrier intercepts.', o, 'good');
      },
    },
  },
  PROTO_17_MAG_SCAVENGER: {
    run: {
      can: (G, p) => (G[p].grave.some((id) => ['weapon', 'armor'].includes(C(id).type) && !C(id).pseudo) ? null : 'Nothing to retrieve'),
      fn: (G, p) => {
        const id = salvage(G[p], G);
        log(G, 'Magnetic Salvage: ' + nm(id) + ' back to hand.', p);
      },
    },
    set: {
      trig: 'ON_WEAPON_SHATTERED',
      elig: (G, o, x) => x.enemy === 1,
      fn: async (G, o, x) => {
        log(G, 'Magnetic Salvage Line: 2 direct damage to the shooter.', o, 'good');
        await hullHit(G, x.owner, 2, { pierce: 1, src: 'proto' });
      },
    },
  },
  PROTO_18_AEGIS_OVERCHARGE: {
    run: {
      fn: (G, p) => {
        G[p].pri.stance = 'aegis';
        addAura(G[p], 'aegisFist', 1);
        log(G, 'Aegis Resonator: Aegis stance, fists still free this turn.', p);
      },
    },
    set: {
      elig: (G, o, x) => G[o].pri.stance === 'aegis',
      fn: (G, o, x) => {
        x.aegisPlus = (x.aegisPlus || 0) + 2;
        log(G, 'Aegis Resonator: +2 mitigation for this attack.', o, 'good');
      },
    },
  },
  PROTO_19_HOLO_DECOY: {
    run: {
      can: (G, p) => {
        const m = G[p].pri;
        return [...m.A, ...m.S].some((s) => s && s.up) ? null : 'No face-up armor/system';
      },
      fn: (G, p) => {
        const m = G[p].pri;
        const s = [...m.A, ...m.S].find((s) => s && s.up);
        if (!s) return log(G, 'Holographic Matrix finds nothing left to hide.', p);
        s.up = false;
        log(G, 'Holographic Matrix: a module slips back into stealth.', p);
      },
    },
    set: {
      elig: () => true,
      fn: (G, o, x) => {
        x.holo = true;
        log(G, 'Holographic Projection: a decoy will eat the first shot.', o, 'good');
      },
    },
  },
  PROTO_20_DEEP_RECON: {
    run: {
      fn: (G, p) => {
        const n = revealAll(G, OPP(p), { hangar: true });
        log(G, 'Deep Sensor Sweep: ' + n + ' enemy cards exposed.', p);
      },
    },
    set: {
      elig: (G, o, x) => x.shots > 1,
      fn: (G, o, x) => {
        x.shotCut = (x.shotCut || 0) + 1;
        log(G, 'Deep Sensor Sweep: the attacking burst loses a shot.', o, 'good');
      },
    },
  },
  PROTO_21_GHOST_PROTO: {
    run: {
      fn: (G, p) => {
        addAura(G[p], 'ghostproto', 2);
        log(G, 'Phantom Ghost Protocol: no sensor reads your frame.', p);
      },
    },
    set: {
      elig: (G, o, x) => !G[o].pri.W.some((w) => w && w.up),
      fn: (G, o, x) => {
        x.ghost50 = true;
        log(G, 'Phantom Ghost Protocol: at least 3 safe sectors of 6 on this attack.', o, 'good');
      },
    },
  },
  PROTO_22_OPTIC_SMOKE: {
    run: {
      fn: (G, p) => {
        addAura(G[p], 'smoke', 4);
        log(G, 'Aerosol Chaff: the next hit to reach bare hull deals nothing.', p);
      },
    },
    set: {
      elig: (G, o, x) => aimable(G[o].pri).length >= 2 && !x.pierce,
      fn: async (G, o, x) => {
        await retargetPlate(G, o, G[o].pri, x);
        log(G, 'Aerosol Chaff: the shot loses its lock and targets another plate.', o, 'good');
      },
    },
  },
  PROTO_23_IFF_SPOOF: {
    run: {
      fn: (G, p) => {
        addAura(G[OPP(p)], 'hangarSupp', 4);
        syncBays(G, OPP(p));
        log(G, 'IFF Spoofing: enemy hangar auras suppressed for 2 turns.', p);
      },
    },
    set: {
      elig: (G, o, x) => x.fam === 'bal' && G[x.att].hangar.some((b) => b.cid && !b.sealed),
      fn: (G, o, x) => {
        x.iff = true;
        log(G, 'IFF Signal Spoofing: half of every round is steered into their own reserve.', o, 'good');
      },
    },
  },
  PROTO_24_GUIDANCE_HIJACK: {
    run: {
      fn: (G, p) => {
        addAura(G[p], 'readStance', 2);
        log(G, 'Guidance Hijack: the enemy stance is legible.', p);
      },
    },
    set: {
      trig: 'ON_OPPONENT_STANDBY',
      elig: (G, o, x) => !!G[x.target].pri,
      fn: (G, o, x) => {
        G[x.target].pri.st.inv = 1;
        log(G, 'Tactical Guidance Hijack: their stance this turn bills in full and pays nothing.', o, 'good');
      },
    },
  },
  PROTO_25_RAPID_SCRAMBLE: {
    run: {
      can: (G, p) => (mechsInHand(G[p]).length && G[p].hangar.some((b) => !b.cid && !b.sealed) ? null : 'Needs a Mech in hand and a free bay'),
      fn: (G, p) => {
        station(G, p, G[p].hand.findIndex(isMech));
      },
    },
    set: {
      trig: 'ON_MECH_DESTROYED',
      elig: (G, o) => loadedBays(G[o]).length > 0,
      fn: (G, o) => {
        G[o].launchBonus = true;
        log(G, 'Emergency Hangar Scramble primed: the reserve launches shielded and armed.', o, 'good');
      },
    },
  },
  PROTO_26_FORCED_OVERDRIVE: {
    run: {
      can: (G, p) => (G[p].pri.od ? 'Already in Overdrive' : null),
      fn: (G, p) => {
        const m = G[p].pri;
        m.od = true;
        m.st.heat = 0;
        m.st.stun = [];
        log(G, 'Neural Limit Overdrive: OVERDRIVE latched — Ultimate unlocked.', p, 'od');
        G.fx('od', { pid: p });
      },
    },
    set: {
      trig: 'ON_OVERDRIVE_ENGAGED',
      elig: () => true,
      fn: (G, o) => {
        const m = G[o].pri;
        m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 2));
        m.st.heat = 0;
        m.st.stun = [];
        m.st.corr = null;
        log(G, 'Neural Limit: +2 NRG and every debuff purged.', o, 'good');
      },
    },
  },
  PROTO_27_SUPPORT_OVERCLOCK: {
    run: {
      can: (G, p) => (G[p].pri.cores.length && !G[p].pri.ovc ? null : 'Needs a welded Support Core'),
      fn: (G, p) => {
        const m = G[p].pri,
          c = m.cores[0];
        m.ovc = { hull: c.h, nrg: c.n, rch: c.r, dmg: c.d };
        m.maxHull += c.h;
        m.maxNrg += c.n;
        m.rch += c.r;
        log(G, 'Support Module Overclock: ' + nm(c.cid) + ' stats doubled this turn.', p);
      },
    },
    set: {
      trig: 'ON_SUPPORT_SCRAPPED',
      elig: () => true,
      fn: (G, o, x) => {
        const m = G[o].pri;
        const h = Math.min(Math.floor(C(x.core.cid).sup[0] / 2), m.maxHull - m.hull);
        m.hull += h;
        log(G, 'Support Overclock: +' + h + ' hull from the scrapped core.', o, 'good');
      },
    },
  },
  PROTO_28_NANITE_WELD: {
    run: {
      can: (G, p) => (G[p].pri.hull < G[p].pri.maxHull ? null : 'Hull is full'),
      fn: (G, p) => {
        const m = G[p].pri;
        const h = Math.min(4, m.maxHull - m.hull);
        m.hull += h;
        log(G, 'Cellular Nanite Reconstruction: +' + h + ' hull.', p);
      },
    },
    set: {
      trig: 'ON_FATIGUE_DRAW',
      elig: () => true,
      fn: (G, o, x) => {
        x.cancel = true;
        const P = G[o];
        if (P.grave.length && P.hand.length < 10) {
          const id = P.grave.pop();
          P.hand.push(id);
          G.fx('fetch', { pid: o, id, src: 'Nanite Reconstruction' });
          log(G, 'Nanite Reconstruction recovers ' + nm(id) + ' from scrap.', o, 'good');
        }
      },
    },
  },
  PROTO_29_LAST_STAND: {
    run: {
      can: (G, p) => (G[p].pri.hull < G[p].pri.maxHull * 0.2 ? null : 'Hull must be under 20%'),
      fn: (G, p) => {
        addAura(G[p], 'freeFire', 1);
        log(G, 'Last Stand: every weapon fires free this turn.', p);
      },
    },
    set: {
      trig: 'ON_LETHAL_DAMAGE',
      elig: () => true,
      fn: (G, o) => {
        const m = G[o].pri;
        m.hull = 1;
        m.untouchable = true;
        m.freeFireNext = 1;
        log(G, 'LAST STAND! Survives at 1 hull, untouchable until the turn ends.', o, 'good');
      },
    },
  },
  PROTO_30_MELTDOWN: {
    run: {
      fn: async (G, p) => {
        log(G, 'Catalytic Reactor Meltdown! 4 PIERCE — and the frame goes with it.', p, 'bad');
        await hullHit(G, OPP(p), 4, { pierce: 1, src: 'proto' });
        const m = G[p].pri;
        if (m) {
          m.hull = 0;
          m.untouchable = false;
        }
        await afterAttack(G, p);
      },
    },
    set: {
      trig: 'ON_MATCH_LOSS',
      elig: (G, o) => !!G[OPP(o)].pri,
      fn: async (G, o, x) => {
        const O = OPP(o),
          em = G[O].pri;
        log(G, 'CATALYTIC MELTDOWN: 6 into the enemy Primary!', o, 'bad');
        em.hull -= 6;
        await G.fx('hull', { pid: O, d: 6, o: { pierce: 1 } });
        if (em.hull <= 0) {
          G.over = { winner: null, loser: null, why: 'meltdown', turn: G.turn };
          log(G, 'Mutual destruction — the match is a DRAW.', null, 'over');
        }
      },
    },
  },
  PROTO_35_ION_STORM: { field: 1 },
  PROTO_36_SMOKE_GRID: { field: 1 },
  PROTO_37_GRAVITY_SURGE: { field: 1 },
  PROTO_38_SOLAR_FLARE: { field: 1 },
  PROTO_39_CORROSION_MIST: { field: 1 },
  PROTO_40_REACTIVE_SPIKES: {
    run: {
      fn: (G, p) => {
        addAura(G[p], 'fistFree', 1);
        log(G, 'Retaliation Spikes: Basic Melee +2 and free this turn.', p);
      },
    },
    set: {
      elig: (G, o, x) => x.fam === 'mel',
      fn: async (G, o, x) => {
        x.void = true;
        x.voidWhy = 'Spikes';
        log(G, 'Impale Retaliation Spikes cancel the blow: 2 PIERCE back.', o, 'good');
        await hullHit(G, x.att, 2, { pierce: 1, src: 'proto' });
      },
    },
  },
  PROTO_41_FLUX_DAMPENER: {
    run: {
      fn: (G, p) => {
        const m = G[p].pri;
        m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 3));
        log(G, 'Flux Dampening Valve: +3 NRG.', p);
      },
    },
    set: {
      elig: (G, o, x) => x.fam === 'eng',
      fn: (G, o, x) => {
        x.void = true;
        x.voidWhy = 'Flux Valve';
        G[x.att].tax += 2;
        log(G, 'Flux Dampening Valve voids the beam; attacker taxed 2 NRG.', o, 'good');
      },
    },
  },
  PROTO_42_BALLISTIC_INTERCEPT: {
    run: {
      fn: (G, p) => {
        addAura(G[p], 'waiveRefit', 1);
        log(G, 'Armour refit surcharge waived this turn.', p);
      },
    },
    set: {
      elig: (G, o, x) => !plates(G[o].pri).length,
      fn: (G, o, x) => {
        x.barrier2 = (x.barrier2 || 0) + 2;
        log(G, 'Intercept Grid: a 2 HP barrier rises.', o, 'good');
      },
    },
  },
  PROTO_43_SYSTEM_FEEDBACK: {
    run: {
      fn: (G, p) => {
        const n = revealAll(G, OPP(p), { hangar: true });
        log(G, 'Feedback Overload: ' + n + ' enemy cards burned out of stealth.', p);
      },
    },
    set: {
      trig: 'ON_OPPONENT_STANDBY',
      elig: (G, o, x) => G[x.target].pri && G[x.target].pri.S.some((s) => s && !s.on && C(s.cid).type === 'system'),
      fn: (G, o, x) => {
        addAura(G[x.target], 'bootTax', 1);
        log(G, 'Feedback Overload: their system boots cost +2 this standby.', o, 'good');
      },
    },
  },
  PROTO_44_ARMOR_OVERDRIVE: {
    run: {
      can: (G, p) => (mostDamagedPlate(G[p].pri) ? null : 'No damaged plate'),
      fn: (G, p) => {
        const m = G[p].pri,
          t = mostDamagedPlate(m),
          s = m.A[t.i];
        s.integ = Math.min(s.max, s.integ + 2);
        log(G, 'Plating Surge: +2 integrity.', p);
      },
    },
    set: {
      trig: 'ON_ARMOR_BREACHED',
      elig: () => true,
      fn: async (G, o) => {
        log(G, 'Plating Surge Injector: draw 1.', o, 'good');
        await drawCards(G, o, 1, 'proto');
      },
    },
  },
  PROTO_45_WEAPON_OVERCLOCK: {
    run: {
      fn: (G, p) => {
        addAura(G[p], 'multi', 1, { v: 1 });
        log(G, 'Barrel Overclock: multi-shot bursts +1 per shot this turn.', p);
      },
    },
    set: {
      trig: 'ON_WEAPON_SHATTERED',
      elig: (G, o, x) => x.enemy === 1,
      fn: async (G, o, x) => {
        log(G, 'Barrel Overclock Feed: 2 direct down the firing line.', o, 'good');
        await hullHit(G, x.owner, 2, { pierce: 1, src: 'proto' });
      },
    },
  },
  PROTO_46_HANGAR_RECOVERY: {
    run: {
      can: (G, p) => (G[p].grave.some((id) => ['weapon', 'armor'].includes(C(id).type) && !C(id).pseudo) ? null : 'Nothing to retrieve'),
      fn: (G, p) => {
        const id = salvage(G[p], G);
        log(G, 'Hangar Retrieval Drone: ' + nm(id) + ' back to hand.', p);
      },
    },
    set: {
      trig: 'ON_LETHAL_DAMAGE',
      elig: (G, o) => mechsInHand(G[o]).length && G[o].hangar.some((b) => !b.cid && !b.sealed),
      fn: (G, o) => {
        const P = G[o];
        const hi = P.hand.findIndex(isMech);
        const b = P.hangar.find((x) => !x.cid && !x.sealed);
        const id = P.hand.splice(hi, 1)[0];
        b.cid = id;
        b.up = false;
        syncBays(G, o);
        log(G, 'Hangar Retrieval Drone slams a reserve into the hangar.', o, 'good');
      },
    },
  },
  PROTO_47_ENERGY_SIPHON_BURST: {
    run: {
      can: (G, p) => (G[OPP(p)].pri && G[OPP(p)].pri.nrg >= 8 ? null : 'Enemy reactor under 8'),
      fn: (G, p) => {
        const em = G[OPP(p)].pri;
        const d = drain(em, 2);
        const w = costliestW(em);
        if (w >= 0) stunPush(G, em, { t: 'W', i: w, n: 2 });
        log(G, d ? 'Capacitor Leech: drains 2 and jams their costliest barrel.' : 'Capacitor Leech: jams their costliest barrel, and drains nothing.', p);
      },
    },
    set: {
      trig: 'ON_OPPONENT_STANDBY',
      elig: (G, o, x) => G[x.target].pri && G[x.target].pri.reboot,
      fn: (G, o, x) => {
        addAura(G[x.target], 'noRecharge', 1);
        log(G, 'Capacitor Leech holds their reactor flat this standby.', o, 'good');
      },
    },
  },
  PROTO_48_TACTICAL_MISDIRECTION: {
    run: {
      can: (G, p) => (G[p].pri.A.filter((s) => s).length >= 2 ? null : 'Needs two plates'),
      fn: (G, p) => PFX.PROTO_16_CHASSIS_REALIGN.run.fn(G, p),
    },
    set: {
      elig: (G, o, x) => aimable(G[o].pri).length >= 2 && !x.pierce,
      fn: async (G, o, x) => {
        await retargetPlate(G, o, G[o].pri, x);
        log(G, 'IFF Misdirection: the shot is steered onto another plate.', o, 'good');
      },
    },
  },
  PROTO_49_NANITE_SWARM_DEFENSE: {
    run: { can: (G, p) => (plateCount(G[p].pri) >= 2 ? null : 'Needs two plates'), fn: (G, p) => PFX.PROTO_01_KIN_SHUNT.run.fn(G, p) },
    set: {
      trig: 'ON_ARMOR_BREACHED',
      elig: (G, o, x) => !x.noAttack,
      fn: async (G, o, x) => {
        x.spill = 0;
        log(G, 'Nanite Armor Patch: no spillover, 2 kinetic back.', o, 'good');
        await hullHit(G, OPP(o), 2, { pierce: 1, src: 'proto' });
      },
    },
  },
  PROTO_50_THERMAL_EXHAUST: {
    run: {
      fn: async (G, p) => {
        log(G, 'Thermal Exhaust: 3 PIERCE.', p);
        await hullHit(G, OPP(p), 3, { pierce: 1, src: 'proto' });
        await afterAttack(G, p);
      },
    },
    set: {
      trig: 'ON_HEAT_LOCK',
      elig: () => true,
      fn: (G, o, x) => {
        x.quench = true;
        const m = G[o].pri;
        m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 1));
        log(G, 'Thermal Exhaust quenches the Heat Lock, +1 NRG.', o, 'good');
      },
    },
  },
  PROTO_51_RADAR_JAMMER: {
    run: {
      fn: (G, p) => {
        addAura(G[OPP(p)], 'hangarSupp', 4);
        syncBays(G, OPP(p));
        log(G, 'Omni Jammer: enemy hangar auras blinded for 2 turns.', p);
      },
    },
    set: {
      trig: 'ON_OPPONENT_STANDBY',
      elig: () => true,
      fn: (G, o) => {
        addAura(G[o], 'radarjam', 2);
        log(G, 'Omni-Directional Jammer: enemy sensors read nothing this round.', o, 'good');
      },
    },
  },
  PROTO_52_SHIELD_OVERCHARGE: {
    run: { can: (G, p) => (G[p].pri.hull > 2 ? null : 'Hull too low'), fn: (G, p) => PFX.PROTO_08_SURGE_SIPHON.run.fn(G, p) },
    set: {
      trig: 'ON_ENTER_REBOOT',
      elig: (G, o, x) => x.why === 'voluntary',
      fn: (G, o) => {
        const m = G[o].pri;
        const i = m.O.findIndex((s) => !s);
        if (i >= 0) m.O[i] = { cid: 'x_bloom', up: true, integ: 2, max: 2 };
        addAura(G[o], 'meleeWard', 2);
        log(G, 'Shield Siphon: a Bloom Overlay that turns blades away.', o, 'good');
      },
    },
  },
  PROTO_53_DESPERATE_SALVO: {
    run: {
      can: (G, p) => (G[p].pri.hull < G[p].pri.maxHull * 0.2 ? null : 'Hull must be under 20%'),
      fn: (G, p) => PFX.PROTO_29_LAST_STAND.run.fn(G, p),
    },
    set: { trig: 'ON_LETHAL_DAMAGE', elig: () => true, fn: (G, o) => PFX.PROTO_29_LAST_STAND.set.fn(G, o) },
  },
  PROTO_54_CHOP_SHOP: {
    run: {
      can: (G, p) => (G[p].pri.W.some((w) => w) ? null : 'No mounted barrel'),
      fn: (G, p) => {
        const m = G[p].pri;
        let bi = -1,
          bv = 1e9;
        m.W.forEach((w, i) => {
          if (w) {
            const v = C(w.cid).dmg * C(w.cid).shots * w.dur;
            if (v < bv) {
              bv = v;
              bi = i;
            }
          }
        });
        G[p].grave.push(m.W[bi].cid);
        log(G, 'Chop-Shop scraps ' + nm(m.W[bi].cid) + ' for +3 NRG.', p);
        m.W[bi] = null;
        m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 3));
      },
    },
    set: {
      trig: 'ON_WEAPON_SHATTERED',
      elig: (G, o) => G[o].grave.some((id) => ['weapon', 'armor'].includes(C(id).type) && !C(id).pseudo),
      fn: (G, o) => {
        const id = salvage(G[o], G);
        log(G, 'Chop-Shop drags ' + nm(id) + ' back out of the wreckage.', o, 'good');
      },
    },
  },
};
/* which trigger each SET half listens on (default ON_ATTACK_DECLARED) */
export function setTrig(id) {
  const f = PFX[id];
  return (f && f.set && f.set.trig) || C(id).setTrig;
}
/* ---------- trigger dispatch ---------- */
export const PROMPTED = new Set(['ON_ATTACK_DECLARED', 'ON_OPPONENT_STANDBY', 'ON_ENTER_REBOOT']);
export async function trigger(G, owner, trig, ctx) {
  const P = G[owner],
    m = P.pri;
  if (!m) return;
  const armedHere = trig === 'ON_ARMOR_BREACHED' || trig === 'ON_LETHAL_DAMAGE';
  const list = [];
  m.S.forEach((s, i) => {
    if (!s || C(s.cid).type !== 'protocol' || !s.set) return;
    if (stunned(m, 'S', i)) return;
    const f = PFX[s.cid];
    if (!f || !f.set) return;
    const st = setTrig(s.cid);
    if (st === trig) {
      if (f.set.elig(G, owner, ctx)) list.push({ i, cid: s.cid, now: 1 });
    } else if (trig === 'ON_ATTACK_DECLARED' && (st === 'ON_ARMOR_BREACHED' || st === 'ON_LETHAL_DAMAGE')) {
      list.push({ i, cid: s.cid, arm: 1 });
    }
  });
  if (!list.length) return;
  // breach / lethal raised from inside an attack: only pre-authorised ones fire
  if (armedHere && ctx.ctx) {
    const armed = ctx.ctx.armed || [];
    const L = list.filter((x) => armed.includes(x.cid));
    for (const x of L) {
      if (!m.S[x.i] || m.S[x.i].cid !== x.cid) continue;
      if (!PFX[x.cid].set.elig(G, owner, ctx)) continue; // an earlier copy may have used up what this one needs
      await fireProto(G, owner, x, ctx);
      if (trig === 'ON_LETHAL_DAMAGE' && m.hull > 0) break;
    }
    return;
  }
  if (PROMPTED.has(trig) && G.ctl[owner].prompted) {
    for (const x of list)
      if (x.arm) {
        ctx.armed = ctx.armed || [];
        if (!ctx.armed.includes(x.cid)) {
          ctx.armed.push(x.cid);
          log(
            G,
            nm(x.cid) + ' armed — it fires if ' + (setTrig(x.cid) === 'ON_LETHAL_DAMAGE' ? 'the blow would be lethal' : 'a plate breaks') + '.',
            owner,
          );
        }
      }
    let L = list.filter((x) => !x.arm);
    for (let guard = 0; guard < 6 && L.length; guard++) {
      const ch = await G.ctl[owner].decide(G, owner, 'protocols', { trig, ctx, list: L });
      if (!ch || !ch.length) break;
      for (const x of ch) {
        if (x.arm) {
          ctx.armed = ctx.armed || [];
          ctx.armed.push(x.cid);
          log(G, nm(x.cid) + ' armed.', owner);
          continue;
        }
        if (!m.S[x.i] || m.S[x.i].cid !== x.cid) continue;
        if (!PFX[x.cid].set.elig(G, owner, ctx)) continue;
        await fireProto(G, owner, x, ctx);
        if (ctx.void || ctx.skip || ctx.quench || ctx.cancel) return;
      }
      L = L.filter((y) => !ch.some((c) => c.i === y.i));
      break;
    }
    return;
  }
  // automatic (AI, or non-prompted triggers)
  for (const x of list) {
    if (x.arm) {
      ctx.armed = ctx.armed || [];
      ctx.armed.push(x.cid);
      continue;
    }
    if (G.ctl[owner].wantProto && !G.ctl[owner].wantProto(G, owner, x.cid, trig, ctx)) continue;
    if (!m.S[x.i] || m.S[x.i].cid !== x.cid) continue;
    if (!PFX[x.cid].set.elig(G, owner, ctx)) continue;
    await fireProto(G, owner, x, ctx);
    if (ctx.void || ctx.skip || ctx.quench || ctx.cancel) return;
    if (trig === 'ON_LETHAL_DAMAGE' && m.hull > 0) return;
  }
}
export async function fireProto(G, owner, x, ctx) {
  const P = G[owner],
    m = P.pri;
  if (!m) return; // an earlier trap of the same moment took the Mech down
  const s = m.S[x.i];
  s.up = true;
  log(G, (owner === 'p' ? 'Your ' : G[owner].name + "'s ") + nm(x.cid) + ' fires.', owner, 'proto');
  await G.fx('proto', { owner, cid: x.cid, i: x.i });
  m.S[x.i] = null;
  P.grave.push(x.cid);
  await PFX[x.cid].set.fn(G, owner, ctx, x.i);
}
/* ---------- RUN a protocol (own MAIN) ---------- */
export function runRefuse(G, pid, id) {
  const P = G[pid],
    m = P.pri;
  if (G.active !== pid || G.phase !== 'MAIN') return 'MAIN phase only';
  if (!m) return 'Needs a Primary';
  const c = C(id),
    f = PFX[id];
  if (c.runCost > m.nrg) return 'Needs ' + c.runCost + ' NRG';
  if (f.field) return null;
  if (f.run && f.run.can) return f.run.can(G, pid);
  return null;
}
export async function runProtocol(G, pid, src) {
  const P = G[pid],
    m = P.pri;
  const id = src.hi != null ? P.hand[src.hi] : m.S[src.i].cid;
  const why = runRefuse(G, pid, id);
  if (why) return { ok: false, why };
  const c = C(id);
  m.nrg -= c.runCost;
  if (src.hi != null) P.hand.splice(src.hi, 1);
  else m.S[src.i] = null;
  P.grave.push(id);
  log(G, (pid === 'p' ? 'You RUN ' : G[pid].name + ' runs ') + c.name + (c.runCost ? ' (−' + c.runCost + ' NRG).' : '.'), pid, 'proto');
  await G.fx('run', { pid, cid: id });
  if (PFX[id].field) {
    deployField(G, pid, id);
  } else await PFX[id].run.fn(G, pid);
  await G.fx('runDone', { pid, cid: id });
  return { ok: true };
}
const BOTH_STANDBY = new Set(['PROTO_38_SOLAR_FLARE', 'PROTO_39_CORROSION_MIST']);
export function deployField(G, pid, id) {
  const f = G.fields.find((x) => x.id === id);
  if (f) {
    f.left = 2;
    f.owner = pid;
  } else G.fields.push({ id, left: 2, owner: pid });
  // these two act at STANDBY: two whole turns after the one they were played in, so each commander meets them once
  if (BOTH_STANDBY.has(id) && !RULES.legacyFields) G.fields.find((x) => x.id === id).fresh = 1;
  log(G, 'FIELD: ' + nm(id) + ' — ' + C(id).run.replace(/^[^:]*:\s*/, ''), pid, 'field');
}
