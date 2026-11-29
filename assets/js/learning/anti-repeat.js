/* ============================================================
   MaktabaPlay — Anti-Repeat
   منع التكرار الدلالي: البصمة تعتمد على القالب + الوقائع،
   لا على ترتيب الخيارات أو صياغة السؤال.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'maktabaplay.recent.v1';
  const CAP = 220;

  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      const obj = raw ? JSON.parse(raw) : null;
      return obj && typeof obj === 'object' ? obj : {};
    } catch (e) { return {}; }
  }

  function write(obj) {
    try { localStorage.setItem(KEY, JSON.stringify(obj)); } catch (e) { }
  }

  function signature(templateId, facts) {
    const list = Array.isArray(facts) ? facts : [facts];
    return templateId + '|' + list.map(String).sort().join('~');
  }

  function recent(gameId) {
    const all = read();
    return Array.isArray(all[gameId]) ? all[gameId] : [];
  }

  function mark(gameId, signatures) {
    if (!gameId || !signatures || !signatures.length) return;
    const all = read();
    const prev = Array.isArray(all[gameId]) ? all[gameId] : [];
    const merged = prev.concat(signatures.filter(Boolean).map(String));
    all[gameId] = merged.slice(-CAP);
    write(all);
  }

  function clear(gameId) {
    const all = read();
    if (gameId) delete all[gameId];
    write(gameId ? all : {});
  }

  function wasSeen(gameId, sig) {
    return recent(gameId).indexOf(sig) > -1;
  }

  window.MPAntiRepeat = { signature, recent, mark, clear, wasSeen, KEY };
})();
