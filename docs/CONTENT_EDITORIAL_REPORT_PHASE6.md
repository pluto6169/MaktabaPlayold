# التقرير التحريري — Phase 6

**التاريخ:** 2026-12-01 · **الحزمة:** `data/knowledge/` (schema 1) · **الفرع:** `fix/visual-restoration-generators`

> **حد صريح:** لا يوجد في هذا المستودع مراجع بشري واحد مسجّل. كل ما أُضيف في هذه المرحلة هو **مسودات `review`** بمراجع فارغ (`reviewer: null`). لم يُرقَّ أي سجل إلى `approved`، ولم يُغيَّر `rightsStatus` لأي سجل قائم، ولم يُغيّر أي قرار أكاديمي أو حقوقي تلقائيًا. الاعتماد النهائي قرار بشري عبر Content Studio.

## 1. قبل / بعد

| المؤشر | قبل (`8ba4538`) | بعد | الفرق |
|---|---|---|---|
| سجلات المعرفة | 209 | 215 | +6 |
| تعريفات | 64 | 70 | +6 |
| مؤهل للعب | 140 | 140 | 0 |
| محجوب | 69 | 75 | +6 |
| مفاهيم بلا أي سجل | 8 | 2 | −6 |
| مراجع بموضع محدد (locator) | 0 | 4 | +4 |
| حقوق غير محسومة في الحزمة | 0 | 2 | +2 (`permission_required`) |
| علاقات موثّقة | 0 | 0 | 0 |

## 2. ما أُضيف (دفعة 1 — 6 مسودات تعريف)

| السجل | المفهوم | المصدر | Locator | الحالة | الحقوق | الاستخدام |
|---|---|---|---|---|---|---|
| `def-marc-040` | marc-040 | `loc-marc-040` | Field 040 — Cataloging Source (bd040.html) | review | original | public_runtime |
| `def-marc-264` | marc-264 | `loc-marc-264` | Field 264 — all subfields & indicator 2 (bd264.html) | review | original | public_runtime |
| `def-marc-33x` | marc-33x | `loc-marc-336` | Fields 336/337/338 (bd336.html) | review | original | public_runtime |
| `def-lcsh-subdivisions` | lcsh-subdivisions | `loc-lcsh` | Free LCSH — subdivision practice | review | original | public_runtime |
| `def-ddc-main-classes` | ddc-main-classes | `oclc-ddc` | غير محدد | review | **permission_required** | **private_review** |
| `def-ddc-divisions` | ddc-divisions | `oclc-ddc` | غير محدد | review | **permission_required** | **private_review** |

كلها `definitionType: paraphrase`، `authorship: maktabaplay`، ونص عربي أصلي (أطول نص 199 حرفًا، لا نسخ من المصدر)، مع `attributionText` يوضح أن الصياغة تعليمية أصلية بالاستناد إلى التوثيق الرسمي.

**ما لم يُضف ولماذا:**

| المفهوم | السبب |
|---|---|
| `operating-capital-budget` | لا مصدر مسجّل في `data/sources.json` يغطيه؛ إضافة مصدر من نتيجة بحث بلا تحقق بشري ممنوعة |
| `preventive-preservation` | لا مصدر حفظ/ترميم مسجّل؛ يحتاج اختيار مرجع علمي ومراجعة حقوقه أولًا |
| Fact/Rule/Example جديدة | لا تُضاف لمجرد إكمال قالب؛ لا حاجة تعليمية مثبتة بعد الدفعة |
| ترقية أي تعريف إلى `demo-approved` | تحتاج مراجعًا بشريًا مسجّلًا — لا يوجد |

## 3. المؤهّل فعليًا للنشر (بعد الدفعة)

| النوع | مؤهل | ملاحظة |
|---|---|---|
| term | 72 | كلها `demo-approved` و`original` |
| definition | **0** | 70 في `review`؛ مسودتا DDC محجوبتان بالحقوق أيضًا |
| fact | 8 | `demo-approved` |
| rule / example | 0 | `candidate` (الأمثلة `private_review`) |
| relation | 39 | كلها `inferred` ومعلَنة كذلك |
| objective / skill | 12 / 9 | `demo-approved` |

الأثر على الألعاب: لا تغيير — المطابقة تبقى على نمط `label` (لا تعريفات مؤهلة)، وهانج مان يستخدم المصطلحات والحقائق المؤهلة، وعدد التعريفات في حزمة التشغيل = 0 (مثبت باختبار).

## 4. جودة الدليل والمواضع

- Locator محدد: 4 من 215 سجلًا. **الـ140 سجلًا المؤهلة لا يزال معظمها `locatorKnown=false`** — أكبر فجوة إثبات.
- كل تعريف (70) له `attributionText` و`evidenceRefs` غير فارغ.
- 64 تعريفًا قديمًا بلا مرجع دليل مطلقًا (تحتاج اختيار مصدر أو تثبيت الصياغة الأصلية).
- لا `quotation` في الحزمة، فلا خطر اقتباس طويل (اختبار طول ≤ 700 حرف + منع quotation بلا قرار حقوق).
- سجل المصادر: 24 مصدرًا، 21 مستخدمًا، 3 غير مستخدمة؛ الحقول الناقصة موثقة في `docs/CONTENT_SOURCES_PHASE6.md`، ولم تُخترع قيم.

## 5. الحقوق — الحالة والقرار

- لا سجل بحقوق `unknown`/`restricted`/`blocked` في الحزمة.
- مسودتا DDC موسومتان `permission_required` + `private_review` لأن جداول DDC محمية؛ تُوصف البنية فقط ولا تُنقل جداول.
- `oclc-ddc`, `rda-toolkit`, `iso-25964` مصادر باشتراك: لا يُعاد نشر نصها، ولا تُشتق منها حزم عامة.
- **ما لا يمكن نشره حاليًا:** أي شيء مشتق من جداول DDC، ونصوص ODLIS/MARC/RDA الحرفية، والأرشيف الخاص (`data/private-classification/`)، وسجلات `review` كتعريفات معتمدة.

## 6. العلاقات والقواعد والأمثلة

- 39 علاقة كلها `inferred` (`digit-prefix`, ثقة 0.75) و`provisional` في الشجرة؛ لا ترقية إلى `documented` (اختبار يمنع ذلك).
- 3 قواعد `candidate` بلا مرجع دليل — تبقى غير مؤهلة؛ تحتاج نطاقًا واستثناءات ومصدرًا قبل أي اعتماد.
- مثالان `candidate` + `private_review`؛ يحتاجان تحديد `demonstrates` والتحقق من عدم وجود بيانات شخصية.
- لا علاقة `prerequisite` مستخدمة.

## 7. خطة الدفعات القادمة (صغيرة وقابلة للمراجعة)

| الدفعة | المحتوى | الشرط |
|---|---|---|
| B2 | استكمال مصادر preservation/sources: اختيار مرجع علمي مسجّل ومراجعة حقوقه، ثم مسودة تعريف `preventive-preservation` | تحقق بشري من الكتاب/الطبعة قبل الإدخال |
| B3 | `operating-capital-budget` بعد تحديد مصدر إدارة مكتبات معتمد | مصدر مسجّل + مراجع حقوق |
| B4 | تعبئة `locator` لسجلات ODLIS (72 مصطلحًا، أو على الأقل الـ140 المؤهلة) | جهد تحريري كبير؛ يمكن دفعات من 10 |
| B5 | مراجعة الـ64 تعريفًا القديمة واحدة واحدة (قائمة P1 في `report-editorial-audit.js`) بترتيب الأهمية التعليمية | مراجع أكاديمي بشري مستقل |
| B6 | مراجعة الحقوق المستقلة لسجلات `demo-approved` التي تحمل `original` | مراجع حقوق مستقل |
| B7 | توحيد `data/library-terms.js` مع السجل المركزي أو وسمه كعرض فقط | قرار تحريري |

## 8. سجلات رُفضت أو بقيت معلقة

| السجل | الحالة | السبب |
|---|---|---|
| `operating-capital-budget` (كل السجلات) | لا سجل | لا مصدر موثّق |
| `preventive-preservation` (كل السجلات) | لا سجل | لا مصدر موثّق |
| `def-ddc-main-classes`, `def-ddc-divisions` | review + private_review | حقوق DDC غير محسومة |
| 64 تعريفًا سابقًا | review | تحتاج مراجعة أكاديمية بشرية + موضع دليل |
| `rule-fx-1..3`, `example-fx-1..2` | candidate / private_review | لا دليل / حقوق غير واضحة |
| 39 علاقة DDC | inferred | لا مصدر يوثّقها؛ الأرشيف المصدر غير مصرّح |

## 9. مؤشرات الجودة (لا العدد فقط)

| المؤشر | القيمة |
|---|---|
| اكتمال الدليل (سجلات لها evidenceRefs) | 151 / 215 |
| دقة الموضع (locator محدد) | 4 / 215 |
| ربط سليم (conceptId/skillId/sourceId مكسور) | 0 |
| تكرار (conceptId / termId / تسمية عربية) | 0 / 0 / 0 |
| تغطية تعليمية (مفاهيم بلا أي سجل) | 2 / 72 |
| تغطية لعب (مفاهيم بلا تغطية لعب) | 0 |
| اتساق الهدف (أهداف بلا لعبة) | 0 |
| محتوى غير مؤهل في runtime | 0 |

## 10. الاختبارات (Phase 5 + إضافات Phase 6)

```
check-links             19 صفحة، 0 مشكلة                          exit=0
check-provenance        8/8                                        exit=0
validate-knowledge      58/58 · 215 سجلًا · 140 مؤهلًا · 75 مستبعدًا  exit=0
test-dynamic-content    16,357                                     exit=0
test-adaptive-selector  52                                         exit=0
test-phase3             11/11                                      exit=0
test-analytics          43/43                                      exit=0
test-integration        164/164 (كان 143) + قسم Phase 6            exit=0
content-studio/test-studio 15/15                                   exit=0
```

فحوص Phase 6 الجديدة: تفرّد `conceptId`/`termId`/التسمية العربية؛ كل مفهوم له مصطلح؛ لا `conceptId`/`skillId`/`sourceId` مكسور؛ كل تعريف له دليل؛ `locatorKnown=true` يستلزم locator؛ لا نص طويل؛ لا `quotation`؛ كل `paraphrase` له نسبة؛ لا علاقة `documented` بلا دليل؛ العلاقة الموثقة لا تحمل `inferenceMethod`؛ مسودات DDC محجوبة؛ لا تعريف غير مؤهل في حزمة التشغيل.

## 11. ملاحظة عملية على Content Studio

`content-studio/report.js` يقرأ مساحة عمل محلية غير متعقّبة (`data/studio/*`) فيها 64 تعريفًا، بينما الحزمة صارت 70. المسودات الجديدة مكتوبة في الحزمة المتعقّبة بحالة `review` ولم تمرّ عبر Studio (لأن تسجيل مراجع بشري غير متاح). قبل أي تصدير عبر Studio يجب استيرادها إلى مساحة العمل، ثم تسجيل المراجع والقرار. الأدوار في الاستوديو تصنيف سير عمل محلي، وليست مصادقة.
