import { C, FAMN, OPP } from './cards.js';
import { STANCE_N, aura, field, log, stunned, takeAura } from './state.js';
import { aimable, armCostMod, scrapMagnets, stand, wCover } from './armor.js';
import { trigger } from './protocols.js';
import { checkOD, destroyPrimary, hullHit, resolveHits } from './damage.js';
import { cmdRefuse, issueCommand } from './commands.js';

/* ---------- costs ---------- */
export function fireCost(G, pid, m, w, o = {}) {
  const c = C(w.cid);
  let cost = c.cost;
  if (m.trait === 'Siege Engine' && c.fam === 'bal') cost = Math.max(1, cost - 1);
  if (m.stance === 'assault') cost += STANCE_N.cost;
  if (c.fam === 'eng' && field(G, 'PROTO_35_ION_STORM')) cost += 1;
  if (c.fam === 'bal' && field(G, 'PROTO_37_GRAVITY_SURGE')) cost += 1;
  if (m.hitRun && m.stance === 'evasive') cost = Math.max(1, cost - 1);
  if (aura(G[pid], 'freq') && cost > 1) cost = Math.max(1, cost - 2);
  if (m.st.cryo) cost += 1;
  if (aura(G[pid], 'cryoAll')) cost += 1;
  cost = armCostMod(G, pid, m, c, cost);
  if (aura(G[pid], 'wdisc')) cost = Math.max(0, cost - 1);
  if (o.extra) cost += o.extra;
  if (m.trait === 'Vanguard Momentum' && !m.momentum) cost = 0;
  if (aura(G[pid], 'overspeed')) cost = 0;
  if (m.freeFire || aura(G[pid], 'freeFire')) cost = 0;
  return cost;
}
export function meleeCost(G, pid, m) {
  let cost = 2;
  if (aura(G[pid], 'fistFree')) cost = 0;
  if (m.trait === 'Vanguard Momentum' && !m.momentum) cost = 0;
  return cost;
}
/* what the two shots of a dual salvo cost, the second counted after the first */
export function pairCosts(G, pid, a, b) {
  const P = G[pid],
    m = P.pri,
    keep = [m.hitRun, m.st.cryo, m.momentum, P.auras],
    x = fireCost(G, pid, m, m.W[a]);
  if (x > 0) m.hitRun = 0;
  m.st.cryo = 0;
  m.momentum = true;
  P.auras = P.auras.filter((q) => q.k !== 'overspeed');
  const y = fireCost(G, pid, m, m.W[b]);
  [m.hitRun, m.st.cryo, m.momentum, P.auras] = keep;
  return [x, y];
}
export function pairOk(G, pid, a, b) {
  const [x, y] = pairCosts(G, pid, a, b);
  return x + y <= G[pid].pri.nrg;
}
/* the least energy that any attack of this Mech takes, whatever its stance: with less in the reactor it cannot attack at all */
export function leastCost(G, pid) {
  const m = G[pid].pri,
    s = m.stance;
  m.stance = null;
  const c = m.W.reduce((n, w) => (w ? Math.min(n, fireCost(G, pid, m, w)) : n), meleeCost(G, pid, m));
  m.stance = s;
  return Math.max(1, c);
}
/* the same questions asked about the Mech's next turn: what is free or dearer only for now is left out */
export function nextTurn(G, pid, f) {
  const P = G[pid],
    m = P.pri,
    keep = [m.momentum, m.freeFire, P.auras];
  m.momentum = false;
  m.freeFire = m.freeFireNext;
  P.auras = P.auras.filter((a) => a.left > 2);
  const v = f();
  [m.momentum, m.freeFire, P.auras] = keep;
  return v;
}
/* ---------- attack legality ---------- */
export function canMelee(m, P) {
  return m.stance !== 'aegis' || m.frame === 'assault' || aura(P, 'aegisFist');
}
export function attackOptions(G, pid) {
  const P = G[pid],
    m = P.pri,
    E = G[OPP(pid)];
  const R = { why: null, weapons: [], melee: null, salvo: false };
  if (G.active !== pid || G.phase !== 'COMBAT') {
    R.why = 'Not your combat phase';
    return R;
  }
  if (!m) {
    R.why = 'No Primary';
    return R;
  }
  if (P.attacks > 0) {
    R.why = 'Attack already spent this turn';
    return R;
  }
  if (m.reboot) {
    R.why = 'Rebooting — weapons offline';
    return R;
  }
  if (m.nrg < 1) {
    R.why = 'Reactor empty';
    return R;
  }
  if (!E.pri) {
    R.why = 'No enemy Primary';
    return R;
  }
  m.W.forEach((w, i) => {
    if (!w) return;
    const c = C(w.cid);
    let why = null;
    if (w.ex) why = 'Already fired';
    else if (m.O[i]) why = 'Covered by overlay';
    else if (stunned(m, 'W', i)) why = 'Bay stunned';
    else if (c.fam === 'mel' && !canMelee(m, P)) why = 'No melee in Aegis';
    else if (aura(P, 'ban_' + c.fam)) why = FAMN[c.fam] + ' weapons disabled';
    const cost = fireCost(G, pid, m, w);
    if (!why && cost > m.nrg) why = 'Needs ' + cost + ' NRG';
    R.weapons.push({ i, cid: w.cid, why, cost, dmg: c.dmg, shots: c.shots, dur: w.dur, fam: c.fam, pierce: c.pierce });
  });
  R.melee = aura(P, 'ban_mel') ? { why: 'Melee disabled' } : canMelee(m, P) ? { cost: meleeCost(G, pid, m) } : { why: 'No melee in Aegis' };
  if (!R.melee.why && R.melee.cost > m.nrg) R.melee = { why: 'Needs ' + R.melee.cost + ' NRG', cost: R.melee.cost };
  const sv = R.weapons.filter((x) => !x.why && (C(x.cid).tier <= 2 || aura(P, 'esalvo')));
  R.salvo = sv.length >= 2 && (aura(P, 'esalvo') ? sv.filter((x) => C(x.cid).tier > 2).length <= 1 : true);
  /* two ready weapons, but not the energy for both */
  if (R.salvo && !sv.some((a) => sv.some((b) => a !== b && pairOk(G, pid, a.i, b.i)))) {
    R.salvo = false;
    R.salvoShort = true;
  }
  /* nothing stands in the way of an attack but energy */
  R.short = m.nrg < leastCost(G, pid);
  return R;
}
/* ---------- the attack ---------- */
export async function attack(G, pid, spec) {
  const P = G[pid],
    O = OPP(pid);
  const opts = attackOptions(G, pid);
  if (opts.why) return { ok: false, why: opts.why };
  const decls = [];
  if (spec.kind === 'salvo') {
    if (!opts.salvo) return { ok: false, why: opts.salvoShort ? 'Not enough NRG for both shots' : 'Linked Dual Salvo not available' };
    decls.push({ kind: 'w', w: spec.a.w, tgt: spec.a.tgt }, { kind: 'w', w: spec.b.w, tgt: spec.b.tgt, second: 1 });
  } else decls.push(spec);
  for (const d of decls) {
    if (d.kind === 'w') {
      const o = opts.weapons.find((x) => x.i === d.w);
      if (!o || o.why) return { ok: false, why: o ? o.why : 'No weapon' };
      if (d.extra) d.extra = Math.max(0, Math.min(d.extra, G[pid].pri.nrg - o.cost));
    } else if (d.kind === 'melee' && opts.melee.why) return { ok: false, why: opts.melee.why };
  }
  if (spec.kind === 'salvo' && !pairOk(G, pid, spec.a.w, spec.b.w)) return { ok: false, why: 'Not enough NRG for both shots' };
  await G.fx('volley', { on: 1 });
  P.attacks++;
  P.stats.shots++;
  for (const d of decls) {
    if (G.over || !P.pri || !G[O].pri) break;
    await resolveDecl(G, pid, d, { salvo: spec.kind === 'salvo' });
  }
  if (spec.kind === 'salvo') takeAura(G[O], 'respAura');
  P.phaseFirst = false;
  await G.fx('volley', { on: 0 });
  return { ok: true };
}
export function defaultTarget(G, def) {
  const m = G[def].pri;
  const L = aimable(m);
  return L.length ? L[0] : null;
}
export function validTarget(m, tg) {
  const L = aimable(m);
  if (!tg) return L.length === 0;
  return L.some((q) => q.t === tg.t && q.i === tg.i);
}
export async function resolveDecl(G, pid, d, o) {
  const P = G[pid],
    O = OPP(pid),
    E = G[O],
    am = P.pri,
    dm = E.pri;
  let wslot = null,
    wc;
  if (d.kind === 'w') {
    wslot = am.W[d.w];
    if (!wslot) {
      log(G, 'The second barrel is gone — that pull is lost.', pid);
      return;
    }
    wc = C(wslot.cid);
  } else wc = C('x_fist');
  const ctx = {
    att: pid,
    def: O,
    kind: d.kind,
    wi: d.w,
    wslot,
    wc,
    fam: wc.fam,
    pierce: !!wc.pierce,
    shots: wc.shots,
    tgt: d.tgt,
    void: false,
    armed: [],
    barrier: 0,
    brace: 0,
    plateBonus: 0,
    hullDmg: 0,
    plateDmg: 0,
    broke: false,
    instances: [],
    gamble: null,
    extra: d.extra || 0,
    first: o && !d.second,
    smoke: false,
    kp: 0,
    second: !!d.second,
  };
  // aim: must name a live absorber while one exists (PIERCE has nothing to aim at)
  if (!ctx.pierce) {
    const L = aimable(dm);
    if (L.length) {
      if (!validTarget(dm, ctx.tgt)) ctx.tgt = L[0];
    } else ctx.tgt = null;
  } else ctx.tgt = null;
  // the reactor lost energy between the two shots of a salvo: the second one stays in the barrel
  if (d.second && fireCost(G, pid, am, wslot, { extra: ctx.extra }) > am.nrg) {
    log(G, 'Not enough energy left for the second shot: ' + wc.name + ' holds its fire.', pid, 'bad');
    return;
  }
  // declaration — the shot is committed
  let cost;
  if (d.kind === 'w') {
    wslot.up = true;
    cost = fireCost(G, pid, am, wslot, { extra: ctx.extra });
    if (d.gamble && wslot.dur === 1) {
      const at = Math.floor(G.rng() * 6),
        hit = at < 3;
      ctx.gamble = hit ? 'hit' : 'miss';
      ctx.gambleRadar = { at, hit };
    }
    if (!stand(am, 'sponson')) wslot.dur--;
    wslot.ex = true;
    if (am.hitRun && cost > 0) am.hitRun = 0;
    am.st.cryo = 0;
  } else cost = meleeCost(G, pid, am);
  if (am.trait === 'Vanguard Momentum' && !am.momentum) am.momentum = true;
  takeAura(P, 'overspeed') && (ctx.overspeed = 1);
  am.nrg -= cost;
  ctx.cost = cost;
  log(
    G,
    (pid === 'p' ? 'You fire ' : G[pid].name + ' fires ') +
      wc.name +
      (ctx.second ? ' (salvo, 2nd)' : '') +
      ' — ' +
      wc.shots +
      '×' +
      FAMN[wc.fam] +
      (ctx.pierce ? ' PIERCE' : '') +
      (cost ? ', −' + cost + ' NRG' : ', free') +
      (ctx.gamble ? ' · OVERCHARGE GAMBLE' : '') +
      '.',
    pid,
  );
  if (ctx.overspeed) {
    const h = Math.min(2, am.hull - 1);
    if (h > 0) {
      am.hull -= h;
      log(G, 'Generator Overspeed recoil: −' + h + ' hull.', pid);
    }
  }
  if (am.prime) {
    am.prime = 0;
    ctx.prime = 1;
  }
  await G.fx('declare', ctx);
  // defender's armed protocols (attack declared + pre-authorised breach/lethal)
  await trigger(G, O, 'ON_ATTACK_DECLARED', ctx);
  if (G.over || !G[O].pri || !P.pri) return;
  if (!ctx.void && !ctx.noResp) await responseWindow(G, O, ctx);
  if (G.over) return;
  if (!ctx.void) await resolveHits(G, ctx);
  else {
    await G.fx('void', ctx);
  }
  // shatter at 0 durability
  if (wslot && wslot.dur <= 0 && P.pri && P.pri.W[d.w] === wslot) {
    P.pri.W[d.w] = null;
    P.grave.push(wslot.cid);
    log(G, wc.name + ' shatters — out of rounds.', pid);
    await G.fx('shatter', { pid, i: d.w });
    scrapMagnets(G);
    await trigger(G, O, 'ON_WEAPON_SHATTERED', { owner: pid, enemy: 1 });
    await trigger(G, pid, 'ON_WEAPON_SHATTERED', { owner: pid, enemy: 0 });
  }
  await afterAttack(G, pid);
}
export async function afterAttack(G, pid) {
  const O = OPP(pid);
  for (const x of [O, pid]) {
    const m = G[x].pri;
    if (m && m.hull <= 0) await destroyPrimary(G, x, { src: 'attack' });
    if (G.over) return;
  }
  for (const x of [O, pid]) if (G[x].pri) await checkOD(G, x);
}
/* response window: commands first, then one reaction module */
export function responseOptions(G, def, ctx) {
  const P = G[def],
    m = P.pri,
    R = { cmds: [], mods: [] };
  if (!m) return R;
  if (!P.cmdSpent) {
    P.hand.forEach((id, hi) => {
      const c = C(id);
      if (c.type !== 'mech' || c.cmd.win !== 'RESPONSE') return;
      const why = cmdRefuse(G, def, c.cmd.id, ctx);
      R.cmds.push({ hi, cmd: c.cmd, why });
    });
  }
  const fit = (k) => {
    if (k === 'CHAFF_EJECTION') return ctx.fam === 'mel' ? 'Refused against melee' : null;
    if (k === 'MAGNETIC_FLUX_INVERTER') return ctx.fam !== 'eng' ? 'Answers Energy only' : null;
    if (k === 'REACTIVE_CHAFF_SCREEN') return ctx.fam !== 'bal' ? 'Answers Ballistic only' : null;
    if (k === 'KINETIC_DISCHARGE_ARC') return ctx.fam !== 'mel' ? 'Answers Melee only' : null;
    return null;
  };
  m.S.forEach((s, i) => {
    if (!s) return;
    const c = C(s.cid);
    if (c.type !== 'system' || c.kind !== 'REACTION') return;
    let why = fit(c.react);
    if (!why && stunned(m, 'S', i)) why = 'Bay stunned';
    const cost = s.on ? 0 : Math.max(0, c.cost - 1);
    if (!why && cost > m.nrg) why = 'Needs ' + cost + ' NRG';
    R.mods.push({ src: 'bay', i, cid: s.cid, cost, why });
  });
  P.hand.forEach((id, hi) => {
    const c = C(id);
    if (c.type !== 'system' || c.kind !== 'REACTION') return;
    let why = fit(c.react);
    if (!why && c.cost > m.nrg) why = 'Needs ' + c.cost + ' NRG';
    R.mods.push({ src: 'hand', hi, cid: id, cost: c.cost, why });
  });
  return R;
}
export async function responseWindow(G, def, ctx) {
  const P = G[def];
  let usedCmd = false;
  for (let guard = 0; guard < 4; guard++) {
    const R = responseOptions(G, def, ctx);
    const playable = [...(usedCmd ? [] : R.cmds.filter((x) => !x.why)), ...R.mods.filter((x) => !x.why)];
    if (!playable.length) return;
    const ch = await G.ctl[def].decide(G, def, 'response', { ctx, opts: R, usedCmd });
    if (!ch || ch.pass) return;
    if (ch.cmd != null && !usedCmd) {
      const x = R.cmds.find((c) => c.hi === ch.cmd && !c.why);
      if (x) {
        await issueCommand(G, def, x.hi, ctx);
        usedCmd = true;
        P.stats.resp++;
        if (ctx.void) return;
        continue;
      }
    }
    if (ch.mod) {
      const x = R.mods.find((mm) => mm.src === ch.mod.src && (mm.src === 'bay' ? mm.i === ch.mod.i : mm.hi === ch.mod.hi) && !mm.why);
      if (x) {
        await playReaction(G, def, x, ctx);
        P.stats.resp++;
        return;
      }
    }
    return;
  }
}
export async function playReaction(G, def, x, ctx) {
  const P = G[def],
    m = P.pri,
    c = C(x.cid);
  m.nrg -= x.cost;
  if (x.src === 'bay') {
    P.grave.push(m.S[x.i].cid);
    m.S[x.i] = null;
  } else {
    P.hand.splice(x.hi, 1);
    P.grave.push(x.cid);
  }
  log(G, (def === 'p' ? 'You answer with ' : G[def].name + ' answers with ') + c.name + '.', def, 'good');
  const A = G[ctx.att],
    am = A.pri;
  switch (c.react) {
    case 'CHAFF_EJECTION':
      ctx.void = true;
      ctx.voidWhy = 'Chaff';
      if (c.reveal && am) {
        const hid = am.A.find((x) => x && x.fd) || am.S.find((x) => x && x.fd) || am.W.find((x) => x && x.fd);
        if (hid) hid.fd = false;
      }
      break;
    case 'EMERGENCY_BARRIER':
      ctx.barrier += c.barrier || 5;
      break;
    case 'COUNTER_BATTERY':
      ctx.counterBattery = c.dmg || 4;
      if (c.gain) {
        const g = Math.max(0, Math.min(c.gain, m.maxNrg - m.nrg));
        if (g > 0) m.nrg += g;
      }
      break;
    case 'MAGNETIC_FLUX_INVERTER': {
      ctx.void = true;
      ctx.voidWhy = 'Flux Inverter';
      const carried = ctx.wc.dmg * ctx.shots;
      const g = Math.max(0, Math.min(Math.ceil(carried / 2), m.maxNrg - m.nrg));
      m.nrg += g;
      log(G, 'The beam is bled into the reactor: +' + g + ' NRG.', def);
      break;
    }
    case 'REACTIVE_CHAFF_SCREEN': {
      ctx.void = true;
      ctx.voidWhy = 'Chaff Screen';
      if (ctx.wslot && am && am.W[ctx.wi] === ctx.wslot && !wCover(G, ctx.att)) {
        ctx.wslot.dur = 0;
        log(G, 'The barrel that threw it is finished on the spot.', ctx.att, 'bad');
      }
      break;
    }
    case 'KINETIC_DISCHARGE_ARC': {
      ctx.void = true;
      ctx.voidWhy = 'Discharge Arc';
      if (am) {
        await hullHit(G, ctx.att, 3, { pierce: 1, src: 'arc' });
        if (!stand(am, 'gyro')) am.st.lock = 2;
        log(
          G,
          '3 PIERCE back' +
            (stand(am, 'gyro') ? ' (their gyro-stabilizer keeps the stance controls alive).' : ', and their stance controls are dead for 2 turns.'),
          ctx.att,
          'bad',
        );
      }
      break;
    }
  }
  await G.fx('reaction', { def, cid: c.id, ctx });
}
