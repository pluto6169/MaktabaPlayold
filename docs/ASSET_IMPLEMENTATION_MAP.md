# MaktabaPlay — خريطة تنفيذ الأصول (Asset Implementation Map)

هذا الملف يوثّق كل صورة في `pics/` وموقعها الفعلي في الموقع. الأصول مستخدمة كما هي:
لم تُعدَّم، ولم تُقص، ولم تُعد رسمها، ولم تُنقل من مجلداتها الأصلية.

## ملخّص الفحص (Phase A)

| المجلد | العدد | الصيغة | الأبعاد | الخلفية |
|---|---|---|---|---|
| `Brand Identity/` | 1 | PNG (color type 6) | 1254×1254 | شفافة، مع هامش شفاف واسع حول الشعار |
| `Game Identity/` | 9 | PNG (color type 6) | 398–445 × 302–333 | شفافة |
| `Achievement System/` | 29 | PNG (color type 6) | 166–355 × 195–319 | شفافة حول الشارة، لكن الشارة نفسها **درع داكن مطبوع** ويحمل عنوانًا إنجليزيًا مطبوعًا داخل الصورة |
| `UI Illustrations/` | 16 | PNG (color type 6) | 124–259 × 119–223 | شفافة؛ أيقونات التنقّل/الأدوات تحتوي **قرصًا دائريًا داكنًا مطبوعًا** داخلها |

ملاحظات مهمة عن المحتوى الفعلي:

1. **شعارات الإنجاز (Achievement System)** ليست أيقونات مجرّدة: كل ملف شارة كاملة عليها الاسم الإنجليزي (مثل `Library Architect`) وخلفية درع داكنة. لذلك استُخدمت كصورة شارة كاملة (بلا قص) بجانب الاسم العربي، ولم تُستخدم كأيقونة صغيرة داخل النص.
2. **شارات XP** (`10/25/50/100/250/500/1000 xp`) مكتوب داخلها مقدار المكافأة (+N XP). لهذا لا تُعرض إلا حين يطابق الرقمُ الفعلي رقمَ الصورة، أو كـ«محطة» بلغها مجموع XP (انظر أدناه).
3. **أيقونات UI** (رجوع، رئيسية، التالي، مساعدة، إعدادات، معلومات) دوائر داكنة مطبوعة، لذا استُخدمت داخل أزرار بحجم 16–26px وليست كأيقونات خطية.
4. الشعار ملف واحد مربّع بلا نص (emblem) — يصلح للـfavicon ولهيدر ولفوتر، وليس له بديل أفقي (wordmark). لم يُقص أو يُعاد رسمه؛ كُبِّر بصريًا بـ`transform: scale(1.18)` فقط لأن الهامش الشفاف المحيط يقلّص حجم الرسم عند 44px.

## الجدول الكامل

### الهوية (Brand Identity)

| Asset | Original Path | Intended Role | Actual Implementation Location | Status |
|---|---|---|---|---|
| maktabaplay_logo.png | `pics/Brand Identity/maktabaplay_logo.png` | الشعار الرسمي | `assets/js/game-header.js` (`.mp-brand__mark` في كل صفحات الألعاب وتعلّمي) · `index.html` / `about.html` / `contact.html` / `partners.html` / `profile.html` (`.brand-logo` في الهيدر) · فوتر `index.html` · favicon + apple-touch-icon في صفحات المنصة (index, about, contact, partners, profile, my-learning) والألعاب التسع · `og:image` ووسوم المشاركة في `index.html` و`my-learning.html` | مستخدم |

### هوية الألعاب (Game Identity) — لكل لعبة في 3 مواضع

| Asset | Original Path | Intended Role | Actual Implementation Location | Status |
|---|---|---|---|---|
| Book Detective.png | `pics/Game Identity/Book Detective.png` | رسم لعبة محقق الكتب | بطاقة `index.html` · `book-detective.html` (`art` → هيدر + شاشة البدء) | مستخدم |
| Classification Ladder.png | `pics/Game Identity/Classification Ladder.png` | رسم لعبة السلم والتصنيف | بطاقة `index.html` · `ladder-classification.html` | مستخدم |
| Manuscript Hangman.png | `pics/Game Identity/Manuscript Hangman.png` | رسم لعبة هانج مان | بطاقة `index.html` · `games/hangman/game.js` | مستخدم |
| Index Tree.png | `pics/Game Identity/Index Tree.png` | رسم الفهرس الشجري | بطاقة `index.html` · `silsilat_alfahras_tree.html` | مستخدم |
| Shelf Sorter.png | `pics/Game Identity/Shelf Sorter.png` | رسم لعبة رتّب الرف | بطاقة `index.html` · `shelf-sorter.html` | مستخدم |
| Quick Training.png | `pics/Game Identity/Quick Training.png` | رسم التدريب السريع | بطاقة `index.html` · `minigames.html` | مستخدم |
| Library Tycoon.png | `pics/Game Identity/Library Tycoon.png` | رسم مهندس المكتبة | بطاقة `index.html` · `games/library-tycoon/game.js` | مستخدم |
| Classification Race.png | `pics/Game Identity/Classification Race.png` | رسم سباق التصنيف | بطاقة `index.html` · `games/classification-race/game.js` | مستخدم |
| Traffic Controller.png | `pics/Game Identity/Traffic Controller.png` | رسم موجّه المستفيدين | بطاقة `index.html` · `traffic-controller.html` | مستخدم |

### نظام الإنجاز (Achievement System)

| Asset | Original Path | Intended Role | Actual Implementation Location | Status |
|---|---|---|---|---|
| First steps.png | `.../First steps.png` | شارة «أول خطوة» (`first-round`) | `assets/js/mp-experience.js` → `ART.badges` → `my-learning.html` (شبكة الشارات) + `assets/js/game-shell.js` (شارات شاشة النتائج) | مستخدم |
| perfect round.png | `.../perfect round.png` | شارة «إجابة كاملة» (`perfect`) | نفسه | مستخدم |
| speed reader.png | `.../speed reader.png` | شارة «دقة عالية» (`sharp`) | نفسه | مستخدم |
| classification master.png | `.../classification master.png` | شارة «مستكشف DDC» (`ddc-explorer`) | نفسه | مستخدم |
| book detective.png | `.../book detective.png` | شارة «محقق MARC21» (`marc-investigator`) | نفسه | مستخدم |
| cataloging expert.png | `.../cataloging expert.png` | شارة «مستكشف المخطوطات» (`manuscript-explorer`) | نفسه | مستخدم |
| knowledge explorer.png | `.../knowledge explorer.png` | شارة «منظّم الأرفف» (`shelf-organizer`) | نفسه | مستخدم |
| index path complete.png | `.../index path complete.png` | شارة «باني المكنز» (`thesaurus-builder`) | نفسه | مستخدم |
| maktaba expert.png | `.../maktaba expert.png` | شارة «خبير خدمات المرجع» (`reference-expert`) | نفسه | مستخدم |
| library architect.png | `.../library architect.png` | شارة «مدير المكتبة» (`library-manager`) | نفسه | مستخدم |
| all games champion.png | `.../all games champion.png` | شارة «مكتبي شامل» (`all-games`) | نفسه | مستخدم |
| lifelong learner.png | `.../lifelong learner.png` | شارة «سلسلة ثلاثة أيام» (`streak-3`) | نفسه | مستخدم |
| classification path complete.png | `.../classification path complete.png` | شارة «مسار التصنيف مكتمل» | نفسه | مستخدم |
| 500 xp.png | `.../500 xp.png` | شارة «خمسمئة نقطة خبرة» (المضمون يطابق الشرط تمامًا) | شبكة الشارات + محطات XP | مستخدم |
| 10 xp.png | `.../10 xp.png` | محطة XP = 10 | `my-learning.html` → «⚡ محطات الخبرة» (تُضاء فقط إذا `S.xp >= 10`)؛ وشعار المكافأة عند ربح 10 XP بالضبط في النتائج | مستخدم |
| 25 xp.png | `.../25 xp.png` | محطة XP = 25 | نفسه | مستخدم |
| 50 xp.png | `.../50 xp.png` | محطة XP = 50 | نفسه | مستخدم |
| 100 xp.png | `.../100 xp.png` | محطة XP = 100 | نفسه | مستخدم |
| 250 xp.png | `.../250 xp.png` | محطة XP = 250 | نفسه | مستخدم |
| 1000 xp.png | `.../1000 xp.png` | محطة XP = 1000 | نفسه | مستخدم |
| 1 dy streak.png | `.../1 dy streak.png` | سلسلة يوم واحد | `my-learning.html` (بطاقة السلسلة) + `index.html` (ملخص التقدم) عبر `MPX.streakArt(days)` | مستخدم (بياناتيًا) |
| 2 days streak.png | `.../2 days streak.png` | سلسلة يومين | نفسه | مستخدم (بياناتيًا) |
| 3 days streak.png | `.../3 days streak.png` | سلسلة 3 أيام | نفسه | مستخدم (بياناتيًا) |
| 4 days streak.png | `.../4 days streak.png` | سلسلة 4 أيام | نفسه | مستخدم (بياناتيًا) |
| 5 days streak.png | `.../5 days streak.png` | سلسلة 5 أيام | نفسه | مستخدم (بياناتيًا) |
| 6 days streak.png | `.../6 days streak.png` | سلسلة 6 أيام | نفسه | مستخدم (بياناتيًا) |
| 1 week streak.png | `.../1 week streak.png` | سلسلة 7–13 يومًا | نفسه | مستخدم (بياناتيًا) |
| 2 weeks streak.png | `.../2 weeks streak.png` | سلسلة 14–29 يومًا | نفسه | مستخدم (بياناتيًا) |
| 1 month streak.png | `.../1 month streak.png` | سلسلة 30 يومًا أو أكثر | نفسه | مستخدم (بياناتيًا) |

> «مستخدم (بياناتيًا)»: الصورة لا تظهر إلا إذا أثبتت بيانات `MPProgress` وجود السلسلة. السلسلة الحالية للمستخدم 0، لذلك لا تظهر أي صورة سلسلة الآن — وهذا سلوك مقصود، لا نقص تنفيذ.

### رسوم الواجهة (UI Illustrations)

| Asset | Original Path | Intended Role | Actual Implementation Location | Status |
|---|---|---|---|---|
| game controler.png | `.../game controler.png` | رسم الهوية في الصفحة الرئيسية | `index.html` → `.hero-figure` (رسم فوق عنوان البطل) | مستخدم |
| book & knowlege.png | `.../book & knowlege.png` | رسم التعلّم | `my-learning.html` → `.mpl-hero__art` (بطاقة المستوى) | مستخدم |
| library building.png | `.../library building.png` | رسم المؤسسة | `about.html` → أعلى بطاقة «من نحن» | مستخدم |
| success state.png | `.../success state.png` | حالة نجاح | `assets/js/game-shell.js` → نتيجة الجولة عندما الدقة ≥ 65% أو أداء المحاكاة > 0 | مستخدم |
| failure state.png | `.../failure state.png` | حالة إخفاق | نفسه، عندما الدقة < 65% | مستخدم |
| empty state.png | `.../empty state.png` | لا يوجد تقدم | `index.html` (لوحة التقدم الفارغة) + `my-learning.html` (قسم «لم تُسجّل أي جولة») | مستخدم |
| no results.png | `.../no results.png` | لا نتائج | `my-learning.html` → حالة «لا أخطاء مسجلة» في «راجع أخطاءك» | مستخدم |
| locked game.png | `.../locked game.png` | محتوى مقفل | `my-learning.html` → أيقونة بجانب عدّاد «س من ص شارة» عند وجود شارات مقفلة | مستخدم |
| coming soon.png | `.../coming soon.png` | قريبًا | `partners.html` → عنوان «خارطة الطريق» (مراحل مستقبلية) | مستخدم |
| achievment unlocked.png | `.../achievment unlocked.png` | إنجاز مُفتح | `assets/js/mp-experience.js` → احتفال الترقية (`.mpx-levelup__art`) + احتياطي إشعار الشارة | مستخدم |
| back.png | `.../back.png` | رجوع | `assets/js/game-header.js` → زر «رجوع» في هيدر كل لعبة | مستخدم |
| home.png | `.../home.png` | الرئيسية | `assets/js/game-shell.js` → زر «كل الألعاب» في شاشة النتائج | مستخدم |
| next.png | `.../next.png` | التالي | `assets/js/game-shell.js` (زر «المستوى التالي») + `my-learning.html` (بطاقة «ما الذي أتعلمه بعد ذلك؟») | مستخدم |
| help.png | `.../help.png` | مساعدة | `assets/js/game-shell.js` → زر «كيف تلعب؟» في شاشة البدء | مستخدم |
| settings.png | `.../settings.png` | إعدادات | `assets/js/game-shell.js` → زر الإعدادات في شاشة البدء | مستخدم |
| information.png | `.../information.png` | معلومات | `my-learning.html` (عنوان «بياناتك») + `contact.html` (عنوان «معلومات التواصل») | مستخدم |

## الأصول غير المستخدمة

لا يوجد. كل ملف في `pics/` (55 ملفًا) له موضع مقصود مذكور أعلاه.

## قيود تقنية معروفة

1. **لا أدوات معالجة صور** في بيئة المشروع (لا sharp ولا ImageMagick)، لذلك لم تُولَّد نسخ مصغّرة/WebP. التخفيف المطبَّق: `width`/`height` صريحة، `loading="lazy"` و`decoding="async"` لكل رسم أسفل الطية، و`object-fit: contain` مع الحفاظ على النسبة.
2. أسماء المجلدات الأصلية تحتوي مسافات (`pics/Game Identity/...`) و`pics/UI Illustrations/book & knowlege.png` يحتوي `&`. تعمل في المتصفح عبر ترميز URL تلقائي (`%20`, `%26`) وتم التحقق من كل المسارات بطلب فعلي من الخادم (200).
3. خطأ إملائي في اسم الأصل (`knowlege`، `achievment`، `1 dy streak`) تُرك كما هو وفق قاعدة عدم إعادة التسمية.
