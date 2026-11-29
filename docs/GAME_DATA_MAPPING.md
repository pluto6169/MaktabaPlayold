# خريطة بيانات الألعاب — MaktabaPlay

حالة كل لعبة بعد مرحلة الأساس والمحرك. **مهم:** العمود «وقت التشغيل» يبيّن هل ما زالت اللعبة تعتمد على مصفوفة ثابتة أم لا.

| # | اللعبة | مصدر المحتوى وقت التشغيل | التوليد | التصحيح | تسجيل النتيجة | الحالة |
|---|---|---|---|---|---|---|
| 1 | السلم والتصنيف (`ladder-classification.html`) | `MPChallenge` + قوالب التصنيف | 24 سؤالًا عند الجلسة، موزعة على 3 صعوبات | `MPChallenge.validate` ثم مقارنة نص الخيار | `ML.progress` + `MPProgress` + `MPProgressEngine` | ✅ ديناميكي |
| 2 | سباق التصنيف (`games/classification-race/`) | `MPGameAdapters.race` | 18 تحديًا عند الجلسة | `curBook.cat` المستخرجة من التحدي | `MPProgress` + `MPProgressEngine` | ✅ ديناميكي |
| 3 | رتّب الرف (`shelf-sorter.html`) | `MPGameAdapters.sorter` | مجموعات ترتيب من قالب `ddc-order` | مقارنة تسلسل ديوي | `MPProgress` + `MPProgressEngine` | ✅ ديناميكي (وضع أرقام التصنيف) |
| 4 | التدريب السريع (`minigames.html`) | `MPGameAdapters.minigames` | 8 أزواج من قالب `ddc-match` | مطابقة موضوع ↔ رقم | `MPProgress` | ✅ ديناميكي (الذاكرة) |
| 5 | سلسلة الفهرس (`silsilat_alfahras_tree.html`) | `MPGameAdapters.tree` | دفعة جديدة كل جولة؛ **العمق يتبع المستوى**: مبتدئ مستويان، متوسط/متقدم ثلاثة | سلسلة أب ← ابن | `MPProgress` + `MPProgressEngine` | ✅ ديناميكي |
| 6 | هانج مان المخطوط (`games/hangman/`) | قائمة كلمات ثابتة | — | تطبيع عربي للمقارنة | `MPStorage` → `MPProgress` | ⏳ ثابت |
| 7 | محقق MARC21 (`book-detective.html`) | `CASES` ثابتة | — | تحقق قواعد MARC | `MPQuestions` + `MPProgress` | ⏳ ثابت |
| 8 | موجّه المستفيدين (`traffic-controller.html`) | `PATRON_TYPES` ثابتة | — | rubric يدوي | `MPProgress` | ⏳ ثابت |
| 9 | مهندس المكتبة (`games/library-tycoon/`) | محاكاة محلية (أحداث + موارد) | جزئيًا إجرائي | مقاييس أداء لا دقة أسئلة | `MPProgress` (performance) | ⏳ محاكاة لا بنك |

## دليل الكود للعبتين الموصولتين

- **السلم:** `assets/ladder-questions.js` لم يبقَ فيه سوى `LADDER_CATS`؛ `LADDER_BANK` أُزيل. الحقن في `ladder-classification.html` عبر `hydrateQuestions()`، و`pickQ` يرفض المصفوفة الفارغة صراحة.
- **السباق:** كتلة `BDB` حُذفت من `games/classification-race/game.js` (1,586 حرفًا)، و`nextBook()` يقرأ `RACE_DECK` الذي يملؤه المحوّل.
- **رتّب الرف:** `CALL_SETS` الثابتة (6 مجموعات بأرقام استدعاء مؤلف مُختلقة) حُذفت (1,248 حرفًا) واستُبدلت بمولّد `ensureCallSets()` من `ddc-order`؛ أرقام الاستدعاء الآن أرقام تصنيف حقيقية فقط.
- **التدريب السريع:** `PAIRS` الثابتة (10 مصطلحات) استُبدلت بـ`ensurePairs()` من `ddc-match`؛ `pairsData` تُبنى عند كل جولة.
- **الشجرة:** `CHALLENGES` الثابتة (10 سلاسل يدوية) استُبدلت بـ`refreshChallenges()` من `ddc-navigate-child`؛ السلسلة تُبنى صعودًا بأب مثبت (025 ← 025.4 ← 025.431). **العمق يتبع المستوى**: مبتدئ يطلب 2، ومتوسط/متقدم يطلب 3؛ إن غابت العلاقة المطلوبة يُستخدم المتاح دون تلفيق. **كل جولة تطلب دفعة جديدة** (16 أو 24 تحديًا) ولا تعيد استخدام الدفعة السابقة.

## ما يحدث عند غياب بيانات مؤهلة

- المحرك يرفع `NO_CANDIDATES` / `NO_TEMPLATES`؛ لا يُخترع محتوى.
- السلم يعرض رسالة «لا توجد بيانات تصنيف مؤهلة للتوليد بعد» ولا يحرّك اللاعب.
- السباق يعرض «تعذّر تحميل بيانات التصنيف».
- لا يوجد رجوع صامت إلى بنك قديم.

## السجلات المؤهلة

لا يُولَّد إلا من سجل حالته `approved` أو `demo-approved`:

| المصدر | السجلات | المؤهلة |
|---|---|---|
| `data/fixtures/` (عام) | 63 | 63 |
| `data/private-classification/` (محلي) | 28,814 | 0 حتى المراجعة |
