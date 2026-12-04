/* ============================================================
   MaktabaPlay — «إدارة بياناتي» (MPDataCenter)

   يعرض التقييمات التي يملك هذا المتصفح سرّ حذفها، ويحذف كلاً منها
   من الخادم بسرّه المحفوظ. الأسرار لا تخرج من MPFeedback إلى الصفحة:
   هنا معرّفات التقييم وأسماء الألعاب فقط.

   لا يعرض أزرارًا وهمية: إذا لم يكن الخادم مهيّأ يقول ذلك صريحًا.
   ============================================================ */
(function () {
  'use strict';

  var MOUNT = '[data-mp-feedback-list]';

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function gameTitle(gameId) {
    var catalog = window.MPGameCatalog;
    var game = catalog && catalog.byId ? catalog.byId[String(gameId)] : null;
    return game && game.title ? game.title : String(gameId || 'لعبة');
  }

  function feedbackApi() {
    var api = window.MPFeedback;
    return api && typeof api.stored === 'function' && typeof api.remove === 'function' ? api : null;
  }

  function note(host, html) {
    host.innerHTML = html;
  }

  /* بلا خادم لا تُركَّب بطاقة المشاركة، فلا نترك عنوانًا بلا محتوى */
  function ensureConsentNote() {
    var host = document.querySelector('[data-mp-consent]');
    if (!host || host.querySelector('.mp-consent') || host.getAttribute('data-fallback') === '1') return;
    host.setAttribute('data-fallback', '1');
    host.innerHTML = '<p class="mpl-muted">المشاركة الاختيارية وحذف بيانات الخادم يعملان عند تهيئة خادم المنصة. في هذه النسخة لا يُرسل شيء إلى أي خادم: تقدّمك كله على جهازك، ولا توجد بيانات خادم لحذفها، فالإرسال التلقائي معطّل بالكامل.</p>';
  }

  function render() {
    ensureConsentNote();
    var host = document.querySelector(MOUNT);
    if (!host) return;

    var api = feedbackApi();
    if (!api) {
      note(host, '<p class="mpl-muted">تعذّر قراءة تقييمات هذا المتصفح: وحدة التقييم غير محمّلة.</p>');
      return;
    }
    if (!api.enabled()) {
      note(host, '<p class="mpl-muted">حذف التقييمات من هنا يحتاج خادم المنصة، وهو غير مهيّأ في هذه النسخة. لا نعرض زرًا لا يعمل. تبقى بياناتك المحلية كما هي، وإذا أرسلت تقييمًا سابقًا فسيظهر زر حذفه في بطاقة التقييم نفسها بعد تفعيل الخادم.</p>');
      return;
    }

    var rows = api.stored();
    if (!rows.length) {
      note(host, '<p class="mpl-muted">لا توجد تقييمات محفوظة على هذا المتصفح. يظهر هنا كل تقييم ترسله من شاشة نتائج أي لعبة.</p>');
      return;
    }

    host.innerHTML = [
      '<div class="mpl-data mpl-data--rows">',
      rows.map(function (row, index) {
        return '<div class="mpl-data__row">' +
          '<div><b>' + esc(gameTitle(row.gameId)) + '</b>' +
          '<small>تقييم أُرسل من هذا المتصفح — الحذف نهائي من الخادم.</small></div>' +
          '<button type="button" class="mpl-btn" data-fb-delete="' + index + '">احذف</button>' +
          '</div>';
      }).join(''),
      '</div>',
      rows.length > 1
        ? '<div class="mpl-data" style="margin-top:10px"><button type="button" class="mpl-btn mpl-btn--danger" data-fb-delete-all>احذف كل التقييمات (' + rows.length + ')</button></div>'
        : '',
      '<p class="mpl-note" role="status" data-fb-status></p>'
    ].join('');

    var status = host.querySelector('[data-fb-status]');
    var buttons = Array.prototype.slice.call(host.querySelectorAll('[data-fb-delete]'));
    var all = host.querySelector('[data-fb-delete-all]');
    var busy = false;

    function setStatus(text) { if (status) status.textContent = text; }

    function run(selected) {
      if (busy) return;
      busy = true;
      buttons.concat(all ? [all] : []).forEach(function (btn) { btn.disabled = true; });
      setStatus('جارٍ الحذف…');
      var failed = 0;
      var chain = Promise.resolve();
      selected.forEach(function (row) {
        chain = chain.then(function () {
          return api.remove(row.gameId, row.id).then(function (result) {
            if (!result || !result.ok) failed += 1;
          });
        });
      });
      chain.then(function () {
        busy = false;
        if (!failed) { render(); return; }
        setStatus(failed === selected.length
          ? 'تعذّر الحذف الآن. بقي مفتاح الحذف محفوظًا على جهازك، ويمكنك المحاولة مجددًا.'
          : 'حُذف بعض التقييمات وتعذّر بعضها. المفاتيح المتبقية محفوظة على جهازك.');
        buttons.concat(all ? [all] : []).forEach(function (btn) { if (btn.parentNode) btn.disabled = false; });
      });
    }

    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var row = rows[Number(btn.getAttribute('data-fb-delete'))];
        if (row) run([row]);
      });
    });
    if (all) {
      all.addEventListener('click', function () {
        var ask = window.MPModal && typeof window.MPModal.confirm === 'function'
          ? window.MPModal.confirm({
            title: 'حذف كل التقييمات؟',
            text: 'ستُحذف تقييمات هذا المتصفح (' + rows.length + ') من الخادم نهائيًا. لا يمكن التراجع.',
            ok: 'نعم، احذفها'
          })
          : Promise.resolve(window.confirm('ستُحذف تقييمات هذا المتصفح من الخادم نهائيًا. هل تريد المتابعة؟'));
        ask.then(function (ok) { if (ok) run(rows.slice()); });
      });
    }
  }

  function start() { render(); }

  window.MPDataCenter = { render: render };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
