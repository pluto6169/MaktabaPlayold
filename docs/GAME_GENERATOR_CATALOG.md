# كتالوج مولّدات الألعاب — MaktabaPlay

> لكل لعبة: مصدر التوليد، عائلات المهام، الأدلة، وحالة النقص. الألعاب التسع كلها تقرأ من الطبقة المشتركة، ما عدا ما يُذكر صراحةً كحدّ.

| # | اللعبة | الملف | المولّد | المصدر |
|---|---|---|---|---|
| 1 | سلّم التصنيف | `ladder-classification.html` | `challenge-engine` + `challenge-templates` عبر `MPGameAdapters.ladder` | `data/fixtures/core.json`, `data/knowledge/*` |
| 2 | سباق التصنيف | `games/classification-race/` | `classification-adapters.race` (قوالب) | fixtures |
| 3 | ترتيب الرف | `shelf-sorter.html` | `classification-adapters.sorter` + `notation-order` | fixtures |
| 4 | التدريب السريع | `match-concepts.html` | `matching-generator` (جديد) | `data/library-terms.js` |
| 5 | الشجرة/التكشيف | `silsilat_alfahras_tree.html` | `classification-adapters.tree` (علاقات) | fixtures + knowledge |
| 6 | هانج مان | `games/hangman/` | `term-generator` | `data/library-terms.js` |
| 7 | محقق MARC | `book-detective.html` | `marc-generator` | قواعد MARC مهيكلة + تسجيلات اصطناعية |
| 8 | موجّه المستفيدين | `traffic-controller.html` | `patron-generator` | أبعاد خدمة مرجعية (تركيب) |
| 9 | مهندس المكتبة | `games/library-tycoon/` | `tycoon-engine` (جديد) + محرك اللعبة | أحداث إدارية مهيكلة |

## 1) سلّم التصنيف

- **العائلات:** فئة رئيسية من موضوع، رقم موضوع، ترتيب رف، مطابقة موضوع↔رقم، الانتقال إلى الأبناء، كشف رقم غير قياسي، الفئة الرئيسية لرقم.
- **الصعوبة:** 1–5 مع سلّم تبديل عند نقص مستوى معيّن؛ لا تكرار عنصر لملء حصة.
- **الدليل:** كل تحدي يحمل `sourceRefs` من سجل المصادر.
- **النقص:** `NO_CANDIDATES` → رسالة داخل اللعبة.

## 2) سباق التصنيف

- تعتمد على قوالب `ddc-main-class` وتُعرض كبطاقات سباق؛ التصنيف الرئيسي فقط حين تدعمه علاقة مصدر موثّقة.
- التوازن: توزيع البطاقات على الفئات الرئيسية لا على عدد سجلات المجال.
- **حدّ:** التفاصيل الأدق من الفئة الرئيسية لا تُمثَّل في واجهة السباق الحالية.

## 3) ترتيب الرف

- `MPGameAdapters.sorter` ينتج مجموعات `order` مع `answerKey` مرتّبة بـ`compareDdc`.
- `assets/js/learning/notation-order.js` يضيف: الحفاظ على الأصفار البادئة، مقارنة الكسور نصيًا (بلا `parseFloat`)، رفض خلط المخططات (`sameScheme`)، واستخراج الفئة الرئيسية.
- `shelf-sorter.html` يستخدم `MPNotation.mainClass/value` بدل `parseFloat` في قرار الرف والتفسير.
- **حدّ:** أوضاع جداول DDC المساعدة وترتيب Cutter/اللاحقات المحلية تحتاج بيانات مرخّصة؛ غير مُفعّلة.

## 4) التدريب السريع (مطابقة)

`assets/js/learning/matching-generator.js`:

| النمط | العلاقة | المصدر |
|---|---|---|
| `definition` | مصطلح ↔ تعريفه الموثّق | `def` في بنك المصطلحات |
| `example` | مصطلح ↔ مثال تطبيقي | `ex` |
| `label` | مصطلح عربي ↔ مقابله الإنجليزي | `en` |

- الحجم: 4/5/6 حسب المستوى، والأنماط تتدرّج (تعريف → مثال → مقابل).
- كل زوج يحمل `evidence` (المصدر ورابطه) و`relation` و`contentStatus`.
- لا يُعرض التعريف على أنه تسمية، ولا مثال على أنه تعريف؛ لكل نمط عنوان عمود صريح.
- منع التكرار داخل الجلسة عبر `session.used`، والخلط بـseed ثابت.
- **النقص:** `{insufficient:true}` مع عدد المتاح؛ الواجهة تعرض رسالة ولا تعود إلى الأزواج الثابتة.
- الجلسة تُبذر من `?seed=` وإلا بذرة جديدة؛ إعادة اللعب تغيّر البذرة.

## 5) الشجرة والتكشيف

- `classification-adapters.tree` يبني: الأب، الابن، المسار، العلاقة المرتبطة، مع تمييز `documented` عن `inferred`.
- البدائل من نطاق العلاقة نفسه لا من عقد عشوائية.
- **حدّ:** لا تُرقّى علاقة بادئة رقمية إلى هرمية رسمية.

## 6) هانج مان

- `term-generator.buildRound({count, seed, difficulty})`: كلمات من بنك المصطلحات، تُرفض الكلمات غير القابلة للعب (أقل من 4 أو أكثر من 22 حرفًا، أو غير عربية).
- التلميحات من `def` ثم `ex` ثم المجال/المصدر — لا صياغة حرة.
- التطبيع للمقارنة فقط (تشكيل/تطويل/ألف/ياء/تاء مربوطة/همزات) مع الحفاظ على الرسم المعروض.
- **النقص:** بنك مصطلحات فارغ ⇒ جولة فارغة؛ لا كلمات احتياطية ثابتة.

## 7) محقق MARC

تفاصيل كاملة في `docs/MARC_CASE_GENERATION.md`.

## 8) موجّه المستفيدين

- `patron-generator.compose/buildPool`: الحاجة × الوضوح × الخبرة × اللغة × المصدر × الموضوع، ببذرة جلسة (`?seed=`).
- `rubric.needsClarification` و`rubric.correctZone` صريحان، والشرح يأتي من `explainRoute`.
- **حدّ:** لا يوجد بعد مسار حوار متعدد الأدوار (استيضاح ثم توجيه) داخل الواجهة؛ الاستيضاح مُقيَّم في البيانات لا كخطوة لعب.

## 9) مهندس المكتبة

- `tycoon-engine.toCrises()` مصدر أحداث الأزمات الست، و`pick` يختار وفق الشروط المسبقة والبذرة، و`resolve` يسجّل الأثر المؤجل والكفاءة، و`tick` يطبّق المؤجل شهريًا، و`debrief` يلخّص الكفاءات.
- أحداث المستفيدين اليومية تبقى في `game.js` وتستخدم PRNG المحرك نفسه (`nextRandom` المبذور بـ`TYCOON_SEED`).
- تفاصيل النموذج والقيود في `docs/TYCOON_SIMULATION_MODEL.md`.

## تقرير التغطية

`tools/test-phase3.js` يطبع نتائج الفحص: عدد الألواح/البذور، عائلات MARC، أنماط المطابقة، وتسلسل أحداث Tycoon. لتقرير تغطية المحتوى الفعلي:

```bash
node tools/content-studio/report.js
node tools/content-studio/build.js --dry-run
```
