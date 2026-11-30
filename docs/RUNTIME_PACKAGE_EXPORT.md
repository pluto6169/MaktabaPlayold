# تصدير حزم التشغيل — MaktabaPlay

> التصدير يخرج **حزم تشغيل مؤهلة** فقط، لا قاعدة الاستوديو. يقرأها `MPContent` كما يقرأ حزم المرحلة 1، بلا واجهة استوديو ولا ملاحظات مراجعين.

## 1. الأمر

```bash
node tools/content-studio/build.js --dry-run
node tools/content-studio/build.js --package knowledge --output data/studio/exports/knowledge
node tools/content-studio/build.js --package classification --output data/studio/exports/classification
node tools/content-studio/build.js --package knowledge --output data/knowledge --publish   # كتابة فوق الحزم الحية
node tools/content-studio/build.js --package knowledge --output /tmp/out --timestamp 2026-11-30T10:00:00Z
```

| الخيار | الأثر |
|---|---|
| `--package <name>` | اسم حزمة من `data/studio/config.json` (افتراضي `knowledge`) |
| `--output <dir>` | مجلد الكتابة (مطلوب بلا `--dry-run`) |
| `--dry-run` | خطة كاملة بلا كتابة أي ملف |
| `--publish` | يسمح بالكتابة فوق `data/knowledge` (نشر محلي فقط) |
| `--timestamp <ISO أو ثواني>` | بصمة زمنية ثابتة للحتمية |
| `--json` | طباعة التقرير الكامل |

**حارس:** الكتابة إلى `data/knowledge` بلا `--publish` تُرفض، والكتابة فوق قاعدة الاستوديو تُرفض دائمًا.

## 2. الحزم

| الحزمة | المصدر | المخرجات |
|---|---|---|
| `knowledge` | سجلات الأنواع التشغيلية | `terms.json`, `definitions.json`, `facts.json`, `rules.json`, `examples.json`, `objectives.json`, `skills.json`, `relations.json`, `sources.json`, `manifest.json` |
| `facts` | الحقائق + العلاقات + المصطلحات | نفس البنية للحزم المشمولة |
| `concepts` | سجلات `concept` | `concepts.json` |
| `classification` | `data/fixtures/*.json` | نسخ حرفية للملفات (بلا دمج أكواد DDC المكررة) |

## 3. خطوات البناء

1. **الاختيار:** حسب `recordTypes` في تعريف الحزمة (أو ثابت fixtures/concepts).
2. **البوابتان:** `blockersFor` لكل سجل — أكاديمي + حقوق/استخدام + خصوصية + دليل + علاقات + طابع OCR.
3. **الاعتماديات:** كل `conceptIds`/`skillIds` موجودة، كل `evidenceRefs.sourceId` في سجل المصادر، كل طرف علاقة موجود (سجلات الحزمة، أو مفهوم، أو كود `ddc:` موجود في fixtures).
4. **الحقول الإلزامية:** `missingFields` للنوع؛ أي نقص ⇒ الحزمة غير صالحة (`ok: false`).
5. **Manifest:** إصدار، مخطط، بصمة زمنية، أعداد، ملخص مصادر وحقوق.
6. **إزالة الحقول الداخلية:** `_studio` (ملاحظات، اسم المستورد، لقطة intake، وسوم مراجعة ذاتية) لا تُصدَّر.
7. **تقرير البناء:** `data/studio/reports/build-<package>-<timestamp>.json`.

## 4. Manifest

```json
{
  "schemaVersion": 1,
  "updatedAt": "2026-01-01",
  "packages": { "facts": { "file": "facts.json", "records": 8 }, "terms": { "file": "terms.json", "records": 72 } },
  "policies": { "contentStatus": ["…"], "rightsStatus": ["…"], "usagePolicy": ["…"] },
  "eligibility": { "publicRuntime": { "contentStatusAnyOf": ["approved", "demo-approved"], "usagePolicy": "public_runtime", "rightsStatusNoneOf": ["unknown", "restricted", "permission_required"] } },
  "privateArchive": { "path": "data/private-classification/", "deployed": false },
  "build": {
    "version": "2.0.0",
    "package": "knowledge",
    "builtAt": "2026-01-01T00:00:00.000Z",
    "generatedBy": "tools/content-studio/build.js",
    "source": "data/studio/records.json (working store)",
    "counts": { "selected": 209, "included": 140, "excluded": 69, "byType": { "terms": 72, "facts": 8 } },
    "rights": { "original": 96, "synthetic_public_domain": 44 },
    "statuses": { "demo-approved": 140 },
    "sources": 21
  }
}
```

- `policies`/`eligibility`/`privateArchive` تُنسخ من manifest الحزم الحية حتى لا يتفرّع تعريف الأهلية؛ `build` يوثّق هذه الحزمة.
- `sources.json` يحوي فقط المصادر المُستشهَد بها في السجلات المشمولة.

## 5. تقرير البناء

```json
{
  "ok": true,
  "package": "knowledge",
  "kind": "records",
  "builtAt": "2026-01-01T00:00:00.000Z",
  "dryRun": false,
  "counts": { "selected": 209, "included": 140, "excluded": 69 },
  "included": ["fact-marc-245-title", "…"],
  "excluded": [{ "id": "def-abstract", "reasons": ["NOT_ACADEMICALLY_APPROVED: حالة المحتوى: review …"] }],
  "files": [{ "name": "facts.json", "bytes": 10615, "records": 8 }],
  "checks": { "evidenceResolved": true, "relationsResolved": true, "noPrivateContent": true, "gatesApplied": ["contentStatus", "rightsStatus", "usagePolicy"] },
  "errors": []
}
```

كل سطر مستبعد يشرح السبب؛ لا أعداد صامتة.

## 6. الحتمية

- نفس `records.json` + نفس `config.json` + نفس `--timestamp` ⇒ ملفات متطابقة بايتًا (يغطيه الاختبار 12).
- ترتيب السجلات مفاتيح مرتّبة داخل كل حزمة، والمفاتيح داخل السجلات تُكتب كما هي (JSON بـ2 مسافات).
- مصدر البصمة الزمنية بالترتيب: `--timestamp` ← `SOURCE_DATE_EPOCH` ← أحدث `updatedAt` في المدخلات.
- `data/studio/reports/` يحمل اسمًا بالبصمة نفسها؛ إعادة البناء بنفس البصمة تكتب التقرير نفسه.

## 7. ماذا لا يخرج

| لا يخرج | السبب |
|---|---|
| `_studio` (ملاحظات، مستورد، intake، selfReview) | ملاحظات داخلية |
| سجلات `draft`/`review`/`candidate`/`rejected`/`retired` | غير معتمدة |
| حقوق `unknown`/`restricted`/`permission_required` | غير مصرّح |
| `usagePolicy` غير `public_runtime` | ممنوع تشغيليًا |
| أي سجل بـ`PRIVATE_DATASET`/`OCR_UNVERIFIED`/`SELF_REVIEW` | حجب صريح |
| `data/private-classification/` | أرشيف خاص |
| قاعدة الاستوديو (`records.json`, `audit.jsonl`) | ليست حزمة تشغيل |

## 8. التحقق بعد البناء

```bash
node tools/validate-knowledge.js          # بنية الحزم (المرحلة 1)
node tools/check-provenance.js            # إسناد وحقوق
node tools/check-links.js                 # لا كسر في الموقع
git diff --stat data/knowledge/           # عند --publish
```

`validate-knowledge.js` يعمل على `data/knowledge` الحية؛ لفحص مخرجات تجريبية استخدم `--output` مؤقتًا ثم `MP_KNOWLEDGE_DIR` للتحقق قبل النشر.

## 9. النشر

- `--publish` = كتابة ملفات في المستودع فقط. لا push ولا deploy ولا GitHub Pages.
- إن كتبت الحزم الحية، راجع الفرق وتأكد أن عدد السجلات المشمولة يطابق تقرير البناء، وأن كل المستبعد غائب.
- `_config.yml` يستبعد `tools/` و`data/studio/` و`data/private-classification/` من بناء Pages؛ لا تُضف استوديو إلى أي صفحة عامة.

## 10. مثال اصطناعي

```bash
node tools/content-studio/build.js --package knowledge --output /tmp/knowledge-demo --timestamp 2026-11-30T10:00:00Z
node -e "const m=require('/tmp/knowledge-demo/manifest.json');console.log(m.build.counts, m.build.rights)"
diff -r /tmp/knowledge-demo /tmp/knowledge-demo-2   # عند بناء ثانٍ بنفس البصمة: لا فرق
```
