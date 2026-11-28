/* ============================================================
   MaktabaPlay — موسيقى الخلفية (طبقة واحدة مركزية لكل الصفحات)

   موسيقى تأليف أصلي تُولَّد داخل هذا الملف نفسه (Web Audio)، بلا ملف
   صوتي وبلا عيّنات أو تسجيل لأي طرف ثالث — فلا توجد حقوق إنتاج أخرى
   غير حقوق المؤلف التي يملكها المشروع. السجل الكامل في
   docs/AUDIO_ASSET_LICENSES.md (الحالة: cleared).

   السلوك:
   - لا تشغيل تلقائي قبل موافقة صريحة. الموافقة تُحفظ في
     maktabaplay.music.v1 عند أول تشغيل من فعل مستخدم؛ وبعدها تُحاول
     الصفحة الاستعادة عند التحميل فقط إذا سمح المتصفح.
   - لا موسيقى أثناء شاشة الشرح أو الإيقاف المؤقت أو النتائج أو تقارير
     إدارة المكتبة: يبقى التشغيل مستمرًا مع خفض خفيف عند النتائج فقط.
   - إخفاء التبويب يوقف الصوت ويجمّد الجدولة (توفير موارد)، والعودة
     تستأنف بسلاسة.
   - تحكّم مستقل تمامًا عن المؤثرات: music / musicVolume.
   - نسخة واحدة فقط في الصفحة، ومصدر صوت واحد لا يتكرر.

   القيود المعروفة:
   - الانتقال بين مستندات HTML كاملة يهدم AudioContext، لذا يبدأ التشغيل
     من جديد بعد كل تنقّل كامل (بخفض تدريجي للدخول). لا يمكن الحفاظ على
     تدفّق صوتي واحد عبر التنقّل الكامل دون قشرة تطبيق SPA.

   API:
     MPMusic.start(explicit) · pause() · resume() · stop()
     duck(level) · unduck()
     setEnabled(bool) · setVolume(0..1) · toggle()
     isRunning() · state()

   حدث: window 'mp:music' (detail = state())
   ============================================================ */
(function () {
  'use strict';

  const OPT_KEY = 'maktabaplay.music.v1'; // '1' = المستخدم وافق صراحة على الموسيقى
  const DEF_VOL = 0.18;                  // مستوى هادئ افتراضيًا
  const DUCK = 0.4;                      // خفض عند النتائج/التقارير
  const PENTA = [293.66, 349.23, 392.00, 440.00, 523.25, 587.33]; // D صغير خماسي
  /* تتابع هادئ من الألوان المتناغمة (تأليف أصلي، بلا اقتباس من عمل قائم) */
  const CHORDS = [
    [146.83, 174.61, 220.00, 293.66],
    [116.54, 146.83, 174.61, 233.08],
    [130.81, 155.56, 196.00, 261.63],
    [110.00, 138.59, 164.81, 220.00]
  ];

  let ac = null, master = null, bus = null;
  let drone = [], air = null;
  let padTimer = 0, bellTimer = 0, bellToken = 0;
  let chordIndex = 0;

  /* حالة واحدة واضحة: نيّة التشغيل + ما يقوله محرّك الصوت فعلًا */
  let playing = false;   // بُنيت الطبقات ونحن نريد السماع
  let blocked = false;   // رفض المتصفح بدء/استئناف المحرّك
  let ducked = false;
  let duckLevel = DUCK;
  let hidden = false;
  let token = 0;         // يبطل العمليات المؤجّلة (suspend/teardown) بعد تغيّر القرار

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }

  function prefs() {
    try { return window.MPSettings ? window.MPSettings.get() : {}; } catch (e) { return {}; }
  }
  function enabled() { return prefs().music !== false; }
  function volume() {
    const v = Number(prefs().musicVolume);
    return clamp01(isFinite(v) ? v : DEF_VOL);
  }
  function optedIn() {
    try { return localStorage.getItem(OPT_KEY) === '1'; } catch (e) { return false; }
  }
  function setOptedIn() {
    try { localStorage.setItem(OPT_KEY, '1'); } catch (e) { }
  }
  function targetGain() {
    if (!enabled()) return 0;
    return clamp01(volume() * (ducked ? duckLevel : 1));
  }
  function audioState() { return ac ? ac.state : 'none'; }
  function isAudible() { return !!playing && audioState() === 'running'; }

  function emit() {
    try { window.dispatchEvent(new CustomEvent('mp:music', { detail: state() })); } catch (e) { }
  }

  function state() {
    const ctx = audioState();
    return {
      enabled: enabled(),
      volume: volume(),
      playing: playing,
      running: !!(playing && ctx === 'running'),
      blocked: !!blocked,
      ducked: ducked,
      hidden: hidden,
      ctx: ctx,
      gain: master ? Math.round(Math.max(0, master.gain.value) * 1000) / 1000 : 0
    };
  }

  /* ── المحرّك ── */
  function ensureCtx() {
    if (ac && ac.state !== 'closed') return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.0001;
      master.connect(ac.destination);
      ac.onstatechange = onCtxState;
    } catch (e) { ac = null; master = null; }
    return ac;
  }

  function fade(to, seconds) {
    if (!ac || !master) return;
    const g = master.gain;
    const t = ac.currentTime;
    const dur = Math.max(0.06, seconds == null ? 0.6 : seconds);
    const now = Math.max(0.0001, g.value);
    const goal = Math.max(0.0001, to);
    try {
      g.cancelScheduledValues(t);
      g.setValueAtTime(now, t);
      g.linearRampToValueAtTime(goal, t + dur);
    } catch (e) {
      try { g.value = goal; } catch (e2) { }
    }
  }

  function onCtxState() {
    if (!ac) return;
    if (ac.state === 'running') {
      blocked = false;
      if (playing) {
        fade(targetGain(), hidden ? 0.4 : 1.4);
        if (!hidden) schedule();
        else unschedule();
      }
    } else {
      unschedule();
    }
    emit();
  }

  /* ── طبقة الدرون: أساس ثابت منخفض ── */
  function buildDrone() {
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.4;
    filter.connect(bus);
    [73.42, 110.00, 146.83].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = i === 2 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      osc.detune.value = i === 1 ? -6 : 4;
      gain.gain.value = i === 2 ? 0.045 : 0.075;
      osc.connect(gain); gain.connect(filter);
      osc.start();
      drone.push(osc);
    });
  }

  /* ── طبقة الهواء: ضجيج مُرشَّح خفيف يوحي بالفضاء الحجري ── */
  function buildAir() {
    const len = 3 * ac.sampleRate;
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 760;
    bp.Q.value = 0.6;
    const gain = ac.createGain();
    gain.gain.value = 0.045;
    src.connect(bp); bp.connect(gain); gain.connect(bus);
    src.start();
    air = src;
  }

  function buildLayers() {
    if (!ac || bus) return;
    bus = ac.createGain();
    bus.gain.value = 1;
    bus.connect(master);
    buildDrone();
    buildAir();
  }

  /* ── طبقة الوسائد: أكورد متغيّر كل ١٠ ثوانٍ ── */
  function playChord() {
    if (!ac || !playing || ac.state !== 'running') return;
    const notes = CHORDS[chordIndex % CHORDS.length];
    chordIndex++;
    notes.forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const lp = ac.createBiquadFilter();
      const t = ac.currentTime + i * 0.35;
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      osc.detune.value = (i % 2 ? -5 : 5);
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.05, t + 3.4);
      gain.gain.linearRampToValueAtTime(0.0001, t + 12);
      osc.connect(lp); lp.connect(gain); gain.connect(bus);
      osc.start(t);
      osc.stop(t + 12.4);
    });
  }

  /* ── طبقة الجرس: نغمة نادرة متباعدة ── */
  function playBell() {
    if (!ac || !playing || ac.state !== 'running') return;
    const freq = PENTA[Math.floor(Math.random() * PENTA.length)];
    const t = ac.currentTime + 0.05;
    const osc = ac.createOscillator();
    const osc2 = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine'; osc.frequency.value = freq;
    osc2.type = 'triangle'; osc2.frequency.value = freq * 2.004;
    const g2 = ac.createGain();
    g2.gain.value = 0.25;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.035, t + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 4.2);
    osc.connect(gain);
    osc2.connect(g2); g2.connect(gain);
    gain.connect(bus);
    osc.start(t); osc2.start(t);
    osc.stop(t + 4.4); osc2.stop(t + 4.4);
  }

  /* جدولة واحدة فقط، ولا شيء يُجدول والمحرّك موقوف أو التبويب مخفي */
  function schedule() {
    if (!ac || !playing || ac.state !== 'running' || document.hidden) return;
    if (!padTimer) {
      playChord();
      padTimer = setInterval(() => {
        if (!ac || !playing || ac.state !== 'running') return;
        playChord();
      }, 10000);
    }
    if (bellTimer) return; // حلقة الجرس قائمة أصلًا
    bellToken++;
    const my = bellToken;
    (function loopBell() {
      bellTimer = setTimeout(() => {
        if (my !== bellToken || !ac || !playing) return;
        if (ac.state === 'running' && !document.hidden) playBell();
        loopBell();
      }, 7000 + Math.random() * 6000);
    })();
  }

  function unschedule() {
    if (padTimer) { clearInterval(padTimer); padTimer = 0; }
    if (bellTimer) { clearTimeout(bellTimer); bellTimer = 0; }
    bellToken++;
  }

  function teardown() {
    token++;
    unschedule();
    drone.forEach(o => { try { o.stop(); } catch (e) { } });
    drone = [];
    if (air) { try { air.stop(); } catch (e) { } air = null; }
    if (bus) { try { bus.disconnect(); } catch (e) { } bus = null; }
    if (master) { try { master.disconnect(); } catch (e) { } master = null; }
    if (ac) {
      const ctx = ac;
      ac = null;
      try { ctx.onstatechange = null; } catch (e) { }
      try { ctx.close(); } catch (e) { }
    }
    playing = false;
    blocked = false;
    ducked = false;
    hidden = false;
  }

  /* ── التشغيل ── */
  function tryResume() {
    if (!ac) return Promise.resolve(false);
    if (ac.state === 'running') return Promise.resolve(true);
    if (!ac.resume) return Promise.resolve(false);
    return Promise.resolve(ac.resume()).then(
      () => audioState() === 'running',
      () => false
    );
  }

  function start(explicit) {
    if (!enabled() || volume() <= 0) return false;
    if (explicit) setOptedIn();
    if (playing && ac) { resume(); return true; }
    if (!ensureCtx()) return false;
    playing = true;
    ducked = false;
    hidden = !!document.hidden;
    buildLayers();
    fade(targetGain(), 2.6);
    tryResume().then(ok => {
      if (!ac) return;
      blocked = !ok;
      if (ok) { fade(targetGain(), 2.6); if (!document.hidden) schedule(); }
      emit();
    });
    emit();
    return true;
  }

  /* ── استئناف ── */
  function resume() {
    if (!playing) { start(false); return; }
    if (!ac) return;
    hidden = false;
    token++;
    if (ac.state === 'running') {
      blocked = false;
      fade(targetGain(), 1.2);
      schedule();
      emit();
      return;
    }
    tryResume().then(ok => {
      if (!ac) return;
      blocked = !ok;
      if (ok) { fade(targetGain(), 1.2); if (!document.hidden) schedule(); }
      emit();
    });
  }

  /* ── إيقاف مؤقت لأسباب تقنية (تبويب مخفي) ── */
  function pause(seconds) {
    if (!playing || !ac) return;
    hidden = true;
    const my = ++token;
    fade(0, seconds == null ? 0.5 : seconds);
    setTimeout(() => {
      if (my !== token || !ac || !hidden) return; // عاد المستخدم قبل انقضاء المهلة
      unschedule();
      try { ac.suspend(); } catch (e) { }
    }, 650);
  }

  /* ── خفض/رفع (النتائج والتقارير) بلا قطع التشغيل ── */
  function duck(level) {
    duckLevel = clamp01(level == null ? DUCK : Number(level)) || DUCK;
    if (duckLevel < 0.1) duckLevel = 0.1;
    if (ducked) { if (playing) fade(targetGain(), 0.4); return; }
    ducked = true;
    if (playing) fade(targetGain(), 0.5);
    emit();
  }
  function unduck() {
    if (!ducked) return;
    ducked = false;
    if (playing) fade(targetGain(), 0.9);
    emit();
  }

  function stop() {
    token++;
    if (!playing) { teardown(); emit(); return; }
    fade(0, 0.35);
    const my = token;
    setTimeout(() => { if (my === token) { teardown(); emit(); } }, 480);
  }

  /* ── التبويب المخفي: سلوك منفصل تمامًا عن نوافذ اللعب ── */
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause(0.5);
    else if (playing) resume();
  });

  /* ── التفضيلات ── */
  function setEnabled(on) {
    try { if (window.MPSettings) window.MPSettings.setMusic(!!on); } catch (e) { }
    if (on) {
      setOptedIn();
      /* مستوى صفر + تشغيل = استعادة المستوى الهادئ الافتراضي بدل صمت محيّر */
      if (volume() <= 0) { try { if (window.MPSettings) window.MPSettings.setMusicVolume(DEF_VOL); } catch (e) { } }
      if (playing) resume(); else start(true);
    } else {
      stop();
    }
    emit();
  }

  function setVolume(v) {
    const val = clamp01(Number(v) || 0);
    try { if (window.MPSettings) window.MPSettings.setMusicVolume(val); } catch (e) { }
    if (val <= 0) {
      if (playing) fade(0, 0.35);
      emit();
      return;
    }
    if (!enabled()) return;
    if (!playing) { start(true); return; }  // من الصفر إلى مسموع = استعادة عند السماح
    if (ac && ac.state !== 'running') { resume(); return; }
    fade(targetGain(), 0.45);
    emit();
  }

  window.MPMusic = {
    start: start,
    pause: pause,
    resume: resume,
    stop: stop,
    duck: duck,
    unduck: unduck,
    setEnabled: setEnabled,
    setVolume: setVolume,
    toggle: function () { const on = !enabled(); setEnabled(on); return on; },
    isRunning: isAudible,
    state: state,
    optedIn: optedIn
  };

  /* ── استعادة عند التحميل: فقط بعد موافقة سابقة، وفقط إذا سمح المتصفح ── */
  setTimeout(function () {
    if (!optedIn() || !enabled() || volume() <= 0) { emit(); return; }
    start(false);
  }, 280);
})();
