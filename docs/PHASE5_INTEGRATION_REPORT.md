# Phase 5 — تقرير تكامل الألعاب التسع

آخر تحديث: بعد إغلاق Phase 5 على الفرع `fix/visual-restoration-generators`.
هذا التقرير يصف الحالة الحالية للكود، لا تاريخًا سابقًا. أرقام «مطلوب → مولَّد» من تشغيل فعلي لمحوّلات الألعاب واختبارات `tools/`.

## جدول التكامل

| # | اللعبة | مصدر المحتوى الفعلي | عبر policy/registry؟ | مطلوب → مولَّد | إجابة/تفسير/مصدر | concept/skill/objective | الحدث المسجَّل | wrong / timeout / abandon / insufficient | تكرار XP |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Ladder Classification (`ladder-classification.html`) | `MPGameAdapters.ladder` → `MPChallenge.generate('ladder')` فوق الفهرس المؤهل (`classify`/`navigate`) | نعم (`eligibleIndex`) | 24 → 24 (8 لكل صعوبة) | نعم: `answerKey` + تفسير المولّد + `evidenceRefs`؛ وسم حالة المحتوى يظهر في التغذية الراجعة | `conceptIds` على تحديات التصنيف/التنقّل، `skillIds` من قالب المهارة، `objectiveIds` من القالب | `MPProgressEngine.recordAttempt` لكل إجابة + `MPGame.results` عند النهاية | خطأ يُسجَّل ويُنقص التقدّم؛ `timeout` عدّاد مستقل؛ **مغادرة الصفحة لا تُسجّل `abandoned`**؛ نقص المحتوى = `ALL_REJECTED`/`NO_CANDIDATES` برسالة، لا بنك بديل | حارس `winRecorded` (جديد) يمنع كتابة النتيجة مرتين |
| 2 | Classification Race (`games/classification-race/game.js`) | `MPGameAdapters.race` → `generate('race')` | نعم | 5 → 5 لكل دفعة (مستمر حتى نهاية الجولة) | نعم: `answerKey` + `explainRoute` + مصدر الكتاب | `RACE_CONCEPT` + `conceptIds`/`objectiveIds` في حدث المحاولة | `recordAttempt` لكل كتاب + `MPGame.results` | خطأ = فقدان حياة + تسجيل؛ `timeout` عدّاد مستقل؛ مغادرة الصفحة لا تُسجَّل؛ نقص = رسالة عدم كفاية | `if (ended) return` موجود مسبقًا |
| 3 | Shelf Sorter (`shelf-sorter.html`) | `MPGameAdapters.sorter` → `generate('sorter')` | نعم | 10 → 10 لكل جولة | نعم: `answerKey` + `sourceRefs` | `conceptIds` من التحدي، مهارة `skill-shelving` | `recordAttempt` لكل كتاب + `MPGame.results` | خطأ يُسجَّل؛ `timeout` في وضع المؤقّت؛ لا حدث abandon؛ نقص = حالة صريحة | حارس `resultRecorded` (جديد) |
| 4 | Quick Training / Matching (`minigames.html`, `match-concepts.html`) | `MPMatch` + `MPGameAdapters.minigames` فوق حزم التشغيل المؤهلة (`terms`)، والتعريفات غير المؤهلة تُستبعد فينمط `label` مع `modeNote` | نعم (`getPlayableBundle`) | 8 أزواج → 8؛ لوحة المطابقة حسب حجم الحزمة | نعم: الزوج نفسه إجابة، والتفسير من `modeNote`/`why` | `conceptId` لكل زوج (مصطلح) | `recordAttempt` لكل مطابقة + `MPGame.results` | خطأ يُسجَّل؛ ذاكرة الفهرسة لا `timeout`؛ لا abandon؛ نقص = `MPMatch.status()` صريح | `memEnded` (جديد) + `matchEnded` الموجود |
| 5 | Index Tree (`silsilat_alfahras_tree.html`) | `MPGameAdapters.tree` → `generate('tree')` (تحديات `navigate`) فوق الفهرس المؤهل، عمق 2 افتراضيًا | نعم | 8 سلاسل → 8 (كلها عمق 2، وعمق 3 عند الطلب) | نعم: الرقم الصحيح + تلميح علاقة الأب + `evidenceRefs` | `conceptIds` للمفهوم الأب/الابن، مهارة الشجرة | `recordAttempt` لكل عنصر + `MPGame.results` | خطأ يُسجَّل؛ `timeout` غير مستخدم؛ لا abandon؛ نقص = سلسلة مستبعدة صراحة | `if (ended) return` موجود مسبقًا |
| 6 | Manuscript Hangman (`games/hangman/index.html`) | `MPTerms.prepare()` من `MPContent.getPlayableBundle()` (المصطلحات وحقائق مؤهلة) | نعم | 3 كلمات لكل جولة | نعم: الكلمة + تلميح مؤهل + مصدر السجل | `conceptIds` لكل كلمة + `skill-foundations` (قياس على مستوى المجموعة) | `recordRoundAttempt` لكل كلمة (لا الكلمة الأخيرة فقط) | خطأ = محاولة خاطئة مسجّلة؛ لا `timeout`؛ لا abandon؛ نقص = رسالة كفاية | `resultRecorded` موجود مسبقًا |
| 7 | Book Detective (`book-detective.html`) | بنك حالات مكتوب داخل اللعبة (`CASES`) + خريطة مفاهيم؛ **استثناء معماري موثّق**: ليست سجلات معرفة | لا (استثناء) | 6 قضايا لكل مستوى → 6 | نعم: إجابة القضية + تفسير + سجل مرجعي | `conceptMap` لكل قضية، مهارة التحقيق | `recordAttempt` لكل قضية + `MPGame.results` | خطأ يُسجَّل؛ `timeout` من مؤقّت القضية؛ لا abandon؛ نقص = قائمة أقصر بلا رسالة صريحة (ثغرة معروفة) | حارس `state.ended` (جديد) |
| 8 | Traffic Controller (`traffic-controller.html`) | مولّد مستفيدين وقت التشغيل (`patron-generator`) + `NEED_CONCEPT` | نعم للمفاهيم المستخدمة في الحدث | مستفيد واحد في كل مرة (توليد مستمر) | نعم: نوع الحاجة → المكتب الصحيح | `conceptIds` من `NEED_CONCEPT` | `recordAttempt` لكل مستفيد + `MPGame.results` | خطأ يُسجَّل؛ **مغادرة المستفيد تُسجّل `abandoned` لا `timeout`** (أُصلح)؛ لا نقص محتوى | `if (ended) return` موجود مسبقًا |
| 9 | Library Tycoon (`games/library-tycoon/game.js`) | `tycoon-engine` سيناريوهات وقت التشغيل (5 خيارات) | لا (محاكاة، استثناء معماري موثّق) | سيناريو واحد لكل قرار (توليد مستمر) | لا إجابة/تفسير معرفي: القرار أداء إداري | لا `conceptIds` (مقصود) | `MPProgress.recordResult` بـ`resultType: 'performance'` فقط | لا wrong/timeout بالمفهوم التعليمي؛ لا abandon؛ لا نقص | نتيجة واحدة لكل جولة |

## مسارات الجولة

- بدء → عرض تحدٍّ → إجابة → تغذية راجعة → تسجيل → نهاية: مغطاة في الاختبارات الآلية لجميع المحوّلات، ومُختبرة في المتصفح فعليًا للسلم وهانج مان والمطابقة فقط.
- إيقاف/استئناف: `MPProgress` يعيد الجولة التالية حسب التقدّم المحفوظ؛ **لا** حفظ لجولة نصف مكتملة داخل الصفحة. لم يُختبر سلوك المتصفح لكل لعبة.
- إعادة اللعب: حُرّاس النتيجة الجديدة تمنع كتابة نتيجة/XP مرتين عند استدعاء الإنهاء مرتين.

## الاستثناءات المعمارية

1. **Book Detective**: القضايا مكتوبة يدويًا داخل اللعبة (ليست سجلات معرفة)، وتُربط بالمفاهيم عبر `conceptMap`. لا تُرقّى ولا تُنشر عبر السجل.
2. **Library Tycoon**: محاكاة أداء، لا تقيس دقة أسئلة ولا تُنشئ محاولات مفهوم.
3. **Traffic Controller**: أنواع الحاجات ومفاهيمها خريطة داخل اللعبة، لكن كل محاولة تُسجَّل بمفهوم موجود في السجل.

## مستوى التحقق

| اللعبة | تحقق آلي | جولة كاملة في المتصفح |
|---|---|---|
| Ladder | نعم | نعم (سؤال واحد مُجاب) |
| Race | نعم | لا |
| Shelf Sorter | نعم | لا |
| Matching / Minigames | نعم | نعم (محاولة مطابقة واحدة) |
| Index Tree | نعم | لا |
| Hangman | نعم | نعم (جولة 3 كلمات) |
| Detective | نعم (عقد/توليد) | لا |
| Traffic | نعم (حدث/عقد) | لا |
| Tycoon | نعم (فصل الأداء) | لا |
