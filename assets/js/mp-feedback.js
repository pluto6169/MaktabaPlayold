/* ============================================================
   MaktabaPlay — Game feedback widget (optional)
   نجوم 1–5 + تعليق اختياري، تُرسل مرة واحدة لكل جلسة.
   لا تعطّل زر إعادة اللعب ولا تفرض التقييم.
   ============================================================ */
(function () {
  'use strict';

  var DONE_PREFIX = 'maktabaplay.feedback.';
  /* سرّ حذف التقييم: يُسلَّم مرة واحدة عند الإرسال ويبقى على هذا الجهاز فقط.
     المفتاح يحمل معرّف اللعبة، فتُعرف أسرار هذه اللعبة وحدها بعد تحديث الصفحة. */
  var TOKEN_PREFIX = 'maktabaplay.feedback.token.';

  function apiBase() {
    var cfg = window.MPBackendConfig || {};
    return String(cfg.apiUrl || '').replace(/\/+$/, '');
  }
  function enabled() {
    var cfg = window.MPBackendConfig || {};
    return !!apiBase() && cfg.feedbackEnabled !== false;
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

  function tokenKey(gameId, id) {
    return TOKEN_PREFIX + String(gameId || '') + '.' + String(id || '');
  }
  function saveToken(gameId, id, token) {
    if (!gameId || !id || !token) return;
    try { localStorage.setItem(tokenKey(gameId, id), String(token)); } catch (e) { /* private mode */ }
  }
  function dropToken(gameId, id) {
    try { localStorage.removeItem(tokenKey(gameId, id)); } catch (e) { /* private mode */ }
  }
  /* أسرار الحذف المحفوظة لهذه اللعبة: تبقى بعد تحديث الصفحة، فتبقى إمكانية
     حذف تقييم أُرسل سابقًا بدل أن يبقى السرّ بلا واجهة. */
  function storedTokens(gameId) {
    var prefix = tokenKey(gameId, '');
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i += 1) {
        var key = localStorage.key(i);
        if (!key || key.indexOf(prefix) !== 0) continue;
        var id = key.slice(prefix.length);
        var token = localStorage.getItem(key);
        if (id && token) out.push({ id: id, token: String(token) });
      }
    } catch (e) { /* private mode */ }
    return out;
  }

  function deleteRating(id, token) {
    return fetch(apiBase() + '/api/feedback/' + encodeURIComponent(id), {
      method: 'DELETE',
      headers: { 'x-feedback-token': token },
      credentials: 'omit'
    }).then(function (res) {
      /* 404: لم يبق على الخادم شيء، فلا معنى لإبقاء السرّ على الجهاز */
      if (res.ok || res.status === 404) return true;
      throw new Error(res.status === 403 ? 'تعذّر التحقق من ملكية هذا التقييم.' : 'تعذّر الحذف.');
    });
  }

  /* كل تقييمات هذا المتصفح — معرّفات فقط، بلا أسرار (لواجهة «إدارة بياناتي») */
  function stored() {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i += 1) {
        var key = localStorage.key(i);
        if (!key || key.indexOf(TOKEN_PREFIX) !== 0) continue;
        var rest = key.slice(TOKEN_PREFIX.length);
        var dot = rest.indexOf('.');
        if (dot < 1) continue;
        if (!localStorage.getItem(key)) continue;
        out.push({ gameId: rest.slice(0, dot), id: rest.slice(dot + 1) });
      }
    } catch (e) { /* private mode */ }
    return out.sort(function (a, b) {
      if (a.gameId !== b.gameId) return a.gameId < b.gameId ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
  }
  /* حذف تقييم محفوظ: لا يُمسح السرّ إلا بعد نجاح الخادم أو 404 */
  function remove(gameId, id) {
    var token = '';
    try { token = localStorage.getItem(tokenKey(gameId, id)) || ''; } catch (e) { token = ''; }
    if (!token) return Promise.resolve({ ok: false, reason: 'no-token' });
    return deleteRating(id, token).then(function () {
      dropToken(gameId, id);
      return { ok: true };
    }, function (error) {
      return { ok: false, reason: (error && error.message) || 'delete-failed' };
    });
  }

  function deleteLabel(count) {
    return count === 1 ? 'احذف تقييمي السابق' : 'احذف تقييماتي السابقة (' + count + ')';
  }

  /* بطاقة حذف التقييمات السابقة: تظهر ما دام سرّها محفوظًا على الجهاز */
  function renderPrevious(wrap, gameId) {
    var tokens = storedTokens(gameId);
    var block = wrap.querySelector('[data-previous]');
    if (!tokens.length) {
      if (block) block.parentNode.removeChild(block);
      return;
    }
    if (!block) {
      block = document.createElement('div');
      block.className = 'mp-feedback__previous';
      block.setAttribute('data-previous', '');
      wrap.appendChild(block);
    }
    block.innerHTML = [
      '<p class="mp-feedback__note">هذا الجهاز يحفظ سرّ حذف تقييم أرسلته سابقًا لهذه اللعبة. الحذف فوري وبلا حساب.</p>',
      '<div class="mp-feedback__actions">',
      '<button type="button" class="mp-btn mp-feedback__delete" data-delete-previous></button>',
      '<span class="mp-feedback__status" role="status"></span>',
      '</div>'
    ].join('');

    var btn = block.querySelector('[data-delete-previous]');
    var status = block.querySelector('.mp-feedback__status');
    btn.textContent = deleteLabel(tokens.length);

    btn.addEventListener('click', function () {
      btn.disabled = true;
      status.textContent = 'جارٍ الحذف…';
      Promise.all(tokens.map(function (entry) {
        return deleteRating(entry.id, entry.token).then(function () {
          dropToken(gameId, entry.id);
          return true;
        }, function () { return false; });
      })).then(function (outcomes) {
        var failed = outcomes.filter(function (ok) { return !ok; }).length;
        if (!failed) {
          block.innerHTML = '<p class="mp-feedback__note">حُذف تقييمك السابق من الخادم.</p>';
          return;
        }
        btn.disabled = false;
        btn.textContent = deleteLabel(storedTokens(gameId).length);
        status.textContent = failed === outcomes.length ? 'تعذّر الحذف.' : 'حُذف بعض التقييمات وتعذّر بعضها.';
      });
    });
  }

  function mount(container, options) {
    var host = typeof container === 'string' ? document.querySelector(container) : container;
    var opts = options || {};
    if (!host || !enabled() || !opts.gameId) return null;
    /* جلسة سُجّل تقييمها ولا سرّ محفوظ لها: لا شيء نعرضه */
    if (alreadySent(opts.gameId, opts.sessionId) && !storedTokens(opts.gameId).length) return null;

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
      '<p class="mp-feedback__note">بالضغط على «أرسل التقييم» تُرسَل النجوم والتعليق إلى خادم MaktabaPlay فورًا. الإرسال مستقل عن موافقتك على مشاركة جلسات التعلّم: بدون موافقة تُرسَل النجوم والتعليق فقط، بلا اسم ولا معرّف زائر.</p>',
      '<div class="mp-feedback__actions">',
      '<button type="button" class="mp-btn mp-btn--gold" data-send disabled>أرسل التقييم</button>',
      '<span class="mp-feedback__status" role="status"></span>',
      '</div>'
    ].join('');
    host.appendChild(wrap);
    /* تقييم أُرسل في زيارة سابقة على هذا الجهاز: نُبقي باب الحذف مفتوحًا */
    renderPrevious(wrap, opts.gameId);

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

    /* بعد الإرسال: رسالة شكر + حذف ذاتي فوري بسرّ التقييم */
    function showSent(id, token) {
      wrap.innerHTML = [
        '<p class="mp-feedback__title">شكرًا لملاحظتك — تُقرأ فعليًا وتؤثر في التطوير.</p>',
        '<p class="mp-feedback__note">حُفظت النجوم والتعليق على خادم المنصة. يمكنك حذفها الآن، بلا حاجة إلى حساب.</p>',
        '<div class="mp-feedback__actions">',
        (id ? '<button type="button" class="mp-btn mp-feedback__delete" data-delete>احذف تقييمي</button>' : ''),
        '<span class="mp-feedback__status" role="status"></span>',
        '</div>'
      ].join('');
      var deleteBtn = wrap.querySelector('[data-delete]');
      var note = wrap.querySelector('.mp-feedback__status');
      if (!deleteBtn) return;
      deleteBtn.addEventListener('click', function () {
        deleteBtn.disabled = true;
        note.textContent = 'جارٍ الحذف…';
        deleteRating(id, token || '').then(function () {
          dropToken(opts.gameId, id);
          wrap.innerHTML = '<p class="mp-feedback__title">حُذف تقييمك من الخادم.</p>';
        }).catch(function (error) {
          deleteBtn.disabled = false;
          note.textContent = error.message || 'تعذّر الحذف.';
        });
      });
    }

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
          if (res.ok) return data || {};
          throw new Error(data && data.error === 'duplicate_feedback' ? 'سُجّل تقييم هذه الجلسة بالفعل.' : 'تعذّر الإرسال.');
        });
      }).then(function (data) {
        markSent(opts.gameId, opts.sessionId);
        saveToken(opts.gameId, data.id, data.deleteToken);
        showSent(data.id, data.deleteToken);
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

  window.MPFeedback = {
    mount: mount,
    mountAll: mountAll,
    enabled: enabled,
    stored: stored,
    remove: remove
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mountAll(); });
  else mountAll();
})();
