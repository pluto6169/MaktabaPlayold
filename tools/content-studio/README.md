# Content Studio (محلي) — MaktabaPlay

أداة تحرير ومراجعة داخلية تحوّل مادة المصادر إلى سجلات معرفية موثّقة، بمراجعة أكاديمية وحقوقية مستقلتين، ثم إلى حزم تشغيل إصدارية تقرأها `MPContent` كما هي.

**ليست ميزة عامة:** لا تُربط من الموقع، ولا تُنشر على Pages، ولا تُحمَّل من أي صفحة لاعب. راجع `docs/CONTENT_STUDIO_GUIDE.md`.

## البدء

```bash
node tools/content-studio/init.js            # يهيّئ data/studio من الحزم الحالية (مرة واحدة)
node tools/content-studio/report.js          # أعداد وطوابير الحجب
node tools/content-studio/validate.js        # فحص بنيوي + بوابات
node tools/content-studio/duplicates.js      # تكرار/تعارض بلا دمج
node tools/content-studio/provenance.js      # تقرير إسناد وحقوق قبل التصدير
node tools/content-studio/build.js --dry-run # خطة تصدير بلا كتابة
node tools/content-studio/test-studio.js     # اختبارات القبول 1–15
```

الواجهة المحلية (اختيارية):

```bash
node tools/content-studio/server.js --port 8788   # http://127.0.0.1:8788
```

## الملفات

| الملف | الوظيفة |
|---|---|
| `init.js` | تهيئة مساحة العمل من `data/knowledge`, `data/concepts.json`, `data/sources.json` |
| `new.js` / `edit.js` | إنشاء مسودة / تعديل يُنتج نسخة جديدة |
| `sources.js` | سجل المصادر: عرض، إضافة/تحديث، فحص الفجوات |
| `import.js` | استيراد JSON/CSV مع لقطة intake غير قابلة للتعديل (معاينة افتراضيًا) |
| `review.js` | قرار أكاديمي أو حقوقي أو إحالة للتقاعد |
| `validate.js` / `report.js` / `duplicates.js` / `provenance.js` | فحص وتقارير |
| `build.js` | تصدير حزمة تشغيل إصدارية (dry-run، حتمية، بوابة نشر محلية) |
| `server.js` + `ui/` | واجهة RTL محلية على loopback فقط |

## الحدود الأمنية

لا مصادقة حقيقية. `--actor` و`--role` تصنيف سير عمل محلي مسجَّل في `audit.jsonl`، وليس هوية آمنة. سياسة المراجعة المستقلة تُطبَّق بإرجاع المراجعة الذاتية إلى حالة غير منشورة (`self_review_blocked`) لا بمنع الوصول. التفاصيل في `docs/CONTENT_STUDIO_GUIDE.md`.

## الاختبارات المرجعية للمرحلة 1

```bash
node tools/validate-knowledge.js
node tools/check-provenance.js
node tools/test-adaptive-selector.js
node tools/test-dynamic-content.js
node tools/check-links.js
```
