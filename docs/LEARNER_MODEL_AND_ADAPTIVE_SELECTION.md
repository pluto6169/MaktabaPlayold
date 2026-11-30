# نموذج المتعلم والاختيار التكيّفي — MaktabaPlay

## 1. سلطة واحدة للحالة التعليمية

| الطبقة | المسؤولية | المخزن |
|---|---|---|
| `MPProgress` | XP، الشارات، المسارات، المهام، السلسلة اليومية | `maktabaplay.progress.v2` |
| `MPLearner` | إتقان المفاهيم/المهارات، المحاولات، المراجعة، التعرض | `maktabaplay.learner.v2` |
| `MPProgressEngine` | واجهة توافق رقيقة فوق `MPLearner` (لا مخزن خاص) | — |
| `MPQuestions` | تعرض العناصر وإحصاء العنصر (توافق) | `maktabaplay.exposure.v1`, `maktabaplay.itemstats.v1` |
| `MPAntiRepeat` | بصمات دلالية لدورة الجلسة | `maktabaplay.recent.v1` |

**لا يوجد مخزنان للإتقان.** `MPProgressEngine.recordAttempt()` تمرّر إلى `MPLearner.recordAttempt()`.

## 2. شكل الحالة

```js
{
  schemaVersion: 2,
  concepts: {
    "fx-020": { attempts, correct, wrong, timeouts, mastery, lastAt, firstAt,
                dueAt, streak, lastDifficulty, tags: [] }
  },
  skills:  { "skill-classification": { attempts, correct, wrong, mastery, lastAt } },
  games:   { ladder: { attempts, correct, byDifficulty: {}, lastAt, lastDifficulty,
                       correctStreak, wrongStreak, sessions: [] } },
  attempts: [{ id, at, sessionId, gameId, challengeId, templateId,
               conceptIds, skillIds, objectiveIds, correct, timeout,
               difficulty, ms, misconception }],
  reviewQueue: [{ conceptId, dueAt, mastery }],
  exposures: { "fx-020": { count, lastAt } },
  updatedAt
}
```

حدود التخزين: المحاولات 200، التعرض 300 مفتاحًا، طابور المراجعة 200، جلسات اللعبة 20. **لا تُحفظ حزم محتوى ولا payloads كاملة في `localStorage`.**

## 3. الترحيل الآمن

عند أول قراءة (وبلا علامة `maktabaplay.learner.v2.migratedAt`) يُدمج:

| المصدر | ما يُنقل |
|---|---|
| `maktabaplay.mastery.v1` | المفاهيم (إتقان/محاولات)، الألعاب، المحاولات |
| `maktabaplay.exposure.v1` | عدّ التعرض لكل عنصر |
| `maktabaplay.itemstats.v1` | عرض/صحيح/خطأ/انتهاء وقت لكل عنصر |
| `maktabaplay.progress.v2` → `concepts` فقط | محاولات/صحيح لكل مفهوم |

- **XP والشارات والمسارات لا تُمسّ** (تبقى في `MPProgress`).
- المفاتيح القديمة **لا تُحذف** بعد الترحيل؛ إعادة القراءة لا تعيد الترحيل (لذلك لا تتضاعف المحاولات).
- `MPLearner.getMigrationReport()` يعيد ما نُقل. `MPProgressEngine.reset()` يمسح التعلم فقط ويُبقي XP.
- تكرار التسجيل محمي بـ`attemptId` (أو `sessionId|challengeId`) داخل نافذة المحاولات المحفوظة.
- تخزين محظور أو تالف: لا انهيار؛ حالة في الذاكرة + `MPLearner.getDiagnostics()`.

## 4. جدولة المراجعة (`MPReview`)

| الحدث | الموعد التالي |
|---|---|
| صحيح (1، 2، 3، 4، 5 على التوالي) | 1، 3، 7، 16، 35 يومًا |
| خطأ | بعد 10 دقائق، وتُصفَّر السلسلة |
| انتهاء وقت | بعد 30 دقيقة |
| تعرض بلا نتيجة | مستحق الآن |

> هذه سياسة فاصلة ثابتة قابلة للتفسير، **وليست** خوارزمية تكرار متباعد مُتحقَّق منها علميًا، ولا تُوصف كذلك في الواجهة.

## 5. المُحدِّد التكيّفي (`MPAdaptive`)

الأوزان معلنة لا مدفونة:

```js
MPAdaptive.WEIGHTS = {
  weakness: 0.35,   // (1 - mastery) بوزن الثقة
  dueReview: 0.25,  // استحقاق المراجعة
  recency: 0.15,    // تجنّب ما شوهد مؤخرًا
  coverage: 0.15,   // توازن تغطية أهداف التعلم
  difficulty: 0.10  // ملاءمة الصعوبة
}
```

إضافات:
- `explorationBonus = 0.18` للمفهوم الجديد (لا محاولات له) — كي لا يُحبس المتعلم في نقاط ضعفه.
- `minAttemptsForMastery = 2`: محاولة واحدة تعني «دليل ضعيف» لا إتقانًا ولا ضعفًا مؤكدًا.
- `recentExposureWindowMs = 3 أيام`.
- **حصة اختيار**: عند اختيار دفعة، تُحفظ نسب الصعوبة في المجموعة المرشحة، ويُضمن عنصر واحد على الأقل من مادة جديدة إن كان العدد ≥ 3.

الترتيب حتمي: الدرجة، ثم البصمة/المعرّف كفاصل. نفس الحالة + نفس البذرة ⇒ نفس الاختيار.

## 6. سياسة الصعوبة

| الشرط | القرار |
|---|---|
| نجاح واحد | **لا رفع** |
| 3 نجاحات متتالية **و** جلستان | +1 درجة (سقف 5) |
| خطأ واحد | **لا خفض** |
| خطآن متتاليان | -1 درجة (أرضية 1) |
| لا دليل (أقل من محاولات كافية) | الصعوبة المطلوبة كما هي |

احترام الأدلة: لا تُطلب درجة أصعب إن لم يوجد تحدٍّ مؤهل فيها؛ المحرك يبدّل الدرجة بدل اختلاق محتوى.

## 7. الواجهة

```js
MPAdaptive.plan / contextFor / score / components / explain / rankList / select / generate
MPAdaptive.targetDifficulty(gameId, {difficulty, state})
MPAdaptive.generate(gameId, {count, difficulty, seed, state})   // يمرّر rank إلى MPChallenge
```

`MPChallenge.generate(game, {rank, difficulty, count, seed})` صار يقبل دالة ترتيب: يجمع مرشحي المستوى ثم يرتبهم. **بدون `rank` يبقى السلوك السابق حرفيًا** (اختبارات الحتمية القديمة لم تتغير).

## 8. عقد التحدي بعد التوسيع

```js
{
  id, gameId, templateId, challengeType, difficulty, bloomLevel,
  learningObjective, learningObjectiveIds, conceptIds, skillIds,
  prompt, payload, answerKey, explanation, relations,
  sourceRefs, evidenceRefs,
  contentStatus, rightsStatus, usagePolicy,
  seed, generatorVersion, signature
}
```

- `generatorVersion` = `1.1.0`.
- `evidenceRefs` تنتقل من مراجع السجل حتى اللعبة؛ شرط الأهلية: لا تحدي بدليل مفقود أو محتوى غير مؤهل.

## 9. ما لم يُختبر / ما لم يُبنَ

- لم تُشغّل اختبارات حمل طويلة لسجل 200 محاولة.
- لا توجد واجهة تعرض «سبب الاختيار» للاعب بعد (`MPAdaptive.explain` متاح تقنيًا للاختبار فقط).
- لا تكامل بين `MPReview` وبطاقة «مراجعة اليوم» في صفحة التعلّم (خارج نطاق هذه المرحلة).
