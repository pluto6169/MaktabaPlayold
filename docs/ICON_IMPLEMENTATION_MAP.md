# MaktabaPlay — ICON IMPLEMENTATION MAP

مرجع نظام الأيقونات: `assets/icons/sprite.svg` (Sprite واحد، 79 رمزًا).
المساعد: `assets/js/icons.js` — يوفّر `MPIcons.svg(name, {label, className})` و`MPIcons.mount()` و`MPIcons.fromEmoji(value, className)`.

دالتان بمعنيين منفصلين:
- `fromEmoji(value)` — **Emoji فقط**. أي نص عادي (`'book'`, `'كتاب'`) يعود كما هو. تُستخدم حيث تمرّر بيانات المحتوى أو نصوص المستخدم.
- `resolve(value)` — اسم رمز (`'check'`) أو Emoji (`'✅'`)؛ وإلا يبقى النص. تُستخدم لبيانات الألعاب التي تحمل أسماء الرموز.

- كل الرموز بلا استثناء تُعرّف رسمها **داخل الرمز نفسه** في `sprite.svg`: `viewBox="0 0 24 24"`، `fill="none"`، `stroke="currentColor"`، `stroke-width="1.9"`، `stroke-linecap/linejoin="round"`. السبب: `<use href="...sprite.svg#name">` يشير إلى ملف خارجي، فقواعد CSS في الصفحة لا تصل إلي داخله، ولذلك كانت الرموز تُرسم بملء أسود افتراضي. الرموز المعبّأة (`star-filled`) وحدها تستخدم `fill="currentColor" stroke="none"` على مسارها.
- الحجم: `.mp-icon { width:1em; height:1em }` (حسب حجم الخط في السياق)، ويُضبط صراحةً في: عنوان القسم `26px`، رابط مسار التعلم `14px`، الشارة `13px`، زر اللعب `15px`. لا سقف عام (`max-width`) حتى لا تُخنق الأيقونات الكبيرة المقصودة (52px في شاشة بداية اللعبة).
- `MPIcons.svg()` يُخرج `width="1em" height="1em" viewBox="0 0 24 24"` صراحةً، فلا يعتمد على CSS وحده.
- لوحة الألوان للأيقونات: `.mp-icon--cyan` / `--purple` / `--burgundy` / `--rose` / `--yellow` من توكنز `brand-tokens.css` فقط. الأسود خلفية لا لون أيقونة.
- **التبديل المركزي:** `MPIcons.setMode('svg' | 'emoji')` يعيد تركيب كل عناصر `data-mp-icon` بالإيموجي الأصلي (map عكسي مبني من `emojiAliases`). للعودة إلى SVG: `MPIcons.setMode('svg')` من الكونسول أو من إعداد واحد في الصفحة — لا حاجة لتعديل أي صفحة.
- لا مكتبة خارجية ولا CDN؛ الأصول محلية وتعمل على GitHub Pages.
- الحمولة الديناميكية: `data-mp-icon="name"` على عنصر فارغ، ثم `MPIcons.mount()` يستبدل محتواه بـ SVG.

## 1. الرموز المتاحة

| المجموعة | الرموز |
|---|---|
| التنقل والمنصة | `home`, `back`, `next`, `menu`, `close`, `play`, `pause`, `settings`, `help`, `info` |
| الصوت | `music`, `volume`, `volume-muted` |
| علوم المعلومات | `book`, `open-book`, `catalog-record`, `classification`, `shelf`, `tree`, `search`, `reference-desk`, `circulation`, `digital-library`, `manuscript`, `thesaurus`, `archive`, `collection` |
| إدارة المكتبة | `library-building`, `staff`, `visitor`, `budget`, `analytics`, `satisfaction`, `quality`, `calendar`, `map`, `acquisition` |
| التقدم والمكافآت | `xp`, `level`, `badge`, `streak`, `star`, `heart`, `timer`, `lock`, `trophy`, `dice` |
| الحالات | `success`, `error`, `warning`, `check`, `alert`, `loading` |
| اتصال | `mail`, `phone`, `pin`, `logout` |
| تقييم ومشاعر | `star-filled`, `star-outline`, `smile`, `frown`, `angry`, `satisfaction` |
| لعب وحركة | `fire`, `ladder`, `flag`, `gamepad`, `dice`, `crown`, `trophy` |
| أدوات | `bulb`, `hourglass`, `shield`, `gift`, `trash`, `edit`, `download`, `save`, `coin`, `target`, `point`, `bell` |

## 2. مواضع الاستخدام

### الصفحة الرئيسية — `index.html`
- شريط التنقّل: `#menu` داخل `.nav-toggle`.
- مسارات التعلّم: أيقونات العناوين والخطوات تُمرَّر عبر `MPIcons.fromEmoji` (`game-progress.js` يحمل مفتاحًا نصيًا لكل مسار).
- لوحة التقدم: ترويسة «تقدمك على هذا الجهاز» `analytics`، شارة السلسلة `streak`، توصية «أتممت كل المسارات» `badge`.

### تعلّمي — `my-learning.html`
- `iconText()` = `MPIcons.fromEmoji`، ويُستخدم لعناوين الأقسام والمهارات والمسارات والشارات.
- `icon('check')` لشارة «تم استكشافه»، و`icon('lock')` للشارات المقفولة، و`iconText(m.gameIcon)` لسطر آخر الجولات.

### هيدر الألعاب — `assets/js/game-header.js`
- `menu` / `close` لزر القائمة (يتبدّل عند الفتح)، `back` لزر الرجوع (بدل `back.png`)، `library-building` كبديل عند غياب `cfg.art`، `catalog-record` لرمز المجال، `xp` لشريحة XP، `trophy` لأفضل نتيجة.

### مهندس المكتبة — `games/library-tycoon/`
- العلامة: `mp-brand` (شعار + كلمة) و`tycoon-lockup`.
- `game.js`: `uiIcon(...)` يحوّل رموز البيانات إلى SVG في: الغرف، الموظفون، الاقتناء، الأزمات، المهام، السجل، المؤشرات، شاشات الفوز/الخسارة، أزرار التوظيف.
- أيقونات الهيدر/التبويبات/الحفظ من `game-header.js` وHTML الصفحة.

### موجّه المستفيدين — `traffic-controller.html`
- مناطق الخدمة الأربع (قراءة / مرجع / خدمة رقمية / إعارة) تُرسم كـSVG داخل المشهد، لا Emoji في `fillText`.

### هانج مان — `games/hangman/`
- `game.js`: خريطة رموز لعناوين المحتوى (`open-book`, `classification`, `search`, `manuscript`, `archive`) تُطبَّق على أقسام الشرح.
- القائمة الجانبية والمؤشرات عبر `game-header.js`.

### سلسلة الفهرس — `silsilat_alfahras_tree.html`
- `uiIcon(...)` في التغذية الراجعة (كومبو، خطأ، وقت، مرجع) وفي القلوب/النجوم.

### رتّب الرف — `shelf-sorter.html`
- `catalog-record` لعنوان لوحة أرقام الاستدعاء، `back` لزر العودة، و`timer` في زر المؤقت.

### السباق — `games/classification-race/`
- HUD: `star` للنقاط، `heart` للمحاولات، `trophy` لشاشة النهاية، `play` لإعادة اللعب.

### صفحات المنصة
- `about.html`: `info` و`quality` للعناوين، و`book`/`analytics`/`staff`/`map` لبطاقات القيم.
- `contact.html`: `mail`، `phone`، `pin`.
- `partners.html`: `catalog-record`, `digital-library`, `quality`, `search`, `alert`, `budget` للشارات، و`staff`/`digital-library`/`quality`/`analytics` لأنواع الدعم.
- `profile.html`: `mail`, `calendar`, `star`, `play`, `trophy`, `badge`, `analytics`.

### التقييم والاقتناء في مهندس المكتبة (جولة الإكمال)
- تقييم التحليلات: `star-filled` × النجوم الممنوحة + `star-outline` للباقي، داخل `.rating-stars` مع `aria-label="n من 5"` بدل `'⭐'.repeat()`.
- بطاقات الاقتناء: حالة المتطلبات (`lock`, `warning`, `visitor`, `check`)، ومؤشرات الأثر (`collection`, `target`, `smile`)، والسعر (`coin`)، وزر الشراء (`check`).
- شاشة البداية: رمز الغلاف `open-book` وبطاقات الميزات (`map`, `visitor`, `staff`, `warning`).

### سجل الأحداث والإشعارات
- سجل مهندس المكتبة: خريطة `typeIcon` صارت أسماء (`check`, `warning`, `alert`, `bulb`, `badge`)، والحدث المهم `xp`، والوقت `timer`. رموز الإيموجي المتبقية داخل نص الرسالة يحوّلها `uiText` إلى أيقونات.
- إشعارات مهندس المكتبة (`showToast`): أيقونة حالة واحدة حسب النوع + إزالة رمز الإيموجي البادئ من النص.
- إشعارات `ML.toast` (تعلّمي والألعاب): الرمز البادئ يصبح أيقونة، وبقية النص يبقى نصًا.

## 3. ما بقي Emoji عن قصد

Emoji داخل نصوص الحوار والتسجيل والإشعارات القصيرة (`addLog`, `showToast`, `alert`, `confirm`) تُركت كما هي لأنها تعبير نصي لا أيقونة واجهة. كذلك تُركت رموز بنوك الأسئلة والمحتوى لأنها خارج نطاق هذه المرحلة.

## 4. قواعد الإضافة

1. أضف الرمز إلى `sprite.svg` بنفس الشبكة والسماكة.
2. أضف اسمه إلى مجموعة `names` في `icons.js` وإلا رمى `MPIcons.svg` خطأً.
3. إن كان الرمز بديلًا عن Emoji متكرر، أضفه إلى `emojiAliases`.
4. لا تُكرّر رمزًا بالمعنى نفسه؛ استخدم الحجم لتغيير الوزن البصري.
5. زر بلا نص مرئي يجب أن يحمل `aria-label` (المساعد يمرّره إلى `role="img"`).
