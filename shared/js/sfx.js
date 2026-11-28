/* ============================================================
   MaktabaPlay — SFX bridge (توافق قديم)
   كان هذا الملف يشغّل محرك WebAudio منفصلًا ومفتاح كتم خاصًا به،
   فيتعارض مع محرك game-settings.js الموحّد (المستخدم في كل الألعاب).
   الآن هو جسر رقيق فوق MPSettings/MPSfx: لا AudioContext ثانيًا،
   ولا مفتاح كتم ثانٍ، ونفس مستوى الصوت والتفضيلات.

   الاستخدام القديم ما زال يعمل: MPSfx.play('correct' | 'wrong' | 'click' | 'win' | 'lose')
   ============================================================ */
(function () {
  'use strict';

  const LEGACY_KEY = 'maktaba:sfx:muted';
  const ALIAS = { correct: 'ok', wrong: 'bad', lose: 'bad', win: 'win', click: 'click' };

  /* ترحيل تفضيل الكتم القديم مرة واحدة إلى الإعدادات الموحّدة */
  try {
    if (window.MPSettings && localStorage.getItem(LEGACY_KEY) === '1') {
      window.MPSettings.set({ sound: false });
      localStorage.removeItem(LEGACY_KEY);
    }
  } catch (e) { /* التخزين غير متاح */ }

  if (window.MPSettings && window.MPSettings.sfx) {
    /* لا نستبدل MPSfx إن كان المحرك الموحّد قد عرّفه بالفعل */
    if (!window.MPSfx) {
      window.MPSfx = {
        play(name) {
          try { window.MPSettings.sfx(ALIAS[name] || name); } catch (e) { }
        },
        isMuted: () => window.MPSettings.get().sound === false,
        setMuted(value) {
          window.MPSettings.set({ sound: !value });
          return window.MPSettings.get().sound === false;
        },
        toggleMute() {
          window.MPSettings.toggle('sound');
          return window.MPSettings.get().sound === false;
        },
        getVolume: () => window.MPSettings.volume(),
        setVolume: v => window.MPSettings.setVolume(v)
      };
    }
    return;
  }

  /* احتياط: صفحة لا تحمّل game-settings.js — نتجاهل الصوت بلا أخطاء */
  console.warn('MPSfx: game-settings.js غير محمّل؛ المؤثرات الصوتية معطّلة في هذه الصفحة.');
  window.MPSfx = window.MPSfx || {
    play() { },
    isMuted: () => true,
    setMuted() { return true; },
    toggleMute() { return true; },
    getVolume: () => 0,
    setVolume: () => 0
  };
})();
