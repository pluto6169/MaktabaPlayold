/* ============================================================
   MaktabaPlay — Content Registry (MPContent)
   سجل واحد للمعرفة: تحميل كسول، ذاكرة لكل حزمة، دمج الطلبات
   المتوازية، وفحص الأهلية بالاعتماد على content-policy.
   يعيد حالة «فارغ/غير مدعوم» صريحة بدل اختلاق محتوى.
   ============================================================ */
(function () {
  'use strict';

  const P = window.MPContentPolicy;
  const IDX = window.MPContentIndex;
  const CACHE_HINT = 'MPContentCacheBust';

  const scriptEl = typeof document !== 'undefined' ? document.currentScript : null;
  const base = scriptEl
    ? new URL('../../../', scriptEl.src).href
    : new URL('./', (typeof location !== 'undefined' ? location.href : 'http://localhost/')).href;

  const PATHS = {
    manifest: 'data/knowledge/manifest.json',
    concepts: 'data/concepts.json',
    sources: 'data/sources.json',
    fixturesManifest: 'data/fixtures/manifest.json'
  };

  const cache = new Map();
  const inflight = new Map();
  const diagnostics = { loads: [], errors: [], source: 'public' };
  const state = {
    manifest: null,
    packages: {},
    concepts: null,
    conceptById: new Map(),
    sources: null,
    classification: null,
    classificationMeta: null,
    index: null
  };

  function ContentError(code, message) {
    const err = new Error(message);
    err.name = 'MPContentError';
    err.code = code;
    return err;
  }

  /* ── المحتوى المنشور من الـAPI عند تهيئته ──
     ملفات JSON تبقى Fallback كاملًا عند غياب apiUrl أو تعذر الاتصال.
     الـAPI يعيد المؤهل فقط (اعتماد + حقوق + سياسة استخدام). */
  function remoteBase() {
    const cfg = (typeof window !== 'undefined' && window.MPBackendConfig) || null;
    return cfg && cfg.apiUrl ? String(cfg.apiUrl).replace(/\/+$/, '') : '';
  }

  /* نوع السجل المفرد في الـAPI يقابل اسم حزمة المعرفة الجمع */
  const RECORD_TYPE_TO_PACKAGE = {
    term: 'terms', definition: 'definitions', fact: 'facts', rule: 'rules',
    example: 'examples', relation: 'relations', objective: 'objectives', skill: 'skills',
    classification: 'classification'
  };

  function packageNameFor(recordType) {
    const key = String(recordType || '').toLowerCase();
    return RECORD_TYPE_TO_PACKAGE[key] || String(recordType || '');
  }

  function loadRemoteContent() {
    const base = remoteBase();
    state.remoteVersion = '';
    if (!base) return Promise.resolve(null);
    return fetch(base + '/api/content/public', { credentials: 'omit', cache: 'no-store' })
      .then(res => {
        if (!res.ok) throw ContentError('HTTP_' + res.status, 'تعذّر تحميل المحتوى المنشور');
        return res.json();
      })
      .then(json => {
        const records = recordsOf(json);
        if (!records.length) return null;
        const merged = {};
        records.forEach(record => {
          const type = packageNameFor(record.recordType || record.record_type);
          if (!type) return;
          if (!merged[type]) merged[type] = [];
          merged[type].push(record);
        });
        Object.keys(merged).forEach(type => {
          const byId = new Map((state.packages[type] || []).map(r => [String(r.id), r]));
          merged[type].forEach(r => byId.set(String(r.id), r));
          state.packages[type] = Array.from(byId.values());
        });
        state.remoteVersion = json.version || '';
        diagnostics.source = 'api';
        diagnostics.loads.push({ file: 'api/content/public', records: records.length, version: state.remoteVersion });
        return records.length;
      })
      .catch(err => {
        diagnostics.source = 'files';
        diagnostics.errors.push({ file: 'api/content/public', code: err.code || 'NETWORK', message: err.message });
        return null;
      });
  }

  function loadJson(rel) {
    const bust = (typeof window !== 'undefined' && window[CACHE_HINT]) || '';
    const url = new URL(rel + (bust ? '?v=' + bust : ''), base).href;
    if (cache.has(url)) return Promise.resolve(cache.get(url));
    if (inflight.has(url)) return inflight.get(url);

    const promise = fetch(url, { credentials: 'same-origin' })
      .then(res => {
        if (!res.ok) throw ContentError('HTTP_' + res.status, 'تعذّر تحميل ' + rel + ' (' + res.status + ')');
        return res.text();
      })
      .then(text => {
        let json;
        try { json = JSON.parse(text); }
        catch (e) { throw ContentError('BAD_JSON', 'JSON تالف في ' + rel); }
        cache.set(url, json);
        diagnostics.loads.push({ file: rel, bytes: text.length });
        return json;
      })
      .catch(err => {
        diagnostics.errors.push({ file: rel, code: err.code || 'NETWORK', message: err.message });
        throw err;
      })
      .finally(() => { inflight.delete(url); });

    inflight.set(url, promise);
    return promise;
  }

  function recordsOf(json) {
    if (!json || typeof json !== 'object') return [];
    if (Array.isArray(json.records)) return json.records;
    return [];
  }

  function normalizeConcept(c) {
    return Object.assign({}, c, {
      recordType: 'concept',
      content: { text: c.ar || c.id, aliases: c.en ? [c.en] : [] },
      conceptIds: [c.id],
      skillIds: c.field ? ['skill-' + c.field] : [],
      contentStatus: 'demo-approved',
      rightsStatus: 'original',
      usagePolicy: 'public_runtime',
      evidenceRefs: c.sourceId ? [{ sourceId: c.sourceId, locator: null, locatorKnown: false }] : [],
      review: { reviewer: null, reviewedAt: null, decisionNote: null }
    });
  }

  function normalizeClassification(record, meta) {
    const m = meta || {};
    return Object.assign({}, record, {
      recordType: 'classification',
      contentStatus: record.review_status || record.content_status || m.content_status || 'unknown',
      rightsStatus: m.rights_status || 'unknown',
      usagePolicy: 'public_runtime',
      skillIds: ['skill-classification'],
      conceptIds: [],
      evidenceRefs: record.source_id
        ? [{ sourceId: record.source_id, locator: { section: 'تصنيف ' + record.classification }, locatorKnown: false }]
        : []
    });
  }

  function loadClassification() {
    if (state.classification) return Promise.resolve(state.classification);
    const loadCore = (window.MPData && typeof window.MPData.load === 'function')
      ? window.MPData.load('core').then(pkg => ({ records: pkg.records || [], meta: pkg.metadata || {} }))
      : Promise.all([loadJson('data/fixtures/core.json'), loadJson(PATHS.fixturesManifest)])
        .then(([core, manifest]) => ({ records: recordsOf(core), meta: (core && core.metadata) || manifest || {} }));

    return Promise.all([loadCore, loadJson(PATHS.fixturesManifest).catch(() => null)]).then(([core, manifest]) => {
      state.classificationMeta = Object.assign({}, manifest || {}, core.meta || {});
      state.classification = core.records.map(r => normalizeClassification(r, core.meta));
      return state.classification;
    });
  }

  function ensure() {
    if (state.index) return Promise.resolve(state);
    return loadJson(PATHS.manifest).then(manifest => {
      state.manifest = manifest;
      const names = Object.keys((manifest && manifest.packages) || {});
      return Promise.all(names.map(name => loadJson('data/knowledge/' + name + '.json').then(json => [name, recordsOf(json)])));
    }).then(entries => {
      entries.forEach(([name, records]) => { state.packages[name] = records; });
      /* إثراء/تجاوز بسجلات منشورة من الـAPI إن توفّر */
      return loadRemoteContent();
    }).then(() => {
      return Promise.all([loadJson(PATHS.concepts), loadJson(PATHS.sources), loadClassification()]);
    }).then(([conceptsJson, sourcesJson]) => {
      state.concepts = (conceptsJson.concepts || []).map(normalizeConcept);
      state.conceptById = new Map(state.concepts.map(c => [String(c.id), c]));
      state.sources = sourcesJson.sources || {};
      const indexPackages = Object.assign({}, state.packages);
      indexPackages.concepts = state.concepts;
      state.index = IDX.build(indexPackages);
      return state;
    });
  }

  function resolved() {
    if (!state.index) {
      return ensure().catch(err => {
        diagnostics.errors.push({ file: 'ensure', code: err.code || 'NETWORK', message: err.message });
        throw err;
      });
    }
    return Promise.resolve(state);
  }

  function queryType(type, filter) {
    return resolved().then(() => state.index.query(type, filter));
  }

  const API = {
    policy: P,

    loadPackage(name) {
      const key = String(name == null ? '' : name);
      return resolved().then(() => {
        if (key === 'classification') return state.classification;
        if (key === 'concepts') return state.concepts;
        if (key === 'sources') return state.sources;
        if (state.packages[key]) return state.packages[key];
        throw ContentError('UNKNOWN_PACKAGE', 'حزمة معرفة غير معروفة: ' + key);
      });
    },

    getConcept(id) {
      return resolved().then(() => state.conceptById.get(String(id)) || null);
    },

    getConceptSync(id) {
      return state.conceptById.get(String(id)) || null;
    },

    getTerm(idOrConceptId) {
      return queryType('terms', { eligibleOnly: false }).then(() => {
        const terms = state.packages.terms || [];
        const key = String(idOrConceptId);
        return terms.find(t => String(t.id) === key)
          || terms.find(t => (t.conceptIds || []).indexOf(key) > -1)
          || null;
      });
    },

    getDefinitions(conceptId, options) {
      const opts = options || {};
      return queryType('definitions', { conceptId: conceptId, eligibleOnly: opts.eligibleOnly !== false });
    },

    getFacts(query) { return queryType('facts', query); },
    getRules(query) { return queryType('rules', query); },
    getExamples(query) { return queryType('examples', query); },
    getObjectives(query) { return queryType('objectives', query); },
    getSkills(query) { return queryType('skills', query); },

    getRelations(entityId, options) {
      const opts = options || {};
      return queryType('relations', { eligibleOnly: opts.eligibleOnly !== false }).then(list => {
        const key = String(entityId);
        const code = key.indexOf('ddc:') === 0 ? key.slice(4) : key;
        const hits = list.filter(rel => {
          const from = String(rel.fromId), to = String(rel.toId);
          return from === key || to === key || from === 'ddc:' + code || to === 'ddc:' + code
            || String(rel.fromCode) === code || String(rel.toCode) === code;
        }).map(rel => Object.assign({}, rel, {
          direction: (String(rel.fromId) === key || String(rel.fromCode) === code) ? 'out' : 'in'
        }));
        return hits.filter(rel => {
          if (opts.relationType && rel.relationType !== opts.relationType) return false;
          if (opts.relationStatus && rel.relationStatus !== opts.relationStatus) return false;
          return true;
        });
      });
    },

    /* المراجع الدليلية: نصوص المصادر من data/sources.json، بلا اختلاق مواضع */
    getEvidence(refs) {
      const list = Array.isArray(refs) ? refs : [];
      return resolved().then(() => list.map(ref => {
        const src = (ref && state.sources[ref.sourceId]) || null;
        return {
          sourceId: ref ? ref.sourceId : null,
          resolved: !!src,
          title: (ref && ref.title) || (src && src.title) || null,
          authorOrOrganization: (src && (src.author || src.organization)) || null,
          editionOrVersion: (ref && ref.editionOrVersion) || (src && src.edition) || null,
          publicationDate: (ref && ref.publicationDate) || (src && src.date) || null,
          url: (src && src.url) || null,
          section: (ref && ref.locator && ref.locator.section) || null,
          field: (ref && ref.locator && ref.locator.field) || null,
          chapter: (ref && ref.locator && ref.locator.chapter) || null,
          page: (ref && ref.locator && ref.locator.page) || null,
          accessedAt: (ref && ref.accessedAt) || null,
          language: (ref && ref.language) || (src && src.language) || null,
          rightsStatus: (ref && ref.rightsStatus) || (src && src.rights) || null,
          attributionText: (ref && ref.attributionText) || (src && src.rights) || null
        };
      }));
    },

    getEligibleRecords(options) {
      const opts = options || {};
      return queryType(opts.recordType || null, opts).then(list => opts.recordType
        ? list
        : list.filter(r => r.recordType !== 'classification'));
    },

    isEligible(record) { return P.isPublicEligible(record); },

    /* ── حزمة مصطلحات الألعاب ──
       المصدر الوحيد لمولّدات المصطلحات/المطابقة: سجلات terms من الحزمة
       المركزية، بعد فحص الحالة والحقوق وسياسة الاستخدام. التعريفات
       والأمثلة والحقائق تبقى منفصلة لأن كلًّا منها يُفحص بأهليته:
       تعريف في review أو مثال في candidate لا يدخل اللعب العام. */
    getPlayableBundle() {
      return resolved().then(() => {
        const allTerms = state.packages.terms || [];
        const allDefinitions = state.packages.definitions || [];
        const allFacts = state.packages.facts || [];
        const allExamples = state.packages.examples || [];

        const terms = allTerms.filter(r => P.isPublicEligible(r));
        const definitions = allDefinitions.filter(r => P.isPublicEligible(r));
        const facts = allFacts.filter(r => P.isPublicEligible(r));
        const examples = allExamples.filter(r => P.isPublicEligible(r));

        const byConcept = {};
        function bucket(id) {
          const key = String(id);
          if (!byConcept[key]) byConcept[key] = { definitions: [], facts: [], examples: [] };
          return byConcept[key];
        }
        definitions.forEach(rec => (rec.conceptIds || []).forEach(cid => bucket(cid).definitions.push(rec)));
        facts.forEach(rec => (rec.conceptIds || []).forEach(cid => bucket(cid).facts.push(rec)));
        examples.forEach(rec => (rec.conceptIds || []).forEach(cid => bucket(cid).examples.push(rec)));

        const excluded = (list) => list.filter(r => !P.isPublicEligible(r)).map(r => ({ id: r.id, reason: P.reason(r) }));

        return {
          terms,
          definitions,
          facts,
          examples,
          byConcept,
          diagnostics: {
            counts: {
              terms: { total: allTerms.length, eligible: terms.length },
              definitions: { total: allDefinitions.length, eligible: definitions.length },
              facts: { total: allFacts.length, eligible: facts.length },
              examples: { total: allExamples.length, eligible: examples.length }
            },
            excluded: {
              terms: excluded(allTerms),
              definitions: excluded(allDefinitions),
              examples: excluded(allExamples)
            },
            policy: {
              publicStatus: P.PUBLIC_STATUS,
              eligibleRights: P.ELIGIBLE_RIGHTS
            }
          }
        };
      });
    },

    getPlayableTerms() {
      return API.getPlayableBundle().then(bundle => bundle.terms);
    },

    getEligibleClassificationRecords() {
      return resolved().then(() => state.classification.filter(r => P.isPublicEligible(r)));
    },

    ensureClassificationIndex() {
      return resolved().then(() => {
        const records = state.classification.filter(r => P.isPublicEligible(r));
        return window.MPClassIndex.build(records);
      });
    },

    /* فهرس كل المعرفة المتاحة للعب (الأنواع المعرفة فقط) */
    getIndex() {
      return resolved().then(() => state.index);
    },

    getDiagnostics() {
      const byType = {};
      Object.keys(state.packages).forEach(k => { byType[k] = state.packages[k].length; });
      const byStatus = {};
      const byRights = {};
      Object.keys(state.packages).forEach(k => state.packages[k].forEach(r => {
        byStatus[r.contentStatus] = (byStatus[r.contentStatus] || 0) + 1;
        byRights[r.rightsStatus] = (byRights[r.rightsStatus] || 0) + 1;
      }));
      return {
        loaded: !!state.index,
        loads: diagnostics.loads.slice(),
        errors: diagnostics.errors.slice(),
        source: diagnostics.source,
        remoteVersion: state.remoteVersion || '',
        counts: { byType, byStatus, byRights, classification: (state.classification || []).length },
        eligible: state.index ? state.index.stats.eligible : 0,
        policy: {
          publicStatus: P.PUBLIC_STATUS,
          blockedRights: P.BLOCKED_RIGHTS,
          note: 'الأهلية = حالة أكاديمية مقبولة + سياسة public_runtime + حقوق غير محجوبة.'
        }
      };
    },

    resetCache() {
      cache.clear();
      inflight.clear();
      diagnostics.loads = [];
      diagnostics.errors = [];
      state.index = null;
      state.packages = {};
      state.concepts = null;
      state.conceptById = new Map();
      state.classification = null;
      state.sources = null;
    },

    _state: state
  };

  if (typeof window !== 'undefined') window.MPContent = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})();
