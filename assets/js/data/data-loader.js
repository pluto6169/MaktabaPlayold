/* ============================================================
   MaktabaPlay — Data Loader
   تحميل حزم البيانات عند الحاجة فقط، بذاكرة داخل الجلسة،
   مع دعم مسار GitHub Pages ومسار بيانات خاص غير منشور.
   ============================================================ */
(function () {
  'use strict';

  const scriptEl = document.currentScript;
  const siteRoot = scriptEl
    ? new URL('../../../', scriptEl.src).href
    : new URL('./', location.href).href;

  const CONFIG = Object.assign({
    /* البيانات الحقيقية لا تُنشر قبل حسم الحقوق */
    enablePrivateDDC: false,
    privateRoot: 'data/private-classification/',
    publicRoot: 'data/fixtures/',
    debug: false
  }, window.MPDataConfig || {});

  const SOURCES = {
    private: {
      root: CONFIG.privateRoot,
      files: {
        manifest: 'manifest.json',
        core: '01-core/classification-core.json',
        rules: '02-rules/classification-rules-candidates.json',
        examples: '03-examples/classification-examples-candidates.json',
        learning: '04-learning/classification-learning-data.json',
        questionBank: '04-learning/classification-question-bank.json'
      }
    },
    public: {
      root: CONFIG.publicRoot,
      files: {
        manifest: 'manifest.json',
        core: 'core.json',
        rules: 'rules.json',
        examples: 'examples.json',
        learning: 'learning.json',
        questionBank: 'question-bank.json'
      }
    }
  };

  const sourceName = CONFIG.enablePrivateDDC ? 'private' : 'public';
  const source = SOURCES[sourceName];
  const cache = new Map();
  const inflight = new Map();
  const diagnostics = { source: sourceName, loads: [], bytes: 0, errors: [] };

  class DataError extends Error {
    constructor(code, message, cause) {
      super(message);
      this.name = 'MPDataError';
      this.code = code;
      this.cause = cause;
    }
  }

  function url(pkg) {
    const file = source.files[pkg];
    if (!file) throw new DataError('UNKNOWN_PACKAGE', 'حزمة غير معروفة: ' + pkg);
    return new URL(source.root + file, siteRoot).href;
  }

  function normalize(pkg, json) {
    if (!json || typeof json !== 'object') throw new DataError('BAD_JSON', 'محتوى غير صالح: ' + pkg);
    if (pkg === 'core') {
      if (!Array.isArray(json.records)) throw new DataError('BAD_SCHEMA', 'حزمة core بلا records');
      return { name: pkg, metadata: json.metadata || {}, records: json.records };
    }
    if (pkg === 'rules' || pkg === 'examples') {
      if (!Array.isArray(json.records)) throw new DataError('BAD_SCHEMA', pkg + ' بلا records');
      return { name: pkg, metadata: json.metadata || {}, records: json.records };
    }
    if (pkg === 'learning') {
      const topics = Array.isArray(json.topics) ? json.topics : [];
      return { name: pkg, metadata: json.metadata || {}, topics };
    }
    if (pkg === 'questionBank') {
      if (!Array.isArray(json.questions)) throw new DataError('BAD_SCHEMA', 'بنك الأسئلة بلا questions');
      return { name: pkg, metadata: json.metadata || {}, questions: json.questions };
    }
    return { name: pkg, metadata: json.metadata || {}, data: json };
  }

  function load(pkg) {
    if (cache.has(pkg)) return Promise.resolve(cache.get(pkg));
    if (inflight.has(pkg)) return inflight.get(pkg);
    if (!source.files[pkg]) {
      return Promise.reject(new DataError('UNKNOWN_PACKAGE', 'حزمة غير معروفة: ' + pkg));
    }

    const started = (performance && performance.now) ? performance.now() : Date.now();
    const promise = fetch(url(pkg), { credentials: 'same-origin' })
      .then(res => {
        if (!res.ok) throw new DataError('HTTP_' + res.status, 'تعذّر تحميل ' + pkg + ' (' + res.status + ')');
        return res.text();
      })
      .then(text => {
        let json;
        try { json = JSON.parse(text); }
        catch (err) { throw new DataError('BAD_JSON', 'JSON تالف في ' + pkg, err); }
        const pkgData = normalize(pkg, json);
        const ended = (performance && performance.now) ? performance.now() : Date.now();
        pkgData.bytes = text.length;
        pkgData.loadMs = Math.round(ended - started);
        cache.set(pkg, pkgData);
        diagnostics.loads.push({ pkg, bytes: pkgData.bytes, ms: pkgData.loadMs });
        diagnostics.bytes += pkgData.bytes;
        if (CONFIG.debug && window.console) {
          console.info('[MPData]', pkg, pkgData.loadMs + 'ms', Math.round(pkgData.bytes / 1024) + 'KB', sourceName);
        }
        return pkgData;
      })
      .catch(err => {
        diagnostics.errors.push({ pkg, code: err.code || 'NETWORK', message: err.message });
        throw err instanceof DataError ? err : new DataError('NETWORK', 'فشل تحميل ' + pkg, err);
      })
      .finally(() => { inflight.delete(pkg); });

    inflight.set(pkg, promise);
    return promise;
  }

  function ensureCore() {
    return load('core').then(pkg => {
      if (!window.MPClassIndex) throw new DataError('NO_INDEX', 'وحدة الفهرس غير محمّلة');
      return window.MPClassIndex.build(pkg.records);
    });
  }

  /* يعيد دائمًا مصفوفة: رمز تصنيف قد يحمل أكثر من سجل، والمعرّف يعيد سجلًا واحدًا */
  function getClassification(codeOrId) {
    return ensureCore().then(index => {
      const key = String(codeOrId);
      if (index.byCode.has(key)) return index.byCode.get(key);
      const byId = index.byId.get(key);
      return byId ? [byId] : [];
    });
  }

  window.MPData = {
    config: CONFIG,
    source: sourceName,
    siteRoot,
    load,
    ensureCore,
    getClassification,
    getStatus: () => JSON.parse(JSON.stringify(diagnostics)),
    resetCache: () => { cache.clear(); diagnostics.loads = []; diagnostics.bytes = 0; }
  };
})();
