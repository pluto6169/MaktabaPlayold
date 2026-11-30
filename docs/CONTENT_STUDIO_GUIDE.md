# دليل Content Studio — MaktabaPlay (المرحلة 2)

> أداة إنتاج وتحرير **داخلية** تحوّل مادة المصادر إلى سجلات معرفية موثّقة، بمراجعتين مستقلتين (أكاديمية وحقوقية)، ثم إلى حزم تشغيل إصدارية يقرأها `MPContent` كما هي. ليست ميزة للمستخدم، ولا تُنشر على GitHub Pages.

## 1. المبدأ: لا مخطط ثانٍ

الاستوديو لا يعرّف نموذجًا معرفيًا جديدًا:

| الطبقة | المصدر |
|---|---|
| شكل السجل وحالاته | `docs/KNOWLEDGE_MODEL.md` + `assets/js/content/content-policy.js` |
| أهلية التشغيل | `MPContentPolicy.isPublicEligible` والقيم نفسها |
| الفحص البنيوي | `MPContentValidator.validateBundle` نفسه |
| سجل المصادر | `data/sources.json` (نفس الملف، لا سجل موازٍ) |
| الحزم التشغيلية | `data/knowledge/*.json` و`data/concepts.json` و`data/fixtures/` |

ما يضيفه الاستوديو هو **طبقة عمل**: نسخ قابلة للتحرير، أرشيف إصدارات، سجل تدقيقي، لقطات intake، وخطة تصدير. لا يُضاف أي حقل حالة جديد إلى السجل.

## 2. التهيئة

```bash
node tools/content-studio/init.js
```

ينسخ سجلات المعرفة الحالية والمفاهيم والمصادر إلى `data/studio/records.json` دون تعديل الأصل. المسار المحلي مستبعد من Git (`.gitignore`) ومن بناء Pages (`_config.yml`).

```bash
node tools/content-studio/init.js --force   # إعادة تهيئة (تفقد مساحة العمل الحالية)
```

## 3. الأدوار — تصنيف سير عمل لا مصادقة

| الدور | يستطيع | لا يستطيع |
|---|---|---|
| `author` | إنشاء، تعديل، استيراد، إضافة مصادر | اعتماد أو تصريح حقوق |
| `academic` | قرار أكاديمي (اعتماد/طلب تعديل/رفض) | تغيير الحقوق أو الحالة إلى `public_runtime` |
| `rights` | قرار حقوقي (نشر/داخلي/منع/طلب معلومات) | اعتماد المحتوى أكاديميًا |
| `publisher` | تصدير الحزم، إحالة سجل إلى `retired` | تجاوز أي بوابة |

**حدّ مصرّح به:** لا يوجد تسجيل دخول ولا صلاحيات متعددة المستخدمين. `--actor` و`--role` يُسجّلان في السجل التدقيقي، والخادم يرفض مسارًا بدور غير مطابق، لكن أي شخص يستطيع تشغيل الأداة محليًا وتسمية نفسه أي اسم. لا تعتمد على هذا كأمان، ولا تعرض الأداة على الشبكة:

```bash
node tools/content-studio/server.js --port 8788     # 127.0.0.1 فقط، لا 0.0.0.0
```

## 4. مساحة العمل

| المسار | المحتوى |
|---|---|
| `data/studio/records.json` | نسخة العمل: `records` + لقطة `sources` وقت التهيئة |
| `data/studio/config.json` | `policy` (سياسة المراجعة) + `packages` (تعريف الحزم) |
| `data/studio/audit.jsonl` | **السجل التدقيقي — مصدر القرارات الوحيد** |
| `data/studio/versions/<id>/vN.json` | نسخة السجل قبل كل تعديل |
| `data/studio/intake/` | لقطة خام لكل استيراد (غير قابلة للتعديل) |
| `data/studio/reports/` | تقارير البناء |
| `data/studio/exports/` | وجهة مقترحة للحزم المُصدَّرة |

يمكن توجيه كل المسارات بمتغيرات بيئة (مفيد للاختبارات): `MP_STUDIO_DIR`, `MP_KNOWLEDGE_DIR`, `MP_SOURCES_FILE`, `MP_CONCEPTS_FILE`, `MP_FIXTURES_DIR`, `MP_STUDIO_NOW`, `MP_STUDIO_NEAR_THRESHOLD`, `MP_STUDIO_PORT`.

## 5. الأوامر

```bash
# إنشاء وتعديل
node tools/content-studio/new.js --type fact --file record.json --actor "سارة" --role author
node tools/content-studio/edit.js fact-marc-245 --file patch.json --actor "سارة" --role author
node tools/content-studio/sources.js --list
node tools/content-studio/sources.js --show loc-marc-245
node tools/content-studio/sources.js --file source.json --actor "سارة"
node tools/content-studio/sources.js --validate --strict

# استيراد
node tools/content-studio/import.js --file rows.json --type term --source odlis --actor "سارة" --role author           # معاينة
node tools/content-studio/import.js --file rows.csv --type term --map map.json --source odlis --actor "سارة" --role author --commit

# قرارات
node tools/content-studio/review.js fact-marc-245 --gate academic --decision approve --note "مطابق للمعيار، الدليل ص 12" --actor "د. خالد" --role academic
node tools/content-studio/review.js fact-marc-245 --gate rights --decision approve --rights licensed --note "ترخيص CC BY 4.0 موثّق" --actor "لمى" --role rights
node tools/content-studio/review.js fact-marc-245 --decision retire --note "حلّ محلّه سجل أحدث" --actor "منى" --role publisher

# فحص وتصدير
node tools/content-studio/validate.js [--json]
node tools/content-studio/report.js
node tools/content-studio/duplicates.js [--json] [--strict]
node tools/content-studio/provenance.js [--package knowledge] [--json]
node tools/content-studio/build.js --dry-run
node tools/content-studio/build.js --package knowledge --output data/studio/exports/knowledge
```

## 6. الواجهة المحلية

```bash
node tools/content-studio/server.js --port 8788
# http://127.0.0.1:8788
```

- RTL عربية، وحقول إنجليزية (LTR) تُعرض كما هي.
- قائمة/تفاصيل، مرشّحات دائمة (نوع، حالة، حقوق، طابور)، وعدّاد طوابير.
- كل سجل يعرض **سبب الحجب** (`code: message`) لا شارة حالة فقط.
- نموذج التحرير يتغيّر حسب `recordType`؛ لا نموذج عام ضخم.
- تحذير تغييرات غير محفوظة (`beforeunload` + مؤشر).
- تأكيد صريح للرفض/المنع/التقاعد/فك التحديد.
- الواجهة تعرض خطة البناء فقط؛ الكتابة عبر `build.js` (لا زر نشر).

الخادم يقدّم ملفات `ui/` فقط، ويرفض أي مسار خارجها، ويستجيب بـ`Cache-Control: no-store`. لا مورد خارجي ولا اتصال بشبكة.

## 7. ثوابت السلوك

1. **الدليل قبل الاعتماد:** `fact`/`definition`/`rule`/`example` بلا `sourceId` لا يُعتمد (`MISSING_EVIDENCE`).
2. **بوابتان مستقلتان:** الاعتماد الأكاديمي لا يرفع `usagePolicy`؛ تصريح الحقوق لا يغيّر `contentStatus`.
3. **لا اعتماد تلقائي:** الاستيراد يكتب `contentStatus: review`, `rightsStatus: unknown`, `usagePolicy: private_review` دائمًا.
4. **تعديل المعتمد:** نسخة جديدة + أرشفة السابقة + إبطال الاعتماد (راجع `docs/EDITORIAL_REVIEW_POLICY.md`).
5. **لا دمج تلقائي:** كشف التكرار يقترح فقط؛ القرار البشري يُسجّل في السجل التدقيقي.
6. **خصوصية الأرشيف:** أي سجل مرتبط بالأرشيف الخاص (`data/private-classification/`) يُحجب بـ`PRIVATE_DATASET` حتى لو حمل حالة اعتماد.
7. **حتمية التصدير:** نفس المدخلات + نفس البصمة الزمنية ⇒ نفس البايتات.

## 8. ما لا تفعله الأداة

- لا تسحب مواقع مدفوعة أو محمية، ولا تتعامل مع PDF/OCR كمسار أساسي (`--ocr` يسجّل الحالة فقط ويمنع الاعتماد حتى التصحيح البشري).
- لا تخترع مصادر أو أرقام صفحات أو مراجعين أو تراخيص؛ القيم المجهولة تُعلن `unknown` أو `null` مع `locatorKnown: false`.
- لا تلمس حالة المتعلم أو الألعاب أو الواجهة العامة.

## 9. الاختبارات

```bash
node tools/content-studio/test-studio.js
```

خمسة عشر اختبار قبول (الأنواع، ثبات المعرّف، أكواد DDC المكررة، الكشف بلا دمج، الدليل، استقلال البوابتين، إبطال الاعتماد، المراجعة الذاتية، حجب الخاص، صلاحية التصدير، الحتمية، استيراد فاسد، السجل التدقيقي، عدم التسرّب للواجهة العامة).

## 10. مثال كامل (بيانات اصطناعية)

```bash
# 1) مصدر اصطناعي
cat > /tmp/src.json <<'JSON'
{ "id": "demo-src-tafshit", "title": "مذكرة تفكيك نماذج اصطناعية", "author": "فريق تجريبي",
  "type": "manual", "language": "ar", "access": "local_copy", "rights": "synthetic_public_domain",
  "reviewStatus": "cleared", "locations": [{"label": "الفصل 2", "type": "chapter"}] }
JSON
node tools/content-studio/sources.js --file /tmp/src.json --actor "محرر تجريبي"

# 2) حقيقة بدليل
cat > /tmp/rec.json <<'JSON'
{ "id": "demo-fact-001", "content": { "text": "الحقل 245 يحمل بيان العنوان في MARC 21." },
  "domain": "cataloging", "evidenceRefs": [ { "sourceId": "demo-src-tafshit", "locator": { "section": "الفصل 2" }, "locatorKnown": true } ],
  "contentStatus": "draft", "rightsStatus": "unknown", "usagePolicy": "private_review" }
JSON
node tools/content-studio/new.js --type fact --file /tmp/rec.json --actor "محرر تجريبي"

# 3) البوابتان
node tools/content-studio/review.js demo-fact-001 --gate academic --decision approve --note "الدليل يطابق النص" --actor "مراجع تجريبي" --role academic
node tools/content-studio/review.js demo-fact-001 --gate rights --decision approve --rights synthetic_public_domain --note "بيانات اصطناعية صريحة" --actor "مراجع حقوق" --role rights

# 4) تصدير
node tools/content-studio/build.js --package knowledge --output data/studio/exports/demo --dry-run
```

`demo-fact-001` لن يظهر في تصدير عام إن فشل أي شرط؛ راجع `docs/RUNTIME_PACKAGE_EXPORT.md`.
