# مسار تصريح الحقوق — MaktabaPlay

> الصحة العلمية شيء، والإذن القانوني شيء آخر. هذا الملف يحدد كيف يُقرَّر الإذن، ومن يقرر، وما الذي يُستبعد من التصدير العام، وكيف يُثبت القرار.

## 1. البعدان

| الحقل | الغرض | القيم |
|---|---|---|
| `rightsStatus` | ما هو وضع حقوق السجل/المصدر | `unknown`, `original`, `licensed`, `public_domain`, `restricted`, `permission_required`, `synthetic_public_domain` |
| `usagePolicy` | أين يُسمح بتشغيله | `public_runtime`, `private_review`, `local_only`, `blocked` |

النشر العام يتطلب: `rightsStatus` ∈ {`original`, `licensed`, `public_domain`, `synthetic_public_domain`} **و** `usagePolicy = public_runtime` **و** اعتمادًا أكاديميًا. أي قيمة أخرى تحجب.

## 2. من يقرر

- دور `rights` وحده يسجّل قرار الحقوق؛ دور `academic` لا يستطيع رفع `usagePolicy`.
- `--note` إلزامي ويُحفظ؛ يُذكر فيه مرجع الترخيص/الإذن (رقم، رابط، بريد، تاريخ).
- لا تُخترع تراخيص: إن لم يوجد مستند ⇒ `unknown` أو `permission_required`، لا `licensed`.

## 3. القرارات

| القرار | الأثر |
|---|---|
| `approve` + `--rights <value>` | `rightsStatus` = القيمة، `usagePolicy = public_runtime` |
| `approve_private` | يبقى/يصبح `private_review` — للاستخدام الداخلي والتعليمي غير المنشور |
| `deny` | `usagePolicy = blocked` — لا تصدير ولا عرض |
| `need_info` | لا تغيير حالة؛ يُسجّل نقص المعلومات المطلوبة |

`--rights` في قرار `approve` محدود إلى القيم الأربع العامة؛ تمرير `restricted` أو `unknown` يُرفض.

## 4. سجل المصادر

`data/sources.json` هو السجل الوحيد (يُدار بـ`tools/content-studio/sources.js`). لكل مصدر:

```json
{
  "id": "demo-src-tafshit",
  "title": "مذكرة تفكيك نماذج اصطناعية",
  "author": "فريق تجريبي",
  "publisher": "",
  "edition": "",
  "date": "",
  "url": "",
  "type": "manual",
  "language": "ar",
  "access": "local_copy",
  "rights": "synthetic_public_domain",
  "licenseRef": "",
  "citation": "",
  "attributionText": "فريق تجريبي — بيانات اصطناعية",
  "reviewStatus": "cleared",
  "locations": [{ "label": "الفصل 2", "type": "chapter" }],
  "accessedAt": null
}
```

- `access`: `open`, `subscription`, `print_only`, `local_copy`, `unknown`.
- `reviewStatus`: `unreviewed`, `pending`, `cleared`, `denied`, `needs_permission`.
- `sources.js --validate` يعلن الفجوات (بلا اختلاق): حقل ببليوغرافي فارغ، `url` ناقص لمصدر `open`، `accessedAt` مفقود، `licenseRef` غائب لترخيص غير `original`، أو `locations` فارغة.
- **وجود رابط عام لا يثبت حق إعادة الاستخدام.** `access: open` يصف الوصول لا الترخيص.

## 5. الأرشيف الخاص (DDC)

- `data/private-classification/` مستبعد من Git ومن بناء Pages ومن كل تصدير.
- أي سجل يحمل أثرًا للأرشيف الخاص (`private-classification` في بياناته، أو `_studio.dataset: "private"`) يُحجب بـ`PRIVATE_DATASET` حتى لو حمل `demo-approved` و`public_runtime`.
- المشتقات (علاقات مبنية على أرقام، جداول، شروح مقتبسة) تبقى خاصة حتى يُوثَّق إذن كتابي؛ عندها فقط يُحدَّث `rightsStatus` و`usagePolicy` بقرار حقوقي صريح.
- `manifest.json` يعلن `privateArchive.deployed: false`؛ البناء لا ينسخ هذا المجلد.

## 6. خصوصية بيانات المشاريع

| المحتوى | النشر |
|---|---|
| سجلات `original` / `licensed` / `public_domain` | مسموح مع الإسناد |
| `synthetic_public_domain` (fixtures اصطناعية) | مسموح **مع وسم أنها ليست معيارًا مهنيًا** |
| `private_review` / `local_only` | ممنوع في أي حزمة عامة |
| `blocked` / `restricted` / `permission_required` / `unknown` | ممنوع |
| أي شيء من الأرشيف الخاص | ممنوع بلا إذن موثّق |

لا تُنسخ جداول أو بنوك أسئلة أو مدخلات قواميس كاملة من مصادر محمية، ولا تُقدَّم البيانات الاصطناعية كأنها DDC 23 أو MARC 21 الرسمي.

## 7. تقرير ما قبل التصدير

```bash
node tools/content-studio/provenance.js
node tools/content-studio/provenance.js --package knowledge --json
node tools/content-studio/build.js --dry-run        # يعرض المشمول/المستبعد وسبب كل استبعاد
```

يُدرج التقرير:

- سجلات بلا دليل، ومراجع تشير إلى مصادر غير معروفة، ومراجع بلا `locator` معلن،
- سجلات بحقوق غير محسومة،
- المستبعد من الحزمة المطلوبة مع رمز السبب (`RIGHTS_BLOCKED`, `USAGE_NOT_PUBLIC`, `PRIVATE_DATASET`, …)،
- ملخص الحقوق في `manifest.build.rights` و`build-report.json`.

## 8. التصدير والنشر

- `build.js` يكتب الحزمة إلى `--output`؛ الكتابة فوق `data/knowledge` تتطلب `--publish` صراحةً.
- `--publish` **نشر محلي** (كتابة ملفات في المستودع)، وليس رفعًا إلى GitHub Pages. لا تدفع أو تنشر تلقائيًا.
- بعد أي `--publish` راجع `git diff data/knowledge/` قبل الالتزام، وتأكد أن `build-report.json` لا يضم سجلات مستبعدة.

## 9. سيناريوهات وحالات حدّية

| الحالة | القرار الصحيح |
|---|---|
| مصدر عام بلا ترخيص صريح | `permission_required` أو `unknown`؛ لا نشر |
| ترخيص يمنع الاستخدام التجاري والموقع مجاني | يُراجع نص الترخيص؛ لا يُفترض السماح |
| اقتباس قصير من مصدر محمي | `licensed` فقط إن وُجد إذن؛ وإلا اقتباس أصلي `original` بصياغة جديدة |
| بيانات اصطناعية كتبها الفريق | `synthetic_public_domain` مع وسم اصطناعي |
| سجل بمراجعة ذاتية | يُسجَّل القرار لكن يبقى غير منشور (`SELF_REVIEW`) |
| جدول من الأرشيف الخاص | `private_review`؛ لا تصدير حتى إذن موثّق |

## 10. ما لا تفعله الأداة

- لا تسحب مواقع paywalled أو محمية، ولا تتجاوز اشتراكات.
- لا تملأ حقول ترخيص تلقائيًا.
- لا تحوّل `public` إلى `licensed`.
- لا تنشر شيئًا من تلقاء نفسها.
