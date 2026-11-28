/* ============================================================
   MaktabaPlay — موسيقى الخلفية (طبقة واحدة مركزية)
   موسيقى تأليف أصلي تُولَّد داخل هذا الملف نفسه (Web Audio)، بلا ملف
   صوتي وبلا عيّنات أو تسجيل لأي طرف ثالث — فلا توجد حقوق إنتاج أخرى
   غير حقوق المؤلف التي يملكها المشروع. السجل الكامل في
   docs/AUDIO_ASSET_LICENSES.md (الحالة: cleared).

   السلوك:
   - لا تشغيل تلقائي عند تحميل الصفحة: التشغيل يبدأ فقط من زر «ابدأ اللعب».
   - حلقة لا نهائية مولّدة بلا نقطة قطع (لا ملف ولا loop point).
   - تحكّم مستقل تمامًا عن المؤثرات: musicEnabled / musicVolume.
   - تتوقف/تخفت عند الإيقاف المؤقت أو شاشة النتائج أو إخفاء التبويب.
   - نسخة واحدة فقط في الصفحة.

   API: MPMusic.start() · pause() · resume() · stop()
        setEnabled(bool) · setVolume(0..1) · isRunning() · state()
   ============================================================ */
(function () {
  'use strict';

  const DEF_VOL = 0.18;          // مستوى هادئ افتراضيًا (١٥–٢٠٪)
  const PENTA = [293.66, 349.23, 392.00, 440.00, 523.25, 587.33]; // D صغير خماسي
  /* تتابع هادئ من الألوان المتناغمة (تأليف أصلي، بلا اقتباس من عمل قائم) */
  const CHORDS = [
    [146.83, 174.61, 220.00, 293.66],
    [116.54, 146.83, 174.61, 233.08],
    [130.81, 155.56, 196.00, 261.63],
    [110.00, 138.59, 164.81, 220.00]
  ];

  let ac = null, master = null, bus = null;
  let drone = [], air = null, padTimer = 0, bellTimer = 0, gen = 0;
  let running = false, suspended = false, chordIndex = 0;

  function s() {
    try { return window.MPSettings ? window.MPSettings.get() : {}; } catch (e) { return {}; }
  }
  function enabled() { return s().music !== false; }
  function volume() {
    const v = Number(s().musicVolume);
    return Math.max(0, Math.min(1, isFinite(v) ? v : DEF_VOL));
  }
  function targetGain() { return enabled() ? volume() : 0; }

  function ensureCtx() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.0001;
      master.connect(ac.destination);
      bus = ac.createGain();
      bus.gain.value = 1;
      bus.connect(master);
    } catch (e) { ac = null; }
    return ac;
  }

  function fade(to, seconds) {
    if (!ac || !master) return;
    const g = master.gain;
    const t = ac.currentTime;
    const now = Math.max(0.0001, g.value);
    g.cancelScheduledValues(t);
    g.setValueAtTime(now, t);
    g.linearRampToValueAtTime(Math.max(0.0001, to), t + Math.max(0.05, seconds));
  }

  /* ── طبقة الدرون: أساس ثابت منخفض ── */
  function buildDrone(g) {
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
    return g;
  }

  /* ── طبقة الهواء: ضجيج مُرشَّح خفيف يوحي بالفضاء الحجري ── */
  function buildAir() {
    const len = 4 * ac.sampleRate;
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

  /* ── طبقة الوسائد: أكورد متغيّر كل ١٠ ثوانٍ ── */
  function playChord() {
    if (!running || !ac) return;
    const notes = CHORDS[chordIndex % CHORDS.length];
    chordIndex++;
    const myGen = gen;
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
      if (myGen !== gen) { try { osc.stop(); } catch (e) { } }
    });
  }

  /* ── طبقة الجرس: نغمة نادرة متباعدة ── */
  function playBell() {
    if (!running || !ac) return;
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

  function schedule() {
    padTimer = setInterval(playChord, 10000);
    (function loopBell() {
      bellTimer = setTimeout(() => {
        if (!running) return;
        playBell();
        loopBell();
      }, 7000 + Math.random() * 6000);
    })();
  }

  function teardown() {
    clearInterval(padTimer); padTimer = 0;
    clearTimeout(bellTimer); bellTimer = 0;
    gen++;
    drone.forEach(o => { try { o.stop(); } catch (e) { } });
    drone = [];
    if (air) { try { air.stop(); } catch (e) { } air = null; }
    if (bus) { try { bus.disconnect(); } catch (e) { } }
    bus = null; master = null;
    if (ac) { try { ac.close(); } catch (e) { } }
    ac = null;
  }

  function start() {
    if (!enabled() || volume() <= 0) return false;
    if (running) return true;
    if (!ensureCtx()) return false;
    /* التشغيل يبدأ من فعل مستخدم حقيقي؛ وقد ترفضه سياسة التشغيل التلقائي */
    const resume = ac.resume ? ac.resume() : Promise.resolve();
    running = true;
    suspended = false;
    Promise.resolve(resume)
      .then(() => {
        if (ac && ac.state !== 'running') { running = false; suspended = false; }
      })
      .catch(() => { running = false; suspended = false; });
    gen++;
    bus = ac.createGain();
    bus.connect(master);
    buildDrone();
    buildAir();
    fade(targetGain(), 2.4);
    playChord();
    schedule();
    return true;
  }

  function pause(seconds) {
    if (!running) return;
    fade(0, seconds == null ? 0.7 : seconds);
    if (ac && ac.suspend) {
      setTimeout(() => {
        if (!running || !ac) return;
        ac.suspend().then(() => { suspended = true; }).catch(() => { });
      }, 750);
    }
  }

  function resume() {
    if (!running || volume() <= 0 || !enabled()) return;
    if (!ac) return;
    if (suspended && ac.resume) ac.resume().then(() => { suspended = false; }).catch(() => { });
    fade(targetGain(), 1.1);
  }

  function stop() {
    if (!running) return;
    running = false;
    fade(0, 0.5);
    setTimeout(teardown, 620);
  }

  function overlayOpen() {
    return !!document.querySelector(
      '.mp-overlay--pause, .mp-overlay--results, .mp-overlay--end-screen, #win-overlay[style*="opacity: 1"], #gameover-overlay.active'
    );
  }

  /* ── مراقبة الحالة: توقف مؤقت/نتائج/إخفاء التبويب ── */
  let held = false;
  setInterval(() => {
    if (!running) return;
    const open = overlayOpen();
    if (open && !held) { held = true; pause(0.5); }
    else if (!open && held) { held = false; resume(); }
  }, 400);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause(0.4);
    else if (!overlayOpen()) resume();
  });

  window.MPMusic = {
    start, pause, resume, stop,
    isRunning: () => running,
    setEnabled(on) {
      try { window.MPSettings.set({ music: !!on }); } catch (e) { }
      if (on) { if (running) resume(); } else stop();
    },
    setVolume(v) {
      const val = Math.max(0, Math.min(1, Number(v) || 0));
      try { window.MPSettings.set({ musicVolume: val }); } catch (e) { }
      if (running) { if (val <= 0) fade(0, 0.4); else fade(val, 0.35); }
    },
    state: () => ({
      enabled: enabled(), volume: volume(), running: running,
      ctx: ac ? ac.state : 'none',
      gain: master ? Math.round(master.gain.value * 1000) / 1000 : 0
    })
  };
})();
