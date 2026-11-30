/* ============================================================
   Content Studio — local UI logic (no framework)
   يعمل فقط مقابل خادم الاستوديو المحلي على 127.0.0.1.
   ============================================================ */
(function () {
  'use strict';

  const state = {
    records: [],
    types: {},
    sources: 0,
    selected: null,
    detail: null,
    dirty: false,
    creating: false,
    createType: 'fact',
    tab: 'records',
    pairs: null,
    build: null,
    audit: []
  };

  const $ = sel => document.querySelector(sel);
  const esc = value => String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function actor() { return $('#actor').value.trim() || 'local-editor'; }
  function role() { return $('#role').value; }

  function toast(message, bad) {
    const node = $('#toast');
    node.textContent = message;
    node.classList.toggle('bad', !!bad);
    node.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { node.hidden = true; }, 5200);
  }

  async function api(path, options) {
    const res = await fetch(path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {}));
    let body = null;
    try { body = await res.json(); } catch (e) { body = {}; }
    if (!res.ok) {
      const err = new Error(body.error || body.message || ('HTTP ' + res.status));
      err.body = body;
      throw err;
    }
    return body;
  }

  function getPath(object, dotted) {
    return String(dotted).split('.').reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), object);
  }

  function setPath(object, dotted, value) {
    const parts = String(dotted).split('.');
    let cursor = object;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cursor[parts[i]] || typeof cursor[parts[i]] !== 'object') cursor[parts[i]] = {};
      cursor = cursor[parts[i]];
    }
    cursor[parts[parts.length - 1]] = value;
    return object;
  }

  /* ── الطوابير والحالات ── */
  function codes(record) {
    return (record.blockers || []).map(b => b.code);
  }
  function inQueue(record, queue) {
    const cs = codes(record);
    switch (queue) {
      case 'incomplete': return (record.missing || []).length > 0;
      case 'structural': return cs.some(c => ['RELATION_ENDPOINT', 'EVIDENCE_INVALID', 'TYPE_INVALID', 'STATUS_INVALID', 'RIGHTS_INVALID', 'USAGE_INVALID', 'DEFINITION_TYPE', 'UNKNOWN_SOURCE', 'UNKNOWN_CONCEPT', 'UNKNOWN_SKILL'].indexOf(c) > -1);
      case 'academic': return ['approved', 'demo-approved'].indexOf(record.contentStatus) < 0 && ['rejected', 'retired'].indexOf(record.contentStatus) < 0;
      case 'rights': return ['unknown', 'restricted', 'permission_required'].indexOf(record.rightsStatus) > -1 || record.usagePolicy !== 'public_runtime';
      case 'approvedNotEligible': return record.contentStatus === 'approved' && (record.blockers || []).length > 0;
      case 'ready': return (record.blockers || []).length === 0;
      case 'rejected': return ['rejected', 'retired'].indexOf(record.contentStatus) > -1;
      default: return true;
    }
  }

  function filtered() {
    const q = $('#search').value.trim().toLowerCase();
    const type = $('#typeFilter').value;
    const status = $('#statusFilter').value;
    const rights = $('#rightsFilter').value;
    const queue = $('#queueFilter').value;
    return state.records.filter(record => {
      if (type && record.recordType !== type) return false;
      if (status && record.contentStatus !== status) return false;
      if (rights && record.rightsStatus !== rights) return false;
      if (queue && !inQueue(record, queue)) return false;
      if (q) {
        const blob = [record.id, record.text, record.domain, record.contentStatus, record.rightsStatus, record.author].join(' ').toLowerCase();
        if (blob.indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function renderCounts() {
    const total = state.records.length;
    const ready = state.records.filter(r => (r.blockers || []).length === 0).length;
    const pendingAcademic = state.records.filter(r => inQueue(r, 'academic')).length;
    const pendingRights = state.records.filter(r => inQueue(r, 'rights')).length;
    const incomplete = state.records.filter(r => (r.missing || []).length).length;
    $('#counts').textContent = 'الإجمالي: ' + total + '\nجاهزة للتصدير: ' + ready
      + '\nبانتظار أكاديمي: ' + pendingAcademic + '\nبانتظار حقوق: ' + pendingRights
      + '\nناقصة الحقول: ' + incomplete + '\nالمصادر: ' + state.sources;
  }

  function badge(text, kind) {
    return '<span class="badge ' + (kind || '') + '">' + esc(text) + '</span>';
  }

  function renderList() {
    const list = filtered();
    $('#listMeta').textContent = list.length + ' سجلًا (من ' + state.records.length + ')';
    const ul = $('#recordList');
    ul.innerHTML = list.slice(0, 400).map(record => {
      const blocked = (record.blockers || []).length;
      const statusKind = record.contentStatus === 'approved' || record.contentStatus === 'demo-approved' ? 'ok'
        : record.contentStatus === 'rejected' || record.contentStatus === 'retired' ? 'bad' : 'warn';
      const rightsKind = ['unknown', 'restricted', 'permission_required'].indexOf(record.rightsStatus) > -1 ? 'bad' : 'ok';
      return '<li><button type="button" data-id="' + esc(record.id) + '" aria-current="' + (state.selected === record.id) + '">'
        + '<span class="rec-id">' + esc(record.id) + ' · ' + esc(record.recordType) + ' v' + esc(record.version) + '</span>'
        + '<span class="rec-text">' + esc(String(record.text || '').slice(0, 90)) + '</span>'
        + '<span class="rec-badges">' + badge(record.contentStatus, statusKind) + badge(record.rightsStatus, rightsKind)
        + (blocked ? badge(blocked + ' حجب', 'bad') : badge('مؤهل', 'ok')) + '</span></button></li>';
    }).join('');
    $('#emptyState').hidden = list.length > 0;
  }

  /* ── محرّر الحقول حسب النوع ── */
  function valueForInput(value) {
    if (Array.isArray(value)) return value.join(', ');
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') return JSON.stringify(value, null, 2);
    return String(value);
  }

  function fieldInputs(record) {
    const spec = state.types[record.recordType] || { fields: ['content.text'], required: [] };
    return (spec.fields || []).map(path => {
      const value = getPath(record, path);
      const required = (spec.required || []).indexOf(path) > -1;
      const isLong = path === 'content.text' || path === 'scope' || path === 'assessment' || path === 'note' || path === 'rubric';
      const control = isLong
        ? '<textarea data-path="' + esc(path) + '" rows="3">' + esc(valueForInput(value)) + '</textarea>'
        : '<input type="text" data-path="' + esc(path) + '" value="' + esc(valueForInput(value)) + '">';
      return '<div class="field"><label for="f-' + esc(path) + '">' + esc(path) + (required ? ' *' : '') + '</label>' + control + '</div>';
    }).join('');
  }

  function collectEdited(record) {
    const patch = {};
    document.querySelectorAll('[data-path]').forEach(input => {
      const path = input.getAttribute('data-path');
      const original = valueForInput(getPath(record, path));
      if (input.value === original) return;
      let value = input.value;
      const previous = getPath(record, path);
      if (Array.isArray(previous)) value = value.split(',').map(s => s.trim()).filter(Boolean);
      else if (typeof previous === 'object' && previous !== null) {
        try { value = JSON.parse(input.value); } catch (e) { throw new Error('حقل ' + path + ' ليس JSON صالحًا'); }
      }
      setPath(patch, path, value);
    });
    return patch;
  }

  function markDirty() {
    state.dirty = true;
    const node = $('#dirtyFlag');
    if (node) node.hidden = false;
  }

  function renderDetail() {
    const pane = $('#detailPane');
    if (state.creating) {
      const spec = state.types[state.createType] || { fields: [] };
      pane.innerHTML = '<h2 tabindex="-1">سجل جديد — ' + esc(spec.label || state.createType) + '</h2>'
        + '<div class="row"><label for="newType">النوع</label><select id="newType">'
        + Object.keys(state.types).map(t => '<option value="' + esc(t) + '"' + (t === state.createType ? ' selected' : '') + '>' + esc(state.types[t].label || t) + '</option>').join('')
        + '</select><label for="newId">المعرّف الثابت *</label><input id="newId" type="text" value="">'
        + '<span class="hint">لا يُشتق من العنوان.</span></div>'
        + '<div id="newFields">' + fieldInputs({ recordType: state.createType, content: { text: '', aliases: [] } }) + '</div>'
        + '<div class="row" style="margin-top:10px"><button type="button" class="btn primary" id="createSave">إنشاء مسودة</button>'
        + '<button type="button" class="btn ghost" id="createCancel">إلغاء</button>'
        + '<span id="dirtyFlag" class="dirty" hidden>تغييرات غير محفوظة</span></div>';
      $('#newType').addEventListener('change', event => {
        state.createType = event.target.value;
        state.dirty = false;
        renderDetail();
      });
      pane.querySelectorAll('input, textarea').forEach(input => input.addEventListener('input', markDirty));
      $('#createSave').addEventListener('click', createNew);
      $('#createCancel').addEventListener('click', () => {
        if (state.dirty && !confirm('إلغاء إنشاء السجل وفقدان التغييرات؟')) return;
        state.creating = false; state.dirty = false; renderDetail();
      });
      pane.querySelector('h2').focus();
      return;
    }

    if (!state.detail) {
      pane.innerHTML = '<p class="empty">اختر سجلًا من القائمة لعرض تفاصيله.</p>';
      return;
    }

    const record = state.detail.record;
    const blockers = state.detail.blockers || [];
    const missing = state.detail.missing || [];
    const spec = state.types[record.recordType] || { label: record.recordType };
    pane.innerHTML = '<h2 tabindex="-1">' + esc(record.id) + ' <span class="badge">' + esc(spec.label || record.recordType) + ' v' + esc(record.version) + '</span></h2>'
      + (blockers.length
        ? '<h3>لماذا هو محجوب؟</h3><ul class="blockers">' + blockers.map(b => '<li><b>' + esc(b.code) + '</b>: ' + esc(b.message) + '</li>').join('') + '</ul>'
        : '<p class="badge ok">مؤهل للتصدير العام</p>')
      + (missing.length ? '<p class="dirty">حقول إلزامية ناقصة: ' + esc(missing.join(', ')) + '</p>' : '')
      + '<dl class="kv">'
      + '<dt>الحالة</dt><dd>' + esc(record.contentStatus) + '</dd>'
      + '<dt>الحقوق</dt><dd>' + esc(record.rightsStatus) + '</dd>'
      + '<dt>الاستخدام</dt><dd>' + esc(record.usagePolicy) + '</dd>'
      + '<dt>المجال</dt><dd>' + esc(record.domain || '—') + '</dd>'
      + '<dt>المؤلف</dt><dd>' + esc((record._studio && record._studio.author) || '—') + '</dd>'
      + '<dt>الأدلة</dt><dd>' + esc((record.evidenceRefs || []).map(r => r.sourceId + (r.locator && r.locator.section ? '#' + r.locator.section : '')).join(', ') || '—') + '</dd>'
      + '<dt>آخر قرار</dt><dd>' + esc((record.review && record.review.reviewer) || '—') + ' · ' + esc((record.review && record.review.reviewedAt) || '') + '</dd>'
      + '</dl>'
      + '<h3>تحرير (دور author)</h3>'
      + '<div id="editFields">' + fieldInputs(record) + '</div>'
      + '<div class="row"><button type="button" class="btn primary" id="saveEdit">حفظ نسخة جديدة</button>'
      + '<span id="dirtyFlag" class="dirty" hidden>تغييرات غير محفوظة</span></div>'
      + '<div class="reviewBox"><h3>قرار مراجعة</h3>'
      + '<div class="row"><label for="gate">البوابة</label><select id="gate">'
      + '<option value="academic">أكاديمية</option><option value="rights">حقوق</option></select>'
      + '<label for="decision">القرار</label><select id="decision"></select>'
      + '<label for="reviewRights">حالة الحقوق (للاعتماد)</label><select id="reviewRights">'
      + '<option value="">—</option><option value="original">original</option><option value="licensed">licensed</option>'
      + '<option value="public_domain">public_domain</option><option value="synthetic_public_domain">synthetic_public_domain</option></select></div>'
      + '<div class="field"><label for="reviewNote">تبرير القرار *</label><textarea id="reviewNote" rows="2"></textarea></div>'
      + '<div class="row"><button type="button" class="btn primary" id="submitReview">تسجيل القرار</button>'
      + '<button type="button" class="btn danger" id="retireRecord">إحالة للتقاعد</button></div>'
      + '<p class="hint">البوابتان مستقلتان: الاعتماد الأكاديمي لا يمنح الحقوق، ومراجعة الحقوق لا تعتمد المحتوى.</p></div>'
      + '<h3>السجل التدقيقي لهذا السجل</h3><ul class="auditList">'
      + (state.detail.audit || []).slice().reverse().slice(0, 12).map(row => '<li><b>' + esc(row.action) + '</b>'
        + (row.gate ? ' · ' + esc(row.gate) + '/' + esc(row.decision) : '')
        + ' · ' + esc(row.actor) + ' (' + esc(row.role) + ') · v' + esc(row.recordVersion)
        + (row.note ? '<br>' + esc(row.note) : '') + '</li>').join('')
      + (state.detail.audit && state.detail.audit.length ? '' : '<li>لا قرارات بعد.</li>') + '</ul>';

    fillDecisions();
    pane.querySelectorAll('#editFields input, #editFields textarea').forEach(input => input.addEventListener('input', markDirty));
    $('#gate').addEventListener('change', fillDecisions);
    $('#saveEdit').addEventListener('click', saveEdit);
    $('#submitReview').addEventListener('click', submitReview);
    $('#retireRecord').addEventListener('click', retireRecord);
    pane.querySelector('h2').focus();
  }

  function fillDecisions() {
    const gate = $('#gate').value;
    const decisions = gate === 'academic'
      ? [['approve', 'اعتماد'], ['request_changes', 'طلب تعديل'], ['reject', 'رفض']]
      : [['approve', 'تصريح للنشر'], ['approve_private', 'استخدام داخلي فقط'], ['deny', 'منع'], ['need_info', 'يحتاج معلومات']];
    $('#decision').innerHTML = decisions.map(d => '<option value="' + d[0] + '">' + d[1] + '</option>').join('');
  }

  async function load() {
    try {
      const data = await api('/api/state');
      state.records = data.records;
      state.types = data.types;
      state.sources = data.sources;
      state.audit = data.audit;
      renderCounts();
      renderList();
    } catch (e) {
      toast('تعذّر تحميل الحالة: ' + e.message, true);
    }
  }

  async function selectRecord(id) {
    if (state.dirty && !confirm('لديك تغييرات غير محفوظة. المتابعة دون حفظ؟')) return;
    state.dirty = false;
    state.creating = false;
    state.selected = id;
    try {
      state.detail = await api('/api/record?id=' + encodeURIComponent(id));
      renderDetail();
      renderList();
    } catch (e) {
      toast('تعذّر تحميل السجل: ' + e.message, true);
    }
  }

  async function saveEdit() {
    if (role() !== 'author') return toast('الحفظ يتطلب دور author', true);
    let patch;
    try { patch = collectEdited(state.detail.record); } catch (e) { return toast(e.message, true); }
    if (!Object.keys(patch).length) return toast('لا تغييرات لحفظها');
    try {
      const result = await api('/api/record', { method: 'PUT', body: JSON.stringify({ id: state.selected, patch, actor: actor(), role: role() }) });
      state.dirty = false;
      toast('حُفظت نسخة جديدة v' + result.record.version + (result.missing.length ? ' (حقول ناقصة: ' + result.missing.join(', ') + ')' : ''));
      await selectRecord(state.selected);
      await load();
    } catch (e) {
      toast('فشل الحفظ: ' + e.message, true);
    }
  }

  async function createNew() {
    const id = $('#newId').value.trim();
    if (!id) return toast('المعرّف الثابت إلزامي', true);
    const draft = { id, recordType: state.createType, content: { text: '', aliases: [] } };
    let patch;
    try { patch = collectEdited(draft); } catch (e) { return toast(e.message, true); }
    try {
      await api('/api/record', {
        method: 'POST',
        body: JSON.stringify({ type: state.createType, record: Object.assign({ id }, patch), actor: actor(), role: role() })
      });
      state.dirty = false;
      state.creating = false;
      toast('أُنشئت المسودة ' + id);
      await load();
      await selectRecord(id);
    } catch (e) {
      toast('فشل الإنشاء: ' + e.message, true);
    }
  }

  async function submitReview() {
    const gate = $('#gate').value;
    const decision = $('#decision').value;
    const note = $('#reviewNote').value.trim();
    if (!note) return toast('القرار يحتاج تبريرًا', true);
    if ((decision === 'reject' || decision === 'deny') && !confirm('تأكيد قرار ' + decision + '؟ لا يمكن التراجع عنه تلقائيًا.')) return;
    try {
      const result = await api('/api/review', {
        method: 'POST',
        body: JSON.stringify({
          id: state.selected, gate, decision, note,
          actor: actor(), role: role(),
          rights: $('#reviewRights').value || undefined
        })
      });
      toast(result.deferred ? result.message : 'سُجّل القرار' + (result.exportable ? ' — السجل مؤهل الآن' : ' — ما زال محجوبًا: ' + (result.remaining || []).slice(0, 3).join(', ')), !!result.deferred);
      await selectRecord(state.selected);
      await load();
    } catch (e) {
      const blockers = (e.body && e.body.blockers) || [];
      toast('رُفض القرار: ' + e.message + (blockers.length ? ' — ' + blockers.map(b => b.code).join(', ') : ''), true);
    }
  }

  async function retireRecord() {
    const note = $('#reviewNote').value.trim();
    if (!note) return toast('اكتب سبب التقاعد في تبرير القرار', true);
    if (!confirm('إحالة السجل إلى retired؟ سيُستبعد من كل تصدير عام.')) return;
    try {
      const result = await api('/api/review', {
        method: 'POST',
        body: JSON.stringify({ id: state.selected, decision: 'retire', note, actor: actor(), role: role() })
      });
      toast(result.message || 'أُحيل للتقاعد');
      await selectRecord(state.selected);
      await load();
    } catch (e) {
      toast(e.message, true);
    }
  }

  async function renderTab(tab) {
    state.tab = tab;
    document.querySelectorAll('.tab').forEach(node => node.classList.toggle('is-active', node.getAttribute('data-tab') === tab));
    const layout = $('.layout');
    const extra = $('#extraPane');
    if (tab === 'records') {
      layout.hidden = false;
      extra.hidden = true;
      return;
    }
    layout.hidden = true;
    extra.hidden = false;
    if (tab === 'duplicates') {
      extra.innerHTML = '<h2>التكرار والتعارض</h2><p class="hint">لا دمج تلقائي: كل حالة تحتاج قرارًا بشريًا. المعاينة تقرأ فقط.</p><p id="dupMeta" class="empty">جارٍ الفحص…</p><div id="dupBody"></div>';
      try {
        const data = await api('/api/duplicates');
        $('#dupMeta').textContent = data.pairs.length + ' حالة (عتبة ' + data.threshold + ')';
        $('#dupBody').innerHTML = data.pairs.length
          ? '<ul class="auditList">' + data.pairs.slice(0, 80).map(p => '<li><b>' + esc(p.kind) + '</b>: ' + esc(p.a) + ' ↔ ' + esc(p.b)
            + (p.similarity !== undefined ? ' · تشابه ' + esc(p.similarity) : '') + '<br>' + esc(p.reason || '') + '</li>').join('') + '</ul>'
          : '<p class="empty">لا تكرار مكتشف.</p>';
      } catch (e) {
        $('#dupMeta').textContent = 'فشل الفحص: ' + e.message;
      }
      return;
    }
    if (tab === 'build') {
      extra.innerHTML = '<h2>التصدير (معاينة)</h2><p class="hint">الواجهة تعرض خطة البناء فقط. الكتابة عبر CLI: build.js --output …</p>'
        + '<div class="row"><label for="pkg">الحزمة</label><select id="pkg">'
        + ['knowledge', 'classification', 'facts', 'concepts'].map(p => '<option>' + p + '</option>').join('') + '</select>'
        + '<button type="button" class="btn primary" id="previewBuild">معاينة البناء</button></div><div id="buildBody"></div>';
      $('#previewBuild').addEventListener('click', async () => {
        $('#buildBody').textContent = 'جارٍ…';
        try {
          const data = await api('/api/build?package=' + encodeURIComponent($('#pkg').value));
          $('#buildBody').innerHTML = '<p><b>' + esc(data.package) + '</b> · مشمول ' + data.included + ' · مستبعد ' + data.excluded.length + ' · ' + (data.ok ? 'جاهز' : 'فيه أخطاء') + '</p>'
            + (data.errors.length ? '<ul class="blockers">' + data.errors.map(e => '<li>' + esc(e) + '</li>').join('') + '</ul>' : '')
            + '<ul class="auditList">' + data.excluded.slice(0, 20).map(row => '<li><b>' + esc(row.id) + '</b>: ' + esc(row.reasons.join(', ')) + '</li>').join('') + '</ul>'
            + '<pre class="report">' + esc(JSON.stringify(data.files, null, 2)) + '</pre>';
        } catch (e) {
          $('#buildBody').textContent = 'فشل: ' + e.message;
        }
      });
      return;
    }
    if (tab === 'audit') {
      extra.innerHTML = '<h2>السجل التدقيقي</h2><ul class="auditList">'
        + (state.audit.length ? state.audit.slice().reverse().map(row => '<li><b>' + esc(row.at) + '</b> · ' + esc(row.action)
          + (row.gate ? ' · ' + esc(row.gate) + '/' + esc(row.decision) : '') + ' · ' + esc(row.recordId || row.intakeFile || '')
          + ' · ' + esc(row.actor) + ' (' + esc(row.role) + ') · v' + esc(row.recordVersion || '')
          + (row.note ? '<br>' + esc(row.note) : '') + '</li>').join('') : '<li>لا قرارات بعد.</li>') + '</ul>';
    }
  }

  function bind() {
    ['#search', '#typeFilter', '#statusFilter', '#rightsFilter', '#queueFilter'].forEach(sel => {
      $(sel).addEventListener('input', renderList);
      $(sel).addEventListener('change', renderList);
    });
    $('#recordList').addEventListener('click', event => {
      const button = event.target.closest('button[data-id]');
      if (button) selectRecord(button.getAttribute('data-id'));
    });
    $('#newRecord').addEventListener('click', () => {
      if (state.dirty && !confirm('لديك تغييرات غير محفوظة. المتابعة دون حفظ؟')) return;
      state.dirty = false;
      state.creating = true;
      state.selected = null;
      renderDetail();
      renderList();
    });
    $('#refresh').addEventListener('click', () => load());
    document.querySelectorAll('.tab').forEach(node => node.addEventListener('click', () => renderTab(node.getAttribute('data-tab'))));
    window.addEventListener('beforeunload', event => {
      if (!state.dirty) return;
      event.preventDefault();
      event.returnValue = '';
    });
  }

  async function boot() {
    bind();
    await load();
    const select = $('#typeFilter');
    Object.keys(state.types).sort().forEach(type => {
      const option = document.createElement('option');
      option.value = type;
      option.textContent = state.types[type].label || type;
      select.appendChild(option);
    });
    renderDetail();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
