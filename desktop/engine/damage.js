import {
  CHARGING,
  addAura,
  aura,
  charging,
  dmgBonusMounted,
  drain,
  field,
  getAbs,
  hangarAura,
  syncBays,
  isMech,
  liveW,
  loadedBays,
  log,
  mechsInHand,
  meleeAmp,
  nm,
  noteStance,
  odLine,
  plates,
  safeBase,
  soundHull,
  spare,
  stanceGuard,
  stanceOpen,
  STANCE_N,
  stunned,
  takeAura,
} from './state.js';
import { C, OPP } from './cards.js';
import { mechLv, mechPts } from './board.js';
import { aimable, armBreak, armHit, armPost, axOf, breachShock, covered, ecmUp, scrapMagnets, stand, stunPush, wCover } from './armor.js';
import { trigger } from './protocols.js';
import { drawCards, revealAll } from './turn.js';
import { afterAttack } from './attack.js';

/* ---------- damage resolution ---------- */
export function instBase(G, ctx) {
  const A = G[ctx.att],
    am = A.pri,
    dm = G[ctx.def].pri,
    c = ctx.wc;
  let d = c.dmg;
  const tierB = [0, 1, 2, 3][am.tier];
  if (ctx.kind === 'w') d += dmgBonusMounted(am);
  if (ctx.kind === 'melee') {
    d += am.frame === 'tank' ? 2 : 0;
    if (aura(A, 'fistFree')) d += 2;
  }
  if (am.stance === 'assault' && !am.st.inv) {
    d += tierB + (soundHull(am) ? STANCE_N.fit : 0);
    if (am.frame === 'tank' && ctx.fam !== 'eng') d += 1;
  }
  if (am.stance === 'aegis' && d > 1) d = Math.max(1, d - STANCE_N.weak);
  if (ctx.fam === 'mel') {
    d += meleeAmp(am);
    if (field(G, 'PROTO_37_GRAVITY_SURGE')) d += 2;
  }
  if (aura(A, 'multi') && ctx.shots > 1) d += aura(A, 'multi').v;
  if (c.fx === 'hunter' && dm.hull <= dm.maxHull / 2) d += c.fxv || 0;
  if (c.fx === 'duel' && am.stance === 'evasive') d += c.fxv || 0;
  if (c.fx === 'brute' && am.frame === 'tank') d += c.fxv || 0;
  {
    const du = aura(A, 'dmgUp');
    if (du) d += du.v || 0;
  }
  if (aura(A, 'vac') && ctx.kind === 'w') d += 1;
  if (am.perk === 'exposed' && !plates(dm).length) d += 1;
  if (am.perk === 'vigil' && am.stance === 'aegis') d += 1;
  if (am.prime || ctx.prime) d += 2;
  if (am.perk === 'edge' && ctx.fam === 'mel') d += 1;
  if (c.fx === 'exec' && dm.od) d *= 2;
  if (c.fx === 'coil') d += ctx.extra || 0;
  if (c.fx === 'plate_scale') d += plates(am).length * 3;
  if (c.fx === 'sys_scale') d += am.S.filter((s, i) => s && s.on && !stunned(am, 'S', i)).length * 3;
  if (ctx.gamble === 'hit') d *= 2;
  return Math.max(0, d);
}
/* how many of the six radar sectors around this Mech are safe; cards add or take single sectors, and one is always open to the attack */
export function safeSectors(G, att, def, tgt, half, stance = G[def].pri.stance) {
  const dm = G[def].pri,
    ts = tgt && getAbs(dm, tgt);
  let n = stance === 'evasive' && !dm.st.inv ? safeBase(dm) : 0;
  if (n && field(G, 'PROTO_35_ION_STORM')) n++;
  if (n && dm.frame === 'recon' && ['W', 'A', 'S'].some((t) => dm[t].some((s) => s && !s.up))) n++;
  if (n && dm.perk === 'mirage') n++;
  if (n && ts && axOf(ts) === 'dazzler') n++;
  if (stand(dm, 'eclipseshell')) n++;
  if (aura(G[def], 'mirage')) n += 2;
  if (half) n = Math.max(n, 3);
  return Math.max(0, Math.min(5, n - hangarAura(G, att, 'recon')));
}
export async function resolveHits(G, ctx) {
  const A = G[ctx.att],
    D = G[ctx.def],
    am = A.pri,
    dm = D.pri,
    att = ctx.att,
    def = ctx.def;
  // overcharge gamble radar + misfire
  if (ctx.gamble && !ctx.gambleForced && !G.still) {
    ctx.gambleRadar ||= { at: ctx.gamble === 'hit' ? 0 : 3, hit: ctx.gamble === 'hit' };
    await G.fx('gamble', ctx);
  }
  if (ctx.gamble === 'miss') {
    log(G, 'MISFIRE! 2 kinetic into ' + (att === 'p' ? 'your own' : 'their own') + ' hull.', att, 'bad');
    await G.fx('misfire', ctx);
    await hullHit(G, att, 2, { pierce: 1, src: 'misfire' });
    return;
  }
  if (ctx.gamble === 'hit') log(G, 'Overcharge Gamble: HIT — damage doubled!', att, 'good');
  // wards that cancel melee
  if (ctx.fam === 'mel' && (aura(D, 'meleeWard') || dm.O.some((s) => s && C(s.cid).ward))) {
    log(G, 'Plasma ward turns the blade away.', def, 'good');
    await G.fx('void', ctx);
    return;
  }
  if (dm.stance && !dm.stRev) noteStance(G, ctx.def, dm.stance);
  if (dm.stance) dm.stRev = true;
  // evasion: the targeting radar stops on one of six sectors, once for the whole attack; the safe ones deflect it
  const hasMirage = !!aura(D, 'mirage');
  if (dm.stance === 'evasive' || ctx.ghost50 || stand(dm, 'eclipseshell') || hasMirage) {
    const sure = aura(A, 'guide') || aura(A, 'tlock') || (A.precision && am.stance === 'assault' && !ctx.second && A.phaseFirst),
      n = sure ? 0 : safeSectors(G, att, def, ctx.tgt, ctx.ghost50);
    if (hasMirage && !G.still) takeAura(D, 'mirage');
    if (n > 0) {
      const at = G.still ? 5 : Math.floor(G.rng() * 6), // a forecast shows the hit, never the draw
        away = at < n;
      ctx.radar = { n, at, away };
      await G.fx('radar', ctx);
      log(G, 'Targeting radar: ' + n + ' safe of 6 around ' + (def === 'p' ? 'your Mech' : 'the enemy Mech') + (away ? '. It stops on a safe one: the attack is deflected.' : '. It stops outside them: the attack hits.'), def, away ? 'good' : '');
      if (away) {
        ctx.void = true;
        ctx.voidWhy = 'Evaded';
        if (dm.frame === 'assault' && dm.stance === 'evasive') dm.hitRun = 1;
        await G.fx('dodge', ctx);
        return;
      }
    }
  }
  if (A.precision && am.stance === 'assault' && !ctx.second) A.precision = false;
  const shots = Math.max(1, ctx.shots - (ctx.shotCut || 0));
  let base = instBase(G, ctx);
  // the pools (one per attack)
  const tierB = [0, 1, 2, 3][dm.tier];
  /* Aegis takes its number once from the whole attack and lets 1 of each shot through; the other shelters are a pool of their own */
  let aegis = stanceGuard(dm);
  const shelter = (x) => Math.min(aegis, Math.max(0, x - 1)),
    opening = stanceOpen(dm);
  let brace = (ctx.aegisPlus || 0) + (ctx.reduce || 0) + (spare(dm, 'bal') ? 1 : 0);
  {
    const gd = aura(D, 'guard');
    if (gd) brace += gd.v || 0;
    const go = aura(D, 'guardOnce');
    if (go) {
      brace += go.v || 0;
      takeAura(D, 'guardOnce');
    }
  }
  let tgt = ctx.tgt;
  const plateSlot = () => (tgt ? getAbs(dm, tgt) : null);
  let mbar = dm.bar || 0;
  if (ctx.fam === 'mel' && am && am.stance === 'assault') {
    const pr = stand(am, 'prow');
    if (pr) {
      ctx.prow = pr.s.integ;
      ctx.prowI = pr.i;
    }
  }
  let barrier = ctx.barrier,
    kp = aura(A, 'kpierce') ? (takeAura(A, 'kpierce'), 4) : 0;
  let crewBonus = A.phaseFirst && !ctx.second && hangarAura(G, att, 'assault') ? hangarAura(G, att, 'assault') : 0;
  let decoyFirst = !!ctx.holo,
    reflected = 0,
    shockBack = 0,
    toPlateTotal = 0,
    hullHits = 0,
    stunsLanded = 0;
  await G.fx('resolve', ctx);
  for (let k = 0; k < shots; k++) {
    if (!D.pri || dm.hull <= 0 || ctx.stopVol) break;
    let d = base + (k === 0 ? opening + crewBonus + (ctx.prow || 0) : 0) - (ctx.pdCut || 0);
    if (d < 0) d = 0;
    if (ctx.pierce && d > 0 && stand(dm, 'plasma')) {
      log(G, 'Transient Plasma Screen: PIERCE has nothing to bite on.', def, 'good');
      d = 0;
    }
    const inst = { k, raw: d, decoy: 0, plate: 0, hull: 0, broke: false };
    ctx.instances.push(inst);
    // 1. decoy
    if (decoyFirst) {
      decoyFirst = false;
      inst.decoy = 1;
      log(G, 'Holographic decoy eats shot ' + (k + 1) + '.', def);
      await G.fx('inst', { ctx, inst });
      continue;
    }
    const di = dm.S.findIndex((s, i) => s && C(s.cid).kind === 'DECOY' && s.charges > 0 && !stunned(dm, 'S', i));
    if (di >= 0) {
      const s = dm.S[di];
      const dc = C(s.cid);
      const soak = dc.soak || DECOY_SOAK;
      s.charges--;
      s.up = true;
      const all = d <= soak;
      log(G, nm(s.cid) + ' soaks ' + (all ? 'shot ' + (k + 1) : soak + ' of shot ' + (k + 1) + "'s damage") + '.', def);
      if (dc.gain) {
        const g = Math.max(0, Math.min(dc.gain, dm.maxNrg - dm.nrg));
        if (g > 0) dm.nrg += g;
      }
      if (s.charges <= 0) {
        D.grave.push(s.cid);
        dm.S[di] = null;
      }
      if (all) {
        inst.decoy = 1;
        await G.fx('inst', { ctx, inst });
        continue;
      }
      inst.soak = soak;
      d -= soak;
    }
    // IFF spoof: half of a ballistic instance goes to the attacker's reserve
    if (ctx.iff) {
      const half = Math.floor(d / 2);
      const b = A.hangar.find((x) => x.cid && !x.sealed);
      if (b && half > 0) {
        b.dmg += half;
        d -= half;
        if (b.dmg >= C(b.cid).hull) {
          A.grave.push(b.cid);
          b.cid = null;
          b.sealed = true;
          syncBays(G, att);
          log(G, "IFF spoof wrecks a reserve in the attacker's hangar!", att, 'bad');
        }
      }
    }
    // barrier pool
    if (barrier > 0) {
      const a = Math.min(d, barrier);
      d -= a;
      barrier -= a;
      inst.barrier = a;
    }
    if (mbar > 0 && d > 0) {
      const a = Math.min(d, mbar);
      d -= a;
      mbar -= a;
      inst.barrier = (inst.barrier || 0) + a;
    }
    // kinetic piercing charge: first 4 points straight to hull
    let piercePts = 0;
    if (kp > 0 && d > 0) {
      piercePts = Math.min(kp, d);
      kp -= piercePts;
      d -= piercePts;
    }
    // 2. the named absorber
    let toHull = piercePts;
    let s = plateSlot();
    if (s && s.integ > 0 && !ctx.pierce && d > 0) {
      const own = shelter(d),
        b2 = Math.min(d, brace + own);
      aegis -= own;
      brace -= Math.max(0, b2 - own);
      d -= b2;
      inst.braced = b2;
      const xd = { def, att, dm, am, A: A, D: D };
      const h = { d, raw: d, breakNow: 0, noSpill: 0, keepDown: 0 };
      if (s.dec > 0 && h.d > 0) {
        const a = Math.min(h.d, s.dec);
        s.dec -= a;
        h.d -= a;
        h.raw = h.d;
        log(G, 'Holo decoy layer soaks ' + a + '.', def, 'good');
      }
      if (ctx.harden) h.d = Math.max(0, h.d - ctx.harden);
      await armHit(G, ctx, s, tgt, h, xd);
      d = h.d;
      let ab = Math.min(d, s.integ);
      if (ab > 0 && ab >= s.integ && axOf(s) === 'pulse' && dm.nrg >= 2) {
        dm.nrg--;
        ab = s.integ - 1;
        d = ab;
        log(G, 'Pulse-Core Shielding burns 1 NRG: the plate refuses to break.', def, 'good');
      }
      const wasUp = s.up;
      s.integ -= ab;
      s.up = h.keepDown ? wasUp : true;
      inst.plate = ab;
      if (ab > 0 && tgt) ctx.lastPlate = tgt;
      toPlateTotal += ab;
      ctx.plateDmg += ab;
      if (ctx.shock) shockBack += ab;
      const gone = s.integ <= 0 || h.breakNow;
      await armPost(G, ctx, s, tgt, { ...h }, { ...xd, ab, broke: gone });
      if (gone) {
        let spill = h.noSpill ? 0 : Math.max(0, d - ab);
        if (!h.noSpill && am && am.frame === 'assault' && am.stance === 'assault') spill += b2;
        s.integ = 0;
        inst.broke = true;
        ctx.broke = true;
        const bctx = { ctx, spill, tgt };
        await breakPlate(G, def, tgt, bctx);
        spill = bctx.spill;
        if (dm.frame === 'recon' && dm.stance === 'aegis') {
          addAura(A, 'blind', 2);
        }
        tgt = null;
        toHull += spill;
      }
    } else {
      // no plate in front (hull, pierce)
      if (!ctx.pierce || true) {
        const own = shelter(d),
          b2 = Math.min(d, brace + own);
        aegis -= own;
        brace -= Math.max(0, b2 - own);
        d -= b2;
      }
      toHull += d;
      if (!s && !ctx.pierce && ctx.barrier2) {
        const a = Math.min(toHull, ctx.barrier2);
        ctx.barrier2 -= a;
        toHull -= a;
      }
    }
    if (s && s.integ > 0 && ctx.pierce) {
    }
    // 3. hull
    if (toHull > 0) {
      if (aura(D, 'smoke') || ctx.smoke) {
        if (!ctx.smoke) {
          takeAura(D, 'smoke');
          ctx.smoke = true;
          log(G, 'Smoke swallows the hit — nothing lands on the hull.', def, 'good');
        }
        toHull = 0;
      }
      if (dm.untouchable) toHull = 0;
    }
    if (toHull > 0) {
      inst.hull = toHull;
      ctx.hullDmg += toHull;
      hullHits++;
      await hullHit(G, def, toHull, { fam: ctx.fam, src: 'attack', att, ctx });
      if (ctx.wc.fx === 'flurry' && D.pri) stunsLanded++;
      if (!tgt && ctx.wc.fx === 'drain' && D.pri && am) {
        const st = drain(dm, ctx.wc.fxv || 2);
        am.nrg = Math.max(am.nrg, Math.min(am.maxNrg, am.nrg + st));
        if (st) log(G, ctx.wc.name + ' steals ' + st + ' NRG.', att);
      }
    }
    await G.fx('inst', { ctx, inst });
    if (D.pri && dm.hull <= 0) {
      await lethal(G, def, ctx);
      if (!D.pri || dm.hull <= 0) break;
    }
  }
  if (D.pri) takeAura(D, 'respAura');
  dm.bar = mbar;
  if (ctx.prowI != null && am && am.A[ctx.prowI] && axOf(am.A[ctx.prowI]) === 'prow' && !ctx.void) {
    log(G, 'Ramming Prow is spent in the strike.', att, 'good');
    await breakPlate(G, att, { t: 'A', i: ctx.prowI }, null, { noShock: 1 });
  }
  if (ctx.cloakTg && D.pri) {
    const ci = ctx.cloakTg.i,
      cs = dm.A[ci];
    if (cs && cs.integ > 0 && axOf(cs) === 'cloak') {
      let j = dm.A.findIndex((q, kk) => kk !== ci && q && q.integ > 0);
      if (j < 0) j = dm.A.findIndex((q, kk) => kk !== ci);
      if (j >= 0) {
        const t = dm.A[ci];
        dm.A[ci] = dm.A[j];
        dm.A[j] = t;
      }
      cs.up = false;
      dm.W.forEach((w) => {
        if (w) w.up = false;
      });
      log(G, 'Phase-Shift Cloak slips to another bay and re-cloaks your arsenal.', def, 'good');
    }
  }
  // after the volley: feedback onto the attacker
  if (am && A.pri) {
    let back = 0;
    if (reflected > 0) {
      const r = Math.round(reflected);
      if (r > 0) {
        back += r;
        log(G, 'Plate recoil throws ' + r + ' back.', att, 'bad');
      }
    }
    if (shockBack > 0) {
      const r = Math.round(shockBack * 0.75);
      if (r > 0) {
        back += r;
        log(G, 'Reactive Shock Plating: ' + r + ' back.', att, 'bad');
      }
    }
    if (ctx.fam === 'mel' && D.pri && spare(dm, 'mel')) {
      back += 1;
      log(G, 'Spare melee mount bites back: 1 PIERCE.', att, 'bad');
    }
    if (D.pri && dm.frame === 'tank' && dm.stance === 'aegis' && !dm.st.inv && ctx.hullDmg === 0 && ctx.instances.length) {
      back += 1;
      log(G, 'Recoil Deterrence: 1 back.', att, 'bad');
    }
    if (ctx.counterBattery) {
      back += ctx.counterBattery;
      log(G, 'Counter-battery: ' + ctx.counterBattery + ' kinetic into the attacker.', att, 'bad');
    }
    if (back > 0) await hullHit(G, att, back, { pierce: 1, src: 'recoil' });
  }
  // brands
  if (D.pri && ctx.hullDmg > 0) {
    await brand(G, def, ctx.fam, { ctx, stuns: Math.max(1, stunsLanded) });
  } else if ((D.pri && (aura(A, 'melt') || aura(A, 'tmirror')) && ctx.fam === 'eng') || (D.pri && aura(A, 'melt') && ctx.plateDmg > 0)) {
    takeAura(A, 'melt');
    takeAura(A, 'tmirror');
    await brand(G, def, 'eng', { ctx, forced: 1 });
  }
  if (D.pri && ctx.broke && am) {
    const idle = am.W.find((w, i) => w && i !== ctx.wi && C(w.cid).fam !== ctx.fam);
    if (idle) {
      log(G, 'Auxiliary fire support brands the breach.', att);
      await brand(G, def, C(idle.cid).fam, { ctx });
    }
  }
  // weapon riders
  const wf = ctx.wc.fx,
    wv = ctx.wc.fxv;
  if (D.pri && ctx.hullDmg > 0 && wf === 'corrode') {
    dm.st.corr = { mag: wv || 2, ticks: 2 };
    log(G, 'CORROSION takes hold (' + (wv || 2) + ' hull per standby, 2 standbys).', def, 'bad');
  }
  if ((D.pri && wf === 'cryo' && ctx.hullDmg + ctx.plateDmg > 0) || (D.pri && wf === 'cryo' && ctx.wc.id === 'w_cryo_beam')) {
    dm.st.cryo = 1;
    log(G, ctx.wc.name + ': their next weapon attack costs +1 NRG.', def);
  }
  if (A.pri && ctx.hullDmg > 0 && wf === 'leech') {
    const h = Math.min(wv || 2, am.maxHull - am.hull);
    if (h > 0) {
      am.hull += h;
      log(G, ctx.wc.name + ' feeds: +' + h + ' hull.', att, 'good');
    }
  }
  if (D.pri && ctx.hullDmg > 0 && wf === 'jam') {
    if (ecmUp(dm)) {
      log(G, 'ECM Scrambler Shroud: the targeting lock finds nothing.', def, 'good');
    } else {
      const L = [];
      dm.S.forEach((x, i) => {
        if (x && !stunned(dm, 'S', i)) L.push({ t: 'S', i });
      });
      if (L.length) {
        let x = L[0];
        if (L.length > 1 && !G.sim) {
          const ch = await G.ctl[att].decide(G, att, 'pickBay', { target: def, list: L, kind: 'jam', left: 1 });
          if (ch) x = L.find((q) => q.t === ch.t && q.i === ch.i) || L[0];
        }
        stunPush(G, dm, { t: 'S', i: x.i, n: 1 });
        log(G, ctx.wc.name + ' jams system bay ' + (x.i + 1) + '.', def, 'bad');
      }
    }
  }
  if (A.pri === am && D.pri && am.perk === 'siphon' && ctx.hullDmg > 0 && drain(dm, 1)) {
    am.nrg = Math.max(am.nrg, Math.min(am.maxNrg, am.nrg + 1));
    log(G, nm(am.cid) + ' steals 1 NRG.', att, 'good');
  }
  if (A.pri === am && am.perk === 'plunder' && ctx.broke && A.deck.length && A.hand.length < 10) {
    log(G, nm(am.cid) + ' loots the broken plate and draws a card.', att, 'good');
    await drawCards(G, att, 1, 'perk');
  }
  if (A.pri === am && am.perk === 'trophy' && dm.hull <= 0 && am.hull < am.maxHull) {
    const h = Math.min(2, am.maxHull - am.hull);
    am.hull += h;
    log(G, nm(am.cid) + ' takes a trophy: +' + h + ' hull.', att, 'good');
  }
  if (D.pri && ctx.plateDmg > 0 && wf === 'shred') {
    const extra = (wv || 1) * Math.max(1, ctx.instances.length);
    const L = plates(dm);
    const T = (ctx.lastPlate && L.find((q) => q.t === ctx.lastPlate.t && q.i === ctx.lastPlate.i)) || L[0];
    if (T) {
      const sl = getAbs(dm, T);
      sl.integ -= extra;
      sl.up = true;
      log(G, ctx.wc.name + ' melts ' + extra + ' more off ' + nm(sl.cid) + '.', def, 'bad');
      if (sl.integ <= 0) await breakPlate(G, def, T, null);
    }
  }
  const landed = ctx.hullDmg + ctx.plateDmg > 0;
  if (D.pri && landed && aura(A, 'gear') && !wCover(G, def)) {
    takeAura(A, 'gear');
    let bi = -1,
      bv = -1;
    dm.W.forEach((w, i) => {
      if (w) {
        const v = C(w.cid).dmg * C(w.cid).shots;
        if (v > bv) {
          bv = v;
          bi = i;
        }
      }
    });
    if (bi >= 0) {
      const w = dm.W[bi];
      w.dur -= 3;
      log(G, 'Gear-Breaker rakes ' + nm(w.cid) + ': −3 rounds.', def, 'bad');
      if (w.dur <= 0) {
        dm.W[bi] = null;
        D.grave.push(w.cid);
        scrapMagnets(G);
        log(G, nm(w.cid) + ' shatters.', def, 'bad');
      }
    }
  }
  if (D.pri && ctx.plateDmg > 0 && aura(A, 'frag')) {
    takeAura(A, 'frag');
    for (const L of plates(dm)) {
      if (ctx.tgt && L.t === ctx.tgt.t && L.i === ctx.tgt.i) continue;
      const s = getAbs(dm, L);
      s.integ -= 2;
      s.up = true;
      if (s.integ <= 0) await breakPlate(G, def, L, null);
    }
    log(G, 'Fragmentation shrapnel rakes every other plate for 2.', def);
  }
  A.stats.dmg += ctx.hullDmg;
  if (!ctx.void) {
    const parts = [];
    if (ctx.plateDmg) parts.push(ctx.plateDmg + ' into plating');
    parts.push((ctx.hullDmg || 0) + ' to hull');
    const dec = ctx.instances.filter((x) => x.decoy).length;
    if (dec) parts.push(dec + ' decoyed');
    log(G, '→ ' + parts.join(', ') + (D.pri ? ' (' + Math.max(0, dm.hull) + '/' + dm.maxHull + ' left).' : '.'), def, ctx.hullDmg ? 'hit' : '');
  }
  await G.fx('resolved', ctx);
}
export async function breakPlate(G, owner, tg, bctx, o) {
  const P = G[owner],
    m = P.pri;
  if (!m) return;
  const s = getAbs(m, tg);
  if (!s) return;
  s.integ = 0;
  const c = C(s.cid),
    ax = c.ax;
  log(G, nm(s.cid) + ' shatters' + (bctx && bctx.spill > 0 ? ' — ' + bctx.spill + ' spills through' : '') + '.', owner, 'bad');
  if (bctx) {
    await trigger(G, owner, 'ON_ARMOR_BREACHED', bctx);
    if (aura(P, 'spillBrake') && bctx.spill > 0) {
      bctx.spill = 0;
      takeAura(P, 'spillBrake');
      log(G, 'Spillover Brake: the overflow is cancelled.', owner, 'good');
    }
  } else await trigger(G, owner, 'ON_ARMOR_BREACHED', { noAttack: 1, spill: 0 });
  if (tg.t === 'A') {
    m.A[tg.i] = null;
    m.breached[tg.i] = true;
  } else m.O[tg.i] = null;
  if (s.cut) m.maxNrg++;
  const looped = ax === 'loop' && bctx && bctx.ctx;
  if (!c.pseudo) {
    if (looped) P.loopQ.push(s.cid);
    else P.grave.push(s.cid);
  }
  await G.fx('break', { owner, tg });
  if (tg.t === 'A' && !c.pseudo) {
    await armBreak(G, owner, tg, s, bctx);
    if (!(o && o.noShock) && ax !== 'vacuum' && G[owner].pri === m) await breachShock(G, owner);
    scrapMagnets(G);
  }
}
export async function hullHit(G, pid, d, o = {}) {
  const P = G[pid],
    m = P.pri;
  if (!m || d <= 0) return;
  if (m.untouchable && o.src !== 'fatigue') {
    return;
  }
  m.hull -= d;
  m.ledger += d;
  await G.fx('hull', { pid, d, o });
  if (o.src !== 'attack' && m.hull <= 0) {
    await lethal(G, pid, null);
  }
}
export async function lethal(G, pid, ctx) {
  const P = G[pid],
    m = P.pri;
  if (!m || m.hull > 0) return;
  {
    const cc = stand(m, 'collar');
    if (cc) {
      m.hull = 1;
      log(G, 'CORE-GUARD COLLAR shatters to cancel the killing blow — hull holds at 1.', pid, 'good');
      await breakPlate(G, pid, { t: 'A', i: cc.i }, null);
      return;
    }
  }
  const lx = { ctx };
  await trigger(G, pid, 'ON_LETHAL_DAMAGE', lx);
}
export async function brand(G, pid, fam, o = {}) {
  const P = G[pid],
    m = P.pri;
  if (!m) return;
  if (m.od) {
    return;
  }
  if (m.frame === 'tank' && m.stance === 'evasive' && !m.st.inv) {
    return;
  }
  if (fam === 'eng') {
    const ctx = { quench: false };
    await trigger(G, pid, 'ON_HEAT_LOCK', ctx);
    if (ctx.quench) return;
    const own = G.active === pid;
    m.st.heat = Math.max(m.st.heat, own ? 2 : 1);
    log(G, 'HEAT LOCK: no recharge, Reboot cannot start.', pid, 'bad');
  } else if (fam === 'bal') {
    const n = revealAll(G, pid, { hangar: true });
    if (n) log(G, 'SYSTEM JAMMING: ' + n + ' stealthed module' + (n === 1 ? '' : 's') + ' exposed.', pid, 'bad');
  } else if (fam === 'mel') {
    if (ecmUp(m)) {
      log(G, 'ECM Scrambler Shroud: the targeting lock finds nothing.', pid, 'good');
    } else {
      const k = o.stuns || 1,
        att = OPP(pid);
      let didArsenalLog = false;
      for (let j = 0; j < k; j++) {
        const L = [];
        if (!covered(m)) {
          m.W.forEach((w, i) => {
            if (w && !stunned(m, 'W', i)) L.push({ t: 'W', i });
          });
        } else if (!didArsenalLog && m.W.some((w, i) => w && !stunned(m, 'W', i))) {
          didArsenalLog = true;
          log(G, 'ARSENAL COVER: the stun slides off the armoured weapon bay.', pid, 'good');
        }
        m.S.forEach((s, i) => {
          if (s && !stunned(m, 'S', i)) L.push({ t: 'S', i });
        });
        if (!L.length) break;
        let x = L[0];
        if (L.length > 1 && !G.sim) {
          const ch = await G.ctl[att].decide(G, att, 'pickBay', { target: pid, list: L, kind: 'stun', left: k - j });
          if (ch) x = L.find((q) => q.t === ch.t && q.i === ch.i) || L[0];
        }
        const own = G.active === pid;
        stunPush(G, m, { t: x.t, i: x.i, n: own ? 2 : 1 });
        log(G, 'MODULE STUN: ' + (x.t === 'W' ? 'weapon' : 'system') + ' bay ' + (x.i + 1) + ' disabled.', pid, 'bad');
      }
    }
  }
  await G.fx('status', { pid, fam });
}
export async function checkOD(G, pid) {
  if (checkODsync(G, pid)) await trigger(G, pid, 'ON_OVERDRIVE_ENGAGED', {});
}
export function checkODsync(G, pid) {
  const m = G[pid].pri;
  if (!m || m.od) return false;
  if (m.hull > 0 && m.hull <= odLine(m)) {
    m.od = true;
    m.st.heat = 0;
    m.st.stun = [];
    m.st.corr = m.st.corr;
    log(
      G,
      'OVERDRIVE! ' + (pid === 'p' ? 'Your' : G[pid].name + "'s") + ' ' + nm(m.cid) + ' unlocks its Ultimate: ' + C(m.cid).ultName + '.',
      pid,
      'od',
    );
    G.fx('od', { pid });
    return true;
  }
  return false;
}
/* ---------- destruction & the end ---------- */
/* a decoy charge soaks this much of a hit; whatever is above it goes on to the plate or the hull */
export const DECOY_SOAK = 3;
/* EMERGENCY DROP: in a side's first five turns a fallen Mech with no replacement at hand does not end the match while the deck still holds one.
   On its next turn the side draws as usual; if that brings no Mech, cards are drawn to the first one, which comes down at full strength (turn.js). */
export const DROP_TURNS = 10;
export function canDrop(G, pid) {
  const own = Math.ceil((G.turn + (G.active === pid ? 2 : 1)) / 2);
  return own <= DROP_TURNS && G[pid].deck.some(isMech);
}
export async function destroyPrimary(G, pid, o) {
  const P = G[pid],
    m = P.pri;
  if (!m) return;
  const none = !mechsInHand(P).length && !loadedBays(P).length && !canDrop(G, pid),
    final = none || (G.pts ? G.pts[pid] <= 0 : P.lost + 1 >= G.K);
  await trigger(G, pid, 'ON_MECH_DESTROYED', {});
  if (final) {
    const mx = {};
    await trigger(G, pid, 'ON_MATCH_LOSS', mx);
  }
  if (!P.pri) return;
  if (P.pri.hull > 0) return;
  log(G, nm(m.cid) + ' is DESTROYED.', pid, 'ko');
  await G.fx('ko', { pid });
  {
    const lg = stand(m, 'legacy');
    if (lg) {
      P.legacy = { cid: lg.s.cid, up: lg.s.up, integ: lg.s.integ, max: lg.s.max };
      m.A[lg.i] = null;
      log(G, 'Legacy Protocol Armor is cut free before the wreck goes cold.', pid, 'good');
    }
  }
  ['W', 'A', 'S', 'O'].forEach((t) =>
    m[t].forEach((s) => {
      if (s && !C(s.cid).pseudo) P.grave.push(s.cid);
    }),
  );
  const keepCores = m.S.some((s, i) => s && s.on && !stunned(m, 'S', i) && C(s.cid).kind === 'CORE_RECOVERY');
  m.cores.forEach((c) => (keepCores ? P.hand : P.grave).push(c.cid));
  if (keepCores && m.cores.length) log(G, 'Core-Return Beacon recovers ' + m.cores.length + ' welded Support Core(s) to hand.', pid, 'good');
  P.grave.push(m.cid);
  P.pri = null;
  P.lost++;
  P.lostAny = true;
  P.lastLv = mechLv(m.cid);
  P.lostPts = (P.lostPts || 0) + (G.pts ? mechPts(m.cid) : 1);
  if (G.over) return;
  if (G.pts) {
    if (G.pts[pid] <= 0) {
      await lose(G, pid, 'points');
      return;
    }
  } else if (P.lost >= G.K) {
    await lose(G, pid, 'kills');
    return;
  }
  if (!mechsInHand(P).length && !loadedBays(P).length && !canDrop(G, pid)) {
    await lose(G, pid, 'no replacement');
  }
}
export async function lose(G, pid, why) {
  if (G.over) return;
  const w = OPP(pid);
  G.over = { winner: w, loser: pid, why, turn: G.turn };
  log(
    G,
    (w === 'p' ? 'VICTORY' : 'DEFEAT') +
      ' — ' +
      {
        kills: (G.K || 3) + ' Mechs destroyed',
        points: 'the last-stand Mech fell — no points left',
        'no replacement': 'no replacement Mech in hand or hangar',
        'out of Mechs': 'no Mech left anywhere',
        forfeit: 'forfeit',
      }[why] +
      '.',
    w,
    'over',
  );
}
export async function forfeit(G, pid) {
  await lose(G, pid, 'forfeit');
}
/* ---------- Overdrive ultimates ---------- */
export function canUlt(G, pid) {
  const P = G[pid],
    m = P.pri;
  if (!m) return 'No Primary';
  if (G.active !== pid || G.phase !== 'COMBAT') return 'Combat phase only';
  if (!m.od) return 'Needs Overdrive';
  if (aura(P, 'noUlt')) return 'Ultimate jammed';
  if (m.ultUsed) return 'Already used';
  if (m.reboot) return 'Offline';
  if (!G[OPP(pid)].pri) return 'No enemy Primary';
  if (C(m.cid).ult === 'Energy Drain' && charging(G, OPP(pid))) return CHARGING;
  return null;
}
export async function ultimate(G, pid) {
  const why = canUlt(G, pid);
  if (why) return { ok: false, why };
  const P = G[pid],
    m = P.pri,
    O = OPP(pid),
    E = G[O],
    em = E.pri,
    u = C(m.cid).ult;
  m.ultUsed = true;
  log(G, (pid === 'p' ? 'ULTIMATE — ' : G[pid].name + ' ULTIMATE — ') + C(m.cid).ultName + '!', pid, 'od');
  await G.fx('ult', { pid, u });
  switch (u) {
    case 'Full Salvo': {
      const L = liveW(m).filter((i) => !m.O[i] && !stunned(m, 'W', i));
      if (!L.length) {
        log(G, 'No live hardpoint — the moment is wasted.', pid);
        break;
      }
      for (const i of L) {
        const w = m.W[i];
        if (!w || !E.pri) continue;
        w.up = true;
        w.dur--;
        const ctx = {
          att: pid,
          def: O,
          kind: 'w',
          wi: i,
          wslot: w,
          wc: C(w.cid),
          fam: C(w.cid).fam,
          pierce: !!C(w.cid).pierce,
          shots: C(w.cid).shots,
          tgt: null,
          void: false,
          barrier: 0,
          hullDmg: 0,
          plateDmg: 0,
          instances: [],
          noResp: 1,
          ult: 1,
          second: 1,
        };
        if (!ctx.pierce) {
          const pl = aimable(em);
          ctx.tgt = pl.length ? pl[0] : null;
        }
        await resolveHits(G, ctx);
        if (G.over) return { ok: true };
      }
      L.forEach((i) => {
        const w = m.W[i];
        if (w && w.dur <= 0) {
          P.grave.push(w.cid);
          m.W[i] = null;
        }
      });
      await afterAttack(G, pid);
      break;
    }
    case 'Energy Drain': {
      const d = drain(em, Math.floor(em.nrg / 2));
      const g = Math.max(0, Math.min(d, m.maxNrg - m.nrg));
      m.nrg += g;
      log(G, 'Stole ' + d + ' NRG (banked ' + g + ').', pid);
      break;
    }
    case 'Hull Fortify': {
      const h = Math.min(Math.ceil(m.maxHull * 0.2), m.maxHull - m.hull);
      m.hull += h;
      m.st = { heat: 0, stun: [], corr: null, cryo: 0, inv: 0, lock: 0 };
      log(G, '+' + h + ' hull, every status purged.', pid, 'good');
      break;
    }
    case 'Systems Overload': {
      for (const L of plates(em)) {
        const s = getAbs(em, L);
        s.integ -= 5;
        s.up = true;
        if (s.integ <= 0) await breakPlate(G, O, L, null);
      }
      revealAll(G, O, { hangar: true });
      log(G, '5 integrity off every enemy plate; all stealth stripped.', pid);
      break;
    }
    case 'Tactical EMP': {
      em.W.forEach((w, i) => {
        if (w) stunPush(G, em, { t: 'W', i, n: 1 });
      });
      if (!stand(em, 'gyro')) {
        em.stance = 'aegis';
        em.st.lock = Math.max(em.st.lock, 1);
      }
      log(G, 'Every enemy weapon bay shut down' + (stand(em, 'gyro') ? ' (stance held by a gyro-stabilizer).' : '; forced into Aegis.'), pid);
      break;
    }
    case 'Kinetic Overload': {
      const d = Math.floor(m.lastDmg / 2);
      if (d <= 0) {
        log(G, 'The capacitors fire dry.', pid);
        break;
      }
      log(G, 'Kinetic Overload: ' + d + ' direct hull damage.', pid);
      await hullHit(G, O, d, { pierce: 1, src: 'ult' });
      await afterAttack(G, pid);
      break;
    }
  }
  await G.fx('ultDone', { pid });
  return { ok: true };
}
