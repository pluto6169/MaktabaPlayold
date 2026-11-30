# الاستيراد والتطبيع — MaktabaPlay

> المبدأ: **الاستيراد لا يعتمد**. يحوّل صفوفًا إلى مسودات `review` بحقوق `unknown`، ويحفظ نسخة خام غير قابلة للتعديل، ويطلب قرارًا بشريًا. التطبيع للبحث وكشف التكرار فقط، ولا يمسّ نص العرض.

## 1. القنوات

| القناة | الحالة |
|---|---|
| JSON (مصفوفة سجلات أو `{records:[…]}`) | مدعومة |
| CSV مع ملف ربط صريح (`--map`) | مدعومة |
| PDF / OCR | **ليست مسارًا أساسيًا**؛ `--ocr` يسجّل الحالة فقط ويمنع الاعتماد حتى تصحيح بشري |
| سحب من مواقع paywalled | ممنوع |

## 2. الأوامر

```bash
# معاينة (لا كتابة)
node tools/content-studio/import.js --file rows.json --type term --source demo-src-odlis --actor "سارة" --role author

# كتابة
node tools/content-studio/import.js --file rows.json --type term --source demo-src-odlis --actor "سارة" --role author --commit

# CSV يتطلب ربطًا صريحًا — لا تخمين
node tools/content-studio/import.js --file rows.csv --type fact --map map.json --source demo-src-standard --actor "سارة" --role author
```

مثال `map.json` (أعمدة الملف → مسارات السجل):

```json
{ "id": "record_id", "content.text": "label_ar", "content.aliases": "alt_labels", "domain": "subject", "sourceId": "source_ref" }
```

| القرار | ماذا يحدث |
|---|---|
| بلا `--commit` | عرض المطابق/المرفوض/المتخطّى فقط |
| بلا `--map` في CSV | خطأ مباشر: لا ربط مخمّن |
| عمود مفقود في CSV | تحذير بأسماء الأعمدة الناقصة، والصف قد يُرفض لنقص الحقول |

## 3. ما يُحدَّد دائمًا مهما كان الملف

```js
contentStatus = 'review';
rightsStatus  = 'unknown';
usagePolicy   = 'private_review';
_ studio.ocr  = Boolean(--ocr); _studio.ocrVerified = false;
_ studio.importedFrom = basename(file); _studio.importRow = N;
```

- لا تُمرَّر `contentStatus` أو `rightsStatus` من الملف: أي قيمة اعتماد في الصف تُرفض (`الاستيراد لا يقبل حالة …`).
- `sourceId` من العمود أو من `--source` يُصبح `evidenceRefs: [{ sourceId, locator: null, locatorKnown: false }]` — بلا قسم/صفحة مُختلقة.

## 4. لقطة الـ intake

تُكتب فقط عند `--commit` ومع وجود سجل مقبول واحد على الأقل، في `data/studio/intake/<طابع>-<نوع>.json`:

```json
{
  "importedAt": "2026-11-30T09:20:11.000Z",
  "importer": "سارة",
  "file": "rows.json",
  "sha256": "9f2c…",
  "format": "json",
  "recordType": "term",
  "mapping": { "id": "record_id" },
  "ocr": false,
  "rowCount": 12,
  "transformations": ["contentStatus→review", "rightsStatus→unknown", "usagePolicy→private_review", "evidenceRefs من --source"],
  "raw": [ … الصفوف كما وردت … ]
}
```

- اللقطة تحوي الصفوف الأصلية كما وصلت: مرجع التحقق عند الشك في تحويل.
- `_studio.intakeFile` و`_studio.intakeSha256` يُسجَّلان في كل سجل مستورد.
- كل استيراد يُسجَّل في `audit.jsonl` مع المقبول والمرفوض والمتخطّى.

## 5. النتائج الأربع

| النتيجة | المعنى |
|---|---|
| مقبول | معرّف فريد + كل الحقول الإلزامية للنوع + لم تُطلب حالة اعتماد |
| مرفوض | بلا `id`، أو حقول إلزامية ناقصة، أو حالة اعتماد مطلوبة |
| متخطّى | المعرّف موجود مسبقًا — **لا استبدال ولا دمج تلقائي** |
| جزئي | لا يوجد استيراد جزئي صامت؛ الصف إما مقبول كاملًا أو مرفوض مع السبب |

## 6. التطبيع (للتفكيك لا للعرض)

- `normalizeArabic` (إزالة تشكيل/تطويل، توحيد الألف والهمزة والتاء المربوطة، توحيد المسافات) يُستخدم في:
  - كشف النص المتطابق بعد التطبيع (`exact-text`)،
  - التشابه القريب (`near-text`, Jaccard على ثلاثيات الحروف، عتبة `0.78` قابلة للتغيير بـ`MP_STUDIO_NEAR_THRESHOLD`)،
  - كشف تكرار المرادفات (`term-alias-duplicate`), وتقارب المعرّفات (`id-collision`)، وتكرار المصادر (`source-same-url`, `source-same-title`).
- **لا يُكتب النص المطبَّع فوق نص العرض**، ولا تُعاد صياغة السجلات آليًا.

## 7. التكرار والتعارض

```bash
node tools/content-studio/duplicates.js
node tools/content-studio/duplicates.js --json --strict   # فشل إن وُجدت حالات
```

| النوع | المعنى |
|---|---|
| `exact-text` | نص متطابق بعد التطبيع |
| `near-text` | تشابه ≥ العتبة |
| `same-concept-different-wording` | حقيقة/قاعدة بنفس المفهوم بصياغتين |
| `id-collision` | معرّفات متقاربة شكلًا |
| `term-alias-duplicate` | مرادف مستخدم في أكثر من مصطلح |
| `term-label-is-alias` | تسمية مصطلح تساوي مرادف آخر |
| `source-same-url` / `source-same-title` | مصادر مكررة محتملة |

- لا دمج، لا حذف، لا إعادة توجيه تلقائي. القرار البشري يُسجَّل (تعديل/تقاعد) مع سبب.
- عند تقاعد سجل يستبدله آخر، يبقى `id` القديم في السجل التدقيقي؛ لا تُعاد توجيهات مخترعة.

## 8. حواجز السلامة

- ملف فارغ أو JSON فاسد أو CSV غير مغلق ⇒ خروج بخطأ، **بلا أي تغيير** في `records.json` ولا لقطة intake (يغطيه الاختبار 13).
- الاستيراد العملاق يُقطَع عند الخطأ بدل الكتابة الجزئية: لا يُحفظ إلا ما اجتاز الفحص.
- بعد كل استيراد: `validate.js` و`report.js`، ثم مراجعة أكاديمية وحقوقية منفصلتين.

## 9. مثال اصطناعي كامل

`rows.json`:

```json
[
  { "id": "demo-term-001", "content": { "text": "بيان العنوان", "aliases": ["Title Statement"] }, "domain": "cataloging" },
  { "id": "demo-term-002", "content": { "text": "منطقة البيانات", "aliases": [] }, "domain": "cataloging" },
  { "content": { "text": "صف بلا معرّف" } }
]
```

```bash
node tools/content-studio/import.js --file rows.json --type term --source demo-src-standard --actor "سارة" --role author --commit
# الصفوف: 3 · مقبول: 2 · مرفوض: 1 · متخطّى: 0
# ✗ صف 3: بلا معرّف ثابت
```

بعدها كل سجل في `review` بلا حقوق: يظهر في طابور «بانتظار المراجعة الأكاديمية» ولا يدخل أي تصدير.
