# Question Studio — أداة إنشاء وفحص الأسئلة المحلية (دون API)

أداة Node.js محلية تدعم دورة حياة السؤال في MaktabaPlay:

1. **التحقق من المخطط والاعتماد (`validators/validate.js`):**
   - فحص وجود الحقول الإلزامية (`id`, `version`, `status`, `language`, `game`, `domain`, `conceptId`, `learningObjective`, `bloomLevel`, `difficulty`, `type`, `stem`, `correctAnswer`, `explanation`, `source`, `rights`, `reviewer`, `reviewedAt`, `duplicateKey`).
   - التأكد من أن `conceptId` موجود في `data/concepts.json` وأن `source.sourceId` موجود في `data/sources.json`.
   - فحص صلاحية الخيارات (`options`) والمشتتات (`distractorRationale`) في أسئلة الاختيار من متعدد.

2. **كشف التكرار الحرفي والقريب (`duplicate-check/dedup.js`):**
   - Exact ID check.
   - Exact normalized text hash (تطبيع للمقارنة فقط: إزالة التشكيل والتطويل وعلامات الترقيم وتوحيد الألف/الياء/التاء المربوطة).
   - Near-duplicate detection عبر تشابه جاكارد (Jaccard n-gram) وCosine similarity (TF-IDF) مع استعراض الحالات المتقاربة للمراجعة البشرية.

3. **مولّد المسودات القائم على المعرفة والقوالب (`generate.js`):**
   - يولّد مسودات (`status: "draft"`) من حقائق معتمدة وقوالب بلوم متعددة (`remember`, `understand`, `apply`, `analyze`) ومشتتات أخطاء شائعة، ثم يمرّرها على كشف التكرار ولا ينشرها تلقائيًا.

## التشغيل

```bash
node tools/question-studio/validators/validate.js
node tools/question-studio/duplicate-check/dedup.js
node tools/question-studio/generate.js --dry-run
```
