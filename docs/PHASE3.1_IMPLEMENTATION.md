# تقرير تنفيذ Phase 3.1 — التصحيح والقياس

تاريخ التنفيذ: 2026-11-28
النطاق: استكمال ما بدأ في `docs/PHASE3.1_AUDIT_REPORT.md` — تصحيح قياس النتائج في الألعاب، وسدّ الفجوات التي تركتها المراجعة الأولى.

---

## 1. ما كان منفّذًا بالفعل (وتحققنا من صحته)

| العمل | الحالة | ملاحظة التحقق |
|---|---|---|
| `docs/PHASE3.1_AUDIT_REPORT.md` | صحيح | يطابق الكود الفعلي في الألعاب التسع. |
| `data/concepts.json` | صحيح | 72 مفهومًا بمعرّفات مستقرة، مستخدمة فعلًا في `book-detective.html`. |
| `data/sources.json` + `docs/QUESTION_CONTENT_POLICY.md` + `docs/GAME_QUALITY_STANDARD.md` | صحيح | سياسة المصادر ودورة حياة السؤال موثقة ومرتبطة بأدوات الفحص. |
| `tools/question-studio/` | صحيح مع ثغرة | كان ينهار عند غياب مجلد `data/question-bank/`. أُصلح أدناه. |
| `assets/js/question-engine.js` (`MPQuestions`) | صحيح | اختيار تكيّفي، منع تكرار، تتبع تعرّض، إحصاءات عنصر. |
| تصحيحات `book-detective.html` العلمية (b7, b8, b9, p7, e8, b4) | **صحيحة** | راجعناها يدويًا: `655 #7 … $2 lcgft` مقابل `#0`، و`264 #1` للمؤشر الثاني للنشر، وLDR/06، ورقم ديوي في 082 لا 050. |
| عدادات محقق MARC21 (`attempts`, `wrong`, `timeouts`, `firstTryCorrect`, `conceptMap`) | صحيح | تُسجَّل عبر `MPGame.results` بعقد موحد، و`reveal()` يستبدل الحقل الموسوم `bad` فقط. |
| عدادات `shelf-sorter.html` (`correctCount` / `totalCount`) | صحيح | دقة حقيقية من محاولات الترتيب، لا من عدد الكتب المعروضة. |
| عقد النتائج في `game-shell.js` + `game-progress.js` | صحيح | `resultType`, `attempts`, `wrong`, `timeouts`, `firstTryCorrect`, `hintsUsed`, `conceptResults`, ومنع تكرار `sessionId`. |
| `shared/js/end-screen.js` | صحيح | مستخدم في هانج مان فقط. |

---

## 2. ما استكملناه في هذه المرحلة

### 2.1 عدادات حقيقية بدل القيم المشتقة

| اللعبة | كان | صار |
|---|---|---|
| **سباق التصنيف** `games/classification-race/game.js` | `correct = wave - 1`, `total = wave - 1 + (3 - lives)` | `attempts`, `correctCount`, `wrongCount`, `timeoutsCount` تُزاد عند كل محاولة، ومنع `endGame` مرتين (`ended`)، ومنع تكرار الكتاب قبل استنفاد الـ24، و`conceptResults` على `ddc-main-classes`. |
| **الفهرس الشجري** `silsilat_alfahras_tree.html` | `correct = wave - (lives<=0)`, `total = wave` | عدادات لكل تحدٍّ + `TREE_CONCEPT = bt-nt-rt` + حارس `ended`. |
| **موجّه المستفيدين** `traffic-controller.html` | `correct = routedCount`, `total = routedCount`, والدقة من النقاط | `correctRoutes`, `wrongRoutes`, `abandonedCount` (المستفيد الذي انصرف بلا خدمة)، دقة = صحيح ÷ (صحيح+خطأ+منصرف)، `conceptResults` حسب نوع الحاجة، وحارس `ended`. |
| **السلم والتصنيف** `ladder-classification.html` | `correct = turns - snakesCount`, `total = turns` | `qAsked`, `qCorrect`, `qWrong`, `qTimeout` تُزاد في `onAnswer` فقط، ومنع تكرار السؤال قبل استنفاد بنك المستوى، و`conceptResults` لكل مجال (`ddc`, `marc21`, `std-isbn`, `indexing`, `manuscript`, `circulation`). |
| **التدريب السريع — الذاكرة** `minigames.html` | `correct = total = PAIRS.length` (100% دائمًا) | `correct = memMatches`, `attempts = memMoves` (عدد المقارنات)، تسجيل خطأ كل مقارنة فاشلة في مراجعة الأخطاء، و`conceptResults` من `termId`. |
| **التدريب السريع — وصّل المفاهيم** | `total = 15` ثابت وعدّاد يُصفَّر كل مستوى | `matchAttempts`, `matchCorrect`, `matchWrong`, `matchTimeouts` عبر المستويات الثلاثة، و`total = MATCH_TOTAL_ITEMS` المحسوب من البنك، و`conceptResults` عبر `TERM_OF`. |
| **هانج مان** `games/hangman/game.js` | جولة كلمة واحدة = 100% | **جلسة من 3 مصطلحات**: تُجمع الأخطاء والتلميحات والنقاط في `session`، وتُسجَّل نتيجة واحدة عند نهاية الجلسة (المحاولات = 3، الصحيح = عدد المصطلحات المحلولة)، مع انتقال تلقائي بين المصطلحات. |
| **مهندس المكتبة** `games/library-tycoon/game.js` | شاشة الفوز لا تسجّل، ولوحة متصدرين وهمية `MOCK_LB`، واستدعاء `/api/leaderboard` الميت | `recordSimulation()` يسجّل مرة واحدة (`simRecorded`) بنوع `performance` مع مؤشرات (استدامة مالية، رضا، جودة، مجموعات، أشهر، مخدومون، أزمات)، وحُذفت `MOCK_LB` ولوحة المتصدرين واستُبدلت بلوحة **مؤشرات أداء محلية**، وحُذف استدعاء `getLeaderboard` نهائيًا من اللعبة. |

### 2.2 إصلاحات محتوى هانج مان
- «فيبيد» → «رؤوس الموضوعات» (المصطلح السابق غير مستخدم في العربية المكتبية)، مع تحديث خريطة `getTermDetails`.
- «نظام قرأة الحاسوب» → «نظام قراءة الحاسوب» (في التلميحات وفي صفحة المحتوى).
- «الوصف الببليوغرافي المتدول» → «المتداول».
- تلميح الكولوفون: «الفطرة النهائية» → «الخاتمة أو التذييل».
- «الإعارة» تُربط بـ `circulation` بدل `ill` (الإعارة بين المكتبات).

### 2.3 إصلاحات بنية
- `assets/js/game-shell.js`: الرسم التعريفي صار اختياريًا (`cfg.art` فقط) فلا تُطلب ملفات `assets/images/games/*/cover.svg` غير الموجودة (كانت 404 على كل صفحة لعبة).
- `tools/question-studio/validators/validate.js` و`generate.js`: تعامُل آمن مع غياب `data/question-bank/` بدل الانهيار.
- `assets/js/game-progress.js`: يُحفظ حقل `performance` في سجل النشاط لنتائج المحاكاة.

---

## 3. الاختبارات المنفَّذة

| الاختبار | النتيجة |
|---|---|
| `node --check` على كل ملفات JS المعدَّلة | ✅ 0 أخطاء |
| فحص السكربتات المضمَّنة في `ladder`, `tree`, `minigames`, `traffic` | ✅ 0 أخطاء |
| `node tools/check-links.js` | ✅ 18 صفحة، 0 مشكلة |
| `node tools/question-studio/validators/validate.js` | ✅ رسالة واضحة بدل الانهيار |
| سباق التصنيف: إجابتان صحيحة + خطأ ثم `endGame` | ✅ سُجّلت الجولة: `attempts=2, correct=2, wrong=1`, بطاقة النتائج تعرض المحاولات والأخطاء و«من أول محاولة»، XP = 11 |
| «ذاكرة الفهرسة»: مطابقة 10 أزواج كاملة | ✅ `attempts=10, correct=10`, بطاقة النتائج + XP = 50، ومؤشرات المفاهيم سُجّلت |
| موجّه المستفيدين: 3 صحيحة + خطأ + منصرفان | ✅ `attempts=6, correct=3, wrong=1, timeouts=2` → دقة 50% |
| السلم: رمية + إجابة صحيحة | ✅ `qAsked=1, qCorrect=1` والمفهوم `ddc` سُجّل |
| تحميل صفحات: الدرج، الشجرة، التدريب السريع، الموجّه، المهندس | ✅ لا أخطاء Console بعد إصلاح الغلاف واستدعاء الـAPI |
| استعادة بيانات التقدم بعد الاختبار | ✅ أُعيدت إلى 62 XP مع ألعاب المستخدم الأصلية (detective, hangman, traffic) بلا سجلات تجريبية |

**لم يُختبر:** لعب يدوي كامل على جهاز لمس حقيقي، ولا مرور كامل لكل مستوى في كل لعبة، ولا شاشة فوز مهندس المكتبة (تحتاج ساعات لعب فعلية). أرقام XP والدقة التي تظهر في البطاقات تحققت على المسارات المذكورة أعلاه فقط.

---

## 4. ما تبقّى من المرحلة (لم يُنفَّذ)

1. **`data/question-bank/*.json`**: البنوك ما زالت مضمّنة داخل الصفحات. كل عنصر يحمل `id` و`status` و`conceptId` (محقق MARC21)، أما بقية الألعاب فتربط `conceptId` على مستوى المجموعة/المجال لا على مستوى كل سؤال. استخراج البنوك إلى JSON خطوة لاحقة محفوظة في سياسة الأسئلة.
2. **`docs/TYCOON_SPLIT.md`**: خطة فقط؛ ملف `games/library-tycoon/game.js` ما زال ملفًا واحدًا (~1,820 سطرًا). التقسيم عملية مستقلة عالية المخاطر ولم تُنفَّذ.
3. **الهوية البصرية (المرحلة D)**: لا توجد أغلفة أو مشاهد أصلية للألعاب؛ الغلاف صار اختياريًا بدل طلب ملفات مفقودة.
4. **`conceptId` لكل سؤال** في السلم/السباق/الشجرة/التدريب السريع: حالياً على مستوى المجموعة أو البطاقة.
5. **اختبار جهاز لمس حقيقي** وتجربة كل مستوى في كل لعبة قبل اعتماد النشر.
