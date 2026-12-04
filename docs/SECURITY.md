# MaktabaPlay — الأمان والخصوصية (البنية الحالية)

هذا المستند يصف **ما هو منفّذ فعليًا** في `worker/` (Cloudflare Workers + D1).
النسخة القديمة من هذا الملف كانت تصف خادم Express سابقًا (bcrypt/JWT/Helmet) وهو
غير مستخدم في المسار الحالي؛ ما يلي هو المرجع الصحيح.

## 1. نموذج التهديد باختصار

| الأصل | التهديد | الضابط المنفّذ |
| --- | --- | --- |
| حساب المالك | إنشاء مالك ثانٍ بالتزامن | فهرس فريد + `INSERT … SELECT … WHERE NOT EXISTS` |
| كلمة مرور المالك | استخراجها من القاعدة | PBKDF2-SHA256 + salt عشوائي، 210000 تكرار افتراضيًا |
| جلسة الإدارة | سرقة الرمز أو إعادة استخدامه | كوكي `HttpOnly; Secure; SameSite=Strict`، القاعدة تحفظ بصمة SHA-256 فقط |
| مسارات الإدارة | CSRF من أصل آخر | `SameSite=Strict` + فحص Origin للطلبات المتغيّرة + لا CORS لمسارات الإدارة |
| الدخول والإعداد | تخمين/إغراق | حدود معدل في D1 لكل معرّف/نافذة، مع `Retry-After` |
| الواجهات العامة | إغراق طلبات مكلفة | حدود لكل مسار + سقف حجم الدفعة + سقف حجم JSON |
| بيانات المتعلم | جمع بلا موافقة | لا تُقبل جلسة/محاولة إلا لزائر `consent=1` |
| حذف بيانات زائر | حذف بيانات جهاز آخر | سرّ حذف 32+ حرفًا، تُحفظ بصمته فقط، ويُتحقق منه في الحذف وسحب الموافقة |
| المحتوى العلمي | نشر بلا حقوق أو دليل | `isPublicEligible` يتحقق من الحالة + الحقوق + السياسة + الدليل/التأليف |
| لوحة الإدارة | XSS من محتوى/تعليقات | كل الإدراج عبر `esc()`، لا `innerHTML` لبيانات المستخدم خامًا |

## 2. المصادقة والجلسات

- `POST /api/admin/bootstrap`: يتطلب `ADMIN_BOOTSTRAP_TOKEN`، ويُنشئ المالك **ذرّيًا**:
  ```sql
  INSERT INTO admin_accounts (...) SELECT ... WHERE NOT EXISTS (SELECT 1 FROM admin_accounts);
  ```
  مع `CREATE UNIQUE INDEX idx_admin_single_owner ON admin_accounts(role) WHERE role='owner'`.
  لا يوجد «فحص ثم إدراج»، لذلك لا ينجح طلبان متزامنان. لا تُترك علامة تهيئة معلّقة تمنع
  الإنشاء الصحيح؛ العلامة (`site_settings.bootstrap_used_at`) سجل تشغيلي فقط.
- `POST /api/admin/login`: مقارنة كلمة المرور بـPBKDF2 ومقارنة ثابتة الزمن، ثم جلسة عشوائية.
- الجلسة: `SESSION_TTL_SECONDS = 12h`، تُحفظ بصمة SHA-256 للرمز، وتُبطَل عند `logout`
  بإضافة `revoked_at` (لا تُحذف فورًا كي يبقى الأثر).
- رموز الجلسات **لا تُخزَّن** في `localStorage` ولا تُعاد في جسم الاستجابة.

## 3. حدود المعدل (D1)

الملف `worker/src/ratelimit.js`، والجدول `rate_limits`:

- المفتاح = `SHA-256(salt | scope | identity | windowSlot)`، ولا يُخزَّن IP خام ولا معرّف خام.
- **`RATE_LIMIT_SALT` سرّ إلزامي** (32 حرفًا على الأقل، عشوائي عالي الإنتروبيا). لا توجد قيمة
  افتراضية في الشيفرة إطلاقًا: لا `DEFAULT_SALT` ولا سقوط إلى ثابت معلن. بغيابه أو قصرِه
  تُرفض المسارات المحمية بـ`503 rate_limit_unconfigured` مع سجل خادم صريح (فشل مغلق)،
  ويعلن `/api/health` ذلك في `rateLimitConfigured:false` دون كشف القيمة.
  التوليد: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`
  ثم `npx wrangler secret put RATE_LIMIT_SALT`. محليًا وضعه في `worker/.dev.vars`
  (نموذجها `worker/.dev.vars.example`)، وفي الاختبارات يضبطه `worker/test/harness.cjs`
  بملح اختباري فقط — لا يدخل الإنتاج.
- **هوية العميل:** تُوثق `CF-Connecting-IP` وحدها (تكتبها Cloudflare وتستبدل ما يرسله العميل).
  `X-Forwarded-For` **لا تُقرأ** افتراضيًا لأن أي عميل يستطيع تزويرها؛ لا تُفعَّل إلا بـ
  `RATE_LIMIT_TRUST_FORWARDED_FOR=1` خلف وكيل عكسي موثوق يكتبها بنفسه. بلا أي منهما
  يستخدم الجميع دلوًا مشتركًا واحدًا (أشدّ تحفظًا، ولا يفتح تجاوزًا).
- النافذة تُحسب بـ`floor(now/window)`، لذا المفتاح يتجدد تلقائيًا. **التنظيف:** مهمة مجدولة
  (`scheduled` + `triggers.crons` كل ساعة) تحذف المنتهي على دفعات محدودة (500 صف/جولة،
  4 جولات)، مع تنظيف فرصي محدود (200 صف كل 10 دقائق لكل عزل) عبر `ctx.waitUntil`.
  لا يعتمد التنظيف على عدّاد هوية أو على وصول أي زائر إلى عدد طلبات معين.

| المسار | الحد | النافذة |
| --- | --- | --- |
| `/api/admin/bootstrap` | 5 | 15 دقيقة |
| `/api/admin/login` (لكل معرّف حساب) | 10 | 15 دقيقة |
| `/api/admin/login` (لكل `CF-Connecting-IP`) | 12 | 15 دقيقة |
| `/api/visitors`, `/api/consent` | 30 | دقيقة |
| `/api/events/sessions` | 40 | دقيقة |
| `/api/events/attempts` | 60 | دقيقة |
| `/api/feedback` | 10 | 10 دقائق |
| `DELETE /api/feedback/:id` | 10 | 10 دقائق |

حدّ الدخول مزدوج عمدًا: حدّ الحساب يمنع تخمين كلمة مرور حساب واحد، وحدّ العنوان يمنع
تجاوز الأول بتغيير اسم المستخدم في كل محاولة.

سقوف الحجوم: جلسات 128KB/50 حدثًا، محاولات 256KB/100 حدث، تقييم 16KB.

## 4. موافقة المتعلم وحذف بياناته

- `POST /api/visitors` ينشئ زائرًا مجهولًا ويحفظ **بصمة** سرّ الحذف.
- `POST /api/consent`: سحب الموافقة يتطلب سرّ الجهاز الصحيح (403 لغيره)، ويحذف الجلسات
  والمحاولات المعلّقة على الخادم، ويوقف المزامنة المستقبلية من المتصفح.
- `DELETE /api/visitors/:id`: يتطلب `x-visitor-token` المطابق؛ سجل قديم بلا بصمة سرّ
  يُرفض بـ`delete_token_missing` ولا يُفتح للحذف بلا تحقق.
- **التقييم المستقل:** `POST /api/feedback` يعمل بلا موافقة وبلا معرّف زائر (يُقبل `visitor_id = NULL`).
  يُولّد الخادم سرّ حذف خاصًّا بكل تقييم (`randomToken(24)`)، يُعيده مرة واحدة للعميل، ويحفظ
  **بصمته SHA-256 فقط** في `feedback.delete_token_hash` (ترحيل `0004`).
  `DELETE /api/feedback/:id` مع `x-feedback-token` يحذف السجل؛ الخطأ أو الغياب أو سرّ زائر آخر
  يُرجع `403` ولا يحذف شيئًا. و`403` نفسها هي ردّ السجلات التي سبقت ترحيل `0004` (لا تحمل
  بصمة سرّ)، فتُحذف بطلب يدوي عبر صفحة التواصل بدل فتحها لأي من يعرف المعرّف.
- **مسح بيانات المتصفح لا يحذف شيئًا من الخادم**؛ إنما يزيل مفتاح الحذف المحفوظ على الجهاز.
  الحذف الفعلي يحتاج `DELETE /api/visitors/:id` (بسرّ الزائر) أو `DELETE /api/feedback/:id`
  (بسرّ التقييم). `DELETE /api/visitors/:id` يحذف أيضًا صفوف التقييمات المرتبطة بذلك الزائر.
  الفصل بين ما يُمسح محليًا وما يُحذف على الخادم موثّق ومختبر في `docs/DATA_LIFECYCLE.md`
  و`tools/test-data-lifecycle.js`.
- اللعب لا يعتمد على أي من هذه الطلبات؛ فشل الشبكة يبقي الأحداث في طابور محلي.

## 5. سلامة أحداث التعلم

- المزامنة متتابعة في العميل: الجلسات ثم المحاولات.
- الخادم يرفض `session_foreign` (جلسة زائر آخر) و`session_game_mismatch`، ويعيد
  المحاولة التي لم تُسجَّل جلستها بعد في `retry` لتبقى في الطابور بدل فقدانها.
- `INSERT OR IGNORE` مع مفاتيح أساسية يمنع التكرار على مستوى الخادم.
- `result_type` يفرضه الخادم حسب اللعبة (`tycoon = performance`)، و`xp_reported`
  للعرض فقط؛ لوحة الإدارة تحسب الدقة من `correct/total` لجلسات `accuracy` فقط.

## 6. نشر المحتوى العلمي

`worker/src/policy.js` و`assets/js/content/content-policy.js` نسختان متطابقتان
(يتحقق منهما `tools/test-integration.js`):

1. الحالة ضمن `approved | demo-approved`.
2. `usage_policy = public_runtime`.
3. الحقوق ضمن `original | licensed | public_domain | synthetic_public_domain`.
4. لا ارتباط بالأرشيف الخاص (`data/private-classification`).
5. **سجلات fact/definition/rule/example/scenario** تحتاج مرجع دليل (`sourceId`) أو
   إعلان تأليف صريح (`attribution` أو `content.author`) — الحالة وحدها لا تكفي.

الاعتماد لا يتم من مسار التعديل؛ له مسار مراجعة مستقل يسجّل المراجع والوقت والملاحظة
في `content_revisions` و`audit_log`.

## 7. رؤوس HTTP وCORS

- مسارات الإدارة: لا تُصدر `Access-Control-Allow-Origin` إطلاقًا.
- الواجهات العامة: CORS من `ALLOWED_ORIGINS` فقط، مع `Vary: Origin`.
- صفحة الإدارة: `Content-Security-Policy` صارمة (`default-src 'self'`، `script-src 'self'`،
  `frame-ancestors 'none'`)، و`X-Frame-Options: DENY`، `X-Content-Type-Options: nosniff`،
  و`Referrer-Policy: no-referrer`، و`Cache-Control: no-store`.
- JSON دائمًا `no-store` + `nosniff`.

## 8. الأسرار والإعدادات

| الاسم | النوع | ملاحظات |
| --- | --- | --- |
| `ADMIN_BOOTSTRAP_TOKEN` | Secret | لا يُوضع في `wrangler.jsonc` ولا في Git |
| `ALLOWED_ORIGINS` | var | قائمة أصول مفصولة بفواصل |
| `PBKDF2_ITERATIONS` | var | 210000 افتراضيًا |
| `RATE_LIMIT_SALT` | **Secret إلزامي** | ≥32 حرفًا؛ بغيابه 503 للمسارات المحمية |
| `RATE_LIMIT_TRUST_FORWARDED_FOR` | var اختياري | `1` فقط خلف وكيل موثوق |

`.gitignore` يستبعد `node_modules/` و`.wrangler/` و`.dev.vars` وقواعد SQLite و`*.key`/`*.pem`.
`tools/check-release-contract.js` يفشل إذا ظهرت أسرار طويلة في المصادر أو ملفات تشغيل متعقَّبة.

## 9. ما لم يُنفَّذ بعد (بصراحة)

- لا توجد مصادقة متعددة الأدوار أو حسابات موظفين؛ حساب مالك واحد فقط (مقصود لهذه المرحلة).
- لا يوجد تنبيه آلي عند محاولات Bootstrap/دخول متكررة، ولا تنقية مجدولة للجلسات
  (`pruneSessions` موجودة لكنها غير مجدولة تلقائيًا؛ التنظيف المجدول يخص `rate_limits` فقط).
- حماية حدود المعدل لا تحمي من هجوم موزّع عبر عناوين كثيرة (كل عنوان له دلوه)؛ هذا سقف
  مقصود للخطة المجانية، لا بديل عن WAF/Cloudflare Rate Limiting في الإنتاج الكبير.
- التقييم المستقل بلا سرّ لا يمكن حذفه ذاتيًا بعد مسح المتصفح؛ يبقى مسار التواصل اليدوي.
- حدود المعدل تعتمد على D1 وليست على WAF/Cloudflare Rate Limiting المدفوع.
- لا توجد مراجعة اختراق خارجية، ولا اختبار حقن SQL آلي شامل (الاستعلامات كلها بمعاملات).

## 10. التحقق

```bash
cd worker && npm test        # 59 فحصًا يشمل: bootstrap متزامن، حدود المعدل، ربط الجلسات، الحذف
cd worker && npm run deploy:dry-run
node tools/check-release-contract.js
node tools/check-provenance.js
```
