/* ============================================================
   MaktabaPlay — Admin shell (RTL)
   صفحة واحدة، بلا إطار عمل، تُقدَّم من نفس أصل الـWorker.
   ============================================================ */

export const ADMIN_HTML = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow">
  <meta name="theme-color" content="#070c15">
  <title>إدارة MaktabaPlay</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;600;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/admin/styles.css">
</head>
<body>
  <a class="skip" href="#main">تجاوز إلى المحتوى</a>

  <div id="loginView" class="login-wrap" hidden>
    <form id="loginForm" class="login-card" autocomplete="on">
      <div class="login-brand">
        <span class="mark" aria-hidden="true">M</span>
        <div>
          <strong>MaktabaPlay</strong>
          <small>لوحة الإدارة</small>
        </div>
      </div>
      <h1>تسجيل الدخول</h1>
      <p class="muted">هذه اللوحة لمطوّر المشروع فقط. الجلسة محفوظة في كوكي محمي على الخادم.</p>
      <label>البريد أو اسم المستخدم
        <input id="loginId" name="identifier" type="text" autocomplete="username" required>
      </label>
      <label>كلمة المرور
        <input id="loginPass" name="password" type="password" autocomplete="current-password" required minlength="10">
      </label>
      <button class="btn btn-primary" type="submit">دخول</button>
      <p id="loginError" class="error" role="alert" hidden></p>
    </form>
  </div>

  <div id="setupView" class="login-wrap" hidden>
    <form id="setupForm" class="login-card">
      <h1>إعداد أول حساب إدارة</h1>
      <p class="muted">يتطلب السر <code>ADMIN_BOOTSTRAP_TOKEN</code> المضبوط على الخادم. تُعطَّل هذه الصفحة بعد نجاح الإنشاء.</p>
      <label>رمز الإعداد (Bootstrap token)
        <input id="setupToken" type="password" autocomplete="off" required>
      </label>
      <label>البريد الإلكتروني
        <input id="setupEmail" type="email" required>
      </label>
      <label>اسم المستخدم
        <input id="setupUser" type="text" pattern="[A-Za-z0-9_.&#92;-]{3,40}" required>
      </label>
      <label>كلمة المرور (١٠ أحرف على الأقل)
        <input id="setupPass" type="password" minlength="10" required autocomplete="new-password">
      </label>
      <button class="btn btn-primary" type="submit">إنشاء الحساب</button>
      <p id="setupError" class="error" role="alert" hidden></p>
    </form>
  </div>

  <div id="appView" class="app" hidden>
    <aside class="sidebar">
      <div class="brand">
        <span class="mark" aria-hidden="true">M</span>
        <span><b>MaktabaPlay</b><small>لوحة الإدارة</small></span>
      </div>
      <nav id="nav" aria-label="أقسام الإدارة">
        <button data-view="overview" class="nav-btn is-active">نظرة عامة</button>
        <button data-view="activity" class="nav-btn">نشاط المتعلمين</button>
        <button data-view="games" class="nav-btn">الألعاب</button>
        <button data-view="studio" class="nav-btn">استوديو المحتوى</button>
        <button data-view="feedback" class="nav-btn">تقييمات المستخدمين</button>
        <button data-view="settings" class="nav-btn">إدارة الموقع</button>
      </nav>
      <div class="sidebar-foot">
        <span id="whoami" class="muted"></span>
        <button id="logoutBtn" class="btn btn-ghost" type="button">خروج</button>
      </div>
    </aside>
    <main id="main" tabindex="-1">
      <div id="view" aria-live="polite"></div>
    </main>
  </div>

  <div id="toast" class="toast" role="status" hidden></div>
  <script type="module" src="/admin/client.js"></script>
</body>
</html>
`;
