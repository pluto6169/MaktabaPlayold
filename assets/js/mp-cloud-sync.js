/* ============================================================
   MaktabaPlay — Cloud Sync (MPCloudSync)
   طبقة واحدة مشتركة تُغذّي الـWorker من MPProgress وMPLearner
   دون تغيير منطق الألعاب أو حساب XP.

   - طابور محلي دائم (localStorage) يتحمل انقطاع الشبكة.
   - لا يُرسل شيء بلا موافقة صريحة على مشاركة بيانات التعلم.
   - معرّفات فريدة + دفعات + منع تكرار على الخادم.
   - عند تعطيل apiUrl يعمل الموقع كما هو بلا أي اتصال.
   ============================================================ */
(function () {
  'use strict';

  var QUEUE_KEY = 'maktabaplay.sync.v1';
  var VISITOR_KEY = 'maktabaplay.visitor.v1';
  var CONSENT_KEY = 'maktabaplay.consent.v1';
  var DELETE_TOKEN_KEY = 'maktabaplay.deleteToken.v1';
  var MAX_SESSIONS = 200;
  var MAX_ATTEMPTS = 400;
  var MAX_BACKOFF_MS = 5 * 60 * 1000;

  var state = {
    sessions: [],
    attempts: [],
    lastSyncAt: 0,
    lastError: '',
    failures: 0,
    flushing: false,
    timer: null
  };

  function cfg() { return window.MPBackendConfig || {}; }
  function apiBase() { return String(cfg().apiUrl || '').replace(/\/+$/, ''); }
  function enabled() { return !!apiBase(); }

  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (e) { return fallback; }
  }
  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }

  function loadQueue() {
    var q = readJson(QUEUE_KEY, null);
    if (!q) return;
    state.sessions = Array.isArray(q.sessions) ? q.sessions.slice(-MAX_SESSIONS) : [];
    state.attempts = Array.isArray(q.attempts) ? q.attempts.slice(-MAX_ATTEMPTS) : [];
    state.lastSyncAt = Number(q.lastSyncAt) || 0;
    state.lastError = String(q.lastError || '');
  }
  function saveQueue() {
    writeJson(QUEUE_KEY, {
      v: 1,
      sessions: state.sessions.slice(-MAX_SESSIONS),
      attempts: state.attempts.slice(-MAX_ATTEMPTS),
      lastSyncAt: state.lastSyncAt,
      lastError: state.lastError
    });
  }

  function randomId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    } catch (e) { /* fallback */ }
    var bytes = new Uint8Array(16);
    try { window.crypto.getRandomValues(bytes); } catch (e) { /* fallback */ }
    var out = '';
    for (var i = 0; i < bytes.length; i++) out += ('0' + bytes[i].toString(16)).slice(-2);
    return 'v-' + out + '-' + Date.now().toString(36);
  }

  function visitorId() {
    var existing = '';
    try { existing = localStorage.getItem(VISITOR_KEY) || ''; } catch (e) { existing = ''; }
    if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) return existing;
    var id = randomId().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
    try { localStorage.setItem(VISITOR_KEY, id); } catch (e) { /* لا مانع */ }
    return id;
  }

  /* سرّ حذف بيانات هذا الجهاز: يُرسل مرة عند إنشاء الزائر وتُحفظ بصمته على الخادم */
  function deleteToken() {
    var existing = '';
    try { existing = localStorage.getItem(DELETE_TOKEN_KEY) || ''; } catch (e) { existing = ''; }
    if (/^[A-Za-z0-9_-]{32,128}$/.test(existing)) return existing;
    var token = randomId().replace(/[^A-Za-z0-9_-]/g, '');
    if (token.length < 32) token = (token + randomId().replace(/[^A-Za-z0-9_-]/g, '')).slice(0, 64);
    token = token.slice(0, 64);
    try { localStorage.setItem(DELETE_TOKEN_KEY, token); } catch (e) { /* لا مانع */ }
    return token;
  }

  function consent() {
    try { return localStorage.getItem(CONSENT_KEY) || ''; } catch (e) { return ''; }
  }
  function hasConsent() { return consent() === 'granted'; }

  function post(path, body) {
    return fetch(apiBase() + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
      keepalive: true
    });
  }

  /* ── تسجيل الأحداث في الطابور ── */
  function enqueueSession(info, result) {
    if (!enabled() || !hasConsent() || !info) return;
    var gameId = info.gameId || info.game;
    if (!gameId) return;
    var sessionId = String(info.sessionId || result && result.sessionId || randomId());
    if (state.sessions.some(function (s) { return s.id === sessionId; })) return;
    var durationMs = Math.max(0, Math.round(Number(info.durationSeconds || 0) * 1000));
    var endedAt = new Date().toISOString();
    var startedAt = durationMs ? new Date(Date.now() - durationMs).toISOString() : null;
    state.sessions.push({
      id: sessionId,
      gameId: gameId,
      startedAt: startedAt,
      endedAt: endedAt,
      score: Math.max(0, Math.round(Number(info.score) || 0)),
      correct: Math.max(0, Math.round(Number(info.correct) || 0)),
      total: Math.max(0, Math.round(Number(info.total != null ? info.total : info.attempts) || 0)),
      wrong: Math.max(0, Math.round(Number(info.wrong) || 0)),
      difficulty: info.level == null ? null : Math.max(1, Math.round(Number(info.level) || 1)),
      durationMs: durationMs,
      resultType: info.resultType || (result && result.resultType) || 'accuracy',
      /* XP للعرض فقط: الخادم لا يعتمده مصدرًا لإجمالي اللاعب */
      xp: Math.max(0, Math.round(Number(result && result.xp) || 0))
    });
    saveQueue();
    schedule(1200);
  }

  function enqueueAttempt(event) {
    if (!enabled() || !hasConsent() || !event || !event.gameId) return;
    var attemptId = String(event.attemptId
      || (event.sessionId && event.challengeId ? event.sessionId + '|' + event.challengeId : '')
      || randomId());
    if (state.attempts.some(function (a) { return a.id === attemptId; })) return;
    var outcome = event.abandoned ? 'abandoned' : event.timeout ? 'timeout' : (event.correct ? 'correct' : 'wrong');
    state.attempts.push({
      id: attemptId,
      sessionId: event.sessionId ? String(event.sessionId) : null,
      gameId: String(event.gameId),
      challengeId: event.challengeId ? String(event.challengeId).slice(0, 120) : null,
      conceptIds: Array.isArray(event.conceptIds) ? event.conceptIds.slice(0, 20).map(String) : [],
      skillIds: Array.isArray(event.skillIds) ? event.skillIds.slice(0, 20).map(String) : [],
      objectiveIds: Array.isArray(event.objectiveIds) ? event.objectiveIds.slice(0, 20).map(String) : [],
      result: outcome,
      difficulty: Math.max(1, Math.min(10, Math.round(Number(event.difficulty) || 1))),
      /* لا يُرسل timeMs كنص حر؛ مدة فقط، ولا misconception */
      durationMs: Math.max(0, Math.round(Number(event.timeMs) || 0)),
      at: new Date(Number(event.at) || Date.now()).toISOString()
    });
    saveQueue();
    schedule(2500);
  }

  /* ── الإرسال ── */
  function schedule(delay) {
    if (!enabled() || !hasConsent()) return;
    if (state.timer) return;
    state.timer = setTimeout(function () { state.timer = null; flush(); }, delay || 2000);
  }

  function backoff() {
    var base = Math.min(MAX_BACKOFF_MS, 15000 * Math.pow(2, Math.min(6, state.failures)));
    return base;
  }

  function flush() {
    if (!enabled() || !hasConsent() || state.flushing) return Promise.resolve(status());
    if (!state.sessions.length && !state.attempts.length) return Promise.resolve(status());
    state.flushing = true;
    var id = visitorId();
    var batchSessions = state.sessions.slice(0, Math.max(1, Number(cfg().syncBatchSize) || 25));
    var batchAttempts = state.attempts.slice(0, 50);

    /* الترتيب مهم: الجلسات أولًا ثم محاولاتها. لو أُرسل الاثنان معًا
       لَرُفضت محاولة تصل قبل جلستها؛ لذلك الإرسال متتابع لا متوازٍ. */
    var chain = Promise.resolve();
    if (batchSessions.length) {
      chain = chain.then(function () {
        return post('/api/events/sessions', { visitorId: id, events: batchSessions }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          state.sessions = state.sessions.filter(function (s) { return batchSessions.indexOf(s) < 0; });
        });
      });
    }
    if (batchAttempts.length) {
      chain = chain.then(function () {
        return post('/api/events/attempts', { visitorId: id, events: batchAttempts }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          /* retry = محاولات لم تُسجَّل جلستها بعد؛ تبقى في الطابور بلا فقدان */
          return res.json().catch(function () { return {}; }).then(function (data) {
            var retry = data && Array.isArray(data.retry) ? data.retry.map(String) : [];
            state.attempts = state.attempts.filter(function (a) {
              return batchAttempts.indexOf(a) < 0 || retry.indexOf(String(a.id)) > -1;
            });
          });
        });
      });
    }

    return chain.then(function () {
      state.failures = 0;
      state.lastError = '';
      state.lastSyncAt = Date.now();
      saveQueue();
      state.flushing = false;
      if (state.sessions.length || state.attempts.length) schedule(4000);
      return status();
    }).catch(function (error) {
      state.flushing = false;
      state.failures += 1;
      state.lastError = String(error && error.message || error);
      saveQueue();
      if (/HTTP 403/.test(state.lastError)) {
        try { localStorage.setItem(CONSENT_KEY, 'denied'); } catch (e) { }
        state.sessions = [];
        state.attempts = [];
        saveQueue();
        return status();
      }
      schedule(backoff());
      return status();
    });
  }

  function setConsent(granted) {
    try { localStorage.setItem(CONSENT_KEY, granted ? 'granted' : 'denied'); } catch (e) { }
    if (!enabled()) return Promise.resolve(status());
    var id = visitorId();
    return post('/api/consent', { visitorId: id, granted: !!granted, deleteToken: deleteToken() })
      .catch(function () { return null; })
      .then(function () {
        if (granted) {
          return post('/api/visitors', { visitorId: id, consent: true, deleteToken: deleteToken() }).catch(function () { return null; });
        }
        state.sessions = [];
        state.attempts = [];
        saveQueue();
        return null;
      })
      .then(function () { return granted ? flush() : status(); });
  }

  function eraseServerData() {
    if (!enabled()) return Promise.resolve({ ok: false, reason: 'disabled' });
    return fetch(apiBase() + '/api/visitors/' + encodeURIComponent(visitorId()), {
      method: 'DELETE', credentials: 'omit',
      headers: { 'x-visitor-token': deleteToken() }
    }).then(function (res) {
      state.sessions = [];
      state.attempts = [];
      saveQueue();
      return { ok: res.ok };
    }).catch(function (e) { return { ok: false, reason: String(e && e.message || e) }; });
  }

  function status() {
    return {
      enabled: enabled(),
      consent: consent() || 'unknown',
      pending: state.sessions.length + state.attempts.length,
      pendingSessions: state.sessions.length,
      pendingAttempts: state.attempts.length,
      lastSyncAt: state.lastSyncAt,
      lastError: state.lastError,
      visitorId: visitorId()
    };
  }

  /* ── ربط الطبقتين المشتركتين دون تغيير سلوكهما ── */
  function wrapProgress() {
    var P = window.MPProgress;
    if (!P || typeof P.recordResult !== 'function' || P.__mpCloudWrapped) return;
    var original = P.recordResult;
    P.recordResult = function (info) {
      var result = original.apply(this, arguments);
      try { enqueueSession(info, result); } catch (e) { /* الشبكة لا تكسر اللعبة */ }
      return result;
    };
    P.__mpCloudWrapped = true;
  }

  function wrapLearner() {
    var L = window.MPLearner;
    if (!L || typeof L.recordAttempt !== 'function' || L.__mpCloudWrapped) return;
    var original = L.recordAttempt;
    L.recordAttempt = function (event) {
      var result = original.apply(this, arguments);
      try { enqueueAttempt(event); } catch (e) { /* الشبكة لا تكسر اللعبة */ }
      return result;
    };
    L.__mpCloudWrapped = true;
  }

  function wrapAll() { wrapProgress(); wrapLearner(); }

  /* ── واجهة الموافقة (اختيارية وغير معطِّلة للعب) ── */
  function mountConsent(container) {
    var host = typeof container === 'string' ? document.querySelector(container) : container;
    if (!host || !enabled()) return null;
    var current = consent();
    host.innerHTML = '';
    var card = document.createElement('div');
    card.className = 'mp-consent';
    card.innerHTML = [
      '<div class="mp-consent__text">',
      '<b>مشاركة بيانات التعلم (اختيارية)</b>',
      '<p>يمكنك مشاركة نتائجك ومحاولاتك بصورة مجهولة لتحسين الألعاب والمحتوى. لا نرسل اسمك ولا بريدك، ولا نمنعك من اللعب إذا رفضت.</p>',
      '</div>',
      '<div class="mp-consent__actions">',
      '<button type="button" class="mp-consent__btn mp-consent__btn--primary" data-consent="grant">أوافق على المشاركة المجهولة</button>',
      '<button type="button" class="mp-consent__btn" data-consent="deny">لا، شكرًا</button>',
      '<button type="button" class="mp-consent__btn mp-consent__btn--ghost" data-consent="erase">حذف بياناتي من الخادم</button>',
      '</div>',
      '<p class="mp-consent__state" role="status"></p>'
    ].join('');
    host.appendChild(card);

    var stateEl = card.querySelector('.mp-consent__state');
    function paint() {
      var s = status();
      var label = s.consent === 'granted'
        ? 'المشاركة مفعّلة' + (s.pending ? ' · ' + s.pending + ' حدث في انتظار الإرسال' : ' · كل شيء مُرسل')
        : s.consent === 'denied' ? 'المشاركة متوقفة — يُحفظ تقدمك على جهازك فقط' : 'لم تقرر بعد';
      stateEl.textContent = label;
    }
    paint();

    card.addEventListener('click', function (event) {
      var btn = event.target.closest('[data-consent]');
      if (!btn) return;
      var action = btn.getAttribute('data-consent');
      if (action === 'erase') {
        eraseServerData().then(function (res) {
          stateEl.textContent = res.ok ? 'حُذفت البيانات المرتبطة بهذا المتصفح من الخادم.' : 'تعذّر الحذف الآن.';
        });
        return;
      }
      btn.disabled = true;
      setConsent(action === 'grant').then(function () { paint(); btn.disabled = false; });
    });
    return card;
  }

  /* موافقة اختيارية في مكان واحد واضح (لوحة تعلّمي) بلا إزعاج */
  function autoMountConsent() {
    if (!enabled()) return;
    var explicit = document.querySelector('[data-mp-consent]');
    if (explicit) { mountConsent(explicit); return; }
    if (!/my-learning\.html$/i.test(location.pathname)) return;
    if (document.querySelector('.mp-consent')) return;
    var host = document.createElement('div');
    host.className = 'container';
    host.style.marginTop = '18px';
    var footer = document.querySelector('footer');
    if (footer && footer.parentNode) footer.parentNode.insertBefore(host, footer);
    else document.body.appendChild(host);
    mountConsent(host);
  }

  loadQueue();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { wrapAll(); autoMountConsent(); });
  } else {
    wrapAll();
    autoMountConsent();
  }
  window.addEventListener('online', function () { state.failures = 0; flush(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });

  window.MPCloudSync = {
    enabled: enabled,
    status: status,
    flush: flush,
    consent: consent,
    hasConsent: hasConsent,
    setConsent: setConsent,
    eraseServerData: eraseServerData,
    visitorId: visitorId,
    mountConsent: mountConsent,
    _queue: state
  };
})();
