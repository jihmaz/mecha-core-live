/* The training match: a real duel against the drone, by the points rules of the campaign, with a coach beside the table.
   First the basics, each waiting for its moment and ticking when the player has done it. Then the rest of the game, a card at a time:
   each lesson comes when the thing itself happens, or by its turn at the latest (`by`), never more than two in one turn.
   What a short match did not reach is listed after it. Prices, pool and drop turns are read from the engine and the match. */
import * as E from '../engine/index.js';
import { $, SET, T, dialog, isAr, save, sfx } from './core.js';
import { result } from './menu.js';
const { C } = E;
/* the only line that differs between the desktop page (0) and the phone page (1) */
const TOUCH = 1;
const tap = TOUCH ? ['المس', 'Tap'] : ['انقر', 'Click'];
const main = (b) => b.mode === 'main' && !b.busy, me = (b) => b.G.p.pri, foe = (b) => b.G.e.pri;
const myTurn = (b) => Math.ceil(b.G.turn / 2);
const has = (b, t) => b.G.p.hand.some((id) => C(id).type === t);
const legal = (b, t) => main(b) && me(b) && b.G.p.hand.some((id, i) => C(id).type === t && b.handLegal(i));
const handSel = (b, t) => b.G.p.hand.map((id, i) => (C(id).type === t && b.handLegal(i) ? `[data-h="${i}"]` : '')).filter(Boolean).join(',');
const any = (b, t) => me(b) && me(b)[t].some(Boolean);
const ready = (b) => b.opts && !b.opts.why && b.opts.weapons.some((w) => !w.why);
const either = (b, f) => [me(b), foe(b)].some((m) => m && f(m));
/* a count of points: "نقطتين" after a verb, "نقطتان" elsewhere */
const cnt = (n, acc) => (n === 1 ? 'نقطة' : n === 2 ? (acc ? 'نقطتين' : 'نقطتان') : n <= 10 ? `${n} نقاط` : `${n} نقطة`);
const face = (b) => ['W', 'A', 'S'].flatMap((t) => (foe(b) ? foe(b)[t].map((s, i) => (s && !s.up && !E.canSee(b.G, 'p', 'e', s) ? `[data-slot="e:${t}:${i}"]` : '')) : [])).filter(Boolean)[0] || '';
const MECH = '[data-slot="p:M:0"]', PTS = '.who.p .pts';

/* the basics: played, not only read */
const BASE = [
  { k: 'mech', when: (b) => main(b) && !me(b) && !b.G.p.lostAny, done: me, at: (b) => handSel(b, 'mech'), t: ['أنزل ميكا', 'Field a Mech'],
    x: () => [`الميكا هي من يقاتل. ${tap[0]} واحدة في يدك واختر إنزالها${TOUCH ? '' : '، أو اسحبها إلى وسط الطاولة'}. الهيكل حياتها، والطاقة تصرفها في الإطلاق وبعض التركيب.`, `The Mech does the fighting. ${tap[1]} one in your hand and choose to deploy it${TOUCH ? '' : ', or drag it to the centre'}. Hull is its life. Energy pays for firing and for some installs.`] },
  { k: 'goal', when: (b) => main(b) && me(b), ok: 1, at: () => PTS, t: ['النقاط والفوز', 'Points and winning'],
    x: (b) => { const G = b.G, p = E.PRICE; return [`لكل لاعب ${cnt(G.ptsMax)}، ونزول كل ميكا يصرف منها: المستوى 1 بـ${p[0]}، والمستوى 2 بـ${p[1]}، والمستوى 3 بـ${p[2]}. ${G.pts.p ? `بقي لك ${G.pts.p}. ` : ''}تفوز حين تسقط ميكا خصمك ولا نقاط عنده لغيرها، أو لا بديل لها.`, `Each side has ${G.ptsMax} points, and every Mech fielded spends some: ${p[0]} for LV1, ${p[1]} for LV2, ${p[2]} for LV3. ${G.pts.p ? `You have ${G.pts.p} left. ` : ''}You win when an enemy Mech falls and they have no points, or no Mech, to replace it.`]; } },
  { k: 'weapon', when: (b) => legal(b, 'weapon') || (main(b) && any(b, 'W')), done: (b) => any(b, 'W'), at: (b) => (b.pick ? '.slot.legal' : handSel(b, 'weapon')), t: ['ركّب سلاحًا', 'Install a weapon'],
    x: () => [`${tap[0]} سلاحًا مضيئًا في يدك واختر كيف تركّبه. المكشوف يراه خصمك، والمقلوب مخفي عنه حتى تطلقه. تركيب السلاح في خانة فارغة بلا كلفة.`, `${tap[1]} a glowing weapon in your hand and choose how to install it. Face-up, the enemy sees it. Face-down, it stays hidden until it fires. A weapon costs nothing to put in an empty slot.`] },
  { k: 'armor', when: (b) => legal(b, 'armor') || (main(b) && any(b, 'A')), done: (b) => any(b, 'A'), at: (b) => (b.pick ? '.slot.legal' : handSel(b, 'armor')), t: ['احمِ الهيكل بدرع', 'Cover the hull'],
    x: () => ['الدرع يتلقى الضربة قبل الهيكل، وما زاد على صلابته يتسرب إليه. تركيبه مكشوفًا مجاني، وإخفاؤه بنقطة طاقة، فلا يعرف خصمك أي درع هو حتى يضربه. ولكل درع تأثير مكتوب على بطاقته.', 'A plate takes the blow before the hull does, and what is left spills through. Face-up it is free to install. Hiding it costs 1 energy, and the enemy cannot tell which plate it is until they hit it. Each plate has an effect of its own, written on the card.'] },
  { k: 'go', when: (b) => main(b) && any(b, 'W'), done: (b) => b.mode === 'combat' || b.G.phase !== 'MAIN', at: () => '[data-a="next"]', t: ['انتقل إلى القتال', 'Go to combat'],
    x: (b) => { const k = TOUCH ? ['اضغط الزر الكبير.', 'Press the big button.'] : ['اضغط الزر الكبير أو مفتاح المسافة.', 'Press the big button, or Space.']; return foe(b) ? [`انتهى الإعداد. ${k[0]}`, `Setup is over. ${k[1]}`] : [`انتهى الإعداد. ${k[0]} الخصم لم ينزل ميكا بعد، فلا هجوم الآن وينتقل الدور إليه.`, `Setup is over. ${k[1]} The enemy has no Mech yet, so there is nothing to attack and the turn passes to them.`]; } },
  { k: 'fire', when: (b) => b.mode === 'combat' && !b.busy && ready(b), done: (b) => b.G.p.stats.shots > 0, at: (b) => (b.pick ? '.slot.aim' : '.half.p .slot.ready'), t: ['أطلق', 'Fire'],
    x: () => [`${tap[0]} سلاحك المضيء، ثم الصفيحة المضيئة عند الخصم، أو الميكا نفسها إن لم يحمها شيء. يظهر الضرر المتوقع قبل أن تطلق. لك هجوم واحد في كل دور، وبعده ينتهي دورك.`, `${tap[1]} your glowing weapon, then the glowing enemy plate, or the Mech itself if nothing covers it. You see the expected damage before you fire. You get one attack a turn, and then your turn ends.`] },
];
/* the rest of the game. `ev`: the thing is on the table now. `hot`: and it should be told while it is fresh.
   `ask`: it goes with that choice window. `by`: the turn it comes by anyway */
const MORE = [
  { k: 'stance', ask: 'stance', by: 4, at: () => MECH, t: ['اختر الوضعية', 'Choose a stance'],
    x: () => ['تختارها في بداية كل دور بحسب حال ميكاك، ولكل واحدة ثمن. الهجوم للمسلّحة السليمة: ضررك أكبر، وأول طلقة عليك أقوى. الدفاع للمتضررة: يخصم من كل هجوم مرة واحدة مهما تعددت طلقاته، ويصلح الهيكل، وطلقاتك أضعف. المراوغة للسليمة بلا دروع: رادار من 6 قطاعات حولها، إن توقف عند قطاع آمن انحرف الهجوم كله، وشحنها أبطأ.', 'You choose it at the start of each turn, to fit your Mech. Assault is for a sound, armed Mech: more damage, but the first hit on you is harder. Aegis is for a damaged one: fixed reduction per attack and hull mend, weaker own shots. Evasive is for a sound bare Mech: a 6-sector radar deflects the whole attack on a safe stop, slower recharge.'] },
  { k: 'response', ask: 'response', by: 7, t: ['ردّ على الهجوم', 'Answer an attack'],
    x: () => ['حين يهاجمك الخصم وعندك ما يصلح ردًا، تظهر نافذة قبل وصول الضربة. الرد أمر تضحّي له بميكا من يدك، أو نظام من نوع رد الفعل. ولك ألا ترد.', 'When the enemy attacks and you hold something that can answer, a window opens before the hit lands. The answer is an Order, paid with a Mech from your hand, or a Reaction system. You may also let it pass.'] },
  { k: 'energy', ev: (b) => b.G.p.stats.shots > 0 && me(b), by: 3, at: () => (TOUCH ? '[data-slot="p:M:0"] .nv' : '.who.p .en4'), t: ['الطاقة لا تعود وحدها', 'Energy does not come back by itself'],
    x: () => ['الإطلاق يصرف الطاقة، والسلاح الذي لا تكفيه طاقتك لا يُطلق. ولا تشحن الميكا إلا وهي مطفأة: تنطفئ وحدها في بداية دورك إن وصلت إلى الصفر، أو بأمر منك قبل أن تنهي الدور السابق. فاحسب لدورك القادم قبل أن تنهي هذا.', 'Firing spends energy, and a weapon you cannot pay for in full does not fire. A Mech only recharges while it is shut down: by itself at the start of your turn once it is at zero, or because you ordered it before ending the turn before. So think one turn ahead.'] },
  { k: 'fell', hot: 1, ev: (b) => b.G.p.lost + b.G.e.lost > 0, by: 9, at: () => PTS, t: ['حين تسقط ميكا', 'When a Mech falls'],
    x: () => [`في الدور التالي لصاحبها ينزل بديل من الهانجر أو اليد ويصرف نقاطه. من لا بديل عنده يخسر، إلا في أول ${E.DROP_TURNS} أدوار له: تُسحب له بطاقات حتى تظهر ميكا، ويراها خصمه كلها.`, `On its owner's next turn a replacement comes from the hangar or the hand, and spends its points. With none, that side loses, except in its first ${E.DROP_TURNS} turns: cards are drawn until a Mech appears, and the opponent sees them all.`] },
  { k: 'catchup', hot: 1, ev: (b) => b.G.p.lost + b.G.e.lost > 0 && (E.isBehind(b.G, 'p') || E.isBehind(b.G, 'e')), by: 10, t: ['عون لمن تأخر', 'Help for the side behind'],
    x: () => ['من خسر في ميكاه الساقطة نقاطًا أكثر من خصمه يأتيه عون مع البديل. إن كانت الساقطة من المستوى 2 عادت إليه قطعة من الخردة وسحب بطاقة، وإن كانت من المستوى 3 فالضعف.', 'A side that has lost more points in fallen Mechs than the other gets help with the replacement. If an LV2 Mech fell, one piece of gear returns from its scrap and it draws a card. For an LV3, twice that.'] },
  { k: 'breach', hot: 1, ev: (b) => either(b, (m) => m.breached.some(Boolean)), by: 5, at: (b) => { const m = foe(b), i = m ? m.breached.findIndex(Boolean) : -1; const j = me(b) ? me(b).breached.findIndex(Boolean) : -1; return i >= 0 ? `[data-slot="e:A:${i}"]` : j >= 0 ? `[data-slot="p:A:${j}"]` : ''; }, t: ['ماذا يحدث عند الضرب؟', 'What happens on a hit'],
    x: () => ['الحاجز والشرك يمتصان أولًا، ثم الصفيحة المستهدفة، والزائد يتسرب إلى الهيكل (إلا السلاح الخارق فيتجاوز الدروع). وإذا تحطمت صفيحة وقعت صدمة الاختراق: يخسر كل سلاح على تلك الميكا طلقة، وتركيب درع جديد في خانتها يكلف +1 طاقة.', 'Barriers and decoys soak first, then the targeted plate, and overflow spills to the hull (except Pierce weapons, which skip plates). When a plate breaks, Breach Shock strips 1 round from every weapon on that Mech and new armor in that bay costs +1 NRG.'] },
  { k: 'status', hot: 1, ev: (b) => either(b, (m) => m.st.heat > 0 || m.st.stun.length), by: 6, t: ['العلل والشلل', 'Statuses and Stun'],
    x: () => ['الضربة التي تصل إلى الهيكل العاري تترك أثر فصيلتها: الطاقة تقفل الشحن، والمقذوفات تشوّش الأنظمة وتكشف المقلوب والهانجر، والالتحام يسبّب الشلل: تختار خانة سلاح أو نظام فتتوقف دورًا. لكن وجود أي درع قائم يحمي خانات السلاح من الشلل (غطاء الترسانة)، فلا يُشلّ إلا النظام.', 'A hit reaching bare hull leaves its brand: Energy applies Heat Lock, Ballistic jams systems and exposes hidden cards and the hangar, and Melee applies Module Stun: you pick a weapon or system bay to disable for a turn. Standing plates shield weapon bays from stun (Arsenal Cover), leaving only system bays vulnerable.'] },
  { k: 'od', hot: 1, ev: (b) => either(b, (m) => m.od), by: 8, t: ['الإنهاك الأقصى', 'Overdrive'],
    x: () => ['حين يصل الهيكل إلى 30% أو أقل (مع تجاهل الكسر؛ والرقم مطبوع بالذهبي على شريط الهيكل) يزول قفل الشحن وتعود الخانات المعطلة، وتُفتح الضربة القصوى: قدرة خاصة بكل ميكا، تُستعمل مرة واحدة ويظهر زرها في القتال.', 'At 30% hull or less (rounded down; shown in gold on the hull bar), a recharge lock clears, knocked-out slots come back, and the Ultimate opens: a power of that Mech alone, used once, with its button shown in combat.'] },
  { k: 'last', hot: 1, ev: (b) => Math.min(b.G.pts.p, b.G.pts.e) < E.PRICE[1], by: 10, at: (b) => (b.G.pts.e < b.G.pts.p ? '.who.e .pts' : PTS), t: ['آخر النقاط', 'The last points'],
    x: () => ['من أنزل ميكا ورصيده أقل من كلفتها نزلت أضعف. ومن وصل رصيده إلى صفر أُغلق هانجره، وتفككت كل ميكا مركونة فيه لتعطي المقاتلة +2 هيكل و+2 طاقة. فإن سقطت ميكاه تلك خسر المباراة.', 'A Mech fielded with fewer points than it costs comes down weaker. At zero points the hangar closes, and every Mech parked in it is stripped to give the fighter +2 hull and +2 energy. If that Mech falls the match is lost.'] },
  { k: 'turn', by: 2, at: () => (TOUCH ? '.dkn[data-pile="p:deck"]' : '[data-pile="p:deck"]'), t: ['ترتيب الدور واليد', 'Turn order and hand'],
    x: () => ['الدور يسير بالترتيب: سحب بطاقة (من الدور الثاني) ← شحن الميكا المطفأة ← اختيار الوضعية ← الإعداد (إنزال ميكا، تركيب عتاد، تشغيل بروتوكول، أو أمر واحد كل دور) ← القتال (هجوم واحد أو رشقة مزدوجة) ← إنهاء الدور. اليد 10 بطاقات كحد أقصى، وإذا فرغت مجموعتك نزف هيكلك مع كل سحب: 3 ثم 6 ثم 9.', 'A turn runs in order: Draw (from turn 2) → Recharge if offline → Choose Stance → Main (deploy Mech, mount gear, run protocols, or 1 Order per turn) → Combat (one attack or Dual Salvo) → End. Hand limit is 10; an empty deck bleeds hull: 3, then 6, then 9.'] },
  { k: 'deck', by: 3, t: ['المجموعة والأوراق المسموحة', 'Deck size and limits'],
    x: () => ['المجموعة 30 بطاقة (منها ميكا على الأقل). النسخ المتشابهة المسموحة: المستوى 1 / الشائعة 3 نسخ، المستوى 2 / النادرة والملحمية نسختان، المستوى 3 / الأسطورية نسخة واحدة. التوزيع الموصى به (وإلزامي في الدوري): 10–11 ميكا، 8–9 أسلحة، 5–6 دروع، و4–5 أنظمة وبروتوكولات (بحد أقصى بروتوكولين).', 'A deck is 30 cards (at least 1 Mech). Max copies per card: LV1/Common 3, LV2/Rare/Epic 2, LV3/Legendary 1. Recommended ratio (mandatory in League): 10–11 Mechs, 8–9 Weapons, 5–6 Armor, 4–5 Systems & Protocols (max 2 Protocols).'] },
  { k: 'inspect', by: 2, at: () => '.hand .card', t: ['اقرأ أي بطاقة', 'Read any card'],
    x: () => (TOUCH ? ['المسها لتقرأها، أو اضغط عليها مطولًا لتفاصيلها كاملة. ومرّر إصبعك على يدك لتتنقل بين بطاقاتها.', 'Tap it to read it, or hold it for every detail. Slide along your hand to move between its cards.'] : ['ضع المؤشر عليها لحظة، أو اضغط الزر الأيمن لتفاصيلها كاملة.', 'Rest the pointer on it for a moment, or right-click for every detail.']) },
  { k: 'uses', ev: (b) => main(b) && me(b) && myTurn(b) > 1 && has(b, 'mech'), by: 4, at: (b) => handSel(b, 'mech'), t: ['للميكا في يدك ثلاثة استعمالات', 'Three uses for a Mech in hand'],
    x: () => ['احتياط في الهانجر ينزل إذا سقطت ميكاك: في خانة الدعم تعطي أثر فئتها، ومن خانة الإنزال تنزل بحاجز 2 وطاقة إضافية 2. أو نواة دعم تُلحم بها فتقوّيها، واثنتان على الأكثر. أو تضحية تنفّذ أمرها المكتوب، مرة واحدة كل دور. ولا شيء من هذا يصرف نقاطًا.', 'A reserve in the hangar, ready if yours falls: the Support Bay lends the effect of its class, the Launch Bay sends it down with a 2-point barrier and 2 extra energy. A Support Core welded to your Mech to strengthen it, two at most. Or a sacrifice that issues the Order written on it, once a turn. None of these spends points.'] },
  { k: 'system', ev: (b) => main(b) && me(b) && myTurn(b) > 1 && has(b, 'system'), by: 5, at: (b) => handSel(b, 'system'), t: ['الأنظمة', 'Systems'],
    x: () => ['تُركّب في خانات النظام: إصلاح وشحن وكشف وغيرها. المكشوف يعمل فورًا بكلفته. والمقلوب ينتظر بداية دورك التالي ويدفع كلفته حينها. بعضها يحترق بعد عمله، وبعضها يبقى.', 'They go in the system slots: repair, charging, scans and more. Face-up, a system works at once for its cost. Face-down, it starts at your next turn and pays then. Some burn out after working, some stay.'] },
  { k: 'proto', ev: (b) => main(b) && me(b) && myTurn(b) > 1 && has(b, 'protocol'), by: 5, at: (b) => handSel(b, 'protocol'), t: ['البروتوكولات', 'Protocols'],
    x: () => ['لكل بروتوكول وجهان: شغّله من يدك في الإعداد ليعمل الآن، أو ضعه فخًا مقلوبًا في خانة نظام بلا كلفة. وحين تأتي لحظة الفخ تُسأل: هل تفعّله؟ وقليل منها لا يصلح فخًا.', 'A protocol has two sides. Run it from your hand in setup and it works now, or set it face-down as a trap in a system slot for free. When the trap\'s moment comes you are asked whether to spring it. A few cannot be traps.'] },
  { k: 'hidden', ev: (b) => main(b) && myTurn(b) > 1 && !!face(b), by: 4, at: face, t: ['بطاقات الخصم المقلوبة', 'The enemy\'s hidden cards'],
    x: () => ['المقلوب عند خصمك سلاح أو درع أو نظام أو فخ لا تعرفه بعد. ينكشف حين يُستعمل أو يُصاب، أو حين تكشفه ببطاقة رادار أو مسح. وخصمك لا يرى مقلوبك كذلك.', 'A face-down card on their side is a weapon, plate, system or trap you do not know yet. It is revealed when it is used or hit, or by one of your radar or scan cards. Yours are hidden from them in the same way.'] },
  { k: 'level', by: 5, at: () => MECH, t: ['المستوى والخانات', 'Level and slots'],
    x: () => ['لا تحمل الميكا سلاحًا أو درعًا أعلى من مستواها، ويختلف عدد خاناتها من ميكا إلى أخرى. ولكل ميكا صفة، ولبعضها تأثير خاص بها وحدها، تجدهما في تفاصيل بطاقتها.', 'A Mech cannot carry a weapon or plate above its own level, and the number of slots differs from Mech to Mech. Each has a trait, and some have an effect no other Mech has. Both are in the card\'s details.'] },
  { k: 'ammo', ev: (b) => main(b) && any(b, 'W') && me(b).W.some((w) => w && w.dur <= 2), by: 6, at: (b) => { const i = me(b) ? me(b).W.findIndex((w) => w) : -1; return i >= 0 ? `[data-slot="p:W:${i}"]` : ''; }, t: ['الذخيرة والاستبدال', 'Rounds and refits'],
    x: () => ['العلامات على السلاح طلقاته الباقية، وكل إطلاق يصرف واحدة. حين تنفد يذهب إلى الخردة. وتستطيع تركيب سلاح أو درع مكان آخر مقابل طاقة إضافية.', 'The marks on a weapon are the rounds it has left, and each attack uses one. When they are gone it goes to scrap. You can also install a weapon or plate over an old one for extra energy.'] },
  { k: 'reboot', ev: (b) => main(b) && me(b) && (me(b).reboot || me(b).nrg <= me(b).maxNrg * 0.4), by: 6, at: () => (document.querySelector('[data-a="off"]') ? '[data-a="off"]' : MECH), t: ['مُر ميكاك بالإطفاء لتشحن', 'Order a shutdown to recharge'],
    x: () => [`${tap[0]} «أطفئ في دوري القادم» قبل أن تنهي دورك. في بداية التالي تنطفئ وتشحن ولا تهاجم، وفي الذي بعده تشحن ثانية وتعود إن شئت. خصمك يرى الأمر، ولا رجعة فيه بعد إنهاء الدور. والمطفأة لا تُسحب طاقتها، ولك أن تضع دروعًا فوق خانات سلاحها.`, `${tap[1]} "Shut down next turn" before you end your turn. At the start of the next it goes offline, charges and does not attack. The turn after, it charges again and may come back. The enemy sees the order, and it stands once the turn has ended. While it is down nothing drains it, and you can lay plates over its weapon slots.`] },
  { k: 'salvo', ev: (b) => b.mode === 'combat' && !b.busy && b.opts && (b.opts.salvo || b.opts.salvoShort), by: 4, at: () => '[data-a="salvo"]', t: ['الرشقة المزدوجة', 'Dual Salvo'],
    x: () => ['إذا ركّبت سلاحين جاهزين من المستوى 1 أو 2 (المستوى 3 بأمر «رشقة طارئة» فقط) وكفت طاقتك لكلفتهما معًا، أمكنك إطلاقهما معًا في قتال واحد عبر زر «رشقة مزدوجة». وإن كان معك أكثر من سلاحين تختار ترتيب الإطلاق. كل سلاح في الرشقة يُحسب هجومًا مستقلًا أمام وضعية الدفاع.', 'With two ready LV1 or LV2 weapons (LV3 only via Emergency Salvo) and enough NRG for both, you can fire them together in one combat via Dual Salvo. With 3+ weapons you choose the firing order. Each weapon counts as a separate attack against Aegis.'] },
  { k: 'attacks', ev: (b) => b.mode === 'combat' && !b.busy && myTurn(b) > 2 && b.opts && !b.opts.why, by: 7, at: () => '[data-a="melee"]', t: ['الالتحام والاختراق والشحن الزائد', 'Melee, Pierce & Overcharge'],
    x: () => ['الالتحام لا يحتاج سلاحًا، كلفته طاقتان، وضرره الأساسي 4 (+2 للهياكل الثقيلة)، ويشلّ خانة عند إصابة الهيكل العاري. السلاح الخارق يتجاوز الدروع مباشرة. وفي آخر طلقة لأي سلاح يمكنك مغامرة الشحن الزائد عبر رادار 50%: 3 قطاعات تضاعف الضرر، و3 ترتد بنقطتين على هيكلك.', 'Melee needs no weapon, costs 2 NRG, deals 4 base damage (+2 heavy frames), and stuns a bay on bare hull. Pierce skips plates straight to hull. On a weapon\'s final round, Overcharge Gamble spins a 50% radar: 3 sectors double damage, 3 deal 2 hull recoil.'] },
];
export const LESSONS = [...BASE, ...MORE];
/* everything has been said: one last word, then the table is the player's */
const END = { k: 'end', t: ['هذا كل شيء', 'That is everything'], x: () => ['مررت بكل أركان اللعبة. أكمل المباراة وحدك، والقواعد كلها في الموسوعة.', 'You have been through every part of the game. Finish the match on your own. All the rules are in the codex.'] };
const PER_TURN = 2;
const CSS = `${TOUCH ? '' : '.coach.wide{inset-inline-start:50%;translate:50% 0;width:64rem;top:5.4rem;padding:.8rem 1.4rem .9rem}[dir=ltr] .coach.wide{translate:-50% 0}.coach.wide p{margin-bottom:.6rem}'}.recap{max-height:min(34rem,58vh);overflow:auto;margin:1rem 0 1.4rem;padding-inline-end:.6rem}.recap h4{margin:1rem 0 .2rem;font-size:1.25rem;color:var(--amber)}.recap p{line-height:1.7;margin:0}`;

export function coach(b) {
  const el = document.createElement('div'), css = document.createElement('style'), left = LESSONS.slice(); el.className = 'coach pan'; el.hidden = true; css.textContent = CSS; b.el.append(css, el);
  const ring = document.createElement('i'); ring.className = 'cring'; ring.hidden = true; b.el.append(ring);
  const st = (b.coach = { left, stopped: false });
  let cur = null, ask = null, turn = 0, told = 0, since = 0, act = false;
  /* which choice window is open: the match asks through decide() */
  const decide = b.decide;
  b.decide = async function (k, d) { ask = k; try { return await decide.call(b, k, d); } finally { ask = null; } };
  const close = () => { clearInterval(iv); el.remove(); ring.remove(); css.remove(); delete b.decide; };
  const show = (l) => {
    cur = l; el.hidden = !l; ring.hidden = true; if (!l) return;
    /* a step already taken by itself is only read */
    since = performance.now(); act = !!l.done && !l.done(b);
    const i = isAr() ? 0 : 1, base = BASE.includes(l), n = base ? BASE.length - left.filter((x) => BASE.includes(x)).length + 1 : LESSONS.length - left.length + 1;
    el.className = `coach pan${l.ask && ask === l.ask ? ' wide' : ''}`;
    el.innerHTML = `<small>${l === END ? T('المدرّب', 'Coach') : `${base ? T('المدرّب: الأساسيات', 'Coach: the basics') : T('المدرّب', 'Coach')} · <span class="num">${n}/${base ? BASE.length : LESSONS.length}</span>`}</small><h3>${l.t[i]}</h3><p>${l.x(b)[i]}</p><div class="row ckr">${act ? `<button class="btn sm ghost" data-ck="ok">${T('تخطَّ', 'Skip')}</button>` : `<button class="btn sm pri" data-ck="ok">${T('فهمت', 'Got it')}</button>`}<button class="btn sm ghost" data-ck="rules">${T('القواعد', 'Rules')}</button>${l === END ? '' : `<button class="btn sm ghost" data-ck="stop">${T('أوقف الشرح', 'Stop the coach')}</button>`}</div>`;
    void el.offsetWidth; el.classList.add('pop');
  };
  const drop = (l) => left.splice(left.indexOf(l), 1);
  const next = () => { drop(cur); cur = null; };
  /* the lesson for this moment: a choice window first, then the basics, then what has just happened, then what is due by now */
  const find = () => {
    if (b.dock) return left.find((l) => l.ask && l.ask === ask);
    const x = left.find((l) => l.when && l.when(b));
    if (x || !main(b) && !(b.mode === 'combat' && !b.busy) || !me(b)) return x;
    if (told >= PER_TURN) return null;
    const more = left.filter((l) => !l.when && !(l.ask && myTurn(b) < l.by));
    const now = more.filter((l) => l.ev && l.ev(b)), due = main(b) ? more.filter((l) => myTurn(b) >= l.by).sort((p, q) => p.by - q.by) : [];
    return due.find((l) => l.by < 3) || now.find((l) => l.hot) || due[0] || now[0] || null;
  };
  const tick = () => {
    if (b.dead) return close();
    if (b.G.over) return show(null);
    if (!left.length && !cur) show(END);
    if (b.G.turn !== turn) { turn = b.G.turn; told = 0; }
    if (cur && act && cur.done(b)) { sfx('install'); el.classList.add('okd'); next(); setTimeout(() => { if (!cur) el.hidden = true; }, SET.calm ? 0 : 420); ring.hidden = true; return; }
    /* the window it spoke of is closed: gone with it, or, when that was too quick to read, it waits beside the table */
    if (cur && el.classList.contains('wide') && ask !== cur.ask) { if (performance.now() - since > 6000) { next(); el.hidden = true; } else el.classList.remove('wide', 'low'); }
    for (const k of ['go', 'fire']) { const l = left.find((x) => x.k === k); if (l && l !== cur && b.G.p.stats.shots > 0) drop(l); }
    const f = find();
    /* a basic step whose moment has passed waits for the next one; a basic step or a choice window goes before the rest */
    if (cur && cur.when && main(b) | (b.mode === 'combat' && !b.busy) && !cur.when(b)) show(null);
    if (f && f !== cur && (!cur || (!cur.when && f.when) || f.ask && b.dock)) { if (!f.when) told++; show(f); }
    let r = null;
    const wide = el.classList.contains('wide');
    if (TOUCH) el.classList.toggle('und', !!b.sh || (!!b.dock && !wide));
    if (cur && !b.busy && !b.dock && !b.sh) { const s = cur.at && cur.at(b), t = s && $(s, b.el); if (t) r = t.getBoundingClientRect(); }
    ring.hidden = !r;
    /* on the phone it keeps off the half where a target is being chosen */
    if (TOUCH) el.classList.toggle('low', wide || (!!b.pick && b.pick.kind === 'target'));
    if (r) { const o = b.el.getBoundingClientRect(), k = TOUCH ? 5 : 6; if (TOUCH && (r.top + r.bottom) / 2 - o.top < o.height * 0.42) el.classList.add('low'); Object.assign(ring.style, { left: r.left - o.left - k + 'px', top: r.top - o.top - k + 'px', width: r.width + k * 2 + 'px', height: Math.min(r.height, o.bottom - r.top) + k * 2 + 'px' }); }
  };
  const iv = setInterval(tick, 260); tick();
  el.addEventListener('click', (e) => { const v = e.target.closest('[data-ck]'); if (!v) return; sfx('click'); if (v.dataset.ck === 'rules') { import('./meta.js').then((m) => m.openManual()); return; } if (v.dataset.ck === 'stop') { st.stopped = true; close(); } else if (cur === END) close(); else if (cur) { next(); el.hidden = true; ring.hidden = true; } });
}
/* after the match: what it was too short to show */
async function recap(b) {
  const L = b && b.coach && !b.coach.stopped ? b.coach.left.filter((l) => !BASE.includes(l)) : []; if (!L.length) return;
  const i = isAr() ? 0 : 1, d = dialog(`<h2>${T('ما لم تصل إليه مباراتك', 'What your match did not reach')}</h2><div class="recap scroll">${L.map((l) => `<h4>${l.t[i]}</h4><p>${l.x(b)[i]}</p>`).join('')}</div><div class="row end"><button class="btn pri" data-v="ok" autofocus>${T('متابعة', 'Continue')}</button></div>`, { cls: 'small' });
  const css = document.createElement('style'); css.textContent = CSS; d.el.append(css); await d.done;
}
export async function learn(el, arg, go) {
  const { match } = await import('../app.js'); SET.learned = 1; save(); let B = null;
  const r = await match({ opp: 'drone', pDeck: E.DECKS.Starter.slice(), eDeck: E.DECKS.Opp_drone.slice(), theme: 'rim', seed: 940, points: SET.campPts || E.POOL, onReady: (b) => { B = b; coach(b); } });
  const w = !r.quit && r.over.winner === 'p';
  await result(r, { extra: r.quit ? '' : `<p class="rv-p">${w ? T('أنت جاهز. الحملة تبدأ بالخصم نفسه.', 'You are ready. The campaign starts with this same opponent.') : T('الخسارة هنا لا تنقصك شيئًا. تعيد التدريب متى شئت من الموسوعة.', 'Losing here costs you nothing. Replay the training from the codex whenever you like.')}</p>` });
  if (!r.quit) await recap(B);
  go(arg && arg.to ? arg.to : 'title');
}
/* the first time someone starts to play */
export async function offerLearn(go, to) {
  if (SET.learned) return false;
  SET.learned = 1; save();
  const d = dialog(`<h2>${T('أول مباراة لك؟', 'Your first match?')}</h2><p class="dlg-p">${T('مباراة حقيقية مع مدرّب يعلّمك الأساسيات أولًا، ثم يشرح كل شيء حين يظهر. توقف الشرح متى شئت، وتجدها لاحقًا في الموسوعة.', 'A real match with a coach who teaches the basics first, then explains each thing when it comes up. Stop the coach whenever you like. You can find it later in the codex.')}</p><div class="row end"><button class="btn ghost" data-v="no">${T('أعرف اللعبة', 'I know the game')}</button><button class="btn pri" data-v="yes" autofocus>${T('ابدأ التدريب', 'Start training')}</button></div>`, { cls: 'small' });
  if ((await d.done) !== 'yes') return false;
  go('learn', { to }); return true;
}
