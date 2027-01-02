import { C, OPP, fitsChassis } from './cards.js';
import { BAY_N, isLaunchBay, aura, canSee, charging, dmgBonusMounted, getAbs, hangarAura, isMech, liveW, loadedBays, mechsInHand, phantom, plates, soundHull, spare, stanceGuard, stanceOpen, stunned } from './state.js';
import { aimable, armAct, axOf, famTag, runArmAct, stand, wCover } from './armor.js';
import { attack, attackOptions, canMelee, fireCost, leastCost, meleeCost, nextTurn, pairOk } from './attack.js';
import { canUlt, instBase, lethal, resolveHits, ultimate } from './damage.js';
import { CFX, cmdRefuse, issueCommand } from './commands.js';
import { HIDDEN_ONLY, canInstall, deployPrimary, installCost, install, station, weldCore } from './board.js';
import { PFX, runProtocol, runRefuse, setTrig } from './protocols.js';
import { statusOn } from './expansion.js';
import { arrive, orderWhy, rebootDraw } from './turn.js';

/* ===================== AI COMMANDERS ===================== */
/* legacyArmorPick: the older web build let a commander hold its best plate even when no chassis could carry it, and stop armoring.
   The rebuilt AI picks the best plate that fits; the flag only exists for the differential test. */
export const AI_OPTS = { legacyArmorPick: false };
export const COMMANDERS = {
  vex: {
    id: 'vex',
    name: 'VANGUARD VEX',
    cls: 'ELITE',
    deck: 'Vanguard',
    doctrine: 'Overwhelm before the enemy plates up. Stealths heavy ordnance and empties the reactor every turn.',
    app: { W: 10, A: 2, S: 5 },
    imp: 1.0,
    overlay: 0,
    stance: 'assault',
    skill: 0.9,
    col: '#ff6a3d',
    portrait: 'vex',
  },
  aegis9: {
    id: 'aegis9',
    name: 'AEGIS-9',
    cls: 'HARD',
    deck: 'Aegis',
    doctrine: 'Attrition. Fattest hulls, stacked plating, abuses Reboot overlays to survive turns nothing should survive.',
    app: { W: 4, A: 10, S: 7 },
    imp: 0.6,
    overlay: 1,
    stance: 'aegis',
    skill: 0.6,
    col: '#5fb8ff',
    portrait: 'aegis9',
  },
  ghost: {
    id: 'ghost',
    name: 'GHOST-PROTOCOL',
    cls: 'STANDARD',
    deck: 'Ghost',
    doctrine: 'Information warfare. Decoys eat the alpha strike, deep scans strip stealth, spare chassis melt into Core Upgrades.',
    app: { W: 7, A: 5, S: 9 },
    imp: 0.8,
    overlay: 0,
    stance: 'evasive',
    skill: 0.5,
    col: '#b48aff',
    portrait: 'ghost',
  },
  auto: { id: 'auto', name: 'AUTOPILOT', cls: '—', deck: 'Starter', app: { W: 8, A: 7, S: 6 }, imp: 0.8, overlay: 0, stance: null, skill: 1 },
};
/* ---------- simulation helpers (the AI never reads hidden enemy gear) ---------- */
export const passCtl = {
  decide: async (G, p, k, d) => (k === 'stance' ? {} : k === 'response' ? { pass: 1 } : k === 'protocols' ? [] : null),
  main: async () => {},
  combat: async () => {},
  prompted: false,
  wantProto: () => true,
};
export function cloneG(G, viewer) {
  const g = {
    ...G,
    p: JSON.parse(JSON.stringify(G.p)),
    e: JSON.parse(JSON.stringify(G.e)),
    fields: JSON.parse(JSON.stringify(G.fields)),
    log: [],
    ctl: { p: passCtl, e: passCtl },
    fx: async () => {},
    rng: () => 0.5,
    still: 1, // a forecast: the radar in it never gives the coming draw away
    onLog: null,
    sim: 1,
  };
  const O = OPP(viewer),
    om = g[O].pri;
  if (om) {
    om.A.forEach((s, i) => {
      if (s && !canSee(G, viewer, O, G[O].pri.A[i])) {
        s.cid = 'x_unk';
        s.integ = 3;
        s.max = 3;
        s.up = false;
      }
    });
    om.S.forEach((s, i) => {
      if (s && !canSee(G, viewer, O, G[O].pri.S[i])) {
        om.S[i] = { cid: 's_scryer', up: false, on: false, played: 0 };
      }
    });
  }
  g[O].hand = g[O].hand.map(() => 'a_foam');
  return g;
}
export async function simAttack(G, pid, spec) {
  const g = cloneG(G, pid);
  const O = OPP(pid);
  const h0 = g[O].pri.hull,
    a0 = g[pid].pri.hull,
    p0 = plates(g[O].pri).reduce((a, t) => a + getAbs(g[O].pri, t).integ, 0);
  g.phase = 'COMBAT';
  g.active = pid;
  const r = await attack(g, pid, spec);
  if (!r.ok) return null;
  const em = g[O].pri,
    am = g[pid].pri;
  const hull = em ? h0 - em.hull : h0;
  const plate = em ? p0 - plates(em).reduce((a, t) => a + getAbs(em, t).integ, 0) : p0;
  return { hull, plate, kill: !em, self: am ? a0 - am.hull : a0, selfKill: !am, nrgLeft: am ? am.nrg : 0 };
}
/* What the hit on its way will take from the defender as things stand: stance, decoys, barriers and plates counted, through the real rules on a copy.
   Only for the player's eyes; the computer keeps judging by estIncoming. The attacker's hidden cards are blanked out, so nothing of them shows. */
export async function simIncoming(G, ctx) {
  const run = async (gamble, roll) => {
    const g = cloneG(G, ctx.def), wslot = ctx.kind === 'w' ? g[ctx.att].pri.W[ctx.wi] : null;
    const x = { ...ctx, wslot, gamble, instances: [], armed: [...(ctx.armed || [])], hullDmg: 0, plateDmg: 0 };
    g.rng = () => roll;
    g.memo = undefined;
    g.pts = G.pts && { ...G.pts };
    await resolveHits(g, x);
    return { plate: x.instances.reduce((a, i) => a + i.plate, 0), hull: x.instances.reduce((a, i) => a + i.hull, 0), evaded: x.voidWhy === 'Evaded' };
  };
  const r = await run(ctx.gamble ? 'hit' : null, 0.9999);
  return { plate: r.plate, hull: r.hull, total: r.plate + r.hull, dodge: (await run(null, 0)).evaded, gamble: !!ctx.gamble };
}
export function rng(G) {
  return G.rng();
}
export function weaponValue(c) {
  return ((c.dmg * c.shots + (c.pierce ? 3 : 0)) / Math.max(1, c.cost)) * 0.6 + c.dmg * c.shots * 0.4 + c.dur * 0.3;
}
export function plateValue(c) {
  return c.abs * 1.1 + ({ Common: 0, Rare: 1.2, Epic: 2.4, Legendary: 3.6 }[c.rar] || 0) + (c.cost === 0 ? 0.6 : 0);
}
export function mechValue(c) {
  return c.hull + c.tier * 3 + c.nrg * 0.3 + c.bays[0] * 2 + c.bays[1] * 1.5 + c.bays[2];
}
export function makeAI(profile) {
  const PR = COMMANDERS[profile] || COMMANDERS.auto;
  const ctl = {
    prompted: false,
    profile: PR,
    wantProto(G, o, cid, trig, ctx) {
      if (cid === 'PROTO_14_SACRIFICE_BAY') {
        const est = ctx.wc ? ctx.wc.dmg * ctx.shots : 0;
        return est >= 7;
      }
      return true;
    },
    async decide(G, pid, kind, d) {
      const P = G[pid],
        m = P.pri;
      switch (kind) {
        case 'toss':
          return G.rng() < 0.5 ? 'CORE' : 'SHELL';
        case 'redraw':
          return true;
        case 'confirmHand':
          return true;
        case 'launch': {
          let bi = d.bays[0],
            bv = -1;
          d.bays.forEach((i) => {
            const v = mechValue(C(P.hangar[i].cid)) + (isLaunchBay(i) ? BAY_N.launchNrg * 0.3 + BAY_N.launchBar : 0);
            if (v > bv) {
              bv = v;
              bi = i;
            }
          });
          return bi;
        }
        case 'rebootHold': {
          const need = cheapestShot(G, pid) * 2;
          const frac = d.nrg / d.max;
          if (d.nrg < leastCost(G, pid)) return true; // back online without the energy for any attack: no use
          if (G.rng() < PR.imp && d.nrg >= need) return false;
          return frac < 0.75;
        }
        case 'stance':
          return { stance: payStance(G, pid, chooseStance(G, pid, PR)) };
        case 'shutdown':
          return wantShutdown(G, pid, PR);
        case 'response':
          return chooseResponse(G, pid, d, PR);
        case 'supply': {
          let best = d.ok[0],
            bv = -1;
          d.ok.forEach((id) => {
            const c = C(id);
            const v = c.type === 'weapon' ? (c.tier <= m.tier ? weaponValue(c) : 0) : plateValue(c);
            if (v > bv) {
              bv = v;
              best = id;
            }
          });
          return best;
        }
        case 'protocols':
          return d.list.map((x) => x);
        case 'pickBay': {
          const tm = G[d.target].pri;
          if (!tm) return d.list[0];
          let best = d.list[0],
            bv = -1;
          d.list.forEach((x) => {
            const s = tm[x.t][x.i];
            if (!s) return;
            const see = canSee(G, pid, d.target, s),
              c = see ? C(s.cid) : null;
            const v =
              x.t === 'W'
                ? see
                  ? 100 + c.cost * 5 + c.dmg * c.shots
                  : 80
                : see
                  ? 60 + (c.type === 'protocol' ? 20 : c.cost * 4)
                  : 70;
            if (v > bv) {
              bv = v;
              best = x;
            }
          });
          return best;
        }
        case 'retarget': {
          const tm = G[d.target].pri;
          if (!tm) return d.list[0];
          let best = d.list[0],
            bv = d.kind === 'photon' ? 1e9 : -1;
          d.list.forEach((q) => {
            const s = getAbs(tm, q);
            if (!s) return;
            if (d.kind === 'photon') {
              const v = canSee(G, pid, d.target, s) ? s.integ : 3;
              if (v < bv) {
                bv = v;
                best = q;
              }
            } else {
              const ax = axOf(s);
              const v = s.integ + (ax === 'ablative' || ax === 'reactive' || ax === 'siphon' || ax === 'chaff' ? 3 : 0);
              if (v > bv) {
                bv = v;
                best = q;
              }
            }
          });
          return best;
        }
        case 'pickHandCard':
          return Math.floor(G.rng() * d.count);
      }
      return null;
    },
    async main(G, pid) {
      await aiMain(G, pid, PR);
    },
    async combat(G, pid) {
      await aiCombat(G, pid, PR);
    },
  };
  return ctl;
}
export function cheapestShot(G, pid) {
  const m = G[pid].pri;
  let c = 2;
  m.W.forEach((w) => {
    if (w) c = Math.min(c, fireCost(G, pid, m, w));
  });
  return Math.max(1, c);
}
/* the cheapest weapon that can fire this turn in the given stance; null when none is ready */
export function gunCost(G, pid, stance) {
  const P = G[pid],
    m = P.pri,
    s = m.stance;
  if (stance !== undefined) m.stance = stance;
  let c = null;
  m.W.forEach((w, i) => {
    if (!w || m.O[i] || stunned(m, 'W', i) || aura(P, 'ban_' + C(w.cid).fam) || (C(w.cid).fam === 'mel' && !canMelee(m, P))) return;
    const n = fireCost(G, pid, m, w);
    if (c === null || n < c) c = n;
  });
  m.stance = s;
  return c;
}
/* energy to keep in the reactor for this turn's attack */
export function reserve(G, pid) {
  const m = G[pid].pri;
  if (m.reboot) return 0;
  const c = gunCost(G, pid);
  return c === null ? 2 : c;
}
/* a stance whose shots the reactor can still pay for; without one, a stance that can strike by hand */
export function payStance(G, pid, s) {
  const m = G[pid].pri;
  if (!m || m.reboot) return s;
  const c = gunCost(G, pid, s);
  if (c === null || c <= m.nrg) return s;
  const t = ['aegis', 'evasive'].find((x) => !(x === 'evasive' && stand(m, 'siege')) && gunCost(G, pid, x) !== null && gunCost(G, pid, x) <= m.nrg);
  if (t) return t;
  return m.nrg >= meleeCost(G, pid, m) && m.frame !== 'assault' ? 'assault' : s;
}
/* Order the shutdown before ending the turn: when no attack can be paid for next turn, or only a blow by hand with better weapons waiting */
export function wantShutdown(G, pid, PR) {
  if (orderWhy(G, pid)) return false;
  const P = G[pid],
    m = P.pri;
  if (m.nrg < nextTurn(G, pid, () => leastCost(G, pid))) return true;
  if (PR.overlay && m.nrg <= 2 && P.hand.some((id) => C(id).type === 'armor')) return true;
  const guns = m.W.filter((w) => w).map((w) => nextTurn(G, pid, () => fireCost(G, pid, { ...m, stance: null, momentum: false }, w)));
  return guns.length > 0 && Math.min(...guns) > m.nrg;
}
/* the enemy has no attack coming in its next turn, and everyone can see it: a shutdown is ordered, or the reactor is empty */
export function quiet(e) {
  return !!e && !e.reboot && !(e.st.heat > 1) && (e.nrg <= 0 || !!e.off);
}
/* A stance that fits the state of the Mech: shut down or badly hurt -> Aegis, armed with a sound hull -> Assault, bare -> Evasive.
   Now and then a commander falls back on the stance of its doctrine, the less skilled the more often. */
const HABIT = 0.8;
export function chooseStance(G, pid, PR) {
  const m = G[pid].pri,
    e = G[OPP(pid)].pri;
  if (!m) return null;
  const guns = m.W.filter((w) => w),
    hit = guns.reduce((a, w) => Math.max(a, C(w.cid).dmg * C(w.cid).shots), 0) + dmgBonusMounted(m),
    sound = soundHull(m),
    threat = e && !e.reboot && !quiet(e),
    noDodge = stand(m, 'siege');
  if (m.reboot) return 'aegis';
  /* an attack must be paid in full: no Assault when its dearer shots are out of reach */
  const pay = (s) => guns.some((w) => fireCost(G, pid, { ...m, stance: s }, w) <= m.nrg);
  if (guns.length && !pay('assault') && (pay('aegis') || pay('evasive'))) return !sound || noDodge || plates(m).length ? 'aegis' : 'evasive';
  if (e && guns.length && m.nrg > 0 && !plates(e).length && e.hull <= hit + m.tier + 1) return 'assault';
  if (PR.stance && G.rng() > HABIT + (1 - HABIT) * PR.skill && !(PR.stance === 'evasive' && noDodge)) return PR.stance;
  if (!sound && (threat || !guns.length)) return 'aegis';
  if (guns.length) return 'assault';
  return plates(m).length || noDodge ? 'aegis' : 'evasive';
}
/* FOR THE STANCE WINDOW. What each stance makes of the player's strongest hit and of the enemy's, played out through the real rules on a copy. Only what the
   player can see goes in: hidden enemy weapons are left out, hidden systems are blanked by cloneG. A hull is made deep, so the number is the hit and not what is left. */
async function strike(G, viewer, att, stance, spec, free) {
  const g = cloneG(G, viewer),
    O = OPP(att),
    A = g[att],
    am = A.pri,
    dm = g[O].pri;
  g.pts = G.pts && { ...G.pts };
  g.memo = undefined;
  g[viewer].pri.stance = stance;
  if (free) {
    am.nrg = 99;
    am.reboot = false;
    am.W.forEach((w) => w && (w.ex = false));
  }
  /* the force of the hit, before any plate takes its share */
  if (plates(dm).length && am.perk === 'exposed') am.perk = null;
  dm.A = dm.A.map(() => null);
  dm.O = dm.O.map(() => null);
  dm.bar = 0;
  dm.hull = soundHull(dm) ? 2000 : 1000;
  dm.maxHull = 2000;
  A.attacks = 0;
  if (att !== viewer) A.phaseFirst = true;
  g.phase = 'COMBAT';
  g.active = att;
  const h = dm.hull,
    n = am.nrg;
  const r = await attack(g, att, spec);
  return r.ok ? { dmg: Math.max(0, h - dm.hull), cost: Math.max(0, n - am.nrg), spec } : null;
}
export async function stanceView(G, pid) {
  const O = OPP(pid),
    m = G[pid].pri,
    e = G[O].pri,
    V = { hit: {}, take: {}, sample: false, quiet: quiet(e) };
  const specs = m.W.map((w, i) => (w ? { kind: 'w', w: i } : null)).filter(Boolean),
    armed = specs.length > 0;
  if (!specs.length) specs.push({ kind: 'melee' });
  /* nobody opposite: the hit is measured on a bare Mech */
  const H = e ? G : { ...G, [O]: { ...G[O], pri: { ...JSON.parse(JSON.stringify(m)), A: [null, null, null], S: m.S.map(() => null), W: m.W.map(() => null), O: m.O.map(() => null), stance: null, perk: null, reboot: false } } };
  for (const s of ['assault', 'aegis', 'evasive']) {
    let best = null;
    if (!m.reboot)
      for (const x of specs) {
        const r = await strike(H, pid, pid, s, x);
        if (r && (!best || r.dmg > best.dmg)) best = r;
      }
    if (best) {
      const b = await strike(H, pid, pid, null, best.spec, 1);
      best.was = b ? b.dmg : best.dmg;
      best.wasCost = b ? b.cost : best.cost;
      best.cid = best.spec.kind === 'w' ? m.W[best.spec.w].cid : null;
    } else best = { why: m.reboot ? 'off' : !armed && !canMelee({ ...m, stance: s }, G[pid]) ? 'fist' : 'poor' };
    V.hit[s] = best;
  }
  /* the enemy's strongest weapon that lies open and that it can pay for; with a hidden one, or with nothing to go by, a plain hit of 6 */
  let foe = null;
  if (e && !V.quiet) {
    const open = e.W.map((w, i) => (w && w.up ? i : -1)).filter((i) => i >= 0 && (e.reboot || fireCost(G, O, e, e.W[i]) <= e.nrg));
    for (const i of open) {
      const r = await strike(G, pid, O, null, { kind: 'w', w: i }, 1);
      if (r && (!foe || r.dmg > foe.dmg)) foe = r;
    }
    if (!foe && !e.W.some(Boolean) && canMelee(e, G[O])) foe = await strike(G, pid, O, null, { kind: 'melee' }, 1);
  }
  /* what a recharge brings, up to a full reactor, as it was and in Evasive */
  const load = (s) => {
    const g = cloneG(G, pid);
    g[pid].pri.stance = s;
    return rebootDraw(g, pid);
  };
  V.load = { was: load(null), evasive: load('evasive') };
  V.sample = !foe && !V.quiet;
  V.foeSpec = foe && foe.spec;
  for (const s of ['assault', 'aegis', 'evasive']) {
    const me = { ...m, stance: s };
    if (foe) {
      const r = await strike(G, pid, O, s, foe.spec, 1);
      V.take[s] = { dmg: r ? r.dmg : foe.dmg, was: foe.dmg };
    } else {
      const x = 6 + stanceOpen(me);
      V.take[s] = { dmg: x - Math.min(stanceGuard(me), x - 1), was: 6 };
    }
  }
  /* the stance that suits the Mech now: the computer's own way of choosing, in words the window can give */
  const sound = soundHull(m),
    noDodge = stand(m, 'siege'),
    bare = !plates(m).length,
    calm = !e || e.reboot || V.quiet,
    pay = (s) => !V.hit[s].why;
  V.best = m.reboot
    ? ['aegis', 'off']
    : armed && !pay('assault') && (pay('aegis') || pay('evasive'))
      ? [!sound || noDodge || !bare ? 'aegis' : 'evasive', sound ? 'poor' : 'hurt']
      : armed && pay('assault') && e && !plates(e).length && V.hit.assault.dmg >= e.hull
        ? ['assault', 'kill']
        : !sound && (!calm || !armed)
          ? ['aegis', 'hurt']
          : armed
            ? ['assault', sound ? 'armed' : 'calm']
            : !bare || noDodge
              ? ['aegis', 'plated']
              : ['evasive', 'bare'];
  return V;
}
/* what an announced attack will do if it hits, shot by shot, with the stance of the Mech it is aimed at */
export function estIncoming(G, ctx) {
  const dm = G[ctx.def].pri,
    A = G[ctx.att],
    n = Math.max(1, ctx.shots - (ctx.shotCut || 0));
  let guard = dm ? stanceGuard(dm) : 0,
    one = ctx.wc.dmg,
    d = 0;
  try {
    one = instBase(G, ctx);
  } catch (e) {}
  for (let k = 0; k < n; k++) {
    const x = Math.max(0, one + (k || !dm ? 0 : stanceOpen(dm) + (A.phaseFirst && !ctx.second ? hangarAura(G, ctx.att, 'assault') || 0 : 0)) - (ctx.pdCut || 0));
    const g = Math.min(guard, Math.max(0, x - 1));
    d += x - g;
    guard -= g;
  }
  return d;
}
export function chooseResponse(G, pid, d, PR) {
  if (G.rng() > 0.35 + PR.skill * 0.65) return { pass: 1 };
  const P = G[pid],
    m = P.pri,
    ctx = d.ctx;
  const inc = estIncoming(G, ctx);
  const plate = ctx.tgt ? getAbs(m, ctx.tgt) : null;
  const toHull = plate ? Math.max(0, inc - plate.integ) : inc;
  const lethal = toHull >= m.hull;
  const spareMechs = mechsInHand(P).length - (loadedBays(P).length ? 0 : 1);
  // a command first (only with a spare chassis to burn)
  if (!d.usedCmd && spareMechs > 0) {
    for (const x of d.opts.cmds) {
      if (x.why) continue;
      const id = x.cmd.id;
      if (id === 'CMD_13_KINETIC_BARRIER' && toHull >= 2) return { cmd: x.hi };
      if (id === 'CMD_17_SPILL_BRAKE' && plate && inc > plate.integ + 1) return { cmd: x.hi };
      if (id === 'CMD_16_SHOCK_ARMOR' && plate && inc >= 4) return { cmd: x.hi };
      if (id === 'CMD_27_THERMAL_SPOOF' && plate && plate.integ < inc) return { cmd: x.hi };
      if (CFX[id] && CFX[id].ai && CFX[id].ai(G, pid, ctx, { inc, toHull, plate, lethal })) return { cmd: x.hi };
    }
  }
  const mods = d.opts.mods.filter((x) => !x.why);
  if (!mods.length) return { pass: 1 };
  const pick = (k) => mods.find((x) => C(x.cid).react === k);
  const voider = pick('CHAFF_EJECTION') || pick('MAGNETIC_FLUX_INVERTER') || pick('REACTIVE_CHAFF_SCREEN') || pick('KINETIC_DISCHARGE_ARC');
  if (voider && (inc >= 5 || lethal || toHull >= 3)) return { mod: voider };
  const bar = pick('EMERGENCY_BARRIER');
  if (bar && (toHull >= 3 || lethal)) return { mod: bar };
  const cb = pick('COUNTER_BATTERY');
  const am = G[ctx.att].pri;
  if (cb && am && (am.hull <= 4 || inc >= 6)) return { mod: cb };
  return { pass: 1 };
}
/* is it worth paying to put this plate down hidden? Yes for plates that need it, and mostly for those whose surprise pays.
   The rest go down hidden now and then, so a hidden plate never gives itself away. */
const SURPRISE = { pulse: 1, vapor: 1, ceramic: 1, ionic: 1, prism: 1, inductive: 1, plasma: 1, holo: 1, dazzler: 1, nullsig: 1, cloak: 1, blackout: 1, mirageplate: 1, prismveil: 1, wraithaegis: 1, ghostleech: 1, eclipseshell: 1 };
export function wantHide(G, pid, id, i, PR) {
  if (!canInstall(G, pid, id, 'A', i, false).ok) return false;
  const c = C(id), down = installCost(G, pid, id, 'A', i, false), left = G[pid].pri.nrg - down;
  if (down <= installCost(G, pid, id, 'A', i, true)) return true;
  if (HIDDEN_ONLY[c.ax]) return left >= 1;
  return left >= 3 && G.rng() < (SURPRISE[c.ax] ? 0.8 : PR.bluff != null ? PR.bluff : 0.25);
}
/* ---------- MAIN ---------- */
export async function aiMain(G, pid, PR) {
  const P = G[pid];
  if (!P.pri) {
    const L = P.hand.map((id, i) => (isMech(id) ? i : -1)).filter((i) => i >= 0);
    if (!L.length) return;
    let bi = L[0],
      bv = -1e9;
    L.forEach((i) => {
      const c = C(P.hand[i]);
      let v = mechValue(c);
      v += P.hand.filter((id) => C(id).type === 'weapon' && C(id).tier <= c.tier).length * 3;
      if (v > bv) {
        bv = v;
        bi = i;
      }
    });
    deployPrimary(G, pid, bi);
    await G.fx('deploy', { pid });
    await arrive(G, pid);
  }
  const m = P.pri;
  if (!m) return;
  const E = G[OPP(pid)],
    em = E.pri;
  // reboot overlays (AEGIS-9)
  if (m.reboot && PR.overlay) {
    for (let i = 0; i < m.O.length; i++) {
      if (m.O[i]) continue;
      const hi = P.hand.findIndex((id) => C(id).type === 'armor' && (AI_OPTS.legacyArmorPick || fitsChassis(m, id)));
      if (hi < 0) break;
      await install(G, pid, hi, 'O', i, true);
    }
  }
  // MAIN commands
  await aiMainCommand(G, pid, PR);
  // hangar: keep one Mech in reserve, and a second when another is left in hand, so both bays work
  while (P.hangar.some((b) => !b.cid && !b.sealed) && (loadedBays(P).length ? loadedBays(P).length < 2 && mechsInHand(P).length > 1 : mechsInHand(P).length)) {
    const L = P.hand.map((id, i) => (isMech(id) ? i : -1)).filter((i) => i >= 0);
    let bi = L[0],
      bv = -1;
    L.forEach((i) => {
      const v = mechValue(C(P.hand[i]));
      if (v > bv) {
        bv = v;
        bi = i;
      }
    });
    station(G, pid, bi);
    await G.fx('station', { pid });
  }
  // weapons
  for (let i = 0; i < m.W.length; i++) {
    if (m.W[i] || (m.reboot && false)) continue;
    let bi = -1,
      bv = -1;
    P.hand.forEach((id, hi) => {
      const c = C(id);
      if (c.type !== 'weapon' || c.tier > m.tier) return;
      const v = weaponValue(c);
      if (v > bv) {
        bv = v;
        bi = hi;
      }
    });
    if (bi < 0) break;
    if (G.rng() * 10 > PR.app.W + 3) continue;
    const up = PR.id === 'vex' ? C(P.hand[bi]).tier < 2 && G.rng() < 0.3 : G.rng() < 0.35;
    await install(G, pid, bi, 'W', i, up);
  }
  // armor
  for (let i = 0; i < m.A.length; i++) {
    if (m.A[i]) continue;
    let bi = -1,
      bv = -1;
    P.hand.forEach((id, hi) => {
      const c = C(id);
      if (c.type !== 'armor' || (!AI_OPTS.legacyArmorPick && !fitsChassis(m, id))) return;
      const v = plateValue(c);
      if (v > bv) {
        bv = v;
        bi = hi;
      }
    });
    if (bi < 0) break;
    if (G.rng() * 10 > PR.app.A + 4) continue;
    await install(G, pid, bi, 'A', i, !wantHide(G, pid, P.hand[bi], i, PR));
  }
  // plate actions (Jettison cures weapon status, Ordnance-Mend tops up nearly dry barrels)
  for (let i = 0; i < m.A.length; i++) {
    const s = m.A[i];
    if (!s || s.integ <= 0) continue;
    const ax = axOf(s);
    if (ax !== 'jettison' && ax !== 'mend') continue;
    const aa = armAct(G, pid, i);
    if (!aa || aa.why) continue;
    if ((ax === 'jettison' && (m.st.heat > 0 || m.st.stun.some((x) => x.t === 'W'))) || (ax === 'mend' && m.W.some((w) => w && w.dur <= 1))) {
      await runArmAct(G, pid, i);
      if (!P.pri) return;
    }
  }
  // systems & protocols
  for (let i = 0; i < m.S.length; i++) {
    if (m.S[i]) continue;
    const hi = pickSystem(G, pid, PR);
    if (hi < 0) break;
    const c = C(P.hand[hi]);
    if (c.type === 'protocol') {
      const f = PFX[c.id];
      if (f.field || (!c.fd && !f.set)) {
        continue;
      }
      if (c.fd) await install(G, pid, hi, 'S', i, false);
      else if (c.cost <= m.nrg) await install(G, pid, hi, 'S', i, true);
    } else {
      const up = c.kind === 'REACTION' || c.kind === 'DECOY' ? false : (['CORE_RECOVERY', 'WELD_SYNC', 'PLATE_BATTERY', 'OVERCLOCK_BUS'].includes(c.kind) && c.cost <= m.nrg) || (c.cost <= m.nrg - Math.max(3, reserve(G, pid)) && !(c.kind === 'ENERGY_SIPHON' && charging(G, OPP(pid))) && G.rng() < 0.3);
      await install(G, pid, hi, 'S', i, up);
    }
  }
  // support cores: spare chassis melt into Core Upgrades
  if (!P.pri) return; // the frame fell while its own gear was booting
  while (m.cores.length < 2) {
    const L = P.hand.map((id, i) => (isMech(id) ? i : -1)).filter((i) => i >= 0);
    const keep = loadedBays(P).length ? (PR.id === 'ghost' ? 0 : 1) : 1;
    if (L.length <= keep) break;
    let bi = L[0],
      bv = -1;
    L.forEach((i) => {
      const s = C(P.hand[i]).sup;
      const v = s[1] * 0.5 + s[2] * 0.5 + s[3] * 2 + Math.min(3, s[0]);
      if (v > bv) {
        bv = v;
        bi = i;
      }
    });
    if (PR.id !== 'ghost' && G.rng() < 0.35) break;
    weldCore(G, pid, bi);
    await G.fx('weld', { pid });
  }
  if (!P.pri) return;
  // RUN protocols worth running now
  await aiRunProtocols(G, pid, PR);
  if (!P.pri) return;
  // refit a nearly-dry barrel if a much better one waits in hand
  for (let i = 0; i < m.W.length; i++) {
    const w = m.W[i];
    if (!w || w.dur > 1 || m.reboot) continue;
    let bi = -1,
      bv = weaponValue(C(w.cid)) + 2;
    P.hand.forEach((id, hi) => {
      const c = C(id);
      if (c.type === 'weapon' && c.tier <= m.tier && weaponValue(c) > bv) {
        bv = weaponValue(c);
        bi = hi;
      }
    });
    if (bi >= 0) {
      const chk = canInstall(G, pid, P.hand[bi], 'W', i, false);
      if (chk.ok && m.nrg - chk.cost >= 4) await install(G, pid, bi, 'W', i, false);
    }
  }
}
export function pickSystem(G, pid, PR) {
  const P = G[pid],
    m = P.pri;
  if (!m) return -1;
  let bi = -1,
    bv = -1;
  P.hand.forEach((id, hi) => {
    const c = C(id);
    let v = -1;
    if (c.type === 'system') {
      v =
        {
          REACTION: 6,
          DECOY: 6,
          TARGETING: 6,
          CORE_RECOVERY: 9,
          WELD_SYNC: 8,
          PLATE_BATTERY: 8,
          OVERCLOCK_BUS: 9,
          RADAR: 3,
          DEEP_SCAN: 3,
          REPAIR: m.hull < m.maxHull ? 5 : 2,
          CAPACITOR: 4,
          OVERCHARGE: 3,
          DRAW_CARDS: 4,
          BUFF_MELEE_DAMAGE: m.W.some((w) => w && C(w.cid).fam === 'mel') ? 5 : 1,
          BOOST_OVERDRIVE_THRESHOLD: 3,
          ENERGY_SIPHON: 3,
          SHIELD_OVERLAY: 4,
          PLATE_PATCH: m.A.some((s) => s && s.integ > 0 && s.integ < s.max) ? 4 : 1,
          PURGE_ALL: statusOn(m) ? 5 : 1,
          RESTORE_DURABILITY: m.W.some((w) => w && w.dur < w.max && C(w.cid).fam === c.fam) ? 4 : 1,
        }[c.kind] || 2;
    } else if (c.type === 'protocol') {
      const f = PFX[c.id];
      if (f.field) return;
      v = c.fd ? 4 : 2;
      if (setTrig(c.id) === 'ON_LETHAL_DAMAGE') v = 7;
    }
    if (v > bv) {
      bv = v;
      bi = hi;
    }
  });
  if (bi >= 0 && G.rng() * 10 > PR.app.S + 3) return -1;
  return bi;
}
export async function aiMainCommand(G, pid, PR) {
  const P = G[pid],
    m = P.pri;
  if (P.cmdSpent) return;
  const spare = mechsInHand(P).length - (loadedBays(P).length ? 0 : 1) - (m.cores.length < 2 ? 1 : 0);
  if (spare <= 0) return;
  for (let hi = 0; hi < P.hand.length; hi++) {
    const id = P.hand[hi];
    if (!isMech(id)) continue;
    const c = C(id).cmd;
    if (c.win !== 'MAIN') continue;
    if (cmdRefuse(G, pid, c.id, null)) continue;
    let good = false;
    switch (c.id) {
      case 'CMD_14_SCRAP_PLATING':
        good = m.A.some((s) => !s) && !P.hand.some((x) => C(x).type === 'armor');
        break;
      case 'CMD_15_FIELD_WELD':
        good = m.maxHull - m.hull >= 3;
        break;
      case 'CMD_18_PLATE_RECALIBRATION':
        good = true;
        break;
      case 'CMD_07_EMERGENCY_CAPACITOR':
        good = m.nrg <= m.maxNrg - 2 && m.nrg < 5;
        break;
      case 'CMD_24_CACHE_RECYCLE':
        good = true;
        break;
      case 'CMD_25_DEEP_PULSE': {
        const em = G[OPP(pid)].pri;
        good = em && ['A', 'W'].some((t) => em[t].some((s) => s && !s.up)) && !phantom(G, OPP(pid)) && G.rng() < 0.5;
        break;
      }
      case 'CMD_20_AUTOLOADER':
        good = true;
        break;
      case 'CMD_22_SCRAP_RECOVERY':
        good = P.hand.length < 4;
        break;
      case 'CMD_34_SUPPLY_PULL':
        good = P.hand.length < 5;
        break;
      default:
        good = CFX[c.id] && CFX[c.id].ai ? !!CFX[c.id].ai(G, pid) : G.rng() < 0.15;
    }
    if (good) {
      await issueCommand(G, pid, hi, null);
      return;
    }
  }
}
export async function aiRunProtocols(G, pid, PR) {
  const P = G[pid],
    m = P.pri,
    em = G[OPP(pid)].pri;
  if (!m) return;
  const srcs = [];
  P.hand.forEach((id, hi) => {
    if (C(id).type === 'protocol') srcs.push({ hi, id });
  });
  m.S.forEach((s, i) => {
    if (s && C(s.cid).type === 'protocol') srcs.push({ i, id: s.cid });
  });
  for (const x of srcs.reverse()) {
    if (!P.pri || P.pri !== m) return;
    const id = x.id,
      c = C(id);
    if (runRefuse(G, pid, id)) continue;
    if (m.nrg - c.runCost < Math.max(2, reserve(G, pid)) && c.runCost > 0) continue;
    let good = false;
    if (PFX[id].field) {
      good = !G.fields.length && G.rng() < 0.25 && x.hi != null;
      if (id === 'PROTO_36_SMOKE_GRID') good = false;
      if (id === 'PROTO_35_ION_STORM') good = good && m.stance === 'evasive';
      if (id === 'PROTO_37_GRAVITY_SURGE') good = good && m.W.some((w) => w && C(w.cid).fam === 'mel');
    } else if (PFX[id].run && PFX[id].run.ai) good = !!PFX[id].run.ai(G, pid);
    else
      switch (id) {
        case 'PROTO_07_EMERGENCY_CAP':
        case 'PROTO_50_THERMAL_EXHAUST':
          good = (em && em.hull <= 3) || (x.hi != null && m.nrg >= 8);
          break;
        case 'PROTO_30_MELTDOWN':
          good = em && em.hull <= 4 && (G.pts ? G.pts[pid] > 0 : G[pid].lost < G.K - 1) && mechsInHand(P).length + loadedBays(P).length > 0;
          break;
        case 'PROTO_28_NANITE_WELD':
          good = m.maxHull - m.hull >= 4;
          break;
        case 'PROTO_13_NANO_HARDEN':
        case 'PROTO_44_ARMOR_OVERDRIVE':
          good = x.hi != null;
          break;
        case 'PROTO_41_FLUX_DAMPENER':
          good = m.nrg <= m.maxNrg - 3 && m.nrg < 4;
          break;
        case 'PROTO_08_SURGE_SIPHON':
        case 'PROTO_52_SHIELD_OVERCHARGE':
          good = m.nrg < 2 && m.hull > 8;
          break;
        case 'PROTO_12_AUX_CORE_BYPASS':
          good = m.reboot;
          break;
        case 'PROTO_26_FORCED_OVERDRIVE':
          good = m.hull < m.maxHull * 0.5;
          break;
        case 'PROTO_29_LAST_STAND':
        case 'PROTO_53_DESPERATE_SALVO':
          good = x.hi != null;
          break;
        case 'PROTO_20_DEEP_RECON':
        case 'PROTO_43_SYSTEM_FEEDBACK':
          good = x.hi != null && em && !phantom(G, OPP(pid)) && em.A.some((s) => s && !s.up);
          break;
        case 'PROTO_47_ENERGY_SIPHON_BURST':
          good = true;
          break;
        case 'PROTO_09_PLASMA_BLOOM':
          good = em && plates(em).length >= 2 && m.nrg >= 4 && m.nrg <= 6;
          break;
        default:
          good = x.hi != null && !m.S.some((s) => !s) && G.rng() < 0.25;
      }
    if (good) {
      await runProtocol(G, pid, x.hi != null ? { hi: P.hand.indexOf(id) } : { i: x.i });
      if (!P.pri) return;
    }
  }
}
/* ---------- COMBAT ---------- */
export async function aiCombat(G, pid, PR) {
  const P = G[pid],
    m = P.pri,
    O = OPP(pid);
  if (!m || !G[O].pri) return;
  // Ultimate first — it does not consume the attack
  if (!canUlt(G, pid)) {
    const u = C(m.cid).ult;
    let use = true;
    if (u === 'Kinetic Overload' && m.lastDmg < 4) use = false;
    if (u === 'Energy Drain' && G[O].pri.nrg < 4) use = false;
    if (u === 'Hull Fortify' && m.maxHull - m.hull < 3) use = false;
    if (u === 'Full Salvo' && !liveW(m).some((i) => !m.O[i] && !stunned(m, 'W', i))) use = false;
    if (use) {
      await ultimate(G, pid);
      if (G.over || !P.pri || !G[O].pri) return;
    }
  }
  if (m.reboot) return;
  // COMBAT commands
  await aiCombatCommand(G, pid, PR);
  const opts = attackOptions(G, pid);
  if (opts.why) return;
  const cands = [];
  for (const w of opts.weapons) if (!w.why) cands.push({ kind: 'w', w: w.i, cost: w.cost });
  if (!opts.melee.why) cands.push({ kind: 'melee', cost: opts.melee.cost });
  if (opts.salvo && G.rng() < PR.skill) {
    const L = opts.weapons.filter((w) => !w.why && (C(w.cid).tier <= 2 || aura(P, 'esalvo')));
    for (let a = 0; a < L.length; a++)
      for (let b = a + 1; b < L.length; b++) {
        const [x, y] = pairOk(G, pid, L[a].i, L[b].i) ? [a, b] : [b, a];
        if (pairOk(G, pid, L[x].i, L[y].i)) cands.push({ kind: 'salvo', a: { w: L[x].i }, b: { w: L[y].i }, cost: L[a].cost + L[b].cost });
      }
  }
  const em = G[O].pri;
  const tg = aimable(em);
  let best = null,
    bv = -1e9;
  for (const c of cands) {
    const tgts = c.kind === 'salvo' ? [null] : tg.length ? tg : [null];
    for (const t of tgts) {
      const spec = c.kind === 'salvo' ? { kind: 'salvo', a: { ...c.a, tgt: t }, b: { ...c.b, tgt: t } } : { ...c, tgt: t };
      const r = await simAttack(G, pid, spec);
      if (!r) continue;
      let v = r.hull * 1.6 + r.plate * 0.6 + (r.kill ? 40 : 0) - r.self * 1.2 - (r.selfKill ? 60 : 0) - c.cost * (1.1 - PR.imp) * 0.6;
      if (t && !canSee(G, pid, O, getAbs(em, t))) v += G.rng() * 1.5;
      if (r.nrgLeft === 0 && PR.imp < 0.9) v -= 3 * (1 - PR.imp) * 3;
      v += (G.rng() - 0.5) * 14 * (1 - PR.skill);
      if (v > bv) {
        bv = v;
        best = { spec, r };
      }
    }
  }
  if (!best || (bv <= 0 && G.rng() > PR.imp)) return;
  const spec = best.spec;
  if (spec.kind === 'w') {
    const w = m.W[spec.w];
    if (w && w.dur === 1) {
      const killIfHit = best.r.hull * 2 >= em.hull;
      if (killIfHit || (G.rng() < 0.35 && m.hull > 6)) spec.gamble = true;
    }
    if (C(m.W[spec.w].cid).fx === 'coil') spec.extra = Math.max(0, Math.min(2, m.nrg - fireCost(G, pid, m, m.W[spec.w]) - 2));
  }
  await attack(G, pid, spec);
}
export async function aiCombatCommand(G, pid, PR) {
  const P = G[pid],
    m = P.pri,
    em = G[OPP(pid)].pri;
  if (P.cmdSpent || !em) return;
  const spare = mechsInHand(P).length - (loadedBays(P).length ? 0 : 1) - (m.cores.length < 2 && PR.id === 'ghost' ? 1 : 0);
  if (spare <= 0) return;
  for (let hi = 0; hi < P.hand.length; hi++) {
    const id = P.hand[hi];
    if (!isMech(id)) continue;
    const c = C(id).cmd;
    if (c.win !== 'COMBAT') continue;
    if (cmdRefuse(G, pid, c.id, null)) continue;
    let good = false;
    switch (c.id) {
      case 'CMD_12_EMP_PULSE':
        good = em.nrg >= 3;
        break;
      case 'CMD_03_LASER_GUIDANCE':
        good = em.tier === 1 && G.rng() < 0.4;
        break;
      case 'CMD_06_GEAR_BREAKER':
        good = !wCover(G, OPP(pid)) && em.W.some((w) => w && w.dur >= 2);
        break;
      case 'CMD_04_MELT_BLADE':
        good = m.W.some((w) => w && C(w.cid).fam === 'eng');
        break;
      case 'CMD_10_OVERSPEED':
        good = m.hull > 6 && m.nrg <= 4;
        break;
      case 'CMD_11_FREQUENCY_BALANCE':
        good = m.nrg <= 4;
        break;
      case 'CMD_01_KINETIC_PIERCE':
        good = plates(em).length > 0;
        break;
      case 'CMD_05_FRAGMENT_BURST':
        good = true;
        break;
      case 'CMD_02_EMERGENCY_SALVO':
        good = true;
        break;
      default:
        good = CFX[c.id] && CFX[c.id].ai ? !!CFX[c.id].ai(G, pid) : false;
    }
    if (good) {
      await issueCommand(G, pid, hi, null);
      return;
    }
  }
}
