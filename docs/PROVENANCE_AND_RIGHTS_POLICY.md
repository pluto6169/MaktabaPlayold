# سياسة الإسناد والحقوق — MaktabaPlay

## 1. قراران مستقلان

| السؤال | الحقل | معناه |
|---|---|---|
| هل المحتوى صحيح أكاديميًا؟ | `contentStatus` | مراجعة بشرية للدقة والمطابقة للمعيار |
| هل يجوز إعادة نشره؟ | `rightsStatus` | حالة الحقوق في النص/البيانات نفسها |
| هل يجوز استخدامه في اللعبة؟ | `usagePolicy` | قرار تشغيلي لكل سجل/حزمة |

أمثلة على الخلط المرفوض:
- «المصدر مفتوح على الإنترنت ⇒ الحقوق محلولة» — غير صحيح.
- «البيانات اصطناعية ⇒ كل ما فيها صحيح» — غير صحيح.
- «السجل معتمد أكاديميًا ⇒ يجوز نشره» — غير صحيح.

## 2. حالات المحتوى

| الحالة | الاستخدام |
|---|---|
| `candidate` | مرشح خام، لا يُحسب |
| `draft` | صياغة قيد العمل |
| `review` | مكتمل الصياغة، بانتظار قرار بشري |
| `approved` | مراجَع ومقرَّر — **يتطلب** مراجعًا وتاريخًا حقيقيًا |
| `demo-approved` | محتوى تدريبي/اصطناعي صالح للعب، **ليس مرجعًا علميًا** |
| `rejected` / `retired` | لا يُستخدم |

> لا يوجد اليوم سجل `approved` واحد في المشروع: كل المتاح `demo-approved` أو `review`. المدقق يرفض أي `approved` بمراجع أو تاريخ وهمي.

## 3. حالات الحقوق

`unknown` · `original` · `licensed` · `public_domain` · `restricted` · `permission_required` · `synthetic_public_domain`

- `unknown` و`restricted` و`permission_required` = **محجوبة عن التشغيل العام** حتى الحسم.
- `original` = صياغة أصلية لهذا المشروع. تشمل التعريفات المصاغة بالاستناد إلى ODLIS مع إسناد نصي (`attributionText`)؛ لا تُنسخ نصوص المصدر.
- أي اقتباس حرفي (`definitionType: "quotation"`) يشترط `attributionText` + حقوقًا تسمح به (`licensed` أو `public_domain`)؛ المدقق يرفض غير ذلك.

## 4. سياسة الاستخدام

| القيمة | المعنى |
|---|---|
| `public_runtime` | يجوز تحميله في لعبة عامة |
| `private_review` | أدوات مراجعة محلية فقط |
| `local_only` | تطوير محلي |
| `blocked` | لا يُحمَّل إطلاقًا |

الشرط النهائي: `isPublicEligible = (contentStatus ∈ {approved, demo-approved}) ∧ usagePolicy = public_runtime ∧ rightsStatus ∉ {unknown, restricted, permission_required}`.

## 5. الإسناد (Provenance)

كل مرجع دليل يحمل ما هو معروف فقط:

| الحقل | القاعدة |
|---|---|
| `sourceId` | إلزامي، موجود في `data/sources.json` |
| `title` | من المصدر أو المرجع، لا من الذاكرة |
| `authorOrOrganization` | إن وُجد في `sources.json` |
| `editionOrVersion` / `publicationDate` | تُترك فارغة إن كانت غير معروفة |
| `locator.section` / `field` / `chapter` / `page` | **لا تُختلق**؛ غير المعروف يبقى `null` مع `locatorKnown: false` |
| `accessedAt` | تاريخ الوصول للمصادر الإلكترونية |
| `language` | لغة المصدر |
| `rightsStatus` / `attributionText` | قرار الحقوق ونص الإسناد المطلوب |

السجلات التي تُقرّر معلومة خارجية (`fact`, `definition`, `rule`, `example`) وتُتاح للعب **يجب** أن تحمل مرجع دليل — يتأكد منه `tools/check-provenance.js`.
بيانات المنهج الأصلية (المهارات، الأهداف، التسميات المفضّلة) تعلن تأليفها ولا يُختلق لها مصدر خارجي.

## 6. الأرشيف الخاص

- المسار `data/private-classification/` متجاهل في Git وغير منشور (`manifest.json` → `deployed: false`).
- `enablePrivateDDC` يبقى `false` افتراضيًا.
- **لا تُشتق منه حزم معرفة عامة**، ولا تُنسخ منه سجلات/علاقات/تعريفات.
- `tools/validate-knowledge.js` يفشل إذا أشار أي ملف سجلات عام إلى الأرشيف.

## 7. ما لا يُدّعى

- لا تُدّعى مرجعية علمية لبيانات fixtures الاصطناعية.
- لا تُدّعى علاقة ديوي موثّقة من تداخل الأرقام.
- لا يُدّعى اعتماد بشري لم يحدث.
- لا تُدّعى حقوق محلولة لمصدر لم تُراجع شروطه.

## 8. أدوات الفحص

```bash
node tools/validate-knowledge.js   # بنية + بوابات + خصوصية
node tools/check-provenance.js     # إسناد + حقوق لكل سجل معرفي
node tools/report-knowledge.js     # أعداد وتغطية وفجوات
```
