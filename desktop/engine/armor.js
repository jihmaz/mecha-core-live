import { C, CARDS, OPP } from './cards.js';
import { addAura, drain, getAbs, liveW, log, nm, plates } from './state.js';
import { brand, breakPlate, hullHit } from './damage.js';
import { exitReboot, revealAll, toHand } from './turn.js';
import { trigger } from './protocols.js';

/* ===================== ARMOR · six families, Global Arsenal Cover, Breach Shock =====================
   Plating is tied to the whole arsenal, not to one bay.
   - COVER:   while any armor plate stands, every active weapon is immune to MODULE STUN and to
              direct durability-break cards (retaliations printed on armor plates are not "cards" and ignore it).
   - SHOCK:   when an armor plate breaks, every active weapon loses 1 durability (no weapon: reactor -1 NRG).
   - TELEMETRY: a face-down plate shows only its FAMILY TAG to the enemy.
   Windows: On-Hit (AXH/AXP) · Passive (queries below) · On-Breach (AXB) · On-Refit (armInstall) · Standby / End / Main action.      */
export const FAMS = {
  ablative: { n: 'Ablative', c: '#e0a83a', d: 'Soaks single heavy blows; folds to volleys.' },
  reactive: { n: 'Reactive', c: '#ff6a3d', d: 'Punishes the attacker with damage and heat.' },
  siphon: { n: 'Siphon', c: '#38e1ff', d: 'Turns incoming damage into energy.' },
  bulkhead: { n: 'Bulkhead', c: '#9fb4c8', d: 'Shrugs off light fire and shields the arsenal.' },
  phase: { n: 'Phase', c: '#b48aff', d: 'Confuses targeting and hides the arsenal.' },
  nanite: { n: 'Nanite', c: '#5fe08a', d: 'Self-repair, weapon upkeep and hangar support.' },
};
export const axOf = (s) => {
  const c = s && C(s.cid);
  return (c && c.ax) || null;
};
export function stand(m, ax) {
  if (!m) return null;
  for (let i = 0; i < m.A.length; i++) {
    const s = m.A[i];
    if (s && s.integ > 0 && axOf(s) === ax) return { s, i };
  }
  return null;
}
export function covered(m) {
  return !!m && m.A.some((s) => s && s.integ > 0);
}
export function ecmUp(m) {
  const e = stand(m, 'ecm');
  return !!(e && !e.s.up);
}
export function shielded(m) {
  return covered(m) || ecmUp(m);
}
export function nullSig(m) {
  return !!stand(m, 'nullsig');
}
export function famTag(s) {
  const c = C(s.cid);
  return c.ax === 'thermal' ? 'bulkhead' : c.family;
}
export function aimable(m) {
  const b = stand(m, 'bastion');
  if (b && m.stance === 'aegis' && !m.st.inv) return [{ t: 'A', i: b.i }];
  return plates(m);
}
export function ownerOf(G, m) {
  return G.p.pri === m ? 'p' : G.e.pri === m ? 'e' : 'p';
}
export function gain(m, n) {
  const g = Math.max(0, Math.min(n, m.maxNrg - m.nrg));
  m.nrg += g;
  return g;
}
/* every MODULE STUN passes through here */
export function stunPush(G, m, e, o) {
  const own = ownerOf(G, m);
  if (!(o && o.force)) {
    if (e.t === 'W' && covered(m)) {
      log(G, 'ARSENAL COVER: the stun slides off the armoured weapon bay.', own, 'good');
      return false;
    }
    if (ecmUp(m)) {
      log(G, 'ECM Scrambler Shroud: the targeting lock finds nothing.', own, 'good');
      return false;
    }
  }
  m.st.stun.push(e);
  return true;
}
/* can an enemy card break durability of this player's weapons? */
export function wCover(G, pid) {
  const m = G[pid].pri;
  return !!m && shielded(m);
}
export function wearCore(G, pid, i, n, why) {
  const P = G[pid],
    m = P.pri,
    w = m && m.W[i];
  if (!w) return false;
  w.dur -= n;
  if (w.dur <= 0) {
    m.W[i] = null;
    P.grave.push(w.cid);
    log(G, nm(w.cid) + ' shatters' + (why ? ' — ' + why : '') + '.', pid, 'bad');
    scrapMagnets(G);
    return true;
  }
  return false;
}
export async function wearW(G, pid, i, n, why) {
  if (wearCore(G, pid, i, n, why)) await G.fx('shatter', { pid, i });
}
export function scrapMagnets(G) {
  for (const x of ['p', 'e']) {
    const m = G[x].pri;
    if (!m) continue;
    m.A.forEach((s) => {
      if (s && s.integ > 0 && axOf(s) === 'magnet' && s.integ < 6) {
        s.integ++;
        s.max = Math.max(s.max, Math.min(6, s.integ));
        log(G, nm(s.cid) + ' feeds on the wreckage: +1 integrity.', x, 'good');
      }
    });
  }
}
export function shockCore(G, owner) {
  const P = G[owner],
    m = P.pri;
  const out = [];
  if (!m) return out;
  const L = liveW(m);
  if (!L.length) {
    if (drain(m, 1)) {
      log(G, 'BREACH SHOCK: no weapon to take it — the reactor loses 1 NRG.', owner, 'bad');
    }
    return out;
  }
  log(G, 'BREACH SHOCK: every active weapon loses 1 durability.', owner, 'bad');
  for (const i of L) if (wearCore(G, owner, i, 1, 'shock')) out.push(i);
  return out;
}
export async function breachShock(G, owner) {
  const sh = shockCore(G, owner);
  for (const i of sh) await G.fx('shatter', { pid: owner, i });
  await G.fx('shock', { pid: owner });
}
/* counter-sniper: runs synchronously from a scan (never lethal: the scanner is left at 1 hull at worst) */
export function snipeBreak(G, owner, i) {
  const P = G[owner],
    m = P.pri,
    s = m && m.A[i];
  if (!s) return;
  const em = G[OPP(owner)].pri;
  s.integ = 0;
  m.A[i] = null;
  m.breached[i] = true;
  P.grave.push(s.cid);
  log(G, 'COUNTER-SNIPER: the scan trips the transponder — plate breaks, 2 damage to the scanner, you draw a card.', owner, 'good');
  if (em) {
    const d = Math.min(2, em.hull - 1);
    if (d > 0) {
      em.hull -= d;
      em.ledger += d;
    }
  }
  if (P.deck.length && P.hand.length < 10) P.hand.push(P.deck.pop());
  shockCore(G, owner);
  scrapMagnets(G);
}
export function harmonize(m) {
  if (!m) return;
  m.A.forEach((s) => {
    if (s && s.integ > 0 && axOf(s) === 'harmonizer') {
      const want = C(s.cid).abs + m.cores.length;
      if (want > s.max) {
        s.integ += want - s.max;
        s.max = want;
      }
    }
  });
}
export function otherPlate(m, i) {
  for (let j = 0; j < m.A.length; j++) {
    if (j !== i && m.A[j] && m.A[j].integ > 0) return { s: m.A[j], i: j };
  }
  return null;
}
export function plusCard(id) {
  const b = id.replace(/\+\d+$/, ''),
    n = +(id.match(/\+(\d+)$/) || [0, 0])[1] + 1,
    nid = b + '+' + n;
  if (!CARDS[nid]) CARDS[nid] = { ...C(b), id: nid, cost: C(b).cost + n, plus: n };
  return nid;
}
/* ---------- ON-HIT, before damage lands (may rewrite h.d) ---------- */
export const AXH = {
  ceramic(G, x) {
    x.h.d = 0;
    x.h.breakNow = 1;
    x.h.noSpill = 1;
    x.ctx.stopVol = 1;
    log(G, 'Ceramic Shatter Plate swallows the whole attack and dies.', x.def, 'good');
  },
  foam(G, x) {
    if (x.ctx.fam !== 'bal') return;
    const n = x.ctx.second ? 0 : Math.min(x.h.d, 1);
    if (n < x.h.d) log(G, 'Kinetic Arrest Foam: the shot is cut to ' + n + '.', x.def, 'good');
    x.h.d = n;
  },
  prism(G, x) {
    if (x.ctx.fam !== 'eng') return;
    x.h.d = 0;
    x.h.breakNow = 1;
    x.h.noSpill = 1;
    x.ctx.stopVol = 1;
    const g = gain(x.dm, 1);
    log(G, 'Prismatic Lens scatters the beam: +' + g + ' NRG.', x.def, 'good');
  },
  segmented(G, x) {
    if (x.h.d > 1) {
      log(G, 'Segmented Breakaway: only 1 integrity can go.', x.def, 'good');
      x.h.d = 1;
    }
  },
  vapor(G, x) {
    if (x.h.d > 0) {
      x.h.breakNow = 1;
      addAura(G[x.def], 'smoke', 3);
      log(G, 'Vapor-Coat bursts into a smoke cloud.', x.def, 'good');
    }
  },
  async glass(G, x) {
    if (x.ctx.fam !== 'mel') return;
    x.h.breakNow = 1;
    if (!x.am) return;
    log(G, 'Glass-Weave shatters into the blade — enemy weapons are chipped.', x.def, 'good');
    for (const i of liveW(x.am)) await wearW(G, x.att, i, x.ctx.kind === 'w' && x.ctx.wi === i ? 2 : 1, 'glass shards');
  },
  inductive(G, x) {
    if (x.ctx.fam !== 'eng') return;
    x.h.d = 0;
    if (!x.ctx.indOn) {
      x.ctx.indOn = 1;
      const g = gain(x.dm, 2);
      log(G, 'Inductive Super-Capacitor drinks the beam: +' + g + ' NRG.', x.def, 'good');
    }
  },
  slag(G, x) {
    if (x.dm.nrg >= 2 || x.h.d <= 0) return;
    x.ctx.slagPool = x.ctx.slagPool == null ? 2 : x.ctx.slagPool;
    const c = Math.min(x.h.d, x.ctx.slagPool);
    if (c > 0) {
      x.ctx.slagPool -= c;
      x.h.d -= c;
      log(G, 'Glowing Slag Plate ignores ' + c + ' damage (reactor low).', x.def, 'good');
    }
  },
  titanium(G, x) {
    if (x.h.d > 0 && x.h.raw < 3) {
      log(G, 'Titanium Bulkhead ignores a shot under 3.', x.def, 'good');
      x.h.d = 0;
    }
  },
  uranium(G, x) {
    if (x.h.d > 0) x.h.d--;
    x.h.noSpill = 1;
  },
  cloak(G, x) {
    if (x.h.d > 0) {
      x.h.d = Math.floor(x.h.d / 2);
      x.ctx.cloakTg = x.tg;
    }
  },
  chaff(G, x) {
    const s = x.s;
    if (s.up || s.used) return;
    s.used = 1;
    x.h.d = 0;
    x.ctx.stopVol = 1;
    x.h.keepDown = 1;
    log(G, 'Chaff Dispenser Pod: the whole attack hits a cloud of foil — and it re-hides.', x.def, 'good');
  },
  async photon(G, x) {
    if (x.ctx.fam !== 'eng') return;
    if (x.s.up && !x.ctx.photonOn) return;
    x.ctx.photonOn = 1;
    const d0 = x.h.d;
    x.h.d = 0;
    x.h.keepDown = 1;
    if (d0 <= 0 || !x.am) return;
    const L = plates(x.am);
    if (!L.length) {
      log(G, 'Photon Mirror throws the beam back into empty space.', x.def, 'good');
      return;
    }
    let t = L[0];
    if (L.length > 1 && !G.sim) {
      const p = await G.ctl[x.def].decide(G, x.def, 'retarget', { target: x.att, list: L, kind: 'photon' });
      if (p) t = L.find((q) => q.t === p.t && q.i === p.i) || L[0];
    }
    const sl = getAbs(x.am, t);
    sl.integ -= d0;
    sl.up = true;
    log(G, 'Photon Mirror reflects ' + d0 + ' into ' + nm(sl.cid) + '!', x.def, 'good');
    if (sl.integ <= 0) await breakPlate(G, x.att, t, null);
  },
  thermal(G, x) {
    if (x.h.d <= 0) return;
    x.h.breakNow = 1;
    if (x.am) {
      const n = revealAll(G, x.att, { hangar: true });
      log(G, 'Thermal Ghost bursts — ' + n + ' enemy face-down card' + (n === 1 ? '' : 's') + ' exposed.', x.def, 'good');
    }
  },
  async symmetric(G, x) {
    const o = otherPlate(x.dm, x.tg.i);
    if (!o || x.h.d <= 1) return;
    const half = Math.floor(x.h.d / 2);
    x.h.d -= half;
    o.s.integ -= half;
    o.s.up = true;
    log(G, 'Symmetrical Load Plate shares ' + half + ' with ' + nm(o.s.cid) + '.', x.def, 'good');
    if (o.s.integ <= 0) await breakPlate(G, x.def, { t: 'A', i: o.i }, null);
  },
  prismveil(G, x) {
    if (!x.ctx.pvCut && x.h.d > 1) {
      x.ctx.pvCut = 1;
      const cut = Math.min(2, x.h.d - 1);
      x.h.d -= cut;
      log(G, 'Phase Prism Shroud refracts ' + cut + ' off the first shot.', x.def, 'good');
    }
  },
};
/* ---------- ON-HIT, after damage landed ---------- */
export const AXP = {
  arc(G, x) {
    if (x.ctx.fam === 'mel' && x.am) {
      const t = drain(x.am, 2);
      if (t) {
        log(G, 'Arc-Discharge Mesh shocks the attacker: −' + t + ' NRG.', x.att, 'bad');
      }
    }
  },
  async hydraulic(G, x) {
    if (x.ctx.fam === 'mel' && x.h.raw > 0 && x.am) {
      const r = Math.floor(x.h.raw / 2);
      if (r > 0) {
        log(G, 'Hydraulic Spike Treads throw ' + r + ' back.', x.att, 'bad');
        await hullHit(G, x.att, r, { pierce: 1, src: 'spikes' });
      }
    }
  },
  magsnare(G, x) {
    if (x.am && !stand(x.am, 'gyro')) {
      x.am.st.lock = Math.max(x.am.st.lock, 2);
      log(G, 'Mag-Snare Plating clamps their joints: no stance change next turn.', x.att, 'bad');
    }
  },
  piezo(G, x) {
    if (!x.broke && x.ab > 0 && !x.ctx.piezoOn) {
      x.ctx.piezoOn = 1;
      const g = gain(x.dm, 1);
      if (g) log(G, 'Piezo-Kinetic Dynamo: +1 NRG.', x.def, 'good');
    }
  },
  ordnance(G, x) {
    if ((x.ab > 0 || x.h.raw > 0) && !x.ctx.ordOn) {
      x.ctx.ordOn = 1;
      addAura(G[x.def], 'wdisc', 2);
      log(G, 'Ordnance Feed Conduit primes your barrels: −1 NRG per shot next turn.', x.def, 'good');
    }
  },
  async counterbattery(G, x) {
    if (x.ctx.fam === 'bal' && !x.broke && !x.ctx.cbOn && x.am) {
      x.ctx.cbOn = 1;
      const n = liveW(x.dm).filter((i) => C(x.dm.W[i].cid).fam === 'bal').length;
      if (n) {
        log(G, 'Counter-Battery Array answers with ' + n + ' free return shot' + (n > 1 ? 's' : '') + '.', x.att, 'bad');
        await hullHit(G, x.att, n, { pierce: 1, src: 'battery' });
      }
    }
  },
  abrasive(G, x) {
    const w = x.ctx.wslot;
    if (w && x.am && x.am.W[x.ctx.wi] === w && !x.ctx.abrOn && x.ab > 0) {
      x.ctx.abrOn = 1;
      w.dur = Math.max(0, w.dur - 1);
      log(G, 'Abrasive Grit grinds ' + nm(w.cid) + ': −1 durability.', x.att, 'bad');
    }
  },
  ghostleech(G, x) {
    if (!x.broke && x.ab > 0 && !x.ctx.glOn && x.am) {
      x.ctx.glOn = 1;
      const t = x.am.reboot ? 0 : drain(x.am, 1);
      const g = gain(x.dm, 1);
      log(G, 'Spectral Siphon Shroud siphons ' + t + ' NRG from the attacker (+' + g + ' banked).', x.def, 'good');
    }
  },
};
/* ---------- ON-BREACH ---------- */
export const AXB = {
  async era(G, x) {
    if (x.att && G[x.att].pri) {
      log(G, 'ERA Blast Bricks detonate: 3 straight to the attacker.', x.att, 'bad');
      await hullHit(G, x.att, 3, { pierce: 1, src: 'era' });
    }
  },
  async spall(G, x) {
    if (x.att && G[x.att].pri) {
      await brand(G, x.att, 'eng', { src: 'spall' });
    }
  },
  flare(G, x) {
    addAura(G[OPP(x.owner)], 'blind', 4);
    log(G, 'Blinding Flare: enemy radars go dark.', x.owner, 'good');
  },
  sonic(G, x) {
    const am = x.att && G[x.att].pri;
    if (am && x.ctx && x.ctx.kind === 'w' && am.W[x.ctx.wi]) {
      stunPush(G, am, { t: 'W', i: x.ctx.wi, n: 2 }, { force: 1 });
      log(G, 'Sonic Feedback: the attacking barrel is stunned.', x.att, 'bad');
    }
  },
  cryovent(G, x) {
    if (x.att) {
      addAura(G[x.att], 'cryoAll', 3);
      log(G, 'Cryo-Vent Jacket: their weapons cost +1 NRG next turn.', x.att, 'bad');
    }
  },
  async copper(G, x) {
    const m = x.m;
    m.st.heat = 0;
    log(G, 'Copper Heat-Sink dumps all reactor heat.', x.owner, 'good');
    if (m.reboot) {
      m.nrg = Math.max(m.nrg, Math.ceil(m.maxNrg / 2));
      await exitReboot(G, x.owner, 'bypass');
    }
  },
  radsiphon(G, x) {
    const em = G[OPP(x.owner)].pri;
    if (!em) return;
    if (em.reboot) {
      log(G, 'Rad-Siphon Array finds nothing to pull: the enemy Mech is charging.', x.owner);
      return;
    }
    const t = drain(em, 2);
    const g = gain(x.m, t);
    log(G, 'Rad-Siphon Array pulls ' + t + ' NRG from the enemy (' + g + ' banked).', x.owner, 'good');
  },
  ionic(G, x) {
    if (x.bctx && x.bctx.spill > 0) {
      const g = gain(x.m, x.bctx.spill);
      log(G, 'Ionic Spillover Tap converts ' + x.bctx.spill + ' overflow into ' + g + ' NRG.', x.owner, 'good');
      x.bctx.spill = 0;
    }
  },
  async overdrive(G, x) {
    const m = x.m;
    if (m.od) return;
    m.od = true;
    m.st.heat = 0;
    m.st.stun = [];
    log(G, 'Overdrive Battery Plate: OVERDRIVE latched for free.', x.owner, 'od');
    G.fx('od', { pid: x.owner });
    await trigger(G, x.owner, 'ON_OVERDRIVE_ENGAGED', {});
  },
  fortress(G, x) {
    if (x.bctx && x.bctx.spill > 0) {
      log(G, 'Interlocking Fortress Plate: the overflow is swallowed.', x.owner, 'good');
      x.bctx.spill = 0;
    }
  },
  uranium(G, x) {
    if (x.bctx) x.bctx.spill = 0;
  },
  vacuum(G, x) {
    addAura(G[x.owner], 'vac', 2);
    log(G, 'Vacuum Crumple Zone: your weapons gain +1 damage next turn.', x.owner, 'good');
  },
  hangarlink(G, x) {
    const b = G[x.owner].hangar.find((b) => b.cid && !b.sealed);
    if (b) {
      b.bonus = { nrg: 2, bar: 2 };
      log(G, 'Hangar Telemetry Link primes ' + nm(b.cid) + ': +2 NRG and a 2-point barrier on launch.', x.owner, 'good');
    }
  },
  hive(G, x) {
    const m = x.m;
    if (m.hull < m.maxHull) {
      const h = Math.min(2, m.maxHull - m.hull);
      m.hull += h;
      log(G, 'Repair-Drone Hive restores ' + h + ' hull.', x.owner, 'good');
      return;
    }
    const b = G[x.owner].hangar.filter((b) => b.cid && !b.sealed && b.dmg > 0).sort((a, b) => b.dmg - a.dmg)[0];
    if (b) {
      b.dmg = Math.max(0, b.dmg - 2);
      log(G, 'Repair-Drone Hive patches the reserve ' + nm(b.cid) + ' (−2 damage).', x.owner, 'good');
    }
  },
  async molecular(G, x) {
    const P = G[x.owner],
      i = P.deck.indexOf(x.s.cid);
    if (i >= 0) {
      P.deck.splice(i, 1);
      await toHand(G, x.owner, x.s.cid, 'Molecular template');
    } else log(G, 'Molecular Template Slab finds no twin in the deck.', x.owner);
  },
  mirageplate(G, x) {
    addAura(G[x.owner], 'mirage', 2);
    log(G, 'Mirage Lattice Plate bursts into optical clones: +2 safe radar sectors on the next attack.', x.owner, 'good');
  },
  wraithaegis(G, x) {
    if (x.bctx && x.bctx.spill > 0) x.bctx.spill = 0;
    const P = G[x.owner];
    let drew = 0;
    if (P.deck.length && P.hand.length < 10) {
      P.hand.push(P.deck.pop());
      drew = 1;
    }
    log(G, 'Wraith Phase Bulwark absorbs all overflow' + (drew ? ' and draws a card.' : '.'), x.owner, 'good');
  },
  eclipseshell(G, x) {
    x.m.prime = true;
    log(G, 'Eclipse Sovereign Shell shatters in a phase surge: next attack deals +2 per hit.', x.owner, 'good');
  },
};
export async function armHit(G, ctx, s, tg, h, x0) {
  const ax = axOf(s);
  if (AXH[ax]) await AXH[ax](G, { ...x0, ctx, s, tg, h });
}
export async function armPost(G, ctx, s, tg, h, x0) {
  const ax = axOf(s);
  if (AXP[ax]) await AXP[ax](G, { ...x0, ctx, s, tg, h });
}
export async function armBreak(G, owner, tg, s, bctx) {
  const ax = axOf(s);
  if (!ax) return;
  const x = { owner, tg, s, bctx, ctx: (bctx && bctx.ctx) || null, att: bctx && bctx.ctx ? bctx.ctx.att : null, m: G[owner].pri };
  if (AXB[ax] && x.m) await AXB[ax](G, x); // the wreck may already be gone when recoil and breach chain
}
/* ---------- ON-REFIT ---------- */
export function armInstall(G, pid, i, s, occ) {
  const m = G[pid].pri;
  if (occ && occ.cut && m) {
    m.maxNrg++;
  }
  const ax = axOf(s);
  if (ax === 'droppod') s.pod = G.turn;
  if (ax === 'uranium') {
    m.maxNrg = Math.max(1, m.maxNrg - 1);
    m.nrg = Math.min(m.nrg, m.maxNrg);
    s.cut = 1;
  }
  if (ax === 'holo') {
    const o = otherPlate(m, i);
    if (o) {
      o.s.dec = (o.s.dec || 0) + 2;
      log(G, 'Holo-Decoy projects a 2-point decoy layer over ' + nm(o.s.cid) + '.', pid, 'good');
    } else {
      s.dec = 2;
      log(G, 'Holo-Decoy wraps itself in a 2-point decoy layer.', pid, 'good');
    }
  }
  harmonize(m);
}
/* ---------- phases ---------- */
export async function armStandby(G, pid) {
  const P = G[pid],
    m = P.pri;
  if (!m) return;
  harmonize(m);
  for (let i = 0; i < m.A.length; i++) {
    const s = m.A[i];
    if (!s || s.integ <= 0) continue;
    const ax = axOf(s);
    if (ax === 'bionanite' && s.integ < s.max) {
      s.integ++;
      log(G, 'Bio-Nanite Weave knits +1 integrity.', pid, 'good');
    }
    if (ax === 'plasma') {
      s.integ--;
      log(G, 'Transient Plasma Screen decays: −1 integrity.', pid);
      if (s.integ <= 0) {
        await breakPlate(G, pid, { t: 'A', i }, null, { noShock: 1 });
        if (!P.pri) return;
      }
    }
    if (ax === 'blackout') {
      const w = m.W.find((w) => w && w.up) || m.S.find((q) => q && q.up);
      if (w) {
        w.up = false;
        log(G, 'Blackout Stealth Weave re-cloaks one of your modules.', pid, 'good');
      }
    }
  }
}
export async function armEnd(G, pid) {
  const P = G[pid],
    m = P.pri,
    O = OPP(pid);
  if (m) {
    const h = stand(m, 'hopper');
    if (h && m.A.length >= 2) {
      let j = m.A.findIndex((q, k) => k !== h.i && q && q.integ > 0);
      if (j < 0) j = m.A.findIndex((q, k) => k !== h.i);
      if (j >= 0) {
        const t = m.A[h.i];
        m.A[h.i] = m.A[j];
        m.A[j] = t;
        log(G, 'Frequency-Hopper Shield swaps bays.', pid);
      }
    }
  }
  const om = G[O].pri;
  if (om) {
    for (let i = 0; i < om.A.length; i++) {
      const s = om.A[i];
      if (s && s.integ > 0 && s.pod != null && G.turn > s.pod) {
        log(G, 'Drop-Pod Aegis burns out.', O);
        await breakPlate(G, O, { t: 'A', i }, null, { noShock: 1 });
      }
    }
  }
  for (const x of ['p', 'e']) {
    const Q = G[x].loopQ || [];
    G[x].loopQ = [];
    for (const id of Q) {
      const nid = plusCard(id);
      log(G, nm(id) + ' is hauled back into your hand (+1 NRG).', x, 'good');
      await toHand(G, x, nid, 'Salvage loop');
    }
  }
}
/* ---------- passives used by the engine ---------- */
export function armCostMod(G, pid, m, c, cost) {
  if (c.tier === 3 && stand(m, 'siege')) cost = Math.max(0, cost - 1);
  return cost;
}
/* ---------- activated (MAIN) abilities ---------- */
export const AXA = {
  jettison: {
    label: 'JETTISON',
    can: (G, pid, i, s) => {
      const m = G[pid].pri;
      return m.reboot ? 'Not while rebooting' : m.st.heat > 0 || m.st.stun.some((x) => x.t === 'W') ? null : 'No HEAT LOCK or weapon stun to cure';
    },
    fn: async (G, pid, i, s) => {
      const m = G[pid].pri;
      m.st.heat = 0;
      m.st.stun = m.st.stun.filter((x) => x.t !== 'W');
      log(G, 'Jettison Carbon Slats blown clear: HEAT LOCK and weapon stun purged.', pid, 'good');
      await breakPlate(G, pid, { t: 'A', i }, null, { noShock: 1 });
    },
  },
  mend: {
    label: 'MEND WEAPONS',
    can: (G, pid, i, s) => {
      const m = G[pid].pri;
      return s.integ < 2 ? 'Needs 2+ integrity' : m.W.some((w) => w && w.dur < w.max) ? null : 'Every barrel is full';
    },
    fn: async (G, pid, i, s) => {
      const m = G[pid].pri;
      s.integ--;
      let n = 0;
      m.W.forEach((w) => {
        if (w && w.dur < w.max) {
          w.dur++;
          n++;
        }
      });
      log(G, 'Ordnance-Mend Plating feeds ' + n + ' barrel' + (n === 1 ? '' : 's') + ' +1 durability.', pid, 'good');
    },
  },
};
export function armAct(G, pid, i) {
  const m = G[pid].pri,
    s = m && m.A[i];
  if (!s || s.integ <= 0) return null;
  const a = AXA[axOf(s)];
  return a
    ? { label: a.label, why: G.phase !== 'MAIN' || G.active !== pid ? 'MAIN phase only' : a.can(G, pid, i, s), fn: () => a.fn(G, pid, i, s) }
    : null;
}
export async function runArmAct(G, pid, i) {
  const a = armAct(G, pid, i);
  if (!a || a.why) return { ok: false, why: a ? a.why : 'No action' };
  await a.fn();
  await G.fx('install', { pid, t: 'A', i, id: G[pid].pri.A[i] ? G[pid].pri.A[i].cid : null, up: true });
  return { ok: true };
}
