# معمارية توليد الألعاب — MaktabaPlay (Phase 3)

> كل تحدي يُعرض على اللاعب يُولَّد وقت التشغيل من بيانات موثّقة، ببذرة قابلة لإعادة الإنتاج، ويحمل أدلته وحالته. لا بنك أسئلة ثابت، ولا اختلاق حقائق لزيادة عدد الجولات.

## 1. الطبقات

```
data/knowledge + data/concepts + data/fixtures        ← محتوى معتمد (MPContent)
        │
assets/js/content/*  (MPContent, MPContentPolicy, MPContentValidator)
        │
assets/js/learning/
  challenge-engine.js      ← PRNG حتمي + سجل قوالب + تحقق + شرح
  challenge-templates.js   ← عائلات مهام التصنيف/الترتيب/المطابقة (7 قوالب)
  adaptive-selector.js     ← ترتيب المرشحين من حالة المتعلم
  anti-repeat.js           ← بصمات دلالية ومنع التكرار
  review-scheduler.js      ← استحقاق المراجعة
  learner-state.js         ← حالة المتعلم المحلية
  term-generator.js        ← هانج مان
  marc-generator.js        ← محقق MARC
  patron-generator.js      ← موجّه المستفيدين
  matching-generator.js    ← التدريب السريع (جديد)
  notation-order.js        ← ترتيب أرقام التصنيف (جديد)
  tycoon-engine.js         ← محرك أحداث Tycoon (جديد)
        │
assets/js/game-adapters/classification-adapters.js  ← جسر القوالب إلى واجهات الألعاب
```

الاستوديو (Phase 2) يغذّي `data/knowledge`؛ الألعاب تقرأ الحزم المؤهلة فقط عبر `MPContent`. لا يقرأ أي مولّد من `data/studio`.

## 2. عقد التحدي

`MPChallenge.generate()` يعيد كائنًا فيه:

| الحقل | معناه |
|---|---|
| `id` | `ch-<game>-<seed>-<template>-<n>` |
| `gameId`, `templateId`, `challengeType` | اللعبة والقالب ونوع المهمة |
| `difficulty` (1–5), `bloomLevel` | الصعوبة ومستوى بلوم |
| `learningObjectiveIds`, `conceptIds`, `skillIds` | الربط بالمنهج |
| `sourceRefs` / `evidenceRefs` | المصادر والأدلة |
| `contentStatus`, `rightsStatus`, `usagePolicy` | البوابات الثلاث |
| `prompt`, `payload`, `answerKey` | المهمة والإجابة |
| `explanation`, `hint` | التفسير والتلميح |
| `seed`, `generatorVersion`, `signature` | إعادة الإنتاج ومنع التكرار |
| `adjustedDifficulty` | عند تبديل المستوى لنقص المحتوى |

التحديات الجديدة (`matching-generator`, `tycoon-engine`, `notation-order`) تحمل الحقول نفسها حيث ينطبق، أو تُعلن صراحةً أنها محاكاة/أداة ترتيب لا سؤال.

## 3. الحتمية والعشوائية

- **تعليمية:** `MPChallenge.makeRng` (xorshift+fNV) مع `seed` من الجلسة أو `?seed=` في الرابط.
- **بصرية:** `Math.random` مسموح فقط للجسيمات/الاهتزاز/ترتيب الرف — لا لاختيار المحتوى.
- اختبارات `tools/test-phase3.js` تعيد تشغيل 100 بذرة وتقارن الناتج.

## 4. الأهلية

- `challenge-engine.scopedIndex` يبني فهرسًا من `approved`/`demo-approved` فقط، ويستبعد `candidate`/`review`/`unreviewed`.
- `MPContentPolicy` يحكم الحقوق والاستخدام؛ أي سجل غير مؤهل لا يصل إلى قالب.
- المولّدات التي تقرأ بنك المصطلحات (`LIBRARY_TERMS`) ترفض ما لا `def` له، وتُعلن المصدر (`ODLIS`/`MARC 21`/`RDA`) في كل زوج/كلمة.
- لا تُستخدم بيانات `data/private-classification` في أي مولّد عام.

## 5. منع التكرار

`MPAntiRepeat.signature(...)` = معرّف القالب + مفتاح دلالي (نص/إجابة/كيان). البصمة تُسجَّل بعد التوليد وتُستبعد في الطلبات اللاحقة. تكرار نفس الحقيقة بترتيب خيارات مختلف ليس تحدّيًا جديدًا. `matching-generator` يحتفظ بجلسة `used` تمنع إعادة الزوج نفسه داخل الجلسة.

## 6. اختيار المرشحين

`MPAdaptive.generate(gameId, {...})` يجمع ~ستين مرشحًا ثم يرتّبهم بـ:

```
35% ضعف الإتقان · 25% استحقاق المراجعة · 15% الحداثة
+ 15% توازن تغطية الأهداف · 10% ملاءمة الصعوبة
+ مكافأة صغيرة للمفهوم الجديد
```

ثم يختار بحصص صعوبة عادلة، ويضمن عنصرًا جديدًا عندما `count ≥ 3`. النتيجة حتمية لنفس الحالة والبذرة.

## 7. نقص المحتوى

- `MPChallenge.generate` يرفع `NO_CANDIDATES`/`NO_TEMPLATES` بدل الرجوع إلى بنك قديم.
- كل لعبة تعرض حالة «لا يوجد محتوى كافٍ» برسالة، لا محتوى مختلقًا.
- `matching-generator` يعيد `{insufficient:true, reason, available, required}`.
- الخادم/التخزين لا يُستخدمان أثناء اللعب؛ كل شيء محلي.

## 8. الحدود المعلنة

| الحد | التفصيل |
|---|---|
| Tycoon | محرك الأحداث مهيكل ومختبر، لكن اقتصاد اللعبة (أسعار/رواتب) يبقى أرقام لعبة صريحة لا إحصاءات قطاع. |
| موجّه المستفيدين | التوليد متعدد الأبعاد والاستيضاح مُقيَّم في البيانات، لكن جولة الاستيضاح الحوارية الكاملة لم تُنفّذ بعد؛ التوجيه يتم باختيار القسم. |
| MARC | ست قضايا لكل بذرة من عائلات مُخطَّطة؛ القواعد النادرة مستبعدة حتى تُختبر. |
| المطابقة | تستخدم بنك المصطلحات الموثّق (تعريف/مثال/مقابل إنجليزي)؛ لا تستخدم تعريفات `data/knowledge/definitions.json` لأنها `review` غير مؤهلة. |
| الشجرة | العلاقات الموثّقة والمستنتجة تبقى مفصولة في القوالب؛ لا تُدّعى هرمية رسمية من بادئة رقمية. |

## 9. الاختبارات

```bash
node tools/test-phase3.js      # 11 حزمة، 100 بذرة حيث ينطبق
node tools/test-dynamic-content.js   # 16,352 فحصًا للمحرك والقوالب
node tools/test-adaptive-selector.js # 52
```

الاختبارات تتحقق من: الحتمية، الأهلية، عدم التكرار، نقص المحتوى، صحة الأجوبة/الروبريك، شروط أحداث Tycoon واستحالة الحالات، وتطبيع العربية.
