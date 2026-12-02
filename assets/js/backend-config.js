/* ============================================================
   MaktabaPlay — Backend configuration (public, no secrets)
   اترك apiUrl فارغًا للوضع المحلي الحالي (Static / Local-first).
   عند وضع عنوان Worker صحيح يُفعَّل الاتصال بالمزامنة ولوحة المحتوى.
   مثال:
     window.MPBackendConfig = { apiUrl: 'https://maktabaplay-api.example.workers.dev' };
   ============================================================ */
(function () {
  'use strict';

  var existing = window.MPBackendConfig || {};
  var apiUrl = String(existing.apiUrl || '').trim().replace(/\/+$/, '');

  window.MPBackendConfig = {
    /* عنوان API العام فقط — لا أسرار هنا أبدًا */
    apiUrl: apiUrl,
    enabled: /^https?:\/\//i.test(apiUrl),
    /* لا يُرسل أي حدث تعليمي بلا موافقة صريحة */
    consentRequired: existing.consentRequired !== false,
    feedbackEnabled: existing.feedbackEnabled !== false,
    syncBatchSize: Number(existing.syncBatchSize) > 0 ? Number(existing.syncBatchSize) : 25
  };
})();
