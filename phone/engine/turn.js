import { addAura, aura, charging, drain, field, isMech, loadedBays, log, mechsInHand, mkMech, nm, noteReveal, phantom, shuffle, spare, STANCE_N, stanceMend, stunned, syncBays, takeAura, BAY_N, isLaunchBay, RULES } from './state.js';
import { trigger } from './protocols.js';
import { DROP_TURNS, breakPlate, checkOD, destroyPrimary, hullHit, lose } from './damage.js';
import { C, FAMN, OPP, STN, fitsChassis } from './cards.js';
import { chargeMech, deployPrimary, perkBarrier } from './board.js';
import { armEnd, armStandby, axOf, snipeBreak, stand } from './armor.js';
import { weaponValue } from './ai.js';

/* ---------- drawing & fatigue ---------- */
export async function drawCards(G, pid, n, src) {
  const P = G[pid];
  for (let k = 0; k < n; k++) {
    if (!P.deck.length) {
      await fatigue(G, pid);
      if (G.over) return;
      continue;
    }
    const id = P.deck.pop();
    if (P.hand.length >= 10) {
      P.grave.push(id);
      log(G, (pid === 'p' ? 'Hand full — ' : '') + nm(id) + ' purged (hand overflow).', pid);
      continue;
    }
    P.hand.push(id);
    await G.fx('draw', { pid, id, src });
  }
}
/* some Mechs do something the moment they take the field */
export async function arrive(G, pid) {
  const P = G[pid],
    m = P.pri;
  if (!m) return;
  if (m.perk === 'scoutdraw' && P.deck.length && P.hand.length < 9) {
    log(G, nm(m.cid) + ' arrives and draws a card.', pid, 'good');
    await drawCards(G, pid, 1, 'perk');
  }
  if (m.perk === 'crate') log(G, nm(m.cid) + ' arrives behind a 3-point barrier.', pid, 'good');
}
export async function fatigue(G, pid) {
  const P = G[pid];
  P.fatigue++;
  const ctx = { tick: P.fatigue * 3 };
  await trigger(G, pid, 'ON_FATIGUE_DRAW', ctx);
  if (ctx.cancel) {
    log(G, 'Core Fatigue tick absorbed.', pid);
    return;
  }
  log(G, 'Core Fatigue! ' + (P.pri ? ctx.tick + ' damage through all plating.' : 'Tally ' + P.fatigue + '.'), pid, 'bad');
  if (P.pri) {
    await hullHit(G, pid, ctx.tick, { src: 'fatigue' });
    if (P.pri) await checkOD(G, pid);
    if (P.pri && P.pri.hull <= 0) await destroyPrimary(G, pid, { src: 'fatigue' });
  }
}
/* ---------- setup ---------- */
export async function setup(G) {
  G.phase = 'TOSS';
  const call = await G.ctl.p.decide(G, 'p', 'toss', {});
  const flip = G.rng() < 0.5 ? 'CORE' : 'SHELL';
  G.first = call === flip ? 'p' : 'e';
  log(G, 'Toss: ' + flip + '. ' + (G.first === 'p' ? 'You go first.' : G.e.name + ' goes first.'));
  await G.fx('toss', { call, flip, first: G.first });
  for (const pid of ['p', 'e']) await drawCards(G, pid, 6, 'deal');
  G.phase = 'HAND';
  for (const pid of [G.first, OPP(G.first)]) {
    let guard = 0;
    while (!mechsInHand(G[pid]).length && guard++ < 30) {
      const ok = await G.ctl[pid].decide(G, pid, 'redraw', { hand: G[pid].hand.slice() });
      if (!ok && pid === 'p' && guard < 30) {
        /* must redraw: a mech-less hand cannot be confirmed */
      }
      log(G, (pid === 'p' ? 'You reveal' : G[pid].name + ' reveals') + ' a Mech-less hand: ' + G[pid].hand.map(nm).join(', ') + '. Redraw.', pid);
      const P = G[pid];
      P.deck.push(...P.hand);
      noteReveal(G, pid, P.hand);
      P.hand = [];
      shuffle(G, P.deck);
      for (let i = 0; i < 6 && P.deck.length; i++) P.hand.push(P.deck.pop());
      await G.fx('redraw', { pid });
    }
    if (pid === 'p') await G.ctl.p.decide(G, 'p', 'confirmHand', { hand: G.p.hand.slice() });
  }
  G.active = G.first;
}
/* ---------- the match loop ---------- */
export async function runMatch(G) {
  if (G._resume) {
    delete G._resume;
    await takeTurn(G, G.active, true);
    if (!G.over) G.active = OPP(G.active);
  } else {
    await setup(G);
  }
  while (!G.over) {
    await takeTurn(G, G.active);
    if (G.over) break;
    G.active = OPP(G.active);
  }
  await G.fx('over', G.over);
  return G.over;
}
export async function takeTurn(G, pid, resumed = false) {
  const P = G[pid];
  if (!resumed) {
    G.turn++;
    G.phase = 'DRAW';
    P.attacks = 0;
    P.cmdSpent = false;
    P.phaseFirst = true;
    log(G, '— Turn ' + G.turn + ': ' + (pid === 'p' ? 'your turn' : G[pid].name) + ' —', pid, 'turn');
    syncBays(G, 'p');
    syncBays(G, 'e');
    await G.fx('turn', { pid });
    // a fallen Mech is replaced first, then the card is drawn; when nothing can replace it yet, the draw may still bring a Mech
    if (!P.pri && P.lostAny && (loadedBays(P).length || P.hand.some(isMech))) {
      await replacement(G, pid);
      if (G.over) return;
    }
    // DRAW
    if (G.turn > 2) {
      await drawCards(G, pid, 1, 'turn');
      if (G.over) return;
    }
    if (!P.pri && P.lostAny) {
      await replacement(G, pid);
      if (G.over) return;
    }
    // STANDBY
    G.phase = 'STANDBY';
    await G.fx('phase', { pid, phase: 'STANDBY' });
    if (P.pri) {
      await standby(G, pid);
      if (G.over) return;
    }
  }
  // MAIN
  G.phase = 'MAIN';
  await G.fx('phase', { pid, phase: 'MAIN' });
  await G.ctl[pid].main(G, pid);
  if (G.over) return;
  // compulsory opening deployment (AI safety net; human UI enforces it before advancing)
  if (G.turn <= 2 && !P.pri && mechsInHand(P).length) {
    deployPrimary(G, pid, P.hand.indexOf(mechsInHand(P)[0]));
    await arrive(G, pid);
  }
  // COMBAT
  G.phase = 'COMBAT';
  await G.fx('phase', { pid, phase: 'COMBAT' });
  if (P.pri) await G.ctl[pid].combat(G, pid);
  if (G.over) return;
  // a shutdown for the next turn is ordered before this one ends. The person sets it with a button; the computer players are asked
  if (P.pri) {
    const why = orderWhy(G, pid),
      o = why ? false : await G.ctl[pid].decide(G, pid, 'shutdown', {});
    if (typeof o === 'boolean') P.pri.off = o ? 1 : 0;
    if (P.pri.off) {
      log(G, pid === 'p' ? 'You order a shutdown for your next turn.' : G[pid].name + ' orders a shutdown for its next turn.', pid, 'warn');
      await G.fx('order', { pid });
    }
  }
  // END
  G.phase = 'END';
  await endPhase(G, pid);
}
export async function replacement(G, pid) {
  if (G[pid].pri) return;
  await bringNext(G, pid);
  if (G[pid].pri && !G.over) await catchUp(G, pid);
}
/* CATCH-UP: a side that has lost more in fallen Mechs than the enemy gets help with the replacement: one piece of gear from its scrap and one card
   when an LV2 Mech fell, two of each when an LV3 did, nothing for an LV1. It leaves room in the hand for the turn's own card and never draws from an empty deck. */
export const CATCHUP = [0, 1, 2];
export const isBehind = (G, pid) => (G[pid].lostPts || 0) > (G[OPP(pid)].lostPts || 0);
export async function catchUp(G, pid) {
  const P = G[pid],
    n = CATCHUP[(P.lastLv || 1) - 1];
  if (!n || !isBehind(G, pid)) return;
  const gear = (id) => ['weapon', 'armor'].includes(C(id).type) && !C(id).pseudo,
    s = Math.min(n, P.grave.filter(gear).length, 9 - P.hand.length),
    k = Math.min(n, P.deck.length, 9 - P.hand.length - s);
  if (s + k <= 0) return;
  await G.fx('catchup', { pid, s, k });
  const got = [];
  for (let i = 0; i < s; i++) {
    let j = P.grave.length - 1;
    while (!gear(P.grave[j])) j--;
    const id = P.grave.splice(j, 1)[0];
    P.hand.push(id);
    got.push(id);
    await G.fx('fetch', { pid, id, src: 'scrap' });
  }
  const who = pid === 'p' ? 'You are' : P.name + ' is';
  if (s) log(G, 'Catch-up: ' + who + ' behind, so gear comes back from the scrap: ' + got.map(nm).join(', ') + '.', pid, 'good');
  if (k) log(G, 'Catch-up: ' + who + ' behind, extra cards drawn: ' + k + '.', pid, 'good');
  if (k) await drawCards(G, pid, k, 'catchup');
}
async function bringNext(G, pid) {
  const P = G[pid];
  if (G.pts && G.pts[pid] <= 0) {
    await lose(G, pid, 'points');
    return;
  }
  const L = loadedBays(P);
  if (L.length) {
    let bi = L[0];
    if (L.length > 1 || G.ctl[pid].prompted) {
      const c = await G.ctl[pid].decide(G, pid, 'launch', { bays: L });
      if (L.includes(c)) bi = c;
    }
    await launch(G, pid, bi);
    return;
  }
  const M = P.hand.map((id, i) => (isMech(id) ? i : -1)).filter((i) => i >= 0);
  if (M.length) {
    let mi = M[0];
    const ask = M.length > 1 || !!G.ctl[pid].prompted;
    if (ask) {
      const c = await G.ctl[pid].decide(G, pid, 'replaceHand', { indices: M });
      if (M.includes(c)) mi = c;
    }
    deployPrimary(G, pid, mi);
    perkBarrier(G, pid);
    log(G, (pid === 'p' ? 'Your ' : G[pid].name + "'s ") + nm(P.pri.cid) + (ask && G.ctl[pid].prompted ? ' deploys from hand.' : ' auto-deploys from hand.'), pid);
    await G.fx('deploy', { pid, auto: ask && G.ctl[pid].prompted ? 0 : 1 });
    await arrive(G, pid);
    return;
  }
  if (!P.deck.some(isMech)) {
    await lose(G, pid, 'out of Mechs');
    return;
  }
  if (Math.ceil(G.turn / 2) <= DROP_TURNS) await emergencyDrop(G, pid);
}
/* cards come off the deck one after another until a Mech does; the enemy sees them all, the others go back and the deck is reshuffled */
export async function emergencyDrop(G, pid) {
  const P = G[pid],
    shown = [];
  let id;
  do {
    id = P.deck.pop();
    shown.push(id);
  } while (!isMech(id));
  log(G, (pid === 'p' ? 'Emergency drop! You reveal: ' : G[pid].name + ' calls an emergency drop and reveals: ') + shown.map(nm).join(', ') + '.', pid, 'warn');
  await G.fx('drop', { pid, ids: shown.slice() });
  if (shown.length > 1) {
    P.deck.push(...shown.slice(0, -1));
    log(G, 'The other revealed cards go back into the deck, and it is shuffled.', pid);
  }
  shuffle(G, P.deck);
  noteReveal(G, pid, shown.slice(0, -1), 1);
  P.hand.push(id);
  deployPrimary(G, pid, P.hand.length - 1);
  if (P.pri && Math.ceil(G.turn / 2) > 5) {
    P.pri.nrg = Math.max(1, Math.floor(P.pri.maxNrg * 0.75));
    log(G, 'Late emergency drop: ' + nm(P.pri.cid) + ' enters at 75% energy (' + P.pri.nrg + '/' + P.pri.maxNrg + ').', pid, 'warn');
  }
  await G.fx('deploy', { pid, auto: 1, drop: 1 });
  await arrive(G, pid);
}
export async function launch(G, pid, bi) {
  const P = G[pid],
    b = P.hangar[bi];
  const cid = b.cid,
    bonus = b.bonus;
  b.cid = null;
  if (!G.pts) b.sealed = true;
  b.bonus = null;
  P.pri = mkMech(G, cid);
  P.pri.deployedTurn = G.turn;
  chargeMech(G, pid, cid);
  applyLegacy(G, pid); // after the points: a Mech that comes down short is at a lower level
  perkBarrier(G, pid);
  if (bonus) {
    P.pri.nrg += bonus.nrg;
    P.pri.bar = (P.pri.bar || 0) + bonus.bar;
    log(G, 'Telemetry link pays off: +' + bonus.nrg + ' NRG and a ' + bonus.bar + '-point barrier.', pid, 'good');
  }
  if (isLaunchBay(bi)) {
    P.pri.nrg += BAY_N.launchNrg;
    P.pri.bar = (P.pri.bar || 0) + BAY_N.launchBar;
    log(G, 'Launch Bay: +' + BAY_N.launchNrg + ' NRG and a ' + BAY_N.launchBar + '-point barrier.', pid, 'good');
  }
  log(
    G,
    (pid === 'p' ? 'Hangar bay ' + (bi + 1) + ' launches ' : G[pid].name + ' launches ') + nm(cid) + ' — fresh core, full hull and reactor.',
    pid,
    'good',
  );
  if (P.launchBonus) {
    P.launchBonus = false;
    const m = P.pri;
    if (m.O.length) m.O[0] = { cid: 'x_overlay3', up: true, integ: 3, max: 3 };
    const wi = P.hand.findIndex((id) => C(id).type === 'weapon' && fitsChassis(m, id));
    if (wi >= 0 && m.W.length) {
      const id = P.hand.splice(wi, 1)[0];
      m.W[
        m.W[0]
          ? Math.max(
              0,
              m.W.findIndex((x) => !x),
            )
          : 0
      ] = mkW(m, id, false);
      log(G, 'Scramble: ' + nm(id) + ' mounted free with a 3 HP launch shield.', pid);
    }
  }
  await G.fx('deploy', { pid, launch: bi });
  await arrive(G, pid);
}
export function mkW(m, id, up) {
  const c = C(id);
  let dur = c.dur;
  if (m.trait === 'Ballistic Magazine' && c.fam === 'bal') dur = Math.min(5, dur + 1);
  return { cid: id, up, dur, max: dur, ex: false };
}
/* ---------- STANDBY ---------- */
export async function standby(G, pid) {
  const P = G[pid],
    m = P.pri,
    O = OPP(pid);
  // 1. opponent's interrupt window
  await trigger(G, O, 'ON_OPPONENT_STANDBY', { target: pid });
  if (!P.pri || G.over) return;
  // 2. protocol energy tax
  if (P.tax) {
    const t = drain(m, P.tax);
    log(G, m.reboot ? 'The Mech is charging: the energy tax takes nothing.' : 'Energy tax: −' + t + ' NRG.', pid);
    P.tax = 0;
  }
  // 3. ledger & expansion upkeep
  m.lastDmg = m.ledger;
  m.ledger = 0;
  m.momentum = false;
  if (m.st.corr && m.st.corr.ticks > 0) {
    const d = m.st.corr.mag;
    m.st.corr.ticks--;
    if (m.st.corr.ticks <= 0) m.st.corr = null;
    log(G, 'Corrosion eats ' + d + ' hull.', pid, 'bad');
    await hullHit(G, pid, d, { src: 'corrosion' });
    if (m.hull <= 0) {
      await destroyPrimary(G, pid, { src: 'corrosion' });
      return;
    }
    await checkOD(G, pid);
  }
  if (m.perk === 'mender') {
    const s = m.A.filter((x) => x && x.integ > 0 && x.integ < x.max).sort((a, b) => a.integ - b.integ)[0];
    if (s) {
      s.integ++;
      log(G, nm(m.cid) + ' welds its weakest plate: +1 integrity.', pid, 'good');
    }
  }
  if (m.S.some((s, idx) => s && s.on && !stunned(m, 'S', idx) && C(s.cid).kind === 'PLATE_BATTERY') && m.A.some((x) => x && x.integ > 0)) {
    m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 1));
    const dmgd = m.A.filter((x) => x && x.integ > 0 && x.integ < x.max).sort((a, b) => a.integ - b.integ)[0];
    if (dmgd) dmgd.integ++;
  }
  if (m.S.some((s, idx) => s && s.on && !stunned(m, 'S', idx) && C(s.cid).kind === 'OVERCLOCK_BUS')) {
    const liveS = m.S.filter((s, idx) => s && s.on && !stunned(m, 'S', idx)).length;
    if (liveS >= 2) {
      m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 1));
      const opp = G[O].pri;
      if (opp && opp.hull > 1) opp.hull -= 1;
    }
  }
  if (m.trait === 'Nanite Synthesis' && m.hull < m.maxHull && m.A.some((s) => s && s.integ > 0)) {
    m.hull++;
    log(G, 'Nanite Synthesis: +1 hull.', pid, 'good');
  }
  await armStandby(G, pid);
  if (!P.pri || P.pri !== m || G.over) return;
  if (field(G, 'PROTO_38_SOLAR_FLARE')) {
    m.O.forEach((s, i) => {
      if (s) {
        s.integ--;
        if (s.integ <= 0) {
          m.O[i] = null;
        }
      }
    });
  }
  if (field(G, 'PROTO_39_CORROSION_MIST')) {
    let n = 0;
    m.O.forEach((s, i) => {
      if (s) {
        s.integ--;
        n++;
        if (s.integ <= 0) {
          if (!C(s.cid).pseudo) P.grave.push(s.cid);
          m.O[i] = null;
        }
      }
    });
    for (let i = 0; i < m.A.length; i++) {
      const s = m.A[i];
      if (s && s.integ > 0) {
        s.integ--;
        n++;
        if (s.integ <= 0) {
          await breakPlate(G, pid, { t: 'A', i }, null);
        }
      }
    }
    if (n) log(G, 'Corrosion Mist strips plating.', pid);
  }
  // 4. hangar repair crew
  P.hangar.forEach((b, i) => {
    if (b.cid && !b.sealed && !isLaunchBay(i) && C(b.cid).frame === 'tank' && b.ticks < 5 && m.hull < m.maxHull && !aura(P, 'hangarSupp')) {
      m.hull++;
      b.ticks++;
      log(G, 'Hangar repair crew: +1 hull (' + b.ticks + '/5).', pid, 'good');
    }
  });
  // 5. reactor
  await reactorStandby(G, pid);
  if (!P.pri) return;
  // 6. stealthed systems boot
  for (let i = 0; i < m.S.length; i++) {
    if (!P.pri || P.pri !== m || G.over) return;
    const s = m.S[i];
    if (!s || s.on || (s.set !== undefined && C(s.cid).type === 'protocol')) continue;
    const c = C(s.cid);
    if (c.type !== 'system' || c.kind === 'REACTION' || c.kind === 'DECOY') continue;
    if (s.played === G.turn || stunned(m, 'S', i)) continue;
    if (c.kind === 'ENERGY_SIPHON' && charging(G, O)) {
      log(G, nm(s.cid) + ' waits: the enemy Mech is charging.', pid);
      continue;
    }
    const busOn = m.S.some((q, j) => j !== i && q && q.on && !stunned(m, 'S', j) && C(q.cid).kind === 'OVERCLOCK_BUS');
    let cost = Math.max(0, c.cost + (s.extra || 0) + (aura(P, 'bootTax') ? 2 : 0) - (busOn ? 1 : 0));
    if (m.nrg < cost) {
      log(G, nm(s.cid) + ' stays dormant (needs ' + cost + ' NRG).', pid);
      continue;
    }
    m.nrg -= cost;
    s.up = true;
    await bootSystem(G, pid, i);
  }
  // 7. weapons un-exhaust; riders refresh
  if (!P.pri || P.pri !== m || G.over) return;
  m.W.forEach((w) => {
    if (w) w.ex = false;
  });
  P.precision = m.frame === 'recon';
  if (m.hitRun && m.stance !== 'evasive') m.hitRun = 0;
  // 8. stance prompt
  if (m.st.lock > 0) {
    log(G, 'Stance controls locked.', pid);
  } else {
    const r = await G.ctl[pid].decide(G, pid, 'stance', { cur: m.stance });
    let s = r && r.stance;
    if (s === 'evasive' && stand(m, 'siege')) {
      log(G, 'Siege Anchor Plating: Evasive stance is denied.', pid, 'bad');
      s = null;
    }
    if (s && STN[s] && P.pri) {
      m.stance = s;
      m.stRev = false;
      if (pid === 'p') log(G, 'Stance: ' + STN[s] + '.', pid);
    }
  }
  await G.fx('standby', { pid });
}
export function rebootDraw(G, pid) {
  const P = G[pid],
    m = P.pri;
  if (m.trait === 'Overclock Reactor') return Math.max(0, m.maxNrg - m.nrg);
  const frac = { assault: 0, tank: 0.5, recon: 1 }[m.frame];
  let floor = Math.ceil(m.maxNrg * frac - 1e-9);
  if (spare(m, 'eng')) floor += 1;
  let rch = m.rch;
  m.S.forEach((s, i) => {
    if (s && s.on && !stunned(m, 'S', i) && C(s.cid).kind === 'OVERCHARGE') rch += C(s.cid).amt;
  });
  let d = Math.max(rch, floor);
  const sg = takeAura(P, 'surge');
  if (sg) d += sg.v;
  if (field(G, 'PROTO_38_SOLAR_FLARE')) d += 2;
  if (m.stance === 'evasive') d = Math.max(1, d - STANCE_N.slow);
  return d;
}
export async function reactorStandby(G, pid) {
  const P = G[pid],
    m = P.pri;
  if (m.reboot) {
    if (m.st.heat > 0) {
      log(G, 'Heat Lock: the reactor cannot draw.', pid, 'bad');
      return;
    }
    if (aura(P, 'noRecharge')) {
      takeAura(P, 'noRecharge');
      log(G, 'Reactor recharge suppressed this standby.', pid, 'bad');
      return;
    }
    const d = rebootDraw(G, pid);
    m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + d));
    log(G, 'Reboot draw +' + d + ' NRG (' + m.nrg + '/' + m.maxNrg + ').', pid);
    if (m.nrg >= m.maxNrg) {
      await exitReboot(G, pid, 'full');
      return;
    }
    const hold = await G.ctl[pid].decide(G, pid, 'rebootHold', { nrg: m.nrg, max: m.maxNrg });
    if (!hold) await exitReboot(G, pid, 'resume');
    return;
  }
  // the surge feeds a running reactor too, not only one in Reboot
  if (m.nrg > 0 && m.nrg < m.maxNrg && field(G, 'PROTO_38_SOLAR_FLARE') && !RULES.legacyFields && !(m.st.heat > 0) && !aura(P, 'noRecharge')) {
    const d = Math.max(0, Math.min(2, m.maxNrg - m.nrg));
    m.nrg += d;
    log(G, 'Solar Surge: +' + d + ' NRG.', pid, 'good');
  }
  /* an ordered shutdown: nothing to charge if the reactor has filled up since, and under a Heat Lock the order waits */
  if (m.off && m.nrg >= m.maxNrg) {
    m.off = 0;
    log(G, 'The reactor is full again: the ordered shutdown lapses.', pid);
  }
  if (m.nrg <= 0 || m.off) {
    if (m.st.heat > 0) {
      log(G, m.off ? 'Heat-locked: the ordered shutdown waits.' : 'Reactor dry and Heat-locked: Reboot cannot start.', pid, 'bad');
      return;
    }
    const ordered = m.off;
    m.off = 0;
    await enterReboot(G, pid, ordered ? 'voluntary' : 'dry');
    if (!P.pri || !m.reboot) return;
    if (aura(P, 'noRecharge')) {
      takeAura(P, 'noRecharge');
      log(G, 'Reactor recharge suppressed.', pid, 'bad');
    } else {
      const d = rebootDraw(G, pid);
      m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + d));
      log(G, 'Reboot draw +' + d + ' NRG.', pid);
    }
    m.rebootFresh = false;
    m.stayOffline = G.turn;
    if (m.trait === 'Overclock Reactor') {
      /* full but stays offline this turn */
    }
    return;
  }
}
export async function enterReboot(G, pid, why) {
  const P = G[pid],
    m = P.pri;
  if (m.reboot) return;
  const ctx = { why };
  await trigger(G, pid, 'ON_ENTER_REBOOT', ctx);
  if (ctx.skip) return;
  m.reboot = true;
  log(
    G,
    (pid === 'p' ? 'Your reactor' : G[pid].name + "'s reactor") + ' goes offline — REBOOT' + (why === 'dry' ? ' (dry tank).' : ' (voluntary).'),
    pid,
    'warn',
  );
  await G.fx('reboot', { pid, on: 1 });
}
export async function exitReboot(G, pid, why) {
  const P = G[pid],
    m = P.pri;
  m.reboot = false;
  m.stayOffline = 0;
  if (m.perk === 'recloak') m.prime = 1;
  let purged = 0;
  m.O.forEach((s, i) => {
    if (s) {
      if (!C(s.cid).pseudo) P.grave.push(s.cid);
      m.O[i] = null;
      purged++;
    }
  });
  log(G, 'Reactor back online (' + m.nrg + '/' + m.maxNrg + ')' + (purged ? ', overlays purged.' : '.'), pid, 'good');
  await G.fx('reboot', { pid, on: 0 });
}
export function offline(m, G) {
  return m.reboot;
}
/* A shutdown is ordered during one's own turn and takes effect at the start of one's next turn: the Mech goes offline and charges at once, like a dry one.
   Both sides see the order. It stands on the Mech itself, so a replacement does not inherit it. null = it can be ordered */
export function orderWhy(G, pid) {
  const m = G[pid].pri;
  if (!m) return 'No Primary';
  if (G.active !== pid) return 'Not your turn';
  if (m.reboot) return 'Already offline';
  if (m.nrg <= 0) return 'The reactor is empty: it shuts down by itself';
  if (m.nrg >= m.maxNrg) return 'Reactor is full';
  return null;
}
export function orderShutdown(G, pid, on) {
  const why = orderWhy(G, pid);
  if (why) return { ok: false, why };
  G[pid].pri.off = on ? 1 : 0;
  return { ok: true };
}
/* ---------- systems boot ---------- */
export async function bootSystem(G, pid, i) {
  const P = G[pid],
    m = P.pri,
    s = m.S[i],
    c = C(s.cid),
    O = OPP(pid),
    E = G[O];
  s.on = true;
  s.up = true;
  const free = () => {
    P.grave.push(s.cid);
    m.S[i] = null;
  };
  const busOn = m.S.some((q, j) => j !== i && q && q.on && !stunned(m, 'S', j) && C(q.cid).kind === 'OVERCLOCK_BUS');
  if (busOn && E.pri && E.pri.hull > 0) await hullHit(G, O, 2, { pierce: 1, src: 'overclockbus' });
  let msg = c.name + ' boots';
  switch (c.kind) {
    case 'CORE_RECOVERY': {
      const g = Math.max(0, Math.min(2, m.maxNrg - m.nrg));
      m.nrg += g;
      msg += ': +' + g + ' NRG. Welded cores return to hand on fall.';
      break;
    }
    case 'WELD_SYNC':
      msg += ': future welds heal +3 hull and +2 NRG.';
      break;
    case 'PLATE_BATTERY':
      msg += ': standby +1 NRG and +1 plate repair while armored.';
      break;
    case 'OVERCLOCK_BUS':
      msg += ': draw 1, other boots -1 NRG and 2 pierce.';
      await drawCards(G, pid, 1, 'Sync Overclock Bus');
      break;
    case 'RADAR':
      msg += ' — enemy stealth is readable.';
      if (c.gain) {
        const g = Math.max(0, Math.min(c.gain, m.maxNrg - m.nrg));
        m.nrg += g;
        msg += ' +' + g + ' NRG.';
      }
      break;
    case 'DEEP_SCAN': {
      const n = revealAll(G, O, { hangar: false });
      msg += ': ' + n + ' enemy modules exposed.';
      if (c.gain) { const g = Math.max(0, Math.min(c.gain, m.maxNrg - m.nrg)); m.nrg += g; msg += ' +' + g + ' NRG.'; }
      if (c.draw) {
        msg += ' Draw ' + c.draw + '.';
        log(G, msg, pid);
        free();
        await G.fx('boot', { pid, i, cid: c.id });
        await drawCards(G, pid, c.draw, 'sys');
        return;
      }
      free();
      break;
    }
    case 'OVERCHARGE':
      msg += ': +' + c.amt + ' recharge while rebooting.';
      break;
    case 'CAPACITOR':
      m.maxNrg += c.amt;
      m.nrg += c.amt;
      msg += ': +' + c.amt + ' max NRG, banked.';
      break;
    case 'TARGETING':
      msg += ': +' + c.amt + ' damage on mounted weapons.';
      if (c.scrapGain && P.grave.length >= 3) {
        const g = Math.max(0, Math.min(c.scrapGain, m.maxNrg - m.nrg));
        m.nrg += g;
        msg += ' +' + g + ' NRG from scrap.';
      }
      break;
    case 'REPAIR': {
      const h = Math.min(c.amt, m.maxHull - m.hull);
      m.hull += h;
      msg += ': +' + h + ' hull.';
      if (c.cleanse) {
        m.heat = 0;
        m.cor = 0;
        msg += ' Heat Lock & Corrosion cleared.';
      }
      break;
    }
    case 'DRAW_CARDS':
      msg += ': draw ' + c.amt + '.';
      free();
      await drawCards(G, pid, c.amt, 'sys');
      if (c.fx === 'peek' && E.deck.length && pid === 'p') msg += ' Enemy deck top: ' + nm(E.deck[E.deck.length - 1]) + '.';
      break;
    case 'FIELD_SALVAGE': {
      const id = salvage(P, G);
      msg += id ? ': ' + nm(id) + ' back to hand.' : ': nothing to salvage.';
      if (c.gain) {
        const g = Math.max(0, Math.min(c.gain, m.maxNrg - m.nrg));
        m.nrg += g;
        msg += ' +' + g + ' NRG.';
      }
      free();
      break;
    }
    case 'ARMORY_TUTOR': {
      const L = [...new Set(P.deck.filter((id) => C(id).type === 'weapon'))];
      free();
      if (L.length) {
        let id = await G.ctl[pid].decide(G, pid, 'tutor', { list: L, name: c.name });
        if (!L.includes(id)) id = L.slice().sort((a, b) => weaponValue(C(b)) - weaponValue(C(a)))[0];
        P.deck.splice(P.deck.indexOf(id), 1);
        shuffle(G, P.deck);
        msg += ': ' + (pid === 'p' ? nm(id) : 'a Weapon') + ' requisitioned from the deck.';
        if (c.gain) {
          const g = Math.max(0, Math.min(c.gain, m.maxNrg - m.nrg));
          m.nrg += g;
          msg += ' +' + g + ' NRG.';
        }
        if (c.prime) {
          m.prime = 1;
          msg += ' Next attack +2 per hit.';
        }
        log(G, msg, pid);
        await G.fx('boot', { pid, i, cid: c.id });
        await toHand(G, pid, id, 'Requisitioned from deck');
        return;
      } else {
        msg += ': no Weapon left in the deck.';
        shuffle(G, P.deck);
      }
      break;
    }
    case 'ENERGY_SIPHON': {
      const em = E.pri;
      let d = 0;
      if (em) d = drain(em, c.drain);
      const g = Math.max(0, Math.min(c.gain, d, m.maxNrg - m.nrg));
      m.nrg += g;
      msg += ': drains ' + d + (c.gain ? ', banks ' + g : '') + '.';
      free();
      break;
    }
    case 'PURGE_HEAT_LOCK':
      m.st.heat = 0;
      m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + c.gain));
      msg += ': Heat Lock purged, +' + c.gain + ' NRG.';
      free();
      break;
    case 'RESTORE_DURABILITY':
      m.W.forEach((w) => {
        if (w && C(w.cid).fam === c.fam) w.dur = Math.min(w.max, w.dur + c.amt);
      });
      msg += ': ' + FAMN[c.fam].toLowerCase() + ' weapons reloaded.';
      free();
      break;
    case 'PLATE_PATCH': {
      let n = 0;
      ['A', 'O'].forEach((t) =>
        m[t].forEach((x) => {
          if (x && x.integ > 0 && x.integ < x.max) {
            const g = Math.min(c.amt, x.max - x.integ);
            x.integ += g;
            n += g;
          }
        }),
      );
      msg += ': ' + n + ' integrity patched.';
      free();
      break;
    }
    case 'SHIELD_OVERLAY': {
      const k = m.W.findIndex((w, j) => !w && !m.O[j]);
      if (k >= 0) {
        m.O[k] = { cid: 'x_overlay3', up: true, integ: c.amt, max: c.amt };
        msg += ': a ' + c.amt + '-point shield over empty hardpoint ' + (k + 1) + '.';
      } else {
        let best = null,
          bv = -1;
        m.A.forEach((x) => {
          if (x && x.integ > 0 && x.max - x.integ > bv) {
            bv = x.max - x.integ;
            best = x;
          }
        });
        if (best) {
          best.integ = Math.min(best.max, best.integ + c.amt);
          msg += ': no empty hardpoint, ' + nm(best.cid) + ' reinforced.';
        } else msg += ': nothing to shield.';
      }
      free();
      break;
    }
    case 'PURGE_ALL':
      m.st.heat = 0;
      m.st.stun = [];
      m.st.corr = null;
      m.st.cryo = 0;
      m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + (c.gain || 0)));
      msg += ': every status purged.';
      free();
      break;
    case 'BOOST_OVERDRIVE_THRESHOLD':
      msg += ': Overdrive line raised to 40%.';
      await checkOD(G, pid);
      break;
    case 'BUFF_MELEE_DAMAGE':
      msg += ': +' + c.amt + ' melee damage.';
      break;
    case 'PRE_CHARGE_HANGAR': {
      const g = Math.max(0, Math.min(c.amt, m.maxNrg - m.nrg));
      m.nrg += g;
      msg += ': +' + g + ' NRG.';
      free();
      break;
    }
    case 'FULL_STEALTH_RECLOAK':
      ['W', 'A', 'S'].forEach((t) =>
        m[t].forEach((x, j) => {
          if (x && !(t === 'S' && j === i)) x.up = false;
        }),
      );
      addAura(E, 'blind', 2);
      msg += ': every module re-cloaked, enemy radar dropped.';
      free();
      break;
  }
  log(G, msg, pid);
  await G.fx('boot', { pid, i, cid: c.id });
}
export function salvage(P, G) {
  for (let k = P.grave.length - 1; k >= 0; k--) {
    const c = C(P.grave[k]);
    if (c && (c.type === 'weapon' || c.type === 'armor') && !c.pseudo) {
      const id = P.grave.splice(k, 1)[0];
      if (P.hand.length < 10) {
        P.hand.push(id);
        if (G) G.fx('fetch', { pid: P.id, id, src: 'Recovered from scrap' });
      } else P.grave.push(id);
      return id;
    }
  }
  return null;
}
export async function toHand(G, pid, id, src) {
  const P = G[pid];
  if (P.hand.length >= 10) {
    P.grave.push(id);
    log(G, nm(id) + ' purged (hand overflow).', pid);
    return false;
  }
  P.hand.push(id);
  await G.fx('fetch', { pid, id, src });
  return true;
}
export function revealAll(G, owner, o) {
  const P = G[owner],
    m = P.pri;
  let n = 0;
  let snipe = [];
  if (m && !phantom(G, owner)) {
    snipe = m.A.map((s, i) => (s && s.integ > 0 && !s.up && axOf(s) === 'sniper' ? i : -1)).filter((i) => i >= 0);
    ['W', 'A', 'S', 'O'].forEach((t) =>
      m[t].forEach((s) => {
        if (s && !s.up) {
          s.up = true;
          n++;
        }
      }),
    );
  }
  snipe.forEach((i) => snipeBreak(G, owner, i));
  if (o && o.hangar)
    P.hangar.forEach((b) => {
      if (b.cid && !b.up) {
        b.up = true;
        n++;
      }
    });
  return n;
}
export function applyLegacy(G, pid) {
  const P = G[pid],
    m = P.pri,
    L = P.legacy;
  if (!L || !m) return;
  if (!fitsChassis(m, L.cid)) {
    log(G, 'Legacy plate ' + nm(L.cid) + ' is too heavy for ' + nm(m.cid) + ' — it waits for a bigger chassis.', pid);
    return;
  }
  const i = m.A.findIndex((s) => !s);
  if (i < 0) return;
  P.legacy = null;
  m.A[i] = { cid: L.cid, up: L.up, integ: L.integ, max: L.max };
  log(G, 'Legacy Protocol Armor transfers free onto ' + nm(m.cid) + '.', pid, 'good');
}
/* ---------- END ---------- */
export async function endPhase(G, pid) {
  const P = G[pid],
    m = P.pri;
  if (m) {
    const mend = m.stance === 'aegis' && !m.st.inv ? stanceMend(m) : 0;
    if (mend) {
      m.hull += mend;
      log(G, 'Aegis stance mends the hull: +' + mend + '.', pid, 'good');
    }
    // statuses of the active commander age
    if (m.st.heat > 0) m.st.heat--;
    m.st.stun = m.st.stun.filter((s) => --s.n > 0);
    if (m.st.cryo > 0 && m.st.cryoT !== G.turn) {
    }
    if (m.st.inv) m.st.inv = 0;
    if (m.st.lock > 0) m.st.lock--;
    m.untouchable = false;
    m.freeFire = m.freeFireNext ? 1 : 0;
    m.freeFireNext = 0;
    if (m.ovc) {
      const o = m.ovc;
      m.maxHull = Math.max(C(m.cid).hull, m.maxHull - o.hull);
      m.hull = Math.min(m.hull, m.maxHull);
      m.maxNrg -= o.nrg;
      m.nrg = Math.min(m.nrg, m.maxNrg);
      m.rch -= o.rch;
      m.ovc = null;
    }
  }
  const O = G[OPP(pid)];
  if (O.pri) O.pri.untouchable = false;
  await armEnd(G, pid);
  // auras of both commanders age
  for (const X of [G.p, G.e]) X.auras = X.auras.filter((a) => --a.left > 0);
  syncBays(G, 'p');
  syncBays(G, 'e');
  // fields age at every END
  G.fields = G.fields.filter((f) => {
    if (f.fresh) {
      f.fresh = 0;
      return true;
    }
    f.left--;
    if (f.left <= 0) {
      log(G, nm(f.id) + ' dissipates.');
      return false;
    }
    return true;
  });
  await G.fx('end', { pid });
}
