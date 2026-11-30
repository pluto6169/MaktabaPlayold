/* ============================================================
   MaktabaPlay — Tycoon Simulation Event Engine
   محرك أحداث إدارة حتمي (seeded): لكل حدث شروط مسبقة، خيارات
   بتكلفة وأثر فوري وأثر مؤجّل، وكفاءة إدارية مرتبطة، وتقييم
   منفصل عن دقة الأسئلة. القيم اقتصاد لعبة صريح — ليست إحصاءات.
   ============================================================ */
(function () {
  'use strict';

  const VERSION = '1.0.0';
  const MODEL = {
    note: 'أرقام اقتصاد اللعبة اصطناعية لأغراض التدريب، وليست بيانات قطاع حقيقية.',
    competencies: {
      risk: 'إدارة المخاطر والاستمرارية',
      preservation: 'الحفظ والصون',
      quality: 'ضمان الجودة والاعتماد',
      collections: 'تنمية المجموعات',
      operations: 'تشغيل المرافق والخدمات',
      outreach: 'الشراكات والتواصل الأكاديمي'
    }
  };

  /* الأحداث: نفس معرّفات اللعبة الحالية، مع شروط وبنية قابلة للاختبار */
  const EVENTS = [
    {
      id: 'ransomware',
      icon: '🛡️',
      severity: 'sev-high',
      severityLabel: 'أزمة سيبرانية حرجة',
      title: 'هجوم فيروس فدية على نظام Koha!',
      desc: 'تعرّض نظام إدارة المكتبة لهجوم سيبراني متطور. المخترقون يطلبون فدية لإعادة الوصول للفهرس الرقمي.',
      competency: 'risk',
      preconditions: { anySections: ['digital'], anyStaff: [], minDatabase: 1 },
      choices: [
        {
          id: 'pay',
          label: 'دفع الفدية وإنقاذ الفهرس فوراً',
          tags: ['💸 -3,500 ج', '✅ إنقاذ الفهرس', '-4% رضا'],
          effects: { budget: -3500, satisfaction: -4 },
          delayed: { months: 1, effects: { quality: -6 }, note: 'الدفع لا يعالج الثغرة: تدهور جودة البيانات لاحقًا' },
          verdict: 'حل قصير الأجل يعالج العَرَض لا السبب؛ الاستعادة من نسخ احتياطية أسلم مهنيًا.',
          quality: 'weak'
        },
        {
          id: 'restore',
          label: 'رفض الفدية والاعتماد على النسخ الاحتياطية',
          tags: ['💸 -600 ج', '📉 -22% جودة', '-12% رضا'],
          effects: { budget: -600, quality: -22, satisfaction: -12 },
          delayed: { months: 2, effects: { quality: 8 }, note: 'استعادة النسخ تعيد الجودة تدريجيًا' },
          verdict: 'القرار المهني الموصى به: النسخ الاحتياطية والسياسة الأمنية قبل الدفع.',
          quality: 'strong'
        }
      ]
    },
    {
      id: 'flood',
      icon: '💧',
      severity: 'sev-med',
      severityLabel: 'أزمة بيئية',
      title: 'تسريب مياه في مخزن المخطوطات!',
      desc: 'اكتشف تسريباً في سقف مخزن البدروم. الرطوبة تهدد المخطوطات النادرة.',
      competency: 'preservation',
      preconditions: { anySections: ['manuscript', 'storage'] },
      choices: [
        {
          id: 'restore-now',
          label: 'ترميم فوري بمواد متخصصة',
          tags: ['💸 -2,800 ج', '✅ صون المخطوطات'],
          effects: { budget: -2800, quality: 0, satisfaction: -2 },
          verdict: 'الصون الوقائي يمنع فقدانًا لا يمكن تعويضه.',
          quality: 'strong'
        },
        {
          id: 'document-later',
          label: 'توثيق الأضرار فقط وتأجيل الإصلاح',
          tags: ['🆓 لا تكلفة', '📉 -10% جودة', '-30 وعاء'],
          effects: { budget: 0, quality: -10, satisfaction: -15, collections: -30 },
          delayed: { months: 1, effects: { quality: -6, collections: -20 }, note: 'الرطوبة تنتشر إلى وعاء إضافي' },
          verdict: 'التأجيل يضاعف الخسارة؛ التوثيق ليس بديلًا عن العلاج.',
          quality: 'weak'
        }
      ]
    },
    {
      id: 'audit',
      icon: '🏛️',
      severity: 'sev-med',
      severityLabel: 'تفتيش أكاديمي',
      title: 'زيارة مفاجئة للجنة ضمان الجودة!',
      desc: 'وصلت لجنة تقييم الاعتماد الأكاديمي للزيارة الميدانية. التقييم سيؤثر على التمويل.',
      competency: 'quality',
      choices: [
        {
          id: 'self-report',
          label: 'تقرير ذاتي شفاف مع خطة تطوير',
          tags: ['💸 -900 ج', '✅ +18% رضا', '+12% جودة'],
          effects: { budget: -900, quality: 12, satisfaction: 18 },
          verdict: 'الشفافية وخطة التحسين هي الممارسة المتوقعة في ضمان الجودة.',
          quality: 'strong'
        },
        {
          id: 'showcase',
          label: 'عرض تقديمي احترافي مُخرَج',
          tags: ['💸 -2,000 ج', '+7% رضا', '+3% جودة'],
          effects: { budget: -2000, quality: 3, satisfaction: 7 },
          delayed: { months: 2, effects: { quality: -5 }, note: 'العرض بلا تحسين فعلي يظهر في التقييم التالي' },
          verdict: 'مظهر جيد بلا تحسين ملموس؛ أقل أثرًا من خطة تطوير حقيقية.',
          quality: 'weak'
        }
      ]
    },
    {
      id: 'donation',
      icon: '🎁',
      severity: 'sev-low',
      severityLabel: 'فرصة استثنائية',
      title: 'عرض تبرع بمجموعة أكاديمية نادرة!',
      desc: 'أسرة أستاذ جامعي تعرض التبرع بمكتبته الخاصة التي تحتوي مخطوطات ومراجع نادرة.',
      competency: 'collections',
      choices: [
        {
          id: 'accept',
          label: 'قبول التبرع والالتزام بالتوثيق الأكاديمي',
          tags: ['💸 -600 ج', '📚 +320 وعاء', '+14% جودة'],
          effects: { budget: -600, collections: 320, quality: 14, satisfaction: 9 },
          verdict: 'التبرع المدروس مع التوثيق يثري المجموعة دون إثقالها.',
          quality: 'strong'
        },
        {
          id: 'decline',
          label: 'الاعتذار بسبب محدودية المساحة',
          tags: ['🆓 لا تكلفة', '-6% جودة', '-6% رضا'],
          effects: { budget: 0, quality: -6, satisfaction: -6 },
          verdict: 'الرفض مقبول إن لم توجد مساحة، لكنه يفقد فرصة تنمية المجموعات.',
          quality: 'neutral'
        }
      ]
    },
    {
      id: 'electricity',
      icon: '⚡',
      severity: 'sev-high',
      severityLabel: 'عطل تقني طارئ',
      title: 'انقطاع كهربائي في المعمل الرقمي!',
      desc: 'توقف المعمل الرقمي كلياً بسبب عطل في الشبكة الكهربائية. الباحثون عالقون.',
      competency: 'operations',
      preconditions: { anySections: ['digital'] },
      choices: [
        {
          id: 'call-technician',
          label: 'استدعاء فني طوارئ فوري',
          tags: ['💸 -1,500 ج', '✅ إصلاح فوري', '+5% رضا'],
          effects: { budget: -1500, satisfaction: 5 },
          verdict: 'استجابة تشغيلية سريعة تحافظ على الخدمة.',
          quality: 'strong'
        },
        {
          id: 'wait',
          label: 'انتظار الفريق الرسمي غداً',
          tags: ['🆓 لا تكلفة', '-18% رضا', '-5% جودة'],
          effects: { budget: 0, satisfaction: -18, quality: -5 },
          verdict: 'تأجيل الخدمة يفقد ثقة المستفيدين.',
          quality: 'weak'
        }
      ]
    },
    {
      id: 'conference',
      icon: '🎓',
      severity: 'sev-low',
      severityLabel: 'حدث أكاديمي',
      title: 'دعوة لاستضافة مؤتمر المعلومات الإقليمي!',
      desc: 'دعوة رسمية لاستضافة المؤتمر السنوي. ستضع مكتبتك في الواجهة الأكاديمية.',
      competency: 'outreach',
      choices: [
        {
          id: 'host',
          label: 'قبول الاستضافة والتجهيز الكامل',
          tags: ['💸 -3,000 ج', '✅ +22% رضا', '+200 نقطة'],
          effects: { budget: -3000, satisfaction: 22, quality: 8, score: 200 },
          verdict: 'استثمار في الشراكات والسمعة الأكاديمية.',
          quality: 'strong'
        },
        {
          id: 'decline-conference',
          label: 'الاعتذار والتوصية بمكتبة أخرى',
          tags: ['🆓 لا تكلفة', '-8% رضا'],
          effects: { budget: 0, satisfaction: -8 },
          verdict: 'الاعتذار المسؤول مقبول عند نقص الموارد، مع توصية بديلة.',
          quality: 'neutral'
        }
      ]
    }
  ];

  function hashSeed(seed) {
    const str = String(seed == null ? '' : seed);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function makeRng(seed) {
    let a = hashSeed(seed);
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createSession(seed) {
    return {
      seed: String(seed == null ? 1 : seed),
      rng: makeRng(seed == null ? 1 : seed),
      history: [],
      pending: [],
      month: 0,
      byId: {}
    };
  }

  function stateView(state) {
    const s = state || {};
    return {
      sections: Array.isArray(s.sections) ? s.sections : (s.mapCells || []),
      staff: s.staff || {},
      database: Number(s.database || 0),
      difficulty: Number(s.difficulty || 1)
    };
  }

  /* شروط مسبقة صريحة؛ لا حدث مستحيل */
  function eligible(event, state) {
    const s = stateView(state);
    const pre = event.preconditions || {};
    if (pre.anySections && pre.anySections.length && !pre.anySections.some(x => s.sections.indexOf(x) > -1)) return false;
    if (pre.anyStaff && pre.anyStaff.length && !pre.anyStaff.some(x => s.staff[x])) return false;
    if (pre.minDatabase && s.database < pre.minDatabase) return false;
    return true;
  }

  function available(state) {
    return EVENTS.filter(event => eligible(event, state));
  }

  const RECENT_LIMIT = 3;

  function pick(session, state) {
    const pool = available(state);
    if (!pool.length) return null;
    const recent = session.history.slice(-RECENT_LIMIT).map(h => h.eventId);
    let candidates = pool.filter(event => recent.indexOf(event.id) < 0);
    if (!candidates.length) candidates = pool;
    const index = Math.floor(session.rng() * candidates.length);
    return candidates[Math.min(index, candidates.length - 1)];
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  /* تطبيق خيار: أثر فوري + أثر مؤجّل مسجّل، مع حماية من الحالات المستحيلة */
  function resolve(session, event, choiceId, state) {
    const choice = (event && event.choices || []).filter(c => c.id === choiceId)[0];
    if (!choice) return { ok: false, error: 'خيار غير معروف' };
    const effects = Object.assign({}, choice.effects || {});
    const s = stateView(state);
    const applied = {};
    if (effects.budget !== undefined) {
      const budget = Number(state && state.budget) || 0;
      applied.budget = clamp(budget + effects.budget, 0, 1e9) - budget;
    }
    ['quality', 'satisfaction'].forEach(key => {
      if (effects[key] === undefined) return;
      const current = Number(state && state[key]) || 0;
      applied[key] = clamp(current + effects[key], 0, 100) - current;
    });
    ['collections', 'score'].forEach(key => {
      if (effects[key] === undefined) return;
      const current = Number(state && state[key]) || 0;
      applied[key] = Math.max(0, current + effects[key]) - current;
    });
    if (choice.delayed) {
      session.pending.push({
        dueMonth: session.month + (Number(choice.delayed.months) || 1),
        eventId: event.id,
        choiceId: choice.id,
        effects: Object.assign({}, choice.delayed.effects || {}),
        note: choice.delayed.note || ''
      });
    }
    session.history.push({ eventId: event.id, choiceId: choice.id, competency: event.competency || 'operations', quality: choice.quality || 'neutral', month: session.month });
    return {
      ok: true,
      applied,
      competency: event.competency,
      competencyLabel: MODEL.competencies[event.competency] || '',
      verdict: choice.verdict || '',
      quality: choice.quality || 'neutral',
      delayed: choice.delayed || null,
      note: choice.delayed ? choice.delayed.note : ''
    };
  }

  /* أثر مؤجّل عند بداية شهر جديد */
  function tick(session) {
    session.month += 1;
    const due = session.pending.filter(p => p.dueMonth <= session.month);
    session.pending = session.pending.filter(p => p.dueMonth > session.month);
    return due;
  }

  function invariants(state) {
    const issues = [];
    const s = state || {};
    ['budget', 'satisfaction', 'quality', 'collections', 'score'].forEach(key => {
      const value = Number(s[key] === undefined ? 0 : s[key]);
      if (!Number.isFinite(value)) issues.push(key + ' ليس رقمًا صالحًا');
      if (value < 0) issues.push(key + ' سالب');
    });
    if (Number(s.satisfaction) > 100) issues.push('رضا أكبر من 100');
    if (Number(s.quality) > 100) issues.push('جودة أكبر من 100');
    return issues;
  }

  /* ملخص أداء إداري — منفصل تمامًا عن دقة الأسئلة */
  function debrief(session) {
    const counts = {};
    (session.history || []).forEach(row => {
      counts[row.quality] = (counts[row.quality] || 0) + 1;
    });
    const competencies = {};
    (session.history || []).forEach(row => {
      const key = row.competency || 'operations';
      competencies[key] = competencies[key] || { label: MODEL.competencies[key] || key, strong: 0, weak: 0, total: 0 };
      competencies[key].total++;
      if (row.quality === 'strong') competencies[key].strong++;
      if (row.quality === 'weak') competencies[key].weak++;
    });
    return {
      decisions: (session.history || []).length,
      quality: counts,
      competencies: Object.keys(competencies).map(key => competencies[key]),
      pendingEffects: (session.pending || []).length,
      note: MODEL.note
    };
  }

  /* تحويل إلى شكل الواجهة الحالية (لا تغيير بصري) */
  function toCrises() {
    return EVENTS.map(event => ({
      id: event.id,
      icon: event.icon,
      severity: event.severity,
      severityLabel: event.severityLabel,
      title: event.title,
      desc: event.desc,
      choices: event.choices.map(choice => {
        const fx = choice.effects || {};
        return {
          label: choice.label,
          tags: choice.tags.slice(),
          cost: fx.budget || 0,
          qualBonus: fx.quality > 0 ? fx.quality : 0,
          qualLoss: fx.quality < 0 ? fx.quality : 0,
          satBonus: fx.satisfaction > 0 ? fx.satisfaction : 0,
          satLoss: fx.satisfaction < 0 ? fx.satisfaction : 0,
          collBonus: fx.collections > 0 ? fx.collections : 0,
          collLoss: fx.collections < 0 ? fx.collections : 0,
          scoreBon: fx.score || 0,
          engineChoiceId: choice.id,
          delayed: choice.delayed || null
        };
      })
    }));
  }

  const api = {
    VERSION,
    MODEL,
    EVENTS,
    createSession,
    eligible,
    available,
    pick,
    resolve,
    tick,
    invariants,
    debrief,
    toCrises,
    makeRng
  };

  /* الاسم منفصل عن جسر game.js (window.MPTycoon موجود مسبقًا) */
  if (typeof window !== 'undefined') window.MPTycoonSim = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
