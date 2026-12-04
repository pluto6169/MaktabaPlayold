/* ============================================================
   MaktabaPlay — Game Shell
   شاشة بدء موحّدة (Play / Tutorial / Settings) + اختيار المستوى
   والجولات + إيقاف مؤقت حقيقي + شاشة نتائج موحّدة + أفضل نتيجة.

   التهيئة من داخل اللعبة:
   MPGame.init({
     id:'detective', title:'محقق MARC21', icon:'🔍',
     tagline:'...', field:'الفهرسة الآلية',
     levels:[{id:1,label:'مبتدئ',desc:'...'}], defaultLevel:1,
     rounds:{label:'عدد القضايا', options:[5,9], default:9},
     tutorial:{...},                     // يُعرض من زر «كيف تلعب؟»
     onPlay(opts){}, onPause(){}, onResume(){},
     onRestart(){}, onNext(){}, onResults(opts){}
   });
   MPGame.results({ score, correct, total, time, level, title, note });
   ============================================================ */
(function () {
  'use strict';

  const BEST_KEY = 'maktabaplay.best.v1';
  let cfg = null;
  let paused = false;
  let started = false;
  let lastOpts = null;
  let tutorialCfg = null;
  let nativeTutorial = null;
  let startEl = null, pauseEl = null, resultsEl = null;
  let overlayDepth = 0;
  let currentSessionId = '';
  let sessionStartMs = 0;

  function newSession() {
    currentSessionId = (cfg ? cfg.id : 'game') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    sessionStartMs = Date.now();
    return currentSessionId;
  }

  /* ── أفضل النتائج ── */
  function readBests() {
    try { return JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); } catch (e) { return {}; }
  }
  function writeBests(obj) {
    try { localStorage.setItem(BEST_KEY, JSON.stringify(obj)); } catch (e) { }
  }
  function bestOf(game) {
    return readBests()[game] || { best: 0, plays: 0, correct: 0, total: 0, lastLevel: 1 };
  }
  function accuracyOf() {
    const b = bestOf(cfg.id);
    return b.total ? Math.round((b.correct / b.total) * 100) : 0;
  }

  /* ── تعليق المؤقّتات العالمية (الإيقاف المؤقت الحقيقي) ──
     نلفّ setInterval/setTimeout/requestAnimationFrame قبل تحميل كود
     اللعبة، فلا ينقضي وقت ولا تتحرك جولة أثناء شاشة الإيقاف. */
  const nativeSetInterval = window.setInterval.bind(window);
  const nativeSetTimeout = window.setTimeout.bind(window);
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const isFrozen = () => !!(paused && started);

  window.setInterval = function (fn, ms) {
    if (typeof fn !== 'function') return nativeSetInterval(fn, ms);
    return nativeSetInterval(function () {
      if (isFrozen()) return;
      return fn.apply(this, arguments);
    }, ms);
  };

  function gatedTimeout(fn, args) {
    return function () {
      if (isFrozen()) { nativeSetTimeout(gatedTimeout(fn, args), 120); return; }
      return fn.apply(null, args);
    };
  }
  window.setTimeout = function (fn, ms) {
    let args = Array.prototype.slice.call(arguments, 2);
    if (typeof fn !== 'function') return nativeSetTimeout(fn, ms);
    return nativeSetTimeout(gatedTimeout(fn, args), ms);
  };

  window.requestAnimationFrame = function (cb) {
    return nativeRaf(function (t) {
      if (isFrozen()) { window.requestAnimationFrame(cb); return; }
      return cb(t);
    });
  };

  function lock() {
    overlayDepth++;
    document.body.style.overflow = 'hidden';
  }
  function unlock() {
    overlayDepth = Math.max(0, overlayDepth - 1);
    if (!overlayDepth) document.body.style.overflow = '';
  }

  function fmt(n) { return Number(n || 0).toLocaleString('ar-EG'); }
  function icon(name, className) {
    return window.MPIcons ? window.MPIcons.svg(name, { className: className || 'mp-icon' }) : '';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  /* شارة قد تحمل اسم رمز أو Emoji؛ النص العادي يبقى نصًا مُهرَّبًا */
  function badgeIcon(value) {
    if (!value) return '';
    if (window.MPIcons) {
      const out = window.MPIcons.resolve(value);
      if (out.indexOf('<svg') === 0) return out;
    }
    return esc(value);
  }

  /* ── الهيدر ── */
  function renderHeader() {
    window.MPHeader.render({
      title: cfg.title,
      icon: cfg.icon,
      art: cfg.art || '',
      tagline: cfg.tagline,
      field: cfg.field,
      levelLabel: (cfg.levels || []).find(l => l.id === (lastLevel() || 1))?.label || 'مستوى مبتدئ',
      level: lastLevel() || 1
    });
    const best = bestOf(cfg.id).best;
    if (best) window.MPHeader.setBest(best);

    const actions = document.querySelector('.mp-header__actions');
    if (!actions) return;
    /* زر الصوت يأتي من mp-experience.js وحده (تنفيذ واحد لكل الصفحات) */
    if (document.getElementById('mpPauseBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'mpPauseBtn';
    btn.className = 'mp-icon-btn';
    btn.type = 'button';
    btn.title = 'إيقاف مؤقت (Esc)';
    btn.setAttribute('aria-label', 'إيقاف مؤقت');
    btn.innerHTML = icon('pause');
    btn.hidden = true;
    btn.addEventListener('click', () => togglePause());
    actions.insertBefore(btn, actions.querySelector('.mp-back'));
  }

  function lastLevel() {
    if (lastOpts && lastOpts.level) return lastOpts.level;
    return Number(window.MPSettings.difficulty(cfg.id, cfg.defaultLevel || 1));
  }

  /* ── مستوى/شارة ── */
  function updateLevelBadge(level) {
    const l = (cfg.levels || []).find(x => x.id === Number(level));
    if (l && window.MPHeader) window.MPHeader.setLevel(l.label, l.id);
  }

  /* ── شاشة البدء ── */
  function buildStart() {
    const settings = window.MPSettings.get();
    const levels = cfg.levels || [{ id: 1, label: 'مبتدئ', desc: 'مفاهيم أساسية' }];
    const chosen = Number(window.MPSettings.difficulty(cfg.id, cfg.defaultLevel || levels[0].id));
    const best = bestOf(cfg.id);
    const acc = best.total ? Math.round((best.correct / best.total) * 100) : 0;

    const roundsCfg = cfg.rounds;
    const roundsDefault = roundsCfg
      ? Number(window.MPSettings.rounds(cfg.id, roundsCfg.default || roundsCfg.options[0]))
      : null;

    const rootPrefix = location.pathname.includes('/games/') ? '../../' : '';
    /* الرسم اختياري: لا يُطلب ملف غلاف غير موجود (لا 404 في اللعب) */
    const artSrc = cfg.art || '';
    startEl = document.createElement('div');
    startEl.className = 'mp-overlay mp-overlay--start';
    startEl.id = 'mpStart';
    startEl.innerHTML = `
      <div class="mp-start" role="dialog" aria-modal="true" aria-label="شاشة بدء ${cfg.title}">
        <div class="mp-start__art">
          ${artSrc
            ? `<div class="mp-start__figure"><img src="${esc(artSrc)}" alt="رسم توضيحي للعبة ${esc(cfg.title)}" loading="lazy" decoding="async" onerror="this.closest('.mp-start__figure').remove()"></div>`
            : `<div class="mp-start__icon">${icon('library-building')}</div>`}
          <div class="mp-start__art-title">${cfg.title}</div>
          <div class="mp-start__art-sub">${cfg.tagline || ''}</div>
          <div class="mp-start__art-chips">
            <span class="mp-chip mp-chip--brand">${icon('book')} تعليمي</span>
            <span class="mp-chip mp-chip--cyan">${icon('info')} تفسير بعد كل إجابة</span>
          </div>
        </div>

        <div class="mp-start__body">
          <div class="mp-start__head">
            <span class="mp-eyebrow">${icon('catalog-record')} ${cfg.field || 'لعبة مكتبية'}</span>
            <h2 class="mp-start__title">${cfg.title}</h2>
            <p class="mp-start__tagline">${cfg.intro || cfg.tagline || ''}</p>
          </div>

          <div class="mp-mini-stats">
            <div class="mp-mini-stat"><b>${best.best ? fmt(best.best) : '—'}</b><span>أفضل نتيجة</span></div>
            <div class="mp-mini-stat"><b>${fmt(best.plays)}</b><span>جولات لعبتها</span></div>
            <div class="mp-mini-stat"><b>${best.total ? acc + '%' : '—'}</b><span>دقة الإجابات</span></div>
          </div>

          <div>
            <div class="mp-field-label">المستوى <em>اختر ما يناسبك</em></div>
            <div class="mp-diff-grid" id="mpDiffGrid">
              ${levels.map((l, i) => `
                <button type="button" class="mp-diff mp-diff--l${l.id} ${Number(chosen) === Number(l.id) ? 'is-selected' : ''}"
                        data-level="${l.id}" aria-pressed="${Number(chosen) === Number(l.id)}">
                  <b><span class="mp-diff__dots"><i></i><i></i><i></i></span> ${l.label}</b>
                  <small>${l.desc || ''}</small>
                </button>`).join('')}
            </div>
          </div>

          ${roundsCfg ? `
          <div>
            <div class="mp-field-label">${roundsCfg.label || 'عدد الجولات'} <em>يمكنك تغييره لاحقًا</em></div>
            <div class="mp-seg" id="mpRoundsSeg" role="group" aria-label="${roundsCfg.label || 'عدد الجولات'}">
              ${roundsCfg.options.map(o => {
                const val = typeof o === 'object' ? o.value : o;
                const lab = typeof o === 'object' ? o.label : o;
                return `<button type="button" data-rounds="${val}" class="${Number(roundsDefault) === Number(val) ? 'is-selected' : ''}"
                        aria-pressed="${Number(roundsDefault) === Number(val)}">${lab}</button>`;
              }).join('')}
            </div>
          </div>` : ''}

          <div class="mp-start__actions">
            <button class="mp-btn mp-btn--lg" id="mpPlayBtn">${icon('play')} ابدأ اللعب</button>
            <button class="mp-btn mp-btn--ghost" id="mpHowBtn">${icon('help')} كيف تلعب؟</button>
            <button class="mp-start__settings" id="mpSetBtn" aria-label="الإعدادات" title="الإعدادات">${icon('settings')}</button>
          </div>

          <div class="mp-start__note">
            <span>${icon('book')} المصادر:</span>
            <a href="https://products.abc-clio.com/ODLIS/odlis_A.aspx" target="_blank" rel="noopener">ODLIS</a>
            <span>·</span><span>MARC 21 · RDA · DDC 23</span>
          </div>
        </div>
      </div>`;

    document.body.appendChild(startEl);
    lock();

    let level = chosen;
    startEl.querySelectorAll('#mpDiffGrid .mp-diff').forEach(b => {
      b.addEventListener('click', () => {
        level = Number(b.dataset.level);
        window.MPSettings.setDifficulty(cfg.id, level);
        startEl.querySelectorAll('#mpDiffGrid .mp-diff').forEach(x => {
          x.classList.toggle('is-selected', x === b);
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        window.MPSettings.sfx('click');
        updateLevelBadge(level);
      });
    });

    let rounds = roundsDefault;
    startEl.querySelectorAll('#mpRoundsSeg button').forEach(b => {
      b.addEventListener('click', () => {
        rounds = Number(b.dataset.rounds);
        window.MPSettings.setRounds(cfg.id, rounds);
        startEl.querySelectorAll('#mpRoundsSeg button').forEach(x => {
          x.classList.toggle('is-selected', x === b);
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        window.MPSettings.sfx('click');
      });
    });

    startEl.querySelector('#mpPlayBtn').addEventListener('click', () => {
      startEl.querySelector('#mpPlayBtn').disabled = true;
      window.MPSettings.sfx('click');
      play({ level, rounds: rounds || 0, noTimer: window.MPSettings.get().noTimer });
    });
    startEl.querySelector('#mpHowBtn').addEventListener('click', showTutorial);
    startEl.querySelector('#mpSetBtn').addEventListener('click', openSettings);

    updateLevelBadge(level);
  }

  function closeStart() {
    if (!startEl) return;
    const el = startEl;
    startEl = null;
    el.style.animation = 'mp-fade-in .16s ease reverse both';
    setTimeout(() => { el.remove(); unlock(); }, 150);
  }

  function play(opts) {
    lastOpts = Object.assign({}, opts || {});
    started = true;
    paused = false;
    newSession();
    window.MPSettings.sfx('start');
    if (window.MPMusic) window.MPMusic.start(true);
    closeStart();
    pairOpen();
    const pauseBtn = document.getElementById('mpPauseBtn');
    if (pauseBtn) pauseBtn.hidden = false;
    updateLevelBadge(lastOpts.level);
    if (typeof cfg.onPlay === 'function') cfg.onPlay(lastOpts);
    else {
      window.dispatchEvent(new CustomEvent('mp:play', { detail: lastOpts }));
      if (typeof window[cfg.startFn || 'startGame'] === 'function') window[cfg.startFn || 'startGame']();
    }
  }

  function pairOpen() { /* توافق خفيف مع الألعاب التي تفحص paused */ }

  function showStart() {
    if (resultsEl) closeResults();
    started = false;
    paused = false;
    if (startEl) return;
    buildStart();
  }

  /* ── الشرح ── */
  function showTutorial() {
    if (!window.ML) return;
    const openTutorial = nativeTutorial || window.ML.tutorial;
    const base = tutorialCfg || cfg.tutorial || {
      game: cfg.id,
      title: cfg.title,
      subtitle: cfg.tagline,
      goal: cfg.goal || '',
      rules: cfg.rules || []
    };
    openTutorial(Object.assign({}, base, { force: true, onStart: function () { /* يُدار من الشاشة */ } }));
    const tut = document.getElementById('ml-tut');
    if (tut) {
      const start = document.getElementById('ml-start');
      if (start) start.textContent = 'فهمت، ابدأ';
    }
  }

  /* ── الإعدادات ── */
  function settingsHTML() {
    const s = window.MPSettings.get();
    const row = (key, title, desc, on) => `
      <div class="mp-set-row">
        <div class="mp-set-row__text"><b>${title}</b><small>${desc}</small></div>
        <button class="mp-switch" role="switch" aria-checked="${on ? 'true' : 'false'}" data-set="${key}" aria-label="${title}"></button>
      </div>`;
    return `<div class="mp-settings" role="dialog" aria-modal="true" aria-label="إعدادات اللعبة">
      <div class="mp-settings__head">
        <div><h2>${icon('settings')} الإعدادات</h2><p>تنطبق على كل ألعاب المنصة</p></div>
        <button class="mp-icon-btn" data-mp-close aria-label="إغلاق">${icon('close')}</button>
      </div>
      ${row('sound', 'المؤثرات الصوتية', 'أصوات قصيرة عند الإجابة والنتائج', s.sound)}
      <div class="mp-set-row">
        <div class="mp-set-row__text"><b>مستوى الصوت</b><small>يُطبَّق على كل المؤثرات في المنصة</small></div>
        <input type="range" class="mp-range" min="0" max="100" step="5" data-volume
               value="${Math.round((s.volume == null ? 0.7 : s.volume) * 100)}"
               aria-label="مستوى الصوت">
      </div>
      ${row('music', 'موسيقى الخلفية', 'موسيقى هادئة أثناء اللعب — منفصلة عن المؤثرات', s.music !== false)}
      <div class="mp-set-row">
        <div class="mp-set-row__text"><b>مستوى الموسيقى</b><small>مستقل تمامًا عن مستوى المؤثرات</small></div>
        <input type="range" class="mp-range" min="0" max="100" step="5" data-music-volume
               value="${Math.round((s.musicVolume == null ? 0.18 : s.musicVolume) * 100)}"
               aria-label="مستوى موسيقى الخلفية">
      </div>
      ${row('motion', 'تقليل الحركة', 'إيقاف الانتقالات والحركات الزائدة', s.motion === 'reduced')}
      ${row('noTimer', 'وضع بلا مؤقت', 'تفضيل افتراضي في الألعاب التي تدعمه', s.noTimer)}
      <div class="mp-set-row">
        <div class="mp-set-row__text"><b>إعادة عرض الشرح</b><small>سيظهر شرح اللعبة في المرة القادمة</small></div>
        <button class="mp-btn mp-btn--ghost mp-btn--sm" data-reset-tut>إعادة</button>
      </div>
      <div class="mp-settings__actions">
        <button class="mp-btn mp-btn--ghost" data-clear>${icon('archive')} مسح التقدم المحلي</button>
        <button class="mp-btn" data-mp-close>تم</button>
      </div>
    </div>`;
  }

  function openSettings() {
    const m = window.MPModal.open({
      className: 'mp-overlay--settings',
      html: settingsHTML(),
      label: 'إعدادات اللعبة',
      onClose: () => {
        if (startEl) return;
        if (cfg.id) window.MPHeader.setBest(bestOf(cfg.id).best);
      }
    });
    const root = m.el;
    const volEl = root.querySelector('[data-volume]');
    if (volEl) {
      volEl.addEventListener('input', () => window.MPSettings.setVolume(Number(volEl.value) / 100, true));
      volEl.addEventListener('change', () => window.MPSettings.sfx('ok'));
    }
    const musicVolEl = root.querySelector('[data-music-volume]');
    if (musicVolEl) {
      musicVolEl.addEventListener('input', () => {
        if (window.MPMusic) window.MPMusic.setVolume(Number(musicVolEl.value) / 100);
        else window.MPSettings.setMusicVolume(Number(musicVolEl.value) / 100);
      });
      musicVolEl.addEventListener('change', () => window.MPSettings.sfx('click'));
    }
    root.querySelectorAll('[data-set]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.set;
        if (key === 'motion') {
          const next = window.MPSettings.get().motion === 'reduced' ? 'full' : 'reduced';
          window.MPSettings.set({ motion: next });
          btn.setAttribute('aria-checked', next === 'reduced' ? 'true' : 'false');
          window.MPSettings.sfx('click');
          return;
        }
        if (key === 'music') {
          const on = !window.MPSettings.musicOn();
          if (window.MPMusic) window.MPMusic.setEnabled(on);
          else window.MPSettings.setMusic(on);
          btn.setAttribute('aria-checked', on ? 'true' : 'false');
          window.MPSettings.sfx('click');
          return;
        }
        const val = window.MPSettings.toggle(key);
        btn.setAttribute('aria-checked', val ? 'true' : 'false');
      });
    });
    root.querySelector('[data-reset-tut]').addEventListener('click', () => {
      try {
        if (window.MPLocalData) window.MPLocalData.clearTutorials();
        else Object.keys(localStorage).filter(k => k.indexOf('ml_tut_') === 0).forEach(k => localStorage.removeItem(k));
      } catch (e) { }
      window.MPSettings.sfx('click');
      const t = document.createElement('div');
      t.className = 'mp-toast is-open';
      t.innerHTML = `${icon('success')} سيظهر الشرح مجددًا في المرة القادمة`;
      document.body.appendChild(t);
      setTimeout(() => t.classList.remove('is-open'), 2400);
      setTimeout(() => t.remove(), 2900);
    });
    root.querySelector('[data-clear]').addEventListener('click', () => {
      window.MPModal.confirm({
        title: 'مسح التقدم المحلي؟',
        text: 'سيُحذف XP والشارات وأفضل النتائج وسجل المراجعة وإعدادات الصوت والحركة من هذا المتصفح. تبقى بيانات التعلم المحلية (لها زر مستقل في صفحة «تعلّمي»)، وتبقى موافقتك على المشاركة ومعرّف الزائر وأسرار حذف التقييمات وأي جولات لم تُرسل بعد.',
        ok: 'نعم، امسح'
      }).then(ok => {
        if (!ok) return;
        try {
          /* قائمة صريحة بدل البادئة العامة: الحذف بـ maktabaplay. كان يمسح معه
             أسرار حذف التقييمات وهوية الزائر والموافقة وطابور المزامنة. */
          if (!window.MPLocalData) {
            console.warn('MPLocalData غير محمّل — أُلغي المسح حفاظًا على بياناتك.');
            return;
          }
          window.MPLocalData.clearProgress();
        } catch (e) { }
        window.MPSettings.reset();
        location.reload();
      });
    });
  }

  /* ── الإيقاف المؤقت ── */
  function showPause() {
    if (pauseEl) return;
    const st = typeof cfg.getStatus === 'function' ? cfg.getStatus() : null;
    const chips = st && st.length
      ? `<div class="mp-pause__stats">${st.map(s => `<span class="mp-chip">${s.label}: <b style="color:#fff">${s.value}</b></span>`).join('')}</div>`
      : '';
    pauseEl = document.createElement('div');
    pauseEl.className = 'mp-overlay mp-overlay--pause';
    pauseEl.innerHTML = `
      <div class="mp-pause" role="dialog" aria-modal="true" aria-label="إيقاف مؤقت">
        <div class="mp-pause__icon">${icon('pause')}</div>
        <h2>إيقاف مؤقت</h2>
        <p>الوقت والجولة متوقّفان — خُذ نفسًا ثم أكمل.</p>
        ${chips}
        <div class="mp-pause__actions">
          <button class="mp-btn mp-btn--lg mp-wide" data-resume>${icon('play')} استئناف اللعب</button>
          <button class="mp-btn mp-btn--ghost" data-restart>${icon('next')} إعادة الجولة</button>
          <button class="mp-btn mp-btn--ghost" data-how>${icon('help')} كيف تلعب؟</button>
          <button class="mp-btn mp-btn--ghost" data-set>${icon('settings')} الإعدادات</button>
          <button class="mp-btn mp-btn--ghost" data-exit>${icon('home')} صفحة الألعاب</button>
        </div>
      </div>`;
    document.body.appendChild(pauseEl);
    lock();
    window.MPSettings.sfx('pause');

    pauseEl.querySelector('[data-resume]').addEventListener('click', resume);
    pauseEl.querySelector('[data-restart]').addEventListener('click', () => {
      resume(true);
      newSession();
      if (typeof cfg.onRestart === 'function') cfg.onRestart();
      else if (typeof cfg.onPlay === 'function') cfg.onPlay(lastOpts || {});
    });
    pauseEl.querySelector('[data-how]').addEventListener('click', showTutorial);
    pauseEl.querySelector('[data-set]').addEventListener('click', openSettings);
    pauseEl.querySelector('[data-exit]').addEventListener('click', () => {
      window.MPModal.confirm({
        title: 'الخروج من اللعبة؟',
        text: 'سيُفقد تقدم الجولة الحالية، لكن أفضل نتيجة محفوظة تبقى.',
        ok: 'خروج'
      }).then(ok => { if (ok) location.href = location.pathname.includes('/games/') ? '../../index.html' : 'index.html'; });
    });

    if (typeof cfg.onPause === 'function') { try { cfg.onPause(); } catch (e) { } }
  }

  function pause() {
    if (!started || paused || resultsEl) return;
    paused = true;
    document.documentElement.classList.add('mp-paused');
    /* الموسيقى لا تتوقف على شاشة الإيقاف المؤقت — تخفض فقط */
    if (window.MPMusic) window.MPMusic.duck(0.5);
    showPause();
  }

  function resume(silent) {
    paused = false;
    document.documentElement.classList.remove('mp-paused');
    if (window.MPMusic) window.MPMusic.unduck();
    if (pauseEl) {
      const el = pauseEl;
      pauseEl = null;
      el.remove();
      unlock();
    }
    if (!silent && typeof cfg.onResume === 'function') { try { cfg.onResume(); } catch (e) { } }
  }

  function togglePause() {
    if (resultsEl) return;
    if (!started) return;
    if (paused) resume(); else pause();
  }

  /* ── النتائج ── */
  function starsFor(accuracy) {
    if (accuracy >= 90) return 3;
    if (accuracy >= 65) return 2;
    return 1;
  }

  function results(opts) {
    opts = opts || {};
    if (resultsEl) return;
    started = true;
    paused = true;
    const score = Number(opts.score || 0);
    const resultType = opts.resultType || 'accuracy';
    const attempts = Number(opts.attempts != null ? opts.attempts : (opts.total || 0));
    const correct = Number(opts.correct || 0);
    const total = Number(opts.total != null ? opts.total : attempts);
    const wrong = Number(opts.wrong != null ? opts.wrong : Math.max(0, total - correct));
    const timeouts = Number(opts.timeouts || 0);
    const firstTryCorrect = Number(opts.firstTryCorrect || 0);
    const hintsUsed = Number(opts.hintsUsed || 0);
    const durationSeconds = Number(opts.durationSeconds != null
      ? opts.durationSeconds
      : (sessionStartMs ? Math.round((Date.now() - sessionStartMs) / 1000) : 0));
    const accuracy = opts.accuracy != null
      ? Math.round(opts.accuracy)
      : (total ? Math.round((correct / total) * 100) : 0);
    const stars = opts.stars || starsFor(accuracy);

    const before = bestOf(cfg.id);
    const isRecord = score > (before.best || 0);
    const next = {
      best: Math.max(before.best || 0, score),
      plays: (before.plays || 0) + 1,
      correct: (before.correct || 0) + (resultType === 'accuracy' ? correct : 0),
      total: (before.total || 0) + (resultType === 'accuracy' ? total : 0),
      lastLevel: opts.level || lastLevel()
    };
    const all = readBests();
    all[cfg.id] = next;
    writeBests(all);
    if (window.MPHeader) window.MPHeader.setBest(next.best);

    /* ── الطبقة المشتركة: XP والمهارات ومراجعة الأخطاء ── */
    let xpInfo = null;
    let beforeLevel = 0;
    let recordedSessionId = '';
    try {
      if (window.MPProgress) {
        beforeLevel = window.MPProgress.levelFor(window.MPProgress.read().xp).level;
        if (window.ML && window.ML.review) {
          window.MPProgress.addMistakes(cfg.id, window.ML.review.list(cfg.id));
        }
        const sid = opts.sessionId || currentSessionId || newSession();
        recordedSessionId = sid;
        currentSessionId = ''; // يمنع إعادة التسجيل لنفس الجولة
        xpInfo = window.MPProgress.recordResult({
          gameId: cfg.id,
          game: cfg.id,
          sessionId: sid,
          resultType: resultType,
          attempts: attempts,
          score: score,
          correct: correct,
          wrong: wrong,
          timeouts: timeouts,
          firstTryCorrect: firstTryCorrect,
          hintsUsed: hintsUsed,
          durationSeconds: durationSeconds,
          total: total,
          accuracy: accuracy,
          level: opts.level || lastLevel(),
          conceptResults: opts.conceptResults || null,
          time: opts.time
        });
        if (window.MPHeader && xpInfo && xpInfo.level) window.MPHeader.setXP(xpInfo.level);
      }
    } catch (e) { console.warn('MPProgress: تعذّر تسجيل الجولة', e); }

    const earnedBadges = xpInfo && xpInfo.newBadges ? xpInfo.newBadges : [];
    const leveledUp = !!(xpInfo && xpInfo.level && beforeLevel && xpInfo.level.level > beforeLevel);
    const badgeArtOf = (id) => (window.MPX && window.MPX.badgeArt ? window.MPX.badgeArt(id) : '');
    /* الشعار يحمل رقمًا مطبوعًا، فلا يظهر إلا إذا طابق XP الفعلي */
    const xpArtOf = (v) => (window.MPX && window.MPX.xpArt ? window.MPX.xpArt(v, true) : '');
    const progressHTML = (xpInfo && (xpInfo.xp || earnedBadges.length)) ? `
      <div class="mp-results__progress">
        <div class="mp-results__xp" title="تُحتسب XP من الدقة وإتمام الجولة، لا من عدد الضغطات">
          ${xpArtOf(xpInfo.xp) ? `<img class="mpx-xp-art" src="${xpArtOf(xpInfo.xp)}" alt="" loading="lazy">` : `<span class="mp-results__xp-ic">${icon('xp')}</span>`}
          <b data-mpx-count="${xpInfo.xp || 0}" data-mpx-prefix="+" data-mpx-suffix=" XP">+${fmt(xpInfo.xp)} XP</b>
          <span>${xpInfo.level ? xpInfo.level.name + ' · المستوى ' + fmt(xpInfo.level.level) : ''}</span>
          ${xpInfo.capped ? '<em title="سقف المكافأة اليومية يحمي التقدم من التكرار">مخفّضة (سقف يومي)</em>' : ''}
        </div>
        ${xpInfo.level && xpInfo.level.nextAt ? `<div class="mp-results__levelbar" data-mpx-bar="${xpInfo.level.pct}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${xpInfo.level.pct}" aria-label="التقدم إلى المستوى التالي"><i></i></div>` : ''}
        ${earnedBadges.length ? `<div class="mp-results__badges">${earnedBadges.map(b => `<span class="mp-results__badge">${badgeArtOf(b.id) ? `<img src="${badgeArtOf(b.id)}" alt="" loading="lazy">` : badgeIcon(b.icon)} ${b.name}</span>`).join('')}</div>` : ''}
      </div>` : '';

    const ringPct = Math.max(0, Math.min(100, accuracy));
    const offset = 377 - (377 * ringPct / 100);
    const accLabel = resultType === 'completion' ? 'كفاءة المحاولة' : resultType === 'performance' ? 'تقييم الأداء' : 'الدقة';
    const correctLabel = resultType === 'completion' ? 'عناصر مكتملة' : 'إجابات صحيحة';
    const detailSubStats = (opts.wrong != null || opts.timeouts != null || opts.hintsUsed != null)
      ? `<div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;font-size:12px;color:#94a3b8;margin:-6px 0 12px">
          ${opts.attempts != null ? `<span>المحاولات: <b style="color:#e2e8f0">${fmt(attempts)}</b></span>` : ''}
          ${opts.wrong != null ? `<span>الأخطاء: <b style="color:#fca5a5">${fmt(wrong)}</b></span>` : ''}
          ${timeouts ? `<span>انتهاء الوقت: <b style="color:#fbbf24">${fmt(timeouts)}</b></span>` : ''}
          ${firstTryCorrect ? `<span>من أول محاولة: <b style="color:#86efac">${fmt(firstTryCorrect)}</b></span>` : ''}
          ${hintsUsed ? `<span>تلميحات: <b style="color:#67e8f9">${fmt(hintsUsed)}</b></span>` : ''}
        </div>`
      : '';

    resultsEl = document.createElement('div');
    resultsEl.className = 'mp-overlay mp-overlay--results';
    resultsEl.innerHTML = `
      <div class="mp-results" role="dialog" aria-modal="true" aria-label="نتيجة الجولة">
        <div class="mp-results__top">
          ${(function () {
            const art = window.MPX && window.MPX.ART ? window.MPX.ART.ui : null;
            if (!art) return '';
            const ok = resultType === 'performance' ? score > 0 : accuracy >= 65;
            return `<img class="mp-results__illu" src="${ok ? art.success : art.failure}" alt="" loading="lazy">`;
          })()}
          ${isRecord ? `<div class="mp-new-record">${icon('badge')} رقم شخصي جديد!</div><br>` : ''}
          <div class="mp-results__rank">${icon('trophy')} ${stars === 3 ? 'أداء خبير' : stars === 2 ? 'أداء جيد' : 'بداية طيبة'}</div>
          <h2 class="mp-results__title">${opts.title || 'انتهت الجولة'}</h2>
          <p class="mp-results__sub">${opts.note || ''}</p>

          <div class="mp-score-ring">
            <svg class="mp-score-ring__svg" viewBox="0 0 140 140" aria-hidden="true">
              <defs>
                <linearGradient id="mpScoreGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#22c55e"/><stop offset="100%" stop-color="#06b6d4"/>
                </linearGradient>
              </defs>
              <circle class="mp-score-ring__track" cx="70" cy="70" r="60"/>
              <circle class="mp-score-ring__bar" cx="70" cy="70" r="60" style="stroke-dashoffset:${offset}"/>
            </svg>
            <div class="mp-score-ring__value"><b>${fmt(score)}</b><span>نقطة</span></div>
          </div>
          <div class="mp-stars" aria-label="التقييم ${stars} من 3">
            ${[1, 2, 3].map(i => `<span class="${i <= stars ? 'on' : ''}">${icon('star')}</span>`).join('')}
          </div>
        </div>

        <div class="mp-results__stats">
          <div class="mp-rstat mp-rstat--good"><b>${total ? correct + '/' + total : correct}</b><span>${correctLabel}</span></div>
          <div class="mp-rstat"><b>${total ? accuracy + '%' : '—'}</b><span>${accLabel}</span></div>
          <div class="mp-rstat ${opts.time ? '' : 'mp-hide'}"><b>${opts.time || ''}</b><span>الوقت</span></div>
          <div class="mp-rstat mp-rstat--gold"><b>${fmt(next.best)}</b><span>أفضل نتيجة</span></div>
        </div>

        ${detailSubStats}
        ${progressHTML}

        <div class="mp-results__body" id="mpResultsBody">${opts.extraHTML || ''}</div>

        <div class="mp-results__actions">
          <button class="mp-btn" data-again>${icon('play')} العب مرة أخرى</button>
          ${(opts.next !== false && typeof cfg.onNext === 'function') ? `<button class="mp-btn mp-btn--gold" data-next>${icon('next')} ${opts.nextLabel || 'المستوى التالي'}</button>` : ''}
          <button class="mp-btn mp-btn--ghost" data-review>${icon('catalog-record')} راجع الأخطاء</button>
          <a class="mp-btn mp-btn--ghost" href="${location.pathname.includes('/games/') ? '../../' : ''}my-learning.html">${icon('analytics')} تعلّمي</a>
          <button class="mp-btn mp-btn--ghost" data-home>${icon('home')} كل الألعاب</button>
        </div>
      </div>`;
    document.body.appendChild(resultsEl);
    lock();
    const snd = (name) => { try { window.MPSettings.sfx(name); } catch (e) { } };
    snd('complete');
    /* شاشة النتائج جزء من التجربة: خفض خفيف ثم عودة، لا قطع */
    if (window.MPMusic) window.MPMusic.duck(0.4);
    if (xpInfo && xpInfo.xp) setTimeout(() => snd('xp'), 280);
    if (earnedBadges.length) setTimeout(() => snd('badge'), 560);
    if (leveledUp && window.MPX && window.MPX.levelUp) setTimeout(() => window.MPX.levelUp(xpInfo.level), 760);
    if (window.MPX && window.MPX.refresh) window.MPX.refresh(resultsEl);

    const body = resultsEl.querySelector('#mpResultsBody');
    if (window.ML && window.ML.review) {
      const items = window.ML.review.list(cfg.id);
      if (items.length) {
        const t = document.createElement('div');
        t.className = 'mp-results__review-title';
        t.innerHTML = (window.MPIcons ? window.MPIcons.svg('info') : '') + ' مفاهيم تحتاج مراجعة (' + items.length + ')';
        body.appendChild(t);
        window.ML.reviewPanel(cfg.id, body);
      }
    }

    resultsEl.querySelector('[data-again]').addEventListener('click', () => {
      closeResults();
      newSession();
      if (typeof cfg.onRestart === 'function') cfg.onRestart();
      else if (typeof cfg.onPlay === 'function') cfg.onPlay(lastOpts || {});
    });
    const nextBtn = resultsEl.querySelector('[data-next]');
    if (nextBtn) nextBtn.addEventListener('click', () => { closeResults(); newSession(); cfg.onNext(); });
    resultsEl.querySelector('[data-review]').addEventListener('click', () => {
      const el = resultsEl.querySelector('.mp-results__body');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (window.ML) {
        const items = window.ML.review.list(cfg.id);
        if (!items.length) window.ML.toast('لا توجد أخطاء مسجلة — أداء رائع!');
      }
    });
    resultsEl.querySelector('[data-home]').addEventListener('click', () => { location.href = location.pathname.includes('/games/') ? '../../index.html' : 'index.html'; });

    /* تقييم اختياري داخل شاشة النتائج: لا يعطّل إعادة اللعب ولا يفرض شيئًا */
    if (window.MPFeedback) {
      try {
        window.MPFeedback.mount(resultsEl.querySelector('.mp-results__body'), {
          gameId: cfg.id,
          /* نفس معرّف الجولة المسجّلة: يمنع التقييم المكرر ويقترن بالتقييم على الخادم */
          sessionId: recordedSessionId || opts.sessionId || '',
          page: location.pathname
        });
      } catch (e) { /* التقييم لا يكسر النتائج */ }
    }

    if (typeof cfg.onResults === 'function') { try { cfg.onResults(opts); } catch (e) { } }
    return resultsEl;
  }

  function closeResults() {
    if (!resultsEl) return;
    const el = resultsEl;
    resultsEl = null;
    if (window.MPMusic) window.MPMusic.unduck();
    el.remove();
    unlock();
    paused = false;
  }

  /* ── لافتة انتقال المستوى ── */
  function banner(title, subtitle, ms) {
    let b = document.getElementById('mpLevelBanner');
    if (!b) {
      b = document.createElement('div');
      b.id = 'mpLevelBanner';
      b.className = 'mp-level-banner';
      b.innerHTML = '<div class="mp-level-banner__inner"><b></b><span></span></div>';
      document.body.appendChild(b);
    }
    b.querySelector('b').textContent = title;
    b.querySelector('span').textContent = subtitle || '';
    b.classList.add('is-open');
    setTimeout(() => b.classList.remove('is-open'), ms || 1400);
  }

  /* ── التهيئة ── */
  function init(options) {
    cfg = Object.assign({
      id: 'game',
      title: 'لعبة مكتبية',
      icon: 'library-building',
      tagline: '',
      levels: [
        { id: 1, label: 'مبتدئ', desc: 'مفاهيم أساسية' },
        { id: 2, label: 'متوسط', desc: 'تطبيق عملي' },
        { id: 3, label: 'متقدم', desc: 'قرارات معقدة' }
      ],
      defaultLevel: 1
    }, options || {});

    document.body.setAttribute('data-mp-game', cfg.id);
    const preTut = document.getElementById('ml-tut');
    if (preTut) preTut.remove();
    renderHeader();
    lastOpts = { level: Number(window.MPSettings.difficulty(cfg.id, cfg.defaultLevel)), rounds: 0 };

    // نُمسك شرح اللعبة القادم من ML.tutorial ونعرضه من زر «كيف تلعب؟»
    if (window.ML && !nativeTutorial) nativeTutorial = window.ML.tutorial;
    if (window.ML && !window.ML.__mpPatched) {
      const original = window.ML.tutorial;
      window.ML.tutorial = function (opts) {
        if (window.MPGame && window.MPGame.isActive()) {
          tutorialCfg = opts;
          return;
        }
        return original(opts);
      };
      window.ML.__mpPatched = true;
    }

    if (cfg.autoStart) { started = true; return; }
    if (location.search.indexOf('autostart=1') > -1) {
      started = true;
      setTimeout(() => { if (typeof cfg.onPlay === 'function') cfg.onPlay(lastOpts); }, 60);
      return;
    }
    buildStart();
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && started && !resultsEl && !pauseEl && !document.getElementById('ml-tut')) {
      togglePause();
    }
  });

  window.MPGame = {
    init,
    play,
    pause,
    resume,
    togglePause,
    results,
    finish: results,
    closeResults,
    showStart,
    showTutorial,
    openSettings,
    banner,
    isPaused: () => paused,
    isActive: () => !!cfg,
    hasStarted: () => started,
    best: () => (cfg ? bestOf(cfg.id) : { best: 0 }),
    config: () => cfg,
    updateLevelBadge
  };
})();
