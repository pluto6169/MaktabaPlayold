/* ============================================================
   MaktabaPlay — Patron Scenario Generator (موجّه المستفيدين)
   يبني طلبات المستفيدين من أبعاد قابلة للتركيب وقت التشغيل:
   الحاجة + وضوح الطلب + نوع المصدر + الوقت + اللغة + خبرة المستفيد.
   لا قائمة جولات ثابتة، وكل السيناريوهات تدريبية ومعلنة كذلك.
   ============================================================ */
(function () {
  'use strict';

  /* أقسام المكتبة كما هي في اللعبة (لا تُضاف أقسام جديدة) */
  const ZONES = {
    reading: { skin: '#f4a261' },
    reference: { skin: '#74c0fc' },
    digital: { skin: '#b197fc' },
    lending: { skin: '#ffd43b' }
  };

  /* احتياج → قسم الخدمة الصحيح، ومصادره المتاحة.
     القاعدة: الحاجة تحدّد القسم، لا صياغة الطلب. */
  const NEEDS = {
    book: {
      zone: 'reading',
      label: 'يريد كتاباً',
      concept: 'circulation',
      sources: ['مقتنيات مطبوعة', 'مجموعة الأدب', 'قسم التاريخ'],
      topics: ['التاريخ', 'الأدب', 'الفلسفة', 'العلوم']
    },
    search: {
      zone: 'reference',
      label: 'يبحث في مرجع',
      concept: 'reference-interview',
      sources: ['معجم', 'موسوعة', 'دليل مصادر', 'قاعدة بيانات مرجعية'],
      topics: ['مصطلح علمي', 'تعريف مفهوم', 'إحصاء', 'سيرة']
    },
    internet: {
      zone: 'digital',
      label: 'يحتاج خدمة رقمية',
      concept: 'e-resource',
      sources: ['حاسب عام', 'شبكة المكتبة', 'مصدر إلكتروني', 'طابعة'],
      topics: ['بحث في الفهرس', 'تنزيل مقالة', 'طباعة', 'بريد إلكتروني']
    },
    return: {
      zone: 'lending',
      label: 'يعيد كتاباً',
      concept: 'circulation',
      sources: ['إعارة خارجية', 'تجديد الإعارة', 'تسليم متأخر'],
      topics: ['إعادة كتاب', 'تجديد مدة', 'غرامة تأخير', 'حجز نسخة']
    }
  };

  const CLARITY = {
    clear: { weight: 1, note: 'طلب واضح' },
    vague: { weight: 0.6, note: 'طلب غامض يحتاج استيضاحاً' },
    ambiguous: { weight: 0.35, note: 'طلب ملتبس يحتاج استيضاحاً قبل التوجيه' }
  };

  const LANGUAGES = ['العربية', 'الإنجليزية'];
  const EXPERIENCE = ['مبتدئ', 'متوسط', 'متقدم'];

  /* قوالب صياغة: تُركَّب من الأبعاد وقت التشغيل، ولا تُحفظ كجولات */
  function phrase(need, clarity, topic, dimension) {
    const stems = {
      book: ['فيه كتاب عن {topic}؟', 'أنا بدور على {topic}', 'ممكن حاجة أقرأها في {topic}؟'],
      search: ['فيه مرجع عن {topic}؟', 'محتاج أعرف {topic}', 'أبحث عن {topic}'],
      internet: ['محتاج {topic}', 'فيه جهاز أقدر أستخدمه لـ{topic}؟', 'أقدر أعمل {topic} هنا؟'],
      return: ['جيت أعمل {topic}', 'محتاج أسأل عن {topic}', 'فين أخلّص {topic}؟']
    };
    const base = stems[need][dimension % stems[need].length].replace('{topic}', topic);
    if (clarity === 'clear') return base;
    if (clarity === 'vague') return base.replace(/[؟]$/, '') + ' … مش متأكد';
    return 'أنا مش عارف بالظبط، بس ' + base.replace(/[؟]$/, '');
  }

  function makeRng(seed) {
    let a = (Number(seed) || 1) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* يبني مستفيداً واحداً من أبعاد مركّبة */
  function compose(options) {
    const opts = options || {};
    const rng = opts.rng || makeRng(opts.seed || 1);
    const needKeys = Object.keys(NEEDS);
    const need = opts.need && NEEDS[opts.need] ? opts.need : needKeys[Math.floor(rng() * needKeys.length)];
    const spec = NEEDS[need];
    const clarityKeys = Object.keys(CLARITY);
    /* الخبرة تقلّل احتمال الطلب الغامض، والوقت لا يغيّر القسم */
    const experience = opts.experience || EXPERIENCE[Math.floor(rng() * EXPERIENCE.length)];
    let clarity = opts.clarity;
    if (!clarity) {
      const roll = rng();
      clarity = experience === 'متقدم'
        ? (roll < 0.8 ? 'clear' : 'vague')
        : experience === 'مبتدئ'
          ? (roll < 0.4 ? 'clear' : roll < 0.8 ? 'vague' : 'ambiguous')
          : (roll < 0.65 ? 'clear' : 'vague');
    }
    const topic = spec.topics[Math.floor(rng() * spec.topics.length)];
    const source = spec.sources[Math.floor(rng() * spec.sources.length)];
    const language = opts.language || LANGUAGES[Math.floor(rng() * LANGUAGES.length)];
    const phrases = [0, 1, 2].map(i => phrase(need, clarity, topic, i));
    return {
      need: need,
      zone: spec.zone,
      skin: ZONES[spec.zone].skin,
      label: spec.label + ' — ' + CLARITY[clarity].note,
      phrases: phrases,
      clarity: clarity,
      clarityWeight: CLARITY[clarity].weight,
      experience: experience,
      language: language,
      sourceType: source,
      conceptId: spec.concept,
      synthetic: true,
      /* حقائق السجل الاصطناعي من السياسة المركزية لا من نص مكتوب هنا */
      eligibility: (window.MPContentPolicy && typeof window.MPContentPolicy.syntheticEligibility === 'function')
        ? window.MPContentPolicy.syntheticEligibility()
        : { contentStatus: 'demo-approved', rightsStatus: 'synthetic_public_domain', usagePolicy: 'public_runtime' },
      /* معيار التوجيه: القسم الصحيح + جودة الاستيضاح */
      rubric: {
        correctZone: spec.zone,
        needsClarification: clarity !== 'clear',
        note: clarity === 'clear'
          ? 'الطلب واضح: التوجيه المباشر إلى ' + spec.zone
          : 'الطلب غير واضح: الاستيضاح قبل التوجيه إلى ' + spec.zone
      }
    };
  }

  function buildPool(count, options) {
    const total = Math.max(4, Math.min(24, Number(count) || 8));
    const seed = (options && options.seed) || 1;
    const rng = makeRng(seed);
    const out = [];
    for (let i = 0; i < total; i++) out.push(compose({ rng: rng }));
    return out;
  }

  window.MPPatrons = {
    compose,
    buildPool,
    NEEDS,
    ZONES,
    CLARITY,
    isSynthetic: true
  };
})();
