# معمارية المحتوى الديناميكي — MaktabaPlay

نظام توليد تحديات محلي في المتصفح، بلا خادم ولا LLM، يبني المهام من بيانات مفهرسة وقوالب تركيب.

---

## 1. تدفق المحتوى

```
Data (fixtures عامة أو بيانات خاصة محلية)
        ↓  MPData.load() — تحميل كسول + ذاكرة جلسة
Normalized package (metadata + records)
        ↓  MPDataValidator
MPClassIndex (byCode / byId / parent / children / compareDdc)
        ↓  تصفية: approved أو demo-approved فقط
MPChallenge.generate(gameId, opts) — PRNG حتمي
        ↓  challenge-templates (rules, not questions)
Game adapter (شكل اللعبة الحالي)
        ↓
UI قائم بلا تغيير + MPProgressEngine + MPProgress
```

## 2. الوحدات

| الملف | المسؤولية |
|---|---|
| `assets/js/data/data-loader.js` | تحميل كسول، ذاكرة جلسة، منع fetch متوازٍ مكرر، مسار نسبي يدعم GitHub Pages، أخطاء `HTTP_404` / `BAD_JSON` / `UNKNOWN_PACKAGE` |
| `assets/js/data/data-validator.js` | فحص `record_count`، تفرد الـ`id`، اكتمال الحقول، أنواع التصنيف، بقاء المرشحات غير معتمدة |
| `assets/js/data/classification-index.js` | فهارس في الذاكرة، `compareDdc`، `parentOf` (أطول كود متداخل رقميًا)، `childrenOf`، `digitsOf`، `unresolved-parent` |
| `assets/js/learning/challenge-engine.js` | PRNG (mulberry32 + hash)، سجل القوالب، `generate/validate/explain`، تبديل الصعوبة عند نقص البيانات |
| `assets/js/learning/challenge-templates.js` | 7 قوالب تصنيف: فئة رئيسية، رقم لموضوع، الفئة من رقم أدق، ترتيب، مطابقة، تنقل، تمييز صيغة غير قياسية |
| `assets/js/learning/anti-repeat.js` | بصمة دلالية (قالب + وقائع) لا تتأثر بترتيب الخيارات |
| `assets/js/learning/learner-state.js` | السلطة الوحيدة لحالة التعلم `maktabaplay.learner.v2` + ترحيل المخازن القديمة |
| `assets/js/learning/review-scheduler.js` | فترات المراجعة الشفافة (يوم/3/7/16/35) |
| `assets/js/learning/adaptive-selector.js` | ترتيب المرشحين بدرجة معلنة الأوزان + حصة مادة جديدة |
| `assets/js/learning/progress-engine.js` | واجهة توافق رقيقة فوق `MPLearner` (لا مخزن مستقل) |
| `assets/js/content/content-*.js` | سياسة المحتوى، الفهرس، المدقق، والسجل `MPContent` |
| `assets/js/game-adapters/classification-adapters.js` | `ladder`, `race`, `sorter`, `minigames`, `tree` |

## 3. عقد التحدي

```js
{
  id, gameId, templateId, challengeType, difficulty, bloomLevel,
  learningObjective, learningObjectiveIds, conceptIds, skillIds,
  prompt, payload, answerKey, explanation, relations,
  sourceRefs, evidenceRefs,
  contentStatus, rightsStatus, usagePolicy,
  seed, generatorVersion, signature, hint
}
```

- `answerKey` لا يُكتب في DOM قبل إجابة اللاعب؛ الواجهات تستخدمه عبر `MPChallenge.validate`.
- `generatorVersion` = `1.1.0` (في `MPChallenge.version`) ويُعاد مع كل تحدٍّ.
- `rank` اختياري في `generate`: يجمع مرشحي المستوى ثم يرتبهم بدالة خارجية (المُحدِّد التكيّفي)؛ بدونها يبقى السلوك القديم حرفيًا.
- نفس `seed` + نفس `difficulty` + نفس القوالب ⇒ نفس التحديات بالضبط.

## 4. الحتمية ومنع التكرار

1. التوليد **لا يقرأ** حالة منع التكرار، لذلك قابل لإعادة الإنتاج.
2. `excludeRecent: true` يفلتر بعد التوليد ما شاهده اللاعب.
3. إن صار الناتج فارغًا، المحوّل يمسح دورة التعرض ويعيد التوليد ببذرة جلسة جديدة (دورة محسوبة، لا محتوى مخترع).
4. البصمة `templateId|facts...` تمنع تكرار الفكرة داخل الدفعة مهما تغيّر ترتيب الخيارات.

## 5. الأداء

- البيانات لا تُحمَّل في الصفحة الرئيسية؛ تُحمَّل عند أول حاجة داخل لعبة.
- `load()` يخزّن الحزمة في `Map` ويتجنّب `fetch` ثانيًا أو متوازيًا.
- قياسات متاحة: `MPData.getStatus()` → `{source, loads:[{pkg, bytes, ms}], bytes, errors}`.
- لا يُخزَّن JSON في `localStorage`؛ المخزّن المحلي محصور في التقدم والبصمات (حدود 400 و220 مدخلًا).

## 6. الفهرس المقيّد والخرائط الملتبسة

- `challenge-engine.js` يبني **فهرسًا مقيّدًا** (`scopedIndex`) من السجلات المؤهلة فقط داخل `generate()`: كل قالب يرى `ctx.index` مقيّدًا، فلا يمكن أن يظهر ابن غير معتمد في `childrenOf` أو في الخيارات أو في التفسير.
- `MPChallenge.eligibleIndex()` يعطي المحوّلات نفس الفهرس المقيّد (يستخدمه محوّل الشجرة).
- `MPClassIndex` يعرض `topicOf(code)` الذي يعيد الموضوع فقط إذا اتفقت كل سجلات الكود عليه، و`isAmbiguous(code)` و`ambiguousCodes`. الأكواد الملتبسة تُستبعد من أي سؤال موضوع ↔ رقم.
- العلاقات: `parentOf()` يرجع `relationType` و`inferenceMethod` و`confidence`. تحديات الشجرة تحمل `relations: [{ child, parent, inferenceMethod, confidence, documented: false }]` وتصرّح في التفسير أن النمط مستنتج من تداخل الأرقام لا حكم على العلاقة العلمية.

## 7. ما لم يُكتمل (حتى هذه المرحلة)

| البند | الحالة |
|---|---|
| Ladder / Race / Sorter / Minigames / Tree | موصولة بمحرك التوليد ومختبرة |
| Hangman (`MPTerms`) | يولّد من بنك المصطلحات الموثّق؛ لا كلمات ثابتة في اللعبة |
| Detective (`MPMarc`) | يولّد تسجيلة اصطناعية + خطأ واحد يثبته مدقق، 6 قواعد |
| Traffic (`MPPatrons`) | يركّب سيناريوهات من أبعاد + `rubric` توجيه |
| Tycoon (`MPTycoon`) | محاكاة بمولّد حتمي ببذرة `?seed=` (لا `Math.random`) |
| المراجعة البشرية للأرشيف الخاص | لم تبدأ؛ لذلك عدد السجلات المؤهلة للتوليد من الأرشيف = 0 |
| Content Studio | ما زال مدقق الأسئلة القديم (أُضيفت أدوات معرفة CLI) |

## 8. طبقة المعرفة وحالة المتعلم (المرحلة 1)

```
Sources + Source Locations
   ↓ data/concepts.json · data/sources.json
Normalized Knowledge Records        (data/knowledge/*.json)
   ↓ MPContentValidator (بنية + أكاديمي + حقوق)
Public-Eligible Packages
   ↓ MPContent (تحميل كسول + ذاكرة + بوابات)
MPChallenge.generate(gameId, {rank, difficulty})
   ↓ MPAdaptive (حالة المتعلم + جدولة المراجعة)
Adapters → UI (بلا تغيير بصري)
   ↺ MPLearner.recordAttempt (سلطة واحدة)
```

- **الفهرس المؤهل**: `MPChallenge.ensureIndex()` صار يستخدم `MPContent.ensureClassificationIndex()` حين يكون السجل محمّلًا، وإلا رجع لطبقة البيانات القديمة. النتيجة على بيانات fixtures نفسها (69 سجلًا).
- **البوابات**: لا يدخل التوليد سجل إلا إذا كانت حالته الأكاديمية مقبولة **و** سياسته `public_runtime` **و** حقوقه غير محجوبة.
- **الأهداف والبلوم والمهارات**: `makeChallenge` تضيف `learningObjectiveIds` و`bloomLevel` و`skillIds` من خريطة القالب↔الهدف.
- **الشجرة**: `MPGameAdapters.tree` يقرأ العلاقة من `MPContent.getRelations` ويضع `relationStatus` و`provisional` لكل عنصر؛ العلاقة المستنتجة تُعلَّم `provisional: true` ولا تُعرض كموثّقة.
- **المجهول يبقى مجهولًا**: لا سجل `approved` بعد، والتعريفات (64) في حالة `review` فلا تدخل تحديًا مُقيَّمًا.

الوثائق المرافقة: `docs/KNOWLEDGE_MODEL.md`، `docs/PROVENANCE_AND_RIGHTS_POLICY.md`، `docs/LEARNER_MODEL_AND_ADAPTIVE_SELECTION.md`.

---

## تحديث المرحلة 3

### مولّدات جديدة

| الملف | الدور | الاختبار |
|---|---|---|
| `assets/js/learning/matching-generator.js` | ألواح مطابقة (تعريف/مثال/مقابل إنجليزي) من بنك المصطلحات | `tools/test-phase3.js` 2–4 |
| `assets/js/learning/notation-order.js` | مقارنة أرقام التصنيف كنصوص، أصفار/كسور/لواحق، رفض الخلط | 1 |
| `assets/js/learning/tycoon-engine.js` | أحداث إدارية مهيكلة، شروط، أثر مؤجل، ثوابت، ملخص كفاءات | 5–6 |

### عقود إضافية

- `MPMatch.buildBoard({ level, seed })` ⇒ `{ insufficient, mode, relation, left, right, pairs, explanation, sourceSummary }`؛ كل زوج: `{ id, left, right, evidence, relation, contentStatus, rightsStatus, usagePolicy }`.
- `MPMatch.resetSession(seed)` لمنع تكرار الأزواج داخل جلسة.
- `MPNotation.compare/sort/value/mainClass/sameScheme` — لا `parseFloat` كحكم نهائي.
- `MPTycoonSim.createSession/pick/resolve/tick/invariants/debrief/toCrises` — الشكل `toCrises()` يطابق واجهة الأزمات الحالية.

### بذور الجلسات

`book-detective.html` و`traffic-controller.html` و`match-concepts.html` و`games/library-tycoon` تقرأ `?seed=`؛ غيابه = بذرة جديدة. لا تُستخدم عشوائية غير قابلة لإعادة الإنتاج في اختيار المحتوى التعليمي.

### ما بقي خارج النطاق

- لا استدعاءات شبكة/LLM وقت اللعب.
- لا محتوى من `data/private-classification` أو من سجلات `review`.
- موجّه المستفيدين: الحوار متعدد الأدوار غير منفّذ بعد (انظر `docs/REFERENCE_INTERVIEW_SCENARIOS.md`).
- أوضاع ترتيب الجداول المساعدة/Cutter تحتاج بيانات مرخّصة.
