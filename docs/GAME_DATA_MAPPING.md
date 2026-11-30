# خريطة بيانات الألعاب — MaktabaPlay

حالة كل لعبة بعد مرحلة الأساس والمحرك. **مهم:** العمود «وقت التشغيل» يبيّن هل ما زالت اللعبة تعتمد على مصفوفة ثابتة أم لا.

| # | اللعبة | مصدر المحتوى وقت التشغيل | التوليد | التصحيح | تسجيل النتيجة | الحالة |
|---|---|---|---|---|---|---|
| 1 | السلم والتصنيف (`ladder-classification.html`) | `MPChallenge` + قوالب التصنيف | 24 سؤالًا عند الجلسة، موزعة على 3 صعوبات | `MPChallenge.validate` ثم مقارنة نص الخيار | `ML.progress` + `MPProgress` + `MPProgressEngine` | ✅ ديناميكي |
| 2 | سباق التصنيف (`games/classification-race/`) | `MPGameAdapters.race` | 18 تحديًا عند الجلسة | `curBook.cat` المستخرجة من التحدي | `MPProgress` + `MPProgressEngine` | ✅ ديناميكي |
| 3 | رتّب الرف (`shelf-sorter.html`) | `MPGameAdapters.sorter` | مجموعات ترتيب من قالب `ddc-order` | مقارنة تسلسل ديوي | `MPProgress` + `MPProgressEngine` | ✅ ديناميكي (وضع أرقام التصنيف) |
| 4 | التدريب السريع (`minigames.html`) | `MPGameAdapters.minigames` | 8 أزواج من قالب `ddc-match` | مطابقة موضوع ↔ رقم | `MPProgress` | ✅ ديناميكي (الذاكرة) |
| 5 | سلسلة الفهرس (`silsilat_alfahras_tree.html`) | `MPGameAdapters.tree` | دفعة جديدة كل جولة؛ **العمق يتبع المستوى**: مبتدئ مستويان، متوسط/متقدم ثلاثة | سلسلة أب ← ابن | `MPProgress` + `MPProgressEngine` | ✅ ديناميكي |
| 6 | هانج مان المخطوط (`games/hangman/`) | `MPTerms` من بنك المصطلحات الموثّق (`data/library-terms.js`) | 30 مصطلحًا عند التشغيل، كل مصطلح بتعريفه ومصدره | تطبيع عربي (`MPTerms.sameWord`) | `MPStorage` → `MPProgress` | ✅ ديناميكي |
| 7 | محقق MARC21 (`book-detective.html`) | `MPMarc` — تسجيلة اصطناعية + خطأ واحد | 6 حالات (2 لكل مستوى) من 6 قواعد MARC | `MPMarc.validateCase` قبل التسليم + `accept` | `MPQuestions` + `MPProgress` | ✅ ديناميكي |
| 8 | موجّه المستفيدين (`traffic-controller.html`) | `MPPatrons` — تركيب أبعاد (حاجة/وضوح/مصدر/لغة/خبرة) | 14 سيناريو عند التشغيل + `rubric` | قسم الخدمة من `need` لا من صياغة الطلب | `MPProgress` | ✅ ديناميكي |
| 9 | مهندس المكتبة (`games/library-tycoon/`) | محاكاة محلية (أحداث + موارد + ميزانية) | مولّد حتمي `MPTycoon` ببذرة `?seed=` | مقاييس أداء لا دقة أسئلة | `MPProgress` (performance) | ✅ محاكاة (لا بنك) |

## دليل الكود للعبتين الموصولتين

- **السلم:** `assets/ladder-questions.js` لم يبقَ فيه سوى `LADDER_CATS`؛ `LADDER_BANK` أُزيل. الحقن في `ladder-classification.html` عبر `hydrateQuestions()`، و`pickQ` يرفض المصفوفة الفارغة صراحة.
- **السباق:** كتلة `BDB` حُذفت من `games/classification-race/game.js` (1,586 حرفًا)، و`nextBook()` يقرأ `RACE_DECK` الذي يملؤه المحوّل.
- **رتّب الرف:** `CALL_SETS` الثابتة (6 مجموعات بأرقام استدعاء مؤلف مُختلقة) حُذفت (1,248 حرفًا) واستُبدلت بمولّد `ensureCallSets()` من `ddc-order`؛ أرقام الاستدعاء الآن أرقام تصنيف حقيقية فقط.
- **التدريب السريع:** `PAIRS` الثابتة (10 مصطلحات) استُبدلت بـ`ensurePairs()` من `ddc-match`؛ `pairsData` تُبنى عند كل جولة.
- **الشجرة:** `CHALLENGES` الثابتة (10 سلاسل يدوية) استُبدلت بـ`refreshChallenges()` من `ddc-navigate-child`؛ السلسلة تُبنى صعودًا بأب مثبت (025 ← 025.4 ← 025.431). **العمق يتبع المستوى**: مبتدئ يطلب 2، ومتوسط/متقدم يطلب 3؛ إن غابت العلاقة المطلوبة يُستخدم المتاح دون تلفيق. **كل جولة تطلب دفعة جديدة** (16 أو 24 تحديًا) ولا تعيد استخدام الدفعة السابقة.

## مولّدات الألعاب الأربع الأخيرة

- **هانج مان:** `hydrateTerms()` في `game.js` تملأ `data.questions` من `MPTerms.buildRound()` وقت التشغيل (لا قائمة كلمات في اللعبة). كل عنصر يجب أن يحمل `def` موثّقًا، وإلا يُستبعد. التلميحات = التعريف ثم المثال ثم المجال والمصدر، ولا تُشتق من اسم المصطلح. `getTermDetails` يقرأ `conceptId` أولًا لعرض التعريف بعد الجولة.
- **محقق MARC21:** `MPMarc.generateSet()` تبني تسجيلة ببليوغرافية اصطناعية (عنوان/مؤلف/ناشر/سنة/موضوع) ثم تُطبّق خطأً واحدًا من: `subfield-responsibility`, `indicator-100`, `264-missing`, `264-order`, `245-repeat`, `260-obsolete`. كل حالة تُرفض عند البناء إن لم يثبت مدققها الخطأ ويقبل الإصلاح. الحالة مؤهلة للعب (`status: 'approved'`) ومعلنة اصطناعية (`synthetic: true`, `contentStatus: 'demo-approved'`).
- **موجّه المستفيدين:** `MPPatrons.buildPool()` تركّب السيناريو من `need` + `clarity` + `sourceType` + `language` + `experience`، وتضع `rubric` يحدد القسم الصحيح وشرط الاستيضاح. الصياغة تُركَّب من قوالب لكل حاجة، والطلب الغامض يُعلن غامضًا في `label`.
- **مهندس المكتبة:** `Math.random` أُزيل من `game.js` واستُبدل بمولّد `mulberry32` ببذرة من `?seed=` (أو بذرة جلسة). الأحداث والميزانية والزيارات تُسحب من هذا المولّد؛ نفس البذرة ونفس توقيت القرارات يعطيان نفس التطور، واللعبة تبقى زمن-حقيقية فلا تُدّعى حتمية مطلقة عبر فروق إطارات مختلفة.

## ما يحدث عند غياب بيانات مؤهلة

- المحرك يرفع `NO_CANDIDATES` / `NO_TEMPLATES`؛ لا يُخترع محتوى.
- السلم يعرض رسالة «لا توجد بيانات تصنيف مؤهلة للتوليد بعد» ولا يحرّك اللاعب.
- السباق يعرض «تعذّر تحميل بيانات التصنيف».
- لا يوجد رجوع صامت إلى بنك قديم.

## السجلات المؤهلة

لا يُولَّد إلا من سجل حالته `approved` أو `demo-approved`:

| المصدر | السجلات | المؤهلة |
|---|---|---|
| `data/fixtures/` (عام) | 69 | 69 |
| `data/private-classification/` (محلي) | 28,814 | 0 حتى المراجعة |

## طبقة المعرفة والتكيّف (المرحلة 1)

الألعاب الخمس الديناميكية لا تتحدث إلى بيانات fixtures مباشرة بعد الآن: تمرّ عبر `MPContent` (أهلية أكاديمية + حقوق + سياسة استخدام) و`MPAdaptive` (ترتيب المرشحين من حالة المتعلم).

| اللعبة | ما تغيّر فعليًا |
|---|---|
| السلم | `MPGameAdapters.ladder` ← `MPAdaptive.generate`؛ الحصص الثلاث (6/6/6) محفوظة، والترتيب داخل كل درجة يتأثر بالضعف والاستحقاق |
| السباق | `MPAdaptive.generate` + بقاء شرط «الفئة الرئيسية فقط» |
| رتّب الرف | `MPAdaptive.generate`؛ الترتيب الديوي ما زال محسوبًا بـ`compareDdc` |
| التدريب السريع | `MPAdaptive.generate({mode:'match'})`؛ لا تُستخدم تسمية موضوع كتعريف |
| الشجرة | `MPAdaptive.generate` + `MPContent.getRelations`؛ كل عنصر يحمل `relationStatus` و`provisional` |

- **`provisional`**: صحيح لكل علاقة مستنتجة من بادئة الرقم (39 علاقة اليوم). لا توجد علاقة ديوي موثّقة في البيانات العامة، فكل عناصر الشجرة اليوم تعليمية تحمل هذا الوسم.
- **عقد التحدي** يحمل الآن `learningObjectiveIds`، `bloomLevel`، `skillIds`، `evidenceRefs`، `usagePolicy` (إصدار المولّد `1.1.0`).
- **هانج مان / المحقق / الموجّه / المهندس**: لم تُعدّل في هذه المرحلة (بقيت كما هي)، ومحتواها ما زال مولّدات وقت تشغيل لا بنوكًا ثابتة.
- **ما لم يُتحقق منه بعد**: إكمال جولة كاملة آليًا في كل لعبة من التسع (تحققنا من بدء اللعب وظهور التحدي الأول في التسع، ومن تسجيل محاولة في السلم).

---

## المرحلة 3 — تحديث التوليد (2026)

| اللعبة | مصدر التحدي الفعلي | لم يعد مصدرًا |
|---|---|---|
| سلّم التصنيف | قوالب `ddc-*` من `challenge-templates` + `MPAdaptive` | `ladder-questions.js` كبنك أساسي |
| سباق التصنيف | `classification-adapters.race` (قوالب) | بطاقات مكتوبة |
| ترتيب الرف | `classification-adapters.sorter` + `MPNotation` | `parseFloat` كحكم وحيد |
| التدريب السريع | `matching-generator` (تعريف/مثال/مقابل) | `allConcepts` الثابتة |
| الشجرة | `classification-adapters.tree` (علاقات موثّقة/مستنتجة) | مسارات مكتوبة |
| هانج مان | `term-generator` من بنك المصطلحات | مصفوفة كلمات داخل `game.js` |
| محقق MARC | `marc-generator` ببذرة جلسة | بنك `CASES` |
| موجّه المستفيدين | `patron-generator` ببذرة جلسة | `PATRON_TYPES` المكتوبة |
| مهندس المكتبة | `tycoon-engine` للأزمات + أحداث يومية بـPRNG مبذور | `CRISES` المكتوبة داخل اللعبة |

- بذرة الجلسة: `?seed=` في رابط كل لعبة؛ غيابها يعني بذرة جديدة.
- `data/library-terms.js` هو مصدر المصطلحات في التدريب السريع وهانج مان، وكل مصطلح يحمل `src` (ODLIS/MARC/RDA/DDC/LCSH).
- تعريفات `data/knowledge/definitions.json` بحالة `review` ولا تُستخدم في اللعب العام.
- معرّفات المفاهيم تبقى كما هي؛ كل تحدي جديد يحمل `conceptId` حيث ينطبق (`matching-generator`, `patron-generator`, `challenge-engine`).

تفاصيل العقد والعائلات في `docs/GAME_GENERATION_ARCHITECTURE.md` و`docs/GAME_GENERATOR_CATALOG.md`.
