/* Card faces and the large detail view. */
import { CORE } from './logo.js';
import { C, CMDS, FAMS, cardLv, maxCopies } from '../engine/index.js';
import { K, N, T, X, dialog, esc, ic, isAr } from './core.js';
import { packed } from './packs.js';
export const TIC = { mech: 'mech', weapon: 'swords', armor: 'shield', system: 'gear', protocol: 'hex' };
export const FIC = { bal: 'bullet', eng: 'bolt', mel: 'sword' };
/* every card has one tall picture, paint/<id>.webp, and a small copy of it in paint/t/. Cards listed in data/temp-art.json
   still carry a picture drawn in code: put a new file with the same name there and it is used everywhere. */
const base = (id) => { const b = String(id).replace(/\+\d*$/, ''), c = C(id); return b === 'x_fist' ? 'w_breaker_fist' : c && c.pseudo ? 'a_titanium' : b; };
export const face = (id) => `art/${id}.webp`;
export const scene = (id) => { const b = base(id); return (b[0] !== 'm' && packed.get(b)) || `paint/${b}.webp`; };
const web = !window.desktop; // in a browser the table and the hand use the small copies, so a match starts fast
export const art = (id) => packed.get(base(id)) || `paint/t/${base(id)}.webp`;
/* Pictures drawn large. The original a mech was painted at is paint/x/<id>.webp (1536 wide); paint/<id>.webp is the 768 copy of a mech and
   paint/l/<id>.webp that of any other card. large() lays the one that suits the screen over the copy already used there (low), so the place fills
   at once, sharpens when the file arrives, and stays as it was if a file is missing. px: how many screen pixels wide it is drawn; left out: very large */
export const full = (id) => `paint/x/${base(id)}.webp`;
export const large = (id, low = scene(id), px = 9999) => { const b = base(id), m = b.startsWith('m_'); return [m ? (px > 600 ? full(id) : `paint/${b}.webp`) : `paint/l/${b}.webp`, low].filter((x, i, a) => a.indexOf(x) === i).map((x) => `url(${x})`).join(); };
export const pos = (id, on) => (SCENE[base(id)] || [40, 44])[on ? 1 : 0];
export function stats(c) {
  if (c.type === 'mech') return `<span data-k="hull">${ic('heart')}${c.hull}</span><span data-k="nrg">${ic('bolt')}${c.nrg}</span><span data-k="rch">${ic('reboot')}${c.rch}</span>`;
  if (c.type === 'weapon') return `<span data-k="dmg">${ic('burst')}${c.shots > 1 ? c.dmg + '×' + c.shots : c.dmg}</span><span data-k="nrg">${ic('bolt')}${c.cost}</span><span data-k="dur">${ic('bullet')}${c.dur}</span>`;
  if (c.type === 'armor') return `<span data-k="abs">${ic('shield')}${c.abs}</span>${c.plus ? `<span data-k="nrg">${ic('bolt')}+${c.plus}</span>` : ''}`;
  if (c.type === 'system') return `<span data-k="nrg">${ic('bolt')}${c.cost}</span>`;
  return `<span data-k="nrg">${ic('bolt')}${c.runCost ?? 0}</span>`;
}
export const pips = (c) => { const n = cardLv(c); return `<div class="c-lv l${n}">${'<i></i>'.repeat(n)}</div>`; };
export const tag = (c) => (c.type === 'mech' ? `${K('mech')} · ${K(c.frame)}` : c.type === 'weapon' ? `${K('weapon')} · ${K(c.fam)}${c.pierce ? ' · ' + T('اختراق', 'Pierce') : ''}` : c.type === 'armor' ? `${K('armor')} · ${K(c.family)}` : c.type === 'system' ? K('system') : K('protocol'));
/* the card face. Everything is sized in em (10em by 14em), so one face works from the table slot to the full-size view.
   o: cls, attrs, count, isNew, on (table version), s (the live copy on the table), pid + m (whose it is, for the live fire cost) */
/* anime scenes: how far down the tall picture the card's window sits, in the hand and on the table (0 top, 100 bottom) */
export const SCENE = { PROTO_07_EMERGENCY_CAP: [60, 60], PROTO_15_ABLATIVE_SNAP: [60, 60], PROTO_22_OPTIC_SMOKE: [50, 50], PROTO_23_IFF_SPOOF: [52, 52], PROTO_24_GUIDANCE_HIJACK: [52, 52], PROTO_36_SMOKE_GRID: [4, 4], PROTO_37_GRAVITY_SURGE: [58, 58], PROTO_40_REACTIVE_SPIKES: [52, 52], PROTO_48_TACTICAL_MISDIRECTION: [46, 46], PROTO_52_SHIELD_OVERCHARGE: [55, 55], PROTO_61_GROUNDING_SPIKE: [62, 62], PROTO_62_GHOST_STEP: [50, 50], PROTO_67_CRYO_TRAP: [62, 62], PROTO_74_COUNTER_BURST: [55, 55], PROTO_76_FORTRESS_MODE: [60, 60], PROTO_77_PHANTOM_MIRROR: [8, 8], PROTO_80_DECOY_BEACON: [58, 58], PROTO_84_KINETIC_MIRROR: [52, 52], PROTO_18_AEGIS_OVERCHARGE: [5, 5], PROTO_21_GHOST_PROTO: [12, 12], PROTO_38_SOLAR_FLARE: [4, 4], PROTO_81_COOK_OFF: [50, 50], PROTO_63_BARRIER_LATTICE: [8, 8], PROTO_13_NANO_HARDEN: [14, 14], CMD_07_EMERGENCY_CAPACITOR: [52, 52], CMD_41_HARDLIGHT: [10, 10], s_uplink: [12, 12], s_codebreaker: [56, 56], s_decoy: [20, 20], s_ghost: [20, 20], s_holo_double: [20, 20], s_datastream: [26, 26], s_scryer: [10, 10], s_stealth_shroud: [10, 10], s_bulwark_shield: [58, 58], s_screen: [60, 60], s_flare: [24, 24], s_tesla_coil: [20, 20], s_armory: [52, 52], w_void: [28, 28], w_smart_swarm: [30, 30], w_siege_mortar: [24, 24], w_mine_launcher: [30, 30], s_quartermaster: [55, 55], s_patch_drone: [30, 30], s_repair_rig_heavy: [34, 34], s_targeting: [34, 34], s_coolant_injector: [30, 30], m_ronin: [8, 8], m_bastion: [8, 8], m_wraith: [12, 20], m_titan: [6, 0], m_scout: [8, 8], m_juggernaut: [8, 8], m_sentinel: [8, 8], m_reaper: [8, 8], m_atlas: [8, 8], m_specter: [8, 8], m_valk: [16, 20], m_colossus: [8, 8], m_dynamo: [8, 8], m_forge: [8, 8], m_lantern: [8, 8], m_harbinger: [8, 8], m_anvil: [8, 8], m_corsair: [8, 8], m_goliath: [8, 8], m_leviathan: [38, 34], m_chimera: [8, 8], m_tempest: [8, 8], m_paladin: [8, 8], m_hyperion: [8, 8], m_zephyr: [8, 8], m_kestrel: [8, 8], m_rampart: [8, 8], m_shade: [8, 8], m_drover: [8, 8], m_lancer: [8, 8], m_halberd: [8, 8], m_mirage: [8, 8], m_furnace: [8, 8], m_cinder: [8, 8], m_glacier: [8, 8], m_oracle: [8, 8], m_warhound: [8, 8], m_sentry: [22, 18], m_viper: [8, 8], m_bastille: [8, 8], m_ember: [8, 8], m_marauder: [8, 8], m_wisp: [8, 8], m_ironclad: [8, 8], m_tyrant: [8, 8], m_nocturne: [8, 8], m_aegisprime: [8, 8], m_raptor: [8, 8], m_quarry: [8, 8], m_phantasm: [8, 8], m_herald: [8, 8], m_eclipse: [8, 8], m_veil: [8, 8], m_revenant: [8, 8], m_oblivion: [8, 8], m_eidolon: [8, 8], w_pulse: [30, 30], w_saber: [40, 40], w_nail: [48, 48], w_stinger: [30, 30], w_plasma: [30, 30], w_flak: [26, 26], w_arclight: [22, 22], w_railgun: [30, 30], w_lance: [30, 30], w_autocannon: [26, 26], w_rotary_cannon: [46, 50], a_fortress: [26, 30], PROTO_29_LAST_STAND: [30, 30] };
const TI = { mech: 'mech', armor: 'shield', system: 'battery', protocol: 'hex' }, RN = { Common: 1, Rare: 2, Epic: 3, Legendary: 4 };
/* lg: the card's type size in rem when it is drawn large (its picture is 9.9em wide). Up to 420 screen pixels the small copy is sharp enough */
export const pic = (id, on, small, lg) => { const low = small ? art(id) : scene(id), px = lg ? lg * 9.9 * parseFloat(getComputedStyle(document.documentElement).fontSize) * devicePixelRatio : 0; return `<i class="sc4 an" style="background-image:${px > 420 ? large(id, low, px) : `url(${low})`};background-position:50% ${pos(id, on)}%"></i>`; };
export const TRIG = { ON_ATTACK_DECLARED: ['عند إعلان هجوم', 'On attack declared'], ON_OPPONENT_STANDBY: ['مع بداية دور الخصم', 'On enemy standby'], ON_ENTER_REBOOT: ['عند إعادة التشغيل', 'On your reboot'], ON_LETHAL_DAMAGE: ['عند ضربة قاتلة', 'On a lethal hit'] };
/* no class on the perk's name: .pk is the shop pack's, and it pushed the text onto the figures. In card(), a text that may take three lines is
   drawn a little smaller (--t), so the third line ends above the figures */
const bodyOf = (id, c, i) => (c.type === 'mech' ? (c.perk ? `<b>${esc(TRAIT[c.trait][i])}</b> + <b>${esc(PERK[c.perk][i])}:</b> ${esc(PERK[c.perk][2 + i])}` : `<b>${esc(TRAIT[c.trait][i])}:</b> ${esc(TRAIT[c.trait][2 + i])}`) : esc(X(id, c.type === 'protocol' ? 'run' : undefined)));
export function card(id, o = {}) {
  const c = C(id);
  if (!c) return '';
  const i = isAr() ? 0 : 1, s = o.s, r = c.rar || 'Common', t = c.type, on = o.on, body = on ? '' : bodyOf(id, c, i), len = body.replace(/<[^>]+>/g, '').length;
  const cost = o.cost != null ? o.cost : t === 'protocol' ? c.runCost ?? 0 : t === 'armor' ? c.plus && '+' + c.plus : c.cost, st = (v, a, b, k = '') => `<span class="${k}"><b class="num">${v}</b><small>${T(a, b)}</small></span>`, w = (x) => `<span class="w">${x}</span>`, tr = TRIG[c.setTrig || c.trig];
  const fig = t === 'mech' ? st(c.hull, 'هيكل', 'Hull', 'k1') + st(c.nrg, 'طاقة', 'Energy') + st(c.rch, 'شحن', 'Recharge') : t === 'weapon' ? st(c.shots > 1 ? `${c.dmg}×${c.shots}` : c.dmg, 'ضرر', 'Damage', 'k1') + st(s ? s.dur : c.dur, 'ذخيرة', 'Rounds') : t === 'armor' ? (s ? `<span class="k1"><b class="num">${s.integ}<u>/${s.max}</u></b></span>` : st(c.abs, 'امتصاص', 'Absorb', 'k1')) : on ? w(t === 'protocol' ? T('فخ', 'Trap') : s && s.on ? T('يعمل', 'On') : T('مطفأ', 'Off')) : t === 'system' ? w(T('تأثير مستمر', 'Continuous')) : w(c.fd && tr ? `${T('فخ', 'Trap')}: ${tr[i]}` : T('يُشغَّل من اليد', 'Run from hand'));
  const fam = t === 'mech' ? K(c.frame) : t === 'weapon' ? K(c.fam) + (c.pierce ? ` · ${T('اختراق', 'Pierce')}` : '') : t === 'armor' ? K(c.family) : t === 'system' ? K('system') : K('protocol');
  const nm = N(id), L = nm.length, mx = isAr() ? 18 : 19;
  return `<div class="card v t-${t} ${c.fam ? 'f-' + c.fam : ''} r-${r} ${on ? 'on' : ''} ${o.cls || ''}" data-id="${id}" ${o.attrs || ''}><i class="vo"></i><div class="vi"><div class="ar">${pic(id, on, o.big ? 0 : web, o.lg)}<i class="fr4"></i></div>${on ? '' : `<i class="hd4"></i><i class="hi">${ic(t === 'weapon' ? FIC[c.fam] : TI[t])}</i><span class="nm4"><span style="${L > mx ? `transform:scaleX(${(mx / L).toFixed(2)})` : ''}">${esc(nm)}</span></span>`}${t === 'mech' || (on && t !== 'weapon') || (t === 'armor' && !c.plus) ? '' : `<i class="ct">${ic('bolt')}<b class="num">${cost ?? 0}</b></i>`}${on ? `<b class="on-lv num">LV${cardLv(c)}</b>` : ''}
    ${on ? '' : `<div class="st4"><b class="lv num">LV${cardLv(c)}</b><span class="fm">${fam}</span>${c.exp ? `<i class="xp">${ic('star')}</i>` : ''}<i class="rd">${'<u></u>'.repeat(RN[r])}</i></div><div class="rl" style="--t:${(len > (isAr() ? 76 : 58) ? Math.max(0.74, Math.min(0.88, Math.sqrt((isAr() ? 88 : 62) / len))) : 1).toFixed(3)}"><p>${body}</p></div>`}<div class="sg">${fig}</div>${on ? '' : '<i class="gz"></i>'}</div>${o.count != null ? `<b class="c-count num">${o.count}</b>` : ''}${o.isNew ? `<b class="c-new">${T('جديدة', 'NEW')}</b>` : ''}</div>`;
}
export const back = (cls = '', attrs = '') => `<div class="card v vb ${cls}" ${attrs}><i class="vo"></i><div class="vi"><i class="hx"></i>${CORE}</div></div>`;

/* ---- glossary ---- */
export const GLOSS = {
  pierce: ['اختراق', 'PIERCE', 'الضربة تتجاوز الصفائح والأغشية وتصيب الهيكل مباشرة. يمكن للردود أن توقفها.', 'The hit skips plates and overlays and lands on the hull. Reactions can still stop it.'],
  heat: ['قفل حراري', 'HEAT LOCK', 'تتركه أسلحة الطاقة عند إصابة الهيكل العاري: لا شحن للمفاعل ولا إعادة تشغيل أثناءه، وأمر الإطفاء ينتظر انتهاءه.', 'Left by Energy weapons that hit bare hull: the reactor cannot charge or start a Reboot, and an ordered shutdown waits until it ends.'],
  jam: ['تشويش الأنظمة', 'SYSTEM JAMMING', 'تتركه المقذوفات عند إصابة الهيكل العاري: كل البطاقات المقلوبة تنكشف، ومعها الهانجر.', 'Left by Ballistic weapons that hit bare hull: every face-down card is revealed, the hangar too.'],
  stun: ['شلل حجيرة', 'MODULE STUN', 'يتركه الالتحام عند إصابة الهيكل العاري: يختار المهاجم حجيرة سلاح أو نظام فتتوقف دورًا كاملًا. وجود أي درع قائم يحمي خانات السلاح من الشلل (غطاء الترسانة).', 'Left by Melee that hits bare hull: the attacker chooses one weapon or system bay to disable for a turn. Standing armor plates protect weapon bays from stun (Arsenal Cover).'],
  reboot: ['إعادة التشغيل', 'REBOOT', 'الميكا مطفأة وتشحن، لأن مفاعلها فرغ أو لأن صاحبها أمر بإطفائها في دوره السابق. لا تهاجم حتى تعود، ولا تُسحب طاقتها.', 'The Mech is offline and charging, because its reactor ran dry or its owner ordered it the turn before. It cannot attack until it is back, and nothing drains it.'],
  od: ['الإنهاك الأقصى', 'OVERDRIVE', 'يبدأ حين يصل الهيكل إلى 30% أو أقل (مع تجاهل الكسر). يزيل العلل ويفتح الضربة القصوى مرة واحدة.', 'Starts at 30% hull or less (rounded down). It clears statuses and unlocks the Ultimate once.'],
  corrosion: ['تآكل', 'CORROSION', 'يأكل من الهيكل عند بداية كل دور لصاحبه، مدة دورين.', 'Eats hull at the start of its owner’s turn, for two turns.'],
  overlay: ['غشاء درعي', 'SHIELD OVERLAY', 'أثناء إعادة التشغيل توضع بطاقات الدرع فوق حجيرات السلاح وتمتص الضربات. تزول عند عودة المفاعل.', 'While rebooting, armor cards can cover weapon bays and soak hits. They vanish when the reactor returns.'],
  shock: ['صدمة الاختراق', 'BREACH SHOCK', 'حين تتحطم صفيحة يخسر كل سلاح مركّب نقطة ذخيرة.', 'When a plate shatters, every mounted weapon loses 1 durability.'],
};
const G = (k) => GLOSS[k][isAr() ? 0 : 1];
function terms(c) {
  const L = [], s = [c.text, c.run, c.set].join(' ');
  if (c.pierce || /PIERCE/i.test(s)) L.push('pierce');
  if (c.fam === 'eng' || /HEAT LOCK/i.test(s)) L.push('heat');
  if (c.fam === 'bal') L.push('jam');
  if (c.fam === 'mel' || /MODULE STUN|stuns/i.test(s)) L.push('stun');
  if (/reboot/i.test(s)) L.push('reboot');
  if (/overdrive/i.test(s)) L.push('od');
  if (/CORROSION/i.test(s)) L.push('corrosion');
  if (/overlay/i.test(s)) L.push('overlay');
  if (/Breach Shock/i.test(s)) L.push('shock');
  return L.slice(0, 3);
}
export const keywords = (id) => { const c = C(id), i = isAr() ? 0 : 1; return terms(c).map((k) => `<h4 class="kw">${GLOSS[k][i]}</h4><p>${GLOSS[k][2 + i]}</p>`).join(''); };
export const TRAIT = {
  'Siege Engine': ['محرك الحصار', 'Siege Engine', 'إطلاق أسلحة المقذوفات أرخص بنقطة طاقة (الحد الأدنى 1).', 'Ballistic fire costs 1 less NRG (minimum 1).'],
  'Phantom Shielding': ['درع الشبح', 'Phantom Shielding', 'لا يقرؤها مسح ولا تشويش، والضربة وحدها تكشف حجيراتها.', 'No scan or jam reads this frame. Only a shot reveals a module.'],
  'Overclock Reactor': ['مفاعل فائق', 'Overclock Reactor', 'دورة شحن واحدة تملأ المفاعل كاملًا.', 'One charging standby fills the reactor outright.'],
  'Vanguard Momentum': ['زخم الطليعة', 'Vanguard Momentum', 'أول هجوم في كل دور لا يستهلك طاقة.', 'The first attack each turn draws no energy.'],
  'Reactive Plating Rig': ['منصة تصفيح تفاعلية', 'Reactive Plating Rig', 'إخفاء الدروع على هذه الميكا مجاني.', 'Hiding a plate on this Mech costs no NRG.'],
  'Ballistic Magazine': ['مخزن مقذوفات', 'Ballistic Magazine', 'كل سلاح مقذوفات يُركّب بذخيرة إضافية واحدة.', 'Every ballistic weapon mounts with +1 durability.'],
  'Nanite Synthesis': ['تخليق نانوي', 'Nanite Synthesis', 'يستعيد نقطة هيكل كل دور ما دامت صفيحة قائمة.', '+1 hull each standby while a plate is live.'],
};
/* an effect that belongs to one Mech alone */
export const PERK = {
  siphon: ['لدغة الطاقة', 'Energy Bite', 'كل هجوم يصل هيكل الخصم يسرق منه نقطة طاقة، ما لم تكن ميكاه تشحن.', 'Each attack that reaches the enemy hull steals 1 NRG, unless it is charging.'],
  plunder: ['نهب', 'Plunder', 'الهجوم الذي يحطّم صفيحة يسحب لك بطاقة.', 'An attack that breaks a plate draws you a card.'],
  exposed: ['انقضاض', 'Pounce', 'ضرر +1 لكل ضربة على خصم بلا دروع.', '+1 damage per hit on an enemy with no plates.'],
  vigil: ['يقظة', 'Vigil', 'ضرر +1 لكل ضربة في وضعية الدفاع.', '+1 damage per hit while in Aegis stance.'],
  mender: ['لحام ميداني', 'Field Weld', 'كل دور يصلح نقطة في أضعف صفيحة عنده.', 'Each turn it mends 1 integrity on its weakest plate.'],
  edge: ['حد أمضى', 'Keen Edge', 'ضرر +1 لكل ضربة التحام.', '+1 damage per melee hit.'],
  temper: ['تصفيح مقوّى', 'Tempered Plates', 'كل صفيحة تُركّب عليه تزيد نقطة متانة.', 'Every plate installed on it gains +1 integrity.'],
  mirage: ['صورة كاذبة', 'False Image', 'له في وضعية المراوغة قطاع آمن زائد في الرادار.', 'One more safe radar sector in Evasive stance.'],
  recloak: ['عودة خاطفة', 'Phase Return', 'أول هجوم بعد إعادة التشغيل: ضرر +2 لكل ضربة.', 'First attack after a Reboot: +2 damage per hit.'],
  trophy: ['غنيمة', 'Trophy', 'إذا أسقط ميكا بهجومه استعاد نقطتي هيكل.', 'Downing a Mech with an attack restores 2 hull.'],
  crate: ['صندوق واقٍ', 'Cargo Shield', 'ينزل إلى الميدان بحاجز يمتص 3 نقاط ضرر.', 'Takes the field behind a 3-point barrier.'],
  scoutdraw: ['وميض أول', 'First Glimpse', 'يسحب لك بطاقة عند نزوله إلى الميدان.', 'Draws you a card when it takes the field.'],
};
export const ULT = {
  'Full Salvo': ['كل سلاح جاهز يطلق دفعة واحدة، دون رد من الخصم.', 'Every live weapon fires at once, and the enemy cannot respond.'],
  'Energy Drain': ['يسحب نصف طاقة مفاعل الخصم. لا يعمل على ميكا تشحن.', 'Steals half of the enemy reactor. Not on a charging Mech.'],
  'Hull Fortify': ['يستعيد 20% من الهيكل ويزيل كل العلل.', 'Restores 20% hull and clears every status.'],
  'Systems Overload': ['يخصم 5 من كل صفيحة للخصم ويكشف كل بطاقاته.', '5 integrity off every enemy plate, and all stealth is stripped.'],
  'Tactical EMP': ['يعطّل كل أسلحة الخصم دوره القادم ويجبره على وضعية الدفاع.', 'Shuts down every enemy weapon next turn and forces Aegis stance.'],
  'Kinetic Overload': ['نصف الضرر الذي تلقته منذ دورها السابق يعود على هيكل الخصم.', 'Half the damage taken since its last turn goes back into the enemy hull.'],
};
export const FRAME = {
  assault: ['تهاجم بالالتحام في أي وضعية، وهي في خانة الدعم تزيد أول ضربة في دورك 1.', 'Can use melee in any stance; in the Support Bay it adds +1 to your first hit each turn.'],
  tank: ['التحامها الأساسي أقوى 2، وهي في خانة الدعم تصلح نقطة هيكل كل دور حتى 5.', 'Basic melee +2; in the Support Bay it repairs 1 hull per turn, up to 5.'],
  recon: ['أول هجوم لها في وضعية الهجوم لا يُراوَغ، وهي في خانة الدعم تجعل إخفاء الدرع أو استبداله أرخص 1 وتطفئ قطاعًا آمنًا من رادار الخصم.', 'Its first Assault attack cannot be dodged; in the Support Bay it makes hiding or refitting a plate cost 1 less and puts out one safe sector of the enemy radar.'],
};
/* big face used in the detail view, the shop and on hover */
export function detailHtml(id, o = {}) {
  const c = C(id);
  if (!c) return '';
  const row = (h, t) => `<div class="d-row"><h4>${h}</h4><p>${t}</p></div>`, i = isAr() ? 0 : 1;
  let b = '';
  if (c.type === 'mech') {
    const tr = TRAIT[c.trait], cm = CMDS[c.cmd.id];
    b += `<div class="d-bays"><span class="weapon">${ic('target')} ${c.bays[0]} ${T('أسلحة', 'weapons')}</span><span class="armor">${ic('shield')} ${c.bays[1]} ${T('دروع', 'armor')}</span><span class="system">${ic('gear')} ${c.bays[2]} ${T('أنظمة', 'systems')}</span></div>`;
    b += row(tr[i], tr[2 + i]);
    if (c.perk) b += row(`${ic('star')} ${T('تأثير خاص', 'Special effect')}: ${PERK[c.perk][i]}`, PERK[c.perk][2 + i]);
    b += row(`${ic('flag')} ${T('أمر', 'Order')}: ${esc(N(c.cmd.id))} <em>${K(cm.win)}</em>`, esc(X(c.cmd.id)));
    b += row(`${ic('star')} ${T('الضربة القصوى', 'Ultimate')}: ${esc(isAr() ? ULTN[c.ult] : c.ultName)}`, ULT[c.ult][i]);
    b += row(`${ic('link')} ${T('عند لحامها نواة دعم', 'Welded as a Support Core')}`, `+${Math.min(3, c.sup[0])} ${T('هيكل', 'hull')} · +${c.sup[1]} ${T('طاقة قصوى', 'max NRG')} · +${c.sup[2]} ${T('شحن', 'recharge')} · +${c.sup[3]} ${T('ضرر', 'damage')}`);
    b += row(K(c.frame), FRAME[c.frame][i]);
  } else if (c.type === 'protocol') {
    b += row(`${ic('play')} ${T('شغّله من يدك', 'Run it from hand')} <em>${c.runCost} ${T('طاقة', 'NRG')}</em>`, esc(X(id, 'run')));
    b += row(`${ic('lock')} ${T('أو ضعه فخًا مقلوبًا', 'Or set it face-down as a trap')}`, c.fd ? esc(X(id, 'set')) : esc(X(id, 'set')) + ' ' + T('(لا يوضع مقلوبًا، يُركّب مكشوفًا)', '(cannot be set face-down; it is installed face-up)'));
  } else b += `<p class="d-text">${esc(X(id))}</p>`;
  if (c.type === 'armor') b += row(`${ic('eyeoff')} ${T('التركيب', 'Installing')}`, c.ax === 'droppod' ? T('ينزل مكشوفًا دائمًا، بلا كلفة.', 'It always lands face-up, for free.') : T('مكشوفًا: مجاني. مقلوبًا: نقطة طاقة واحدة، ولا يعرف خصمك أي درع هو حتى يضربه أو يكشفه.', 'Face-up: free. Face-down: 1 NRG, and the enemy cannot tell which plate it is until they hit it or reveal it.'));
  const tm = terms(c);
  if (tm.length) b += `<div class="d-terms">${tm.map((k) => `<div><b>${G(k)}</b> ${GLOSS[k][2 + i]}</div>`).join('')}</div>`;
  return `<div class="detail t-${c.type} r-${c.rar || 'Common'}">${card(id, { cls: 'xl', lg: 3.2 })}
    <div class="d-body scroll"><div class="d-head"><h2>${esc(N(id))}</h2>${isAr() ? `<small dir="ltr">${esc(c.name)}</small>` : ''}<div class="d-tags"><span class="rar">${K(c.rar || 'Common')}</span><span>${K(c.fac || 'Neutral')}</span><span>${tag(c)}</span><span>${T('مستوى', 'LV')} ${cardLv(c)}</span>${c.pseudo ? '' : `<span>${T('حتى', 'max')} ${maxCopies(id)}</span>`}</div></div>${b}${o.foot || ''}</div></div>`;
}
export const ULTN = { 'Full Salvo': 'الرشقة الكاملة', 'Energy Drain': 'استنزاف الطاقة', 'Hull Fortify': 'تحصين الهيكل', 'Systems Overload': 'إثقال الأنظمة', 'Tactical EMP': 'النبضة التكتيكية', 'Kinetic Overload': 'الإثقال الحركي' };
export function openDetail(id, o) { return dialog(detailHtml(id, o) + `<button class="x" data-v="" aria-label="${T('إغلاق', 'Close')}">${ic('close')}</button>`, { cls: 'detail-dlg' }); }
export const familyTip = (f) => FAMS[f] && FAMS[f].d;
