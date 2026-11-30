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
| `assets/js/learning/progress-engine.js` | سجل محاولات موحّد `maktabaplay.mastery.v1` + إتقان لكل مفهوم |
| `assets/js/game-adapters/classification-adapters.js` | `ladder`, `race`, `sorter`, `minigames`, `tree` |

## 3. عقد التحدي

```js
{
  id, gameId, templateId, challengeType, difficulty,
  learningObjective, conceptIds, prompt, payload,
  answerKey, explanation, sourceRefs,
  contentStatus, rightsStatus, seed, generatorVersion,
  signature, hint
}
```

- `answerKey` لا يُكتب في DOM قبل إجابة اللاعب؛ الواجهات تستخدمه عبر `MPChallenge.validate`.
- `generatorVersion` = `1.0.0` (في `MPChallenge.version`) ويُعاد مع كل تحدٍّ.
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
| Content Studio | ما زال مدقق الأسئلة القديم |
