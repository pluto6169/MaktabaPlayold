# سيناريوهات المقابلة المرجعية — MaktabaPlay

> موجّه المستفيدين يبني طلبات من أبعاد خدمة مرجعية تركيبية، ويقيّم التوجيه وجودة الاستيضاح. كل السيناريوهات تدريبية معلنة (`synthetic: true`) ولا تمثّل مستفيدين حقيقيين.

## 1. الملف والواجهة

| الملف | الدور |
|---|---|
| `assets/js/learning/patron-generator.js` | تركيب الطلبات، الأقسام، الروبريك |
| `traffic-controller.html` | الرسم والحركة والتوجيه والتقييم |
| `tools/test-phase3.js` | 100 بذرة، تطابق الحاجة/القسم، الحتمية |

## 2. الأبعاد

| البعد | القيم |
|---|---|
| الحاجة | `book`, `search`, `internet`, `return` |
| الوضوح | `clear` (1.0)، `vague` (0.6)، `ambiguous` (0.35) |
| الخبرة | مبتدئ/متوسط/متقدم (تغيّر احتمال الغموض) |
| اللغة | العربية/الإنجليزية |
| المصدر | من قائمة الحاجة (مطبوعات، مراجع، قواعد بيانات، إعارة…) |
| الموضوع | من قائمة الحاجة |

الحاجة هي التي تحدّد القسم، لا صياغة الطلب:

| الحاجة | القسم الصحيح | المفهوم |
|---|---|---|
| book | `reading` | circulation |
| search | `reference` | reference-interview |
| internet | `digital` | e-resource |
| return | `lending` | circulation |

## 3. الروبريك

```js
{
  correctZone: 'reference',
  needsClarification: true,
  note: 'الطلب غير واضح: الاستيضاح قبل التوجيه إلى reference'
}
```

- `needsClarification` مشتق من `clarity !== 'clear'`.
- `clarityWeight` معلن (1 / 0.6 / 0.35) ويمكن استخدامه في تقييم جزئي.
- كل طلب يحمل `conceptId` لربطه بحالة المتعلم.

## 4. البذرة

```js
const SESSION_SEED = Number(new URLSearchParams(location.search).get('seed')) || (Date.now() % 1000000);
const PATRON_TYPES = MPPatrons.buildPool(14, { seed: SESSION_SEED });
```

- `buildPool` حتمي: نفس البذرة ⇒ نفس المستفيدين.
- الطلب يُركَّب من قوالب صياغة (`phrase`) + أبعاد؛ لا جولات مكتوبة.

## 5. التقييم الحالي

- التوجيه إلى القسم الصحيح: `+100` ونقل المستفيد.
- القسم الخطأ: `-30` وزيادة الغضب.
- التفسير (`explainRoute`) يذكر القسم الصحيح وسبب الحاجة.
- `ML.progress.record('traffic', …)` يسجّل المحاولات والنجاحات مرة واحدة؛ لا تكرار XP.

## 6. ما لم يُنفَّذ بعد

- **مسار حوار متعدد الأدوار:** لا توجد خطوة «اسأل سؤال استيضاح» تغيّر رد المستفيد قبل التوجيه. البيانات تحمل الحاجة للاستيضاح والوزن، لكن الواجهة توجّه مباشرة.
- **تعدد المسارات المقبولة:** قسم واحد صحيح لكل حاجة؛ لا مسارات بديلة مشروعة (مثل الإحالة إلى مكتبة أخرى).
- **اختيار المصدر وتبريره:** لا يُطلب من اللاعب اختيار مصدر بعينه أو تبرير اختياره؛ التقييم على القسم.

هذه الحدود معلنة في `docs/GAME_GENERATION_ARCHITECTURE.md` ولا تُدّعى كمنفّذة.

## 7. التوسعة المقترحة (عند التنفيذ)

1. توسيع `compose` ليعيد عقدة بداية في رسم قرار: `clarify → refine → route → justify`.
2. رد المستفيد يعتمد على سؤال اللاعب: `compose({previousQuestion})` يعيد صياغة أوضح/أدق.
3. قبول أكثر من قسم حين يكون الطلب مشروعًا في أكثر من خدمة، مع روبريك معايير (ملاءمة، كفاءة، تبرير).
4. تسجيل `attemptId` و`rubricScores` عبر `ML.progress`.

## 8. مثال

```js
MPPatrons.compose({ seed: 7, need: 'search', clarity: 'ambiguous', experience: 'مبتدئ' });
// { need:'search', zone:'reference', phrases:[...], clarity:'ambiguous',
//   clarityWeight:0.35, rubric:{ correctZone:'reference', needsClarification:true, ... },
//   conceptId:'reference-interview', synthetic:true }
```

لا تُضاف كتب/مصادر وهمية كمراجع؛ الطلب يصف الحاجة لا محتوى معرفيًا.
