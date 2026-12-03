/* ============================================================
   MaktabaPlay — Game feedback widget (optional)
   نجوم 1–5 + تعليق اختياري، تُرسل مرة واحدة لكل جلسة.
   لا تعطّل زر إعادة اللعب ولا تفرض التقييم.
   ============================================================ */
(function () {
  'use strict';

  var DONE_PREFIX = 'maktabaplay.feedback.';

  function apiBase() {
    var cfg = window.MPBackendConfig || {};
    return String(cfg.apiUrl || '').replace(/\/+$/, '');
  }
  function enabled() {
    var cfg = window.MPBackendConfig || {};
    return !!apiBase() && cfg.feedbackEnabled !== false;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  /* جلسة الصفحة: تُستخدم عند غياب sessionId من اللعبة، فتُتاح الفرصة
     مرة واحدة لكل تحميل صفحة بدل قفل التقييم إلى الأبد. */
  var pageSession = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function sessionKey(gameId, sessionId) {
    return DONE_PREFIX + gameId + '.' + (sessionId || pageSession);
  }
  function alreadySent(gameId, sessionId) {
    try { return localStorage.getItem(sessionKey(gameId, sessionId)) === '1'; } catch (e) { return false; }
  }
  function markSent(gameId, sessionId) {
    try { localStorage.setItem(sessionKey(gameId, sessionId), '1'); } catch (e) { /* private mode */ }
  }
  function visitorId() {
    if (window.MPCloudSync && typeof window.MPCloudSync.visitorId === 'function') {
      return window.MPCloudSync.hasConsent() ? window.MPCloudSync.visitorId() : '';
    }
    return '';
  }

  function mount(container, options) {
    var host = typeof container === 'string' ? document.querySelector(container) : container;
    var opts = options || {};
    if (!host || !enabled() || !opts.gameId) return null;
    if (alreadySent(opts.gameId, opts.sessionId)) return null;

    var wrap = document.createElement('div');
    wrap.className = 'mp-feedback';
    var rating = 0;

    wrap.innerHTML = [
      '<p class="mp-feedback__title">كيف كانت تجربتك؟ <small>(اختياري)</small></p>',
      '<div class="mp-feedback__stars" role="radiogroup" aria-label="تقييم اللعبة من 1 إلى 5" aria-describedby="mpFbStarsHelp">',
      [1, 2, 3, 4, 5].map(function (n) {
        return '<button type="button" class="mp-feedback__star" role="radio" aria-checked="false" tabindex="' + (n === 1 ? '0' : '-1') + '" aria-label="' + n + ' من 5" data-star="' + n + '">★</button>';
      }).join(''),
      '</div>',
      '<p id="mpFbStarsHelp" class="mp-feedback__hint">استخدم الأسهم أو Home/End لاختيار عدد النجوم، ثم Enter للتأكيد.</p>',
      '<label class="mp-feedback__label" for="mpFbComment">ملاحظة قصيرة (اختياري)</label>',
      '<textarea id="mpFbComment" class="mp-feedback__comment" maxlength="500" rows="2" placeholder="ما الذي ساعدك أو أربكك؟"></textarea>',
      '<div class="mp-feedback__actions">',
      '<button type="button" class="mp-btn mp-btn--gold" data-send disabled>أرسل التقييم</button>',
      '<span class="mp-feedback__status" role="status"></span>',
      '</div>'
    ].join('');
    host.appendChild(wrap);

    var stars = Array.prototype.slice.call(wrap.querySelectorAll('[data-star]'));
    var sendBtn = wrap.querySelector('[data-send]');
    var statusEl = wrap.querySelector('.mp-feedback__status');
    var comment = wrap.querySelector('#mpFbComment');

    function paintStars(focusRating) {
      stars.forEach(function (btn) {
        var value = Number(btn.getAttribute('data-star'));
        var on = value <= rating;
        btn.classList.toggle('is-on', on);
        btn.setAttribute('aria-checked', value === rating ? 'true' : 'false');
        /* Tab يدخل المجموعة مرة واحدة، والأسهم تتنقل داخلها */
        btn.setAttribute('tabindex', value === (rating || 1) ? '0' : '-1');
        if (focusRating && value === rating) btn.focus();
      });
      sendBtn.disabled = !rating;
    }
    stars.forEach(function (btn) {
      btn.addEventListener('click', function () {
        rating = Number(btn.getAttribute('data-star'));
        paintStars();
      });
      btn.addEventListener('keydown', function (event) {
        var current = Number(btn.getAttribute('data-star'));
        var next = null;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = Math.min(5, current + 1);
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = Math.max(1, current - 1);
        else if (event.key === 'Home') next = 1;
        else if (event.key === 'End') next = 5;
        if (next == null) return;
        event.preventDefault();
        rating = next;
        paintStars(true);
      });
    });

    sendBtn.addEventListener('click', function () {
      if (!rating) return;
      sendBtn.disabled = true;
      statusEl.textContent = 'جارٍ الإرسال…';
      var payload = {
        gameId: opts.gameId,
        page: opts.page || location.pathname,
        rating: rating,
        comment: String(comment.value || '').slice(0, 500),
        sessionId: opts.sessionId || pageSession
      };
      var vid = visitorId();
      if (vid) payload.visitorId = vid;

      fetch(apiBase() + '/api/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'omit'
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (res.ok) return data;
          throw new Error(data && data.error === 'duplicate_feedback' ? 'سُجّل تقييم هذه الجلسة بالفعل.' : 'تعذّر الإرسال.');
        });
      }).then(function () {
        markSent(opts.gameId, opts.sessionId);
        wrap.innerHTML = '<p class="mp-feedback__title">شكرًا لملاحظتك — تُقرأ فعليًا وتؤثر في التطوير.</p>';
      }).catch(function (error) {
        statusEl.textContent = error.message || 'تعذّر الإرسال.';
        sendBtn.disabled = false;
      });
    });

    return wrap;
  }

  function mountAll(root) {
    var scope = root && root.querySelectorAll ? root : document;
    var slots = scope.querySelectorAll('[data-mp-feedback]');
    Array.prototype.forEach.call(slots, function (slot) {
      mount(slot, {
        gameId: slot.getAttribute('data-game') || '',
        sessionId: slot.getAttribute('data-session') || '',
        page: location.pathname
      });
    });
  }

  /* حقن التنسيق مرة واحدة من مسار السكربت (يعمل من صفحات games/ أيضًا) */
  function injectStyles() {
    if (document.getElementById('mpBackendStyles')) return;
    var script = document.currentScript;
    if (!script) return;
    var href = new URL('../css/mp-backend.css', script.src).href;
    var link = document.createElement('link');
    link.id = 'mpBackendStyles';
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }
  injectStyles();

  window.MPFeedback = { mount: mount, mountAll: mountAll, enabled: enabled };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mountAll(); });
  else mountAll();
})();
