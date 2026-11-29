# تشغيل بيانات التصنيف الخاصة محليًا

البيانات ليست منشورة ولا مسموح برفعها قبل حسم الحقوق.

## 1. التحضير (مرة واحدة)

1. ضع `MAKTABAPLAY_CLASSIFICATION_DATA_v0.1.0.zip` في جذر المشروع (مُستبعد بـ`*.zip`).
2. فك الضغط إلى `data/private-classification/` بحيث تصبح البنية:

```
data/private-classification/
  manifest.json
  source-provenance.json
  README.md
  01-core/classification-core.json
  02-rules/classification-rules-candidates.json
  03-examples/classification-examples-candidates.json
  04-learning/classification-learning-data.json
  04-learning/classification-question-bank.json
```

3. تأكد أن Git يتجاهلها:

```bash
git check-ignore -v data/private-classification/01-core/classification-core.json
```

## 2. التفعيل المحلي

التحميل يقرأ `window.MPDataConfig` قبل تحميل `data-loader.js`. أضف في صفحة الاختبار المحلية فقط (لا تُرفع):

```html
<script>
  window.MPDataConfig = { enablePrivateDDC: true, debug: true };
</script>
```

أو من وحدة التحكم قبل تحميل الصفحة عبر تعديل مؤقت لا يُحفظ في Git.

## 3. ماذا يحدث؟

- `MPData.source` تصبح `private`، و`rightsStatus` للتحديات تصبح `unverified_requires_review`.
- **التوليد سيظل صفرًا** لأن كل سجلات الأرشيف `review_status: "unreviewed"`.
- لاختبار التوليد محليًا يمكن تمرير `allowStatuses: ['unreviewed']` في `MPChallenge.generate` — تجربة داخلية فقط، لا تُشحن.

## 4. قواعد مطلقة

- لا ترفع الملفات أو أي مشتق منها إلى GitHub أو GitHub Pages.
- لا تضعها في commit أو PR أو artifact عام.
- لا تُغيّر `rights_status` إلى `approved` دون إثبات.
- عند إضافة ملفات مشتقة (فهارس، عينات)، ضعها داخل نفس المسار المُستبعد فقط.

## 5. التحقق

```bash
node tools/test-dynamic-content.js
```

يطبع عدد سجلات الأرشيف، مجموعات الأكواد المكررة، وعدد السجلات المؤهلة (يجب أن يكون 0 قبل المراجعة).
