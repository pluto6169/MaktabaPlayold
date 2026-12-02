/* ============================================================
   MaktabaPlay — مجالات علوم المكتبات والمعلومات (الصفحة الرئيسية)
   يرسم بطاقات المجالات السبعة من data/fields.js، ويفتح التفاصيل
   داخل الصفحة (بلا صفحات مستقلة)، ويوفّر عرض خريطة اختياريًا.

   يعيد استخدام:
   - MP_LIS_FIELDS / MP_LIS_COVERAGE  في data/fields.js
   - MPProgress.GAMES لأسماء الألعاب وروابطها (لا تكرار)
   - data/knowledge/objectives.json للأهداف التدريبية عند الطلب
   ============================================================ */
(function () {
  'use strict';

  const DATA = window.MP_LIS_FIELDS;
  if (!DATA || !Array.isArray(DATA.fields)) return;

  const fieldsHost = document.getElementById('lisFields');
  if (!fieldsHost) return;

  const mapHost = document.getElementById('lisMap');
  const nodesHost = document.getElementById('lisMapNodes');
  const mapNote = document.getElementById('lisMapNote');
  const toggle = document.getElementById('lisViewToggle');
  const statusEl = document.getElementById('lisViewStatus');

  const COVERAGE = window.MP_LIS_COVERAGE || {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function gameOf(id) {
    return (window.MPProgress && window.MPProgress.GAMES && window.MPProgress.GAMES[id]) || null;
  }

  function coverageOf(field) {
    return COVERAGE[field.coverage] || { label: field.coverage || '', tone: 'muted' };
  }

  function gamesHTML(field) {
    const links = (field.games || []).map(g => {
      const meta = gameOf(g.id);
      if (!meta) return '';
      const role = g.role === 'vocabulary' ? 'مفردات ومصطلحات' : 'تجربة تطبيقية';
      return `<a class="lis-game" href="${esc(meta.url)}">`
        + `<span class="lis-game__name">${esc(meta.title)}</span>`
        + `<span class="lis-game__role">${esc(role)}</span></a>`;
    }).filter(Boolean);
    if (!links.length) return '<p class="lis-muted">لا توجد تجربة منفّذة مرتبطة بهذا المجال بعد.</p>';
    return `<div class="lis-games">${links.join('')}</div>`;
  }

  function cardHTML(field) {
    const cov = coverageOf(field);
    const panelId = 'lis-field-panel-' + field.id;
    return `<article class="lis-field" id="lis-field-${esc(field.id)}">`
      + '<div class="lis-field__head">'
      + `<h3 class="lis-field__title">${esc(field.ar)}</h3>`
      + `<span class="lis-status lis-status--${esc(cov.tone)}">${esc(cov.label)}</span>`
      + '</div>'
      + `<p class="lis-field__en" lang="en" dir="ltr">${esc(field.en)}</p>`
      + `<p class="lis-field__short">${esc(field.short)}</p>`
      + gamesHTML(field)
      + `<button class="lis-field__toggle" type="button" aria-expanded="false" aria-controls="${panelId}" data-field="${esc(field.id)}">`
      + '<span data-label>تفاصيل المجال</span><span class="lis-field__chev" aria-hidden="true">⌄</span></button>'
      + `<div class="lis-field__panel" id="${panelId}" hidden></div>`
      + '</article>';
  }

  function panelHTML(field, objectives) {
    const objList = objectives && objectives.length
      ? `<ul class="lis-list">${objectives.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`
        + '<p class="lis-muted">أهداف تدريبية داخل المنصة، وليست اعتمادًا أكاديميًا.</p>'
      : '<p class="lis-muted">لا توجد أهداف تعلّم معتمدة لهذا المجال بعد.</p>';

    return '<div class="lis-block"><h4>لماذا يهم هذا المجال؟</h4>'
      + `<p>${esc(field.why)}</p></div>`
      + '<div class="lis-block"><h4>موضوعات رئيسية</h4>'
      + `<ul class="lis-chips">${(field.topics || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`
      + '<div class="lis-block"><h4>مهارات يمكن اكتسابها</h4>'
      + `<ul class="lis-list">${(field.skills || []).map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>`
      + '<div class="lis-block"><h4>أهداف التعلّم</h4>'
      + `<div data-objectives>${objList}</div></div>`
      + '<div class="lis-block lis-block--note"><h4>حالة التغطية</h4>'
      + `<p>${esc(field.coverageNote || '')}</p></div>`;
  }

  /* ── الأهداف: تُحمَّل عند أول فتح، وتُقرأ من مصدرها الأصلي ── */
  let objectivesPromise = null;
  function loadObjectives() {
    if (objectivesPromise) return objectivesPromise;
    objectivesPromise = fetch('data/knowledge/objectives.json', { credentials: 'same-origin' })
      .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(json => (json && json.records) || [])
      .catch(() => []);
    return objectivesPromise;
  }

  function objectivesFor(records, fieldId) {
    return records.filter(r => r
      && r.domain === fieldId
      && (r.contentStatus === 'approved' || r.contentStatus === 'demo-approved')
      && r.usagePolicy === 'public_runtime'
      && r.content && r.content.text).map(r => r.content.text);
  }

  function fillObjectives(fieldId) {
    const panel = document.getElementById('lis-field-panel-' + fieldId);
    const slot = panel && panel.querySelector('[data-objectives]');
    if (!slot) return;
    loadObjectives().then(records => {
      if (window.MPContentPolicy && typeof window.MPContentPolicy.isPublicEligible === 'function') {
        try {
          records = records.filter(r => window.MPContentPolicy.isPublicEligible(r));
        } catch (e) { /* سياسة الأهلية لا تكسر العرض */ }
      }
      const list = objectivesFor(records, fieldId);
      slot.innerHTML = list.length
        ? `<ul class="lis-list">${list.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`
          + '<p class="lis-muted">أهداف تدريبية داخل المنصة، وليست اعتمادًا أكاديميًا.</p>'
        : '<p class="lis-muted">لا توجد أهداف تعلّم معتمدة لهذا المجال بعد.</p>';
    });
  }

  /* ── فتح/إغلاق تفاصيل مجال ── */
  function setOpen(fieldId, open, focusPanel) {
    const btn = fieldsHost.querySelector('.lis-field__toggle[data-field="' + fieldId + '"]');
    const panel = document.getElementById('lis-field-panel-' + fieldId);
    const field = DATA.fields.find(f => f.id === fieldId);
    if (!btn || !panel || !field) return;
    if (!panel.dataset.filled) {
      panel.innerHTML = panelHTML(field, null);
      panel.dataset.filled = '1';
    }
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    const label = btn.querySelector('[data-label]');
    if (label) label.textContent = open ? 'إخفاء التفاصيل' : 'تفاصيل المجال';
    panel.hidden = !open;
    if (open) {
      fillObjectives(fieldId);
      if (focusPanel) panel.setAttribute('tabindex', '-1');
      if (focusPanel) panel.focus({ preventScroll: true });
    }
  }

  function toggleField(fieldId) {
    const btn = fieldsHost.querySelector('.lis-field__toggle[data-field="' + fieldId + '"]');
    if (!btn) return;
    setOpen(fieldId, btn.getAttribute('aria-expanded') !== 'true', false);
  }

  fieldsHost.addEventListener('click', ev => {
    const btn = ev.target.closest('.lis-field__toggle');
    if (!btn) return;
    toggleField(btn.dataset.field);
  });

  /* ── عرض الخريطة (اختياري) ── */
  let mapOn = false;

  function nodeHTML(field) {
    const cov = coverageOf(field);
    return '<li><button type="button" class="lis-node" data-field="' + esc(field.id) + '"'
      + ' aria-label="' + esc(field.ar + ' — ' + cov.label) + '">'
      + `<span class="lis-node__name">${esc(field.ar)}</span>`
      + `<span class="lis-node__status lis-status--${esc(cov.tone)}">${esc(cov.label)}</span>`
      + '</button></li>';
  }

  function setView(showMap) {
    mapOn = !!showMap;
    fieldsHost.hidden = mapOn;
    if (mapHost) mapHost.hidden = !mapOn;
    if (toggle) {
      toggle.setAttribute('aria-pressed', mapOn ? 'true' : 'false');
      toggle.textContent = mapOn ? 'عرض بطاقات المجالات' : 'عرض المجالات في شبكة';
    }
    if (statusEl) statusEl.textContent = mapOn ? 'تم عرض المجالات في شبكة' : 'تم عرض بطاقات المجالات';
  }

  if (toggle) toggle.addEventListener('click', () => setView(!mapOn));

  if (nodesHost) {
    nodesHost.addEventListener('click', ev => {
      const node = ev.target.closest('.lis-node');
      if (!node) return;
      const id = node.dataset.field;
      setView(false);
      const card = document.getElementById('lis-field-' + id);
      setOpen(id, true, true);
      if (card) {
        card.classList.add('is-focus');
        card.scrollIntoView({ block: 'center', behavior: 'auto' });
        setTimeout(() => card.classList.remove('is-focus'), 1200);
      }
      const btn = fieldsHost.querySelector('.lis-field__toggle[data-field="' + id + '"]');
      if (btn) btn.focus({ preventScroll: true });
    });
  }

  /* ── الرسم الأول ── */
  fieldsHost.innerHTML = DATA.fields.map(cardHTML).join('');
  fieldsHost.setAttribute('aria-busy', 'false');

  const introEl = document.getElementById('lisIntro');
  if (introEl && DATA.intro) introEl.textContent = DATA.intro;
  if (nodesHost) nodesHost.innerHTML = DATA.fields.map(nodeHTML).join('');
  if (mapNote && DATA.relations) mapNote.textContent = DATA.relations.note;

  window.MPHomeFields = { setView, setOpen, fields: DATA.fields };
})();
