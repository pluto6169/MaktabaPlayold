/* ============================================================
   MaktabaPlay — Local Question Engine & Adaptive Selector
   اختيار تكيّفي للأسئلة ومنع التكرار محليًا دون API أو خادم.
   ============================================================ */
(function () {
  'use strict';

  const EXPOSURE_KEY = 'maktabaplay.exposure.v1';
  const ITEM_STATS_KEY = 'maktabaplay.itemstats.v1';
  /* الحالات الصالحة للعب العلني — نفس قائمة assets/js/content/content-policy.js
     (PUBLIC_STATUS). كانت المقارنة على 'approved' وحدها، فكانت كل قضايا
     محقق MARC21 المولّدة (demo-approved) تُستبعد، فيصل المتعلم إلى جولة فارغة. */
  const PUBLIC_STATUSES = ['approved', 'demo-approved'];

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { }
  }

  /* تطبيع للمقارنة فقط — لا يُغيّر النص المنشور للمتعلم */
  function normalizeArabicForCompare(text) {
    return String(text == null ? '' : text)
      .normalize('NFKC')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function shuffle(arr) {
    const copy = Array.from(arr || []);
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getExposure(gameId) {
    const all = readJson(EXPOSURE_KEY, {});
    return Array.isArray(all[gameId]) ? all[gameId] : [];
  }

  function markExposed(gameId, itemIds) {
    if (!gameId || !Array.isArray(itemIds) || !itemIds.length) return;
    const all = readJson(EXPOSURE_KEY, {});
    const prev = Array.isArray(all[gameId]) ? all[gameId] : [];
    const merged = Array.from(new Set(prev.concat(itemIds.map(String)))).slice(-300);
    all[gameId] = merged;
    writeJson(EXPOSURE_KEY, all);
  }

  function clearExposure(gameId) {
    const all = readJson(EXPOSURE_KEY, {});
    delete all[gameId];
    writeJson(EXPOSURE_KEY, all);
  }

  function itemIdOf(item, fallbackIdx) {
    return String(item && (item.id || item.key || item.q || item.title || item.word || item.topic || fallbackIdx));
  }

  /* اختيار دفعة أسئلة معتمدة مع أولوية غير المعروض والمفاهيم الأضعف */
  function selectBatch(items, opts) {
    const options = opts || {};
    const gameId = options.gameId || 'default';
    const count = options.count || 0;
    const approvedOnly = options.approvedOnly !== false;

    const eligible = (Array.isArray(items) ? items : []).filter(item => {
      if (!item) return false;
      if (approvedOnly && item.status && PUBLIC_STATUSES.indexOf(item.status) === -1) return false;
      return true;
    });

    if (!eligible.length) return [];

    let seen = new Set(getExposure(gameId));
    let unseen = eligible.filter((it, i) => !seen.has(itemIdOf(it, i)));
    if (unseen.length < Math.min(count || eligible.length, eligible.length)) {
      // استنفد الطالب معظم البنك: نعيد دورة التعرض بترتيب جديد
      clearExposure(gameId);
      seen = new Set();
      unseen = eligible.slice();
    }

    let conceptWeakness = {};
    try {
      if (window.MPProgress && typeof window.MPProgress.conceptStats === 'function') {
        conceptWeakness = window.MPProgress.conceptStats() || {};
      }
    } catch (e) { }

    const scored = shuffle(unseen).map((item, idx) => {
      const cid = item.conceptId || '';
      const st = cid && conceptWeakness[cid] ? conceptWeakness[cid] : null;
      const acc = st && st.attempts ? (st.correct / st.attempts) : 0.7;
      // أولوية أعلى للمفاهيم ذات الدقة الأقل
      const priority = (1 - acc) + Math.random() * 0.35;
      return { item, priority, id: itemIdOf(item, idx) };
    });

    scored.sort((a, b) => b.priority - a.priority);
    const chosen = count > 0 ? scored.slice(0, Math.min(count, scored.length)) : scored;
    return chosen.map(entry => entry.item);
  }

  function recordItemOutcome(gameId, itemId, conceptId, outcome) {
    if (!gameId || !itemId) return;
    markExposed(gameId, [itemId]);
    const stats = readJson(ITEM_STATS_KEY, {});
    const key = gameId + '|' + String(itemId);
    const row = stats[key] || { shown: 0, correct: 0, wrong: 0, timeout: 0, conceptId: conceptId || '' };
    row.shown += 1;
    if (outcome === 'correct') row.correct += 1;
    else if (outcome === 'timeout') row.timeout += 1;
    else row.wrong += 1;
    row.lastAt = Date.now();
    stats[key] = row;
    writeJson(ITEM_STATS_KEY, stats);
  }

  function getItemStats() {
    return readJson(ITEM_STATS_KEY, {});
  }

  window.MPQuestions = {
    normalizeArabicForCompare: normalizeArabicForCompare,
    shuffle: shuffle,
    selectBatch: selectBatch,
    markExposed: markExposed,
    clearExposure: clearExposure,
    recordItemOutcome: recordItemOutcome,
    getItemStats: getItemStats
  };
})();
