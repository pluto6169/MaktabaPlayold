/* ============================================================
   MaktabaPlay — Game Settings & Sound
   إعدادات موحّدة محفوظة محليًا + محرك مؤثرات صوتية خفيف (WebAudio).
   التخزين: maktabaplay.settings.v1
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'maktabaplay.settings.v1';
  const DEFAULTS = {
    sound: true,
    volume: 0.7,         // 0..1 — يُستخدم في كل المؤثرات (MPSfx)
    music: true,         // موسيقى الخلفية — مستقلة تمامًا عن المؤثرات (MPMusic)
    musicVolume: 0.18,   // 0..1 — مستوى هادئ افتراضيًا
    motion: 'full',      // full | reduced
    noTimer: false,
    difficulty: {},      // { gameId: levelId }
    rounds: {}           // { gameId: value }
  };

  function read() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
      return Object.assign({}, DEFAULTS, raw, {
        difficulty: Object.assign({}, raw.difficulty || {}),
        rounds: Object.assign({}, raw.rounds || {})
      });
    } catch (e) {
      return Object.assign({}, DEFAULTS, { difficulty: {}, rounds: {} });
    }
  }

  function write(obj) {
    try { localStorage.setItem(KEY, JSON.stringify(obj)); } catch (e) { /* التخزين غير متاح */ }
  }

  let state = read();

  function applyMotion() {
    document.documentElement.setAttribute('data-mp-motion', state.motion === 'reduced' ? 'reduced' : 'full');
  }
  applyMotion();

  /* ── محرك الصوت ── */
  let ac = null;
  function ctx() {
    if (!state.sound) return null;
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
      }
      if (ac.state === 'suspended' && ac.resume) ac.resume();
      return ac;
    } catch (e) { return null; }
  }

  function tone(freq, start, dur, type, gain) {
    const c = ctx();
    if (!c) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, c.currentTime + start);
    g.gain.setValueAtTime(0.0001, c.currentTime + start);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, c.currentTime + start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
    osc.connect(g); g.connect(c.destination);
    osc.start(c.currentTime + start);
    osc.stop(c.currentTime + start + dur + 0.02);
  }

  function sfx(name) {
    if (!state.sound) return;
    const v = Math.max(0, Math.min(1, state.volume == null ? 0.7 : Number(state.volume)));
    if (v <= 0) return;
    switch (name) {
      case 'click': tone(520, 0, .06, 'triangle', .05 * v); break;
      case 'ok':
        tone(660, 0, .1, 'sine', .07 * v);
        tone(880, .09, .14, 'sine', .06 * v);
        break;
      case 'bad':
        tone(240, 0, .14, 'sawtooth', .05 * v);
        tone(180, .1, .18, 'sawtooth', .045 * v);
        break;
      case 'win':
        [523, 659, 784, 1046].forEach((f, i) => tone(f, i * .1, .22, 'triangle', .07 * v));
        break;
      case 'start':
        [392, 523, 659].forEach((f, i) => tone(f, i * .07, .16, 'triangle', .06 * v));
        break;
      case 'complete':
        [523, 659, 784, 1046].forEach((f, i) => tone(f, i * .09, .24, 'sine', .065 * v));
        break;
      case 'xp':
        tone(1046, 0, .09, 'triangle', .06 * v);
        tone(1318, .07, .12, 'triangle', .05 * v);
        break;
      case 'badge':
        tone(784, 0, .1, 'triangle', .06 * v);
        tone(988, .09, .12, 'triangle', .055 * v);
        tone(1174, .19, .16, 'sine', .05 * v);
        break;
      case 'levelup':
        [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * .075, .22, 'triangle', .06 * v));
        break;
      case 'milestone':
        [440, 554, 659, 880].forEach((f, i) => tone(f, i * .1, .26, 'sine', .06 * v));
        break;
      case 'modal': tone(360, 0, .09, 'sine', .045 * v); break;
      case 'pause': tone(420, 0, .08, 'sine', .05 * v); tone(320, .08, .1, 'sine', .04 * v); break;
      case 'tick': tone(880, 0, .04, 'square', .025 * v); break;
      default: tone(600, 0, .07, 'sine', .05 * v);
    }
  }

  window.MPSettings = {
    get: () => Object.assign({}, state),
    set(patch) {
      state = Object.assign({}, state, patch);
      if (patch.difficulty) state.difficulty = Object.assign({}, patch.difficulty);
      if (patch.rounds) state.rounds = Object.assign({}, patch.rounds);
      write(state);
      applyMotion();
      return state;
    },
    toggle(key) {
      const patch = {};
      patch[key] = !state[key];
      this.set(patch);
      sfx('click');
      return state[key];
    },
    volume() { return Math.max(0, Math.min(1, state.volume == null ? 0.7 : Number(state.volume))); },
    setVolume(value, silent) {
      const v = Math.max(0, Math.min(1, Number(value)));
      state = Object.assign({}, state, { volume: v, sound: v > 0 });
      write(state);
      if (!silent) sfx('click');
      return v;
    },
    isMuted() { return state.sound === false; },
    /* الموسيقى: مفتاح ومستوى منفصلان عن المؤثرات، ولا يغيّر أحدهما الآخر */
    musicOn() { return state.music !== false; },
    setMusic(on) {
      state = Object.assign({}, state, { music: !!on });
      write(state);
      return state.music;
    },
    musicVolume() {
      const v = Number(state.musicVolume);
      return Math.max(0, Math.min(1, isFinite(v) ? v : DEFAULTS.musicVolume));
    },
    setMusicVolume(value) {
      const v = Math.max(0, Math.min(1, Number(value)));
      state = Object.assign({}, state, { musicVolume: v });
      write(state);
      return v;
    },
    difficulty(game, fallback) { return state.difficulty[game] || fallback; },
    setDifficulty(game, value) {
      const map = Object.assign({}, state.difficulty);
      map[game] = value;
      this.set({ difficulty: map });
    },
    rounds(game, fallback) { return state.rounds[game] || fallback; },
    setRounds(game, value) {
      const map = Object.assign({}, state.rounds);
      map[game] = value;
      this.set({ rounds: map });
    },
    sfx,
    reset() {
      state = Object.assign({}, DEFAULTS, { difficulty: {}, rounds: {} });
      write(state);
      applyMotion();
    }
  };

  /* ── واجهة الصوت الموحّدة (MPSfx) ──
     اسم واحد تستخدمه كل الصفحات وgame-shell وmp-experience.js،
     فوق نفس المحرك والتخزين — لا نظام صوت ثانٍ. */
  const ALIAS = { correct: 'ok', wrong: 'bad', lose: 'bad' };
  let lastFeedbackAt = 0;

  function play(name) {
    try { sfx(ALIAS[name] || name || 'click'); } catch (e) { }
  }

  /** نقطة الرد الفعل الوحيدة: تُستدعى من منطق اللعبة نفسه (صح/خطأ)، لا من تغيّر أصناف CSS */
  function feedback(kind) {
    const now = Date.now();
    if (now - lastFeedbackAt < 140) return; // يمنع تكرار الصوت عند تقييم عدة عناصر في نفس اللحظة
    lastFeedbackAt = now;
    play(kind === 'correct' ? 'ok' : kind === 'wrong' ? 'bad' : (kind || 'click'));
  }

  window.MPSfx = {
    play,
    feedback,
    isMuted: () => window.MPSettings.isMuted(),
    toggleMute() {
      const on = window.MPSettings.toggle('sound');
      return !on;
    },
    getVolume: () => window.MPSettings.volume(),
    setVolume: (v, silent) => window.MPSettings.setVolume(v, silent),
    names: ['click', 'ok', 'bad', 'win', 'start', 'complete', 'xp', 'badge', 'levelup', 'milestone', 'modal', 'pause', 'tick']
  };
})();
