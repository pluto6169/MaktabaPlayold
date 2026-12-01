# دورة مراجعة المحتوى — MaktabaPlay

## 1. الحالات

`candidate → draft → review → approved | rejected | retired`

| الحالة | التوليد | العرض للاعب |
|---|---|---|
| `candidate` | ممنوع | لا |
| `draft` | ممنوع | لا |
| `review` | ممنوع | لا (معاينة داخلية فقط) |
| `approved` | مسموح | نعم |
| `demo-approved` | مسموح | نعم مع وسم «محتوى تجريبي» |
| `rejected` / `retired` | ممنوع | لا |

`demo-approved` تعني «صالح للتدريب العام، ليس مرجعًا علميًا معتمدًا». تُستخدم في `data/fixtures/` الاصطناعية وفي حقائق MARC الثماني المصاغة أصلًا في `data/knowledge/facts.json`.

## 1.1 البعد الثاني: الحقوق

الاعتماد الأكاديمي لا يعني السماح بالنشر. لكل سجل أيضًا:

| `rightsStatus` | النشر العام |
|---|---|
| `original` / `licensed` / `public_domain` / `synthetic_public_domain` | مسموح (مع الإسناد عند اللزوم) |
| `unknown` / `restricted` / `permission_required` | **محجوب** |

و`usagePolicy` تحدد التشغيل: `public_runtime` | `private_review` | `local_only` | `blocked`.
الشرط الكامل والأمثلة في `docs/PROVENANCE_AND_RIGHTS_POLICY.md`.

## 2. من مرشح إلى معتمد

1. **فرز آلي:** تصنيف أولي (قاعدة/مثال/إحالة/شرح) بدرجة ثقة — ترشيح لا اعتماد.
2. **تحقق بنيوي:** `node tools/test-dynamic-content.js` + مدقق الحزم.
3. **مراجعة علمية:** مطابقة النص للمعيار (DDC 23 / MARC 21 / ODLIS) مع مرجع قابل للتحقق.
4. **مراجعة تحريرية:** صياغة عربية، خلوّها من لبس، وضوح المطلوب.
5. **تسجيل القرار:** من راجع، التاريخ، السبب، والمرجع.
6. **تغيير الحالة:** إلى `approved` فقط بعد اكتمال 2–5.

## 3. ما لا يُعتمد تلقائيًا

- ملاحظات `notes` في Core.
- عناوين `learning` (عناوين مواضيع لا تعريفات).
- مرشحات `02-rules` و`03-examples`.
- أي سجل حالته `unreviewed`.

## 4. الاختبارات الدنيا قبل الاعتماد

- التحدي المولَّد من السجل له إجابة واحدة صحيحة (أو rubric صريح).
- لا يظهر `answerKey` قبل الإجابة.
- المصدر مذكور في `sourceRefs` وقابل للتحقق.
- لا تكرار دلالي مع عنصر معتمد سابق.

## 5. الوضع الحالي

- Archive Core: 28,814 سجلًا `unreviewed` ⇒ 0 معتمد.
- `classification-question-bank.json`: فارغ عمدًا.
- `data/knowledge/`: 72 مصطلحًا (متاح)، 70 تعريفًا (`review`، منها 6 مسودات Phase 6 ومسودتان محجوبتا الحقوق)، 8 حقائق (`demo-approved`)، 3 قواعد ومثالان (`candidate`/`private_review`)، 39 علاقة مستنتجة، 12 هدفًا و9 مهارات.
- **لا سجل `approved` واحد**، ولا مراجع بشري مسجّل بعد.

## 6. أدوات المراجعة (المرحلة 1)

```bash
node tools/validate-knowledge.js   # بنية + معرّفات + أدلة + بوابات + خصوصية
node tools/check-provenance.js     # إسناد وحقوق لكل سجل معرفي
node tools/report-knowledge.js     # أعداد حسب النوع/المجال/الحالة/الحقوق + الفجوات
node tools/test-adaptive-selector.js
node tools/test-dynamic-content.js
```

## 7. خطوات الاعتماد الفعلي (عند توفر مراجع)

1. اختر سجلًا من `review`/`candidate` وافتح بطاقة الدليل: المصدر والموضع.
2. تحقق من المطابقة للمعيار، وأضف `locator` حقيقيًا إن عُرف (لا تُقدّر صفحة).
3. املأ `review.reviewer` و`review.reviewedAt` و`decisionNote` بقيم حقيقية.
4. غيّر `contentStatus` إلى `approved`، وحُدّث `rightsStatus` بقرار مستقل.
5. شغّل الأدوات الأربع؛ لا يُعتمد سجل يفشل في أحدها.
6. لا تُنشر بيانات من الأرشيف الخاص قبل حسم الحقوق كتابيًا.

## 8. التنفيذ الفعلي في الاستوديو (المرحلة 2)

الخطوات 1–6 أعلاه تبقى هي السياسة؛ الاستوديو يضيف تنفيذًا يسجّل كل قرار:

```bash
node tools/content-studio/init.js                     # نسخة عمل من الحزم الحالية
node tools/content-studio/new.js --type fact --file r.json --actor "سارة"       # أو import.js
node tools/content-studio/validate.js                 # بنية + قائمة أسباب الحجب
node tools/content-studio/review.js <id> --gate academic --decision approve --note "…" --actor "د. خالد" --role academic
node tools/content-studio/review.js <id> --gate rights   --decision approve --rights licensed --note "…" --actor "لمى" --role rights
node tools/content-studio/provenance.js               # تقرير الإسناد والحقوق
node tools/content-studio/build.js --dry-run          # من سيدخل الحزمة ومن سيُستبعد ولماذا
```

- الحالات والمخطط لم يتغيّرا؛ الاستوديو لا يعرّف `contentStatus` بديلًا.
- كل قرار يُسجَّل في `data/studio/audit.jsonl` مع المراجع والتاريخ والتبرير وبصمة النسخة والأدلة.
- `approved` بلا قرار مطابق للبصمة يبقى محجوبًا (`APPROVAL_UNAUDITED`/`APPROVAL_STALE`).
- المراجعة الذاتية تُسجَّل `self_review_blocked` ويبقى السجل غير منشور.
- لا اعتماد جماعي؛ كل سجل يحتاج قرارًا مُبرَّرًا، والاكتشاف الآلي يرشّح فقط.

التفاصيل: `docs/CONTENT_STUDIO_GUIDE.md`، `docs/EDITORIAL_REVIEW_POLICY.md`، `docs/RIGHTS_CLEARANCE_WORKFLOW.md`.
