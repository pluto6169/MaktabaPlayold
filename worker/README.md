# MaktabaPlay — Worker API + Admin

بنية خلفية على **Cloudflare Workers + D1** مع لوحة إدارة عربية RTL واستوديو
محتوى يلتزم بسياسات `assets/js/content/content-policy.js` نفسها.

الموقع الأساسي يبقى Static/Local-first: ما دام `assets/js/backend-config.js`
بلا `apiUrl` فلا يتصل أي شيء بالشبكة.

> كل الأوامر أدناه تُنفَّذ من مجلد `worker/`، وتستخدم Wrangler المثبَّت محليًا
> في `worker/package.json` — لا حاجة إلى تثبيت عالمي.

---

## أ. المتطلبات الأولية

- Node.js **20+** (مُتحقَّق على 24).
- مساحة قرص كافية لـ`worker/node_modules` (~230MB). على هذا الجهاز مساحة `C:`
  ضيقة، لذا يُستخدم مخزن npm على `D:` (انظر ب).
- حساب Cloudflare **للنشر فقط**. التطوير والاختبار لا يحتاجان حسابًا.
- لا حاجة إلى Express أو sqlite3 أو bcrypt (تلك للسيرفر القديم في `server/`).

## ب. تثبيت الاعتماديات

```bash
cd worker
npm --cache D:/npm-cache install
```

- `package.json` يثبّت `wrangler` على إصدار محدد (`4.170.0`)، و`package-lock.json`
  محفوظ لضمان تثبيت قابل للتكرار. لا تستخدم `@latest`.
- في CI أو على جهاز نظيف: `npm ci` (أسرع وأكثر صرامة، ويطابق القفل حرفيًا).
- `--cache` فقط لتفريغ الضغط عن `C:`؛ يمكن حذفه على جهاز آخر.
- `node_modules/` و`.wrangler/` مستبعدان من Git.

## ج. تسجيل الدخول إلى Cloudflare (للنشر فقط)

```bash
npx wrangler login          # يفتح المتصفح
npx wrangler whoami         # تحقق من الحساب النشط
```

بديل غير تفاعلي في CI: أنشئ API Token بصلاحية Workers + D1 فقط وصدّره
كسرّ في بيئة CI باسم `CLOUDFLARE_API_TOKEN` (لا تكتبه في المستودع، ولا في
`wrangler.jsonc`).

## د. إنشاء قاعدة D1 الإنتاجية

```bash
npx wrangler d1 create maktabaplay
```

يطبع المعرف:

```
✅ Successfully created DB 'maktabaplay'
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

## هـ. نقل `database_id` إلى الإعدادات

افتح `worker/wrangler.jsonc` واستبدل:

```jsonc
"database_id": "REPLACE_WITH_D1_DATABASE_ID"
```

بالمعرف الحقيقي. القيمة الحالية **عنصر نائب مقصود**؛ النشر بها يفشل بوضوح.
راجع في الملف نفسه: `name` (اسم Worker = `maktabaplay-api`)، و`binding: "DB"`،
و`database_name: "maktabaplay"`، و`compatibility_date`.

## و. تطبيق migrations على القاعدة البعيدة

```bash
npm run db:migrate:remote
```

يطبّق `migrations/0001_init.sql` (الجداول والفهارس والقيود) ثم
`0002_seed.sql` (٦ إعدادات نصية آمنة فقط، بلا أي حساب أو سر) ثم
`0003_release_readiness.sql` (فهرس المالك الواحد + جدول `rate_limits`) ثم
`0004_feedback_delete_token.sql` (عمود `feedback.delete_token_hash` لحذف التقييم الذاتي) بالترتيب.
الترحيلات مُسجَّلة في جدول `d1_migrations`، وإعادة التشغيل لا تعيد تطبيق
ما طُبِّق.

## ز. إعداد `ADMIN_BOOTSTRAP_TOKEN` كسرّ

```bash
# وَلّد قيمة عشوائية طويلة أولًا:
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"

npx wrangler secret put ADMIN_BOOTSTRAP_TOKEN
```

- السر يُخزَّن في Cloudflare Secrets ولا يظهر في الملفات ولا في لوحة التحكم.
- يُستخدم **مرة واحدة** لإنشاء أول حساب إدارة (الخطوة ك). بعدها يمكن حذفه:
  `npx wrangler secret delete ADMIN_BOOTSTRAP_TOKEN` — الحساب يبقى يعمل،
  ولن يُقبل إعداد ثانٍ (409).
- محليًا: انسخ `.dev.vars.example` إلى `.dev.vars` (مستبعد من Git).

## ز-١. إعداد `RATE_LIMIT_SALT` (سرّ إلزامي)

حماية الطلبات في D1 تبصم عنوان الشبكة بمفتاح SHA-256 مملّح. لا قيمة افتراضية لهذا الملح
في الشيفرة، ولذلك **لا بد من ضبطه**، وإلا رُفضت المسارات المحمية بـ`503
rate_limit_unconfigured` وأعلن `/api/health` أن `rateLimitConfigured:false`.

```bash
# وَلّد سرًّا عالي الإنتروبيا (43 حرفًا base64url ≈ 256 بت):
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"

npx wrangler secret put RATE_LIMIT_SALT
```

- 32 حرفًا على الأقل (الأقل يُعتبر غير مضبوط).
- لا يُوضع أبدًا في `wrangler.jsonc` ولا في Git ولا في ملفات الواجهة.
- محليًا: ضع قيمة تطوير عشوائية في `worker/.dev.vars` (النموذج: `.dev.vars.example`).
- تدوير السرّ: `wrangler secret put RATE_LIMIT_SALT` بقيمة جديدة؛ لا أثر على البيانات
  المخزنة لأن المفاتيح مشتقة من قيم مؤقتة.
- على Cloudflare تُوثق `CF-Connecting-IP` وحدها. لا تُفعّل
  `RATE_LIMIT_TRUST_FORWARDED_FOR` إلا خلف وكيل عكسي موثوق، لأن `X-Forwarded-For` قابلة للتزوير.

## ح. ضبط `ALLOWED_ORIGINS`

في `worker/wrangler.jsonc` ضمن `vars`:

```jsonc
"ALLOWED_ORIGINS": "https://pluto6169.github.io,https://maktabaplay.com"
```

- أصول فقط، مفصولة بفواصل، بلا مسار ولا `/` أخيرة.
- أي أصل غير مدرج لا يحصل على `Access-Control-Allow-Origin`؛ ولا تُعاد
  ترويسات CORS لمسارات الإدارة إطلاقًا.
- لا تضع `*`.

## ط. تنفيذ dry-run

```bash
npm run deploy:dry-run
```

يبني الحزمة ويتحقق من الإعداد دون نشر. المتوقع: `--dry-run: exiting now`
وانتهاء ناجح، مع `Total Upload` في حدود ~130 KiB.

## ي. النشر

```bash
npm run deploy
```

يطبع عنوان Worker، مثل `https://maktabaplay-api.<account>.workers.dev`.
ثم ضع العنوان في `assets/js/backend-config.js`:

```js
window.MPBackendConfig = { apiUrl: 'https://maktabaplay-api.<account>.workers.dev' };
```

## ك. إنشاء حساب الإدارة الأول

افتح `https://<worker-url>/admin/` ⇒ تظهر شاشة الإعداد لأن القاعدة بلا حساب.
أدخل `ADMIN_BOOTSTRAP_TOKEN` والبريد واسم المستخدم وكلمة مرور (١٠ أحرف على الأقل).

بديل عبر curl:

```bash
curl -X POST https://<worker-url>/api/admin/bootstrap \
  -H 'content-type: application/json' \
  -H "x-bootstrap-token: $ADMIN_BOOTSTRAP_TOKEN" \
  -d '{"email":"owner@example.com","username":"owner","password":"StrongPass123"}'
```

- يُقبل مرة واحدة فقط؛ بعد وجود حساب تُرجع `409 already_initialized`.
- كلمة المرور: PBKDF2-SHA256 + salt عشوائي (210000 دورة).
- الجلسة: رمز عشوائي 32 بايت، يُخزَّن **بصمته SHA-256 فقط**، في كوكي
  `HttpOnly; Secure; SameSite=Strict` لمدة 12 ساعة. (لأن الكوكي `Secure`،
  جرّب الإدارة عبر HTTPS أو عبر `wrangler dev` على النطاق المحلي.)

## ل. اختبار ما بعد النشر

بالترتيب، ومن متصفح على أصل مسموح:

```bash
curl -s https://<worker-url>/api/health
# {"ok":true,"service":"maktabaplay-api","adminConfigured":true,...}

curl -s https://<worker-url>/api/content/public      # {"count":0,"records":[]}
curl -s https://<worker-url>/api/settings/public
```

من لوحة الإدارة:

1. **الصحة والمحتوى**: أنشئ سجلًا (مسودة) ⇒ اعتمده بعد ضبط الحقوق
   (`original` + `public_runtime`) ⇒ `GET /api/content/public` يجب أن يعرضه.
2. **المزامنة**: في الموقع، وافق على المشاركة، العب جولة، وتأكد من سجل جديد
   في `sessions` بلوحة الإدارة؛ تكرار نفس `sessionId` يجب ألا يُنشئ صفًا ثانيًا.
3. **الحذف**: من إعدادات الموقع اطلب حذف بياناتك ⇒ ينجح، وطلب الحذف نفسه
   بلا ترويسة `x-visitor-token` يعيد `403`.

فحص القاعدة نفسها عند الحاجة:

```bash
npx wrangler d1 execute maktabaplay --remote \
  --command "SELECT COUNT(*) FROM game_sessions"
```

## م. الأخطاء والعودة للإصدار السابق

- **فشل النشر**: اقرأ أول خطأ في مخرجات `wrangler deploy`. أشهر الحالات:
  `database_id` ما زال `REPLACE_WITH_D1_DATABASE_ID`، أو الترحيلات لم تُطبَّق
  (`npm run db:migrate:remote`)، أو انتهاء صلاحية تسجيل الدخول (`wrangler login`).
- **خطأ في الشيفرة بعد النشر**: `npx wrangler rollback` يعيد آخر إصدار ناجح
  (أو `wrangler deployments list` ثم `wrangler rollback <deployment-id>`).
  التراجع لا يعكس تغييرات قاعدة البيانات؛ لا تحذف جداول يدويًا.
- **ترحيل خاطئ**: الترحيلات تُطبَّق مرة واحدة. أصلح السبب بترحيل جديد، لا
  بتعديل ترحيل مُطبَّق.
- **CORS**: أصل الواجهة غير مدرج في `ALLOWED_ORIGINS` ⇒ لا `ACAO`. صحّح القائمة
  وأعد النشر.
- **`too many requests` / 429**: ناجم عن محاولات دخول متكررة (لكل حساب أو لكل
  عنوان شبكة)؛ انتظر ثم أعد المحاولة.
- **`503 rate_limit_unconfigured`**: لم يُضبط `RATE_LIMIT_SALT` أو أنه أقصر من 32 حرفًا.
  اضبطه بـ`wrangler secret put RATE_LIMIT_SALT` ثم أعد النشر. هذا سلوك مقصود: لا حماية
  بملح معلن للعموم.

---

## 2. الإعداد المحلي

```bash
cd worker
cp .dev.vars.example .dev.vars        # ضع ADMIN_BOOTSTRAP_TOKEN وRATE_LIMIT_SALT
npm run db:migrate:local              # قاعدة محلية في .wrangler/state
npm run dev                           # http://127.0.0.1:8787
```

ثم: `http://127.0.0.1:8787/admin/`

- `.dev.vars` مستبعد من Git، ولا يوضع أي سر في `wrangler.jsonc`.
- لتشغيل قاعدة معزولة تمامًا (اختبار من الصفر دون المساس بقاعدة التطوير):

```bash
DBDIR=D:/mp-wrangler-clean
rm -rf "$DBDIR"
npx wrangler d1 migrations apply maktabaplay --local --persist-to "$DBDIR"
npx wrangler dev --local --ip 127.0.0.1 --port 8791 --persist-to "$DBDIR" \
  --var ADMIN_BOOTSTRAP_TOKEN:local-test-token-0123456789 \
  --var RATE_LIMIT_SALT:local-test-salt-0123456789abcdefghij
```

### بدون Wrangler (جسر تطوير فقط)

```bash
node worker/test/dev-server.cjs 8788
```

يشغّل نفس `worker.fetch` على `node:http` مع D1 عبر `node:sqlite` في الذاكرة.
**للاختبار السريع فقط**، وليس Backend إنتاجيًا.

## 3. المتغيرات والأسرار

| الاسم | أين | القيمة |
| --- | --- | --- |
| `name` | `wrangler.jsonc` | اسم Worker (`maktabaplay-api`) |
| `database_id` | `wrangler.jsonc` | معرف D1 من `wrangler d1 create` (**إلزامي قبل النشر**) |
| `binding` | `wrangler.jsonc` | `DB` — تقرأه الشيفرة كـ`env.DB` |
| `ALLOWED_ORIGINS` | `vars` | أصول الواجهة المسموحة، مفصولة بفواصل |
| `PBKDF2_ITERATIONS` | `vars` | 210000 (الحد الأدنى 10000) |
| `RATE_LIMIT_SALT` | **Secret إلزامي** | ≥32 حرفًا؛ بغيابه 503 للمسارات المحمية |
| `RATE_LIMIT_TRUST_FORWARDED_FOR` | var اختياري | `1` فقط خلف وكيل موثوق يكتب `X-Forwarded-For` بنفسه |
| `ADMIN_BOOTSTRAP_TOKEN` | **Secret** | سر عشوائي طويل لإنشاء أول حساب؛ يُحذف بعدها |
| `apiUrl` | `assets/js/backend-config.js` | عنوان Worker المنشور (عام، ليس سرًّا) |

قاعدة صارمة: `vars` للقيم **العامة** فقط. أي Token أو Password أو سر يُخزَّن
عبر `wrangler secret put` (أو `.dev.vars` محليًا)، ولا يدخل المستودع ولا
`wrangler.jsonc` ولا ملفات الواجهة.

## 4. المسارات

عامة:

| المسار | الوصف |
| --- | --- |
| `GET /api/health` | حالة الخدمة + هل يوجد حساب إدارة |
| `GET /api/content/public` | السجلات المؤهلة فقط (اعتماد + حقوق + public_runtime) |
| `GET /api/settings/public` | إعلان الموقع والألعاب المخفية |
| `POST /api/visitors` · `POST /api/consent` · `DELETE /api/visitors/:id` | هوية مجهولة وموافقة وحذف بيانات؛ الحذف يتطلب `x-visitor-token` المطابق لسرّ الجهاز (معرّف الزائر وحده لا يكفي) |
| `POST /api/events/sessions` · `POST /api/events/attempts` | مزامنة مُجمَّعة (`events: [...]`)؛ تتطلب موافقة |
| `POST /api/feedback` | تقييم 1–5 + تعليق اختياري (يُقبل بلا موافقة وبلا معرّف زائر)؛ يُعيد `deleteToken` |
| `DELETE /api/feedback/:id` | حذف ذاتي للتقييم بترويسة `x-feedback-token`؛ سواه 403 |

إدارة (تتطلب جلسة):

`/api/admin/me` · `login` · `logout` · `bootstrap` · `overview` · `sessions`
· `sessions/:id` · `attempts` · `games` · `feedback` · `feedback/:id`
· `content` (+`/:id`, `/:id/review`, `/:id/revisions`) · `settings` · `audit`

## 5. مزامنة الألعاب

`assets/js/mp-cloud-sync.js` يلفّ `MPProgress.recordResult` و
`MPLearner.recordAttempt` دون تغيير أي منطق XP أو شارات:

- طابور محلي دائم + دفعات + إعادة محاولة عند عودة الشبكة.
- لا يُرسل شيء بلا موافقة صريحة (`MPCloudSync.setConsent(true)`).
- يُسقط `misconception` والنصوص الحرة؛ يرسل المعرّفات والحالات فقط.
- `sessionId`/`attemptId` فريدان و`INSERT OR IGNORE` يمنع التكرار.
- `xp` يُحفظ كـ`xp_reported` للعرض فقط، ولا يُعتمد في أي إجمالي.

## 6. الاختبارات

```bash
cd worker
npm test                 # 79/79 — اختبارات Worker/D1 على البيانات الوهمية
npm run build:admin      # يعيد توليد admin/client.generated.js من client.js
npm run deploy:dry-run   # تحقق من الإعداد والحزمة دون نشر
```

`npm test` يغطي: الصحة، الإعداد مرة واحدة، **Bootstrap متزامن (مالك واحد فقط)**،
الدخول/الخروج، 401 للإدارة، **حدود المعدل في D1 والعودة الطبيعية بعد النافذة**،
**فشل مغلق عند غياب `RATE_LIMIT_SALT` و503 صريح**، **عدم الثقة في `X-Forwarded-For`
وثقة `CF-Connecting-IP` فقط**، **حدّ عنوان الشبكة في الدخول (تغيير اسم المستخدم لا يتجاوزه)**،
**تنظيف `rate_limits` المجدول للصفوف المنتهية ولو كان طلبًا واحدًا**،
**تقييم مستقل بلا موافقة وحذفه بسرّه وحماية من حذف تقييم غيره**،
دورة المحتوى (مسودة → مراجعة → رفض غير المؤهل → رفض بلا دليل → اعتماد → Public API → النسخ)،
الجلسات والمحاولات ومنع التكرار، **رفض ربط محاولة بجلسة زائر آخر أو بلعبة مختلفة**،
**إرجاع المحاولة التي تنتظر جلستها في `retry`**، طابور المزامنة بعد فشل الشبكة،
التقييمات، الإعدادات، وحذف بيانات الزائر بعزل تام بين الزوار.

ملاحظة معمارية: `POST /api/admin/bootstrap` ذرّي (فهرس فريد + `INSERT … WHERE NOT EXISTS`)،
ولا يوجد فحص-ثم-إدراج. حدود المعدل في جدول `rate_limits` لا في ذاكرة العزل.

كما جرى التحقق يدويًا على `wrangler dev` (workerd + D1 محلي من مجلد فارغ)
بـ33 فحصًا: bootstrap/login/CORS/محتوى/مزامنة/تقييم/حذف/ملفات الإدارة.
وفي RC 1.1 أُعيد التحقق على workerd/D1 من مجلد فارغ (4 ترحيلات) بـ11 فحصًا إضافيًا:
`rateLimitConfigured` في الصحة، فشل مغلق 503 عند غياب الملح، الـCORS لترويسة
`x-feedback-token`، تقييم بلا معرّف زائر ثم حذفه بالسرّ (403/200/404)،
وحدّ الدخول لكل عنوان شبكة مع عدم تأثر عنوان آخر.

تنبيه تشغيلي: `triggers.crons` تُشغّل التنظيف على النشر فقط (`wrangler dev` لا يشغّل
الـcron محليًا)؛ يمكن استدعاء `worker.scheduled` مباشرة في الاختبارات، وهو ما يفعله `npm test`.

## 7. ملاحظات

- `admin/client.generated.js` مولّد من `admin/client.js`:
  شغّل `npm run build:admin` بعد أي تعديل على العميل (الناتج حتمي ومطابق للمصدر).
- `server/` يبقى مرجعًا قديمًا غير مستخدم في الإنتاج (Express + sqlite3 + bcrypt).
- لا يُنشر `data/private-classification/` ولا أي سجل غير مؤهل عبر Public API.
