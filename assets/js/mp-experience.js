/* ============================================================
   MaktabaPlay — Experience Layer (Motion, Rewards, Assets)
   طبقة مشتركة واحدة تُستخدم في الصفحات الرئيسية و«تعلّمي» وكل ألعاب
   game-shell. لا تحتوي أي منطق لعب، ولا تعيد حساب XP أو الشارات:
   كل الأرقام تأتي من MPProgress، وكل الأصوات من MPSettings/MPSfx.

   الاستخدام:
     MPX.reward({ xp, badges, levelUp, session });
     MPX.refresh(scope);
     MPX.badgeArt('perfect')  → مسار صورة أو ''
     MPX.xpArt(45)            → مسار صورة أو ''
     MPX.streakArt(7)         → مسار صورة أو ''
     MPX.art('ui', 'success state')
   التخزين: يقرأ إعدادات الصوت من maktabaplay.settings.v1 (لا يخزّن شيئًا جديدًا).
   ============================================================ */
(function () {
  'use strict';

  const ROOT = location.pathname.indexOf('/games/') > -1 ? '../../' : '';
  const PIC = ROOT + 'pics/';

  /* ── خريطة الأصول (Phase A) ── */
  const ART = {
    logo: PIC + 'Brand Identity/maktabaplay_logo.png',
    games: {
      detective: PIC + 'Game Identity/Book Detective.png',
      ladder: PIC + 'Game Identity/Classification Ladder.png',
      hangman: PIC + 'Game Identity/Manuscript Hangman.png',
      tree: PIC + 'Game Identity/Index Tree.png',
      sorter: PIC + 'Game Identity/Shelf Sorter.png',
      minigames: PIC + 'Game Identity/Quick Training.png',
      tycoon: PIC + 'Game Identity/Library Tycoon.png',
      race: PIC + 'Game Identity/Classification Race.png',
      traffic: PIC + 'Game Identity/Traffic Controller.png'
    },
    ui: {
      success: PIC + 'UI Illustrations/success state.png',
      failure: PIC + 'UI Illustrations/failure state.png',
      locked: PIC + 'UI Illustrations/locked game.png',
      soon: PIC + 'UI Illustrations/coming soon.png',
      noResults: PIC + 'UI Illustrations/no results.png',
      reward: PIC + 'UI Illustrations/achievment unlocked.png',
      empty: PIC + 'UI Illustrations/empty state.png',
      load: PIC + 'UI Illustrations/book & knowlege.png',
      building: PIC + 'UI Illustrations/library building.png',
      controller: PIC + 'UI Illustrations/game controler.png',
      back: PIC + 'UI Illustrations/back.png',
      home: PIC + 'UI Illustrations/home.png',
      next: PIC + 'UI Illustrations/next.png',
      help: PIC + 'UI Illustrations/help.png',
      settings: PIC + 'UI Illustrations/settings.png',
      info: PIC + 'UI Illustrations/information.png'
    },
    /* شعارات الإنجاز: كل صورة صادرة من مكتبة الأصول مرة واحدة */
    badges: {
      'first-round': 'Achievement System/First steps.png',
      'perfect': 'Achievement System/perfect round.png',
      'ddc-explorer': 'Achievement System/classification master.png',
      'marc-investigator': 'Achievement System/book detective.png',
      'manuscript-explorer': 'Achievement System/cataloging expert.png',
      'thesaurus-builder': 'Achievement System/index path complete.png',
      'reference-expert': 'Achievement System/maktaba expert.png',
      'library-manager': 'Achievement System/library architect.png',
      'all-games': 'Achievement System/all games champion.png',
      'streak-3': 'Achievement System/3 days streak.png',
      'path-classification': 'Achievement System/classification path complete.png',
      /* هذه الشارة تقيس ٥٠٠ XP، فتستخدم شعار XP المطابق بدل شعار إنجاز مضلّل */
      'xp-500': 'Achievement System/500 xp.png'
    },
    xp: [
      { min: 1000, file: 'Achievement System/1000 xp.png' },
      { min: 500, file: 'Achievement System/500 xp.png' },
      { min: 250, file: 'Achievement System/250 xp.png' },
      { min: 100, file: 'Achievement System/100 xp.png' },
      { min: 50, file: 'Achievement System/50 xp.png' },
      { min: 25, file: 'Achievement System/25 xp.png' },
      { min: 10, file: 'Achievement System/10 xp.png' }
    ],
    streak: [
      { min: 30, file: 'Achievement System/1 month streak.png' },
      { min: 14, file: 'Achievement System/2 weeks streak.png' },
      { min: 7, file: 'Achievement System/1 week streak.png' },
      { min: 6, file: 'Achievement System/6 days streak.png' },
      { min: 5, file: 'Achievement System/5 days streak.png' },
      { min: 4, file: 'Achievement System/4 days streak.png' },
      { min: 3, file: 'Achievement System/3 days streak.png' },
      { min: 2, file: 'Achievement System/2 days streak.png' },
      { min: 1, file: 'Achievement System/1 dy streak.png' }
    ]
  };

  function art(folder, name) { return PIC + folder + '/' + name + '.png'; }
  function badgeArt(id) { return ART.badges[id] ? PIC + ART.badges[id] : ''; }
  /**
   * شعارات XP مكتوب عليها قيمتها (+25، +50…) — فلا تُستخدم إلا حين
   * تطابق القيمة الفعلية، أو كمحطة يقينًا بلغها مجموع XP (exact=false).
   */
  function xpArt(value, exact) {
    const n = Number(value) || 0;
    for (let i = 0; i < ART.xp.length; i++) {
      if (n === ART.xp[i].min) return PIC + ART.xp[i].file;
      if (!exact && n > ART.xp[i].min) return PIC + ART.xp[i].file;
    }
    return '';
  }
  function xpTiers() {
    return ART.xp.slice().reverse().map(t => ({ min: t.min, src: PIC + t.file }));
  }
  function streakArt(days) {
    const n = Number(days) || 0;
    for (let i = 0; i < ART.streak.length; i++) if (n >= ART.streak[i].min) return PIC + ART.streak[i].file;
    return '';
  }
  function gameArt(id) { return ART.games[id] || ''; }

  /* ── أدوات ── */
  const nf = n => Number(n || 0).toLocaleString('ar-EG');
  const reduced = () => {
    try {
      if (window.MPSettings && window.MPSettings.get().motion === 'reduced') return true;
    } catch (e) { }
    return document.documentElement.getAttribute('data-mp-motion') === 'reduced'
      || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  };
  function play(name) {
    try {
      if (window.MPSfx && window.MPSfx.play) { window.MPSfx.play(name); return; }
      if (window.MPSettings && window.MPSettings.sfx) window.MPSettings.sfx(name);
    } catch (e) { }
  }

  /* ── إشعارات المكافآت (طابور واحد، بلا تكرار) ── */
  const toastQueue = [];
  const seen = Object.create(null);
  let toastEl = null, toastTimer = null, busy = false;

  function buildToast() {
    toastEl = document.createElement('div');
    toastEl.className = 'mpx-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastEl);
    return toastEl;
  }

  function pushToast(item) {
    toastQueue.push(item);
    if (!busy) nextToast();
  }

  function nextToast() {
    if (!toastQueue.length) { busy = false; return; }
    busy = true;
    const item = toastQueue.shift();
    const el = toastEl || buildToast();
    el.innerHTML = (item.art ? `<img src="${item.art}" alt="" aria-hidden="true">` : '') +
      '<div class="mpx-toast__body">' +
      `<b>${item.title}</b>` +
      (item.text ? `<small>${item.text}</small>` : '') +
      (item.tag ? `<em>${item.tag}</em>` : '') +
      '</div>';
    el.classList.add('is-in');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('is-in');
      setTimeout(nextToast, 260);
    }, item.ms || 2600);
  }

  /* ── احتفال الترقية ── */
  let levelEl = null;
  function levelUp(info) {
    if (!info) return;
    play('levelup');
    if (reduced()) {
      pushToast({ art: xpArt(info.xp || 0), title: 'ترقية إلى المستوى ' + nf(info.level), text: info.name || '', ms: 3000 });
      return;
    }
    if (!levelEl) {
      levelEl = document.createElement('div');
      levelEl.className = 'mpx-levelup';
      levelEl.setAttribute('aria-hidden', 'true');
      document.body.appendChild(levelEl);
    }
    levelEl.innerHTML = `<div class="mpx-levelup__card">
      <img class="mpx-levelup__art" src="${ART.ui.reward}" alt="" width="96" height="96" decoding="async">
      <b>${window.MPIcons ? window.MPIcons.svg('level') : ''} المستوى ${nf(info.level)}</b><span>${info.name || ''}</span>
    </div>`;
    levelEl.classList.add('is-in');
    setTimeout(() => levelEl.classList.remove('is-in'), 1000);
  }

  /**
   * مكافأة واحدة = إشعار واحد لكل نوع.
   * session يمنع تكرار نفس الجولة عند إعادة الرسم أو تعدد أنظمة التقدم.
   */
  function reward(opts) {
    const o = opts || {};
    const key = o.session ? String(o.session) : '';
    if (key) {
      const last = seen[key];
      const now = Date.now();
      if (last && now - last < 8000) return false;
      seen[key] = now;
    }
    const xp = Math.max(0, Number(o.xp) || 0);
    if (xp > 0) {
      play('xp');
      pushToast({
        art: xpArt(xp),
        title: '+' + nf(xp) + ' XP',
        text: o.xpNote || (o.gameTitle ? 'مكافأة جولة ' + o.gameTitle : 'أُضيفت إلى تقدمك على هذا الجهاز'),
        tag: o.capped ? 'مخفّضة بسبب السقف اليومي' : '',
        ms: 2800
      });
    }
    (o.badges || []).slice(0, 2).forEach(b => {
      play('badge');
      pushToast({
        art: badgeArt(b.id) || ART.ui.reward,
        title: 'شارة جديدة: ' + (b.name || ''),
        text: b.desc || 'فتحتها بأدائك في اللعب',
        ms: 3200
      });
    });
    if (o.levelUp) levelUp(o.levelUp);
    return true;
  }

  /** إشعار واحد حر (محطة سلسلة، رسالة مكافأة…) بصوت اختياري */
  function notify(o) {
    const opt = o || {};
    if (opt.sound) play(opt.sound);
    pushToast({ art: opt.art || '', title: opt.title || '', text: opt.text || '', tag: opt.tag || '', ms: opt.ms || 3200 });
  }

  /* ── الظهور التدريجي والعدّادات وأشرطة التقدم ── */
  function initReveal(scope) {
    const els = (scope || document).querySelectorAll('[data-mpx-reveal]:not(.is-in)');
    if (!els.length) return;
    if (!('IntersectionObserver' in window) || reduced()) {
      els.forEach(el => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { threshold: .12, rootMargin: '0px 0px -36px 0px' });
    els.forEach((el, i) => {
      if (!el.style.getPropertyValue('--i')) el.style.setProperty('--i', i > 8 ? 8 : i);
      io.observe(el);
    });
  }

  function animateCount(el) {
    const target = Number(el.getAttribute('data-mpx-count'));
    if (!isFinite(target)) return;
    const suffix = el.getAttribute('data-mpx-suffix') || '';
    const prefix = el.getAttribute('data-mpx-prefix') || '';
    if (el.getAttribute('data-mpx-done') === String(target)) return;
    el.setAttribute('data-mpx-done', String(target));
    if (reduced() || !target) { el.textContent = prefix + nf(target) + suffix; return; }
    const from = 0, dur = 680, t0 = performance.now();
    function step(t) {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = prefix + nf(Math.round(from + (target - from) * eased)) + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function initCounters(scope) {
    (scope || document).querySelectorAll('[data-mpx-count]').forEach(animateCount);
  }

  function initBars(scope) {
    (scope || document).querySelectorAll('[data-mpx-bar]').forEach(el => {
      const pct = Math.max(0, Math.min(100, Number(el.getAttribute('data-mpx-bar')) || 0));
      const fill = el.querySelector('i');
      if (!fill) return;
      if (reduced()) { fill.style.width = pct + '%'; return; }
      fill.style.width = '0%';
      requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = pct + '%'; }));
    });
  }

  function refresh(scope) {
    initReveal(scope);
    initCounters(scope);
    initBars(scope);
    mountSoundButton();
    mountMusicButton();
  }

  /* ── زر الصوت الموحّد ── */
  function mountSoundButton() {
    if (!window.MPSettings) return;
    const host = document.querySelector('.mp-header__actions')
      || document.querySelector('.nav-links')
      || document.getElementById('authLinks')
      || document.querySelector('.nav-container');
    if (!host || document.getElementById('mpSoundBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'mpSoundBtn';
    btn.type = 'button';
    btn.className = 'mpx-sound';
    const sync = () => {
      const on = window.MPSettings.get().sound !== false;
      btn.innerHTML = `<span aria-hidden="true">${window.MPIcons ? window.MPIcons.svg(on ? 'volume' : 'volume-muted') : ''}</span><b class="mpx-sound__txt">${on ? 'الصوت' : 'مكتوم'}</b>`;
      btn.title = on ? 'كتم المؤثرات الصوتية' : 'تشغيل المؤثرات الصوتية';
      btn.setAttribute('aria-label', btn.title);
      btn.setAttribute('aria-pressed', on ? 'false' : 'true');
    };
    sync();
    btn.addEventListener('click', () => {
      const on = window.MPSettings.toggle('sound');
      if (window.MPSfx && window.MPSfx.isMuted && window.MPSfx.isMuted() === on) window.MPSfx.toggleMute();
      sync();
    });
    host.insertBefore(btn, host.firstChild);
  }

  /* ── موسيقى الخلفية: تحكّم عام مستقل تمامًا عن المؤثرات ── */
  let musicBtn = null, musicPanel = null, musicMounted = false;

  /* مكان الموسيقى: رأس اللعبة، أو منطقة الروابط الظاهرة دائمًا في شريط التنقّل
     (لا داخل القائمة المنسدلة، حتى يبقى التحكّم متاحًا على الجوال). */
  function navHost() {
    return document.querySelector('.mp-header__actions')
      || document.getElementById('authLinks')
      || document.querySelector('.nav-container');
  }

  function musicPanelHTML() {
    return `<div class="mpx-music-panel" id="mpMusicPanel" role="dialog" aria-label="موسيقى الخلفية" hidden>
      <div class="mpx-music-panel__head">
        <b>موسيقى الخلفية</b>
        <span class="mpx-music-panel__state" data-music-state>—</span>
      </div>
      <button type="button" class="mpx-music-act" data-music-toggle>تشغيل موسيقى الخلفية</button>
      <label class="mpx-music-vol">
        <span>مستوى الموسيقى</span>
        <input type="range" min="0" max="100" step="1" value="18" data-music-vol aria-label="مستوى موسيقى الخلفية">
      </label>
      <small class="mpx-music-note" data-music-note>مستقلة تمامًا عن المؤثرات الصوتية.</small>
    </div>`;
  }

  function syncMusicUI() {
    if (!musicBtn || !window.MPMusic) return;
    let st;
    try { st = window.MPMusic.state(); } catch (e) { return; }
    const txt = musicBtn.querySelector('.mpx-sound__txt');
    const pending = !!st.enabled && !st.running;
    musicBtn.classList.toggle('is-off', !st.enabled);
    musicBtn.classList.toggle('is-playing', !!st.running && !st.ducked);
    musicBtn.classList.toggle('is-ducked', !!st.running && st.ducked);
    musicBtn.classList.toggle('is-blocked', pending && !!st.blocked);
    musicBtn.setAttribute('aria-pressed', st.enabled ? 'true' : 'false');
    const label = !st.enabled ? 'تشغيل موسيقى الخلفية'
      : st.running ? 'موسيقى الخلفية تعمل — افتح التحكم'
        : st.blocked ? 'الموسيقى متوقفة — اضغط للتشغيل'
          : 'موسيقى الخلفية متوقفة — اضغط للتشغيل';
    musicBtn.title = label;
    musicBtn.setAttribute('aria-label', label);
    if (txt) txt.textContent = st.enabled && !st.running && st.playing ? 'متابعة' : 'موسيقى';
    if (!musicPanel || musicPanel.hidden) return;
    const stEl = musicPanel.querySelector('[data-music-state]');
    const act = musicPanel.querySelector('[data-music-toggle]');
    const vol = musicPanel.querySelector('[data-music-vol]');
    const note = musicPanel.querySelector('[data-music-note]');
    if (stEl) stEl.textContent = !st.enabled ? 'متوقفة'
      : st.running ? (st.ducked ? 'تعمل (مخفّضة)' : 'تعمل الآن')
        : st.blocked ? 'أوقفها المتصفح' : 'متوقفة';
    if (act) act.textContent = !st.enabled ? 'تشغيل موسيقى الخلفية'
      : st.running ? 'إيقاف الموسيقى' : 'متابعة الموسيقى';
    if (vol && document.activeElement !== vol) vol.value = String(Math.round(st.volume * 100));
    if (note) note.textContent = (!st.enabled || st.running)
      ? 'مستقلة تمامًا عن المؤثرات الصوتية.'
      : st.blocked
        ? 'المتصفح منع التشغيل التلقائي — اضغط «متابعة الموسيقى» لبدء الصوت.'
        : 'اضغط «متابعة الموسيقى» لتشغيل الأجواء من جديد.';
  }

  function placeMusicPanel() {
    if (!musicBtn || !musicPanel) return;
    const r = musicBtn.getBoundingClientRect();
    const w = Math.max(220, Math.min(270, window.innerWidth - 16));
    musicPanel.style.width = w + 'px';
    const left = Math.max(8, Math.min(r.left + r.width - w, window.innerWidth - w - 8));
    musicPanel.style.left = Math.round(left) + 'px';
    musicPanel.style.top = Math.round(Math.min(r.bottom + 8, window.innerHeight - 210)) + 'px';
  }

  function openMusicPanel() {
    if (!musicPanel || !musicBtn) return;
    musicPanel.hidden = false;
    musicBtn.setAttribute('aria-expanded', 'true');
    placeMusicPanel();
    syncMusicUI();
  }
  function closeMusicPanel() {
    if (!musicPanel) return;
    musicPanel.hidden = true;
    if (musicBtn) musicBtn.setAttribute('aria-expanded', 'false');
  }
  function toggleMusicPanel() {
    if (!musicPanel) return;
    if (musicPanel.hidden) openMusicPanel(); else closeMusicPanel();
  }

  function mountMusicButton() {
    if (musicMounted || !window.MPMusic) return;
    const host = navHost();
    if (!host) return;
    const existing = document.getElementById('mpMusicBtn');
    if (existing) { musicBtn = existing; musicMounted = true; return; }

    const btn = document.createElement('button');
    btn.id = 'mpMusicBtn';
    btn.type = 'button';
    btn.className = 'mpx-sound mpx-music';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span class="mpx-music-eq" aria-hidden="true"><i></i><i></i><i></i></span><b class="mpx-sound__txt">موسيقى</b>';
    btn.addEventListener('click', (e) => { e.stopPropagation(); toggleMusicPanel(); });

    const sfx = document.getElementById('mpSoundBtn');
    if (host.classList.contains('nav-container')) host.appendChild(btn);
    else if (sfx && sfx.parentNode === host) host.insertBefore(btn, sfx);
    else host.insertBefore(btn, host.firstChild);
    musicBtn = btn;

    const wrap = document.createElement('div');
    wrap.innerHTML = musicPanelHTML();
    musicPanel = wrap.firstElementChild;
    document.body.appendChild(musicPanel);

    musicPanel.querySelector('[data-music-toggle]').addEventListener('click', () => {
      if (!window.MPMusic) return;
      const st = window.MPMusic.state();
      if (st.enabled && (st.running || st.playing)) window.MPMusic.setEnabled(false);
      else window.MPMusic.setEnabled(true);
      syncMusicUI();
    });
    musicPanel.querySelector('[data-music-vol]').addEventListener('input', (ev) => {
      if (window.MPMusic) window.MPMusic.setVolume(Number(ev.target.value) / 100);
      syncMusicUI();
    });

    musicMounted = true;
    syncMusicUI();
  }

  /* ── عقد صوت التفاعل ──
     عناصر الإجابة تُصدر صوتها الخاص من منطق اللعبة عبر MPSfx.feedback،
     فلا يُضاف إليها صوت نقر عام (نقرة + صح/خطأ معًا). أي عنصر جديد
     يستطيع إعلان نفسه بـ data-mp-no-click-sfx بدل تعديل هذه القائمة. */
  const ANSWER_CONTROL = '[data-mp-no-click-sfx],.choice,.ans-btn,.hangman-letter-btn,.memory-card,.match-item,.cb,.sc-btn,.pool-chip,.book-spine'; 

  /* ── أصوات النقر (مرة واحدة، لكل الصفحات) ── */
  let lastClick = 0;
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('a, button, [role="button"], .game-card');
    if (!t) return;
    if (t.closest('.mp-overlay, .mp-modal, .ml-modal, .mpx-toast')) return; // للألعاب أصواتها الخاصة
    if (t.closest(ANSWER_CONTROL)) return;                                  // عناصر الإجابة: صوتها من اللعبة
    if (t.id === 'mpSoundBtn' || t.id === 'mpMusicBtn' || t.closest('#mpMusicPanel')) return;
    const now = Date.now();
    if (now - lastClick < 70) return;
    lastClick = now;
    play('click');
  }, true);

  /* ── صوت فتح النوافذ (مودالات الشرح/الإعدادات/التأكيد) ── */
  let lastFeedback = 0;
  if (window.MutationObserver && document.body) {
    const mo = new MutationObserver(list => {
      for (let i = 0; i < list.length; i++) {
        const nodes = list[i].addedNodes;
        for (let k = 0; k < nodes.length; k++) {
          const n = nodes[k];
          if (!n.classList) continue;
          if (n.classList.contains('mp-overlay--start') || n.classList.contains('mp-overlay--results')) continue;
          if (n.classList.contains('mp-overlay') || n.classList.contains('mp-modal') || n.classList.contains('ml-modal')) {
            const now = Date.now();
            if (now - lastFeedback > 300) { lastFeedback = now; play('modal'); }
            return;
          }
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: false });
  }

  /* ── تنقّل الجوال: كل صفحة تشترك في نفس شريط التنقّل تستحق نفس القائمة المدمجة ──
     الرئيسية تبني زرها في HTML وتديرها بنفسها، فلا نضيف نسخة ثانية. */
  function initNavToggle() {
    const nav = document.querySelector('.nav-container > .nav-links');
    if (!nav) return;
    if (document.getElementById('navToggle')) return;
    const container = nav.parentElement;
    const btn = document.createElement('button');
    btn.id = 'navToggle';
    btn.className = 'nav-toggle';
    btn.type = 'button';
    btn.textContent = '☰';
    btn.setAttribute('aria-label', 'فتح قائمة التنقّل');
    btn.setAttribute('aria-expanded', 'false');
    if (!nav.id) nav.id = 'siteNav';
    btn.setAttribute('aria-controls', nav.id);
    container.insertBefore(btn, nav);
    const set = (open) => {
      nav.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? 'إغلاق قائمة التنقّل' : 'فتح قائمة التنقّل');
      btn.textContent = open ? '✕' : '☰';
    };
    btn.addEventListener('click', () => set(!nav.classList.contains('is-open')));
    nav.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
    window.addEventListener('resize', () => { if (window.innerWidth > 780) set(false); });
  }

  /* ── الصور: تحميل مؤجّل + هيكل تحميل حتى الجاهزية ── */
  function initMedia(scope) {
    const rootEl = scope || document;
    const vh = window.innerHeight || 800;
    rootEl.querySelectorAll('img').forEach(img => {
      if (!img.getAttribute('decoding')) img.setAttribute('decoding', 'async');
      if (!img.getAttribute('loading')) {
        const top = img.getBoundingClientRect().top;
        if (top > vh * 0.85) img.setAttribute('loading', 'lazy');
      }
    });
    /* أغلفة الألعاب: خلفية Shimmer ثم ظهور ناعم عند اكتمال الصورة */
    rootEl.querySelectorAll('.game-icon').forEach(box => {
      const img = box.querySelector('img');
      if (!img || box.classList.contains('mp-media')) return;
      box.classList.add('mp-media');
      const done = () => box.classList.add('is-ready');
      if (img.complete && img.naturalWidth) done();
      else {
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      }
    });
  }

  /* ── التهيئة ── */
  function boot() {
    initNavToggle();
    initMedia(document);
    mountSoundButton();
    mountMusicButton();
    /* الواجهة تتبع حالة المحرّك الفعلية، لا نيّة التشغيل */
    window.addEventListener('mp:music', syncMusicUI);
    document.addEventListener('click', (e) => {
      if (!musicPanel || musicPanel.hidden) return;
      if (musicPanel.contains(e.target) || (musicBtn && musicBtn.contains(e.target))) return;
      closeMusicPanel();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMusicPanel(); });
    window.addEventListener('resize', () => { if (musicPanel && !musicPanel.hidden) placeMusicPanel(); });
    /* بعض الصفحات تبني الرأس بعد التهيئة: محاولات محدودة حتى يوجد مكان الزر */
    let tries = 0;
    const retry = setInterval(() => {
      mountMusicButton();
      if (musicMounted || ++tries > 15) clearInterval(retry);
    }, 200);
    initReveal(document);
    initCounters(document);
    initBars(document);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.MPX = {
    initMedia: initMedia,
    ART: ART,
    art: art,
    badgeArt: badgeArt,
    xpArt: xpArt,
    xpTiers: xpTiers,
    streakArt: streakArt,
    gameArt: gameArt,
    reward: reward,
    notify: notify,
    levelUp: levelUp,
    refresh: refresh,
    initBars: initBars,
    play: play,
    reduced: reduced,
    n: nf
  };
})();
