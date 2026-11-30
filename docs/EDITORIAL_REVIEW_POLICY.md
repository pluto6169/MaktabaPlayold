# سياسة المراجعة التحريرية والأكاديمية — MaktabaPlay

> القرار التحريري ليس تعديلًا صامتًا: كل اعتماد أو رفض أو طلب تعديل يُسجَّل في `data/studio/audit.jsonl` مع هوية المراجع وزمن القرار وبصمة النسخة. لا يوجد نظام اعتماد ثانٍ.

## 1. البوابتان مستقلتان

| البوابة | تجيب على | تُغيّر |
|---|---|---|
| أكاديمية | هل النص صحيح ومطابق للمعيار ومدعوم بدليل؟ | `contentStatus`, `review` |
| حقوق | هل يُسمح باستخدامه بهذه الصورة؟ | `rightsStatus`, `usagePolicy` |

لا يجعل أي قرار منفرد السجل مؤهلًا للعب. الأهلية = الحالتان + سياسة الاستخدام معًا (`MPContentPolicy.isPublicEligible`).

## 2. قرارات البوابة الأكاديمية

| القرار | الأثر | ملاحظة |
|---|---|---|
| `approve` | `contentStatus: approved`, `review` يملؤه المراجع | يتطلب اجتياز متطلبات ما قبل القرار |
| `request_changes` | `contentStatus: draft` | يُبقي السجل في طابور العمل |
| `reject` | `contentStatus: rejected` | قرار صريح مؤرشف |
| `retire` (دور `publisher`) | `contentStatus: retired` | للسجلات التي حلّ محلّها بديل؛ لا حذف |

`--note` إلزامي في كل القرارات: القرار بلا تبرير يُرفض.

## 3. متطلبات ما قبل الاعتماد الأكاديمي

يفحصها `lib/gates.js` قبل تسجيل القرار، ويرفض القرار إن فشل أي منها:

| الرمز | المعنى |
|---|---|
| `MISSING_EVIDENCE` | `fact`/`definition`/`rule`/`example` بلا `evidenceRefs[*].sourceId` |
| `EVIDENCE_INVALID` | مرجع دليل بلا `sourceId` |
| `UNKNOWN_SOURCE` | `sourceId` غير موجود في سجل المصادر |
| `UNKNOWN_CONCEPT` / `UNKNOWN_SKILL` | إحالة إلى مفهوم/مهارة غير موجودة |
| `RELATION_ENDPOINT` | علاقة بطرف مفقود أو غير موجود |
| `RELATION_METHOD` | علاقة `inferred` بلا `inferenceMethod` |
| `RELATION_EVIDENCE` | علاقة `documented` بلا دليل |
| `DEFINITION_TYPE` / `QUOTATION_ATTRIBUTION` | نوع تعريف غير صالح / اقتباس بلا إسناد |
| `TYPE_INVALID` / `STATUS_INVALID` / `RIGHTS_INVALID` / `USAGE_INVALID` | قيم خارج المخطط |
| `OCR_UNVERIFIED` | نص من OCR لم يُصحّح بشريًا |
| `PRIVATE_DATASET` | السجل مشتق من الأرشيف الخاص |

بوابات الأهلية (`NOT_ACADEMICALLY_APPROVED`, `RIGHTS_BLOCKED`, `USAGE_NOT_PUBLIC`) لا تمنع تسجيل القرار — بل تبقى سببًا للحجب بعد القرار.

## 4. استقلال المراجع

`data/studio/config.json`:

```json
{ "policy": { "requireIndependentAcademicReview": true, "requireIndependentRightsReview": true, "allowSelfReview": false } }
```

- إذا كان `actor` هو `_studio.author` في البوابة الأكاديمية، والاستقلال مطلوب:
  - يُسجَّل القرار بنوع `self_review_blocked` مع `deferred: true` و`selfReview: true`،
  - لا تُرفع الحالة إلى `approved` (`review` أو `draft`)،
  - يبقى السجل محجوبًا بـ`SELF_REVIEW`.
- `--allow-self-review` أو `policy.allowSelfReview: true` يتيح القرار، لكنه **يبقى موسومًا** `_studio.selfReview` فيظهر في التقرير.
- **حدّ مصرّح به:** الأداة محلية ولا تستطيع إثبات هوية الشخص. الاستقلال سياسة عمل تُطبَّق بإرجاع السجل إلى حالة غير منشورة، لا بمنع الوصول. كسر السياسة ممكن تقنيًا بتسمية مستخدم آخر؛ يُوثَّق ذلك في السجل التدقيقي ولا يُدّعى أمان متعدد المستخدمين.

## 5. الإصدارات وإبطال الاعتماد

| الحالة قبل التعديل | بعد التعديل |
|---|---|
| `approved` | `version + 1`، `contentStatus: draft`، `review` يُصفَّر، `_studio.approvalInvalidatedAt` يُسجَّل |
| `review` / `draft` / `candidate` | `version + 1` مع بقاء الحالة |
| `demo-approved` | `version + 1` والحالة تبقى `demo-approved` (قرار مقصود: بيانات عرض اصطناعية لا مراجع بشري لها؛ لا تُسقَط إلى `draft` كي لا تنكسر الألعاب) |
| `rejected` / `retired` | يُنصح بإنشاء سجل جديد بدل تعديل المرفوض |

قبل كل تعديل تُؤرشف النسخة السابقة في `data/studio/versions/<id>/vN.json` مع بصمتها (`sha256` على السجل بدون `_studio`, `review`, `updatedAt`).

## 6. الاعتماد مرتبط بالنسخة

`contentStatus: approved` يتطلب قرارًا أكاديميًا مسجّلًا **بصمته مطابقة لبصمة السجل الحالية**:

| الرمز | المعنى |
|---|---|
| `APPROVAL_UNAUDITED` | لا قرار أكاديمي مسجّل |
| `APPROVAL_STALE` | القرار لبصمة قديمة — عُدّل النص بعد الاعتماد |
| `APPROVAL_DENIED` | آخر قرار ليس `approve` |
| `RIGHTS_UNAUDITED` | `approved` بلا أي قرار حقوق مسجّل |

`demo-approved` مُستثنى من شرط القرار المسجّل لأنه محتوى اصطناعي موسوم، لكنه يبقى خاضعًا لكل بوابات الحقوق والاستخدام والخصوصية.

## 7. السجل التدقيقي

كل سطر في `audit.jsonl`:

```json
{
  "at": "2026-11-30T09:14:22.000Z",
  "id": "aud-m9x1k2-a7f3c",
  "action": "review",
  "gate": "academic",
  "decision": "approve",
  "note": "مطابق لوصف الحقل 245، والدليل في القسم 2",
  "recordId": "demo-fact-001",
  "recordType": "fact",
  "actor": "مراجع تجريبي",
  "role": "academic",
  "recordVersion": 1,
  "recordHash": "sha256:...",
  "previousHash": "sha256:...",
  "from": { "contentStatus": "draft", "rightsStatus": "unknown", "usagePolicy": "private_review" },
  "to": { "contentStatus": "approved", "rightsStatus": "unknown", "usagePolicy": "private_review" },
  "evidenceReviewed": ["demo-src-tafshit#الفصل 2"]
}
```

- `latestDecisions(recordId)` يقرأ آخر قرار لكل بوابة من هذا الملف؛ لا جدول حالات منفصل.
- لا يُحذف سطر تدقيقي. التصحيح يتم بقرار جديد.
- السجل محلي ومستبعد من Git؛ يُنسخ احتياطيًا مع مساحة العمل.

## 8. الطوابير

`report.js` والواجهة يعرضان:

- ناقصة الحقول (`missingFields` حسب النوع)،
- فشل بنيوي،
- بانتظار المراجعة الأكاديمية،
- بانتظار مراجعة الحقوق،
- معتمدة لكن غير مؤهلة (اعتماد بلا حقوق/استخدام/خصوصية)،
- جاهزة للتصدير،
- مرفوضة/متقاعدة.

كل صف محجوب يعرض رمز السبب ونصّه. لا اكتفاء بشارة `review`.

## 9. قواعد تحريرية

1. لا تُختلق أرقام صفحات أو أقسام؛ إن لم يُتحقق: `locator: null` مع `locatorKnown: false`.
2. نص العرض لا يُعاد كتابته آليًا؛ التطبيع للبحث/كشف التكرار فقط (`docs/IMPORT_AND_NORMALIZATION.md`).
3. لا اعتماد دفعة واحدة بالسكربتات: كل سجل يحتاج قرارًا مُبرَّرًا.
4. لا يُنشر سجل بمراجعة ذاتية، ولا سجل `demo-approved` موسوم كأنه معيار مهني.
5. تغيير الحدود الأكاديمية (ما يُقبل كدليل) يحتاج تعديل هذا الملف أولًا ثم الكود.
