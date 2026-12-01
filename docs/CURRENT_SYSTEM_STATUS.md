# حالة النظام الحالية — MaktabaPlay

آخر تحديث: 2026-11-30 · يصف **التنفيذ الفعلي** كما هو في الشجرة، لا خططًا ولا حالات سابقة.

هذا هو المستند المرجعي الوحيد لحالة النظام. مستندات المراحل (`PHASE1.md` … `PHASE3.md`, `PHASE3.1_*.md`, `PHASE_FINAL_EXPERIENCE.md`) محفوظة كسجل تاريخي لما نُفّذ في كل مرحلة، وقد تتضمن تفاصيل تجاوزها التنفيذ الحالي؛ عند التعارض يُعتمد هذا الملف.

---

## 1. المعمارية الحالية

```
data/concepts.json · data/sources.json           ← تعريفات المفاهيم والمصادر
data/knowledge/*.json                            ← حزم المعرفة (manifest + 8 حزم)
data/fixtures/*.json                             ← بيانات تصنيف عامة اصطناعية
data/library-terms.js                            ← تسميات ومصادر للعرض فقط (ليست مصدر أهلية)

assets/js/content/content-policy.js              ← قواعد الأهلية (المصدر الوحيد)
assets/js/content/content-index.js               ← فهارس في الذاكرة
assets/js/content/content-registry.js  (MPContent) ← تحميل + دمج + getPlayableBundle
assets/js/content/content-validator.js           ← فحص بنيوي/أكاديمي/حقوقي (Node + متصفح)

assets/js/learning/challenge-engine.js  (MPChallenge) ← توليد حتمي + عقد التحدي التنفيذي
assets/js/learning/challenge-templates.js             ← قوالب التصنيف (7 قوالب)
assets/js/learning/adaptive-selector.js (MPAdaptive)  ← ترتيب المرشحين من حالة المتعلم
assets/js/game-adapters/classification-adapters.js    ← تحويل التحديات إلى شكل كل لعبة

assets/js/learning/term-generator.js · matching-generator.js · marc-generator.js
assets/js/learning/patron-generator.js · notation-order.js · tycoon-engine.js
assets/js/learning/learner-state.js  (MPLearner)   ← المصدر الموحّد لحالة التعلم
assets/js/learning/review-scheduler.js (MPReview)  ← جدولة مراجعة شفافة
assets/js/learning/progress-engine.js (MPProgressEngine) ← واجهة توافق
assets/js/learning/analytics.js (MPAnalytics)      ← قراءة فقط + تصدير/استيراد
assets/js/game-progress.js (MPProgress)            ← XP/الشارات/المسارات
```

مسار واحد للتوليد: **لعبة ← محوّل ← MPAdaptive ← MPChallenge ← MPContent (أهلية) ← بيانات عامة**.
مسار واحد للتعلّم: **لعبة ← MPProgressEngine.recordAttempt ← MPLearner ← MPAnalytics ← my-learning.html**.

## 2. حدود البيانات العامة والخاصة

| النطاق | المحتوى | الحالة |
|---|---|---|
| عام | `data/concepts.json`, `data/sources.json`, `data/knowledge/*.json`, `data/fixtures/*.json` | يُنشر ويُولَّد منه |
| عرض فقط | `data/library-terms.js` | تسميات/مصادر للواجهة؛ لا يمنح أهلية |
| خاص | `data/private-classification/` | موجود محليًا (7 ملفات)، غير منشور، لا يقرأه أي مولّد ولا أي تقرير؛ يُعدّ بالملفات فقط |

- `MPContent` يُحمّل الحزم عبر `fetch` من أصول المستودع فقط، ولا يوجد خادم ولا مزامنة سحابية.
- التحليلات محلية بالكامل: لا بكسل تتبع، لا قياس عن بُعد، لا متوسطات سكانية.
- `content-validator` يرفض أي سجل عام يشير إلى `private-classification`.

## 3. قواعد أهلية المحتوى

`MPContentPolicy.isPublicEligible(record)` شرط واحد مركّب، وكل المولّدات تعتمد عليه:

1. `contentStatus` ∈ `['approved', 'demo-approved']` (وإلا: `review`/`candidate`/`draft`/`rejected`/`retired` مستبعدة).
2. `rightsStatus` ∈ `['original', 'licensed', 'public_domain', 'synthetic_public_domain']` — **قائمة سماح**، فأي نص حقوق آخر (حتى غير فارغ) لا يجعل السجل مؤهلًا.
3. `usagePolicy === 'public_runtime'`.

ملاحظات تنفيذية:

- `demo-approved` تعني «محتوى تدريبي صالح للعب»، لا مرجعًا علميًا معتمدًا.
- حقائق (8) ومصطلحات (72) مؤهلة؛ تعريفات (64) كلها `review`؛ أمثلة (2) `candidate` و`private_review`؛ قواعد (3) `candidate`.
- النتيجة العملية: كل عرض «تعريف» في الألعاب العامة متوقف حتى اعتماد التعريفات. المطابقة تعمل بنمط `label` مع `modeNote` معلنة، وهانج مان يعتمد على الحقائق/المقابل الإنجليزي.
- الدفاع مزدوج: `getPlayableBundle()` يفلتر، و`MPTerms/MPMatch.prepare()` تعيد الفلترة حتى لو مرّرت طبقة أعلى سجلًا غير مؤهل.
- لا تُكتب حالات اعتماد/حقوق داخل المولّدات؛ السجلات الاصطناعية تُعلن عبر `MPContentPolicy.syntheticEligibility()`.

## 4. مسار عمل Content Studio

`tools/content-studio/` أداة محلية (ليست جزءًا من الموقع):

1. يفتح المجلد في المتصفح، يقرأ الحزم العامة فقط.
2. يعرض السجل وحالته/حقوقه/مراجعه وموضع الدليل.
3. تعديل الحقول والمراجعة ينتج ملفات JSON للتنزيل، لا كتابة تلقائية على المستودع.
4. الاعتماد قرار بشري: لا سكربت يعتمد أو يغيّر `contentStatus`/`rightsStatus` تلقائيًا.
5. خطوة التحقق: `node tools/validate-knowledge.js` ثم `node tools/test-integration.js`.

## 5. مولّدات الألعاب التسعة

| اللعبة | المولّد | مصدر المحتوى | ملاحظة الأهلية |
|---|---|---|---|
| السلم والتصنيف | `MPAdaptive` + قوالب `ddc-*` | `MPContent` (фикстуры التصنيف) | سجلات `demo-approved` فقط |
| سباق التصنيف | `classification-adapters.race` | نفس المحرك | يحمل `conceptIds` الآن |
| رتّب الرف | `classification-adapters.sorter` + `MPNotation` | نفس المحرك | ترتيب ديوي لا `parseFloat` |
| سلسلة الفهرس | `classification-adapters.tree` | نفس المحرك + `getRelations` | 39 علاقة كلها `inferred` → `provisional` |
| التدريب السريع | `classification-adapters.minigames` | قالب `ddc-match` | مطابقة موضوع↔رقم |
| هانج مان | `MPTerms` | حزمة `terms` المركزية | تلميح من سجل مؤهل؛ لا تعريف `review` |
| محقق MARC21 | `MPMarc` | بيانات اصطناعية مولّدة | `synthetic_public_domain` من السياسة |
| موجّه المستفيدين | `MPPatrons` | سيناريوهات مركّبة | `eligibility` معلنة على كل سيناريو |
| مهندس المكتبة | `tycoon-engine` + محاكاة اللعبة | محاكاة محلية (لا محتوى معجمي) | لا تسجّل محاولات أسئلة |

«مطابقة المفاهيم» (`match-concepts.html`) صفحة تدريب إضافية خارج `MPProgress.GAMES`، وتسجّل عبر `gameId: 'match'` وتُسند `skill-foundations`.

### عقد التحدي التنفيذي

`MPChallenge.validateChallenge()` يفحص: الحقول المطلوبة، النوع، الصعوبة 1–5، وجود مفتاح إجابة، تطابق المفتاح مع الخيارات/عناصر الترتيب/أطراف المطابقة، تكرار الخيارات، تسرّب الإجابة في النص، مراجع المفاهيم/المهارات/الأهداف، ومراجع المصدر، وأهلية الحالة والحقوق والسياسة. المخالفة تُرفض برمز (`CH_*`) وتُسجَّل في `out.rejected`. مفتاح الإجابة يصل المتصفح، فالعقد لا يدّعي سرية أو مناعة من الغش.

## 6. حالة المتعلم والتحليلات

- المصدر الوحيد: `MPLearner` على `maktabaplay.learner.v2` (سقف 200 محاولة، 300 تعرّض). `MPProgressEngine` واجهة توافق.
- حدث واحد لكل محاولة فعلية؛ `attemptId` المكرر يُرفض ولا يضاعف الإتقان.
- الحالات المتمايزة: صحيحة / خاطئة / `timeout` / `abandoned` (تُسجَّل نشاطًا وتعرّضًا ولا تدخل مقام الإتقان).
- الإتقان محسوب من المحاولات المصححة فقط؛ XP والشارات في `MPProgress` ولا يُستخدمان دليل إتقان.
- `MPAnalytics.POLICY`: 3 محاولات لإشارة، 4 محاولات + 3 صحيحة + 0.7 للإثبات، ضعف عند محاولتين و<0.6.
- جدولة المراجعة فترات ثابتة (1، 3، 7، 16، 35 يومًا) وتُعلن صراحة أنها ليست تكرارًا متباعدًا محقَّقًا علميًا.
- التوصية واحدة، بترتيب: مراجعة مستحقة ← ضعف ← متطلب موثّق ← خطوة مسار ← مهارة جديدة ← محايد، ولكل سبب نصي من الحالة.
- تصدير/استيراد بنوع `kind: 'learning'` وإصدار مخطط؛ التصفير لا يمس `maktabaplay.progress.v2` ولا المفاتيح القديمة.
- الترحيل من `mastery.v1`/`exposure.v1`/`itemstats.v1`/`progress.v2` مرة واحدة، بلا حذف مفتاح قديم.

## 7. التغطية الاختبارية الحالية

تُشغَّل محليًا وفي GitHub Actions (`.github/workflows/quality-gates.yml`). كل الأرقام أدناه نتائج تشغيل فعلية في هذه الشجرة.

| الأمر | النتيجة | إلزامي |
|---|---|---|
| `node --check` على كل ملفات JS | 0 أخطاء | نعم |
| `node tools/check-links.js` | 19 ملف HTML، 0 مشكلة | نعم |
| `node tools/check-provenance.js` | 8/8 | نعم |
| `node tools/validate-knowledge.js` | 58/58 · 215 سجلًا · 140 مؤهلًا | نعم |
| `node tools/test-dynamic-content.js` | كل الفحوص (16,357) | نعم |
| `node tools/test-adaptive-selector.js` | 52/52 | نعم |
| `node tools/test-phase3.js` | 11/11 | نعم |
| `node tools/test-analytics.js` | 43/43 | نعم |
| `node tools/test-integration.js` | 181/181 | نعم |
| `node tools/content-studio/test-studio.js` | 15/15 | نعم |
| `node tools/report-learning-coverage.js` | تقرير | معلوماتي (أثر) |
| `node tools/report-editorial-audit.js` | تقرير | معلوماتي (أثر) |

لا يغيّر الـworkflow إعدادات الفروع ولا عملية نشر GitHub Pages القائمة.

## 8. القيود المعروفة

1. **لا تعريفات مؤهلة**: 70 تعريفًا في `review` (منها 6 مسودات Phase 6، ومسودتان بحقوق DDC محجوبة)، فكل عرض تعريفي في الألعاب العامة متوقف. التفاصيل في `docs/CONTENT_BASELINE_PHASE6.md` و`docs/CONTENT_EDITORIAL_REPORT_PHASE6.md`.
2. **لا أمثلة ولا قواعد مؤهلة**: 2 مثال و3 قواعد في `candidate` (والأمثلة `private_review`).
3. **لا علاقات ديوي موثّقة**: 39 علاقة كلها `inferred` (بادئة رقمية)، فكل عناصر الشجرة `provisional`.
4. **موضع الدليل غير محدد** لكل التعريفات (`locatorKnown: false`)، ولا يمكن عرض صفحة/قسم.
5. **لا تحقق آلي لمحتوى الأرشيف الخاص**؛ عدّ ملفات فقط حتى يمر بمراجعة بشرية.
6. **لا rubric/partial credit** في مخطط المحاولة؛ التصحيح ثنائي (صح/خطأ) مع timeout/abandoned.
7. **لا فصل لزمن الاستجابة النشط** عن الإيقاف؛ `ms` اختياري وغير مستخدم في التحليلات.
8. **لا معدلات فشل مولّد وقت التشغيل** مجمّعة؛ التشخيصات تظهر في المتصفح فقط (`out.rejected`).
9. **`templateId` فارغ** في محاولات بعض الألعاب القديمة (السلم، الشجرة، الرف، التدريب) رغم توفر `challengeId`.
10. **لا اختبار على أجهزة لمسية أو متصفحات غير Chromium**، ولا على قارئ شاشة فعلي.

## 9. ما هو منفَّذ / جزئي / غير منفَّذ

**منفَّذ**

- سجل معرفي مركزي بأهلية صريحة ومولّدات محصورة به.
- عقد تحدٍّ تنفيذي برموز رفض، وتوليد حتمي بالبذرة، ومنع تكرار بالبصمة.
- مسار تعلّم موحّد مع فصل الإتقان عن XP، وتمييز الخطأ/المهلة/الترك.
- لوحة تعلّم، توصيات مفسّرة، تصدير/استيراد/تصفير مع حماية بيانات XP.
- بوابات جودة تلقائية وتقريران تشخيصيان.
- توثيق الحالة الحالية وقائمة مراجعة تحريرية مرتّبة.

**جزئي**

- تغطية الألعاب: المسارات الأساسية تعمل، لكن لا اختبار آلي لنهاية جولة كاملة في كل لعبة.
- التغطية المعرفية: كل مفهوم له سجل، لكن أغلب السجلات غير معتمدة (تنتظر مراجعة).
- علاقات الشجرة: تعمل تعليميًا مع وسم `provisional`، بلا أساس موثّق.

**غير منفَّذ (بقرار)**

- لا مصادقة، لا مزامنة سحابية، لا خادم، لا تتبّع خارجي.
- لا اعتماد تلقائي لأي سجل، ولا تغيير تلقائي لحالات الحقوق.
- لا نشر تلقائي، ولا دفع، ولا دمج — كلها خطوات بشرية.

## 10. ما اختُبر في المتصفح فعلًا وما لم يُختبر

**اختُبر فعلًا** (Chromium محلي على `http://127.0.0.1:8123`، 10 صفحات بلا أخطاء console):

- `index.html` والتنقّل و`my-learning.html` (5 محاولات، 5 مفاهيم، 3 ألعاب، مهارتان، توصية `due_review`).
- `ladder-classification.html`: سؤال حقيقي أُجيب، سُجّلت محاولة بمفهوم وتفسير، وبقي XP 87 (لم يتغيّر من المحاولة وحدها).
- `games/hangman/index.html`: 3 كلمات أكملت الجولة → 3 محاولات مميزة بـ`conceptIds` و`term-guess`.
- `match-concepts.html`: محاولة `monograph` بعد مطابقة، مع `modeNote` لنمط `label`.

**Phase 7 (إضافة):** وضع المقابلة المرجعية في الموجّه اختياري؛ فُتحت الصفحة وقيست إتاحتها آليًا عند 320px، لكن **مسار المقابلة داخل المتصفح (ضغط مستفيد → خطوتان → توجيه) لم يُنفّذ فعليًا**. التفاصيل: `docs/REFERENCE_INTERVIEW_SCENARIOS.md`، `docs/ACCESSIBILITY_TEST_REPORT_PHASE7.md`.

**لم يُختبر فعلًا** (فقط فحص كود/اختبارات آلية):

- جولة كاملة من البداية للنهاية في: السباق، الرف، الشجرة، التدريب/الذاكرة، المحقق، الموجّه، Tycoon.
- مسارات الإيقاف/الاستئناف في كل لعبة، والتصدير/الاستيراد داخل المتصفح (مُختبرة في VM فقط).
- الأجهزة اللمسية، متصفحات غير Chromium، قارئ شاشة، ولقطات شاشة/مراجعة بصرية.
- `.github/workflows/quality-gates.yml` لم يُشغَّل على GitHub Actions (لا push في هذه المرحلة).

## 11. حدود التخزين والأرقام

- `MPLearner` يحتفظ بآخر 200 محاولة و300 تعرّض و200 عنصر مراجعة؛ العدادات المجمّعة في `concepts`/`skills` لا تُقصّ.
- **أيام النشاط (`activeDays`) تُشتق من المحاولات المحتفظ بها فقط**، فقد تُقلّل بعد تجاوز 200 محاولة. هذا قيد معروف لا ادعاء دقة.
- `timeMs`/`ms` لا تُستخدم في أي مؤشر زمن تركيز؛ الإيقاف المؤقت لا يُفصل لأن الزمن غير مستخدم.
- التصدير يبني لقطة بقائمة حقول صريحة: تُحذف `tags` و`misconception` (نصوص حرة)، ولا توجد حقول اسم/بريد أصلًا.
- التصفير يمس مفاتيح التعلم فقط، ولا يمس `maktabaplay.progress.v2` (XP/شارات) ولا الإعدادات.

## 12. الأمان والتشغيل

- Content Studio أداة محلية فقط: `tools/content-studio/server.js` يثبّت `127.0.0.1`، ومستبعد من `_config.yml` (Jekyll) ومن التنقّل العام.
- الأدوار في الاستوديو تصنيف سير عمل، **لا مصادقة**؛ لا تُستخدم في أي صفحة عامة.
- `server/` القديم خارج التشغيل: الموقع ثابت بالكامل ولا يعتمد على أي API منه؛ `server/.env.example` مثال فقط بلا قيم.
- `.gitignore` يستبعد `data/private-classification/`, `data/studio/*`, `.env*`, `*.db`, `tmp/`, `dist/`.
- فحص الأسرار: لا مفاتيح/رموز ثابتة في الملفات المتعقّبة (لا نتائج للأنماط الشائعة)، ولا ملفات `.env` حقيقية.

## 13. demo-approved مقابل approved

- `approved`: سجل مرّ بمراجعة أكاديمية موثقة؛ التغذية الراجعة تقول «محتوى معتمد أكاديميًا».
- `demo-approved`: محتوى تدريبي صالح للعب فقط، ويظهر بوسم «ليس مرجعًا علميًا معتمدًا».
- `review` / `candidate` لا يُعرضان في أي تحدٍّ عام، ولا يُرقّى أي سجل تلقائيًا.

## 14. وثائق تاريخية

`docs/PHASE1.md`–`PHASE4.md` تصف مراحل سابقة ولا تُقرأ كحالة حالية. الحالة الحالية هنا وفي `docs/PHASE5_INTEGRATION_REPORT.md` و`docs/GAME_DATA_MAPPING.md` (قسم المرحلة 5) و`docs/CONTENT_EDITORIAL_AUDIT.md`.
