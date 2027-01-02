import { LG_BAN, PFX, costliestW, retargetPlate } from './protocols.js';
import { CHARGING, addAura, charging, drain, log, nm, stunned } from './state.js';
import { C, OPP } from './cards.js';
import { brand, hullHit } from './damage.js';
import { afterAttack, canMelee } from './attack.js';
import { aimable, stand, stunPush, wCover } from './armor.js';
import { drawCards, salvage } from './turn.js';
import { CFX } from './commands.js';

/* ===================== EXPANSION: IRON DAWN ===================== */
export function cleanse(m) {
  m.st.heat = 0;
  m.st.stun = [];
  m.st.corr = null;
  m.st.cryo = 0;
}
export function recloak(m) {
  ['W', 'A', 'S'].forEach((t) =>
    m[t].forEach((x) => {
      if (x) x.up = false;
    }),
  );
}
export const defRun = (G, p) => {
  const m = G[p].pri;
  return !m.S.some((x) => !x) && m.hull < m.maxHull * 0.75;
};
export const statusOn = (m) => m.st.heat > 0 || m.st.stun.length > 0 || !!m.st.corr || m.st.cryo > 0;
/* called once by initEngine: the module graph is cyclic, so the tables are filled after every module has loaded */
export function installExpansion() {
  Object.assign(PFX, {
    PROTO_60_REPAIR_SWARM: {
      run: {
        can: (G, p) => (G[p].pri.hull < G[p].pri.maxHull ? null : 'Hull is full'),
        ai: (G, p) => G[p].pri.maxHull - G[p].pri.hull >= 3,
        fn: (G, p) => {
          const m = G[p].pri,
            h = Math.min(3, m.maxHull - m.hull);
          m.hull += h;
          log(G, 'Repair Swarm: +' + h + ' hull.', p);
        },
      },
      set: {
        trig: 'ON_ARMOR_BREACHED',
        elig: (G, o) => G[o].pri && G[o].pri.hull < G[o].pri.maxHull,
        fn: (G, o) => {
          const m = G[o].pri,
            h = Math.min(2, m.maxHull - m.hull);
          m.hull += h;
          log(G, 'Repair Swarm patches ' + h + ' hull behind the broken plate.', o, 'good');
        },
      },
    },
    PROTO_61_GROUNDING_SPIKE: {
      run: {
        ai: (G, p) => G[OPP(p)].pri && G[OPP(p)].pri.hull <= 4,
        fn: async (G, p) => {
          log(G, 'Grounding Spike: 2 PIERCE.', p);
          await hullHit(G, OPP(p), 2, { pierce: 1, src: 'proto' });
          await afterAttack(G, p);
        },
      },
      set: {
        elig: (G, o, x) => x.fam === 'eng',
        fn: (G, o, x) => {
          x.reduce = (x.reduce || 0) + 2;
          log(G, 'Grounding Spike bleeds 2 off the beam.', o, 'good');
        },
      },
    },
    PROTO_62_GHOST_STEP: {
      run: {
        ai: defRun,
        fn: (G, p) => {
          recloak(G[p].pri);
          log(G, 'Ghost Step: every module slips back into stealth.', p);
        },
      },
      set: {
        elig: (G, o, x) => !x.pierce,
        fn: (G, o, x) => {
          x.ghost50 = true;
          log(G, 'Ghost Step: the targeting radar gets at least 3 safe sectors of 6.', o, 'good');
        },
      },
    },
    PROTO_63_BARRIER_LATTICE: {
      run: {
        ai: defRun,
        fn: (G, p) => {
          addAura(G[p], 'guard', 2, { v: 2 });
          log(G, 'Barrier Lattice: −2 on every attack until your next turn.', p);
        },
      },
      set: {
        elig: () => true,
        fn: (G, o, x) => {
          x.barrier = (x.barrier || 0) + 3;
          log(G, 'Barrier Lattice: a 3-point barrier rises.', o, 'good');
        },
      },
    },
    PROTO_64_KILL_SWITCH: {
      run: {
        can: (G, p) => (G[OPP(p)].pri ? null : 'No enemy Primary'),
        ai: (G, p) => G[OPP(p)].pri && G[OPP(p)].pri.nrg >= 4 && !charging(G, OPP(p)),
        fn: (G, p) => {
          const em = G[OPP(p)].pri;
          const d = drain(em, 3);
          const w = costliestW(em);
          if (w >= 0) stunPush(G, em, { t: 'W', i: w, n: 1 });
          log(G, d ? 'Kill Switch: drains ' + d + ' and jams their heaviest barrel.' : 'Kill Switch: jams their heaviest barrel, and drains nothing.', p);
        },
      },
      set: {
        trig: 'ON_OPPONENT_STANDBY',
        elig: (G, o, x) => G[x.target].pri && G[x.target].pri.nrg >= 6 && !charging(G, x.target),
        fn: (G, o, x) => {
          drain(G[x.target].pri, 3);
          log(G, 'Reactor Kill Switch drains 3 at their standby.', o, 'good');
        },
      },
    },
    PROTO_65_BERSERK: {
      run: {
        ai: (G, p) => G[p].pri.W.some((w) => w) && !G[p].pri.reboot,
        fn: (G, p) => {
          addAura(G[p], 'dmgUp', 1, { v: 2 });
          log(G, 'Berserk: +2 per shot this turn.', p);
        },
      },
      set: {
        trig: 'ON_ARMOR_BREACHED',
        elig: () => true,
        fn: (G, o) => {
          addAura(G[o], 'dmgUp', 2, { v: 2 });
          log(G, 'Berserk Protocol: your next attack hits +2 per shot.', o, 'good');
        },
      },
    },
    PROTO_66_MAG_DEFLECTOR: {
      run: {
        can: (G, p) => (G[p].pri.W.some((w) => w && w.dur < w.max) ? null : 'Every barrel is full'),
        ai: (G, p) => G[p].pri.W.some((w) => w && w.dur <= 1),
        fn: (G, p) => {
          G[p].pri.W.forEach((w) => {
            if (w) w.dur = Math.min(w.max, w.dur + 2);
          });
          log(G, 'Magnetic Deflector recharges the racks: +2 rounds.', p);
        },
      },
      set: {
        elig: (G, o, x) => x.fam === 'bal',
        fn: (G, o, x) => {
          x.reduce = (x.reduce || 0) + 2;
          log(G, 'Magnetic Deflector bends the round: −2.', o, 'good');
        },
      },
    },
    PROTO_67_CRYO_TRAP: {
      run: {
        can: (G, p) => (G[OPP(p)].pri ? null : 'No enemy Primary'),
        ai: (G, p) => G[OPP(p)].pri && G[OPP(p)].pri.reboot,
        fn: async (G, p) => {
          log(G, 'Cryo Snare fires.', p);
          await brand(G, OPP(p), 'eng', { forced: 1 });
        },
      },
      set: {
        elig: () => true,
        fn: async (G, o, x) => {
          x.reduce = (x.reduce || 0) + 1;
          log(G, 'Cryo Snare grips the attacker.', o, 'good');
          await brand(G, x.att, 'eng', { src: 'cryo' });
        },
      },
    },
    PROTO_68_SCRAP_MAGNET: {
      run: {
        can: (G, p) => (G[p].grave.some((id) => ['weapon', 'armor'].includes(C(id).type) && !C(id).pseudo) ? null : 'Nothing to retrieve'),
        ai: (G, p) => G[p].hand.length < 5,
        fn: (G, p) => {
          const id = salvage(G[p], G);
          log(G, 'Scrap Magnet: ' + nm(id) + ' back to hand.', p);
        },
      },
      set: {
        elig: (G, o, x) => !!x.wslot && x.wslot.dur > 1 && !wCover(G, x.att),
        fn: (G, o, x) => {
          const n = Math.min(2, x.wslot.dur - 1);
          x.wslot.dur -= n;
          log(G, 'Scrap Magnet tears ' + n + ' rounds out of the firing barrel.', o, 'good');
        },
      },
    },
    PROTO_69_ADRENAL_SURGE: {
      run: {
        can: (G, p) => (G[p].pri.nrg < G[p].pri.maxNrg ? null : 'Reactor is full'),
        ai: (G, p) => G[p].pri.nrg <= G[p].pri.maxNrg - 4,
        fn: (G, p) => {
          const m = G[p].pri,
            g = Math.max(0, Math.min(4, m.maxNrg - m.nrg));
          m.nrg += g;
          log(G, 'Adrenal Surge: +' + g + ' NRG.', p);
        },
      },
      set: {
        trig: 'ON_LETHAL_DAMAGE',
        elig: () => true,
        fn: (G, o) => {
          G[o].pri.hull = 2;
          log(G, 'ADRENAL SURGE! The frame refuses to fall — 2 hull left.', o, 'good');
        },
      },
    },
    PROTO_70_SENSOR_GHOST: {
      run: {
        ai: defRun,
        fn: (G, p) => {
          addAura(G[OPP(p)], 'blind', 2);
          log(G, 'Sensor Ghost: enemy radar reads nothing.', p);
        },
      },
      set: {
        elig: (G, o, x) => aimable(G[o].pri).length >= 2 && !x.pierce,
        fn: async (G, o, x) => {
          await retargetPlate(G, o, G[o].pri, x);
          log(G, 'Sensor Ghost: the shot loses its lock.', o, 'good');
        },
      },
    },
    PROTO_71_HAMMER_PROTOCOL: {
      run: {
        can: (G, p) => (canMelee(G[p].pri, G[p]) ? null : 'No melee in Aegis'),
        ai: (G, p) => !G[p].pri.W.some((w) => w),
        fn: (G, p) => {
          addAura(G[p], 'fistFree', 1);
          log(G, 'Hammer Protocol: Basic Melee Strike +2 and free this turn.', p);
        },
      },
      set: {
        elig: (G, o, x) => x.fam === 'mel',
        fn: (G, o, x) => {
          x.counterBattery = (x.counterBattery || 0) + 3;
          log(G, 'Hammer Protocol primes a 3-point counterblow.', o, 'good');
        },
      },
    },
    PROTO_72_SIPHON_NET: {
      run: {
        can: (G, p) => (charging(G, OPP(p)) ? CHARGING : G[OPP(p)].pri && G[OPP(p)].pri.nrg > 0 ? null : 'Enemy reactor is dry'),
        ai: (G, p) => G[OPP(p)].pri && G[OPP(p)].pri.nrg >= 3,
        fn: (G, p) => {
          const m = G[p].pri,
            em = G[OPP(p)].pri;
          const d = drain(em, 3);
          m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + d));
          log(G, 'Siphon Net steals ' + d + ' NRG.', p);
        },
      },
      set: {
        elig: (G, o, x) => x.fam === 'eng',
        fn: (G, o, x) => {
          x.void = true;
          x.voidWhy = 'Siphon Net';
          const m = G[o].pri;
          m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 2));
          log(G, 'Siphon Net swallows the beam: +2 NRG.', o, 'good');
        },
      },
    },
    PROTO_73_PLATE_FORGE: {
      run: {
        can: (G, p) => (G[p].pri.A.some((s) => s && s.integ > 0 && s.integ < s.max) ? null : 'No damaged plate'),
        ai: (G, p) => G[p].pri.A.filter((s) => s && s.integ > 0 && s.integ < s.max).length >= 2,
        fn: (G, p) => {
          let n = 0;
          G[p].pri.A.forEach((s) => {
            if (s && s.integ > 0 && s.integ < s.max) {
              s.integ++;
              n++;
            }
          });
          log(G, 'Plate Forge: ' + n + ' plates +1.', p);
        },
      },
      set: {
        trig: 'ON_ARMOR_BREACHED',
        elig: (G, o, x) => !x.noAttack && x.spill > 0,
        fn: (G, o, x) => {
          const k = Math.min(3, x.spill);
          x.spill -= k;
          log(G, 'Plate Forge absorbs ' + k + ' of the spillover.', o, 'good');
        },
      },
    },
    PROTO_74_COUNTER_BURST: {
      run: {
        can: (G, p) => (G[p].hand.length < 10 ? null : 'Hand is full'),
        ai: (G, p) => G[p].hand.length <= 4,
        fn: async (G, p) => {
          log(G, 'Countermeasure Burst: draw 1.', p);
          await drawCards(G, p, 1, 'proto');
        },
      },
      set: {
        elig: (G, o, x) => x.shots > 1,
        fn: (G, o, x) => {
          x.pdCut = (x.pdCut || 0) + 2;
          log(G, 'Countermeasure Burst: −2 on every incoming shot.', o, 'good');
        },
      },
    },
    PROTO_75_THERMAL_LANCE: {
      run: {
        can: (G, p) => (G[OPP(p)].pri ? null : 'No enemy Primary'),
        ai: (G, p) => true,
        fn: async (G, p) => {
          log(G, 'Thermal Lance Uplink: 4 PIERCE.', p);
          await hullHit(G, OPP(p), 4, { pierce: 1, src: 'proto' });
          await afterAttack(G, p);
        },
      },
      set: {
        trig: 'ON_OPPONENT_STANDBY',
        elig: (G, o, x) => !!G[x.target].pri,
        fn: async (G, o, x) => {
          log(G, 'Thermal Lance Uplink fires at their standby: 2 PIERCE.', o, 'good');
          await hullHit(G, x.target, 2, { pierce: 1, src: 'proto' });
        },
      },
    },
    PROTO_76_FORTRESS_MODE: {
      run: {
        ai: (G, p) => G[p].pri.hull < G[p].pri.maxHull * 0.6,
        fn: (G, p) => {
          addAura(G[p], 'guard', 2, { v: 3 });
          log(G, 'Fortress Mode: −3 on every attack until your next turn.', p);
        },
      },
      set: {
        elig: () => true,
        fn: (G, o, x) => {
          x.reduce = (x.reduce || 0) + 3;
          x.barrier = (x.barrier || 0) + 2;
          log(G, 'Fortress Mode: −3 and a 2-point barrier.', o, 'good');
        },
      },
    },
    PROTO_77_PHANTOM_MIRROR: {
      run: {
        ai: defRun,
        fn: (G, p) => {
          recloak(G[p].pri);
          addAura(G[OPP(p)], 'blind', 4);
          log(G, 'Phantom Mirror: modules re-cloaked, enemy radar blinded.', p);
        },
      },
      set: {
        elig: () => true,
        fn: (G, o, x) => {
          x.void = true;
          x.voidWhy = 'Phantom Mirror';
          x.counterBattery = (x.counterBattery || 0) + 2;
          log(G, 'Phantom Mirror: the strike hits a mirage — 2 PIERCE back.', o, 'good');
        },
      },
    },
    PROTO_78_OVERCLOCK_CASCADE: {
      run: {
        can: (G, p) => (G[p].pri.reboot ? 'Weapons are offline' : null),
        ai: (G, p) => G[p].pri.W.filter((w) => w).length >= 2 && G[p].pri.nrg <= 7,
        fn: (G, p) => {
          addAura(G[p], 'freeFire', 1);
          log(G, 'Overclock Cascade: every weapon fires free this turn.', p);
        },
      },
      set: {
        trig: 'ON_LETHAL_DAMAGE',
        elig: () => true,
        fn: (G, o) => {
          const m = G[o].pri;
          m.hull = 1;
          m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 5));
          log(G, 'OVERCLOCK CASCADE! Survives at 1 hull, +5 NRG.', o, 'good');
        },
      },
    },
    PROTO_79_FIELD_MEDIC: {
      run: {
        can: (G, p) => (statusOn(G[p].pri) ? null : 'No status to cleanse'),
        ai: (G, p) => statusOn(G[p].pri),
        fn: (G, p) => {
          cleanse(G[p].pri);
          log(G, 'Field Medic: every status cleansed.', p);
        },
      },
      set: {
        trig: 'ON_HEAT_LOCK',
        elig: () => true,
        fn: (G, o, x) => {
          x.quench = true;
          log(G, 'Field Medic Routine cancels the Heat Lock.', o, 'good');
        },
      },
    },
    PROTO_80_DECOY_BEACON: {
      run: {
        ai: defRun,
        fn: (G, p) => {
          addAura(G[p], 'guardOnce', 2, { v: 4 });
          log(G, 'Decoy Beacon: the next attack on you loses 4.', p);
        },
      },
      set: {
        elig: () => true,
        fn: (G, o, x) => {
          x.reduce = (x.reduce || 0) + 2;
          log(G, 'Decoy Beacon pulls the shot wide: −2.', o, 'good');
        },
      },
    },
    PROTO_81_COOK_OFF: {
      run: {
        can: (G, p) => (G[p].pri.W.some((w) => w && w.dur > 1) ? null : 'Needs a barrel with 2+ rounds'),
        ai: (G, p) => G[OPP(p)].pri && G[OPP(p)].pri.hull <= 3,
        fn: async (G, p) => {
          const w = G[p].pri.W.find((w) => w && w.dur > 1);
          w.dur = 1;
          log(G, 'Ammo Cook-Off: ' + nm(w.cid) + ' burns its rack — 3 PIERCE.', p);
          await hullHit(G, OPP(p), 3, { pierce: 1, src: 'proto' });
          await afterAttack(G, p);
        },
      },
      set: {
        elig: (G, o, x) => x.fam === 'bal',
        fn: async (G, o, x) => {
          x.reduce = (x.reduce || 0) + 1;
          log(G, 'Ammo Cook-Off: the round detonates in its own barrel.', o, 'good');
          await hullHit(G, x.att, 2, { pierce: 1, src: 'proto' });
        },
      },
    },
    PROTO_82_REACTOR_BLEED: {
      run: {
        can: (G, p) => (!G[OPP(p)].pri ? 'No enemy Primary' : charging(G, OPP(p)) ? CHARGING : null),
        ai: (G, p) => G[OPP(p)].pri.nrg >= 9,
        fn: (G, p) => {
          G[OPP(p)].tax += 2;
          log(G, 'Reactor Bleed: their next recharge is taxed 2.', p);
        },
      },
      set: {
        trig: 'ON_OPPONENT_STANDBY',
        elig: (G, o, x) => G[x.target].pri && G[x.target].pri.nrg >= 4 && !charging(G, x.target),
        fn: (G, o, x) => {
          drain(G[x.target].pri, 2);
          log(G, 'Reactor Bleed taxes 2 NRG at their standby.', o, 'good');
        },
      },
    },
    PROTO_83_LOCKDOWN_GRID: {
      run: {
        can: (G, p) => (G[OPP(p)].pri ? null : 'No enemy Primary'),
        ai: (G, p) => G[OPP(p)].pri && G[OPP(p)].pri.stance === 'aegis',
        fn: (G, p) => {
          G[OPP(p)].pri.st.lock = 2;
          log(G, 'Lockdown Grid: their stance is frozen for 2 turns.', p);
        },
      },
      set: {
        trig: 'ON_OPPONENT_STANDBY',
        elig: (G, o, x) => !!G[x.target].pri,
        fn: (G, o, x) => {
          const tm = G[x.target].pri;
          if (stand(tm, 'gyro')) return log(G, 'Lockdown Grid fails: gyro-stabilized.', o);
          tm.st.lock = Math.max(1, tm.st.lock);
          log(G, 'Lockdown Grid: their stance controls are locked this turn.', o, 'good');
        },
      },
    },
    PROTO_84_KINETIC_MIRROR: {
      run: {
        ai: (G, p) => G[p].hand.length <= 4,
        fn: async (G, p) => {
          const m = G[p].pri;
          m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 1));
          log(G, 'Kinetic Mirror: +1 NRG, draw 1.', p);
          await drawCards(G, p, 1, 'proto');
        },
      },
      set: {
        elig: (G, o, x) => x.fam === 'mel' || x.fam === 'bal',
        fn: (G, o, x) => {
          x.reduce = (x.reduce || 0) + 1;
          x.counterBattery = (x.counterBattery || 0) + 2;
          log(G, 'Kinetic Mirror: −1, and 2 PIERCE back.', o, 'good');
        },
      },
    },
    /* ---- disruption protocols: switch off one bay, one weapon family, armor, Orders, the Ultimate or the systems ---- */
    PROTO_87_BAY_LOCKOUT: {
      run: {
        can: (G, p) => {
          const em = G[OPP(p)].pri;
          return em && em.W.some((w, i) => w && !stunned(em, 'W', i)) ? null : 'No enemy weapon bay to lock';
        },
        ai: (G, p) => {
          const em = G[OPP(p)].pri;
          return !!em && !em.reboot && em.W.some((w, i) => w && !stunned(em, 'W', i));
        },
        fn: (G, p) => {
          const em = G[OPP(p)].pri;
          let bi = -1,
            bv = -1;
          em.W.forEach((w, i) => {
            if (w && !stunned(em, 'W', i)) {
              const c = C(w.cid),
                v = c.dmg * c.shots + (c.pierce ? 3 : 0);
              if (v > bv) {
                bv = v;
                bi = i;
              }
            }
          });
          em.st.stun.push({ t: 'W', i: bi, n: 2 });
          log(
            G,
            'Bay Lockout: weapon bay ' + (bi + 1) + (em.W[bi].up ? ' (' + nm(em.W[bi].cid) + ')' : '') + ' is locked for their next 2 turns.',
            p,
          );
        },
      },
      set: {
        elig: (G, o, x) => x.kind === 'w' && x.wi != null && !!G[x.att].pri && !!G[x.att].pri.W[x.wi],
        fn: (G, o, x) => {
          x.reduce = (x.reduce || 0) + 2;
          G[x.att].pri.st.stun.push({ t: 'W', i: x.wi, n: 2 });
          log(G, 'Bay Lockout: the firing bay seizes — −2 now, locked through their next turn.', o, 'good');
        },
      },
    },
    PROTO_88_KINETIC_EMBARGO: LG_BAN('bal'),
    PROTO_89_ARC_DAMPER: LG_BAN('eng'),
    PROTO_90_BLADE_ARREST: LG_BAN('mel'),
    PROTO_91_PLATE_CLAMP: {
      run: {
        can: (G, p) => (G[OPP(p)].pri ? null : 'No enemy Primary'),
        ai: (G, p) => {
          const em = G[OPP(p)].pri;
          return !!em && (em.reboot || em.A.some((s) => !s));
        },
        fn: (G, p) => {
          addAura(G[OPP(p)], 'noArmor', 2);
          log(G, 'Plate Clamp: the enemy cannot install armor or lay overlays next turn.', p);
        },
      },
      set: {
        trig: 'ON_OPPONENT_STANDBY',
        elig: (G, o, x) => {
          const em = G[x.target].pri;
          return !!em && (em.reboot || em.A.some((s) => !s));
        },
        fn: (G, o, x) => {
          addAura(G[x.target], 'noArmor', 1);
          log(G, 'Plate Clamp springs: no armor installs this turn.', o, 'good');
        },
      },
    },
    PROTO_92_OVERDRIVE_JAMMER: {
      run: {
        can: (G, p) => (G[OPP(p)].pri ? null : 'No enemy Primary'),
        ai: (G, p) => {
          const em = G[OPP(p)].pri;
          return !!em && !em.ultUsed && (em.od || em.hull <= em.maxHull * 0.45);
        },
        fn: (G, p) => {
          addAura(G[OPP(p)], 'noUlt', 4);
          log(G, 'Overdrive Jammer: their Ultimate is jammed for 2 turns.', p);
        },
      },
      set: {
        trig: 'ON_OPPONENT_STANDBY',
        elig: (G, o, x) => {
          const em = G[x.target].pri;
          return !!em && em.od && !em.ultUsed;
        },
        fn: (G, o, x) => {
          addAura(G[x.target], 'noUlt', 1);
          log(G, 'Overdrive Jammer springs: no Ultimate this turn.', o, 'good');
        },
      },
    },
    PROTO_93_COMMAND_SCRAMBLER: {
      run: {
        can: (G, p) => (G[OPP(p)].pri ? null : 'No enemy Primary'),
        ai: (G, p) => G[OPP(p)].hand.some((id) => C(id).type === 'mech'),
        fn: (G, p) => {
          addAura(G[OPP(p)], 'noCmd', 2);
          log(G, 'Command Scrambler: the enemy cannot issue Orders next turn.', p);
        },
      },
      set: {
        trig: 'ON_OPPONENT_STANDBY',
        elig: (G, o, x) => G[x.target].hand.some((id) => C(id).type === 'mech'),
        fn: (G, o, x) => {
          addAura(G[x.target], 'noCmd', 1);
          log(G, 'Command Scrambler springs: their Orders are scrambled this turn.', o, 'good');
        },
      },
    },
    PROTO_94_SYSTEM_BLACKOUT: {
      run: {
        can: (G, p) => {
          const em = G[OPP(p)].pri;
          return em && em.S.some((s) => s) ? null : 'No enemy systems';
        },
        ai: (G, p) => {
          const em = G[OPP(p)].pri;
          return !!em && em.S.filter((s) => s).length >= 2;
        },
        fn: (G, p) => {
          const em = G[OPP(p)].pri;
          let n = 0;
          em.S.forEach((s, i) => {
            if (s && !stunned(em, 'S', i)) {
              em.st.stun.push({ t: 'S', i, n: 1 });
              n++;
            }
          });
          log(G, 'System Blackout: ' + n + ' enemy system bay' + (n === 1 ? '' : 's') + ' dark through their next turn.', p);
        },
      },
      set: {
        trig: 'ON_OPPONENT_STANDBY',
        elig: (G, o, x) => {
          const em = G[x.target].pri;
          return !!em && em.S.filter((s) => s).length >= 2;
        },
        fn: (G, o, x) => {
          const em = G[x.target].pri;
          em.S.forEach((s, i) => {
            if (s && !stunned(em, 'S', i)) em.st.stun.push({ t: 'S', i, n: 1 });
          });
          log(G, 'System Blackout springs: their systems are dark this turn.', o, 'good');
        },
      },
    },
    PROTO_85_SIGNAL_HIJACK: {
      run: {
        can: (G, p) => (G[OPP(p)].hand.length ? null : 'Enemy hand is empty'),
        ai: (G, p) => G[OPP(p)].hand.length >= 3,
        fn: async (G, p) => {
          const E = G[OPP(p)];
          if (!E.hand.length) return;
          let k = 0;
          if (E.hand.length > 1 && !G.sim) {
            const ch = await G.ctl[p].decide(G, p, 'pickHandCard', { target: OPP(p), count: E.hand.length, cid: 'PROTO_85_SIGNAL_HIJACK' });
            if (Number.isInteger(ch) && ch >= 0 && ch < E.hand.length) k = ch;
          }
          const id = E.hand.splice(k, 1)[0];
          E.grave.push(id);
          log(G, 'Signal Hijack: the enemy scraps ' + nm(id) + ' from hand.', p);
          await drawCards(G, p, 1, 'proto');
        },
      },
      set: {
        trig: 'ON_OPPONENT_STANDBY',
        elig: (G, o, x) => G[x.target].hand.length > 0,
        fn: async (G, o, x) => {
          const E = G[x.target];
          if (!E.hand.length) return;
          let k = 0;
          if (E.hand.length > 1 && !G.sim) {
            const ch = await G.ctl[o].decide(G, o, 'pickHandCard', { target: x.target, count: E.hand.length, cid: 'PROTO_85_SIGNAL_HIJACK' });
            if (Number.isInteger(ch) && ch >= 0 && ch < E.hand.length) k = ch;
          }
          const id = E.hand.splice(k, 1)[0];
          E.grave.push(id);
          log(G, 'Signal Hijack: ' + (x.target === 'p' ? 'you scrap ' : 'they scrap ') + nm(id) + ' from hand.', o, 'good');
        },
      },
    },
    PROTO_86_VANGUARD_RALLY: {
      run: {
        ai: (G, p) => G[p].pri.maxHull - G[p].pri.hull >= 3 && G[p].pri.W.some((w) => w),
        fn: (G, p) => {
          const m = G[p].pri,
            h = Math.min(3, m.maxHull - m.hull);
          m.hull += h;
          addAura(G[p], 'dmgUp', 1, { v: 1 });
          log(G, 'Vanguard Rally: +' + h + ' hull, +1 per shot this turn.', p);
        },
      },
      set: {
        trig: 'ON_MECH_DESTROYED',
        elig: () => true,
        fn: async (G, o) => {
          log(G, 'Vanguard Rally: the fallen frame calls in 2 cards.', o, 'good');
          await drawCards(G, o, 2, 'proto');
        },
      },
    },
  });
  Object.assign(CFX, {
    CMD_40_OVERWATCH: {
      ai: (G, p, ctx, e) => e.inc >= 3,
      fn: (G, p, ctx) => {
        ctx.counterBattery = (ctx.counterBattery || 0) + 3;
        log(G, 'Overwatch: 3 PIERCE will answer this attack.', p, 'good');
      },
    },
    CMD_41_HARDLIGHT: {
      ai: (G, p, ctx, e) => e.toHull >= 2,
      fn: (G, p, ctx) => {
        ctx.reduce = (ctx.reduce || 0) + 3;
        log(G, 'Hardlight Bulwark: −3 on the incoming attack.', p, 'good');
      },
    },
    CMD_42_PHASE_STEP: {
      can: (G, p, ctx) => (ctx && ctx.pierce ? 'Cannot dodge a PIERCE strike' : null),
      ai: (G, p, ctx, e) => e.lethal || e.toHull >= 5,
      fn: (G, p, ctx) => {
        ctx.ghost50 = true;
        log(G, 'Phase Step: the targeting radar gets at least 3 safe sectors of 6.', p, 'good');
      },
    },
    CMD_43_REACTOR_SPIKE: {
      can: (G, p) => (G[p].pri.hull > 2 ? null : 'Hull too low'),
      ai: (G, p) => {
        const m = G[p].pri;
        return m.nrg <= 4 && m.hull > 8 && !m.reboot;
      },
      fn: (G, p) => {
        const m = G[p].pri;
        const g = Math.max(0, Math.min(4, m.maxNrg - m.nrg));
        m.nrg += g;
        m.hull = Math.max(1, m.hull - 2);
        log(G, 'Reactor Spike: +' + g + ' NRG, −2 hull.', p);
      },
    },
    CMD_44_ARMOR_LOCK: {
      can: (G, p) => (G[p].pri.A.some((s) => s && s.integ > 0 && s.integ < s.max) ? null : 'No damaged plate'),
      ai: (G, p) => G[p].pri.A.reduce((a, s) => a + (s && s.integ > 0 ? s.max - s.integ : 0), 0) >= 3,
      fn: (G, p) => {
        let n = 0;
        G[p].pri.A.forEach((s) => {
          if (s && s.integ > 0) {
            const g = Math.min(2, s.max - s.integ);
            s.integ += g;
            n += g;
          }
        });
        log(G, 'Armor Lockdown: ' + n + ' integrity restored.', p);
      },
    },
    CMD_45_HUNTER_MARK: {
      ai: (G, p) => !G[p].pri.reboot,
      fn: (G, p) => {
        addAura(G[p], 'dmgUp', 1, { v: 3 });
        log(G, "Hunter's Mark: +3 per shot this turn.", p);
      },
    },
    CMD_46_SYSTEM_CRASH: {
      can: (G, p) => (G[OPP(p)].pri && G[OPP(p)].pri.S.some((s) => s) ? null : 'No enemy system bay in use'),
      ai: (G, p) => G[OPP(p)].pri.S.filter((s) => s).length >= 2,
      fn: (G, p) => {
        const em = G[OPP(p)].pri;
        let n = 0;
        em.S.forEach((s, i) => {
          if (s && !stunned(em, 'S', i)) {
            stunPush(G, em, { t: 'S', i, n: 1 });
            n++;
          }
        });
        log(G, 'System Crash: ' + n + ' enemy system bays go dark.', p);
      },
    },
    CMD_47_RESUPPLY_DROP: {
      can: (G, p) => (G[p].hand.length < 9 ? null : 'Hand is full'),
      ai: (G, p) => G[p].hand.length <= 4,
      fn: async (G, p) => {
        log(G, 'Resupply Drop: draw 2.', p);
        await drawCards(G, p, 2, 'cmd');
      },
    },
    CMD_48_COOLANT_FLUSH: {
      can: (G, p) => (statusOn(G[p].pri) || G[p].pri.nrg < G[p].pri.maxNrg ? null : 'Nothing to flush'),
      ai: (G, p) => statusOn(G[p].pri),
      fn: (G, p) => {
        const m = G[p].pri;
        cleanse(m);
        m.nrg = Math.max(m.nrg, Math.min(m.maxNrg, m.nrg + 1));
        log(G, 'Coolant Flush: statuses purged, +1 NRG.', p);
      },
    },
    CMD_49_SALVO_PRIMER: {
      can: (G, p) => (G[p].pri.W.some((w) => w && w.dur < w.max) ? null : 'Every barrel is full'),
      ai: (G, p) => G[p].pri.W.some((w) => w && w.dur <= 1),
      fn: (G, p) => {
        G[p].pri.W.forEach((w) => {
          if (w) w.dur = Math.min(w.max, w.dur + 1);
        });
        log(G, 'Salvo Primer: +1 round in every rack.', p);
      },
    },
  });
}
