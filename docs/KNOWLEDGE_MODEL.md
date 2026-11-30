# نموذج المعرفة الموحّد — MaktabaPlay

> الغاية: جسر واحد بين المحتوى التعليمي، مولّدات التحديات، وحالة المتعلم. كل تحدٍّ يجب أن يستطيع الإجابة: **ما المفهوم؟ ما الدليل؟ ما موضع الدليل؟ ما حالة الاعتماد؟ ما حالة الحقوق؟**

---

## 1. الأنواع (recordType)

| النوع | ماذا يمثّل | ملفه |
|---|---|---|
| `concept` | الفكرة أو المهارة المجرّدة | `data/concepts.json` |
| `term` | التسمية المفضّلة + المرادفات + اللغة | `data/knowledge/terms.json` |
| `definition` | تعريف موثّق أو أصلي، مرتبط بمفهوم | `data/knowledge/definitions.json` |
| `fact` | عبارة قابلة للتحقق تدعم مهمة تعليمية | `data/knowledge/facts.json` |
| `rule` | تعليمة شرطية بنطاق وشروط واستثناءات | `data/knowledge/rules.json` |
| `example` | توضيح مراجَع لقاعدة/مفهوم | `data/knowledge/examples.json` |
| `relation` | علاقة صريحة بين كيانين (تصنيف/مفهوم) | `data/knowledge/relations.json` |
| `objective` | نتيجة تعلم قابلة للقياس + مستوى بلوم | `data/knowledge/objectives.json` |
| `skill` | كفاءة يستخدمها نموذج المتعلم عبر الألعاب | `data/knowledge/skills.json` |
| `scenario` | موقف متعدد الخطوات + قرارات + معيار تقييم | مدعوم في المدقق، **لا بيانات بعد** |
| `classification` | سجل تصنيف من حزمة fixtures | `data/fixtures/core.json` |

## 2. الشكل الأساسي المشترك

```json
{
  "id": "fact-marc-245-title",
  "recordType": "fact",
  "version": 1,
  "language": "ar",
  "domain": "cataloging",
  "conceptIds": ["marc21", "field-tag"],
  "skillIds": ["skill-cataloging"],
  "content": { "text": "...", "aliases": [] },
  "evidenceRefs": [],
  "contentStatus": "demo-approved",
  "rightsStatus": "original",
  "usagePolicy": "public_runtime",
  "review": { "reviewer": null, "reviewedAt": null, "decisionNote": null },
  "createdAt": null,
  "updatedAt": null
}
```

قواعد:
- **معرّف ثابت وفريد** داخل كل الحزم؛ لا يُشتق من رقم تصنيف (الأرقام المتكررة تُحفظ كسجلات متعددة).
- **`review` لا يُملأ بقيم وهمية.** أي سجل `approved` بلا مراجع/تاريخ حقيقي يرفضه المدقق.
- `createdAt` / `updatedAt` تُترك `null` إن لم تُسجَّل فعليًا؛ لا طوابع زمنية مُختلقة.

## 3. الوحدات

| الملف | المسؤولية |
|---|---|
| `assets/js/content/content-policy.js` | الحالات المسموحة، أهلية التشغيل، كشف العناصر الناقصة |
| `assets/js/content/content-index.js` | فهارس بالمعرّف/المفهوم/المهارة/المجال/الحالة + فحص أطراف العلاقات |
| `assets/js/content/content-validator.js` | فحص بنيوي + أكاديمي + حقوقي (يعمل في المتصفح وNode) |
| `assets/js/content/content-registry.js` | `MPContent`: تحميل كسول، ذاكرة، دمج طلبات |

## 4. واجهة MPContent

```js
MPContent.loadPackage(name)                  // skills|objectives|terms|definitions|facts|rules|examples|relations|classification
MPContent.getConcept(id)
MPContent.getTerm(idOrConceptId)
MPContent.getDefinitions(conceptId, {eligibleOnly})
MPContent.getFacts({conceptId, skillId, domain, gameId, eligibleOnly})
MPContent.getRules(query) / getExamples(query) / getObjectives(query) / getSkills(query)
MPContent.getRelations(entityId, {relationType, relationStatus})
MPContent.getEvidence(evidenceRefs)
MPContent.getEligibleRecords({recordType, domain, skillId, gameId})
MPContent.getEligibleClassificationRecords()
MPContent.ensureClassificationIndex()
MPContent.getIndex() / getDiagnostics() / isEligible(record)
```

سلوك مضمون:
- تحميل كسول لمرة واحدة لكل ملف، ودمج الطلبات المتوازية (`inflight`).
- **لا يختلق محتوى**: استعلام بلا نتيجة يعيد `[]`، والحزمة غير المعروفة ترفع `UNKNOWN_PACKAGE`.
- كل استعلام يقبل `eligibleOnly: false` للمراجعة الداخلية فقط؛ الافتراضي مؤهل للعب.

## 5. الأدلة (Evidence)

```json
{
  "sourceId": "loc-marc-245",
  "title": "MARC 21 Bibliographic — Field 245",
  "locator": { "section": "Field 245 — Title Statement", "field": "245" },
  "locatorKnown": true,
  "accessedAt": "2026-11-30",
  "language": "en",
  "rightsStatus": "original",
  "attributionText": "MARC 21 Bibliographic — Library of Congress"
}
```

- `sourceId` يجب أن يوجد في `data/sources.json`.
- **`locator` لا يُختلق**: إن لم يُتحقق من الصفحة/القسم يُترك `null` مع `locatorKnown: false` صراحةً. لا أرقام صفحات مُقدّرة.
- `MPContent.getEvidence()` يعيد المصدر المُحلّ مع حقوله المتاحة فقط، و`resolved: false` عند الفشل.

## 6. العلاقات

```json
{
  "fromId": "ddc:020", "toId": "ddc:020.1",
  "relationType": "narrower",
  "relationStatus": "inferred",
  "inferenceMethod": "digit-prefix",
  "confidence": 0.75,
  "evidenceRefs": [],
  "note": "علاقة نمط رقمي مستنتجة... وليست علاقة ديوي موثّقة"
}
```

- `documented` تلزمها `evidenceRefs`.
- `inferred` يلزمها `inferenceMethod`، ولا تُعرض كحقيقة في شرح تعليمي.
- المستهلك يستخدم `MPContent.getRelations(id, {relationStatus:'documented'})` حين يريد علاقة موثوقة فقط.

## 7. البوابات الثلاث

| البعد | القيم | الشرط للعب العام |
|---|---|---|
| `contentStatus` | candidate, draft, review, approved, rejected, retired, demo-approved | `approved` أو `demo-approved` |
| `rightsStatus` | unknown, original, licensed, public_domain, restricted, permission_required, synthetic_public_domain | ليس `unknown`/`restricted`/`permission_required` |
| `usagePolicy` | public_runtime, private_review, local_only, blocked | `public_runtime` |

الاعتماد الأكاديمي لا يمنح الحقوق، والحقوق لا تمنح الاعتماد. التفصيل في `docs/PROVENANCE_AND_RIGHTS_POLICY.md`.

## 8. الأرقام الحالية

| الحزمة | السجلات | مؤهلة للعب |
|---|---|---|
| skills | 9 | 9 |
| objectives | 12 | 12 |
| terms | 72 | 72 |
| definitions | 64 | 0 (حالة `review`) |
| facts | 8 | 8 |
| rules | 3 | 0 (`candidate` + `private_review`) |
| examples | 2 | 0 (`candidate` + `private_review`) |
| relations | 39 | 39 (كلها مستنتجة ومعلّمة) |
| concepts | 72 | 72 |
| classification (fixtures) | 69 | 69 |

## 9. الفجوات المعلنة

- **لا سجل `approved`**: لا مراجع بشري مسجَّل بعد، فكل متاح للعب `demo-approved`.
- **لا تعريفات في اللعب**: 64 تعريفًا مصاغًا أصلًا بانتظار مراجعة بشرية.
- **لا علاقات ديوي موثّقة**: الأرشيف المصدر غير مصرّح بنشره، والعلاقات المتاحة كلها من تداخل الأرقام.
- **لا `scenario`**: الموجّه والمهندس يبنيان وقت التشغيل بلا عقد سيناريو معرفي بعد.

## 10. طبقة الاستوديو — لا مخطط ثانٍ

المرحلة 2 تضيف **طبقة عمل** حول السجل نفسه، لا نوعًا جديدًا ولا حقل حالة جديدًا:

| الطبقة | المكان | تُصدَّر؟ |
|---|---|---|
| نسخة العمل القابلة للتحرير | `data/studio/records.json` | لا |
| أرشيف النسخ قبل كل تعديل | `data/studio/versions/<id>/vN.json` | لا |
| السجل التدقيقي (القرارات) | `data/studio/audit.jsonl` | لا |
| لقطات الاستيراد الخام | `data/studio/intake/` | لا |
| حزم التشغيل | `data/knowledge/*.json`, `data/concepts.json`, `data/fixtures/` | هي المخرجات |

### 10.1 الحقل `_studio` (محلي فقط)

```json
"_studio": {
  "author": "سارة",
  "createdAt": "2026-11-30T08:00:00.000Z",
  "lastEditor": "سارة",
  "lastEditedAt": "2026-11-30T09:00:00.000Z",
  "importedFrom": null,
  "importRow": null,
  "intakeFile": null,
  "intakeSha256": null,
  "ocr": false,
  "ocrVerified": false,
  "selfReview": false,
  "academicReviewer": "د. خالد",
  "rightsReviewer": "لمى",
  "approvalInvalidatedAt": null,
  "dataset": "private"
}
```

- `_studio` **يُزال عند التصدير** (`exporter.runtimeRecord`) ولا يصل إلى أي حزمة تشغيل.
- لا يُحتسب في بصمة السجل (`recordHash` يتجاهل `_studio`, `review`, `updatedAt`).
- `dataset: "private"` وسوم حجب: السجل لا يُصدَّر حتى لو حمل حالة اعتماد.
- `selfReview: true` سبب حجب (`SELF_REVIEW`).
- `ocr: true` مع `ocrVerified: false` سبب حجب (`OCR_UNVERIFIED`).

### 10.2 الحالة تُقرأ من السجل والسجل التدقيقي

- `contentStatus` و`rightsStatus` و`usagePolicy` تبقى الحقول الوحيدة للأهلية.
- `approved` يُقبل فقط إذا كان آخر قرار أكاديمي في `audit.jsonl` لبصمة النسخة الحالية؛ وإلا `APPROVAL_UNAUDITED` / `APPROVAL_STALE` / `APPROVAL_DENIED`.
- `demo-approved` لا يشترط قرارًا مسجّلًا (محتوى اصطناعي موسوم)، لكنه يخضع لكل بوابات الحقوق والاستخدام والخصوصية.

### 10.3 المعرّفات والإصدارات

- `id` ثابت لا يتغيّر بالتعديل؛ `version` يتزايد مع كل حفظ.
- تعديل `approved` ⇒ `version + 1` و`contentStatus: draft` وإبطال `review`.
- `rejected`/`retired` لا تُحذف؛ تبقى للسجل التدقيقي وللمراجع.

مثال اصطناعي كامل في `docs/CONTENT_STUDIO_GUIDE.md` القسم 10.
