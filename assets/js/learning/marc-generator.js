/* ============================================================
   MaktabaPlay — MARC Case Generator (محقق MARC21)
   يبني تسجيلة تدريبية اصطناعية ثم يطبّق عليها خطأً واحداً مضبوطاً
   (حقل مفقود، مؤشر خاطئ، موضع حقل فرعي، تكرار غير مسموح، تضارب حقول).
   لا خطأ إلا إذا أثبت المدقق أنه خطأ، ولكل حالة حل واحد موثّق.
   البيانات كلها اصطناعية — لا سجلات حقيقية ولا معلومات شخصية.
   ============================================================ */

(function () {
  'use strict';

  const RULES = {
    '245-245-c': {
      tag: '245',
      why: 'في الحقل 245 يُخصص $a للعنوان الرئيسي و$c لبيان المسؤولية؛ تكرار $a يجعل اسم المؤلف جزءًا من العنوان.',
      source: { label: 'MARC 21 Field 245 — Library of Congress', url: 'https://www.loc.gov/marc/bibliographic/bd245.html' }
    },
    '100-ind': {
      tag: '100',
      why: 'المؤشر الأول في الحقل 100 يساوي 1 لاسم عائلة متبوع بالاسم الأول، والمؤشر الثاني غير معرّف فيكون فارغًا (#).',
      source: { label: 'MARC 21 Field 100 — Library of Congress', url: 'https://www.loc.gov/marc/bibliographic/bd100.html' }
    },
    '264-missing': {
      tag: '264',
      why: 'بيانات النشر والإنتاج تُسجَّل في الحقل 264؛ غيابه يترك التسجيلة بلا مكان نشر أو ناشر أو تاريخ.',
      source: { label: 'MARC 21 Field 264 — Library of Congress', url: 'https://www.loc.gov/marc/bibliographic/bd264.html' }
    },
    '264-order': {
      tag: '264',
      why: 'في الحقل 264 يأتي $a مكان النشر قبل $b اسم الناشر ثم $c تاريخ النشر.',
      source: { label: 'MARC 21 Field 264 — Library of Congress', url: 'https://www.loc.gov/marc/bibliographic/bd264.html' }
    },
    '245-repeat': {
      tag: '245',
      why: 'الحقل 245 غير قابل للتكرار في التسجيلة الببليوغرافية؛ العنوان الرئيسي يُسجَّل في حقل واحد فقط.',
      source: { label: 'MARC 21 Field 245 — Library of Congress', url: 'https://www.loc.gov/marc/bibliographic/bd245.html' }
    },
    '260-obsolete': {
      tag: '260',
      why: 'الحقل 260 أصبح مهجورًا لصالح 264 في MARC 21؛ وجودهما معًا ينتج تضاربًا في بيانات النشر.',
      source: { label: 'MARC 21 Field 260 — Library of Congress', url: 'https://www.loc.gov/marc/bibliographic/bd260.html' }
    }
  };

  /* مواد اصطناعية للتركيب فقط */
  const TITLES = ['خرائط المعنى', 'أرشيف الذاكرة', 'مدارات النص', 'مدخل إلى الفهرسة', 'حروف على الرف'];
  const SUBTITLES = ['دراسة في الوصف', 'قراءات معاصرة', 'مقاربات تطبيقية'];
  const AUTHORS = ['العامري، سالم', 'النجدي، هدى', 'الفارسي، يوسف', 'الحسني، مريم'];
  const CITIES = ['الرياض', 'القاهرة', 'عمّان', 'تونس'];
  const PUBLISHERS = ['دار المعارف', 'مكتبة النهضة', 'دار الشروق'];
  const SUBJECTS = ['الفهرسة', 'التصنيف', 'المخطوطات', 'خدمات المستفيدين'];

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

  function pick(rng, list) {
    return list[Math.floor(rng() * list.length)];
  }

  function biblio(rng) {
    const year = 1990 + Math.floor(rng() * 30);
    const serial = 1000 + Math.floor(rng() * 8999);
    return {
      title: pick(rng, TITLES),
      subtitle: pick(rng, SUBTITLES),
      author: pick(rng, AUTHORS),
      city: pick(rng, CITIES),
      publisher: pick(rng, PUBLISHERS),
      subject: pick(rng, SUBJECTS),
      year: String(year),
      isbn: '978-9-99-' + serial + '-' + (serial % 10)
    };
  }

  function baseRecord(b) {
    return [
      { tag: 'LDR', ind: '##', data: '00000nam a2200000 i 4500' },
      { tag: '020', ind: '##', data: '$a ' + b.isbn + ' (مصطنع)' },
      { tag: '100', ind: '1#', data: '$a ' + b.author },
      { tag: '245', ind: '10', data: '$a ' + b.title + ' : $b ' + b.subtitle + ' / $c ' + b.author + '.' },
      { tag: '264', ind: '#1', data: '$a ' + b.city + ' : $b ' + b.publisher + ', $c ' + b.year + '.' },
      { tag: '650', ind: '#0', data: '$a ' + b.subject + '.' }
    ];
  }

  function clone(record) {
    return record.map(f => ({ tag: f.tag, ind: f.ind, data: f.data, bad: !!f.bad }));
  }

  function findField(record, tag) {
    return record.filter(f => f.tag === tag);
  }

  function subfieldCodes(data) {
    return Array.from(String(data).matchAll(/\$([a-z0-9])/g)).map(m => m[1]);
  }

  /* ── مدققات: تصف خطأً واحدًا يمكن إثباته ── */
  const VALIDATORS = {
    '245-245-c': {
      broken: f => subfieldCodes(f.data).filter(c => c === 'a').length > 1,
      fixed: f => subfieldCodes(f.data).filter(c => c === 'a').length === 1 && subfieldCodes(f.data).indexOf('c') > -1
    },
    '100-ind': {
      broken: f => String(f.ind).charAt(0) !== '1' || String(f.ind).charAt(1) !== '#',
      fixed: f => String(f.ind).charAt(0) === '1' && String(f.ind).charAt(1) === '#'
    },
    '264-missing': {
      broken: record => findField(record, '264').length === 0,
      fixed: record => findField(record, '264').length === 1
    },
    '264-order': {
      broken: f => {
        const codes = subfieldCodes(f.data);
        return codes.indexOf('a') > codes.indexOf('b') || codes.indexOf('a') === -1;
      },
      fixed: f => {
        const codes = subfieldCodes(f.data);
        return codes.indexOf('a') > -1 && codes.indexOf('b') > -1 && codes.indexOf('a') < codes.indexOf('b');
      }
    },
    '245-repeat': {
      broken: record => findField(record, '245').length > 1,
      fixed: record => findField(record, '245').length === 1
    },
    '260-obsolete': {
      broken: record => findField(record, '260').length > 0 && findField(record, '264').length > 0,
      fixed: record => findField(record, '260').length === 0 && findField(record, '264').length === 1
    }
  };

  /* ── مولّدات الحالات: كل مولّد يعيد { record, fix, question, expected, accept, ... } ── */
  const BUILDERS = {
    '245-245-c': function (b) {
      const record = baseRecord(b);
      const target = record.find(f => f.tag === '245');
      target.data = '$a ' + b.title + ' : $b ' + b.subtitle + ' / $a ' + b.author + '.';
      target.bad = true;
      return {
        record: record,
        fix: { tag: '245', ind: '10', data: '$a ' + b.title + ' : $b ' + b.subtitle + ' / $c ' + b.author + '.' },
        question: 'اسم المؤلف بعد العنوان هو «بيان المسؤولية»، وقد سُجّل برمز فرعي خاطئ. أي رمز فرعي يجب أن يسبق «' + b.author + '»؟',
        expected: 'c',
        accept: ['$c', 'c'],
        skill: 'الحقول الفرعية',
        mode: 'subfield',
        conceptId: 'subfield',
        termId: 'subfield',
        bloomLevel: 'apply',
        learningObjective: 'التمييز بين $a للعنوان الرئيسي و$c لبيان المسؤولية في الحقل 245'
      };
    },
    '100-ind': function (b) {
      const record = baseRecord(b);
      const target = record.find(f => f.tag === '100');
      target.ind = '00';
      target.bad = true;
      return {
        record: record,
        fix: { tag: '100', ind: '1#', data: '$a ' + b.author },
        question: 'المؤشر الأول في الحقل 100 يحدد نوع الاسم الشخصي (1 = اسم عائلة متبوع بالاسم الأول). ما المؤشران الصحيحان للحقل 100؟ (اكتب # للخانة الفارغة)',
        expected: '1#',
        accept: ['1#', '1_', '1 '],
        skill: 'المؤشرات',
        mode: 'indicators',
        conceptId: 'indicator',
        termId: 'indicator',
        bloomLevel: 'apply',
        learningObjective: 'تحديد مؤشري المدخل الشخصي الرئيسي في الحقل 100'
      };
    },
    '264-missing': function (b) {
      const record = baseRecord(b).filter(f => f.tag !== '264');
      return {
        record: record,
        fix: { tag: '264', ind: '#1', data: '$a ' + b.city + ' : $b ' + b.publisher + ', $c ' + b.year + '.' },
        question: 'التسجيلة بلا مكان نشر ولا ناشر ولا تاريخ. ما الوسمة (رقم الحقل) التي يجب إضافتها؟',
        expected: '264',
        accept: ['264'],
        skill: 'الحقول الإلزامية',
        mode: 'field',
        conceptId: 'marc-264',
        termId: 'marc-264',
        bloomLevel: 'understand',
        learningObjective: 'التعرف على حقل 264 المسؤول عن بيانات النشر والإنتاج'
      };
    },
    '264-order': function (b) {
      const record = baseRecord(b);
      const target = record.find(f => f.tag === '264');
      target.data = '$c ' + b.city + ' : $b ' + b.publisher + ', $a ' + b.year + '.';
      target.bad = true;
      return {
        record: record,
        fix: { tag: '264', ind: '#1', data: '$a ' + b.city + ' : $b ' + b.publisher + ', $c ' + b.year + '.' },
        question: 'رموز الحقول الفرعية في 264 استُبدلت: مكان النشر والتاريخ تبادلا الرمز. أي رمز فرعي يسبق مكان النشر «' + b.city + '»؟',
        expected: 'a',
        accept: ['$a', 'a'],
        skill: 'ترتيب الحقول الفرعية',
        mode: 'subfield',
        conceptId: 'marc-264',
        termId: 'marc-264',
        bloomLevel: 'apply',
        learningObjective: 'ترتيب $a و$b و$c داخل حقل 264'
      };
    },
    '245-repeat': function (b) {
      const record = baseRecord(b);
      record.push({ tag: '245', ind: '10', data: '$a ' + b.subtitle + ' / $c ' + b.author + '.', bad: true });
      return {
        record: record,
        fix: { tag: '245', ind: '10', data: '$a ' + b.title + ' : $b ' + b.subtitle + ' / $c ' + b.author + '.' },
        question: 'ظهر الحقل نفسه مرتين بقيمتين مختلفتين. ما الوسمة المكررة التي يجب أن تبقى مرة واحدة؟',
        expected: '245',
        accept: ['245'],
        skill: 'الحقول غير القابلة للتكرار',
        mode: 'field',
        conceptId: 'bibliographic-record',
        termId: 'bibliographic-record',
        bloomLevel: 'analyze',
        learningObjective: 'معرفة أن الحقل 245 غير قابل للتكرار'
      };
    },
    '260-obsolete': function (b) {
      const record = baseRecord(b);
      record.splice(4, 0, { tag: '260', ind: '##', data: '$a ' + b.city + ' : $b ' + b.publisher + ', $c ' + b.year + '.', bad: true });
      return {
        record: record,
        fix: { tag: '264', ind: '#1', data: '$a ' + b.city + ' : $b ' + b.publisher + ', $c ' + b.year + '.' },
        question: 'توجد بيانات النشر في حقلين معًا: أحدهما مهجور. ما الوسمة المهجورة التي يجب حذفها؟',
        expected: '260',
        accept: ['260'],
        skill: 'تضارب الحقول',
        mode: 'field',
        conceptId: 'marc-264',
        termId: 'marc-264',
        bloomLevel: 'analyze',
        learningObjective: 'التمييز بين 260 المهجور و264 المعتمد'
      };
    }
  };

  const PLAN = [
    { mode: '100-ind', level: 1 },
    { mode: '245-245-c', level: 1 },
    { mode: '264-missing', level: 2 },
    { mode: '264-order', level: 2 },
    { mode: '245-repeat', level: 3 },
    { mode: '260-obsolete', level: 3 }
  ];

  function buildCase(mode, level, b, index) {
    const rule = RULES[mode];
    const built = BUILDERS[mode](b);
    const validator = VALIDATORS[mode];
    /* الحالة مؤهلة للعب (اجتازت مدققها)، وحقوقها من سياسة السجلات الاصطناعية
       المركزية لا من قيمة مكتوبة داخل المولّد. */
    const eligibility = (window.MPContentPolicy && typeof window.MPContentPolicy.syntheticEligibility === 'function')
      ? window.MPContentPolicy.syntheticEligibility()
      : { contentStatus: 'demo-approved', rightsStatus: 'synthetic_public_domain', usagePolicy: 'public_runtime' };
    const caseObj = Object.assign({
      id: 'mx-' + mode + '-' + index,
      level: level,
      tag: rule.tag,
      status: eligibility.contentStatus,
      contentStatus: eligibility.contentStatus,
      rightsStatus: eligibility.rightsStatus,
      usagePolicy: eligibility.usagePolicy,
      synthetic: true,
      why: rule.why,
      source: rule.source,
      conceptIds: [built.conceptId]
    }, built);
    /* التحقق وقت البناء: لا حالة تُسلَّم إلا إذا أثبت المدقق خطأها وصحة إصلاحها */
    const check = validateCase(caseObj);
    if (!check.valid) {
      throw new Error('حالة MARC غير صالحة: ' + mode + ' — ' + check.errors.join('; '));
    }
    return caseObj;
  }

  function validateCase(c) {
    const errors = [];
    const mode = c.id ? c.id.replace(/^mx-/, '').replace(/-\d+$/, '') : '';
    const validator = VALIDATORS[mode];
    if (!validator) return { valid: false, errors: ['مدقق غير معروف'] };
    const badFields = (c.record || []).filter(f => f.bad);
    const isMissingField = mode === '264-missing';
    if (isMissingField ? findField(c.record, '264').length !== 0 : badFields.length !== 1) {
      errors.push(isMissingField ? 'حالة الحقل المفقود يجب أن تخلو من الحقل فعلاً' : 'يجب أن يكون حقل واحد فقط معلَّماً بالخطأ');
    }
    if (!c.fix || !c.fix.tag) errors.push('لا يوجد إصلاح محدد');
    if (!c.expected) errors.push('لا توجد إجابة متوقعة');
    if (!c.why) errors.push('لا يوجد تبرير من قاعدة');
    if (!c.source || !c.source.url) errors.push('لا يوجد مصدر للقاعدة');
    if (c.synthetic !== true) errors.push('الحالة يجب أن تكون مُعلنة اصطناعية');

    if (validator && !errors.length) {
      if (isMissingField) {
        /* خطأ على مستوى التسجيلة: الحقل غائب، والإصلاح هو إضافته */
        if (!validator.broken(c.record)) errors.push('المدقق لا يثبت غياب الحقل');
        if (!validator.fixed(c.record.concat([Object.assign({}, c.fix, { bad: false })]))) errors.push('المدقق لا يقبل إضافة الحقل');
      } else if (mode === '245-repeat') {
        if (!validator.broken(c.record)) errors.push('المدقق لا يثبت تكرار الحقل');
        /* الإصلاح الصحيح = حذف الحقل المكرر، لا استبداله */
        const fixedRecord = c.record.filter(f => !f.bad);
        if (!validator.fixed(fixedRecord)) errors.push('المدقق لا يقبل إصلاح التكرار');
      } else if (mode === '260-obsolete') {
        if (!validator.broken(c.record)) errors.push('المدقق لا يثبت تضارب 260/264');
        const fixedRecord = c.record.filter(f => !f.bad);
        if (!validator.fixed(fixedRecord)) errors.push('المدقق لا يقبل حذف الحقل المهجور');
      } else {
        const badField = badFields[0] || {};
        if (!validator.broken(badField)) errors.push('المدقق لا يثبت الخطأ في الحقل');
        if (!validator.fixed(c.fix)) errors.push('المدقق لا يقبل الإصلاح');
      }
    }
    return { valid: errors.length === 0, errors: errors };
  }

  function checkAnswer(caseObj, answer) {
    const raw = String(answer == null ? '' : answer).trim().toLowerCase();
    const accept = (caseObj.accept || []).map(a => String(a).toLowerCase());
    return {
      correct: accept.indexOf(raw) > -1,
      expected: caseObj.expected,
      why: caseObj.why
    };
  }

  function generateSet(options) {
    const opts = options || {};
    const seed = opts.seed || 20261129;
    const rng = makeRng(seed);
    const plan = opts.only ? PLAN.filter(p => p.mode === opts.only) : PLAN;
    const out = [];
    plan.forEach((step, i) => {
      out.push(buildCase(step.mode, step.level, biblio(rng), i + 1));
    });
    return out;
  }

  window.MPMarc = {
    generateSet,
    validateCase,
    checkAnswer,
    RULES,
    PLAN,
    isSynthetic: true
  };
})();
