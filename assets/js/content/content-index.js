/* ============================================================
   MaktabaPlay — Content Index
   فهارس في الذاكرة على حزم المعرفة: بالمعرّف، بالنوع، بالمفهوم،
   بالمهارة، وبالحالة. لا يعدّل سجلًا ولا يعتمد شيئًا.
   ============================================================ */
(function () {
  'use strict';

  const P = window.MPContentPolicy;

  function emptyBucket() {
    return { records: [], byId: new Map(), byConcept: new Map(), bySkill: new Map(), byDomain: new Map(), byStatus: new Map() };
  }

  function push(map, key, value) {
    if (!key) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(value);
  }

  function add(bucket, record) {
    bucket.records.push(record);
    bucket.byId.set(String(record.id), record);
    (record.conceptIds || []).forEach(cid => push(bucket.byConcept, String(cid), record));
    (record.skillIds || []).forEach(sid => push(bucket.bySkill, String(sid), record));
    push(bucket.byDomain, String(record.domain || ''), record);
    push(bucket.byStatus, String(record.contentStatus || ''), record);
  }

  function build(packages) {
    const buckets = {};
    const all = [];
    Object.keys(packages || {}).forEach(type => {
      const bucket = emptyBucket();
      bucket.type = type;
      (packages[type] || []).forEach(record => {
        if (!record || !record.id) return;
        add(bucket, record);
        all.push(record);
      });
      buckets[type] = bucket;
    });

    const eligible = all.filter(r => P.isPublicEligible(r));

    const stats = {
      records: all.length,
      byType: {},
      byStatus: {},
      byRights: {},
      byUsage: {},
      eligible: eligible.length,
      ineligible: all.length - eligible.length
    };
    buckets.all = { records: all, byId: new Map(), byConcept: new Map(), bySkill: new Map(), byDomain: new Map(), byStatus: new Map() };
    all.forEach(r => {
      buckets.all.byId.set(String(r.id), r);
      (r.conceptIds || []).forEach(cid => push(buckets.all.byConcept, String(cid), r));
      (r.skillIds || []).forEach(sid => push(buckets.all.bySkill, String(sid), r));
    });
    Object.keys(buckets).forEach(type => {
      stats.byType[type] = buckets[type].records.length;
    });
    all.forEach(r => {
      stats.byStatus[r.contentStatus || 'unknown'] = (stats.byStatus[r.contentStatus || 'unknown'] || 0) + 1;
      stats.byRights[r.rightsStatus || 'unknown'] = (stats.byRights[r.rightsStatus || 'unknown'] || 0) + 1;
      stats.byUsage[r.usagePolicy || 'unspecified'] = (stats.byUsage[r.usagePolicy || 'unspecified'] || 0) + 1;
    });

    function ofType(type) {
      return buckets[type] || emptyBucket();
    }

    function query(type, filter) {
      const f = filter || {};
      const bucket = type ? ofType(type) : buckets.all;
      let list = bucket.records;
      if (f.conceptId) list = list.filter(r => (r.conceptIds || []).indexOf(String(f.conceptId)) > -1);
      if (f.skillId) list = list.filter(r => (r.skillIds || []).indexOf(String(f.skillId)) > -1);
      if (f.domain) list = list.filter(r => String(r.domain) === String(f.domain));
      if (f.gameId) list = list.filter(r => (r.gameIds || []).indexOf(String(f.gameId)) > -1);
      if (f.eligibleOnly !== false) list = list.filter(r => P.isPublicEligible(r));
      return list;
    }

    return {
      packages: buckets,
      records: all,
      eligible,
      stats,
      get: (id) => buckets.all.byId.get(String(id)) || null,
      ofType,
      query
    };
  }

  /* فحص العلاقات: كل طرف يجب أن يوجد (كود تصنيف أو معرّف معرفة) */
  function relationEndpoints(relations, knownIds, knownCodes) {
    const ids = new Set(knownIds || []);
    const codes = new Set(knownCodes || []);
    const resolve = ref => {
      const s = String(ref == null ? '' : ref);
      if (s.indexOf('ddc:') === 0) return codes.has(s.slice(4));
      return ids.has(s);
    };
    const broken = [];
    (relations || []).forEach(rel => {
      if (!resolve(rel.fromId) || !resolve(rel.toId)) {
        broken.push({ id: rel.id, fromId: rel.fromId, toId: rel.toId });
      }
    });
    return broken;
  }

  const api = { build, relationEndpoints, emptyBucket };
  if (typeof window !== 'undefined') window.MPContentIndex = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
