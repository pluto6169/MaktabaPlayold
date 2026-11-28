# مطابقة الشارات: المعرّف / التسمية / النص المطبوع داخل الصورة

تمت المراجعة بفتح ملفات `pics/Achievement System/` نفسها (لا الاعتماد على أسماء
الملفات). القاعدة: **الشعار المرئي لا يجوز أن يناقض معنى الشارة**. عند غياب صورة
مطابقة تُستخدم أيقونة محايدة بدل صورة مضلِّلة.

| معرّف الشارة | التسمية العربية في الواجهة | النص الإنجليزي المطبوع | الشرط | الصورة | الحالة |
|---|---|---|---|---|---|
| `first-round` | أول خطوة | First Steps | إتمام أول جولة مقيَّمة | `First steps.png` | ✅ متطابق |
| `perfect` | إجابة كاملة | Perfect Round | جولة ≥5 أسئلة بلا خطأ | `perfect round.png` | ✅ متطابق |
| `sharp` | دقة عالية | — | دقة ≥80% عبر 30 سؤالًا | لا صورة (📐) | ⚠️ أُزيلت `speed reader.png` لأنها تعني السرعة لا الدقة |
| `ddc-explorer` | خبير التصنيف (أُعيدت التسمية) | Classification Master | 20 سؤال تصنيف بدقة ≥70% | `classification master.png` | ✅ بعد مواءمة التسمية |
| `marc-investigator` | محقق الكتاب (MARC21) | Book Detective | 3 جولات محقق MARC بدقة ≥75% | `book detective.png` | ✅ بعد مواءمة التسمية |
| `manuscript-explorer` | خبير الفهرسة | Cataloging Expert | 3 جولات هانج مان بدقة ≥70% | `cataloging expert.png` | ✅ بعد مواءمة التسمية |
| `shelf-organizer` | منظّم الرف | — | 3 جولات رتّب الرف بدقة ≥70% | لا صورة (🗄️) | ⚠️ أُزيلت `knowledge explorer.png` لأنها لا تعبّر عن التنظيم |
| `thesaurus-builder` | مسار التكشيف مكتمل | Index Path Complete | 3 جولات الفهرس الشجري بدقة ≥70% | `index path complete.png` | ✅ بعد مواءمة التسمية |
| `reference-expert` | خبير خدمات المكتبة | Maktaba Expert | 3 جولات موجّه المستفيدين بدقة ≥70% | `maktaba expert.png` | ✅ بعد مواءمة التسمية |
| `library-manager` | مهندس المكتبة | Library Architect | جولتان في مهندس المكتبة | `library architect.png` | ✅ متطابق |
| `all-games` | مكتبي شامل | All Games Champion | لعب الألعاب التسع | `all games champion.png` | ✅ متطابق |
| `streak-3` | سلسلة ثلاثة أيام | 3 Days | سلسلة 3 أيام متتالية | `3 days streak.png` | ✅ (كانت `lifelong learner.png` وهي لا تعني سلسلة 3 أيام) |
| `path-classification` | مسار التصنيف مكتمل | Classification Path Complete | إتمام خطوات مسار التصنيف | `classification path complete.png` | ✅ متطابق |
| `xp-500` | خمسمئة نقطة خبرة | 500 XP | 500 XP على المنصة | `500 xp.png` | ✅ متطابق |
| `path-cataloging` | مسار الفهرسة مكتمل | — | إتمام خطوات مسار الفهرسة | لا صورة (🗂️) | — لا أصل مقابل في المكتبة |

## أصول غير مستخدمة بعد (مرشحة لشارات مستقبلية)

| الأصل | سبب عدم الاستخدام الآن |
|---|---|
| `speed reader.png` | تعني السرعة؛ لا توجد شارة سرعة حالية |
| `knowledge explorer.png` | لا شارة «استكشاف» مطابقة في قائمة الإنجازات |
| `lifelong learner.png` | لا شارة «تعلّم مدى الحياة»؛ تُركّب على سلسلة 30 يومًا عند إضافتها |
| `index path complete.png` / `classification path complete.png` | مستخدمة فعلًا لشارات المسارات ✓ |

## أين تُعرض الشارات (كلها من مصدر واحد)

- شبكة الشارات في `my-learning.html` عبر `MPProgress.BADGES` + `MPX.badgeArt()`.
- شاشة نتائج `MPGame.results` و`MPEndScreen` (هانج مان) عبر نفس `MPX.badgeArt()`.
- تقرير مهندس المكتبة عبر نفس الخريطة.
- الإشعارات (toast) عبر `MPX.reward()`.

لا يُمنح شارة بسبب عرض شاشة نتيجة؛ المنح يحدث فقط داخل `MPProgress.recordResult`
عند تحقق الشرط.
