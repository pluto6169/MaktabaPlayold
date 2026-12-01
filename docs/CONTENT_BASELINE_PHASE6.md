# Baseline المحتوى — Phase 6

**تاريخ القياس:** 2026-12-01 · **HEAD عند البدء:** `8ba4538` (الفرع `fix/visual-restoration-generators`).
**الأداة:** `report-knowledge.js`, `report-learning-coverage.js --json`, `check-provenance.js`, `validate-knowledge.js`, `content-studio/report.js`, `content-studio/build.js --dry-run`.
**قاعدة:** لم تُغيَّر أي حالة اعتماد أثناء إعداد هذا التقرير. «قبل» تعني HEAD `8ba4538`، و«بعد» تعني بعد دفعة Phase 6 الأولى (6 مسودات تعريف).

## 1. الأرقام الأساسية

| المؤشر | قبل | بعد |
|---|---|---|
| سجلات المعرفة | 209 | 215 |
| مؤهل للعب | 140 | 140 |
| محجوب | 69 | 75 |
| تعريفات | 64 (كلها `review`) | 70 (كلها `review`) |
| مفاهيم | 72 | 72 |
| مصادر مسجّلة | 24 (مستخدمة 21) | 24 (مستخدمة 21) |
| علاقات موثّقة / مستنتجة / غير متحققة | 0 / 39 / 0 | 0 / 39 / 0 |
| سجلات بلا مرجع دليل | 64 | 64 (الجديدة لها أدلة) |
| `locatorKnown=false` | 138 | 140 |
| حقوق غير محسومة | 0 | 2 (`permission_required` لمسودتَي DDC) |

## 2. حسب النوع والحالة والحقوق وسياسة الاستخدام (بعد)

| النوع | العدد | الحالة | الحقوق | الاستخدام |
|---|---|---|---|---|
| term | 72 | demo-approved | original | public_runtime |
| definition | 70 | 70 `review` | 68 original + 2 `permission_required` | 68 public_runtime + 2 private_review |
| fact | 8 | demo-approved | original | public_runtime |
| rule | 3 | candidate | original | public_runtime |
| example | 2 | candidate | original | private_review |
| relation | 39 | demo-approved | synthetic_public_domain | public_runtime |
| objective | 12 | demo-approved | original/synthetic | public_runtime |
| skill | 9 | demo-approved | original | public_runtime |

- `approved` الحقيقي: **0**. لا يوجد أي مراجع بشري مسجّل (`review.reviewer = null` في كل السجلات)، لذلك لا شيء في الحزمة يُعدّ معتمدًا أكاديميًا؛ `demo-approved` تعني «صالح للعب» فقط.
- لا سجل بحقوق `unknown` أو `restricted` أو `blocked` في الحزمة.

## 3. التغطية حسب المجالات السبعة

| المجال | مفاهيم | سجلات (بعد) | ألعاب مرتبطة |
|---|---|---|---|
| classification | 12 | 76 | ladder, sorter, race |
| cataloging | 20 | 50 | detective |
| preservation | 12 | 25 | — (لا لعبة مخصّصة) |
| reference | 10 | 22 | traffic |
| indexing | 8 | 17 | tree |
| sources | 6 | 13 | — |
| management | 4 | 9 | tycoon |
| **libraries** (ليس حقلًا في المفاهيم) | 0 | 3 | minigames (عبر `skill-foundations`) |

**تعارض تصنيفي معلن:** ثلاثة سجلات تحمل `domain: libraries` وهو ليس أحد حقول المفاهيم السبعة: `obj-term-definition`, `obj-provenance-cite`, `skill-foundations`. تركه بلا تغيير قرارًا تحريريًا معلّقًا (تعديله يغيّر تصنيف المهارة المستخدمة في سجل المتعلم).

**اختلال التوازن:** التصنيف والفهرسة يمثّلان 126 من 215 سجلًا (59%)، بينما management (4 مفاهيم) وsources (6) وpreservation (12 بلا لعبة) هي الأضعف تعليميًا. الأولوية التحريرية القادمة: preservation وsources وmanagement.

## 4. الفجوات

| الفجوة | العدد | التفصيل |
|---|---|---|
| مفاهيم بلا أي سجل | 2 | `operating-capital-budget`, `preventive-preservation` — لا يوجد لهما مصدر مسجّل يمكن التحقق منه، فلم يُخترع لهما محتوى |
| مفاهيم بلا تعريف | 2 | نفس المفهومين |
| مفاهيم بلا حقيقة | 66 | طبيعي: ليست كل المفاهيم تحتاج Fact |
| مفاهيم بلا مثال | 71 | الأمثلة نوع اختياري؛ لا يُضاف مثال لمجرد إكمال قالب |
| مهارات بلا سجلات / بلا لعبة | 0 / 0 | كل المهارات التسع لها سجلات ولعبة |
| أهداف بلا لعبة | 0 | كل الأهداف مرتبطة بلعبة |

**كانت 8 مفاهيم بلا أي سجل قبل الدفعة:** `lcsh-subdivisions, marc-264, marc-040, marc-33x, ddc-main-classes, ddc-divisions, operating-capital-budget, preventive-preservation`. أُضيفت مسودات لستة منها؛ بقي اثنان بلا مصدر موثّق.

## 5. جودة الدليل

- **بلا مرجع دليل:** 64 سجلًا (كلها تعريفات قديمة؛ 60 منها مؤهلة للعب عبر `demo-approved` في نماذج أخرى — لا تعريفات).
- **Locator محدد:** 4 سجلات فقط من 215 (مسودات MARC/LCSH الأربع الجديدة). الباقي `locatorKnown=false`.
- **`locatorKnown=false` في سجلات مؤهلة:** 140 — أي أن التشغيل الحالي يستند إلى مصادر مسجّلة بلا موضع دقيق. هذا أكبر فجوة إثبات متبقية.
- **سجلات `review` بلا تعريف:** 70 (كل التعريفات).
- **حقول سجل المصادر الغائبة عن الـ24 كلها:** `type, language, publisher, edition, date, citation, accessedAt, locations` (لا `rights` بحقل enum). التفصيل في `docs/CONTENT_SOURCES_PHASE6.md`.

## 6. العلاقات

- `documented`: 0 · `inferred`: 39 (`digit-prefix`, ثقة 0.75) · `unverified`: 0.
- كل العلاقات بطرفين معلنين (`fromCode`/`toCode` ومعرفات)، ولا طرف مفقود.
- لا يجوز ترقية أي علاقة إلى `documented` بلا مصدر يؤيدها؛ اختبار جديد يمنع ذلك.

## 7. محتوى قديم أو متكرر أو متعارض

1. **مساحة عمل Studio متأخرة عن الحزمة:** `content-studio/report.js` يقرأ 64 تعريفًا من مساحة العمل المحلية غير المتعقّبة (`data/studio/*`)، بينما الحزمة المتعقّبة صارت 70. المسودات الست أُضيفت إلى `data/knowledge/definitions.json` مباشرة بحالة `review`، ويجب استيرادها في Studio قبل أي تصدير.
2. **`data/library-terms.js`** ما زال يحمل نسخة عرض من 64 مصطلحًا، بينما السجل المركزي فيه 72 مصطلحًا. اللعبة لا تقرأه، لكنه مصدر تشويش تحريري (بند توحيد قائم).
3. **تعريفات قديمة مبنية على ODLIS بـ`paraphrase` و`locatorKnown=false`:** لا يمكن ترقيتها قبل تحديد موضع في القاموس أو تثبيت أنها صياغة أصلية مستقلة.
4. **3 مصادر غير مستخدمة** (`loc-marc-082`, `loc-marc-250`, `loc-marc-700`): تبقى مسجلة، لا تُحذف.
5. لا تكرار في `conceptId` ولا في التسمية العربية، ولا `termId` مكرر (اختبار Phase 6).

## 8. ما لم يُفعل في هذا الـbaseline

- لا اعتماد، لا ترقية، لا تغيير حقوق، لا حذف سجلات.
- لا إضافة مصادر جديدة (التحقق من جهة جديدة يتطلب قرارًا بشريًا ومراجعة حقوق).
- لم تُقرأ بيانات `data/private-classification/` ولا نُقل منها شيء.
