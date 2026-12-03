/* ============================================================
   MaktabaPlay — Admin client (vanilla ES module)
   لا مكتبات، لا HTML من الخادم: كل النصوص تُهرَّب قبل العرض.
   ============================================================ */

const $ = sel => document.querySelector(sel);
const GAMES = ['hangman', 'ladder', 'race', 'sorter', 'tree', 'minigames', 'tycoon', 'detective', 'traffic', 'match'];
const GAME_LABELS = {
  hangman: 'هانج مان المخطوط', ladder: 'السلم والتصنيف', race: 'سباق التصنيف',
  sorter: 'رتّب الرف', tree: 'سلسلة الفهرس الشجري', minigames: 'التدريب السريع',
  tycoon: 'مهندس المكتبة', detective: 'محقق MARC21', traffic: 'موجّه المستفيدين',
  match: 'مطابقة المفاهيم', site: 'الموقع'
};
const TYPES = ['term', 'definition', 'fact', 'rule', 'example', 'relation', 'objective', 'skill', 'concept', 'scenario', 'classification'];
const STATUS_LABELS = {
  candidate: 'مرشح', draft: 'مسودة', review: 'قيد المراجعة', approved: 'معتمد',
  rejected: 'مرفوض', retired: 'مسحوب', 'demo-approved': 'تدريبي معتمد'
};
const RIGHTS = ['unknown', 'original', 'licensed', 'public_domain', 'restricted', 'permission_required', 'synthetic_public_domain'];
const RIGHTS_LABELS = {
  unknown: 'غير محسومة', original: 'أصلية', licensed: 'مرخّصة', public_domain: 'ملك عام',
  restricted: 'مقيّدة', permission_required: 'تحتاج إذنًا', synthetic_public_domain: 'اصطناعية/ملك عام'
};
const USAGE = ['public_runtime', 'private_review', 'local_only', 'blocked'];
const USAGE_LABELS = {
  public_runtime: 'تشغيل عام', private_review: 'مراجعة خاصة', local_only: 'محلي فقط', blocked: 'محجوب'
};
const FEEDBACK_LABELS = { visible: 'ظاهر', hidden: 'مخفي', archived: 'مؤرشف' };

const state = { account: null, view: 'overview', sessionsPage: 1, feedbackPage: 1, contentPage: 1, detailCache: new Map() };

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
}
function fmtNum(n) {
  return Number(n || 0).toLocaleString('ar-EG');
}
function pctTxt(n) {
  return n == null ? '—' : fmtNum(n) + '٪';
}
function gameName(id) { return GAME_LABELS[id] || id || '—'; }

let toastTimer = null;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

class ApiError extends Error {
  constructor(status, payload) { super(payload && payload.message || payload && payload.error || 'خطأ'); this.status = status; this.payload = payload || {}; }
}

async function api(path, options = {}) {
  const opts = Object.assign({ credentials: 'same-origin' }, options);
  if (opts.body && typeof opts.body === 'object') {
    opts.headers = Object.assign({}, opts.headers || {}, { 'content-type': 'application/json' });
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(path, opts);
  let data = {};
  try { data = await res.json(); } catch (e) { data = {}; }
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

/* ── boot ── */
async function boot() {
  try {
    const me = await api('/api/admin/me');
    state.account = me.account;
    showApp();
  } catch (err) {
    if (err.status === 401) {
      let configured = false;
      try {
        const health = await api('/api/health');
        configured = !!health.adminConfigured;
      } catch (e) { configured = false; }
      if (configured) showLogin(); else showSetup();
    } else {
      showLogin();
      setError('#loginError', 'تعذّر الاتصال بالخادم: ' + err.message);
    }
  }
}

function showLogin() { $('#loginView').hidden = false; $('#setupView').hidden = true; $('#appView').hidden = true; }
function showSetup() { $('#setupView').hidden = false; $('#loginView').hidden = true; $('#appView').hidden = true; }

function showApp() {
  $('#loginView').hidden = true;
  $('#setupView').hidden = true;
  $('#appView').hidden = false;
  $('#whoami').textContent = state.account ? (state.account.username + ' · ' + state.account.role) : '';
  render(state.view);
}

function setError(sel, message) {
  const el = $(sel);
  if (!el) return;
  el.textContent = message || '';
  el.hidden = !message;
}

/* ── login / setup ── */
$('#loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  setError('#loginError', '');
  const btn = event.submitter || event.target.querySelector('button');
  btn.disabled = true;
  try {
    await api('/api/admin/login', {
      method: 'POST',
      body: { identifier: $('#loginId').value.trim(), password: $('#loginPass').value }
    });
    const me = await api('/api/admin/me');
    state.account = me.account;
    showApp();
  } catch (err) {
    setError('#loginError', err.status === 401 ? 'بيانات الدخول غير صحيحة.' : err.message);
  } finally {
    btn.disabled = false;
  }
});

$('#setupForm').addEventListener('submit', async event => {
  event.preventDefault();
  setError('#setupError', '');
  const btn = event.submitter || event.target.querySelector('button');
  btn.disabled = true;
  try {
    await api('/api/admin/bootstrap', {
      method: 'POST',
      headers: { 'x-bootstrap-token': $('#setupToken').value, 'content-type': 'application/json' },
      body: {
        email: $('#setupEmail').value.trim(),
        username: $('#setupUser').value.trim(),
        password: $('#setupPass').value
      }
    });
    state.account = { username: $('#setupUser').value.trim(), role: 'owner' };
    showApp();
    toast('أُنشئ حساب الإدارة. احتفظ ببيانات الدخول في مكان آمن.');
  } catch (err) {
    const map = {
      bootstrap_disabled: 'الخادم لا يضبط ADMIN_BOOTSTRAP_TOKEN.',
      already_initialized: 'يوجد حساب إدارة بالفعل. استخدم صفحة الدخول.',
      invalid_bootstrap_token: 'رمز الإعداد غير صحيح.',
      weak_password: 'كلمة المرور قصيرة (١٠ أحرف على الأقل).',
      invalid_email: 'البريد الإلكتروني غير صالح.',
      invalid_username: 'اسم المستخدم غير صالح (حروف وأرقام و . _ - فقط).'
    };
    setError('#setupError', map[err.payload && err.payload.error] || err.message);
  } finally {
    btn.disabled = false;
  }
});

$('#logoutBtn').addEventListener('click', async () => {
  try { await api('/api/admin/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
  state.account = null;
  boot();
});

$('#nav').addEventListener('click', event => {
  const btn = event.target.closest('.nav-btn');
  if (!btn) return;
  state.view = btn.dataset.view;
  document.querySelectorAll('.nav-btn').forEach(el => el.classList.toggle('is-active', el === btn));
  render(state.view);
});

/* ── views ── */
async function render(view) {
  const host = $('#view');
  host.innerHTML = '<p class="muted">جارٍ التحميل…</p>';
  try {
    if (view === 'overview') return await renderOverview(host);
    if (view === 'activity') return await renderActivity(host);
    if (view === 'games') return await renderGames(host);
    if (view === 'studio') return await renderStudio(host);
    if (view === 'feedback') return await renderFeedback(host);
    if (view === 'settings') return await renderSettings(host);
    host.innerHTML = '<p class="muted">قسم غير معروف.</p>';
  } catch (err) {
    if (err.status === 401) { showLogin(); return; }
    host.innerHTML = `<div class="card"><p class="error">تعذّر تحميل القسم: ${esc(err.message)}</p></div>`;
  }
}

async function renderOverview(host) {
  const { data } = await api('/api/admin/overview?days=30');
  const topRows = data.topGames.length
    ? data.topGames.map(g => `<tr>
        <td>${esc(gameName(g.gameId))}</td>
        <td>${fmtNum(g.sessions)}</td>
        <td>${g.resultType !== 'accuracy' ? '<span class="muted" title="محاكاة أداء: لا تُحسب إجابات صحيحة/خاطئة">— محاكاة</span>' : pctTxt(g.accuracy)}</td>
        <td>${g.avgDurationMs ? fmtNum(Math.round(g.avgDurationMs / 1000)) + ' ث' : '—'}</td>
      </tr>`).join('')
    : '<tr><td colspan="4" class="muted">لا توجد جلسات في هذه الفترة.</td></tr>';

  const latest = data.latest.length
    ? data.latest.map(s => `<tr>
        <td>${esc(gameName(s.gameId))}</td>
        <td>${fmtNum(s.score)}</td>
        <td>${fmtNum(s.correct)} / ${fmtNum(s.total)}</td>
        <td>${esc(s.resultType)}</td>
        <td>${fmtDate(s.createdAt)}</td>
      </tr>`).join('')
    : '<tr><td colspan="5" class="muted">لا نشاط مسجّل بعد.</td></tr>';

  const contentPills = Object.keys(STATUS_LABELS).map(key => {
    const n = data.content.byStatus[key] || 0;
    if (!n) return '';
    const tone = key === 'approved' ? 'ok' : key === 'rejected' ? 'bad' : key === 'review' ? 'warn' : 'muted';
    return `<span class="pill ${tone}">${esc(STATUS_LABELS[key])}: ${fmtNum(n)}</span>`;
  }).join(' ') || '<span class="muted">لا سجلات محتوى بعد.</span>';

  host.innerHTML = `
    <h1 class="page-title">نظرة عامة</h1>
    <p class="page-sub">آخر ٣٠ يومًا · بيانات حقيقية من D1</p>

    <div class="kpis">
      <div class="kpi"><b>${fmtNum(data.visitors)}</b><span>جهاز/متصفح مشارك (معرّف مجهول)</span></div>
      <div class="kpi"><b>${fmtNum(data.sessions)}</b><span>جلسة مكتملة</span></div>
      <div class="kpi"><b>${fmtNum(data.attempts)}</b><span>محاولة تعليمية</span></div>
      <div class="kpi"><b>${data.ratings.average == null ? '—' : fmtNum(data.ratings.average) + ' / ٥'}</b><span>متوسط التقييم (${fmtNum(data.ratings.count)})</span></div>
      <div class="kpi"><b>${fmtNum(data.consentingVisitors)}</b><span>موافقة مشاركة مسجّلة</span></div>
    </div>

    <p class="note">
      ${esc((data.notes && data.notes.visitors) || 'الأرقام تصف معرّفات أجهزة وافقت على المشاركة، وليست أشخاصًا.')}
      ${esc((data.notes && data.notes.accuracy) || '')}
    </p>

    <div class="grid-2">
      <div class="card">
        <h2>أكثر الألعاب استخدامًا</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>اللعبة</th><th>جلسات</th><th>دقة</th><th>متوسط المدة</th></tr></thead>
          <tbody>${topRows}</tbody>
        </table></div>
      </div>
      <div class="card">
        <h2>حالة المحتوى العلمي</h2>
        <p class="row" style="gap:8px">${contentPills}</p>
        <p class="muted" style="font-size:12.5px">الاعتماد والحقوق وسياسة الاستخدام ثلاثة شروط مستقلة؛ لا يُنشر سجل بحقوق غير محسومة.</p>
        <button class="btn btn-sm" data-goto="studio" type="button">فتح استوديو المحتوى</button>
      </div>
    </div>

    <div class="card">
      <h2>أحدث النشاط</h2>
      <div class="table-wrap"><table>
        <thead><tr><th>اللعبة</th><th>النتيجة</th><th>صحيح/إجمالي</th><th>نوع</th><th>الوقت</th></tr></thead>
        <tbody>${latest}</tbody>
      </table></div>
    </div>`;

  host.querySelector('[data-goto="studio"]').addEventListener('click', () => {
    state.view = 'studio';
    document.querySelectorAll('.nav-btn').forEach(el => el.classList.toggle('is-active', el.dataset.view === 'studio'));
    render('studio');
  });
}

async function renderActivity(host) {
  const params = new URLSearchParams({ page: String(state.sessionsPage), limit: '20' });
  if (state.activityGame) params.set('game', state.activityGame);
  const { data } = await api('/api/admin/sessions?' + params.toString());
  const rows = data.sessions.length ? data.sessions.map(s => `<tr>
      <td>${esc(gameName(s.gameId))}</td>
      <td>${fmtNum(s.correct)} / ${fmtNum(s.total)} ${s.attemptCount ? `<span class="muted">(${fmtNum(s.attemptCount)} محاولة)</span>` : ''}</td>
      <td>${s.resultType !== 'accuracy' ? '<span class="muted">— محاكاة</span>' : pctTxt(s.total ? Math.round((s.correct / s.total) * 100) : null)}</td>
      <td>${s.difficulty == null ? '—' : fmtNum(s.difficulty)}</td>
      <td>${fmtNum(Math.round((s.durationMs || 0) / 1000))} ث</td>
      <td>${s.visitorType === 'learner' ? 'حساب' : 'مجهول'}</td>
      <td>${fmtDate(s.createdAt)}</td>
      <td><button class="btn btn-sm btn-ghost" data-session="${esc(s.id)}" type="button">تفاصيل</button></td>
    </tr>`).join('') : '<tr><td colspan="8" class="muted">لا جلسات مطابقة.</td></tr>';

  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  host.innerHTML = `
    <h1 class="page-title">نشاط المتعلمين</h1>
    <p class="page-sub">جلسات منتهية، بلا أي هوية حقيقية للزوار المجهولين</p>
    <div class="filters">
      <label>اللعبة
        <select id="filterGame">
          <option value="">كل الألعاب</option>
          ${GAMES.map(id => `<option value="${id}" ${state.activityGame === id ? 'selected' : ''}>${esc(gameName(id))}</option>`).join('')}
        </select>
      </label>
    </div>
    <div class="card">
      <div class="table-wrap"><table>
        <thead><tr><th>اللعبة</th><th>نتيجة</th><th>دقة</th><th>صعوبة</th><th>المدة</th><th>الزائر</th><th>الوقت</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <div class="pager">
        <button class="btn btn-sm btn-ghost" id="prevPage" ${data.page <= 1 ? 'disabled' : ''} type="button">السابق</button>
        <span class="muted">صفحة ${fmtNum(data.page)} من ${fmtNum(pages)} · ${fmtNum(data.total)} جلسة</span>
        <button class="btn btn-sm btn-ghost" id="nextPage" ${data.page >= pages ? 'disabled' : ''} type="button">التالي</button>
      </div>
    </div>`;

  host.querySelector('#filterGame').addEventListener('change', event => {
    state.activityGame = event.target.value || '';
    state.sessionsPage = 1;
    render('activity');
  });
  host.querySelector('#prevPage').addEventListener('click', () => { state.sessionsPage = Math.max(1, state.sessionsPage - 1); render('activity'); });
  host.querySelector('#nextPage').addEventListener('click', () => { state.sessionsPage += 1; render('activity'); });
  host.querySelectorAll('[data-session]').forEach(btn => {
    btn.addEventListener('click', () => openSession(btn.dataset.session));
  });
}

async function openSession(id) {
  try {
    const { data } = await api('/api/admin/sessions/' + encodeURIComponent(id));
    const attempts = data.attempts.length ? data.attempts.map(a => `<tr>
        <td>${esc(a.challengeId || '—')}</td>
        <td>${esc(a.result)}</td>
        <td>${fmtNum(a.difficulty)}</td>
        <td>${(a.conceptIds || []).map(esc).join('، ') || '—'}</td>
        <td>${fmtDate(a.createdAt)}</td>
      </tr>`).join('') : '<tr><td colspan="5" class="muted">لا محاولات مرتبطة بهذه الجلسة.</td></tr>';
    openModal(`
      <h2>تفاصيل الجلسة</h2>
      <p class="muted">اللعبة: ${esc(gameName(data.session.gameId))} · ${fmtDate(data.session.createdAt)}</p>
      <div class="kpis">
        <div class="kpi"><b>${fmtNum(data.session.score)}</b><span>النتيجة</span></div>
        <div class="kpi"><b>${fmtNum(data.session.correct)} / ${fmtNum(data.session.total)}</b><span>صحيح / إجمالي</span></div>
        <div class="kpi"><b>${fmtNum(Math.round((data.session.durationMs || 0) / 1000))} ث</b><span>المدة</span></div>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>التحدي</th><th>النتيجة</th><th>الصعوبة</th><th>المفاهيم</th><th>الوقت</th></tr></thead>
        <tbody>${attempts}</tbody>
      </table></div>`);
  } catch (err) {
    toast('تعذّر تحميل الجلسة: ' + err.message);
  }
}

async function renderGames(host) {
  const { data } = await api('/api/admin/games?days=30');
  const rows = data.map(g => `<tr>
      <td>${esc(gameName(g.gameId))}</td>
      <td>${fmtNum(g.sessions)}</td>
      <td>${g.resultType !== 'accuracy' ? '<span class="muted" title="محاكاة أداء: لا تُحسب إجابات صحيحة/خاطئة">— محاكاة</span>' : pctTxt(g.accuracy)}</td>
      <td>${g.avgDurationMs ? fmtNum(Math.round(g.avgDurationMs / 1000)) + ' ث' : '—'}</td>
      <td>${g.lastAt ? fmtDate(g.lastAt) : 'لا بيانات'}</td>
      <td>${g.hidden ? '<span class="pill warn">مخفية</span>' : '<span class="pill ok">ظاهرة</span>'}</td>
      <td><button class="btn btn-sm btn-ghost" data-toggle="${esc(g.gameId)}" data-hidden="${g.hidden ? '1' : '0'}" type="button">${g.hidden ? 'إظهار' : 'إخفاء'}</button></td>
    </tr>`).join('');

  host.innerHTML = `
    <h1 class="page-title">الألعاب</h1>
    <p class="page-sub">استقبال البيانات لكل لعبة على حدة (آخر ٣٠ يومًا)</p>
    <div class="card">
      <div class="table-wrap"><table>
        <thead><tr><th>اللعبة</th><th>جلسات</th><th>دقة</th><th>متوسط المدة</th><th>آخر نشاط</th><th>الحالة</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <p class="muted" style="font-size:12.5px;margin-top:12px">الإخفاء إعداد عرض فقط؛ لا يحذف بيانات ولا يغيّر منطق اللعبة.</p>
    </div>`;

  host.querySelectorAll('[data-toggle]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.toggle;
      const currentlyHidden = btn.dataset.hidden === '1';
      const { settings } = await api('/api/admin/settings');
      let hidden = [];
      try { hidden = JSON.parse(settings.hidden_games || '[]'); } catch (e) { hidden = []; }
      hidden = currentlyHidden ? hidden.filter(x => x !== id) : Array.from(new Set(hidden.concat([id])));
      try {
        await api('/api/admin/settings', { method: 'PUT', body: { hidden_games: hidden } });
        toast('حُدّثت حالة العرض.');
        render('games');
      } catch (err) { toast('تعذّر التحديث: ' + err.message); }
    });
  });
}

async function renderStudio(host) {
  const params = new URLSearchParams({ page: String(state.contentPage), limit: '15' });
  if (state.contentType) params.set('type', state.contentType);
  if (state.contentStatus) params.set('status', state.contentStatus);
  if (state.contentQuery) params.set('q', state.contentQuery);
  const { data } = await api('/api/admin/content?' + params.toString());

  const rows = data.records.length ? data.records.map(r => {
    const tone = r.eligible ? 'ok' : (r.contentStatus === 'rejected' ? 'bad' : 'warn');
    return `<tr>
      <td><code>${esc(r.id)}</code></td>
      <td>${esc(r.recordType)}</td>
      <td>${esc(r.domain || '—')}</td>
      <td>${esc((r.content && (r.content.text || r.content.title)) || '—')}</td>
      <td><span class="pill ${r.contentStatus === 'approved' ? 'ok' : r.contentStatus === 'rejected' ? 'bad' : 'muted'}">${esc(STATUS_LABELS[r.contentStatus] || r.contentStatus)}</span></td>
      <td>${esc(RIGHTS_LABELS[r.rightsStatus] || r.rightsStatus)}</td>
      <td><span class="pill ${tone}">${r.eligible ? 'مؤهل' : esc(r.eligibilityReason)}</span></td>
      <td>${fmtNum(r.version)}</td>
      <td class="row" style="gap:4px">
        <button class="btn btn-sm btn-ghost" data-edit="${esc(r.id)}" type="button">تعديل</button>
        <button class="btn btn-sm" data-review="${esc(r.id)}" type="button">مراجعة</button>
      </td>
    </tr>`;
  }).join('') : '<tr><td colspan="9" class="muted">لا سجلات مطابقة. أنشئ أول سجل من الزر أعلاه.</td></tr>';

  const pages = Math.max(1, Math.ceil(data.total / data.limit));

  host.innerHTML = `
    <h1 class="page-title">استوديو المحتوى العلمي</h1>
    <p class="page-sub">إنشاء ومراجعة واعتماد ونشر — بنفس سياسات المحتوى الحالية</p>
    <div class="card">
      <div class="filters">
        <label>النوع
          <select id="fType"><option value="">كل الأنواع</option>
            ${TYPES.map(t => `<option value="${t}" ${state.contentType === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
          </select>
        </label>
        <label>الحالة
          <select id="fStatus"><option value="">كل الحالات</option>
            ${Object.keys(STATUS_LABELS).map(s => `<option value="${s}" ${state.contentStatus === s ? 'selected' : ''}>${esc(STATUS_LABELS[s])}</option>`).join('')}
          </select>
        </label>
        <label>بحث
          <input id="fQuery" type="search" value="${esc(state.contentQuery || '')}" placeholder="المعرّف أو النص">
        </label>
      </div>
      <div class="row" style="margin-bottom:12px">
        <button class="btn btn-primary" id="newRecord" style="width:auto;margin:0" type="button">سجل جديد</button>
        <span class="spacer"></span>
        <span class="muted">${fmtNum(data.total)} سجل</span>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>المعرّف</th><th>النوع</th><th>المجال</th><th>النص</th><th>الحالة</th><th>الحقوق</th><th>الأهلية</th><th>نسخة</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <div class="pager">
        <button class="btn btn-sm btn-ghost" id="cPrev" ${data.page <= 1 ? 'disabled' : ''} type="button">السابق</button>
        <span class="muted">صفحة ${fmtNum(data.page)} من ${fmtNum(pages)}</span>
        <button class="btn btn-sm btn-ghost" id="cNext" ${data.page >= pages ? 'disabled' : ''} type="button">التالي</button>
      </div>
    </div>`;

  host.querySelector('#fType').addEventListener('change', e => { state.contentType = e.target.value; state.contentPage = 1; render('studio'); });
  host.querySelector('#fStatus').addEventListener('change', e => { state.contentStatus = e.target.value; state.contentPage = 1; render('studio'); });
  let timer = null;
  host.querySelector('#fQuery').addEventListener('input', e => {
    clearTimeout(timer);
    timer = setTimeout(() => { state.contentQuery = e.target.value.trim(); state.contentPage = 1; render('studio'); }, 350);
  });
  host.querySelector('#cPrev').addEventListener('click', () => { state.contentPage = Math.max(1, state.contentPage - 1); render('studio'); });
  host.querySelector('#cNext').addEventListener('click', () => { state.contentPage += 1; render('studio'); });
  host.querySelector('#newRecord').addEventListener('click', () => openRecordForm(null));
  host.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', () => openRecordForm(btn.dataset.edit)));
  host.querySelectorAll('[data-review]').forEach(btn => btn.addEventListener('click', () => openReview(btn.dataset.review)));
}

async function openRecordForm(id) {
  let record = null;
  if (id) {
    try {
      const res = await api('/api/admin/content/' + encodeURIComponent(id));
      record = res.record;
    } catch (err) { toast('تعذّر تحميل السجل: ' + err.message); return; }
  }
  const r = record || {};
  const content = r.content || {};
  openModal(`
    <h2>${id ? 'تعديل سجل' : 'سجل محتوى جديد'}</h2>
    <form id="recordForm">
      ${id ? '' : `<div class="field"><label>المعرّف (اختياري)</label><input name="id" placeholder="term-example" pattern="[A-Za-z0-9][A-Za-z0-9._:-]{2,119}"></div>`}
      <div class="grid-2">
        <div class="field"><label>النوع *</label>
          <select name="recordType" required>
            ${TYPES.map(t => `<option value="${t}" ${r.recordType === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>اللغة</label>
          <select name="language">
            ${['ar', 'en'].map(l => `<option value="${l}" ${(r.language || 'ar') === l ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>المجال</label><input name="domain" value="${esc(r.domain || '')}" placeholder="cataloging"></div>
        <div class="field"><label>سياسة الاستخدام</label>
          <select name="usagePolicy">
            ${USAGE.map(u => `<option value="${u}" ${(r.usagePolicy || 'private_review') === u ? 'selected' : ''}>${esc(USAGE_LABELS[u])}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>حقوق المحتوى</label>
          <select name="rightsStatus">
            ${RIGHTS.map(x => `<option value="${x}" ${(r.rightsStatus || 'unknown') === x ? 'selected' : ''}>${esc(RIGHTS_LABELS[x])}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>حالة المحتوى</label>
          <select name="contentStatus">
            ${['draft', 'candidate', 'review'].map(s => `<option value="${s}" ${(r.contentStatus || 'draft') === s ? 'selected' : ''}>${esc(STATUS_LABELS[s])}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field"><label>النص الأساسي *</label>
        <textarea name="text" required>${esc(content.text || content.title || '')}</textarea>
      </div>
      <div class="field"><label>المصدر (sourceId)</label><input name="sourceId" value="${esc((r.evidenceRefs && r.evidenceRefs[0] && r.evidenceRefs[0].sourceId) || '')}" placeholder="odlis"></div>
      <div class="field"><label>تفاصيل إضافية (JSON، اختياري)</label>
        <textarea name="extra" placeholder='{"aliases":["Example"]}'></textarea>
      </div>
      <p class="muted" style="font-size:12px">لا يمكن الاعتماد من هنا: الاعتماد يمرّ عبر زر «مراجعة» ويسجّل المراجع والتاريخ. الحقوق غير المحسومة تمنع النشر.</p>
      <div class="row">
        <button class="btn btn-primary" style="width:auto;margin:0" type="submit">${id ? 'حفظ التعديل' : 'حفظ كمسودة'}</button>
        <button class="btn btn-ghost" type="button" data-close>إلغاء</button>
      </div>
      <p class="error" id="formError" hidden></p>
    </form>`);

  $('#recordForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    const payload = {
      recordType: form.recordType.value,
      language: form.language.value,
      domain: form.domain.value.trim() || null,
      usagePolicy: form.usagePolicy.value,
      rightsStatus: form.rightsStatus.value,
      contentStatus: form.contentStatus.value,
      content: { text: form.text.value.trim() },
      evidenceRefs: form.sourceId.value.trim() ? [{ sourceId: form.sourceId.value.trim(), locator: null, locatorKnown: false }] : []
    };
    if (form.id && form.id.value.trim()) payload.id = form.id.value.trim();
    if (form.extra.value.trim()) {
      try {
        const extra = JSON.parse(form.extra.value);
        if (extra && typeof extra === 'object' && !Array.isArray(extra)) payload.content = Object.assign({}, extra, payload.content);
        else throw new Error('not object');
      } catch (e) {
        setError('#formError', 'تفاصيل JSON غير صالحة.');
        return;
      }
    }
    try {
      if (id) await api('/api/admin/content/' + encodeURIComponent(id), { method: 'PUT', body: payload });
      else await api('/api/admin/content', { method: 'POST', body: payload });
      closeModal();
      toast(id ? 'حُفظ السجل ونسخته السابقة في السجل.' : 'أُنشئ السجل كمسودة.');
      render('studio');
    } catch (err) {
      setError('#formError', err.message + (err.payload && err.payload.fields ? ' (' + err.payload.fields.join(', ') + ')' : ''));
    }
  });
}

async function openReview(id) {
  let record = null;
  try {
    const res = await api('/api/admin/content/' + encodeURIComponent(id));
    record = res.record;
  } catch (err) { toast('تعذّر تحميل السجل: ' + err.message); return; }

  openModal(`
    <h2>مراجعة السجل</h2>
    <p class="muted" style="font-size:13px"><code>${esc(record.id)}</code> · ${esc(record.recordType)} · ${esc(STATUS_LABELS[record.contentStatus] || record.contentStatus)}</p>
    <p>${esc((record.content && record.content.text) || '')}</p>
    <p style="font-size:13px">
      الحقوق: <b>${esc(RIGHTS_LABELS[record.rightsStatus] || record.rightsStatus)}</b> ·
      الاستخدام: <b>${esc(USAGE_LABELS[record.usagePolicy] || record.usagePolicy)}</b> ·
      الأهلية: <b>${record.eligible ? 'مؤهل' : esc(record.eligibilityReason)}</b>
    </p>
    <div class="field"><label>ملاحظة المراجعة (تُسجَّل مع القرار)</label><textarea id="reviewNote" maxlength="500"></textarea></div>
    <div class="row">
      <button class="btn btn-primary" id="approveBtn" style="width:auto;margin:0" type="button">اعتماد ونشر</button>
      <button class="btn btn-danger" id="rejectBtn" type="button">رفض</button>
      <button class="btn btn-ghost" type="button" data-close>إلغاء</button>
    </div>
    <p class="error" id="reviewError" hidden></p>`);

  const send = async decision => {
    try {
      await api('/api/admin/content/' + encodeURIComponent(id) + '/review', {
        method: 'POST',
        body: { decision, note: $('#reviewNote').value.trim() }
      });
      closeModal();
      toast(decision === 'approve' ? 'اعتُمد السجل وأصبح متاحًا للـPublic API.' : 'رُفض السجل مع تسجيل الملاحظة.');
      render('studio');
    } catch (err) {
      setError('#reviewError', err.payload && err.payload.error === 'not_eligible'
        ? 'لا يمكن النشر: ' + (err.payload.message || 'حقوق غير مؤهلة')
        : err.message);
    }
  };
  $('#approveBtn').addEventListener('click', () => send('approve'));
  $('#rejectBtn').addEventListener('click', () => send('reject'));
}

async function renderFeedback(host) {
  const params = new URLSearchParams({ page: String(state.feedbackPage), limit: '20' });
  if (state.feedbackGame) params.set('game', state.feedbackGame);
  const { data } = await api('/api/admin/feedback?' + params.toString());
  const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);

  const rows = data.feedback.length ? data.feedback.map(f => `<tr>
      <td>${esc(gameName(f.gameId))}</td>
      <td title="${f.rating} من ٥">${esc(stars(f.rating))}</td>
      <td>${esc(f.comment || '—')}</td>
      <td><span class="pill ${f.reviewStatus === 'visible' ? 'ok' : f.reviewStatus === 'hidden' ? 'warn' : 'muted'}">${esc(FEEDBACK_LABELS[f.reviewStatus] || f.reviewStatus)}</span></td>
      <td>${fmtDate(f.createdAt)}</td>
      <td class="row" style="gap:4px">
        <button class="btn btn-sm btn-ghost" data-fb="${esc(f.id)}" data-status="hidden" type="button">إخفاء</button>
        <button class="btn btn-sm btn-ghost" data-fb="${esc(f.id)}" data-status="archived" type="button">أرشفة</button>
        <button class="btn btn-sm" data-fb="${esc(f.id)}" data-status="visible" type="button">إظهار</button>
      </td>
    </tr>`).join('') : '<tr><td colspan="6" class="muted">لا تقييمات بعد.</td></tr>';

  const pages = Math.max(1, Math.ceil(data.total / data.limit));

  host.innerHTML = `
    <h1 class="page-title">تقييمات المستخدمين</h1>
    <p class="page-sub">النجوم والتعليقات الاختيارية، بلا حذف تلقائي</p>
    <div class="filters">
      <label>اللعبة
        <select id="fbGame"><option value="">كل الألعاب</option>
          ${GAMES.map(id => `<option value="${id}" ${state.feedbackGame === id ? 'selected' : ''}>${esc(gameName(id))}</option>`).join('')}
        </select>
      </label>
    </div>
    <div class="card">
      <div class="table-wrap"><table>
        <thead><tr><th>اللعبة</th><th>التقييم</th><th>التعليق</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <div class="pager">
        <button class="btn btn-sm btn-ghost" id="fbPrev" ${data.page <= 1 ? 'disabled' : ''} type="button">السابق</button>
        <span class="muted">صفحة ${fmtNum(data.page)} من ${fmtNum(pages)} · ${fmtNum(data.total)} تقييم</span>
        <button class="btn btn-sm btn-ghost" id="fbNext" ${data.page >= pages ? 'disabled' : ''} type="button">التالي</button>
      </div>
    </div>`;

  host.querySelector('#fbGame').addEventListener('change', e => { state.feedbackGame = e.target.value; state.feedbackPage = 1; render('feedback'); });
  host.querySelector('#fbPrev').addEventListener('click', () => { state.feedbackPage = Math.max(1, state.feedbackPage - 1); render('feedback'); });
  host.querySelector('#fbNext').addEventListener('click', () => { state.feedbackPage += 1; render('feedback'); });
  host.querySelectorAll('[data-fb]').forEach(btn => btn.addEventListener('click', async () => {
    try {
      await api('/api/admin/feedback/' + encodeURIComponent(btn.dataset.fb), { method: 'POST', body: { status: btn.dataset.status } });
      toast('حُدّثت حالة التقييم.');
      render('feedback');
    } catch (err) { toast('تعذّر التحديث: ' + err.message); }
  }));
}

async function renderSettings(host) {
  const { settings } = await api('/api/admin/settings');
  let hidden = [];
  try { hidden = JSON.parse(settings.hidden_games || '[]'); } catch (e) { hidden = []; }

  host.innerHTML = `
    <h1 class="page-title">إدارة الموقع</h1>
    <p class="page-sub">إعدادات محددة فقط؛ لا تعديل ملفات ولا كود تنفيذي</p>
    <div class="card">
      <form id="settingsForm">
        <div class="field"><label>اسم المنصة</label><input name="platform_name" maxlength="80" value="${esc(settings.platform_name || 'MaktabaPlay')}"></div>
        <div class="field"><label>نص الإعلان (نص عادي فقط)</label><textarea name="announcement_text" maxlength="300">${esc(settings.announcement_text || '')}</textarea></div>
        <div class="grid-2">
          <div class="field"><label>إظهار الإعلان</label>
            <select name="announcement_visible">
              <option value="1" ${settings.announcement_visible === '1' ? 'selected' : ''}>ظاهر</option>
              <option value="0" ${settings.announcement_visible !== '1' ? 'selected' : ''}>مخفي</option>
            </select>
          </div>
          <div class="field"><label>نمط الإعلان</label>
            <select name="announcement_tone">
              ${['info', 'warn', 'success'].map(t => `<option value="${t}" ${settings.announcement_tone === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field"><label>تفعيل التقييمات</label>
          <select name="feedback_enabled">
            <option value="1" ${settings.feedback_enabled !== '0' ? 'selected' : ''}>مفعّلة</option>
            <option value="0" ${settings.feedback_enabled === '0' ? 'selected' : ''}>معطّلة</option>
          </select>
        </div>
        <fieldset style="border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:12px">
          <legend class="muted" style="font-size:12.5px">الألعاب المخفية</legend>
          ${GAMES.map(id => `<label style="display:inline-flex;gap:6px;align-items:center;margin:4px 10px 4px 0;font-size:13px">
            <input type="checkbox" name="hidden" value="${id}" ${hidden.includes(id) ? 'checked' : ''} style="width:auto;margin:0"> ${esc(gameName(id))}
          </label>`).join('')}
        </fieldset>
        <button class="btn btn-primary" style="width:auto" type="submit">حفظ الإعدادات</button>
        <p class="error" id="settingsError" hidden></p>
      </form>
    </div>`;

  $('#settingsForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    const selected = Array.from(form.querySelectorAll('input[name="hidden"]:checked')).map(el => el.value);
    try {
      await api('/api/admin/settings', {
        method: 'PUT',
        body: {
          platform_name: form.platform_name.value.trim(),
          announcement_text: form.announcement_text.value.trim(),
          announcement_visible: form.announcement_visible.value === '1',
          announcement_tone: form.announcement_tone.value,
          feedback_enabled: form.feedback_enabled.value === '1',
          hidden_games: selected
        }
      });
      toast('حُفظت الإعدادات.');
    } catch (err) {
      setError('#settingsError', err.message);
    }
  });
}

/* ── modal ── */
let modalEl = null;
function openModal(html) {
  closeModal();
  modalEl = document.createElement('div');
  modalEl.className = 'modal-backdrop';
  modalEl.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(modalEl);
  modalEl.addEventListener('click', event => {
    if (event.target === modalEl || event.target.closest('[data-close]')) closeModal();
  });
  document.addEventListener('keydown', onModalKey);
  const focusable = modalEl.querySelector('input, select, textarea, button');
  if (focusable) focusable.focus();
}
function onModalKey(event) {
  if (event.key === 'Escape') closeModal();
}
function closeModal() {
  if (!modalEl) return;
  modalEl.remove();
  modalEl = null;
  document.removeEventListener('keydown', onModalKey);
}

boot();
