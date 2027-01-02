/* The engine speaks English; this turns its log lines and refusals into Arabic. Each row is "pattern|Arabic";
   {} stands for a number or a card name (names are translated too), and the marks come back in the order of [1], [2]… */
import { CARDS, CMDS, COMMANDERS } from '../engine/index.js';
import { N, isAr } from './core.js';
import { oppName } from './battle.js';
import { ULTN } from './card.js';
const ROWS = `{} boots — enemy stealth is readable.|[F:1:اشتغل|اشتغلت] [1]: صارت بطاقات الخصم المخفية مكشوفة لك.
{} boots: {} enemy modules exposed. Draw {}.|[F:1:اشتغل|اشتغلت] [1]: كُشفت [2] من وحدات الخصم، واسحب [3].
{} boots: {} enemy modules exposed.|[F:1:اشتغل|اشتغلت] [1]: كُشفت [2] من وحدات الخصم.
{} boots: +{} recharge while rebooting.|[F:1:اشتغل|اشتغلت] [1]: +[2] شحن أثناء إعادة التشغيل.
{} boots: +{} max NRG, banked.|[F:1:اشتغل|اشتغلت] [1]: +[2] طاقة قصوى.
{} boots: +{} damage on mounted weapons.|[F:1:اشتغل|اشتغلت] [1]: +[2] ضرر للأسلحة المركّبة.
{} boots: +{} melee damage.|[F:1:اشتغل|اشتغلت] [1]: +[2] ضرر للالتحام.
{} boots: +{} hull.|[F:1:اشتغل|اشتغلت] [1]: +[2] هيكل.
{} boots: draw {}. Enemy deck top: {}.|[F:1:اشتغل|اشتغلت] [1]: اسحب [2]، وأعلى مجموعة الخصم [3].
{} boots: draw {}.|[F:1:اشتغل|اشتغلت] [1]: اسحب [2].
{} boots: {} back to hand.|[F:1:اشتغل|اشتغلت] [1]: [2] تعود إلى اليد.
{} boots: nothing to salvage.|[F:1:اشتغل|اشتغلت] [1]: لا شيء في الخردة.
{} boots: a Weapon requisitioned from the deck.|[F:1:اشتغل|اشتغلت] [1]: استدعى سلاحًا من المجموعة.
{} boots: {} requisitioned from the deck. +{} NRG.|[F:1:اشتغل|اشتغلت] [1]: استدعى [2] من المجموعة و+[3] طاقة.
{} boots: {} requisitioned from the deck. Next attack +2 per hit.|[F:1:اشتغل|اشتغلت] [1]: استدعى [2] من المجموعة وهجومك القادم +2 لكل ضربة.
{} boots: {} requisitioned from the deck.|[F:1:اشتغل|اشتغلت] [1]: استدعى [2] من المجموعة.
{} boots: no Weapon left in the deck.|[F:1:اشتغل|اشتغلت] [1]: لا سلاح متبقيًا في المجموعة.
{} boots: drains {}, banks {}.|[F:1:اشتغل|اشتغلت] [1]: يسحب [2] ويخزّن [3].
{} boots: drains {}.|[F:1:اشتغل|اشتغلت] [1]: يسحب [2].
{} boots: Heat Lock purged, +{} NRG.|[F:1:اشتغل|اشتغلت] [1]: زال القفل الحراري، +[2] طاقة.
{} boots: {} weapons reloaded.|[F:1:اشتغل|اشتغلت] [1]: أُعيدت تعبئة أسلحة [2].
{} boots: {} integrity patched.|[F:1:اشتغل|اشتغلت] [1]: رُممت [2] صلابة.
{} boots: a {}-point shield over empty hardpoint {}.|[F:1:اشتغل|اشتغلت] [1]: درع بـ[2] نقاط فوق خانة السلاح الفارغة [3].
{} boots: no empty hardpoint, {} reinforced.|[F:1:اشتغل|اشتغلت] [1]: لا خانة سلاح فارغة، فدُعّمت [2].
{} boots: nothing to shield.|[F:1:اشتغل|اشتغلت] [1]: لا شيء ليحميه.
{} boots: every status purged.|[F:1:اشتغل|اشتغلت] [1]: زالت كل التأثيرات.
{} boots: Overdrive line raised to 40%.|[F:1:اشتغل|اشتغلت] [1]: يبدأ الإنهاك الأقصى عند 40٪.
{} boots: +{} NRG.|[F:1:اشتغل|اشتغلت] [1]: +[2] طاقة.
{} boots: every module re-cloaked, enemy radar dropped.|[F:1:اشتغل|اشتغلت] [1]: اختفت كل وحداتك وسقط رادار الخصم.
3 PIERCE back (their gyro-stabilizer keeps the stance controls alive).|يرتد 3 ضرر مخترق، وتبقى وضعيته عاملة بالمثبت.
3 PIERCE back, and their stance controls are dead for 2 turns.|يرتد 3 ضرر مخترق، وتتعطل وضعيته دورين.
You commit {} (LV{}): {} point(?:s)? spent — {} left.|أنزلت [1] (مستوى [2]): صُرفت [PN:3] وبقي [4].
{} commits {} (LV{}): {} point(?:s)? spent — {} left.|[1] أنزل [2] (مستوى [3]): صرف [PA:4] وبقي [5].
{} is UNDER-POINTED: LV{} → LV{}, −{}% hull and reactor ({} HP / {} NRG). No gear above LV{}.|نقاط [1] لا تكفي: من المستوى [2] إلى [3]، والهيكل والمفاعل أقل بـ[4]٪ ([5] هيكل، [6] طاقة).
Emergency drop! You reveal: {}.|إنزال طارئ! كشفت: [1].
{} calls an emergency drop and reveals: {}.|إنزال طارئ عند [1]، وكشف: [2].
The other revealed cards go back into the deck, and it is shuffled.|عادت البطاقات الأخرى إلى المجموعة وخُلطت.
LAST STAND — your points are spent. The hangar seals; if this Mech falls the match is over.|الصمود الأخير: نفدت نقاطك وأُغلق الهانجر، فإن سقطت هذه الميكا انتهت المباراة.
{}: LAST STAND — points spent. The hangar seals; if this Mech falls the match is over.|الصمود الأخير عند [1]: نفدت نقاطه، فإن سقطت ميكاه انتهت المباراة.
You weld {} as a Support Core (+{} max hull, +{} max NRG, +{} recharge, +{} dmg).|لحمت [1] نواة دعم: +[2] أقصى هيكل، +[3] أقصى طاقة، +[4] شحن، +[5] ضرر.
{} welds {} as a Support Core (+{} max hull, +{} max NRG, +{} recharge, +{} dmg).|[1] يلحم [2] نواة دعم: +[3] أقصى هيكل، +[4] أقصى طاقة، +[5] شحن، +[6] ضرر.
You install {} face-up (−{} NRG).|ركّبت [1] [F:1:مكشوفًا|مكشوفة] (−[2] طاقة).
You install {} face-down (−{} NRG).|ركّبت [1] [F:1:مقلوبًا|مقلوبة] (−[2] طاقة).
You install {} face-up.|ركّبت [1] [F:1:مكشوفًا|مكشوفة].
You install {} face-down.|ركّبت [1] [F:1:مقلوبًا|مقلوبة].
{} installs a module face-down.|[1] يركّب وحدة مقلوبة.
{} installs {}.|[1] يركّب [2].
OVERDRIVE! Your {} unlocks its Ultimate: {}.|الإنهاك الأقصى! [1] [F:1:يفتح ضربته|تفتح ضربتها] القصوى: [2].
OVERDRIVE! {}'s {} unlocks its Ultimate: {}.|الإنهاك الأقصى! [2] عند [1] [F:2:يفتح ضربته|تفتح ضربتها] القصوى: [3].
VICTORY — {} Mechs destroyed.|انتصار: دُمّرت [1] ميكا.
DEFEAT — {} Mechs destroyed.|هزيمة: دُمّرت [1] ميكا.
VICTORY — {}.|انتصار: [1].
DEFEAT — {}.|هزيمة: [1].
Bay Lockout: weapon bay {} ({}) is locked for their next 2 turns.|إغلاق الخانة: [2] مقفل في دوريه القادمين.
Bay Lockout: weapon bay {} is locked for their next 2 turns.|إغلاق الخانة: خانة السلاح [1] مقفلة في دوريه القادمين.
{} armed — it fires if the blow would be lethal.|[1] جاهز: ينطلق إن كانت الضربة قاتلة.
{} armed — it fires if a plate breaks.|[1] جاهز: ينطلق إن تحطمت صفيحة.
Hangar bay {} launches {} — fresh core, full hull and reactor.|الهانجر [1] يطلق [2] بهيكل ومفاعل كاملين.
{} launches {} — fresh core, full hull and reactor.|[1] يطلق [2] بهيكل ومفاعل كاملين.
Your reactor goes offline — REBOOT (dry tank).|مفاعلك توقف: إعادة تشغيل بعد نفاد الطاقة.
Your reactor goes offline — REBOOT (voluntary).|مفاعلك توقف: إعادة تشغيل باختيارك.
{}'s reactor goes offline — REBOOT (dry tank).|توقف مفاعل [1]: إعادة تشغيل بعد نفاد الطاقة.
{}'s reactor goes offline — REBOOT (voluntary).|توقف مفاعل [1]: إعادة تشغيل باختياره.
ARSENAL COVER: the stun slides off the armoured weapon bay.|غطاء الترسانة: الشلل لا يصيب خانة السلاح المدرعة.
ECM Scrambler Shroud: the targeting lock finds nothing.|غطاء التشويش: التصويب لا يجد هدفًا.
{} shatters — out of rounds.|[1]: [F:1:تحطم|تحطمت] بعد آخر طلقة.
{} shatters — {} spills through.|[F:1:تحطم|تحطمت] [1]، وتسرّب [2] ضرر.
{} shatters — {}.|[F:1:تحطم|تحطمت] [1].
{} shatters.|[F:1:تحطم|تحطمت] [1].
{} feeds on the wreckage: +1 integrity.|[1] [F:1:يتغذى|تتغذى] على الحطام: +1 صلابة.
BREACH SHOCK: no weapon to take it — the reactor loses 1 NRG.|صدمة الاختراق: لا سلاح يتحملها، فيخسر المفاعل نقطة طاقة.
BREACH SHOCK: every active weapon loses 1 durability.|صدمة الاختراق: كل سلاح عامل يخسر طلقة.
COUNTER-SNIPER: the scan trips the transponder — plate breaks, 2 damage to the scanner, you draw a card.|قنص مضاد: المسح فعّل المرسل، فتحطمت الصفيحة وأصابت الماسح بضررين وسحبت بطاقة.
Ceramic Shatter Plate swallows the whole attack and dies.|الصفيحة الخزفية تبتلع الهجوم كله وتتحطم.
Kinetic Arrest Foam: the shot is cut to {}.|رغوة الإيقاف: خُفّضت الطلقة إلى [1].
Prismatic Lens scatters the beam: +{} NRG.|العدسة المنشورية تشتت الشعاع: +[1] طاقة.
Segmented Breakaway: only 1 integrity can go.|الدرع المجزأ: لا يخسر إلا نقطة صلابة واحدة.
Vapor-Coat bursts into a smoke cloud.|طلاء البخار ينفجر سحابة دخان.
Glass-Weave shatters into the blade — enemy weapons are chipped.|النسيج الزجاجي يتحطم على النصل ويؤذي أسلحة الخصم.
Inductive Super-Capacitor drinks the beam: +{} NRG.|المكثف الحثي يمتص الشعاع: +[1] طاقة.
Glowing Slag Plate ignores {} damage (reactor low).|صفيحة الخبث تتجاهل [1] ضرر لأن المفاعل منخفض.
Titanium Bulkhead ignores a shot under 3.|حاجز التيتانيوم يتجاهل طلقة أقل من 3.
Chaff Dispenser Pod: the whole attack hits a cloud of foil — and it re-hides.|موزع الرقائق: الهجوم كله يصيب سحابة رقائق، ثم يعود للاختفاء.
Photon Mirror throws the beam back into empty space.|مرآة الفوتون ترد الشعاع إلى الفراغ.
Photon Mirror reflects {} into {}!|مرآة الفوتون تعكس [1] إلى [2]!
Thermal Ghost bursts — {} enemy face-down card(?:s)? exposed.|الشبح الحراري ينفجر ويكشف [1] من بطاقات الخصم المقلوبة.
Symmetrical Load Plate shares {} with {}.|صفيحة الحمل المتماثل تتقاسم [1] مع [2].
Arc-Discharge Mesh shocks the attacker: −{} NRG.|شبكة التفريغ تصعق المهاجم: −[1] طاقة.
Hydraulic Spike Treads throw {} back.|الأشواك الهيدروليكية ترد [1] ضرر.
Mag-Snare Plating clamps their joints: no stance change next turn.|الفخ المغناطيسي يقبض على مفاصله: لا تغيير وضعية في الدور القادم.
Piezo-Kinetic Dynamo: +1 NRG.|الدينامو الحركي: +1 طاقة.
Ordnance Feed Conduit primes your barrels: −1 NRG per shot next turn.|قناة الذخيرة تجهز أسلحتك: طاقة أقل بنقطة لكل طلقة في الدور القادم.
Counter-Battery Array answers with {} free return shot(?:s)?.|البطارية المضادة ترد بـ[1] طلقة مجانية.
Abrasive Grit grinds {}: −1 durability.|صفيحة الحبيبات تبرد [1]: −1 طلقة.
ERA Blast Bricks detonate: 3 straight to the attacker.|الطوب المتفجر ينفجر: 3 ضرر مباشر للمهاجم.
Blinding Flare: enemy radars go dark.|وهج معمٍ: رادارات الخصم مظلمة.
Sonic Feedback: the attacking barrel is stunned.|الارتداد الصوتي: شُلّ السلاح المهاجم.
Cryo-Vent Jacket: their weapons cost +1 NRG next turn.|سترة التبريد: أسلحته أغلى بنقطة في الدور القادم.
Copper Heat-Sink dumps all reactor heat.|المشتت النحاسي يصرّف كل حرارة المفاعل.
Rad-Siphon Array pulls {} NRG from the enemy ({} banked).|مصفوفة السحب تأخذ [1] طاقة من الخصم (خُزّن [2]).
Ionic Spillover Tap converts {} overflow into {} NRG.|صنبور الفائض يحوّل [1] ضرر زائد إلى [2] طاقة.
Overdrive Battery Plate: OVERDRIVE latched for free.|صفيحة بطارية الإنهاك: دخلت الإنهاك الأقصى مجانًا.
Interlocking Fortress Plate: the overflow is swallowed.|صفيحة الحصن المتشابكة: ابتلعت الضرر الزائد.
Vacuum Crumple Zone: your weapons gain +1 damage next turn.|منطقة الانضغاط: أسلحتك +1 ضرر في الدور القادم.
Hangar Telemetry Link primes {}: +2 NRG and a 2-point barrier on launch.|وصلة الهانجر تجهز [1]: +2 طاقة وحاجز بنقطتين عند الانطلاق.
Repair-Drone Hive restores {} hull.|خلية طائرات الإصلاح ترمم [1] هيكل.
Repair-Drone Hive patches the reserve {} (−2 damage).|خلية طائرات الإصلاح ترمم الاحتياطي [1].
Molecular Template Slab finds no twin in the deck.|القالب الجزيئي لم يجد نسخة في المجموعة.
Holo-Decoy projects a 2-point decoy layer over {}.|الشرك الهولوغرافي يغطي [1] بطبقة من نقطتين.
Holo-Decoy wraps itself in a 2-point decoy layer.|الشرك الهولوغرافي يلف نفسه بطبقة من نقطتين.
Bio-Nanite Weave knits +1 integrity.|نسيج النانو يرمم نقطة صلابة.
Transient Plasma Screen decays: −1 integrity.|ستار البلازما يتلاشى: −1 صلابة.
Blackout Stealth Weave re-cloaks one of your modules.|نسيج التعتيم يخفي إحدى وحداتك من جديد.
Mirage Lattice Plate bursts into optical clones: +2 safe radar sectors on the next attack.|صفيحة السراب الشبكية تتشظّى إلى أطياف: قطاعان آمنان إضافيان أمام الهجوم القادم.
Wraith Phase Bulwark absorbs all overflow and draws a card.|متراس الطيف الطوري ابتلع الضرر الزائد وسحب لك بطاقة.
Wraith Phase Bulwark absorbs all overflow.|متراس الطيف الطوري ابتلع الضرر الزائد.
Eclipse Sovereign Shell shatters in a phase surge: next attack deals +2 per hit.|درع سيّد الكسوف يتشظّى بنبضة طورية: هجومك القادم يسبب +2 لكل ضربة.
Phase Prism Shroud refracts {} off the first shot.|غطاء منشور الطور شتّت [1] من أول طلقة.
Spectral Siphon Shroud siphons {} NRG from the attacker (+{} banked).|رداء السحب الطيفي سحب [1] طاقة من المهاجم (+[2] لمفاعلك).
Frequency-Hopper Shield swaps bays.|درع قفز التردد يبدّل خانته.
Drop-Pod Aegis burns out.|درع كبسولة الإنزال احترق.
{} is hauled back into your hand (+1 NRG).|[1] تعود إلى يدك (+1 طاقة).
Jettison Carbon Slats blown clear: HEAT LOCK and weapon stun purged.|ألواح الكربون تُقذف بعيدًا: زال القفل الحراري وشلل السلاح.
Ordnance-Mend Plating feeds {} barrel(?:s)? +1 durability.|صفيحة الترميم تعطي [1] سلاحًا طلقة إضافية.
The second barrel is gone — that pull is lost.|السلاح الثاني اختفى، فضاعت طلقته.
Generator Overspeed recoil: −{} hull.|ارتداد تسريع المولد: −[1] هيكل.
You answer with {}.|رددت بـ[1].
{} answers with {}.|[1] يرد بـ[2].
The beam is bled into the reactor: +{} NRG.|الشعاع يتحول إلى المفاعل: +[1] طاقة.
The barrel that threw it is finished on the spot.|السلاح الذي أطلقه انتهى في مكانه.
Cold Start contract: {} takes the field with +1 NRG.|عقد البداية الباردة: [1] تنزل بطاقة إضافية.
Reserve Barrier contract: {} arrives behind a 3 HP barrier.|عقد حاجز الاحتياط: [1] تصل خلف حاجز بثلاث نقاط.
You deploy {} as Primary.|أنزلت [1] إلى الساحة.
{} deploys {} as Primary.|[1] ينزل [2] إلى الساحة.
Support Core {} cut loose.|فُصلت نواة الدعم [1].
You station {} in the Hangar.|وضعت [1] في الهانجر.
{} stations a reserve in the Hangar.|[1] يضع احتياطيًا في الهانجر.
Refit: {} scrapped.|استبدال: ذهبت [1] إلى الخردة.
You lay {} as a Shield Overlay.|وضعت [1] غشاءً واقيًا.
{} lays {} as a Shield Overlay.|[1] يضع [2] غشاءً واقيًا.
EMP Grid Pulse burns {} NRG out of the enemy reactor.|النبضة الكهرومغناطيسية تحرق [1] طاقة من مفاعل الخصم.
{} recovered.|استُعيدت [1].
{} enemy cards burned out of stealth.|كُشفت [1] من بطاقات الخصم المخفية.
Gyro-stabilizer shrugs off the guidance jam.|المثبت الجيروسكوبي يصمد أمام تشويش التوجيه.
Supply Pull: {} taken from the top 3.|سحب الإمداد: أُخذت [1] من أعلى ثلاث بطاقات.
Field Authorization: this Order is free — the Mech card returns to your hand.|تفويض ميداني: هذا الأمر مجاني، وتعود بطاقة الميكا إلى يدك.
You sacrifice {} — COMMAND: {}.|ضحيت بـ[1]. الأمر: [2].
{} sacrifices {} — COMMAND: {}.|[1] يضحي بـ[2]. الأمر: [3].
MISFIRE! 2 kinetic into your own hull.|ارتداد! ضرران في هيكلك.
MISFIRE! 2 kinetic into their own hull.|ارتداد! ضرران في هيكله.
Overcharge Gamble: HIT — damage doubled!|مغامرة الشحن الزائد: أصابت، والضرر مضاعف!
Plasma ward turns the blade away.|حاجز البلازما يصد النصل.
Targeting radar: {} safe of 6 around your Mech. It stops on a safe one: the attack is deflected.|رادار التصويب: [1] من 6 قطاعات آمنة حول ميكاك. توقف عند قطاع آمن، فانحرف الهجوم.
Targeting radar: {} safe of 6 around your Mech. It stops outside them: the attack hits.|رادار التصويب: [1] من 6 قطاعات آمنة حول ميكاك. توقف خارجها، فأصاب الهجوم.
Targeting radar: {} safe of 6 around the enemy Mech. It stops on a safe one: the attack is deflected.|رادار التصويب: [1] من 6 قطاعات آمنة حول ميكا الخصم. توقف عند قطاع آمن، فانحرف الهجوم.
Targeting radar: {} safe of 6 around the enemy Mech. It stops outside them: the attack hits.|رادار التصويب: [1] من 6 قطاعات آمنة حول ميكا الخصم. توقف خارجها، فأصاب الهجوم.
Transient Plasma Screen: PIERCE has nothing to bite on.|ستار البلازما: الاختراق لا يجد ما يخترقه.
Holographic decoy eats shot {}.|الشرك الهولوغرافي يبتلع الطلقة [1].
Catch-up: You are behind, so gear comes back from the scrap: {}.|تعويض المتأخر: عادت إلى يدك من الخردة: [1].
Catch-up: {} is behind, so gear comes back from the scrap: {}.|تعويض المتأخر: عادت إلى يد [1] من الخردة: [2].
Catch-up: You are behind, extra cards drawn: {}.|تعويض المتأخر: بطاقات إضافية سحبتها: [1].
Catch-up: {} is behind, extra cards drawn: {}.|تعويض المتأخر: بطاقات إضافية سحبها [1]: [2].
{} soaks {} of shot {}'s damage.|[1] تمتص [2] من ضرر الطلقة [3].
{} soaks shot {}.|[1] تمتص الطلقة [2].
IFF spoof wrecks a reserve in the attacker's hangar!|تزييف الهوية يدمر احتياطيًا في هانجر المهاجم!
Holo decoy layer soaks {}.|طبقة الشرك تمتص [1].
Pulse-Core Shielding burns 1 NRG: the plate refuses to break.|درع النواة النابضة يحرق نقطة طاقة: الصفيحة ترفض أن تتحطم.
Smoke swallows the hit — nothing lands on the hull.|الدخان يبتلع الضربة، ولا يصل شيء إلى الهيكل.
{} steals {} NRG.|[1] يسرق [2] طاقة.
Ramming Prow is spent in the strike.|مقدمة الصدم استُهلكت في الضربة.
Phase-Shift Cloak slips to another bay and re-cloaks your arsenal.|عباءة الطور تنتقل إلى خانة أخرى وتخفي ترسانتك من جديد.
Plate recoil throws {} back.|ارتداد الصفيحة يرد [1] ضرر.
Reactive Shock Plating: {} back.|الدرع الصادم يرد [1] ضرر.
Spare melee mount bites back: 1 PIERCE.|سلاح الالتحام الاحتياطي يرد: ضرر مخترق واحد.
Recoil Deterrence: 1 back.|ردع الارتداد: ضرر واحد للمهاجم.
Counter-battery: {} kinetic into the attacker.|بطارية مضادة: [1] ضرر في المهاجم.
Auxiliary fire support brands the breach.|الدعم الناري يزيد أثر الاختراق.
CORROSION takes hold ({} hull per standby, 2 standbys).|بدأ التآكل: [1] هيكل مع كل استعداد، مرتين.
{}: their next weapon attack costs +1 NRG.|[1]: هجومه القادم أغلى بنقطة.
{} feeds: +{} hull.|[1] [F:1:يتغذى|تتغذى]: +[2] هيكل.
{} jams system bay {}.|[1] يعطل خانة النظام [2].
{} melts {} more off {}.|[1] يذيب [2] إضافية من [3].
Gear-Breaker rakes {}: −3 rounds.|كاسر التروس يمزق [1]: −3 طلقات.
Fragmentation shrapnel rakes every other plate for 2.|الشظايا تصيب كل صفيحة أخرى بضررين.
→ {} \\({}/{} left\\).|النتيجة: [1] (بقي [2] من [3]).
→ {}.|النتيجة: [1].
Spillover Brake: the overflow is cancelled.|كابح الفائض: أُلغي الضرر الزائد.
CORE-GUARD COLLAR shatters to cancel the killing blow — hull holds at 1.|طوق حماية النواة يتحطم ليلغي الضربة القاتلة، ويبقى الهيكل عند 1.
HEAT LOCK: no recharge, Reboot cannot start.|قفل حراري: لا شحن ولا إعادة تشغيل.
SYSTEM JAMMING: {} stealthed module(?:s)? exposed.|تشويش الأنظمة: كُشفت [M:1].
MODULE STUN: weapon bay {} disabled.|شلل: تعطلت خانة السلاح [1].
MODULE STUN: system bay {} disabled.|شلل: تعطلت خانة النظام [1].
{} is DESTROYED.|[F:1:دُمّر|دُمّرت] [1].
Legacy Protocol Armor is cut free before the wreck goes cold.|درع الإرث يُفصل قبل أن يبرد الحطام.
ULTIMATE — {}!|الضربة القصوى: [1]!
{} ULTIMATE — {}!|[1] يطلق الضربة القصوى: [2]!
No live hardpoint — the moment is wasted.|لا سلاح جاهز، ضاعت اللحظة.
Stole {} NRG (banked {}).|سُرقت [1] طاقة (خُزّن [2]).
+{} hull, every status purged.|+[1] هيكل، وزالت كل التأثيرات.
5 integrity off every enemy plate; all stealth stripped.|كل صفيحة للخصم خسرت 5 صلابة، وكُشف كل مخفي.
Every enemy weapon bay shut down (stance held by a gyro-stabilizer).|تعطلت كل أسلحة الخصم، وثبتت وضعيته بالمثبت.
Every enemy weapon bay shut down; forced into Aegis.|تعطلت كل أسلحة الخصم وأُجبر على وضعية الدفاع.
The capacitors fire dry.|المكثفات فارغة.
Kinetic Overload: {} direct hull damage.|الحمل الحركي: [1] ضرر مباشر للهيكل.
Repair Swarm: +{} hull.|سرب الإصلاح: +[1] هيكل.
Repair Swarm patches {} hull behind the broken plate.|سرب الإصلاح يرمم [1] هيكل خلف الصفيحة المحطمة.
Grounding Spike: 2 PIERCE.|وتد التأريض: ضرران مخترقان.
Grounding Spike bleeds 2 off the beam.|وتد التأريض يخفض الشعاع ضررين.
Ghost Step: every module slips back into stealth.|خطوة الشبح: كل وحداتك عادت للاختفاء.
Ghost Step: the targeting radar gets at least 3 safe sectors of 6.|خطوة الشبح: 3 قطاعات آمنة من 6 على الأقل في رادار التصويب.
Barrier Lattice: −2 on every attack until your next turn.|شبكة الحواجز: كل هجوم أضعف بـ2 حتى دورك القادم.
Barrier Lattice: a 3-point barrier rises.|شبكة الحواجز: ارتفع حاجز بثلاث نقاط.
Kill Switch: drains {} and jams their heaviest barrel.|مفتاح القتل: يسحب [1] ويعطل أثقل أسلحته.
Reactor Kill Switch drains 3 at their standby.|مفتاح قتل المفاعل يسحب 3 عند استعداده.
Berserk: +2 per shot this turn.|الهياج: +2 لكل طلقة هذا الدور.
Berserk Protocol: your next attack hits +2 per shot.|بروتوكول الهياج: هجومك القادم +2 لكل طلقة.
Magnetic Deflector recharges the racks: +2 rounds.|الحارف المغناطيسي يعيد التعبئة: +2 طلقة.
Magnetic Deflector bends the round: −2.|الحارف المغناطيسي يحرف الطلقة: −2.
Cryo Snare fires.|انطلق فخ التجميد.
Cryo Snare grips the attacker.|فخ التجميد يقبض على المهاجم.
Scrap Magnet: {} back to hand.|مغناطيس الخردة: [1] تعود إلى اليد.
Scrap Magnet tears {} rounds out of the firing barrel.|مغناطيس الخردة ينتزع [1] طلقات من السلاح المهاجم.
Adrenal Surge: +{} NRG.|دفعة الأدرينالين: +[1] طاقة.
ADRENAL SURGE! The frame refuses to fall — 2 hull left.|دفعة الأدرينالين! الميكا ترفض السقوط، وبقي 2 هيكل.
Sensor Ghost: enemy radar reads nothing.|شبح المستشعر: رادار الخصم لا يقرأ شيئًا.
Sensor Ghost: the shot loses its lock.|شبح المستشعر: الطلقة تفقد هدفها.
Hammer Protocol: Basic Melee Strike +2 and free this turn.|بروتوكول المطرقة: اللكمة +2 ومجانية هذا الدور.
Hammer Protocol primes a 3-point counterblow.|بروتوكول المطرقة يجهز ضربة مضادة بثلاث نقاط.
Siphon Net steals {} NRG.|شبكة السحب تسرق [1] طاقة.
Siphon Net swallows the beam: +2 NRG.|شبكة السحب تبتلع الشعاع: +2 طاقة.
Plate Forge: {} plates +1.|مصهر الصفائح: [1] صفائح +1.
Plate Forge absorbs {} of the spillover.|مصهر الصفائح يمتص [1] من الفائض.
Countermeasure Burst: draw 1.|دفعة مضادة: اسحب بطاقة.
Countermeasure Burst: −2 on every incoming shot.|دفعة مضادة: −2 على كل طلقة قادمة.
Thermal Lance Uplink: 4 PIERCE.|وصلة الرمح الحراري: 4 ضرر مخترق.
Thermal Lance Uplink fires at their standby: 2 PIERCE.|وصلة الرمح الحراري تطلق عند استعداده: ضرران مخترقان.
Fortress Mode: −3 on every attack until your next turn.|وضع الحصن: كل هجوم أضعف بـ3 حتى دورك القادم.
Fortress Mode: −3 and a 2-point barrier.|وضع الحصن: −3 وحاجز بنقطتين.
Phantom Mirror: modules re-cloaked, enemy radar blinded.|مرآة الشبح: اختفت وحداتك وعمي رادار الخصم.
Phantom Mirror: the strike hits a mirage — 2 PIERCE back.|مرآة الشبح: الضربة تصيب سرابًا، ويرتد ضرران مخترقان.
Overclock Cascade: every weapon fires free this turn.|شلال التسريع: كل الأسلحة مجانية هذا الدور.
OVERCLOCK CASCADE! Survives at 1 hull, +5 NRG.|شلال التسريع! تنجو بنقطة هيكل واحدة و+5 طاقة.
Field Medic: every status cleansed.|المسعف الميداني: زالت كل التأثيرات.
Field Medic Routine cancels the Heat Lock.|المسعف الميداني يلغي القفل الحراري.
Decoy Beacon: the next attack on you loses 4.|منارة الشرك: الهجوم القادم عليك أضعف بـ4.
Decoy Beacon pulls the shot wide: −2.|منارة الشرك تحرف الطلقة: −2.
Ammo Cook-Off: {} burns its rack — 3 PIERCE.|اشتعال الذخيرة: [1] يحرق مخزنه، 3 ضرر مخترق.
Ammo Cook-Off: the round detonates in its own barrel.|اشتعال الذخيرة: الطلقة تنفجر داخل سلاحها.
Reactor Bleed: their next recharge is taxed 2.|نزيف المفاعل: شحنه القادم أقل بـ2.
Reactor Bleed taxes 2 NRG at their standby.|نزيف المفاعل يأخذ 2 طاقة عند استعداده.
Lockdown Grid: their stance is frozen for 2 turns.|شبكة الإغلاق: وضعيته مجمدة دورين.
Lockdown Grid fails: gyro-stabilized.|شبكة الإغلاق فشلت أمام المثبت.
Lockdown Grid: their stance controls are locked this turn.|شبكة الإغلاق: وضعيته مقفلة هذا الدور.
Kinetic Mirror: +1 NRG, draw 1.|المرآة الحركية: +1 طاقة واسحب بطاقة.
Kinetic Mirror: −1, and 2 PIERCE back.|المرآة الحركية: −1، ويرتد ضرران مخترقان.
Bay Lockout: the firing bay seizes — −2 now, locked through their next turn.|إغلاق الخانة: السلاح المهاجم تعطل، −2 الآن ومقفل حتى نهاية دوره القادم.
Plate Clamp: the enemy cannot install armor or lay overlays next turn.|مشبك الصفائح: لا يركّب الخصم دروعًا في الدور القادم.
Plate Clamp springs: no armor installs this turn.|مشبك الصفائح: لا تركيب دروع هذا الدور.
Overdrive Jammer: their Ultimate is jammed for 2 turns.|مشوش الإنهاك: ضربته القصوى معطلة دورين.
Overdrive Jammer springs: no Ultimate this turn.|مشوش الإنهاك: لا ضربة قصوى هذا الدور.
Command Scrambler: the enemy cannot issue Orders next turn.|مشوش الأوامر: لا أوامر للخصم في الدور القادم.
Command Scrambler springs: their Orders are scrambled this turn.|مشوش الأوامر: أوامره معطلة هذا الدور.
System Blackout: {} enemy system bay(?:s)? dark through their next turn.|تعتيم الأنظمة: [1] من خانات أنظمته مظلمة حتى نهاية دوره القادم.
System Blackout springs: their systems are dark this turn.|تعتيم الأنظمة: أنظمته مظلمة هذا الدور.
Signal Hijack: the enemy scraps {} from hand.|اختطاف الإشارة: يرمي الخصم [1] من يده.
Signal Hijack: you scrap {} from hand.|اختطاف الإشارة: ترمي [1] من يدك.
Signal Hijack: they scrap {} from hand.|اختطاف الإشارة: يرمي الخصم [1] من يده.
Vanguard Rally: +{} hull, +1 per shot this turn.|حشد الطليعة: +[1] هيكل و+1 لكل طلقة هذا الدور.
Vanguard Rally: the fallen frame calls in 2 cards.|حشد الطليعة: الميكا الساقطة تستدعي بطاقتين.
Overwatch: 3 PIERCE will answer this attack.|المراقبة: 3 ضرر مخترق يرد على هذا الهجوم.
Hardlight Bulwark: −3 on the incoming attack.|حصن الضوء الصلب: −3 على الهجوم القادم.
Phase Step: the targeting radar gets at least 3 safe sectors of 6.|خطوة الطور: 3 قطاعات آمنة من 6 على الأقل في رادار التصويب.
Reactor Spike: +{} NRG, −2 hull.|طفرة المفاعل: +[1] طاقة، −2 هيكل.
Armor Lockdown: {} integrity restored.|تثبيت الدروع: عادت [1] صلابة.
Hunter's Mark: +3 per shot this turn.|علامة الصياد: +3 لكل طلقة هذا الدور.
System Crash: {} enemy system bays go dark.|انهيار الأنظمة: [1] من خانات أنظمة الخصم أظلمت.
Resupply Drop: draw 2.|إنزال الإمداد: اسحب بطاقتين.
Coolant Flush: statuses purged, +1 NRG.|غسل المبرد: زالت التأثيرات و+1 طاقة.
Salvo Primer: +1 round in every rack.|تجهيز الرشقة: طلقة إضافية لكل سلاح.
{} weapons (and the Basic Melee Strike) are disabled for the enemy next turn.|أسلحة الخصم من نوع [1] ولكمته معطلة في الدور القادم.
{} weapons are disabled for the enemy next turn.|أسلحة الخصم من نوع [1] معطلة في الدور القادم.
{} attack smothered: −2, and their {} weapons are off through their next turn.|خُنق هجوم [1]: −2، وهذه الأسلحة معطلة حتى نهاية دوره القادم.
Kinetic Shunt: {} integrity moved between plates.|التحويل الحركي: انتقلت [1] صلابة بين الصفائح.
Kinetic Shunt redirects the attack to another plate, −1 damage.|التحويل الحركي يوجه الهجوم إلى صفيحة أخرى، −1 ضرر.
Spall Trap detonates a spent plate: 2 PIERCE.|فخ الشظايا يفجر صفيحة مستهلكة: ضرران مخترقان.
Reactive Spall Trap: spillover negated, 2 back at the attacker.|فخ الشظايا: أُلغي الفائض ويرتد ضرران.
Point-Defense Pulse: multi-shot weapons +1 per shot this turn.|نبضة الدفاع: الأسلحة متعددة الطلقات +1 لكل طلقة هذا الدور.
Point-Defense Pulse: −1 on every incoming shot.|نبضة الدفاع: −1 على كل طلقة قادمة.
Thermal Mirror: your next Energy attack Heat-Locks even through plating.|المرآة الحرارية: هجومك الطاقي القادم يقفل حراريًا حتى عبر الدروع.
Thermal Reflection Matrix negates the beam; attacker taxed 2 NRG.|مصفوفة الانعكاس تلغي الشعاع، ويخسر المهاجم 2 طاقة.
Counter-Thrust: Basic Melee Strike +2 and free this turn.|الدفع المضاد: اللكمة +2 ومجانية هذا الدور.
Counter-Thrust Actuator catches the blow: 2 recoil.|الدفع المضاد يمسك الضربة: يرتد ضرران.
Targeting Override: your attack ignores Evasive this turn.|تجاوز التصويب: هجومك يتجاهل المراوغة هذا الدور.
Targeting Override forces the Overcharge Gamble to MISFIRE.|تجاوز التصويب يجعل مغامرة الشحن الزائد ترتد.
Emergency Capacitance: 3 PIERCE.|السعة الطارئة: 3 ضرر مخترق.
Emergency Capacitance Buffer: +3 NRG — the lock is averted.|السعة الطارئة: +3 طاقة، وتجنبت القفل.
Emergency Capacitance Buffer: +3 NRG.|السعة الطارئة: +3 طاقة.
Surge Siphon: −2 hull, +3 NRG.|سحب الطفرة: −2 هيكل، +3 طاقة.
Resonant Surge Siphon: drains 2 and disables their costliest weapon.|سحب الطفرة: يسحب 2 ويعطل أغلى أسلحته.
Plasma Bloom vents {} into every enemy plate.|زهرة البلازما تصب [1] في كل صفيحة للخصم.
Plasma Bloom: a {}-point overlay and a ward against blades.|زهرة البلازما: غشاء بـ[1] نقاط وحاجز ضد النصال.
Cryo-Coolant: Heat Lock cleansed, next recharge +2.|سائل التبريد: زال القفل الحراري، والشحن القادم +2.
Cryo-Coolant Purge nullifies the Heat Lock, +1 NRG.|سائل التبريد يلغي القفل الحراري، +1 طاقة.
Grid Disruptor: an enemy system will cost +2 to boot.|معطل الشبكة: تشغيل نظام للخصم أغلى بـ2.
Harmonic Grid Disruptor: their recharge is suppressed.|معطل الشبكة: شحنه متوقف.
Auxiliary Core Bypass retains 2 NRG — no Reboot.|تجاوز النواة يبقي 2 طاقة، فلا إعادة تشغيل.
Nanite Hardening: +2 integrity.|تصليد النانو: +2 صلابة.
Nanite Hardening: the plate gains −2 resistance.|تصليد النانو: الصفيحة تخفض الضرر بـ2.
Bay Jettison: {} down to its last round, +3 NRG.|قذف الخانة: [1] عند آخر طلقة، +3 طاقة.
Emergency Bay Jettison: a module is thrown into the attack's path.|قذف الخانة: وحدة تُرمى في طريق الهجوم.
Ablative Fast-Coupler: armor refits skip the surcharge this turn.|الوصلة السريعة: استبدال الدروع بلا رسم هذا الدور.
Ablative Fast-Coupler: draw 1.|الوصلة السريعة: اسحب بطاقة.
Chassis Realignment: plates swapped.|إعادة المحاذاة: تبادلت الصفيحتان.
Hydraulic Realignment: a 2 HP kinetic barrier intercepts.|إعادة المحاذاة: حاجز بنقطتين يعترض.
Magnetic Salvage: {} back to hand.|الإنقاذ المغناطيسي: [1] تعود إلى اليد.
Magnetic Salvage Line: 2 direct damage to the shooter.|خط الإنقاذ: ضرران مباشران لمطلق النار.
Aegis Resonator: Aegis stance, fists still free this turn.|مرنان الدفاع: وضعية دفاع مع بقاء اللكمة متاحة.
Aegis Resonator: +2 mitigation for this attack.|مرنان الدفاع: هذا الهجوم أضعف بـ2.
Holographic Matrix finds nothing left to hide.|المصفوفة الهولوغرافية لم تجد ما تخفيه.
Holographic Matrix: a module slips back into stealth.|المصفوفة الهولوغرافية: وحدة عادت للاختفاء.
Holographic Projection: a decoy will eat the first shot.|الإسقاط الهولوغرافي: شرك يبتلع أول طلقة.
Deep Sensor Sweep: {} enemy cards exposed.|المسح العميق: كُشفت [1] من بطاقات الخصم.
Deep Sensor Sweep: the attacking burst loses a shot.|المسح العميق: الرشقة المهاجمة تخسر طلقة.
Phantom Ghost Protocol: no sensor reads your frame.|بروتوكول الشبح: لا مستشعر يقرأ ميكاك.
Phantom Ghost Protocol: at least 3 safe sectors of 6 on this attack.|بروتوكول الشبح: 3 قطاعات آمنة من 6 على الأقل أمام هذا الهجوم.
Aerosol Chaff: the next hit to reach bare hull deals nothing.|رذاذ الرقائق: الضربة القادمة على الهيكل المكشوف بلا أثر.
Aerosol Chaff: the shot loses its lock and targets another plate.|رذاذ الرقائق: الطلقة تفقد هدفها وتتحول إلى صفيحة أخرى.
IFF Spoofing: enemy hangar auras suppressed for 2 turns.|تزييف الهوية: هالات هانجر الخصم متوقفة دورين.
IFF Signal Spoofing: half of every round is steered into their own reserve.|تزييف الهوية: نصف كل طلقة يتجه إلى احتياطيه.
Guidance Hijack: the enemy stance is legible.|اختطاف التوجيه: وضعية الخصم مكشوفة.
Tactical Guidance Hijack: their stance this turn bills in full and pays nothing.|اختطاف التوجيه: وضعيته هذا الدور بكلفتها وبلا فائدة.
Emergency Hangar Scramble primed: the reserve launches shielded and armed.|إقلاع طارئ جاهز: الاحتياطي ينطلق محميًا ومسلحًا.
Neural Limit Overdrive: OVERDRIVE latched — Ultimate unlocked.|الحد العصبي: دخلت الإنهاك الأقصى، وفُتحت الضربة القصوى.
Neural Limit: +2 NRG and every debuff purged.|الحد العصبي: +2 طاقة وزالت كل التأثيرات.
Support Module Overclock: {} stats doubled this turn.|تسريع الدعم: أرقام [1] مضاعفة هذا الدور.
Support Overclock: +{} hull from the scrapped core.|تسريع الدعم: +[1] هيكل من النواة المفككة.
Cellular Nanite Reconstruction: +{} hull.|إعادة بناء النانو: +[1] هيكل.
Nanite Reconstruction recovers {} from scrap.|إعادة بناء النانو تستعيد [1] من الخردة.
Last Stand: every weapon fires free this turn.|الصمود الأخير: كل الأسلحة مجانية هذا الدور.
LAST STAND! Survives at 1 hull, untouchable until the turn ends.|الصمود الأخير! تنجو بنقطة هيكل واحدة، ولا يصيبها شيء حتى نهاية الدور.
Catalytic Reactor Meltdown! 4 PIERCE — and the frame goes with it.|انصهار المفاعل! 4 ضرر مخترق، وتذهب الميكا معه.
CATALYTIC MELTDOWN: 6 into the enemy Primary!|انصهار المفاعل: 6 ضرر في ميكا الخصم!
Mutual destruction — the match is a DRAW.|دمار متبادل، والمباراة تعادل.
Retaliation Spikes: Basic Melee +2 and free this turn.|أشواك الانتقام: اللكمة +2 ومجانية هذا الدور.
Impale Retaliation Spikes cancel the blow: 2 PIERCE back.|أشواك الانتقام تلغي الضربة: يرتد ضرران مخترقان.
Flux Dampening Valve: +3 NRG.|صمام التخميد: +3 طاقة.
Flux Dampening Valve voids the beam; attacker taxed 2 NRG.|صمام التخميد يلغي الشعاع، ويخسر المهاجم 2 طاقة.
Armour refit surcharge waived this turn.|رسم استبدال الدروع ملغى هذا الدور.
Intercept Grid: a 2 HP barrier rises.|شبكة الاعتراض: ارتفع حاجز بنقطتين.
Feedback Overload: {} enemy cards burned out of stealth.|ارتداد الحمل: كُشفت [1] من بطاقات الخصم.
Feedback Overload: their system boots cost +2 this standby.|ارتداد الحمل: تشغيل أنظمته أغلى بـ2 الآن.
Plating Surge: +2 integrity.|دفعة التصفيح: +2 صلابة.
Plating Surge Injector: draw 1.|دفعة التصفيح: اسحب بطاقة.
Barrel Overclock: multi-shot bursts +1 per shot this turn.|تسريع السبطانة: الرشقات +1 لكل طلقة هذا الدور.
Barrel Overclock Feed: 2 direct down the firing line.|تسريع السبطانة: ضرران مباشران على خط الإطلاق.
Hangar Retrieval Drone: {} back to hand.|طائرة الاسترجاع: [1] تعود إلى اليد.
Hangar Retrieval Drone slams a reserve into the hangar.|طائرة الاسترجاع تضع احتياطيًا في الهانجر.
Capacitor Leech: drains 2 and jams their costliest barrel.|علقة المكثف: تسحب 2 وتعطل أغلى أسلحته.
Capacitor Leech holds their reactor flat this standby.|علقة المكثف توقف شحن مفاعله الآن.
IFF Misdirection: the shot is steered onto another plate.|تضليل الهوية: تُوجَّه الطلقة إلى صفيحة أخرى.
Nanite Armor Patch: no spillover, 2 kinetic back.|رقعة النانو: لا فائض، ويرتد ضرران.
Thermal Exhaust: 3 PIERCE.|العادم الحراري: 3 ضرر مخترق.
Thermal Exhaust quenches the Heat Lock, +1 NRG.|العادم الحراري يطفئ القفل الحراري، +1 طاقة.
Omni Jammer: enemy hangar auras blinded for 2 turns.|المشوش الشامل: هالات هانجر الخصم متوقفة دورين.
Omni-Directional Jammer: enemy sensors read nothing this round.|المشوش الشامل: مستشعرات الخصم لا تقرأ شيئًا الآن.
Shield Siphon: a Bloom Overlay that turns blades away.|سحب الدرع: غشاء يصد النصال.
Chop-Shop scraps {} for +3 NRG.|ورشة التفكيك تفكك [1] مقابل +3 طاقة.
Chop-Shop drags {} back out of the wreckage.|ورشة التفكيك تخرج [1] من الحطام.
{} armed.|[1] جاهز.
Your {} fires.|انطلق بروتوكولك [1].
{}'s {} fires.|انطلق بروتوكول [1]: [2].
You RUN {} (−{} NRG).|شغّلت [1] (−[2] طاقة).
You RUN {}.|شغّلت [1].
{} runs {} (−{} NRG).|[1] يشغّل [2] (−[3] طاقة).
{} runs {}.|[1] يشغّل [2].
FIELD: {} — {}|ساحة: [1].
Hand full — {} purged (hand overflow).|اليد ممتلئة، فذهبت [1] إلى الخردة.
{} purged (hand overflow).|اليد ممتلئة، فذهبت [1] إلى الخردة.
Core Fatigue tick absorbed.|امتُص إجهاد النواة.
Core Fatigue! {} damage through all plating.|إجهاد النواة! [1] ضرر عبر كل الدروع.
Core Fatigue! Tally {}.|إجهاد النواة! العداد [1].
Toss: {}. You go first.|القرعة: [1]. أنت تبدأ.
Toss: {}. {} goes first.|القرعة: [1]. [2] يبدأ.
You reveal a Mech-less hand: {}. Redraw.|يدك بلا ميكا، فتسحب يدًا جديدة.
{} reveals a Mech-less hand: {}. Redraw.|يد [1] بلا ميكا، فيسحب يدًا جديدة.
— Turn {}: your turn —|الدور [1]: دورك
— Turn {}: {} —|الدور [1]: [2]
Your {} deploys from hand.|أنزلت [1] بديلة من يدك.
{}'s {} deploys from hand.|[1] ينزل [2] بديلة من يده.
Your {} auto-deploys from hand.|[1] [F:1:ينزل|تنزل] تلقائيًا من يدك.
{}'s {} auto-deploys from hand.|[2] [F:2:ينزل|تنزل] تلقائيًا من يد [1].
Telemetry link pays off: +{} NRG and a {}-point barrier.|أثمرت وصلة الهانجر: +[1] طاقة وحاجز بـ[2] نقاط.
Scramble: {} mounted free with a 3 HP launch shield.|إقلاع طارئ: رُكّب [1] مجانًا مع درع بثلاث نقاط.
Energy tax: −{} NRG.|ضريبة الطاقة: −[1].
Corrosion eats {} hull.|التآكل يأكل [1] هيكل.
Aegis stance mends the hull: +{}.|وضعية الدفاع تصلح الهيكل: +[1].
Late emergency drop: {} enters at 75% energy ({}/{}).|إنزال طارئ متأخر: [1] تنزل بطاقة 75٪ ([2]/[3]).
Nanite Synthesis: +1 hull.|تخليق نانوي: +1 هيكل.
{} arrives and draws a card.|[1]: نزلت إلى الميدان وسحبت بطاقة.
{} arrives behind a 3-point barrier.|[1]: نزلت بحاجز يمتص 3 نقاط ضرر.
{} welds its weakest plate: +1 integrity.|[1]: لحام أضعف صفيحة، +1 متانة.
{} loots the broken plate and draws a card.|[1]: حطّمت صفيحة وسحبت بطاقة.
{} takes a trophy: +{} hull.|[1]: أسقطت ميكا، +[2] هيكل.
Corrosion Mist strips plating.|ضباب التآكل يقشر الدروع.
Launch Bay: +{} NRG and a {}-point barrier.|خانة الإنزال: +[1] طاقة وحاجز يمتص [PA:2].
Emergency salvage: the parked reserves are stripped for {}, +{} hull and +{} NRG.|تفكيك الطوارئ: الميكا المركونة دعمت [1] بـ+[2] هيكل و+[3] طاقة.
Hangar pair of one class: +{} max NRG.|خانتا الهانجر من فئة واحدة: +[1] طاقة قصوى.
Hangar pair broken: −{} max NRG.|لم تعد خانتا الهانجر من فئة واحدة: −[1] طاقة قصوى.
Mixed hangar pair: this upgrade costs 1 NRG less.|خانتا الهانجر من فئتين: هذه الترقية أرخص 1 طاقة.
Hangar repair crew: +1 hull ({}/5).|طاقم الهانجر: +1 هيكل ([1]/5).
{} stays dormant (needs {} NRG).|[1] ساكن (يحتاج [2] طاقة).
Stance controls locked.|الوضعية مقفلة.
Siege Anchor Plating: Evasive stance is denied.|صفيحة المرساة: وضعية المراوغة ممنوعة.
Stance: {}.|الوضعية: [1].
Heat Lock: the reactor cannot draw.|قفل حراري: المفاعل لا يشحن.
Reactor recharge suppressed this standby.|شحن المفاعل متوقف الآن.
Reboot draw +{} NRG ({}).|شحن إعادة التشغيل +[1] طاقة ([2]).
Reactor dry and Heat-locked: Reboot cannot start.|المفاعل فارغ ومقفل حراريًا: لا إعادة تشغيل.
Reactor recharge suppressed.|شحن المفاعل متوقف.
Reboot draw +{} NRG.|شحن إعادة التشغيل +[1] طاقة.
Reactor back online ({}), overlays purged.|عاد المفاعل للعمل ([1])، وأزيلت الأغشية.
Reactor back online ({}).|عاد المفاعل للعمل ([1]).
Legacy plate {} is too heavy for {} — it waits for a bigger chassis.|[1] أعلى من مستوى [2]، فينتظر ميكا مستواها أعلى.
Legacy Protocol Armor transfers free onto {}.|درع الإرث ينتقل مجانًا إلى [1].
{} dissipates.|تلاشى [1].
Solar Surge: +{} NRG.|الإشعاع الشمسي: +[1] طاقة.
Already used|استُعملت من قبل
Attack phase only|في طور الهجوم فقط
Combat phase only|في طور القتال فقط
MAIN phase only|في طور الإعداد فقط
Needs Overdrive|تحتاج الإنهاك الأقصى
Needs a Primary|تحتاج ميكا في الساحة
No Primary|لا ميكا في الساحة
This plate always lands face-up|هذا الدرع ينزل مكشوفًا دائمًا
No enemy Primary|لا ميكا للخصم
Offline|المفاعل مطفأ
One command per turn cycle|أمر واحد في كل دورة
Only when attacked|عند تلقي هجوم فقط
Orders scrambled this turn|الأوامر معطلة هذا الدور
The attack is already spent|استُعمل هجوم هذا الدور
Attack already spent this turn|استُعمل هجوم هذا الدور
Ultimate jammed|الضربة القصوى معطلة
Armor clamped this turn|تركيب الدروع ممنوع هذا الدور
Cannot be set face-down|لا توضع مقلوبة
LV{} card — needs a {} (LV{}) chassis|بطاقة مستوى [1] تحتاج ميكا من المستوى [1] أو أعلى
LV{} plate — needs a {} (LV{}) chassis|صفيحة مستوى [1] تحتاج ميكا من المستوى [1] أو أعلى
Linked Dual Salvo not available|الرشقة المزدوجة غير متاحة
Melee disabled|الالتحام معطل
Needs {} NRG|تحتاج [1] طاقة
No melee in Aegis|لا التحام في وضعية الدفاع
No refits while rebooting|لا استبدال أثناء إعادة التشغيل
No such bay|لا توجد خانة متاحة
Overlay slot occupied|خانة الغشاء مشغولة
Overlays are armor cards|الأغشية من بطاقات الدروع
Overlays only while rebooting|الأغشية أثناء إعادة التشغيل فقط
System bays cannot be refitted|خانات الأنظمة لا تُستبدل
Wrong bay type|نوع الخانة مختلف
No action|لا إجراء
No weapon|لا سلاح
Not your combat phase|ليس طور قتالك
Rebooting — weapons offline|إعادة تشغيل، والأسلحة متوقفة
Reactor empty|المفاعل فارغ
You order a shutdown for your next turn.|أمرت بإطفاء ميكاك في دورك القادم.
{} orders a shutdown for its next turn.|[1] يأمر بإطفاء ميكاه في دوره القادم.
The reactor is full again: the ordered shutdown lapses.|امتلأ المفاعل، فسقط أمر الإطفاء.
Heat-locked: the ordered shutdown waits.|قفل حراري: أمر الإطفاء ينتظر انتهاءه.
Not enough energy left for the second shot: {} holds its fire.|لم تبقَ طاقة تكفي الطلقة الثانية: لم يُطلق [1].
Rad-Siphon Array finds nothing to pull: the enemy Mech is charging.|مصفوفة سحب الإشعاع لا تسحب شيئًا: ميكا الخصم تشحن.
Kill Switch: jams their heaviest barrel, and drains nothing.|قاطع المفاعل: يعطّل أثقل أسلحة الخصم، ولا يسحب شيئًا.
Resonant Surge Siphon: disables their costliest weapon, and drains nothing.|سيفون الطفرة: يعطّل أغلى أسلحة الخصم، ولا يسحب شيئًا.
Capacitor Leech: jams their costliest barrel, and drains nothing.|علقة المكثف: تعطّل أغلى أسلحة الخصم، ولا تسحب شيئًا.
The Mech is charging: the energy tax takes nothing.|الميكا تشحن: لا تُخصم منها طاقة.
{} waits: the enemy Mech is charging.|[1] في الانتظار: ميكا الخصم تشحن.
Not enough NRG for both shots|الطاقة لا تكفي الطلقتين معًا
Already offline|مطفأة الآن
The reactor is empty: it shuts down by itself|المفاعل فارغ: ستنطفئ وحدها
Not your turn|ليس دورك
The enemy Mech is offline and charging: nothing drains it|ميكا الخصم مطفأة تشحن: لا تُسحب طاقتها
Already fired|أطلق هذا الدور
Covered by overlay|مغطى بغشاء
Bay stunned|الخانة مشلولة
Refused against melee|لا يعمل ضد الالتحام
Refused against PIERCE|لا يعمل ضد الضرر المخترق
Answers Energy only|يرد على أسلحة الطاقة فقط
Answers Ballistic only|يرد على المقذوفات فقط
Answers Melee only|يرد على الالتحام فقط
Cannot dodge a PIERCE strike|لا مراوغة من ضربة مخترقة
No plate in the line of fire|لا صفيحة في طريق الهجوم
No plate to spill from|لا صفيحة يفيض منها الضرر
Nothing to spoof|لا يعمل ضد الضرر المخترق
Not while rebooting|لا تُستعمل أثناء إعادة التشغيل
Only while rebooting|أثناء إعادة التشغيل فقط
Weapons are offline|الأسلحة متوقفة
No HEAT LOCK or weapon stun to cure|لا قفل حراري ولا سلاح مشلول لتعالجه
No status to cleanse|لا علة لتزيلها
Nothing to flush|لا علة لتزيلها، والمفاعل ممتلئ
Needs 2+ integrity|تحتاج الصفيحة صلابة 2 على الأقل
Every barrel is full|ذخيرة كل أسلحتك كاملة
No spent ballistic barrel|لا سلاح مقذوفات ينقصه ذخيرة
Needs a barrel with 2+ rounds|تحتاج سلاحًا فيه طلقتان على الأقل
Needs a weapon with 2+ rounds|تحتاج سلاحًا فيه طلقتان على الأقل
Needs two mounted barrels|تحتاج سلاحين مركّبين
No mounted weapon|لا سلاح مركّب
No mounted barrel|لا سلاح مركّب
No damaged plate|لا صفيحة متضررة
Needs a damaged plate|تحتاج صفيحة متضررة
Needs two plates|تحتاج صفيحتين
No empty armor bay|لا خانة درع فارغة
Needs two enemy plates up|تحتاج أن تكون للخصم صفيحتان
No enemy plates|لا صفائح للخصم
Reactor already full|المفاعل ممتلئ
Reactor is full|المفاعل ممتلئ
Enemy reactor is dry|مفاعل الخصم فارغ
Enemy reactor under 8|طاقة الخصم أقل من 8
Hull is full|الهيكل كامل
Hull too low|الهيكل منخفض جدًا
Hull must be under 20%|تحتاج هيكلًا أقل من 20%
Already in Overdrive|ميكاك في الإنهاك الأقصى
Needs a welded Support Core|تحتاج نواة دعم ملحومة
Nothing in the scrap pile|لا سلاح ولا درع في الخردة
Nothing to retrieve|لا سلاح ولا درع في الخردة
Only into a thin hand (1 other card or fewer)|حين لا يبقى في يدك غيرها إلا بطاقة واحدة أو أقل
Hand is full|اليد ممتلئة
Enemy hand is empty|يد الخصم فارغة
No weapon or armor in the top 3|لا سلاح ولا درع في أعلى 3 بطاقات من مجموعتك
Needs a Mech in hand and a free bay|تحتاج ميكا في يدك وخانة هانجر فارغة
Nothing revealed to hide|لا درع ولا نظام مكشوفًا لتخفيه
No face-up armor/system|لا درع ولا نظام مكشوفًا
No enemy weapon bay to lock|لا سلاح جاهزًا للخصم لتقفله
No enemy systems|لا أنظمة للخصم
No enemy system bay in use|لا أنظمة للخصم
No dormant enemy system|لا نظام مطفأ للخصم
{} weapons disabled|أسلحة [1] معطلة`.split('\n').map((l) => { const k = l.indexOf('|'); return [l.slice(0, k), l.slice(k + 1)]; });
let RX = null, NM = null;
const FIX = { Ballistic: 'المقذوفات', Energy: 'الطاقة', Melee: 'الالتحام', ballistic: 'المقذوفات', energy: 'الطاقة', melee: 'الالتحام', CORE: 'النواة', SHELL: 'الدرع', Assault: 'هجوم', Aegis: 'دفاع', Evasive: 'مراوغة', Light: 'خفيفة', Medium: 'متوسطة', Heavy: 'ثقيلة', 'a card': 'بطاقة', 'You': 'أنت', 'no replacement Mech in hand or hangar': 'لا ميكا بديلة في اليد أو الهانجر', 'no Mech left anywhere': 'لا ميكا متبقية', 'forfeit': 'انسحاب', 'the last-stand Mech fell — no points left': 'سقطت الميكا الأخيرة ولا نقاط متبقية' };
const build = () => {
  RX = ROWS.map(([e, a]) => [new RegExp('^' + e.replace(/\\\(|\\\)|\(\?:s\)\?|\{\}|[.*+?^$()|[\]\\]/g, (m) => (m === '{}' ? '(.+?)' : m.length > 1 ? m : '\\' + m)) + '$'), a]);
  NM = new Map(); for (const id in CARDS) NM.set(CARDS[id].name, id); for (const id in CMDS) NM.set(CMDS[id].name, id);
  for (const id in CARDS) if (CARDS[id].ultName) FIX[CARDS[id].ultName] = ULTN[CARDS[id].ult] || CARDS[id].ultName;
};
const part = (s) => s.split(', ').map((x) => { const h = /^(\d+) (into plating|to hull|decoyed)$/.exec(x); return NM.has(x) ? N(NM.get(x)) : h ? `${h[1]} ${{ 'into plating': 'على الدروع', 'to hull': 'على الهيكل', decoyed: 'ابتلعه الشرك' }[h[2]]}` : FIX[x] || x; }).join('، ');
/* "X fires W — 2×Energy PIERCE, −3 NRG (overdraw) · OVERCHARGE GAMBLE." */
const FIRE = /^(You fire|(.+?) fires) (.+?)( \(salvo, 2nd\))? — (\d+)×(\w+)( PIERCE)?, (?:−(\d+) NRG( \(overdraw\))?|(reactor dry \(overdraw\))|(free))( · OVERCHARGE GAMBLE)?\.$/;
const FEM_W = new Set(['شرائح', 'عصا', 'قوالب', 'مسامير', 'ألواح', 'أشواك', 'رقائق', 'ميكا', 'أنياب', 'مخالب']);
export const isFemAr = (s) => { const w = String(s || '').trim().split(/\s+/)[0]; return !!w && (w.endsWith('ة') || w.endsWith('ات') || FEM_W.has(w)); };
const ptsArNom = (n) => (+n === 1 ? 'نقطة واحدة' : +n === 2 ? 'نقطتان' : `${n} نقاط`);
const ptsArAcc = (n) => (+n === 1 ? 'نقطة واحدة' : +n === 2 ? 'نقطتين' : `${n} نقاط`);
const modsAr = (n) => (+n === 1 ? 'وحدة مخفية واحدة' : +n === 2 ? 'وحدتان مخفيتان' : `${n} وحدات مخفية`);
const fire = (m) => `${m[2] ? `${m[2]} يطلق` : 'أطلقت'} ${part(m[3])}${m[4] ? ' (الطلقة الثانية)' : ''}: ${+m[5] === 2 ? 'طلقتان، ' : +m[5] > 2 ? `${m[5]} طلقات، ` : ''}${FIX[m[6]] || m[6]}${m[7] ? ' مخترق' : ''}، ${m[8] ? `−${m[8]} طاقة` : m[11] ? 'مجانًا' : 'والمفاعل فارغ'}${m[12] ? '، مع مغامرة الشحن الزائد' : ''}.`;
const cache = new Map();
export function L(msg, opp) {
  if (!isAr() || !msg) return msg;
  if (!RX) build();
  let r = cache.get(msg);
  if (r === undefined) {
    r = null;
    const fm = FIRE.exec(msg); if (fm) r = fire(fm);
    else     for (const [re, a] of RX) { const m = re.exec(msg); if (m) { r = a.replace(/\[F:(\d):([^|\]]+)\|([^\]]+)\]/g, (_, i, m0, f0) => (isFemAr(part(m[+i])) ? f0 : m0)).replace(/\[PN:(\d)\]/g, (_, i) => ptsArNom(m[+i])).replace(/\[PA:(\d)\]/g, (_, i) => ptsArAcc(m[+i])).replace(/\[M:(\d)\]/g, (_, i) => modsAr(m[+i])).replace(/\[(\d)\]/g, (_, i) => part(m[+i])); break; } }
    if (r == null) r = msg;
    cache.set(msg, r);
  }
  if (opp && r !== msg) { const c = COMMANDERS[opp] && COMMANDERS[opp].name; if (c) r = r.split(c).join(oppName(opp)); }
  return r;
}
export const why = (w) => L(w);
